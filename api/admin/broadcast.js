// Manda um aviso — pra todo mundo, um usuário específico, ou um segmento
// (filtros combináveis: assinatura, idioma, grupo de leitura) — sempre como
// notificação in-app (tabela notifications, sino), e opcionalmente também
// por email. `languages` (['pt'], ['en'] ou ['pt','en']) escolhe em quais
// idiomas o admin escreveu conteúdo — quem tem user_metadata.language (mesmo
// campo/checagem de api/send-contribution-reminders.js) fora dos idiomas
// escritos simplesmente não recebe nada, nunca uma mensagem em branco ou no
// idioma errado.
//
// dryRun: true devolve só a contagem de destinatários (recipients), sem
// gravar notificação nem mandar email — usado pelo botão "Verificar
// destinatários" no client antes de disparar de verdade.
//
// Email roda em lotes de concorrência limitada, não tudo de uma vez, pra
// não estourar rate limit do Resend nem o tempo de execução da function.
import { createClient } from '@supabase/supabase-js'
import webpush from 'web-push'
import { requireAdmin } from '../_lib/adminAuth.js'
import { fetchAllPaged } from '../_lib/paged.js'
import { escapeHtml } from '../_lib/escapeHtml.js'
import { sendEmail } from '../_lib/resend.js'
import { listAllUsers } from '../_lib/adminUsers.js'
import { emailFooterLinksHtml } from '../_lib/emailFooter.js'
import { EMAIL_PURPOSES, consentMap, unsubscribeUrl, unsubscribeHeaders } from '../_lib/emailConsent.js'

const supabaseAdmin = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
const NOTIFICATION_TYPE = 'admin_broadcast'
const NOTIFICATION_BATCH_SIZE = 500
const PUSH_ID_CHUNK = 200
const PUSH_SEND_CHUNK = 25
const EMAIL_CONCURRENCY = 15
const APP_URL = 'https://app.jesuscorner.app'

if (process.env.VAPID_SUBJECT) {
  webpush.setVapidDetails(process.env.VAPID_SUBJECT, process.env.VITE_VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY)
}

// Segmentos pré-montados (23c, Bloco 14) — o admin não escreve consulta,
// só escolhe. "Concluíram um livro" (do mockup) ficou de fora desta leva:
// precisaria cruzar completed_keys (array por usuário) contra a lista de
// capítulos do livro pra cada linha de user_data, um preço de consulta bem
// mais alto que os dois abaixo — documentado, não construído por enquanto.
// ("Trial vence em 48 h" saiu em 2026-12-09: o app não cria período de
// teste, então o segmento era sempre vazio.)
async function resolveSegmentPreset(preset, allowed) {
  if (preset === 'inactive14d') {
    const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString()
    const [sessionRes, chaptersRes] = await Promise.all([
      fetchAllPaged(supabaseAdmin, 'session_seconds', 'user_id', { apply: q => q.gte('created_at', since) }),
      fetchAllPaged(supabaseAdmin, 'chapters_read', 'user_id', { apply: q => q.gte('created_at', since) }),
    ])
    if (sessionRes.error) throw sessionRes.error
    if (chaptersRes.error) throw chaptersRes.error
    const activeIds = new Set([...(sessionRes.data ?? []).map(r => r.user_id), ...(chaptersRes.data ?? []).map(r => r.user_id)])
    return new Set([...allowed].filter(id => !activeIds.has(id)))
  }
  if (preset === 'noGroup') {
    const { data, error } = await fetchAllPaged(supabaseAdmin, 'reading_group_members', 'user_id', { apply: q => q.eq('status', 'joined'), order: ['group_id', 'user_id'] })
    if (error) throw error
    const inGroupIds = new Set((data ?? []).map(r => r.user_id))
    return new Set([...allowed].filter(id => !inGroupIds.has(id)))
  }
  return allowed
}

function intersect(a, b) {
  return new Set([...a].filter(x => b.has(x)))
}

// Devolve o set de user ids que atendem ao filtro escolhido. 'all' e 'user'
// resolvem sem tocar o banco; 'segment' cruza (AND) cada dimensão marcada
// contra a lista completa de usuários — dimensões não marcadas (null) não
// restringem nada.
async function resolveRecipientIds({ recipientMode, recipientUserId, segment }, allUsers) {
  if (recipientMode === 'user') {
    return recipientUserId ? new Set([recipientUserId]) : new Set()
  }
  if (recipientMode !== 'segment') {
    return new Set(allUsers.map(u => u.id))
  }

  let allowed = new Set(allUsers.map(u => u.id))

  if (segment?.language) {
    const matchLang = new Set(
      allUsers
        .filter(u => (u.user_metadata?.language === 'en' ? 'en' : 'pt') === segment.language)
        .map(u => u.id)
    )
    allowed = intersect(allowed, matchLang)
  }

  if (segment?.accessType || segment?.plan || segment?.currency) {
    // Paginado: um segmento grande (ex.: todos os mensais) passaria das
    // 1.000 linhas e encolheria em silêncio.
    const { data, error } = await fetchAllPaged(supabaseAdmin, 'subscriptions', 'user_id', {
      apply: q => {
        if (segment.accessType) q = q.eq('access_type', segment.accessType)
        if (segment.plan) q = q.eq('plan', segment.plan)
        if (segment.currency) q = q.eq('currency', segment.currency)
        return q
      },
      order: ['user_id'],
    })
    if (error) throw error
    allowed = intersect(allowed, new Set((data ?? []).map(r => r.user_id)))
  }

  if (segment?.groupId) {
    const { data, error } = await supabaseAdmin
      .from('reading_group_members')
      .select('user_id')
      .eq('group_id', segment.groupId)
      .eq('status', 'joined')
    if (error) throw error
    allowed = intersect(allowed, new Set((data ?? []).map(r => r.user_id)))
  }

  if (segment?.preset) {
    allowed = await resolveSegmentPreset(segment.preset, allowed)
  }

  return allowed
}

function buildBroadcastHtml(title, body, unsubscribe) {
  title = escapeHtml(title)
  body = escapeHtml(body)
  return `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#F5F5F5;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5F5F5;padding:32px 16px;">
      <tr><td align="center">
        <table role="presentation" width="480" cellpadding="0" cellspacing="0" style="max-width:480px;width:100%;background:#ffffff;border-radius:20px;overflow:hidden;">
          <tr><td style="background:#141414;padding:36px 32px;text-align:center;">
            <img src="${APP_URL}/icons/icon-192.png" width="56" height="56" style="border-radius:14px;display:block;margin:0 auto 12px;" alt="Jesus' Corner" />
            <div style="font-size:18px;font-weight:900;letter-spacing:0.5px;">
              <span style="color:#ffffff;">JESUS'</span> <span style="color:#9D4300;">CORNER</span>
            </div>
          </td></tr>
          <tr><td style="padding:32px;">
            <h1 style="margin:0 0 12px;font-size:20px;font-weight:800;color:#121212;line-height:1.3;">${title}</h1>
            <p style="margin:0;font-size:14px;line-height:1.6;color:#525252;white-space:pre-wrap;">${body}</p>
          </td></tr>
          <tr><td style="padding:0 32px 28px;border-top:1px solid #F5F5F5;text-align:center;">
            ${emailFooterLinksHtml({ unsubscribe })}
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`
}

async function sendEmailBatches(recipients) {
  let emailsSent = 0
  let emailsFailed = 0
  for (let i = 0; i < recipients.length; i += EMAIL_CONCURRENCY) {
    const chunk = recipients.slice(i, i + EMAIL_CONCURRENCY)
    const results = await Promise.allSettled(
      chunk.map(r => {
        const url = unsubscribeUrl(r.id, EMAIL_PURPOSES.MARKETING)
        return sendEmail({ to: r.email, subject: r.title, html: buildBroadcastHtml(r.title, r.body, { url, lang: r.lang }), headers: unsubscribeHeaders(url) })
      })
    )
    for (const result of results) {
      if (result.status === 'fulfilled') emailsSent++
      else emailsFailed++
    }
  }
  return { emailsSent, emailsFailed }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' })

  const caller = await requireAdmin(req, res)
  if (!caller) return

  const {
    languages = ['pt', 'en'],
    titlePt, titleEn, bodyPt, bodyEn, sendEmail: shouldSendEmail, sendPush: shouldSendPush,
    recipientMode = 'all', recipientUserId = null, segment = null,
    segmentLabel = null,
    dryRun = false,
  } = req.body ?? {}

  if (!Array.isArray(languages) || languages.length === 0 || languages.some(l => l !== 'pt' && l !== 'en')) {
    return res.status(400).json({ error: 'missing_language' })
  }
  if (languages.includes('pt') && (!titlePt?.trim() || !bodyPt?.trim())) {
    return res.status(400).json({ error: 'missing_fields' })
  }
  if (languages.includes('en') && (!titleEn?.trim() || !bodyEn?.trim())) {
    return res.status(400).json({ error: 'missing_fields' })
  }
  if (recipientMode === 'user' && !recipientUserId) {
    return res.status(400).json({ error: 'missing_recipient_user' })
  }

  let users
  try {
    users = await listAllUsers()
  } catch (err) {
    console.error('Failed to list users for broadcast:', err.message)
    return res.status(500).json({ error: 'list_users_failed' })
  }

  let allowedIds
  try {
    allowedIds = await resolveRecipientIds({ recipientMode, recipientUserId, segment }, users)
  } catch (err) {
    console.error('Failed to resolve broadcast recipients:', err.message)
    return res.status(500).json({ error: 'resolve_recipients_failed' })
  }

  // Interpolação de variável — só {nome} nesta leva (o mockup também mostra
  // {livro}/{capítulo}/{dias_de_trial}/{link_assinar}, que exigiriam
  // cruzar progresso/assinatura POR PESSOA a cada envio; documentado,
  // fica pra depois). Sem nome cadastrado, cai no e-mail antes do @.
  function interpolate(text, u) {
    const name = u.user_metadata?.name?.trim().split(/\s+/)[0] || u.email?.split('@')[0] || ''
    return text.replace(/\{nome\}/g, name)
  }

  const recipients = users
    .filter(u => allowedIds.has(u.id))
    .map(u => ({ ...u, lang: u.user_metadata?.language === 'en' ? 'en' : 'pt' }))
    // Quem fala um idioma que o admin não escreveu não recebe nada — nunca
    // uma mensagem em branco ou traduzida "na marra" pro outro idioma.
    .filter(u => languages.includes(u.lang))
    .map(u => ({
      id: u.id,
      email: u.email,
      lang: u.lang,
      title: interpolate(u.lang === 'en' ? titleEn.trim() : titlePt.trim(), u),
      body: interpolate(u.lang === 'en' ? bodyEn.trim() : bodyPt.trim(), u),
    }))

  // E-mail de aviso só pra quem aceitou receber novidades por e-mail
  // (marketing_email, opt-in — LGPD art. 7º I e 8º). O aviso no app (sino)
  // e o push continuam indo pra todos do segmento: o sino é parte do app, e
  // o push a pessoa ligou por conta própria.
  let emailable = []
  if (shouldSendEmail) {
    try {
      const withEmail = recipients.filter(r => r.email)
      const consent = await consentMap(supabaseAdmin, EMAIL_PURPOSES.MARKETING, withEmail.map(r => r.id))
      emailable = withEmail.filter(r => consent.get(r.id))
    } catch (err) {
      console.error('Failed to load email consents for broadcast:', err.message)
      return res.status(500).json({ error: 'consents_query_failed' })
    }
  }

  if (dryRun) {
    return res.status(200).json({ ok: true, dryRun: true, recipients: recipients.length, emailRecipients: emailable.length })
  }

  for (let i = 0; i < recipients.length; i += NOTIFICATION_BATCH_SIZE) {
    const chunk = recipients.slice(i, i + NOTIFICATION_BATCH_SIZE)
    const { error } = await supabaseAdmin.from('notifications').insert(
      chunk.map(r => ({ user_id: r.id, type: NOTIFICATION_TYPE, title: r.title, body: r.body }))
    )
    if (error) {
      console.error('Failed to insert broadcast notifications batch:', error.message)
      return res.status(500).json({ error: 'notification_insert_failed' })
    }
  }

  // O histórico é gravado ANTES de e-mail e push: se a função estourar o
  // tempo no meio, o envio aparece em "Enviadas recentemente" e o admin
  // não manda tudo de novo achando que não saiu.
  // (23c) Sem taxa de abertura (não
  // existe rastreio de abertura de push/email neste app); só o que
  // realmente sabemos: pra quem, quantos, por qual canal.
  const { error: logErr } = await supabaseAdmin.from('admin_broadcast_log').insert({
    segment_label: segmentLabel,
    recipient_count: recipients.length,
    channels: [shouldSendEmail && 'email', shouldSendPush && 'push', 'inapp'].filter(Boolean),
    title: titlePt?.trim() || titleEn?.trim() || null,
    sent_by: caller.id,
  })
  if (logErr) console.error('Failed to log broadcast:', logErr.message)


  let emailsSent = 0
  let emailsFailed = 0
  if (shouldSendEmail) {
    ;({ emailsSent, emailsFailed } = await sendEmailBatches(emailable))
  }

  let pushSent = 0
  let pushFailed = 0
  let pushError = false
  if (shouldSendPush) {
    // Em blocos de ids (como o consentMap): o .in() com todos os
    // destinatários vai na URL e, com algumas centenas de pessoas, estoura o
    // limite de tamanho — o push sumia inteiro e o painel mostrava 0 enviados
    // como se estivesse tudo certo. Cada bloco é paginado (uma pessoa pode
    // ter vários aparelhos). Falha de leitura vira pushError na resposta.
    const recipientIds = recipients.map(r => r.id)
    const subs = []
    for (let i = 0; i < recipientIds.length; i += PUSH_ID_CHUNK) {
      const ids = recipientIds.slice(i, i + PUSH_ID_CHUNK)
      const { data, error: subsErr } = await fetchAllPaged(supabaseAdmin, 'push_subscriptions', 'id, user_id, endpoint, p256dh, auth', {
        apply: q => q.in('user_id', ids),
        order: ['id'],
      })
      if (subsErr) {
        console.error('Failed to load push subscriptions for broadcast:', subsErr.message)
        pushError = true
        continue
      }
      subs.push(...(data ?? []))
    }
    const contentByUser = new Map(recipients.map(r => [r.id, r]))
    // Em blocos paralelos: um por vez, algumas centenas de aparelhos
    // estouravam o tempo da função antes de terminar.
    const sendOne = async sub => {
      const content = contentByUser.get(sub.user_id)
      if (!content) return
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          JSON.stringify({ title: content.title, body: content.body, url: '/' })
        )
        pushSent++
      } catch (err) {
        pushFailed++
        if (err.statusCode === 404 || err.statusCode === 410) {
          await supabaseAdmin.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
        } else {
          console.error('Failed to send broadcast push:', err.message)
        }
      }
    }
    for (let i = 0; i < subs.length; i += PUSH_SEND_CHUNK) {
      await Promise.all(subs.slice(i, i + PUSH_SEND_CHUNK).map(sendOne))
    }
  }

  return res.status(200).json({ ok: true, recipients: recipients.length, emailsSent, emailsFailed, pushSent, pushFailed, pushError })
}
