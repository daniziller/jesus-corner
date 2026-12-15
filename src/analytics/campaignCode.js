// O código do anúncio pelo qual a pessoa chegou (área Campanhas do painel).
//
// O site manda quem clicou num anúncio para o app com ?c=VD01 no endereço.
// Aqui o código fica guardado só neste aparelho, por até 30 dias, até a
// pessoa criar a conta. No cadastro aparece uma caixa (desmarcada) pedindo
// para ligar o código à conta; a resposta e o código seguem juntos no
// registro de consentimento (src/privacy/consent.js → api/record-consent.js).
// Nada vai para o servidor antes do cadastro.
import { codeSourceFromSearch, isValidCode } from '../admin/campaignMath.js'

export const CAMPAIGN_KEY = 'jc_campaign'
export const CAMPAIGN_TTL_DAYS = 30
const TTL_MS = CAMPAIGN_TTL_DAYS * 24 * 60 * 60 * 1000

// O que vai para o aparelho — e a leitura dele, que descarta código velho,
// malformado ou com data no futuro.
export function storedCampaign(code, now = Date.now()) {
  return JSON.stringify({ code, at: now })
}
export function parseStoredCampaign(raw, now = Date.now()) {
  let saved = null
  try { saved = JSON.parse(raw || 'null') } catch { return '' }
  if (!saved || typeof saved !== 'object' || !isValidCode(saved.code)) return ''
  const age = now - Number(saved.at)
  return Number.isFinite(age) && age >= 0 && age <= TTL_MS ? saved.code : ''
}

// O endereço sem o ?c= (o resto — outros parâmetros e o # do link de
// confirmação de e-mail — fica como estava).
export function searchWithoutCampaign(search) {
  const params = new URLSearchParams(String(search ?? ''))
  params.delete('c')
  const rest = params.toString()
  return rest ? `?${rest}` : ''
}

// Chamado uma vez, quando o app abre (src/main.jsx). Um código novo no
// endereço substitui o anterior: vale o último anúncio clicado.
//
// Com ?c= (link da área Campanhas) o código é guardado na hora. Quando ele
// vem de uma UTM (utm_content, utm_campaign ou utm_id), o app antes
// pergunta ao banco se é um código cadastrado — UTM é usada por muita
// coisa que não é anúncio nosso, e a caixa de campanhas no cadastro só
// deve aparecer para quem veio mesmo de um.
export function captureCampaignFromUrl() {
  try {
    const { search, pathname, hash } = window.location
    const { code, source } = codeSourceFromSearch(search)
    if (!code) return ''
    if (source === 'utm') {
      import('../lib/supabaseClient').then(({ supabase }) => supabase.rpc('campaign_code_active', { p_code: code }))
        .then(({ data }) => { if (data === true) localStorage.setItem(CAMPAIGN_KEY, storedCampaign(code)) })
        .catch(() => {})
      return code
    }
    localStorage.setItem(CAMPAIGN_KEY, storedCampaign(code))
    window.history.replaceState(window.history.state, '', `${pathname}${searchWithoutCampaign(search)}${hash}`)
    return code
  } catch { return '' }
}

export function pendingCampaignCode() {
  try {
    const code = parseStoredCampaign(localStorage.getItem(CAMPAIGN_KEY))
    if (!code) localStorage.removeItem(CAMPAIGN_KEY)
    return code
  } catch { return '' }
}

export function clearCampaignCode() {
  try { localStorage.removeItem(CAMPAIGN_KEY) } catch { /* sem localStorage */ }
}
