// dev/conquista.jsx — pré-visualização da imagem de compartilhar uma
// conquista (só desenvolvimento): a nova medalha e o livro completo, lado
// a lado, com a Medalha REAL. ?familia=constancia&degrau=3
import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '../src/index.css'
import Medalha from '../src/components/gamificacao/Medalha'
import { renderAchievementImage } from '../src/gamification/achievementImage'

const q = new URLSearchParams(window.location.search)
const familia = q.get('familia') ?? 'constancia'
const degrau = Number(q.get('degrau') ?? 3)

function App() {
  const ref = useRef(null)
  const [urls, setUrls] = useState([])
  useEffect(() => {
    const a = renderAchievementImage({ kicker: 'Nova conquista', title: 'Firme na rotina', phrase: 'Daniela, você cumpriu a meta em 12 semanas desde setembro.', highlight: 'CONSTÂNCIA · DEGRAU 3 DE 6', medalSvg: ref.current.querySelector('svg') })
    const b = renderAchievementImage({ kicker: 'Livro completo', title: 'Terminei de ler Gênesis.', phrase: 'Seu primeiro livro completo.', seal: { color: '#8E3B2A', kicker: 'Lei', pos: '1/66', sigla: 'Gn', name: 'Gênesis', date: 'Terminado em 26 de dezembro' }, stats: [{ label: 'Capítulos', value: '50' }, { label: 'Em', value: '34 dias' }, { label: 'Tempo', value: '9h40' }] })
    Promise.all([a, b]).then(bs => { setUrls(bs.map(x => URL.createObjectURL(x))); document.title = 'pronto' })
  }, [])
  return (
    <div style={{ display: 'flex', gap: 12, padding: 12 }}>
      <div ref={ref} style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }}><Medalha familia={familia} degrau={degrau} size={420} ganha /></div>
      {urls.map(u => <img key={u} src={u} style={{ width: 420 }} />)}
    </div>
  )
}
createRoot(document.getElementById('root')).render(<App />)
