// GET /baixar (vercel.json reescreve para cá) — o link dos anúncios que
// leva cada pessoa à loja do aparelho dela: App Store no iPhone, Google
// Play no Android, o app na web no computador. Com ?c=CÓDIGO (área Campanhas do
// painel) o clique conta como visita do anúncio, sem identificar ninguém.
// A regra está em api/_lib/storeRedirect.js.
import { createClient } from '@supabase/supabase-js'
import { storeUrl, cleanCode, deviceFromUserAgent, appleLookupLive } from './_lib/storeRedirect.js'

const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)

// Conta a visita sem atrasar o redirecionamento mais que um instante.
async function countVisit(code) {
  if (!code) return
  try {
    await Promise.race([
      supabase.rpc('record_campaign_visit', { p_code: code }),
      new Promise(resolve => setTimeout(resolve, 800)),
    ])
  } catch (err) {
    console.error('[baixar] não contou a visita:', err?.message ?? err)
  }
}

// O app já está na App Store? Pergunta à Apple e guarda a resposta por 10
// min nesta instância (com o app fora da loja o link leva ao app na web).
// Sem resposta a tempo: trata como fora da loja — o app na web sempre abre.
const APPLE_CHECK_MS = 10 * 60 * 1000
let appleCache = { at: 0, live: false }
async function appleIsLive(appleId) {
  if (!/^\d{6,12}$/.test(String(appleId ?? ''))) return false
  if (Date.now() - appleCache.at < APPLE_CHECK_MS) return appleCache.live
  try {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 1500)
    const resp = await fetch(`https://itunes.apple.com/lookup?id=${appleId}&country=br`, { signal: ctrl.signal })
    clearTimeout(timer)
    const live = resp.ok && appleLookupLive(await resp.json(), appleId)
    appleCache = { at: Date.now(), live }
    return live
  } catch (err) {
    console.error('[baixar] não consultou a App Store:', err?.message ?? err)
    return false
  }
}

export default async function handler(req, res) {
  const code = cleanCode(req.query?.c)
  const userAgent = req.headers['user-agent']
  const appleId = process.env.APPLE_APP_APPLE_ID
  const [appleLive] = await Promise.all([
    deviceFromUserAgent(userAgent) === 'ios' ? appleIsLive(appleId) : true,
    countVisit(code),
  ])
  const { url } = storeUrl({ userAgent, code, appleId, appleLive })
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Vary', 'User-Agent')
  res.redirect(302, url)
}
