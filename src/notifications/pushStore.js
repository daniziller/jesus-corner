// Web Push — o lembrete diário de leitura (toggle "Lembretes" em
// ProfileScreen.jsx) de verdade, ao contrário do sino de notificações
// (notificationsStore.js), que só aparece quando a pessoa já abriu o app.
// Push chega mesmo com o app fechado, direto do sistema operacional.
import { supabase } from '../lib/supabaseClient'
import { getSessionUserId } from '../lib/sessionUser'

export function isPushSupported() {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window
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
  if (!isPushSupported()) return false
  const registration = await navigator.serviceWorker.ready
  const subscription = await registration.pushManager.getSubscription()
  return !!subscription
}

// Horário/dias salvos pra ESTE dispositivo, ou null se não estiver
// inscrito — usado pra pré-preencher o seletor em ProfileScreen.jsx.
export async function getMyReminderSchedule() {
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
  if (!isPushSupported()) return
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
  if (!isPushSupported()) return
  const registration = await navigator.serviceWorker.ready
  const subscription = await registration.pushManager.getSubscription()
  if (!subscription) return
  await supabase.from('push_subscriptions').delete().eq('endpoint', subscription.endpoint)
  await subscription.unsubscribe()
}


export { unsubscribeThisDeviceOnly } from './pushDevice.js'
