// dev/painel-agencia.jsx — pré-visualização do painel da agência inteiro
// (abas Campanhas e Marketing) SÓ em desenvolvimento
// (http://localhost:5173/dev/painel-agencia.html), com dados de exemplo.
// Serve também para gravar o manual da agência. Não vai para produção.
// Uso: ?estado=exemplo|vazio · &lang=en (abre como agência: sem a lista de contato)
import React from 'react'
import { createRoot } from 'react-dom/client'
import '../src/index.css'
import CampaignsPanelScreen from '../src/screens/CampaignsPanelScreen'
import { api, lang } from './campanhasExemplo'
import { fetchMarketing } from './marketingExemplo'

createRoot(document.getElementById('root')).render(
  <div style={{ height: '100vh' }}>
    <CampaignsPanelScreen
      session={{ lang, userName: 'Aurora' }}
      onOpenApp={() => {}}
      onLogout={() => {}}
      campaignsApi={api}
      fetchMarketing={fetchMarketing}
    />
  </div>,
)
