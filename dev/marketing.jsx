// dev/marketing.jsx — pré-visualização da aba Marketing do painel SÓ em
// desenvolvimento (http://localhost:5173/dev/marketing.html), com números
// de exemplo montados pela mesma regra do servidor (api/_lib/marketingView.js).
// `vite build` só empacota index.html, então nada daqui vai pra produção.
// Uso: ?estado=exemplo|vazio|erro · &tela=celular · &lang=en
import React from 'react'
import { createRoot } from 'react-dom/client'
import '../src/index.css'
import MarketingSection from '../src/admin/MarketingSection'
import { fetchMarketing } from './marketingExemplo'

const q = new URLSearchParams(window.location.search)
const lang = q.get('lang') === 'en' ? 'en' : 'pt'
const compact = q.get('tela') === 'celular'
createRoot(document.getElementById('root')).render(
  <div style={{ background: 'var(--bento-bg)', minHeight: '100vh', maxWidth: compact ? 390 : 1100, margin: '0 auto' }}>
    <MarketingSection lang={lang} compact={compact} fetchMarketing={fetchMarketing} />
  </div>
)
