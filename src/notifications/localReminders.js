// Lembrete de leitura no app de iPhone (2026-12-09). Dentro do app iOS o
// site roda num WKWebView, que não tem Web Push (nem service worker de
// push): o lembrete escolhido no onboarding e no Perfil nunca chegava. Aqui
// ele vira notificação LOCAL do próprio aparelho (@capacitor/local-
// notifications), agendada para repetir toda semana em cada dia escolhido.
// O texto é o mesmo do envio do servidor (api/send-reading-reminders.js) e
// o horário segue o relógio do aparelho — muda de fuso sozinho.
//
// Mesma interface do Web Push em pushStore.js, que delega para cá quando
// está no app de iPhone. O horário fica guardado no aparelho (é por
// aparelho, como a inscrição de push).
import { LocalNotifications } from '@capacitor/local-notifications'
import { currentLanguage } from '../i18n'

const STORAGE_KEY = 'jc_local_reminder'
// Um id por dia da semana (1 = domingo … 7 = sábado, como o iOS conta).
const WEEKDAY_NUMBER = { Sun: 1, Mon: 2, Tue: 3, Wed: 4, Thu: 5, Fri: 6, Sat: 7 }
const BASE_ID = 7100
const ALL_IDS = Object.values(WEEKDAY_NUMBER).map(n => BASE_ID + n)

export const LOCAL_REMINDER_COPY = {
  pt: { title: 'Hora de ler a Bíblia 📖', body: 'Seu momento com Deus está te esperando — alguns minutos já fazem diferença.' },
  en: { title: 'Time for your Bible reading 📖', body: 'Your moment with God is waiting — a few minutes already make a difference.' },
}

// As notificações de uma semana: uma por dia escolhido, repetindo.
export function buildLocalReminders({ hour, minute, days, lang = 'pt' }) {
  const copy = LOCAL_REMINDER_COPY[lang === 'en' ? 'en' : 'pt']
  return (days ?? [])
    .filter(d => WEEKDAY_NUMBER[d])
    .map(d => ({
      id: BASE_ID + WEEKDAY_NUMBER[d],
      title: copy.title,
      body: copy.body,
      schedule: { on: { weekday: WEEKDAY_NUMBER[d], hour, minute }, repeats: true, allowWhileIdle: true },
      extra: { url: '/' },
    }))
}

function readSaved() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    return saved && Number.isInteger(saved.hour) ? saved : null
  } catch {
    return null
  }
}

export async function localReminderPermissionGranted() {
  try {
    const { display } = await LocalNotifications.checkPermissions()
    return display === 'granted'
  } catch {
    return false
  }
}

// Pede a permissão (o alerta do iOS aparece só na primeira vez).
export async function requestLocalReminderPermission() {
  try {
    const { display } = await LocalNotifications.requestPermissions()
    return display === 'granted'
  } catch {
    return false
  }
}

export async function getLocalReminderSchedule() {
  const saved = readSaved()
  if (!saved) return null
  // Sem permissão (desligada nos Ajustes do iPhone), não há lembrete de fato.
  if (!(await localReminderPermissionGranted())) return null
  return { hour: saved.hour, minute: saved.minute, days: saved.days }
}

async function cancelAll() {
  await LocalNotifications.cancel({ notifications: ALL_IDS.map(id => ({ id })) }).catch(() => {})
}

export async function scheduleLocalReminder({ hour, minute, days, lang }) {
  // O idioma da conta (não o do aparelho antes de entrar): é o das telas.
  const language = lang ?? currentLanguage()
  const granted = await requestLocalReminderPermission()
  if (!granted) {
    throw new Error(language === 'en' ? 'Notifications are turned off in iPhone Settings.' : 'As notificações estão desligadas nos Ajustes do iPhone.')
  }
  await cancelAll()
  const notifications = buildLocalReminders({ hour, minute, days, lang: language })
  if (notifications.length) await LocalNotifications.schedule({ notifications })
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ hour, minute, days, lang: language }))
}

export async function cancelLocalReminder() {
  await cancelAll()
  localStorage.removeItem(STORAGE_KEY)
}
