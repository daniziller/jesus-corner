// Leitura das linhas do STEPBible-Data (TAHOT, TAGNT, TBESH, TBESG) para
// scripts/build-original-words.mjs. Funções puras: recebem uma linha do
// arquivo (colunas separadas por tab) e devolvem o que interessa, ou null
// para cabeçalhos, comentários e palavras que ficam de fora.

const REF = /^([1-3]?[A-Z][a-z]{1,2})\.(\d+)\.(\d+)(?:\([^)]*\))?#\d+=(\S+)$/

// Acentos de cantilação (U+0591–U+05AF), paseq e sof pasuq: ajudam a
// cantar, mas atrapalham quem só quer ler a palavra. Ficam as vogais.
const CANTILLATION = /[\u0591-\u05AF\u05BD\u05C0\u05C3\u05C6\\]/g
const GREEK_PUNCT = /[.,;·:!?“”‘’"()[\]—–¶⸀-⸅]/g

function parseRef(cell) {
  const m = REF.exec((cell ?? '').trim())
  if (!m) return null
  return { book: m[1], chapter: Number(m[2]), verse: Number(m[3]), type: m[4] }
}

// NT: só o que está no texto crítico (Nestle-Aland, "N" maiúsculo no
// tipo), base das traduções modernas. "K" sozinho é só do Textus Receptus.
export function parseGreekRow(line) {
  const cols = line.split('\t')
  const ref = parseRef(cols[0])
  if (!ref || !ref.type.includes('N')) return null
  const m = /^(.*?)\s*\(([^)]*)\)\s*$/.exec(cols[1] ?? '')
  const word = (m ? m[1] : cols[1] ?? '').replace(GREEK_PUNCT, '').trim()
  const translit = (m ? m[2] : '').replace(GREEK_PUNCT, '').trim()
  const strong = normalizeStrong((cols[3] ?? '').split('=')[0])
  if (!word) return null
  return { book: ref.book, chapter: ref.chapter, verse: ref.verse, word, translit, strong }
}

// AT: o texto de Leningrado ("L…") com as leituras qerê ("Q…"); o ketiv
// ("K…") é o que está escrito mas não se lê, e fica de fora. O número
// principal é o que vem entre chaves — o resto são prefixos (e, o, em…).
export function parseHebrewRow(line) {
  const cols = line.split('\t')
  const ref = parseRef(cols[0])
  if (!ref || !/^[LQ]/.test(ref.type)) return null
  const word = (cols[1] ?? '').replace(/\//g, '').replace(CANTILLATION, '').trim()
  const translit = (cols[2] ?? '').replace(/[/.]/g, '').toLowerCase().trim()
  const main = /\{([^}]+)\}/.exec(cols[4] ?? '')
  const strong = normalizeStrong(main ? main[1] : '')
  if (!word) return null
  return { book: ref.book, chapter: ref.chapter, verse: ref.verse, word, translit, strong }
}

// "H7225G", "G0976", "H1254A"; qualquer outra coisa vira null.
export function normalizeStrong(s) {
  const v = (s ?? '').trim()
  const m = /^([HG])(\d{1,4})([A-Za-z]?)$/.exec(v)
  if (!m) return null
  return `${m[1]}${m[2].padStart(4, '0')}${m[3].toUpperCase()}`
}

// Linha do léxico breve (TBESH/TBESG): a 2ª coluna traz o número
// estendido usado no texto ("H0430G = a Name of"), que separa os sentidos
// de uma mesma palavra (Deus × parte de um nome); depois vêm lema,
// transliteração, classe e sentido curto.
export function parseLexiconRow(line) {
  const cols = line.split('\t')
  if (cols.length < 7) return null
  const strong = normalizeStrong((cols[1] ?? '').split('=')[0])
  if (!strong || !/^[HG]\d/.test((cols[0] ?? '').trim())) return null
  const gloss = (cols[6] ?? '').trim()
  if (!gloss) return null
  const lemma = (cols[3] ?? '').replace(CANTILLATION, '').trim()
  const translit = strong.startsWith('H') ? (cols[4] ?? '').replace(/[/.]/g, '').toLowerCase().trim() : (cols[4] ?? '').trim()
  return { strong, lemma, translit, gloss, kind: wordKind(cols[5]), definition: plainDefinition(cols[7]) }
}

// Definição completa do léxico sem HTML, curta: serve de base para quem
// escreve as explicações das palavras-chave (scripts/data/), não vai ao app.
export function plainDefinition(html, max = 600) {
  const text = (html ?? '').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
  return text.length > max ? `${text.slice(0, max)}…` : text
}

// Classe da palavra pela coluna de gramática do léxico: 'v' verbo,
// 'n' substantivo, 'a' adjetivo, 'p' nome próprio, 'f' palavra de função
// (artigo, preposição, conjunção, pronome, partícula, advérbio…). A folha
// tira as de função da lista principal. Sem classe (só nos verbetes
// extras da Septuaginta) conta como substantivo.
export function wordKind(morph) {
  const m = (morph ?? '').trim()
  if (!m) return 'n'
  if (m.startsWith('N:')) return 'p'
  const cls = m.split(':')[1] ?? ''
  if (/^V/.test(cls)) return 'v'
  if (/^N(?!eg)/.test(cls)) return 'n'
  if (/^A(?![a-z])/i.test(cls) && !/^ADV/i.test(cls)) return 'a'
  return 'f'
}

// Até `max` versículos espalhados pela lista (o primeiro sempre entra),
// para "onde mais aparece" não mostrar só o começo de Gênesis.
export function pickSpreadRefs(refs, max) {
  if (refs.length <= max) return refs.slice()
  const out = []
  for (let i = 0; i < max; i++) out.push(refs[Math.floor((i * refs.length) / max)])
  return out
}
