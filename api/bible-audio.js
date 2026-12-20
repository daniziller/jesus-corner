// Áudio gravado de um capítulo — a Nova Almeida Atualizada (NAA) narrada,
// da API.Bible. Toca na leitura em português (src/audio/recordedBible.js):
// no "Ouvir o capítulo" e no modo "Prefiro só ouvir".
//
// GET /api/bible-audio?chapter=GEN.1 → { url, expiresAt, copyright, fumsToken }
//
// A chave da API.Bible fica só aqui (API_BIBLE_KEY nas variáveis da
// Vercel). A resposta é um link assinado do MP3 que vale cerca de uma
// hora; o app toca direto dele e guarda o link na memória até vencer.
// Só Premium (ou teste grátis), como no app (planFeatures.js, 2026-12-15):
// a gravação não tem custo por uso, mas a cota de pedidos da API é do app,
// e conta grátis não ouve nada.
import { createClient } from '@supabase/supabase-js'
import { NAA_AUDIO_BIBLE_ID, parseChapterId, audioPayload } from './_lib/bibleAudio.js'
import { fetchEntitlement } from './_lib/entitlement.js'

const SUPABASE_URL = process.env.VITE_SUPABASE_URL
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY
const API_KEY = process.env.API_BIBLE_KEY

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).json({ error: 'method_not_allowed' })
  }
  res.setHeader('Cache-Control', 'private, no-store')

  const authHeader = req.headers.authorization
  if (!authHeader) return res.status(401).json({ error: 'unauthorized' })
  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  })
  const { data: userData, error: userErr } = await supabase.auth.getUser()
  if (userErr || !userData?.user) return res.status(401).json({ error: 'unauthorized' })
  const ent = await fetchEntitlement(supabase, userData.user.id)
  if (!ent.hasPremium) return res.status(403).json({ error: 'subscription_required' })

  const chapter = parseChapterId(req.query?.chapter)
  if (!chapter) return res.status(400).json({ error: 'bad_request' })

  if (!API_KEY) {
    console.error('[bible-audio] API_BIBLE_KEY não configurada')
    return res.status(503).json({ error: 'audio_unavailable' })
  }

  try {
    const apiRes = await fetch(
      `https://rest.api.bible/v1/audio-bibles/${NAA_AUDIO_BIBLE_ID}/chapters/${chapter.id}`,
      { headers: { 'api-key': API_KEY } },
    )
    if (apiRes.status === 404) return res.status(404).json({ error: 'not_found' })
    if (!apiRes.ok) {
      console.error('[bible-audio] API.Bible respondeu', apiRes.status, chapter.id)
      return res.status(502).json({ error: 'upstream_error' })
    }
    const payload = audioPayload(await apiRes.json())
    if (!payload) return res.status(502).json({ error: 'upstream_error' })
    return res.status(200).json(payload)
  } catch (err) {
    console.error('[bible-audio] falha ao buscar', chapter.id, err.message)
    return res.status(502).json({ error: 'upstream_error' })
  }
}
