// dev/campanhas.jsx — pré-visualização da área Campanhas do painel SÓ em
// desenvolvimento (http://localhost:5173/dev/campanhas.html). `vite build`
// só empacota index.html, então nada daqui vai pra produção.
//
// Renderiza a tela REAL (CampaignsSection) com dados de exemplo na memória,
// no lugar do servidor — o painel de verdade exige conta e segunda etapa.
//
// Uso: ?estado=exemplo|vazio|erro · &tela=celular · &lang=en ·
//      &papel=agencia (sem a lista de contato; &contatos=sim libera) · &contatos=vazio
import React from 'react'
import { createRoot } from 'react-dom/client'
import '../src/index.css'
import CampaignsSection from '../src/admin/CampaignsSection'
import { api, lang, compact } from './campanhasExemplo'

createRoot(document.getElementById('root')).render(
  <div style={{ minHeight: '100vh', background: 'var(--bento-bg)' }}>
    <div style={compact ? { maxWidth: 390, margin: '0 auto' } : { maxWidth: 1040, margin: '0 auto' }}>
      <CampaignsSection lang={lang} compact={compact} api={api} />
    </div>
  </div>,
)
