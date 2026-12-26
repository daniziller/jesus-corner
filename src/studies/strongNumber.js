// "G25" / "g0025" / "G0025" → "G0025" (o formato dos arquivos de
// public/bible-original/). Compartilhado pelo servidor
// (api/_lib/studyGrounding.js) e pelo resumo do estudo.
export function normStrong(s) {
  const m = String(s ?? '').trim().match(/^([GHgh])0*(\d{1,5})$/)
  return m ? `${m[1].toUpperCase()}${m[2].padStart(4, '0')}` : null
}
