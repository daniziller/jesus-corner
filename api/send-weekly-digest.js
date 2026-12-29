// Cron job (ver vercel.json) — roda domingo às 20h (aproximado; ver nota de
// fuso abaixo) e monta o Resumo semanal (31a/31b/31c, Bloco 13) da semana
// que acabou de fechar (segunda a domingo) pra quem teve QUALQUER atividade
// real nela. Chega como notificação in-app (sino), push (Web Push) e email
// — e o resultado fica gravado em user_data.weekly_summaries pras telas
// 31a/31b/31c lerem depois, sem recalcular nem chamar IA de novo (mesmo
// resumo em todo lugar, uma chamada de IA por pessoa por semana).
//
// Reescrito no Bloco 13: até aqui a "semana" era RECONSTRUÍDA combinando
// daily_routine com anotações datadas, porque nada tinha data granular de
// verdade. Desde o Bloco 7, session_seconds e chapters_read têm data real
// por linha — a semana agora é uma consulta direta por intervalo de data,
// não mais uma aproximação.
//
// Aproximação de fuso que continua aceita (mesmo espírito documentado
// antes): o cron roda uma vez só, num horário fixo em UTC — domingo 23h UTC
// ≈ 20h em Brasília (que não observa horário de verão desde 2019). Não
// existe fuso por conta no app hoje (só por dispositivo, nas inscrições de
// push), então isso é aproximado pra quem não está em Brasília; a "semana"
// (segunda a domingo) usada nas consultas também é contada no fuso do
// servidor (UTC), não no fuso local de cada pessoa.
//
// Semana em branco (nenhuma sessão, nenhum capítulo, nenhuma nota — ver
// isBlankWeek) não gera resumo nenhum: sem chamada de IA, sem notificação,
// sem entrada no histórico. Isso é o item 15 do PROMPT: "semana em branco
// não gera texto motivacional".
//
// Só o Vercel Cron deve conseguir chamar isso — mesmo padrão de
// autenticação (`Authorization: Bearer $CRON_SECRET`) dos outros crons.
import { createClient } from '@supabase/supabase-js'
import webpush from 'web-push'
import { mondayOf, DEFAULT_WEEKLY_GOAL_DAYS } from '../src/routine/routineStreak.js'
import { goalForWeek, recentWeeksMet } from '../src/gamification/weeksMath.js'
import { chaptersReadBetween } from '../src/metrics/metricsSummary.js'
import { totalsByStep, totalsByDay, averageSessionSeconds, withStudyRows } from '../src/metrics/sessionDurationMath.js'
import { weekRangeFor, daysMetForWeek, isBlankWeek, longestDayOf } from '../src/recap/weeklySummaryMath.js'
import { collectWeekNotes, brazilDayOf } from '../src/recap/weekNotesMath.js'
import { WEEK_SUMMARY_PATH } from '../src/notifications/noticesMath.js'
import { generateWeeklySummaryText } from './_lib/ai.js'
import { meterAi, readBudget } from './_lib/aiBudget.js'
import { isActive } from './_lib/entitlement.js'
import { sendEmail } from './_lib/resend.js'
import { emailFooterLinksHtml } from './_lib/emailFooter.js'
import { EMAIL_PURPOSES, consentMap, unsubscribeUrl, unsubscribeHeaders } from './_lib/emailConsent.js'

const supabaseAdmin = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)

if (process.env.VAPID_SUBJECT) {
  webpush.setVapidDetails(process.env.VAPID_SUBJECT, process.env.VITE_VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY)
}

const NOTIFICATION_TYPE = 'weekly_summary'
const APP_URL = 'https://app.jesuscorner.app'
// Quantos resumos guardar por pessoa — alimenta o seletor "Semanas ▾" de
// 31a (Bloco 13 escolheu construir o histórico completo, não só o mais
// recente).
const KEEP_LAST_SUMMARIES = 16
// Folga de ~30s antes do maxDuration de 300s (vercel.json) pra fechar a
// resposta com o parcial.
const TIME_BUDGET_MS = 270 * 1000

const COPY = {
  pt: {
    notifTitle: 'Sua semana está pronta',
    notifBody: 'O resumo da sua semana já está no app — toque pra ver.',
    emailSubject: 'Seu resumo da semana',
    weekLabel: 'Sua semana em resumo',
    emailBody: 'O resumo da sua semana já está no app: os dias em que você leu, os capítulos e o que você anotou. Abra para ver.',
    ctaButton: 'Ver o resumo da semana',
  },
  en: {
    notifTitle: 'Your week is ready',
    notifBody: "Your weekly summary is ready in the app — tap to see it.",
    emailSubject: 'Your weekly summary',
    weekLabel: 'Your week in review',
    emailBody: 'Your weekly summary is ready in the app: the days you read, the chapters and what you wrote down. Open it to see.',
    ctaButton: "See your week's summary",
  },
}

// Paginado (500 por página) — select() sem range() no PostgREST/Supabase
// devolve no máximo 1000 linhas por padrão, o que silenciosamente ignoraria
// o resto da base assim que ela crescesse além disso. `order` (colunas que
// identificam a linha) é obrigatório: sem ordem estável, uma escrita no meio
// da paginação move linhas entre páginas — gente pulada e gente processada
// duas vezes (duas notificações, dois e-mails).
async function fetchAllPaged(table, columns, order, apply) {
  const PAGE = 500
  const rows = []
  for (let from = 0; ; from += PAGE) {
    let q = supabaseAdmin.from(table).select(columns)
    if (apply) q = apply(q)
    for (const col of order) q = q.order(col)
    q = q.range(from, from + PAGE - 1)
    const { data, error } = await q
    if (error) throw error
    rows.push(...(data ?? []))
    if (!data || data.length < PAGE) break
  }
  return rows
}

function groupBy(rows, keyFn) {
  const map = new Map()
  for (const r of rows) {
    const k = keyFn(r)
    if (!map.has(k)) map.set(k, [])
    map.get(k).push(r)
  }
  return map
}

// O e-mail é só um aviso de que o resumo está pronto, com um botão pro app.
// Não leva o texto do resumo nem nada que a pessoa anotou (revisão de LGPD,
// 2026-11-18): anotação de fé é dado sensível, e o e-mail passa por mais um
// fornecedor (Resend) e fica na caixa de entrada. O resumo inteiro fica no
// app, atrás do login.
function buildSummaryHtml({ lang, copy, unsubscribe }) {
  return `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#F5F5F5;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5F5F5;padding:32px 16px;">
      <tr><td align="center">
        <table role="presentation" width="520" cellpadding="0" cellspacing="0" style="max-width:520px;width:100%;background:#ffffff;border-radius:20px;overflow:hidden;">
          <tr><td style="background:#141414;padding:36px 32px;text-align:center;">
            <img src="${APP_URL}/icons/icon-192.png" width="56" height="56" style="border-radius:14px;display:block;margin:0 auto 12px;" alt="Jesus' Corner" />
            <div style="font-size:18px;font-weight:900;letter-spacing:0.5px;">
              <span style="color:#ffffff;">JESUS'</span> <span style="color:#9D4300;">CORNER</span>
            </div>
          </td></tr>
          <tr><td style="padding:32px 32px 8px;">
            <h1 style="margin:0 0 14px;font-size:20px;font-weight:800;color:#121212;line-height:1.3;">${copy.weekLabel}</h1>
            <p style="margin:0 0 24px;font-size:14px;line-height:1.65;color:#525252;">${copy.emailBody}</p>
          </td></tr>
          <tr><td style="padding:0 32px 28px;">
            <a href="${APP_URL}${WEEK_SUMMARY_PATH}" style="display:block;text-align:center;background:#9D4300;color:#ffffff;font-size:14px;font-weight:800;padding:14px;border-radius:12px;text-decoration:none;">${copy.ctaButton}</a>
          </td></tr>
          <tr><td style="padding:0 32px 28px;border-top:1px solid #F5F5F5;text-align:center;">
            ${emailFooterLinksHtml({ unsubscribe: { url: unsubscribe, lang } })}
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`
}

export default async function handler(req, res) {
  // Falha fechada sem CRON_SECRET (varredura 2026-10-25).
  if (!process.env.CRON_SECRET || req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ error: 'unauthorized' })
  }

  // Roda no próprio domingo à noite (não na segunda seguinte, como o cron
  // antigo) — mondayOf(now) num domingo já devolve a segunda-feira DESTA
  // mesma semana (a que está terminando agora), sem precisar voltar 7 dias.
  // Atividade depois das 20h de domingo (raro, mas existe) fica de fora
  // desta semana — mesma aproximação intencional do horário do próprio job.
  const now = new Date()
  const startedAt = now.getTime()
  const monday = mondayOf(now)
  const { weekKey, startKey, endKey } = weekRangeFor(monday)
  // Bordas do intervalo em timestamptz (created_at) — endKey + 1 dia,
  // exclusivo, cobre o domingo inteiro até meia-noite.
  // O servidor roda em UTC e a semana de quem usa o app é a do Brasil
  // (UTC−3): as bordas andam 3 h, senão a noite de domingo da semana
  // anterior entrava nesta e a desta ficava de fora.
  const BRAZIL_OFFSET_MS = 3 * 60 * 60 * 1000
  const endExclusiveIso = new Date(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 7).getTime() + BRAZIL_OFFSET_MS).toISOString()
  const startIso = new Date(monday.getTime() + BRAZIL_OFFSET_MS).toISOString()

  let userDataRows, sessionRows, chapterRows, intentionRows, memberRows, commentRows, pushSubs, aiChatRows, subscriptionRows
  try {
    [userDataRows, sessionRows, chapterRows, intentionRows, memberRows, commentRows, pushSubs, aiChatRows, subscriptionRows] = await Promise.all([
      fetchAllPaged('user_data', 'user_id, notes, highlights, sermon_notes, ai_studies, daily_routine, weekly_days, weekly_goal_days, weekly_goal_history, weekly_summaries', ['user_id']),
      fetchAllPaged('session_seconds', 'user_id, data, passo, segundos, created_at', ['id'], q => q.gte('data', startKey).lte('data', endKey)),
      fetchAllPaged('chapters_read', 'user_id, livro, capitulo, origem, created_at', ['id'], q => q.gte('created_at', startIso).lt('created_at', endExclusiveIso)),
      fetchAllPaged('group_prayer_intentions', 'user_id, prayer_request_id, created_at, prayer_request:group_prayer_requests!group_prayer_intentions_prayer_request_id_fkey(user_id)', ['prayer_request_id', 'user_id'], q => q.gte('created_at', startIso).lt('created_at', endExclusiveIso)),
      fetchAllPaged('reading_group_members', 'user_id, group_id, reading_groups(name)', ['group_id', 'user_id'], q => q.eq('status', 'joined')),
      fetchAllPaged('group_comments', 'group_id, created_at', ['id'], q => q.gte('created_at', startIso).lt('created_at', endExclusiveIso)),
      fetchAllPaged('push_subscriptions', 'user_id, endpoint, p256dh, auth', ['id']),
      // "Perguntas à IA" (31a) — só as mensagens que a PRÓPRIA pessoa
      // mandou (role='user'), não a resposta da IA junto.
      fetchAllPaged('text_ai_chats', 'user_id, created_at', ['id'], q => q.eq('role', 'user').gte('created_at', startIso).lt('created_at', endExclusiveIso)),
      // Quem assina: só o Premium recebe o texto escrito do resumo (pedido
      // dela, 2026-11-18 — a conta grátis não usa IA nenhuma).
      fetchAllPaged('subscriptions', 'user_id, status, access_type, cancel_at_period_end, current_period_end, billing_provider', ['user_id']),
    ])
  } catch (err) {
    console.error('Failed to load weekly digest source data:', err.message)
    return res.status(500).json({ error: 'query_failed' })
  }

  const sessionByUser = groupBy(sessionRows, r => r.user_id)
  const premiumUsers = new Set(subscriptionRows.filter(r => isActive(r)).map(r => r.user_id))
  // O teste grátis vale como Premium em todo o app (entitlement.js): quem
  // está nele também recebe o texto escrito. Se a leitura falhar, segue só
  // com os assinantes.
  try {
    const trials = await fetchAllPaged('premium_trials', 'user_id, ends_at', ['user_id'], q => q.gt('ends_at', new Date().toISOString()))
    for (const t of trials) premiumUsers.add(t.user_id)
  } catch (err) {
    console.error('Failed to load premium trials for weekly digest:', err.message)
  }

  // Consentimentos (revisão de LGPD, 2026-11-18): o texto escrito por IA
  // lê as anotações da semana e vai pra fora do Brasil — só com o
  // consentimento específico da escrita assistida (ai_processing, opt-in).
  // E o e-mail só pra quem não desligou o resumo por e-mail (weekly_email).
  let aiConsent, weeklyEmailConsent
  try {
    const ids = userDataRows.map(r => r.user_id)
    ;[aiConsent, weeklyEmailConsent] = await Promise.all([
      consentMap(supabaseAdmin, 'ai_processing', ids),
      consentMap(supabaseAdmin, EMAIL_PURPOSES.WEEKLY, ids),
    ])
  } catch (err) {
    console.error('Failed to load consents for weekly digest:', err.message)
    return res.status(500).json({ error: 'consents_query_failed' })
  }
  const chaptersByUser = groupBy(chapterRows, r => r.user_id)
  const membershipByUser = groupBy(memberRows, r => r.user_id)
  const aiQuestionCountByUser = new Map()
  for (const c of aiChatRows) aiQuestionCountByUser.set(c.user_id, (aiQuestionCountByUser.get(c.user_id) ?? 0) + 1)
  const commentCountByGroup = new Map()
  for (const c of commentRows) commentCountByGroup.set(c.group_id, (commentCountByGroup.get(c.group_id) ?? 0) + 1)
  const pushByUser = groupBy(pushSubs, r => r.user_id)

  // "Você orou por N pedidos" (distinto por pedido) e "oraram pelo seu
  // pedido: N pessoas" (distinto por pessoa) — group_prayer_intentions tem
  // PK composta (prayer_request_id, user_id), então cada linha já é um par
  // único; não tem como contar a mesma pessoa/pedido duas vezes aqui.
  const prayedForByUser = new Map() // user_id -> Set(prayer_request_id)
  const peoplePrayedForAuthor = new Map() // author_id -> Set(user_id que orou)
  for (const it of intentionRows) {
    if (!prayedForByUser.has(it.user_id)) prayedForByUser.set(it.user_id, new Set())
    prayedForByUser.get(it.user_id).add(it.prayer_request_id)
    const authorId = it.prayer_request?.user_id
    // O próprio autor não entra em "N pessoas oraram pelo seu pedido".
    if (authorId && authorId !== it.user_id) {
      if (!peoplePrayedForAuthor.has(authorId)) peoplePrayedForAuthor.set(authorId, new Set())
      peoplePrayedForAuthor.get(authorId).add(it.user_id)
    }
  }

  let sent = 0, skippedBlank = 0, skippedAlreadyDone = 0, skippedNoEmail = 0, failed = 0
  let timedOut = false

  for (const row of userDataRows) {
    // Para antes do limite da function (maxDuration 300 no vercel.json) e
    // devolve o parcial (timedOut: true), em vez de ser morta no meio de
    // uma pessoa. Quem ficou pra trás recebe na próxima rodada do mesmo
    // domingo: o vercel.json agenda quatro (23:00, 23:10, 23:20 e 23:30
    // UTC, sem se sobrepor), e o weekKey já gravado faz pular quem já
    // recebeu (S4 da varredura).
    if (Date.now() - startedAt > TIME_BUDGET_MS) { timedOut = true; break }
    try {
      const summaries = row.weekly_summaries ?? []
      if (summaries.some(s => s.weekKey === weekKey)) { skippedAlreadyDone++; continue }

      // O que foi LIDO na semana: os capítulos do plano em cada dia (a
      // releitura entra por aqui) e os do registro, sem a marcação em lote.
      const dailyRoutine = row.daily_routine ?? {}
      const myChapters = chaptersReadBetween({ chapterReadRows: chaptersByUser.get(row.user_id) ?? [], dailyRoutine, sinceDate: startKey, untilDate: endKey, dayOf: brazilDayOf })
      // Com o tempo de estudo, que fica no dia: a mesma soma do Dia
      // concluído e das Métricas. Ele vem do histórico inteiro, então a
      // semana é cortada aqui (as sessões já chegam só as dela).
      const myTimes = withStudyRows(sessionByUser.get(row.user_id), dailyRoutine)
      const stepSeconds = totalsByStep(myTimes, startKey, endKey)
      const dayTotals = totalsByDay(myTimes, startKey, endKey)

      // A contagem não depende do idioma: vem antes, para isBlankWeek. Os
      // trechos levam o nome do livro e saem depois, no idioma da conta.
      const { notesTotal, applicationsFulfilledCount, applicationsTotalCount } = collectWeekNotes(row, startKey, endKey)
      if (isBlankWeek({ stepSeconds, chaptersCount: myChapters.length, notesCount: notesTotal + applicationsTotalCount })) {
        skippedBlank++
        continue
      }

      const { data: userData, error: userErr } = await supabaseAdmin.auth.admin.getUserById(row.user_id)
      if (userErr || !userData?.user?.email) { skippedNoEmail++; continue }
      const lang = userData.user.user_metadata?.language === 'en' ? 'en' : 'pt'
      const copy = COPY[lang]

      const { notesText, noteQuotes, application } = collectWeekNotes(row, startKey, endKey, lang)

      // Cada semana pela meta que valia nela (weekly_goal_history), como
      // nas telas de progresso.
      const goalHistory = Array.isArray(row.weekly_goal_history) ? row.weekly_goal_history : []
      const currentGoal = row.weekly_goal_days || DEFAULT_WEEKLY_GOAL_DAYS
      const { days: daysMet, met: daysMetCount } = daysMetForWeek(dailyRoutine, monday, now)
      const weeksMetStreak = recentWeeksMet(dailyRoutine, goalHistory, currentGoal, now)

      const applicationLine = application ? `"${application.text}"` : null

      // O texto escrito do resumo é gerado por IA: só pra quem assina e
      // ainda tem saldo no limite mensal (api/_lib/aiBudget.js). Os outros
      // recebem o resumo com os números, sem o texto (summary: null — a
      // tela do texto some, ver WeeklySummaryTextScreen.jsx).
      let summaryText = null
      if (premiumUsers.has(row.user_id) && aiConsent.get(row.user_id) && !(await readBudget(row.user_id)).exhausted) {
        try {
          summaryText = await meterAi(row.user_id, 'resumo-da-semana', () => generateWeeklySummaryText({ lang, notesText, applicationLine }))
        } catch (err) {
          // Sem o texto, a pessoa ainda recebe o resumo com os números (como
          // quem não assina) — antes o `continue` jogava fora a semana inteira.
          console.error('Failed to generate weekly summary text for', row.user_id, err.message)
          summaryText = null
        }
      }

      const myGroups = membershipByUser.get(row.user_id) ?? []
      const groups = myGroups
        .map(m => ({ groupId: m.group_id, groupName: m.reading_groups?.name ?? '', messageCount: commentCountByGroup.get(m.group_id) ?? 0 }))
        .filter(g => g.messageCount > 0)

      const summaryEntry = {
        weekKey, startKey, endKey,
        daysMet, daysMetCount, daysGoalTotal: goalForWeek(startKey, goalHistory, currentGoal),
        // Os dias marcados NESTA semana: mudar os dias depois não pode mudar
        // o que uma semana passada mostra.
        ...(Array.isArray(row.weekly_days) && row.weekly_days.length === 7 ? { weeklyDays: row.weekly_days } : {}),
        weeksMetStreak,
        chapters: myChapters,
        notesCount: notesTotal,
        // Só para o app antigo do iPhone, que ainda mostra "{feitas}/{total}"
        // (o "Cumpri" saiu em 2026-12-29).
        applicationsFulfilled: applicationsFulfilledCount,
        applicationsTotal: applicationsTotalCount,
        applicationText: application?.text ?? null,
        noteQuotes,
        stepSeconds,
        avgSessionSeconds: averageSessionSeconds(myTimes, startKey, endKey),
        longestDay: longestDayOf(dayTotals, monday),
        aiQuestionsCount: aiQuestionCountByUser.get(row.user_id) ?? 0,
        prayer: {
          prayedForCount: prayedForByUser.get(row.user_id)?.size ?? 0,
          peoplePrayedForMe: peoplePrayedForAuthor.get(row.user_id)?.size ?? 0,
        },
        groups,
        summary: summaryText,
        computedAt: now.toISOString(),
      }

      const trimmedHistory = [summaryEntry, ...summaries].slice(0, KEEP_LAST_SUMMARIES)
      const { error: updateErr } = await supabaseAdmin.from('user_data').update({ weekly_summaries: trimmedHistory }).eq('user_id', row.user_id)
      if (updateErr) { console.error('Failed to store weekly summary for', row.user_id, updateErr.message); continue }

      const { error: notifErr } = await supabaseAdmin.from('notifications').insert({
        user_id: row.user_id, type: NOTIFICATION_TYPE, title: copy.notifTitle, body: copy.notifBody,
      })
      if (notifErr) console.error('Failed to insert weekly summary notification for', row.user_id, notifErr.message)

      for (const sub of pushByUser.get(row.user_id) ?? []) {
        try {
          await webpush.sendNotification(
            { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
            JSON.stringify({ title: copy.notifTitle, body: copy.notifBody, url: WEEK_SUMMARY_PATH })
          )
        } catch (err) {
          if (err.statusCode === 404 || err.statusCode === 410) {
            await supabaseAdmin.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
          } else {
            console.error('Failed to send weekly summary push:', err.message)
          }
        }
      }

      if (weeklyEmailConsent.get(row.user_id)) {
        try {
          const unsubscribe = unsubscribeUrl(row.user_id, EMAIL_PURPOSES.WEEKLY)
          await sendEmail({ to: userData.user.email, subject: copy.emailSubject, html: buildSummaryHtml({ lang, copy, unsubscribe }), headers: unsubscribeHeaders(unsubscribe) })
        } catch (err) {
          console.error('Failed to send weekly summary email:', err.message)
        }
      }

      sent++
    } catch (err) {
      failed++
      console.error('Failed to process weekly summary for', row.user_id, err.message)
    }
  }

  return res.status(200).json({ ok: true, checked: userDataRows.length, sent, skippedBlank, skippedAlreadyDone, skippedNoEmail, failed, timedOut })
}
