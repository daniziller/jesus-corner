// dev/estudo-fim.jsx — pré-visualização do "Estudo concluído" SÓ em
// desenvolvimento (http://localhost:5173/dev/estudo-fim.html): a tela REAL
// (StudyCompleteScreen) com um estudo de 7 dias sobre ansiedade — as
// palavras que a pessoa conheceu e quem acompanhou o estudo. Duas
// respostas só, para não chamar a IA (a síntese pede 3 ou mais).
// Uso: &lang=en
import React from 'react'
import { createRoot } from 'react-dom/client'
import '../src/index.css'
import StudyCompleteScreen from '../src/screens/StudyCompleteScreen'

const lang = new URLSearchParams(window.location.search).get('lang') === 'en' ? 'en' : 'pt'
const d = (book, bookEn, ch, anchor, extra = {}) => ({ book, bookEn, chStart: ch, chEnd: ch, anchorVerse: { chapter: ch, verse: anchor }, durationSeconds: 900, completedAt: '2026-12-20T10:00:00Z', ...extra })
const sessions = [
  d('Mateus', 'Matthew', 6, 34, { answer: 'Eu me preocupo com o amanhã o tempo todo.', keyWord: { strong: 'G3309', chapter: 6, verse: 25 } }),
  d('Filipenses', 'Philippians', 4, 7),
  d('Salmos', 'Psalms', 23, 4),
  d('1 Pedro', '1 Peter', 5, 7),
  d('Isaías', 'Isaiah', 41, 10),
  d('João', 'John', 14, 27),
  d('Salmos', 'Psalms', 46, 10, { answer: 'Quero aprender a ficar em silêncio diante de Deus.' }),
]
createRoot(document.getElementById('root')).render(
  <StudyCompleteScreen
    session={{ lang, userName: 'Daniela', myGroups: [{ groupId: 'g1', name: 'Células de quinta' }], routineModules: ['prayer', 'reading', 'study', 'reflection'] }}
    study={{ id: 's1', title: 'Ansiedade e confiança', sessions }} returnedDays={null}
    day={sessions[6]} dayIndex={6}
    onChooseAnother={() => {}} onOnlyReadingForNow={() => {}} onBackToPlan={() => {}}
  />
)
