// Áudio gravado da Bíblia via API.Bible (ver api/bible-audio.js). Parte
// sem rede, testada em scripts/test-on-the-go.mjs.
import { USFM_CODES } from '../../src/data/usfmCodes.js'

// Nova Almeida Atualizada em áudio (Sociedade Bíblica do Brasil), licença
// comercial pela API.Bible.
export const NAA_AUDIO_BIBLE_ID = 'ebc642c4583c4ea1-01'

// "GEN.1" → { book: 'GEN', chapter: 1 }. Só livros USFM conhecidos e
// capítulos de 1 a 150 (Salmos é o maior); o resto é nulo, para nunca
// repassar texto livre à API.
export function parseChapterId(raw) {
  const m = /^([1-3A-Z]{3})\.(\d{1,3})$/.exec(String(raw ?? '').trim())
  if (!m || !USFM_CODES.includes(m[1])) return null
  const chapter = Number(m[2])
  if (chapter < 1 || chapter > 150) return null
  return { book: m[1], chapter, id: `${m[1]}.${chapter}` }
}

// O que o app recebe da resposta da API: o link temporário do MP3, quando
// ele vence (segundos, Unix), o aviso de direitos e o token de uso (FUMS).
export function audioPayload(apiJson) {
  const data = apiJson?.data
  if (!data?.resourceUrl || !/^https:\/\//.test(data.resourceUrl)) return null
  return {
    url: data.resourceUrl,
    expiresAt: Number(data.expiresAt) || null,
    copyright: data.copyright ?? null,
    fumsToken: apiJson?.meta?.fumsToken ?? null,
  }
}
