// Leitura do cross_references.txt do OpenBible.info para
// scripts/build-cross-refs.mjs. Funções puras.

// Abreviações OSIS usadas pelo OpenBible, na ordem canônica (o índice é
// o mesmo de BIBLE_BLOCKS e USFM_CODES).
export const OSIS_BOOKS = [
  'Gen', 'Exod', 'Lev', 'Num', 'Deut', 'Josh', 'Judg', 'Ruth', '1Sam', '2Sam', '1Kgs', '2Kgs', '1Chr', '2Chr', 'Ezra', 'Neh', 'Esth',
  'Job', 'Ps', 'Prov', 'Eccl', 'Song',
  'Isa', 'Jer', 'Lam', 'Ezek', 'Dan', 'Hos', 'Joel', 'Amos', 'Obad', 'Jonah', 'Mic', 'Nah', 'Hab', 'Zeph', 'Hag', 'Zech', 'Mal',
  'Matt', 'Mark', 'Luke', 'John',
  'Acts',
  'Rom', '1Cor', '2Cor', 'Gal', 'Eph', 'Phil', 'Col', '1Thess', '2Thess', '1Tim', '2Tim', 'Titus', 'Phlm', 'Heb', 'Jas', '1Pet', '2Pet', '1John', '2John', '3John', 'Jude',
  'Rev',
]
const INDEX = new Map(OSIS_BOOKS.map((b, i) => [b, i]))

// "Gen.1.1" → [0, 1, 1]; null se não reconhecer.
export function parseOsisRef(s) {
  const m = /^([1-3]?[A-Za-z]+)\.(\d+)\.(\d+)$/.exec((s ?? '').trim())
  if (!m || !INDEX.has(m[1])) return null
  return [INDEX.get(m[1]), Number(m[2]), Number(m[3])]
}

// "Gen.1.1\tProv.8.22-Prov.8.30\t79" → { from, to: [livro, cap, vers, capFim?, versFim?], votes }.
// Trecho que atravessa livros (raro) fica só com o começo.
export function parseCrossRefLine(line) {
  const [fromS, toS, votesS] = (line ?? '').split('\t')
  const from = parseOsisRef(fromS)
  if (!from || !toS) return null
  const [startS, endS] = toS.split('-')
  const start = parseOsisRef(startS)
  if (!start) return null
  const votes = Number.parseInt(votesS, 10)
  if (!Number.isFinite(votes)) return null
  const end = endS ? parseOsisRef(endS) : null
  const to = end && end[0] === start[0] && (end[1] !== start[1] || end[2] !== start[2])
    ? [...start, end[1], end[2]]
    : start
  return { from, to, votes }
}

// As `max` mais votadas com pelo menos `minVotes`; empate fica na ordem
// da Bíblia, para o resultado não mudar de uma geração para outra.
export function topCrossRefs(list, max, minVotes) {
  return list
    .filter(r => r.votes >= minVotes)
    .sort((a, b) => b.votes - a.votes || a.to[0] - b.to[0] || a.to[1] - b.to[1] || a.to[2] - b.to[2])
    .slice(0, max)
    .map(r => r.to)
}
