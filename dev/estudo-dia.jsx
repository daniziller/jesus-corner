// dev/estudo-dia.jsx — pré-visualização do dia de um estudo por tema SÓ em
// desenvolvimento (http://localhost:5173/dev/estudo-dia.html). Renderiza a
// tela REAL (StudyDayScreen) com um dia já gerado (sem chamar a IA): a
// palavra do dia, o ensino com as fontes e "Entender o trecho".
// Uso: ?livro=Filipenses&cap=4 · &palavra=nao (dia gerado antes da mudança) · &lang=en
import React from 'react'
import { createRoot } from 'react-dom/client'
import '../src/index.css'
import StudyDayScreen from '../src/screens/StudyDayScreen'

const q = new URLSearchParams(window.location.search)
const lang = q.get('lang') === 'en' ? 'en' : 'pt'
const book = q.get('livro') ?? 'Filipenses'
const cap = Number(q.get('cap') ?? 4)
const semPalavra = q.get('palavra') === 'nao'

const day = {
  id: 'd2', book, bookEn: book === 'Filipenses' ? 'Philippians' : book, chStart: cap, chEnd: cap,
  teaching: {
    body: 'Paulo escreve da prisão e, mesmo assim, fala de alegria e de paz. O convite de não andar ansioso não ignora o problema: leva o problema a Deus, em oração, com gratidão.\n\nA paz prometida não é a ausência de dificuldades, mas uma guarda sobre o coração e a mente. Ela não depende de entender tudo — "excede todo entendimento".',
    ...(semPalavra ? {} : { sources: ['Jerônimo', 'João Crisóstomo', 'Matthew Henry'] }),
  },
  anchorVerse: { chapter: cap, verse: 7, text: 'Então vocês experimentarão a paz de Deus, que excede todo entendimento e que guardará seu coração e sua mente em Cristo Jesus.' },
  question: 'O que você tem carregado sozinho que poderia levar a Deus hoje, com gratidão?',
  ...(semPalavra ? {} : { keyWord: { strong: 'G3309', chapter: cap, verse: 6, word: 'μεριμνᾶτε', translit: 'merimnate', why: 'É a mesma palavra que Jesus usa ao falar das aves e dos lírios: a ansiedade puxa a pessoa para vários lados ao mesmo tempo.' } }),
}
const study = { id: 's1', title: 'Ansiedade e confiança', scope: 'Ansiedade', sessions: [{ id: 'd1' }, day, { id: 'd3' }, { id: 'd4' }, { id: 'd5' }, { id: 'd6' }, { id: 'd7' }] }

createRoot(document.getElementById('root')).render(
  <StudyDayScreen
    session={{ lang, hasPremium: true, hasAI: true }} authUser={{ email: 'previa@exemplo.com' }}
    study={study} day={day} dayIndex={1} totalDays={7}
    onBack={() => alert('voltar')} onOpenBiblePassage={(b, c) => alert(`abrir ${b} ${c}`)}
    onStudyUpdated={() => {}} onCompleted={() => alert('concluído')} onSavedForLater={() => alert('salvo')}
  />
)
