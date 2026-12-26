// "G25" / "g0025" / "G0025" → "G0025"; "H3372G" → "H3372G" (o formato dos
// arquivos de public/bible-original/ — no hebraico, uma letra no fim separa
// sentidos do mesmo número). Compartilhado pelo servidor
// (api/_lib/studyGrounding.js) e pelo resumo e pela proposta do estudo.
export function normStrong(s) {
  const m = String(s ?? '').trim().match(/^([GHgh])0*(\d{1,5})([A-Za-z]?)$/)
  return m ? `${m[1].toUpperCase()}${m[2].padStart(4, '0')}${m[3].toUpperCase()}` : null
}
