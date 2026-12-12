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
  try {
    await supabase.rpc('record_account_platform', { p_platform: currentPlatform() })
  } catch { /* sem rede, banco sem a migração: tenta de novo na próxima abertura */ }
}
