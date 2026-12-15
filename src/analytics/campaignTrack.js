// Campanhas — os passos depois do cadastro de quem chegou por um anúncio.
//
// A agência precisa saber, por anúncio, quantas pessoas abriram o app,
// voltaram no 3º e no 7º dia, começaram o teste grátis e assinaram. Para
// contar isso de TODOS (e não só de quem marcou a caixa no cadastro) sem
// ligar o anúncio à conta, quem guarda o código é o aparelho:
//
//   1. No cadastro, o código do anúncio sai de `jc_campaign`
//      (campaignCode.js) e passa para cá, preso à conta que se cadastrou.
//   2. Quando o app abre com essa conta, ele avisa o servidor
//      (api/campaign-ping.js), que confere na conta o que aconteceu e soma
//      no anúncio. É uma soma: o servidor não guarda de qual anúncio a
//      conta veio.
//   3. Depois de TRACK_DAYS dias do cadastro o código é apagado do aparelho.
//
// Trocar de aparelho, limpar os dados do navegador ou instalar o app pela
// loja depois de clicar no anúncio perde o código: esses passos deixam de
// ser contados para aquele anúncio.
import { supabase } from '../lib/supabaseClient'
import { apiUrl } from '../lib/apiUrl'
import { brazilDay } from '../admin/campaignMath.js'
import { newTrack, parseTrack, trackBelongsTo, shouldPing } from './campaignTrackRules.js'
import { pendingCampaignCode } from './campaignCode.js'

export const TRACK_KEY = 'jc_campaign_track'
export const STARTED_KEY = 'jc_campaign_started'

function read() {
  try {
    const track = parseTrack(localStorage.getItem(TRACK_KEY))
    if (!track) localStorage.removeItem(TRACK_KEY)
    return track
  } catch { return null }
}
function write(track) {
  try { localStorage.setItem(TRACK_KEY, JSON.stringify(track)) } catch { /* sem localStorage */ }
}
export function clearCampaignTrack() {
  try { localStorage.removeItem(TRACK_KEY) } catch { /* sem localStorage */ }
}

// Chamado quando o registro de consentimento do cadastro leva o código do
// anúncio (src/privacy/consent.js). O mesmo código de novo não zera o que
// já foi contado.
export function startCampaignTrack(code, owner) {
  const current = read()
  const next = newTrack(code, owner)
  if (!next) return
  if (current?.code === code) { next.counted = current.counted; next.savedAt = current.savedAt }
  write(next)
}

// Chamado quando o app abre com sessão e quando o teste/assinatura muda
// (src/App.jsx). Falha em silêncio: é só medição.
let inFlight = false
export async function pingCampaign({ changed = false } = {}) {
  if (inFlight) return
  const track = read()
  if (!track) return
  inFlight = true
  try {
    const { data: { session } } = await supabase.auth.getSession()
    if (!session?.user || !trackBelongsTo(track, session.user)) return
    if (!shouldPing(track, { today: brazilDay(Date.now()), changed })) return
    const res = await fetch(apiUrl('/api/campaign-ping'), {
      method: 'POST',
      headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: track.code, counted: track.counted }),
    })
    if (!res.ok) return
    const body = await res.json()
    if (body.done) { clearCampaignTrack(); return }
    write({ code: track.code, savedAt: track.savedAt, userId: session.user.id, counted: Array.isArray(body.counted) ? body.counted : track.counted, lastPing: brazilDay(Date.now()) })
  } catch { /* sem rede: tenta na próxima abertura */ } finally {
    inFlight = false
  }
}

// "Cadastro iniciado": a tela de cadastro abriu para quem chegou por um
// link de anúncio. Uma vez por aparelho e por código; sem conta, sem
// identificação (mesma ideia da visita ao site).
export function recordCampaignSignupStart() {
  try {
    const code = pendingCampaignCode()
    if (!code || localStorage.getItem(STARTED_KEY) === code) return
    localStorage.setItem(STARTED_KEY, code)
    supabase.rpc('record_campaign_signup_start', { p_code: code }).then(() => {}, () => {})
  } catch { /* sem localStorage */ }
}
