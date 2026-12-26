// Rastreamento do funil de onboarding (ver supabase/migrations/0022/0023) —
// sessionId anônimo porque a conta só existe a partir do passo de cadastro,
// sem isso não daria pra contar quem abandona antes de criar conta.
// Best-effort: nunca deve travar nem atrasar a experiência do onboarding.
import { getAppLanguage } from '../i18n/appLanguageStore'
import { supabase } from '../lib/supabaseClient'
import { apiUrl } from '../lib/apiUrl'
import { currentPlatform } from './accountPlatform'
import { isAutomatedClient, freshDeviceId } from '../../api/_lib/onboardingTracking.js'

// Um id por aparelho (localStorage), não por abertura: antes era
// sessionStorage, e cada vez que a pessoa fechava e abria o app contava
// como alguém novo na boas-vindas (análise de 2026-12-26).
const DEVICE_KEY = 'jc_onboarding_device'

// O id vale 90 dias (freshDeviceId): depois disso o aparelho ganha outro,
// para não guardar um identificador fixo para sempre.
function getSessionId() {
  try {
    const now = Date.now()
    let entry = freshDeviceId(localStorage.getItem(DEVICE_KEY), now)
    if (!entry) entry = { id: crypto.randomUUID(), at: now }
    localStorage.setItem(DEVICE_KEY, JSON.stringify(entry))
    return entry.id
  } catch {
    return null
  }
}

function automated() {
  try {
    return isAutomatedClient({ userAgent: navigator.userAgent, webdriver: navigator.webdriver })
  } catch {
    return false
  }
}

// O evento só fica ligado a uma conta quando vem com a sessão dela (o
// servidor confere o token — revisão de LGPD, 2026-11-18: antes qualquer um
// gravava eventos com o id de outra pessoa).
export function trackOnboardingEvent(step, { userId } = {}) {
  if (automated()) return
  const sessionId = getSessionId()
  if (!sessionId) return
  const language = getAppLanguage() === 'en' ? 'en' : 'pt'
  let platform = 'web'
  try { platform = currentPlatform() } catch { /* fica web */ }
  const send = token => {
    try {
      fetch(apiUrl('/api/track-onboarding-event'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ sessionId, step, userId: userId ?? null, language, platform }),
        keepalive: true,
      }).catch(() => {})
    } catch {
      // ambiente sem fetch/sessionStorage (ex: SSR) — ignora silenciosamente
    }
  }
  if (!userId) { send(null); return }
  supabase.auth.getSession().then(({ data }) => send(data?.session?.access_token ?? null)).catch(() => send(null))
}
