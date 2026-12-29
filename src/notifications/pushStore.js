// Web Push — o lembrete diário de leitura (toggle "Lembretes" em
// ProfileScreen.jsx) de verdade, ao contrário do sino de notificações
// (notificationsStore.js), que só aparece quando a pessoa já abriu o app.
// Push chega mesmo com o app fechado, direto do sistema operacional.
//
// No app de iPhone não existe Web Push: o mesmo lembrete vira notificação
// local do aparelho (localReminders.js). Cada função abaixo delega para lá
// quando está no app iOS, então quem chama (Perfil, onboarding, App.jsx)
// não precisa saber a diferença.
import { Capacitor } from '@capacitor/core'
import { supabase } from '../lib/supabaseClient'
import { getSessionUserId } from '../lib/sessionUser'
import {
  scheduleLocalReminder, cancelLocalReminder, getLocalReminderSchedule,
  localReminderPermissionGranted, requestLocalReminderPermission,
} from './localReminders'
import { unsubscribeThisDeviceOnly as unsubscribeWebPush } from './pushDevice.js'
import { reminderDaysAfterPlanChange } from './reminderMath'

function isIOSApp() {
  return Capacitor.getPlatform() === 'ios'
}

export function isPushSupported() {
  if (isIOSApp()) return true
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window
}

// A permissão de notificação já foi dada? (sem perguntar)
export async function reminderPermissionGranted() {
  if (isIOSApp()) return localReminderPermissionGranted()
  return typeof Notification !== 'undefined' && Notification.permission === 'granted'
}

// Pergunta a permissão se ainda não foi decidida — usado no onboarding,
// com o motivo na tela. Nunca lança.
export async function requestReminderPermission() {
  if (isIOSApp()) return requestLocalReminderPermission()
  if (typeof Notification === 'undefined') return false
  if (Notification.permission !== 'default') return Notification.permission === 'granted'
  try { return (await Notification.requestPermission()) === 'granted' } catch { return false }
}

// A chave pública do VAPID vem em base64url; a Push API espera um
// Uint8Array — essa é a conversão padrão recomendada pelo MDN.
function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = atob(base64)
  return Uint8Array.from([...rawData].map(c => c.charCodeAt(0)))
}

function getUserId() {
  return getSessionUserId()
}

export const DEFAULT_REMINDER_HOUR = 7
export const DEFAULT_REMINDER_MINUTE = 0
export const DEFAULT_REMINDER_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']

// true se ESTE navegador/dispositivo já está inscrito — não é por conta,
// já que cada aparelho tem sua própria inscrição (ver migration 0027).
export async function isSubscribedToPush() {
  if (isIOSApp()) return !!(await getLocalReminderSchedule())
  if (!isPushSupported()) return false
  const registration = await navigator.serviceWorker.ready
  const subscription = await registration.pushManager.getSubscription()
  return !!subscription
}

// Horário/dias salvos pra ESTE dispositivo, ou null se não estiver
// inscrito — usado pra pré-preencher o seletor em ProfileScreen.jsx.
export async function getMyReminderSchedule() {
  if (isIOSApp()) return getLocalReminderSchedule()
  if (!isPushSupported()) return null
  const registration = await navigator.serviceWorker.ready
  const subscription = await registration.pushManager.getSubscription()
  if (!subscription) return null

  const { data, error } = await supabase
    .from('push_subscriptions')
    .select('reminder_hour, reminder_minute, reminder_days')
    .eq('endpoint', subscription.endpoint)
    .maybeSingle()
  if (error || !data) return null
  return { hour: data.reminder_hour, minute: data.reminder_minute, days: data.reminder_days }
}

// Inscreve (se ainda não estiver) e grava o horário/dias escolhidos. Chamar
// de novo com valores novos, já inscrito, só atualiza a linha — não pede
// permissão nem cria uma inscrição nova (upsert pelo endpoint).
export async function subscribeToPush({
  hour = DEFAULT_REMINDER_HOUR,
  minute = DEFAULT_REMINDER_MINUTE,
  days = DEFAULT_REMINDER_DAYS,
} = {}) {
  if (isIOSApp()) return scheduleLocalReminder({ hour, minute, days })
  if (!isPushSupported()) {
    throw new Error('Este navegador não tem suporte a notificações push.')
  }
  if (Notification.permission === 'denied') {
    throw new Error('As notificações estão bloqueadas nas configurações do navegador.')
  }
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') {
    throw new Error('Permissão de notificação não concedida.')
  }

  const userId = await getUserId()
  if (!userId) throw new Error('Você precisa estar logado.')

  const registration = await navigator.serviceWorker.ready
  let subscription = await registration.pushManager.getSubscription()
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(import.meta.env.VITE_VAPID_PUBLIC_KEY),
    })
  }

  // Guardado no momento da inscrição pra o cron (api/send-reading-reminders.js)
  // calcular quando são a hora escolhida pra essa pessoa, sem precisar de um
  // cron por fuso.
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const save = sub => {
    const json = sub.toJSON()
    return supabase.from('push_subscriptions').upsert({
      user_id: userId,
      endpoint: json.endpoint,
      p256dh: json.keys.p256dh,
      auth: json.keys.auth,
      timezone,
      reminder_hour: hour,
      reminder_minute: minute,
      reminder_days: days,
    }, { onConflict: 'endpoint' })
  }

  let { error } = await save(subscription)
  // 42501 = a RLS barrou: a linha deste endpoint é de OUTRA conta que usou
  // o aparelho antes e não apagou a inscrição ao sair (sessão expirada,
  // app fechado). Troca a inscrição do navegador por uma nova (endpoint
  // novo) e grava de novo; a linha antiga some sozinha no cron quando o
  // serviço de push responder 404/410.
  if (error?.code === '42501') {
    await subscription.unsubscribe().catch(() => {})
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(import.meta.env.VITE_VAPID_PUBLIC_KEY),
    })
    ;({ error } = await save(subscription))
  }
  if (error) throw new Error(error.message)
}

// Mantém o fuso guardado pra ESTE dispositivo igual ao fuso atual do
// aparelho. O cron (api/send-reading-reminders.js) calcula "que horas são
// pra essa pessoa" a partir do `timezone` da linha — que só era gravado no
// momento da inscrição / ao trocar o horário. Sem isso, quem configurou o
// lembrete pras 7h e depois mudou de fuso (viajou, mudou de país, o
// aparelho trocou de fuso sozinho) continuava recebendo às 7h do fuso
// ANTIGO. Chamado no bootstrap do app (fire-and-forget) — só grava se
// realmente mudou, não pede permissão nem recria a inscrição.
export async function syncPushTimezone() {
  // Notificação local segue o relógio do aparelho: nada a sincronizar.
  if (isIOSApp() || !isPushSupported()) return
  const registration = await navigator.serviceWorker.ready
  const subscription = await registration.pushManager.getSubscription()
  if (!subscription) return

  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone
  if (!timezone) return

  const { data, error } = await supabase
    .from('push_subscriptions')
    .select('timezone')
    .eq('endpoint', subscription.endpoint)
    .maybeSingle()
  if (error || !data || data.timezone === timezone) return

  await supabase
    .from('push_subscriptions')
    .update({ timezone })
    .eq('endpoint', subscription.endpoint)
}

export async function unsubscribeFromPush() {
  if (isIOSApp()) return cancelLocalReminder()
  if (!isPushSupported()) return
  const registration = await navigator.serviceWorker.ready
  const subscription = await registration.pushManager.getSubscription()
  if (!subscription) return
  await supabase.from('push_subscriptions').delete().eq('endpoint', subscription.endpoint)
  await subscription.unsubscribe()
}

// A sessão caiu sozinha: o aparelho para de lembrar em nome da conta que
// saiu. No app de iPhone o lembrete é local e não depende de sessão: sem
// isto ele seguia tocando. Nunca lança.
export async function unsubscribeThisDeviceOnly(options) {
  if (!isIOSApp()) return unsubscribeWebPush(options)
  try { await cancelLocalReminder(); return true } catch { return false }
}

// O idioma do app mudou. No envio pelo servidor o texto já sai no idioma da
// conta; o lembrete do iPhone tem o texto gravado no aparelho e precisa ser
// agendado de novo.
export async function updateReminderLanguage(lang) {
  if (!isIOSApp()) return
  const saved = await getLocalReminderSchedule()
  if (saved) await scheduleLocalReminder({ ...saved, lang })
}

// Os dias de leitura mudaram (Ajustar, Tempo de leitura, Organizar): o
// lembrete vai junto, se seguia os dias do plano (reminderMath.js). Não
// pede permissão nem liga um lembrete desligado.
export async function moveReminderToPlanDays(before, after) {
  if (!(await reminderPermissionGranted())) return
  const saved = await getMyReminderSchedule()
  const days = reminderDaysAfterPlanChange(saved?.days, before, after)
  if (days) await subscribeToPush({ hour: saved.hour, minute: saved.minute, days })
}
