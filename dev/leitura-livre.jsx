// dev/leitura-livre.jsx — a leitura livre da aba Bíblia SÓ em
// desenvolvimento (http://localhost:5173/dev/leitura-livre.html): a tela
// REAL (ReadingBlockView, modo 'browse') num capítulo, sem conta. Mostra o
// botão do fim do capítulo e, com Premium, "Anotar uma pregação" na folha
// Ferramentas (o lápis do rodapé).
// Uso: ?livro=João&cap=3 · &lang=en · &gratis=1 (sem Premium)
//      ?reflexao=Rute — a página de reflexão do fim do livro (leitura do plano)
import React from 'react'
import { createRoot } from 'react-dom/client'
import '../src/index.css'
import ReadingBlockView from '../src/screens/ReadingBlockView'
import { BIBLE_BLOCKS, SESSIONS_BY_PLAN } from '../src/data/bibleBlocks.js'
import { PassageNavContext } from '../src/original/PassageNavContext'

const q = new URLSearchParams(window.location.search)
const lang = q.get('lang') === 'en' ? 'en' : 'pt'
const book = q.get('livro') ?? 'João'
const cap = Number(q.get('cap') ?? 3)
const hasPremium = q.get('gratis') !== '1'

const reflexao = q.get('reflexao')
const blocks = BIBLE_BLOCKS.map(b => ({ ...b }))
const sessionsByBlock = reflexao ? SESSIONS_BY_PLAN.standard : SESSIONS_BY_PLAN.free
const block = blocks.find(b => b.books.includes(reflexao ?? book))
const target = reflexao
  ? sessionsByBlock[block.id].find(s => s.book === reflexao && s.type === 'reflection')
  : sessionsByBlock[block.id].find(s => s.book === book && s.chStart <= cap && cap <= s.chEnd)
const nav = {
  openPassage: (b, c) => { document.title = `abrir ${b} ${c}` },
  startSermonNote: p => { document.title = `pregação ${p.book} ${p.chapter} ${p.free ? 'livre' : ''}` },
}

createRoot(document.getElementById('root')).render(
  <PassageNavContext.Provider value={nav}>
    <ReadingBlockView
      session={{ lang, hasPremium, hasAI: false, todaysSteps: reflexao ? ['reading', 'reflection'] : [], planQueue: {}, activePlan: { kind: 'fixed' }, plan: { readingMinutes: 15, prayerMinutes: 5, reflectionMinutes: 5 }, todayRoutine: {} }}
      authUser={null}
      blockId={block.id} blocks={blocks} sessionsByBlock={sessionsByBlock}
      mode={reflexao ? 'session' : 'browse'} completedSet={new Set(reflexao ? Array.from({ length: 150 }, (_, i) => `${reflexao}:${i + 1}`) : [])}
      initialSessionId={target.id} initialTextOpen={!reflexao}
      onToggleSession={() => {}} onToggleChapter={() => {}} onBack={() => {}} onCelebrateNow={() => false}
    />
  </PassageNavContext.Provider>,
)
