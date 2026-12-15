// dev/campanhas.jsx — pré-visualização da área Campanhas do painel SÓ em
// desenvolvimento (http://localhost:5173/dev/campanhas.html). `vite build`
// só empacota index.html, então nada daqui vai pra produção.
//
// Renderiza a tela REAL (CampaignsSection) com dados de exemplo na memória,
// no lugar do servidor — o painel de verdade exige conta e segunda etapa.
//
// Uso: ?estado=exemplo|vazio|erro · &tela=celular · &lang=en
import React from 'react'
import { createRoot } from 'react-dom/client'
import '../src/index.css'
import CampaignsSection from '../src/admin/CampaignsSection'
import { buildReport, campaignLink } from '../src/admin/campaignMath'

const q = new URLSearchParams(window.location.search)
const estado = q.get('estado') ?? 'exemplo'
const lang = q.get('lang') === 'en' ? 'en' : 'pt'
const compact = q.get('tela') === 'celular'

const links = estado === 'vazio' ? [] : [
  { code: 'VD01', name: 'Vídeo de demonstração · Reels', created_at: '2026-12-10T10:00:00Z', archived_at: null },
  { code: 'CR02', name: 'Carrossel Grátis × Premium', created_at: '2026-12-11T10:00:00Z', archived_at: null },
  { code: 'ST03', name: 'Story 20/01 · Ver os planos', created_at: '2026-12-12T10:00:00Z', archived_at: null },
  { code: 'BIO', name: 'Link da bio do Instagram', created_at: '2026-12-01T10:00:00Z', archived_at: null },
  { code: 'NT01', name: 'Natal 2026 · estático', created_at: '2026-11-20T10:00:00Z', archived_at: '2026-12-13T00:00:00Z' },
]
const daily = [
  { code: 'VD01', visits: 1840, signups: 212 }, { code: 'CR02', visits: 960, signups: 131 },
  { code: 'ST03', visits: 410, signups: 38 }, { code: 'BIO', visits: 655, signups: 97 }, { code: 'NT01', visits: 220, signups: 19 },
]
const conta = (code, n, trials, paid) => Array.from({ length: n }, (_, i) => ({ code, trial: i < trials, paid: i < paid }))
const accounts = [...conta('VD01', 148, 96, 21), ...conta('CR02', 102, 74, 19), ...conta('ST03', 24, 13, 2), ...conta('BIO', 71, 40, 12), ...conta('NT01', 11, 5, 1)]

const api = {
  getCampaignReport: async ({ days }) => {
    if (estado === 'erro') throw new Error('falha')
    const f = days === 7 ? 0.28 : days === 90 || days === 0 ? 1.6 : 1
    return { ...buildReport({ links, daily: daily.map(d => ({ ...d, visits: Math.round(d.visits * f), signups: Math.round(d.signups * f) })), accounts: accounts.filter((_, i) => f >= 1 || i % 4 === 0) }), days, role: 'admin' }
  },
  createCampaignLink: async ({ name, code }) => {
    if (code === 'ERRO') throw new Error('request_failed_500')
    links.unshift({ code, name, created_at: new Date().toISOString(), archived_at: null })
    return { code, name, url: campaignLink(code) }
  },
  archiveCampaignLink: async ({ code, archived }) => {
    const l = links.find(x => x.code === code)
    if (l) l.archived_at = archived ? new Date().toISOString() : null
    return { ok: true }
  },
}

createRoot(document.getElementById('root')).render(
  <div style={{ minHeight: '100vh', background: 'var(--bento-bg)' }}>
    <div style={compact ? { maxWidth: 390, margin: '0 auto' } : { maxWidth: 1040, margin: '0 auto' }}>
      <CampaignsSection lang={lang} compact={compact} api={api} />
    </div>
  </div>,
)
