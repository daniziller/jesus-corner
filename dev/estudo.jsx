// dev/estudo.jsx — pré-visualização do "Estudo do capítulo" SÓ em
// desenvolvimento (http://localhost:5173/dev/estudo.html). Renderiza a folha
// REAL (ChapterStudySheet) com os arquivos de public/bible-context/, sem conta.
//
// Uso: ?livro=João&cap=3 · &ate=4 (sessão com vários capítulos) · &lang=en
import React from 'react'
import { createRoot } from 'react-dom/client'
import '../src/index.css'
import ChapterStudySheet from '../src/screens/ChapterStudySheet'

const q = new URLSearchParams(window.location.search)
const lang = q.get('lang') === 'en' ? 'en' : 'pt'
const book = q.get('livro') ?? 'João'
const chStart = Number(q.get('cap') ?? 3)
const chEnd = Number(q.get('ate') ?? chStart)
const versionId = lang === 'en' ? 'en-nlt' : 'pt-nvt'

createRoot(document.getElementById('root')).render(
  <ChapterStudySheet lang={lang} book={book} chStart={chStart} chEnd={chEnd} versionId={versionId} onClose={() => {}} onReadChapter={ref => { document.title = 'ler:' + ref.join('.') }} />
)
