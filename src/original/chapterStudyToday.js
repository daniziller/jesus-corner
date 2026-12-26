// chapterStudyToday.js — quais estudos de capítulo a pessoa abriu hoje,
// guardado no aparelho (preferência de uso, como o método da reflexão;
// não é progresso). A Reflexão do dia usa isso para trazer a pergunta do
// estudo que a pessoa acabou de ver. Regras em chapterStudyMath.js.
import { dateKey } from '../utils/dateKey.js'
import { studiedToday, withStudied } from './chapterStudyMath.js'

const KEY = 'jc_chapter_study_today'

function read() {
  try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') } catch { return null }
}

export function markChapterStudied(book, chapter) {
  if (!book || !chapter) return
  try { localStorage.setItem(KEY, JSON.stringify(withStudied(read(), dateKey(), `${book}:${chapter}`))) } catch { /* sem persistência */ }
}

export function chaptersStudiedToday() {
  return studiedToday(read(), dateKey())
}
