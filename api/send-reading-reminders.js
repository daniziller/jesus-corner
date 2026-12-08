// Cron job (ver vercel.json) — roda a cada 5 minutos e manda o lembrete de
// leitura via push (Web Push) pra quem ativou o toggle "Lembretes" em
// Perfil, no horário (hora e minuto, em múltiplos de 5) e dias que essa
// pessoa escolheu (ver src/notifications/pushStore.js e o seletor em
// ProfileScreen.jsx).
//
// Cada inscrição guarda fuso horário, hora, minuto e dias da semana (ver
// migrations 0027/0028/0029) — a cada execução, a função calcula a
// hora:minuto e o dia da semana ATUAIS no fuso de cada inscrição e só manda
// pra quem bate com a própria preferência. Rodar a cada 5 minutos (em vez de
// 1x/dia) é o que permite qualquer horário escolhido funcionar de verdade —
// precisa do plano Pro da Vercel, que já não permite cron mais frequente
// que 1x/dia no plano Hobby.
//
// Só o Vercel Cron deve conseguir chamar isso — ele manda automaticamente
// `Authorization: Bearer $CRON_SECRET` quando essa env var está configurada
// no projeto (ver https://vercel.com/docs/cron-jobs/manage-cron-jobs).
import { createClient } from '@supabase/supabase-js'
import webpush from 'web-push'
import { fetchAllPaged } from './_lib/paged.js'

const supabaseAdmin = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)

webpush.setVapidDetails(
  process.env.VAPID_SUBJECT,
  process.env.VITE_VAPID_PUBLIC_KEY,
  process.env.VAPID_PRIVATE_KEY
)

const COPY = {
  pt: {
    title: "Hora de ler a Bíblia 📖",
    body: 'Seu momento com Deus está te esperando — alguns minutos já fazem diferença.',
  },
  en: {
    title: 'Time for your Bible reading 📖',
    body: 'Your moment with God is waiting — a few minutes already make a difference.',
  },
}

// Quantas buscas de usuário / envios de push correm ao mesmo tempo — em
// sequência, com muita gente no mesmo horário, a function podia estourar o
// tempo e o resto daquele horário ficava sem lembrete.
const CONCURRENCY = 15

// true se, agora, é a hora:minuto/dia escolhidos por ESSA inscrição, no
// fuso dela. Compara pela "janela" de 5 minutos (reminder_minute é sempre
// múltiplo de 5), não pelo minuto exato: um cron que começa uns segundos
// atrasado (ou uma consulta lenta) caía no minuto seguinte e ninguém
// daquele horário recebia nada.
function isReminderTimeFor(sub, now) {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: sub.timezone,
      hour: 'numeric',
      minute: 'numeric',
      hour12: false,
      weekday: 'short',
    }).formatToParts(now)
    const hour = Number(parts.find(p => p.type === 'hour')?.value)
    const minute = Number(parts.find(p => p.type === 'minute')?.value)
    const weekday = parts.find(p => p.type === 'weekday')?.value
    return hour === sub.reminder_hour
      && Math.floor(minute / 5) * 5 === sub.reminder_minute
      && (sub.reminder_days ?? []).includes(weekday)
  } catch {
    // Fuso inválido/desconhecido (não deveria acontecer — vem de
    // Intl.DateTimeFormat().resolvedOptions().timeZone no client) — não
    // manda em vez de derrubar o cron inteiro.
    return false
  }
}

// Roda `fn` sobre a lista em lotes de CONCURRENCY; um erro num item não
// derruba os outros (cada fn já trata os próprios erros).
async function inBatches(items, fn) {
  for (let i = 0; i < items.length; i += CONCURRENCY) {
    await Promise.allSettled(items.slice(i, i + CONCURRENCY).map(fn))
  }
}

export default async function handler(req, res) {
  const authHeader = req.headers.authorization
  // Falha fechada sem CRON_SECRET — senão "Bearer undefined" autenticava
  // (varredura 2026-10-25; mesmo padrão de expire-access-grants).
  if (!process.env.CRON_SECRET || authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ error: 'unauthorized' })
  }

  // Hora fixada ANTES da consulta: é o horário em que o cron disparou.
  const now = new Date()

  // Paginado: é uma linha por aparelho, e passando de 1.000 um grupo
  // arbitrário de pessoas simplesmente não recebia lembrete.
  const { data: subs, error: subsErr } = await fetchAllPaged(
    supabaseAdmin,
    'push_subscriptions',
    'id, user_id, endpoint, p256dh, auth, timezone, reminder_hour, reminder_minute, reminder_days',
    { order: ['id'] }
  )

  if (subsErr) {
    console.error('Failed to load push subscriptions:', subsErr.message)
    return res.status(500).json({ error: 'query_failed' })
  }

  const due = (subs ?? []).filter(s => isReminderTimeFor(s, now))

  // Uma pessoa pode ter mais de um dispositivo — busca o idioma 1x por
  // usuário, não 1x por inscrição. Se a busca falhar, manda em português
  // (idioma padrão do app) em vez de pular o lembrete da pessoa.
  const langByUser = new Map()
  await inBatches([...new Set(due.map(s => s.user_id))], async userId => {
    const { data: userData, error: userErr } = await supabaseAdmin.auth.admin.getUserById(userId)
    if (userErr || !userData?.user) {
      console.error('Failed to load user for reminder', userId, userErr?.message)
      langByUser.set(userId, 'pt')
      return
    }
    langByUser.set(userId, userData.user.user_metadata?.language === 'en' ? 'en' : 'pt')
  })

  let sent = 0
  let failed = 0
  let removed = 0

  await inBatches(due, async sub => {
    const copy = COPY[langByUser.get(sub.user_id) ?? 'pt']

    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        JSON.stringify({ title: copy.title, body: copy.body, url: '/' })
      )
      sent++
    } catch (err) {
      failed++
      // 404/410 = inscrição não existe mais do lado do navegador (desinstalou
      // o app, limpou dados, etc.) — apaga pra parar de tentar pra sempre.
      if (err.statusCode === 404 || err.statusCode === 410) {
        await supabaseAdmin.from('push_subscriptions').delete().eq('id', sub.id)
        removed++
      } else {
        console.error('Failed to send push to', sub.id, err.message)
      }
    }
  })

  return res.status(200).json({ ok: true, checked: subs?.length ?? 0, due: due.length, sent, failed, removed })
}
