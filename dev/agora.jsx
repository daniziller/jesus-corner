// dev/agora.jsx — pré-visualização do cartão "Agora" do painel do admin SÓ
// em desenvolvimento (http://localhost:5173/dev/agora.html). `vite build`
// só empacota index.html, então nada daqui vai pra produção.
// Uso: ?estado=exemplo|vazio|erro · &tela=celular · &lang=en
import React from 'react'
import { createRoot } from 'react-dom/client'
import '../src/index.css'
import LiveCard from '../src/admin/LiveCard'

const q = new URLSearchParams(window.location.search)
const estado = q.get('estado') ?? 'exemplo'
const lang = q.get('lang') === 'en' ? 'en' : 'pt'
const compact = q.get('tela') === 'celular'
const agora = Date.now()
const ago = min => new Date(agora - min * 60000).toISOString()

const exemplo = {
  generatedAt: new Date(agora).toISOString(), windowMin: 5,
  online: { total: 7, byPlatform: { web: 3, google_play: 3, app_store: 1 } },
  signups: [
    { userId: '1', email: 'maria.souza@exemplo.com', name: 'Maria', at: ago(3), platform: 'google_play', confirmed: true, online: true },
    { userId: '2', email: 'joao@exemplo.com', name: null, at: ago(48), platform: 'web', confirmed: false, online: false },
    { userId: '3', email: 'ana.paula@exemplo.com', name: 'Ana Paula', at: ago(190), platform: 'app_store', confirmed: true, online: true },
    { userId: '4', email: 'pedro@exemplo.com', name: 'Pedro', at: ago(60 * 30), platform: 'web', confirmed: true, online: false },
    { userId: '5', email: null, name: null, at: ago(60 * 52), platform: null, confirmed: true, online: false },
  ],
}
const vazio = { generatedAt: new Date(agora).toISOString(), windowMin: 5, online: { total: 0, byPlatform: { web: 0, google_play: 0, app_store: 0 } }, signups: [] }
const fetchLive = () => (estado === 'erro' ? Promise.reject(new Error('x')) : Promise.resolve(estado === 'vazio' ? vazio : exemplo))

createRoot(document.getElementById('root')).render(
  <div style={{ background: 'var(--bento-bg, #f3efe9)', minHeight: '100vh', padding: compact ? 12 : 32, maxWidth: compact ? 390 : 1100 }}>
    <LiveCard lang={lang} compact={compact} fetchLive={fetchLive} />
  </div>,
)
