// Campanhas — o que o servidor faz com a caixa "campaign_measurement" do
// registro de consentimento (api/record-consent.js).
//
//   No cadastro de quem chegou por um link de anúncio, o app manda a caixa
//   com o código (campaignCode), marcada ou não:
//     - soma 1 em "cadastros" do anúncio (uma soma, sem ligação com a conta);
//     - se a pessoa marcou, guarda o código NA CONTA (account_origin), o
//       que permite contar testes grátis e assinaturas por anúncio.
//   Só vale para conta nova e uma única vez: uma conta antiga que entra
//   neste aparelho depois de clicar num anúncio não conta como cadastro.
//
//   Em Privacidade, desligar manda a caixa sem código e desmarcada: o
//   código sai da conta.
//
// Nenhum dado da pessoa chega ao painel de Campanhas — só os totais.
import { isValidCode, normalizeCode } from '../../src/admin/campaignMath.js'

export const CAMPAIGN_PURPOSE = 'campaign_measurement'
// Conta criada há mais tempo que isso não é "cadastro que veio do anúncio"
// (a folga cobre quem demora uns dias para confirmar o e-mail).
export const SIGNUP_WINDOW_DAYS = 7
const PLATFORMS = ['web', 'google_play', 'app_store']

// Decide o que fazer, sem tocar no banco.
//   { kind: 'none' }                     nada de campanha neste envio
//   { kind: 'drop' }                     não grava a caixa (código inválido,
//                                        conta antiga, repetição)
//   { kind: 'revoke' }                   retirada em Privacidade
//   { kind: 'signup', code, link }       cadastro por anúncio; link = guardar na conta
export function planCampaignConsent({ record, userCreatedAt, alreadyAnswered, now = Date.now() }) {
  if (!record) return { kind: 'none' }
  const raw = record.campaignCode
  if (raw === undefined || raw === null || raw === '') {
    return record.granted ? { kind: 'drop' } : { kind: 'revoke' }
  }
  const code = normalizeCode(raw)
  if (typeof raw !== 'string' || !isValidCode(code) || code !== raw) return { kind: 'drop' }
  const age = now - new Date(userCreatedAt ?? 0).getTime()
  const isNew = Number.isFinite(age) && age <= SIGNUP_WINDOW_DAYS * 24 * 60 * 60 * 1000
  if (!isNew || alreadyAnswered) return { kind: 'drop' }
  return { kind: 'signup', code, link: record.granted === true }
}

// Antes de gravar: a conta já respondeu a esta caixa alguma vez?
export async function hasCampaignAnswer(db, userId) {
  const { data, error } = await db.from('consents').select('id').eq('user_id', userId).eq('purpose', CAMPAIGN_PURPOSE).limit(1)
  if (error) throw new Error(`campaign_answer_read_failed: ${error.message}`)
  return (data ?? []).length > 0
}

// O código existe e está ativo? (Código arquivado ou inventado não conta.)
export async function isActiveCampaign(db, code) {
  const { data, error } = await db.from('campaign_links').select('code, archived_at').eq('code', code).maybeSingle()
  if (error) throw new Error(`campaign_link_read_failed: ${error.message}`)
  return !!data && !data.archived_at
}

// Depois de gravar o consentimento. Falha aqui não desfaz o cadastro: fica
// no log e o número daquele anúncio perde uma unidade.
export async function applyCampaignPlan(db, userId, plan, platform) {
  if (plan.kind === 'revoke') {
    const { error } = await db.from('account_origin').update({ campaign_code: null }).eq('user_id', userId)
    if (error) throw new Error(`campaign_revoke_failed: ${error.message}`)
    return
  }
  if (plan.kind !== 'signup') return
  const { error: countErr } = await db.rpc('record_campaign_signup', { p_code: plan.code })
  if (countErr) throw new Error(`campaign_signup_count_failed: ${countErr.message}`)
  if (!plan.link) return
  // A linha de origem pode ainda não existir (o app a cria ao abrir com a
  // conta entrada, ver record_account_platform): atualiza; se não havia,
  // cria; se o app criou no meio do caminho, atualiza de novo.
  const setCode = () => db.from('account_origin').update({ campaign_code: plan.code }).eq('user_id', userId).select('user_id')
  const first = await setCode()
  if (first.error) throw new Error(`campaign_link_failed: ${first.error.message}`)
  if ((first.data ?? []).length) return
  const where = PLATFORMS.includes(platform) ? platform : 'unknown'
  const { error: insertErr } = await db.from('account_origin').insert({
    user_id: userId, signup_platform: where, last_platform: where === 'unknown' ? null : where, campaign_code: plan.code,
  })
  if (!insertErr) return
  const again = await setCode()
  if (again.error || !(again.data ?? []).length) throw new Error(`campaign_link_failed: ${again.error?.message ?? insertErr.message}`)
}
