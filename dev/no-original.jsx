// dev/no-original.jsx — pré-visualização da folha "No original" SÓ em
// desenvolvimento (http://localhost:5173/dev/no-original.html). Renderiza a
// folha REAL (OriginalWordsSheet) com os arquivos de public/, sem conta.
//
// Uso: ?livro=Gênesis&cap=1&vers=1,2 · &lang=en · &aba=links · &aberta=1 (abre a 2ª palavra)
import React, { useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import '../src/index.css'
import OriginalWordsSheet from '../src/screens/OriginalWordsSheet'

const q = new URLSearchParams(window.location.search)
const lang = q.get('lang') === 'en' ? 'en' : 'pt'
const book = q.get('livro') ?? 'João'
const chapter = Number(q.get('cap') ?? 3)
const verses = (q.get('vers') ?? '16').split(',').map(Number)
const versionId = lang === 'en' ? 'en-nlt' : 'pt-nvt'

function Preview() {
  useEffect(() => {
    let tabDone = q.get('aba') !== 'links'
    let rowDone = !q.get('aberta')
    const t = setInterval(() => {
      const tabs = document.querySelectorAll('[role="tab"]')
      if (!tabDone && tabs[1]) { tabs[1].click(); tabDone = true }
      const rows = document.querySelectorAll('[aria-expanded]')
      if (!rowDone && rows[1]) { rows[1].click(); rowDone = true }
      if (tabDone && rowDone) clearInterval(t)
    }, 300)
    return () => clearInterval(t)
  }, [])
  return <OriginalWordsSheet lang={lang} book={book} chapter={chapter} verses={verses} versionId={versionId} onClose={() => {}} />
}
createRoot(document.getElementById('root')).render(<Preview />)
