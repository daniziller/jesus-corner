// De onde a conta está usando o app (painel do admin: "Contas por origem").
// Grava em account_origin pela RPC record_account_platform
// (supabase/migrations/0100_origem_da_conta.sql): a primeira vez vira a
// origem da conta; as seguintes só atualizam "onde abriu por último".
// Best-effort e uma vez por abertura do app: se falhar, o app segue igual.
import { supabase } from '../lib/supabaseClient'
import { isIOSApp } from '../billing/subscriptionStore'
import { isPlayApp } from '../billing/playApp'

// 'app_store' (app do iPhone) | 'google_play' (app da Play) | 'web'
export function currentPlatform({ ios = isIOSApp(), play = isPlayApp() } = {}) {
  if (ios) return 'app_store'
  if (play) return 'google_play'
  return 'web'
}

const recorded = new Set()

export async function recordAccountPlatform(userId) {
  if (!userId || recorded.has(userId)) return
  recorded.add(userId)
  lastPresenceMs = Date.now()
  try {
    await supabase.rpc('record_account_platform', { p_platform: currentPlatform() })
  } catch { /* sem rede, banco sem a migração: tenta de novo na próxima abertura */ }
}

// "Quantas pessoas estão online" no painel do admin: enquanto o app está
// na frente, renova o "último acesso" a cada PRESENCE_INTERVAL_MS (o App
// chama pelo useAtualizarSozinho, que só roda com a tela visível). O
// painel conta quem deu sinal nos últimos ONLINE_WINDOW_MS
// (api/_lib/liveView.js). Mesma RPC da origem da conta: nada novo no banco.
export const PRESENCE_INTERVAL_MS = 2 * 60 * 1000
let lastPresenceMs = 0

export function presenceDue(nowMs, lastMs, minGapMs = 60 * 1000) {
  return nowMs - lastMs >= minGapMs
}

export async function recordPresence(userId, nowMs = Date.now()) {
  if (!userId || !presenceDue(nowMs, lastPresenceMs)) return
  lastPresenceMs = nowMs
  try {
    await supabase.rpc('record_account_platform', { p_platform: currentPlatform() })
  } catch { /* sem rede: o próximo sinal tenta de novo */ }
}
