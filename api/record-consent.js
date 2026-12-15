// Registro de consentimento — art. 6º, X da LGPD ("comprovação da adoção de
// medidas eficazes"). Consentimento sem prova de quando, em que versão do
// texto e a partir de onde não é demonstrável em fiscalização.
//
// Grava no servidor, nunca pelo cliente direto: se o app pudesse inserir na
// tabela, o registro não provaria nada — qualquer um poderia forjar. Por isso
// consents só tem policy de SELECT (ver migration 0025).
//
// A tabela é append-only. Revogar não faz UPDATE: grava uma linha nova com
// granted=false, preservando o histórico.
import { createClient } from '@supabase/supabase-js'
import { POLICY_VERSION } from '../src/privacy/policyVersion.js'
import { CAMPAIGN_PURPOSE, planCampaignConsent, hasCampaignAnswer, isActiveCampaign, applyCampaignPlan } from './_lib/campaignConsent.js'
import { cleanPhone } from '../src/admin/campaignMath.js'

const SUPABASE_URL = process.env.VITE_SUPABASE_URL
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY
const supabaseAdmin = createClient(SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)

// adult: declaração de maioridade (18+). ai_processing: escrita assistida
// (texto da pessoa vai pro modelo, fora do Brasil). weekly_email: e-mail do
// resumo semanal. Ver src/privacy/consent.js e a migração 0083.
// campaign_measurement: ligar à conta o código do anúncio pelo qual a pessoa
// chegou (área Campanhas; api/_lib/campaignConsent.js e a migração 0103).
// ad_contact_email / ad_contact_phone: aceitar contato da equipe de
// divulgação, por canal (migração 0105). O de telefone vem com o número
// (`phone`), que fica em ad_contact_phones; sem número válido não é gravado,
// e desligar apaga o número.
const AD_PHONE_PURPOSE = 'ad_contact_phone'
const PURPOSES = ['terms', 'sensitive_data', 'adult', 'marketing_email', 'public_profile', 'ai_processing', 'weekly_email', CAMPAIGN_PURPOSE, 'ad_contact_email', AD_PHONE_PURPOSE]

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' })

  const authHeader = req.headers.authorization
  if (!authHeader) return res.status(401).json({ error: 'unauthorized' })

  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  })
  const { data: userData, error: userErr } = await supabase.auth.getUser()
  if (userErr || !userData?.user) return res.status(401).json({ error: 'unauthorized' })

  const { consents, policyVersion, platform } = req.body ?? {}
  if (!Array.isArray(consents) || !consents.length || !policyVersion) {
    return res.status(400).json({ error: 'invalid_payload' })
  }

  const invalid = consents.find(c => !PURPOSES.includes(c.purpose) || typeof c.granted !== 'boolean')
  if (invalid) return res.status(400).json({ error: 'invalid_purpose' })
  // Uma resposta por finalidade em cada envio: duas respostas para a mesma
  // coisa não têm uma leitura única.
  if (new Set(consents.map(c => c.purpose)).size !== consents.length) return res.status(400).json({ error: 'invalid_payload' })

  // A versão gravada é a do servidor, não a que o app mandou: um app
  // desatualizado não consegue registrar aceite de uma versão que não viu.
  // Vem antes da conferência de idade: um app antigo (sem a caixa de
  // maioridade) precisa receber o 409 — é ele que faz o app novo se
  // recarregar (ConsentRefreshScreen) — e não um 400 que parece erro.
  if (String(policyVersion) !== POLICY_VERSION) return res.status(409).json({ error: 'policy_version_mismatch' })

  // Idade mínima (18+) conferida aqui, no servidor: aceitar os termos exige
  // a declaração de maioridade no mesmo envio. Sem ela, nada é gravado — e
  // sem termos gravados o app não deixa entrar (needsConsentRefresh).
  const grantsTerms = consents.some(c => c.purpose === 'terms' && c.granted)
  const declaresAdult = consents.some(c => c.purpose === 'adult' && c.granted)
  if (grantsTerms && !declaresAdult) return res.status(400).json({ error: 'adult_required' })

  // O IP compõe a prova de origem do ato. x-forwarded-for pode trazer uma
  // cadeia de proxies — o primeiro endereço é o do cliente.
  const ip = (req.headers['x-forwarded-for'] ?? '').split(',')[0].trim() || null

  // Campanhas: decide antes de gravar (a caixa só vale para conta nova, uma
  // vez, com código ativo). Não dá para decidir? Segue sem ela — o resto do
  // consentimento não pode ficar preso a isso.
  const campaignRecord = consents.find(c => c.purpose === CAMPAIGN_PURPOSE)
  let campaignPlan = { kind: 'none' }
  if (campaignRecord) {
    try {
      campaignPlan = planCampaignConsent({
        record: campaignRecord,
        userCreatedAt: userData.user.created_at,
        alreadyAnswered: campaignRecord.campaignCode ? await hasCampaignAnswer(supabaseAdmin, userData.user.id) : false,
      })
      if (campaignPlan.kind === 'signup' && !(await isActiveCampaign(supabaseAdmin, campaignPlan.code))) campaignPlan = { kind: 'drop' }
    } catch (err) {
      console.error('record-consent: campanha não conferida:', err.message)
      campaignPlan = { kind: 'drop' }
    }
  }
  // Contato por telefone: só vale com um número que pareça telefone — e com
  // o número guardado. Por isso o número é gravado ANTES do registro: se não
  // gravar, a autorização desse canal não é registrada (o resto segue).
  const phoneRecord = consents.find(c => c.purpose === AD_PHONE_PURPOSE)
  const phone = phoneRecord?.granted ? cleanPhone(phoneRecord.phone) : ''
  let dropPhone = Boolean(phoneRecord?.granted && !phone)
  if (phoneRecord?.granted && phone) {
    const { error: phoneErr } = await supabaseAdmin.from('ad_contact_phones').upsert({ user_id: userData.user.id, phone, updated_at: new Date().toISOString() })
    if (phoneErr) {
      console.error('record-consent: telefone de contato não gravado:', phoneErr.message)
      dropPhone = true
    }
  }
  const toRecord = consents.filter(c => !(campaignPlan.kind === 'drop' && c.purpose === CAMPAIGN_PURPOSE) && !(dropPhone && c.purpose === AD_PHONE_PURPOSE))
  // `campaign`: se este envio contou como cadastro vindo de anúncio — o app
  // usa para seguir (ou não) os passos seguintes (analytics/campaignTrack.js).
  const campaign = campaignRecord?.campaignCode ? campaignPlan.kind === 'signup' : undefined
  // `phone`: se o canal telefone ficou ligado neste envio (só vem quando o
  // envio pediu para ligar).
  const phoneSaved = phoneRecord?.granted ? !dropPhone : undefined
  if (!toRecord.length) return res.status(200).json({ ok: true, recorded: 0, campaign, phone: phoneSaved })

  const rows = toRecord.map(c => ({
    user_id: userData.user.id,
    purpose: c.purpose,
    granted: c.granted,
    policy_version: POLICY_VERSION,
    ip,
    user_agent: (req.headers['user-agent'] ?? '').slice(0, 500) || null,
  }))

  const { error } = await supabaseAdmin.from('consents').insert(rows)
  if (error) {
    console.error('record-consent: falha ao gravar:', error.message)
    return res.status(500).json({ error: 'insert_failed' })
  }

  // Desligou o canal: o número é apagado. A retirada já está registrada (é
  // ela que tira a pessoa da lista); se apagar falhar, tenta de novo e avisa
  // no log — sem prender o resto.
  if (phoneRecord && !phoneRecord.granted) {
    const erase = () => supabaseAdmin.from('ad_contact_phones').delete().eq('user_id', userData.user.id)
    let { error: eraseErr } = await erase()
    if (eraseErr) ({ error: eraseErr } = await erase())
    if (eraseErr) console.error('record-consent: telefone de contato não apagado:', eraseErr.message)
  }

  try {
    await applyCampaignPlan(supabaseAdmin, userData.user.id, campaignPlan, platform)
  } catch (err) {
    console.error('record-consent: campanha não aplicada:', err.message)
  }

  return res.status(200).json({ ok: true, recorded: rows.length, campaign, phone: phoneSaved })
}
