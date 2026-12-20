// activityView.js — "quem usou o app" para o painel do admin
// (api/admin/activity.js). Só contas, sem I/O — testado em
// scripts/test-admin-atividade.mjs.
//
// Três sinais de uso, do mais forte ao mais fraco:
//  - chapters_read: marcou um capítulo como lido;
//  - session_seconds: tempo contado num passo (oração, leitura, reflexão);
//  - account_origin.last_seen_at: abriu o app (só a ÚLTIMA vez fica
//    guardada, então serve para "abriu no período", não para o histórico).
// Os dias são os de Brasília (mesma suposição do resto do painel).
import { accountStatus } from './recentActivity.js'

const BRAZIL_OFFSET_MS = 3 * 60 * 60 * 1000
const DAY_MS = 86400000

export function brazilDayKey(ms) {
  return new Date(ms - BRAZIL_OFFSET_MS).toISOString().slice(0, 10)
}
// Instante (UTC) em que começou o dia de Brasília que contém `ms`.
export function brazilDayStart(ms) {
  const br = new Date(ms - BRAZIL_OFFSET_MS)
  return Date.UTC(br.getUTCFullYear(), br.getUTCMonth(), br.getUTCDate()) + BRAZIL_OFFSET_MS
}

const CHART_DAYS = 14
const INACTIVE_AFTER_DAYS = 7
const PREMIUM = new Set(['paid', 'trial', 'gift', 'lifetime'])

export function buildActivity({ users = [], subscriptions = [], trials = [], origins = [], sessions = [], chapters = [], now = new Date(), days = 7, limit = 100 }) {
  const nowMs = now.getTime()
  const todayStart = brazilDayStart(nowMs)
  const periodStart = todayStart - (days - 1) * DAY_MS
  const subByUser = new Map(subscriptions.map(s => [s.user_id, s]))
  const trialByUser = new Map(trials.map(t => [t.user_id, t]))
  const originByUser = new Map(origins.map(o => [o.user_id, o]))
  const ms = iso => new Date(iso).getTime()

  const base = u => ({
    userId: u.id, name: u.user_metadata?.name ?? null, email: u.email ?? null,
    status: accountStatus(subByUser.get(u.id), trialByUser.get(u.id), nowMs),
    platform: originByUser.get(u.id)?.last_platform ?? originByUser.get(u.id)?.signup_platform ?? null,
  })

  // ── Uso no período, por pessoa ──
  const perUser = new Map()
  const entry = id => {
    if (!perUser.has(id)) perUser.set(id, { days: new Set(), chapters: 0, seconds: { prayer: 0, reading: 0, reflection: 0 }, lastAt: 0, lastChapter: null, lastChapterAt: 0 })
    return perUser.get(id)
  }
  // Pessoas com registro em cada dia do gráfico.
  const chartStart = todayStart - (CHART_DAYS - 1) * DAY_MS
  const peopleByDay = new Map()
  const markDay = (id, at) => {
    if (at < chartStart) return
    const key = brazilDayKey(at)
    if (!peopleByDay.has(key)) peopleByDay.set(key, new Set())
    peopleByDay.get(key).add(id)
  }
  // Último registro de cada pessoa em qualquer data (para "parados").
  const lastLogAt = new Map()
  const seen = (id, at) => { if (at > (lastLogAt.get(id) ?? 0)) lastLogAt.set(id, at) }

  for (const row of sessions) {
    const at = ms(row.created_at)
    if (!Number.isFinite(at)) continue
    seen(row.user_id, at); markDay(row.user_id, at)
    if (at < periodStart) continue
    const e = entry(row.user_id)
    e.days.add(brazilDayKey(at))
    if (row.passo in e.seconds) e.seconds[row.passo] += row.segundos ?? 0
    if (at > e.lastAt) e.lastAt = at
  }
  for (const row of chapters) {
    const at = ms(row.created_at)
    if (!Number.isFinite(at)) continue
    seen(row.user_id, at); markDay(row.user_id, at)
    if (at < periodStart) continue
    const e = entry(row.user_id)
    e.days.add(brazilDayKey(at))
    e.chapters += 1
    if (at > e.lastAt) e.lastAt = at
    if (at > e.lastChapterAt) { e.lastChapterAt = at; e.lastChapter = `${row.livro} ${row.capitulo}` }
  }

  const active = []
  let openedOnly = 0
  for (const u of users) {
    const e = perUser.get(u.id)
    const seenAt = originByUser.get(u.id)?.last_seen_at ? ms(originByUser.get(u.id).last_seen_at) : 0
    const openedInPeriod = seenAt >= periodStart
    if (!e && !openedInPeriod) continue
    if (!e) openedOnly++
    const minutes = e ? { prayer: Math.round(e.seconds.prayer / 60), reading: Math.round(e.seconds.reading / 60), reflection: Math.round(e.seconds.reflection / 60) } : { prayer: 0, reading: 0, reflection: 0 }
    active.push({
      ...base(u),
      lastAt: new Date(Math.max(e?.lastAt ?? 0, seenAt)).toISOString(),
      daysActive: e?.days.size ?? 0, chapters: e?.chapters ?? 0,
      minutes, minutesTotal: minutes.prayer + minutes.reading + minutes.reflection,
      lastChapter: e?.lastChapter ?? null,
      // Só abriu: nenhum capítulo marcado nem tempo contado no período.
      openedOnly: !e,
    })
  }
  active.sort((a, b) => (a.lastAt < b.lastAt ? 1 : a.lastAt > b.lastAt ? -1 : 0))

  // ── Parados: sem sinal nenhum há 7 dias ou mais ──
  const inactiveBefore = nowMs - INACTIVE_AFTER_DAYS * DAY_MS
  const inactive = []
  for (const u of users) {
    const seenAt = originByUser.get(u.id)?.last_seen_at ? ms(originByUser.get(u.id).last_seen_at) : 0
    const signInAt = u.last_sign_in_at ? ms(u.last_sign_in_at) : 0
    const last = Math.max(seenAt, lastLogAt.get(u.id) ?? 0, signInAt)
    if (last >= inactiveBefore) continue
    // Conta criada há menos de 7 dias ainda não é "parada".
    if (u.created_at && ms(u.created_at) >= inactiveBefore) continue
    const b = base(u)
    inactive.push({ ...b, lastAt: last ? new Date(last).toISOString() : null, daysSince: last ? Math.floor((nowMs - last) / DAY_MS) : null, premium: PREMIUM.has(b.status) })
  }
  // Quem tem acesso Premium primeiro (é quem mais importa não perder);
  // dentro de cada grupo, quem sumiu há menos tempo primeiro.
  inactive.sort((a, b) => (Number(b.premium) - Number(a.premium)) || ((b.lastAt ?? '') < (a.lastAt ?? '') ? -1 : (b.lastAt ?? '') > (a.lastAt ?? '') ? 1 : 0))

  const byDay = Array.from({ length: CHART_DAYS }, (_, i) => {
    const day = brazilDayKey(chartStart + i * DAY_MS)
    return { day, people: peopleByDay.get(day)?.size ?? 0 }
  })

  const withLogs = active.filter(a => !a.openedOnly)
  const sum = fn => withLogs.reduce((s, a) => s + fn(a), 0)
  return {
    generatedAt: now.toISOString(), days,
    totals: {
      accounts: users.length,
      opened: active.length, activePeople: withLogs.length, openedOnly,
      chapters: sum(a => a.chapters), minutes: sum(a => a.minutesTotal),
      inactive: inactive.length, inactivePremium: inactive.filter(i => i.premium).length,
    },
    byDay,
    active: active.slice(0, limit),
    inactive: inactive.slice(0, limit),
  }
}
