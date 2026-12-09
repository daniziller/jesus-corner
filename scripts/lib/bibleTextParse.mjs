// Parte pura de scripts/build-bible-text.mjs: transforma o conteúdo JSON
// de um capítulo da API.Bible (content-type=json) em texto por versículo.
// Separado do script para poder testar sem a chave da API
// (scripts/test-texto-biblico-nlt.mjs).
//
// Três casos que a primeira versão perdia (R6, NLT):
//   1. Versículos agrupados. Quando a tradução junta versículos, o verseId
//      do texto é uma faixa, como "NUM.1.20-NUM.1.21". O script pegava o
//      último número: o texto ia para o 21 e o 20 sumia. Agora o texto fica
//      no PRIMEIRO versículo da faixa, e a faixa é anotada em `spans`.
//   2. Tabelas (Números 1 e 2). As células e as linhas colavam sem espaço:
//      "Tribe LeaderReuben Elizur son of Shedeur". Agora células da mesma
//      linha são separadas por " — ", cada linha começa numa linha nova e o
//      cabeçalho da tabela ("Tribe | Leader") fica de fora.
//   3. Texto sem verseId. Era descartado sem aviso, como se fosse título de
//      seção. Agora, fora dos títulos, ele vai para o versículo do último
//      marcador de versículo; se não há marcador, entra em `warnings`.

// Estilos de bloco que são poesia/fala poética (linha nova dentro do mesmo
// parágrafo): "q", "q1"…, "qm"… e "sp" (rótulo de interlocutor).
export function isLineBreakStyle(style) {
  return typeof style === 'string' && (style.startsWith('q') || style === 'sp')
}

// Títulos e rótulos que não são texto de versículo (USFM): títulos de seção
// (s, s1…, ms…, mr, sr), referências (r), sobrescrito de Salmo (d), rótulo
// de capítulo (cl, cp), créditos (qa), quem fala em Cântico dos Cânticos
// (sp: "Young Woman") etc. Texto sem verseId nesses blocos é descartado em
// silêncio, como sempre foi.
const HEADING_STYLE = /^(s\d*|ms\d*|mr|sr|r|d|sp|cl|cp|qa|mt\d*|mte\d*|imt\d*|is\d*|ip|iot|io\d*|rem|h|toc\d*)$/

export function isHeadingStyle(style) {
  return typeof style === 'string' && HEADING_STYLE.test(style)
}

// "NUM.1.20" → { first: '20', last: '20' }; "NUM.1.20-NUM.1.21" ou
// "NUM.1.20-21" → { first: '20', last: '21' }. Nulo se não der para ler.
export function verseRangeFromId(verseId) {
  if (typeof verseId !== 'string' || !verseId) return null
  const [start, end] = verseId.split('-')
  const first = start.split('.').pop()
  if (!/^\d+$/.test(first)) return null
  const lastRaw = end ? end.split('.').pop() : first
  const last = /^\d+$/.test(lastRaw) ? lastRaw : first
  return { first, last }
}

// O número de um marcador de versículo: attrs.number ("6" ou "20-21") ou,
// na falta, o sid ("NUM 1:6"). Devolve o primeiro número.
export function verseFromMarker(attrs = {}) {
  const raw = attrs.number ?? (typeof attrs.sid === 'string' ? attrs.sid.split(':').pop() : null)
  const m = /^(\d+)/.exec(String(raw ?? ''))
  return m ? m[1] : null
}

const isRow = item => item.name === 'row' || item.attrs?.style === 'tr'
const isCell = item => item.name === 'cell' || /^t[hc]r?c?\d*$/.test(item.attrs?.style ?? '')
const isHeaderCell = item => /^th/.test(item.attrs?.style ?? '')

// Lê os blocos de um capítulo e acrescenta em `out` ({ verses, breaks,
// spans, warnings }) — tudo por número de versículo (string).
export function extractChapter(topLevelBlocks, out = { verses: {}, breaks: {}, spans: {}, warnings: [] }) {
  let markerVerse = null
  for (const block of topLevelBlocks ?? []) {
    if (!block?.items) continue
    const style = block.attrs?.style
    const poetry = isLineBreakStyle(style)
    const state = { isFirstInBlock: true, firstVerseOfBlock: null, pendingSep: null, appended: 0, blockStyle: style, poetry }
    markerVerse = walkItems(block.items, out, state, markerVerse)
    if (state.firstVerseOfBlock != null) out.breaks[state.firstVerseOfBlock] = poetry ? 'L' : 'P'
  }
  return out
}

function append(out, state, verseNum, text) {
  const existing = out.verses[verseNum] ?? ''
  let addition = text
  const first = state.isFirstInBlock
  if (first) {
    state.isFirstInBlock = false
    state.firstVerseOfBlock = verseNum
  }
  if (existing.length > 0) {
    if (state.pendingSep) addition = state.pendingSep + addition.replace(/^\s+/, '')
    else if (first) {
      if (state.poetry) addition = '\n' + addition
      else if (!/\s$/.test(existing) && !/^[\s.,;:!?)'"’”]/.test(addition)) addition = ' ' + addition
    }
  }
  state.pendingSep = null
  state.appended += 1
  out.verses[verseNum] = existing + addition
}

function walkItems(items, out, state, markerVerse) {
  for (const item of items) {
    if (item.type === 'tag' && item.name === 'verse') {
      markerVerse = verseFromMarker(item.attrs) ?? markerVerse
      continue
    }
    if (item.type === 'text') {
      if (!item.text) continue
      const range = verseRangeFromId(item.attrs?.verseId)
      if (range) {
        if (range.last !== range.first) out.spans[range.first] = range.last
        append(out, state, range.first, item.text)
      } else if (!item.text.trim() || isHeadingStyle(state.blockStyle)) {
        // espaço solto ou título de seção: fica de fora
      } else if (markerVerse) {
        append(out, state, markerVerse, item.text)
        out.warnings.push({ kind: 'noVerseIdUsedMarker', verse: markerVerse, text: item.text.slice(0, 60) })
      } else {
        out.warnings.push({ kind: 'noVerseIdDropped', style: state.blockStyle ?? null, text: item.text.slice(0, 60) })
      }
      continue
    }
    if (!item.items) continue
    if (isRow(item)) {
      // Cada linha da tabela começa numa linha nova; o cabeçalho sai.
      state.pendingSep = '\n'
      const before = state.appended
      for (const cell of item.items) {
        if (isCell(cell) && isHeaderCell(cell)) continue
        // Da segunda célula com texto em diante, " — " entre elas.
        if (state.appended > before) state.pendingSep = ' — '
        markerVerse = walkItems(isCell(cell) ? (cell.items ?? []) : [cell], out, state, markerVerse)
      }
      state.pendingSep = null
      continue
    }
    markerVerse = walkItems(item.items, out, state, markerVerse)
  }
  return markerVerse
}

// Versículos que faltam num capítulo: números entre 1 e o maior que não
// têm texto nem estão dentro de uma faixa ("20-21" cobre o 21).
export function missingVerses(chapter) {
  const nums = Object.keys(chapter.verses).map(Number)
  if (nums.length === 0) return []
  const covered = new Set(nums)
  for (const [first, last] of Object.entries(chapter.spans ?? {})) {
    for (let v = Number(first); v <= Number(last); v++) covered.add(v)
  }
  const missing = []
  for (let v = 1; v <= Math.max(...covered); v++) if (!covered.has(v)) missing.push(v)
  return missing
}

// Junta espaços repetidos sem mexer nos "\n" (poesia e linhas de tabela).
export function cleanVerseText(text) {
  return text.replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/^\n+|\n+$/g, '').trim()
}
