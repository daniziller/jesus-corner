// GET /baixar (vercel.json reescreve para cá) — o link dos anúncios que
// leva cada pessoa à loja do aparelho dela: App Store no iPhone, Google
// Play no Android, o app na web no computador. Com ?c=CÓDIGO (área Campanhas do
// painel) o clique conta como visita do anúncio, sem identificar ninguém.
// A regra está em api/_lib/storeRedirect.js.
import { createClient } from '@supabase/supabase-js'
import { storeUrl, cleanCode } from './_lib/storeRedirect.js'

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

// O app está na App Store desde 24/12/2026: o iPhone vai direto para a loja.
// (Antes o servidor perguntava à Apple se o app já estava publicado e, se
// não, mandava para o app na web — storeUrl ainda aceita appleLive=false.)

export default async function handler(req, res) {
  const code = cleanCode(req.query?.c)
  const userAgent = req.headers['user-agent']
  const appleId = process.env.APPLE_APP_APPLE_ID
  await countVisit(code)
  const { url } = storeUrl({ userAgent, code, appleId })
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Vary', 'User-Agent')
  res.redirect(302, url)
}
