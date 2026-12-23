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
import { buildReport, campaignLink, channelCodes } from '../src/admin/campaignMath'

const q = new URLSearchParams(window.location.search)
const estado = q.get('estado') ?? 'exemplo'
const lang = q.get('lang') === 'en' ? 'en' : 'pt'
const compact = q.get('tela') === 'celular'
const papel = q.get('papel') === 'agencia' ? 'campaigns' : 'admin'

const links = estado === 'vazio' ? [] : [
  { code: 'VD01', name: 'Vídeo de demonstração · Reels', created_at: '2026-12-10T10:00:00Z', archived_at: null },
  // VD01 é um anúncio por rede (migração 0126): os números vêm das redes.
  ...channelCodes('VD01').map(k => ({ code: k.code, name: 'Vídeo de demonstração · Reels', created_at: '2026-12-10T10:00:00Z', archived_at: null, parent_code: 'VD01', channel: k.channel })),
  { code: 'CR02', name: 'Carrossel Grátis × Premium', created_at: '2026-12-11T10:00:00Z', archived_at: null },
  { code: 'ST03', name: 'Story 20/01 · Ver os planos', created_at: '2026-12-12T10:00:00Z', archived_at: null },
  { code: 'BIO', name: 'Link da bio do Instagram', created_at: '2026-12-01T10:00:00Z', archived_at: null },
  { code: 'NT01', name: 'Natal 2026 · estático', created_at: '2026-11-20T10:00:00Z', archived_at: '2026-12-13T00:00:00Z' },
]
// Dados de exemplo por dia: os últimos 30 dias, com mais movimento perto de hoje.
const hoje = new Date()
const dia = n => { const d = new Date(hoje); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10) }
const peso = { VD01ME: 0.62, VD01TK: 0.3, VD01WB: 0.12, CR02: 0.55, ST03: 0.22, BIO: 0.35, NT01: 0.12 }
const daily = [], accounts = [], events = []
const totalsByDay = { signups: {}, trials: {} }
for (let n = 0; n < 30; n++) {
  const d = dia(n)
  const onda = 0.6 + 0.4 * Math.cos(n / 4)
  let cadastrosDoDia = 0, testesDoDia = 0
  for (const [code, w] of Object.entries(peso)) {
    if (code === 'NT01' && n < 3) continue
    const visits = Math.round(64 * w * onda)
    const signups = Math.round(visits * 0.12)
    const trials = Math.round(signups * 0.55)
    daily.push({ code, day: d, visits, signup_starts: Math.round(visits * 0.19), signups, first_opens: Math.round(signups * 0.93), day3: Math.round(signups * 0.48), day7: n >= 7 ? Math.round(signups * 0.31) : 0, trials, subs_monthly: Math.round(trials * 0.12), subs_annual: n % 5 === 0 ? Math.round(trials * 0.1) : 0 })
    cadastrosDoDia += signups; testesDoDia += trials
    // Quem autorizou a medição: ~70% dos cadastros.
    for (let k = 0; k < Math.round(signups * 0.7); k++) accounts.push({ code, day: d, trialDay: k % 2 === 0 ? d : null, trial: k % 2 === 0, paid: k % 6 === 0, converted: k % 6 === 0 })
    if (n % 3 === 0 && w > 0.3) events.push({ code, day: d, kind: 'new', plan: 'monthly', amountCents: 1990, currency: 'brl' })
    if (n % 7 === 0 && w > 0.5) events.push({ code, day: d, kind: 'new', plan: 'annual', amountCents: 14990, currency: 'brl' })
    if (n % 6 === 1 && w > 0.3) events.push({ code, day: d, kind: 'renewal', plan: 'monthly', amountCents: 1990, currency: 'brl' })
    if (n === 9 && code === 'VD01ME') events.push({ code, day: d, kind: 'cancel', plan: 'monthly', amountCents: 0, currency: 'brl' }, { code, day: d, kind: 'refund', plan: 'monthly', amountCents: 1990, currency: 'brl' })
  }
  // Contas que não vieram de anúncio (ou perderam o código): origem não identificada.
  totalsByDay.signups[d] = cadastrosDoDia + Math.round(6 * onda)
  totalsByDay.trials[d] = testesDoDia + Math.round(3 * onda)
  if (n % 4 === 0) events.push({ code: '', day: d, kind: 'renewal', plan: 'monthly', amountCents: 1990, currency: 'brl' })
  if (n === 12) events.push({ code: '', day: d, kind: 'new', plan: 'annual', amountCents: 2990, currency: 'usd' })
}

const contatos = [
  { name: 'Ana Souza', email: 'ana@exemplo.com', phone: '+5511988887777', byEmail: true, byPhone: true, since: dia(1) },
  { name: 'Bruno Lima', email: 'bruno@exemplo.com', phone: '', byEmail: true, byPhone: false, since: dia(3) },
  { name: 'Carla Dias', email: '', phone: '11977776666', byEmail: false, byPhone: true, since: dia(8) },
]

const api = {
  getCampaignReport: async ({ days }) => {
    if (estado === 'erro') throw new Error('falha')
    const since = days ? dia(days - 1) : '0000-00-00'
    const noPeriodo = x => (x.day ?? '') >= since
    const { days: porDia, ...resto } = buildReport({
      links,
      daily: estado === 'vazio' ? [] : daily.filter(noPeriodo),
      accounts: estado === 'vazio' ? [] : accounts.map(a => (noPeriodo(a) ? a : { ...a, day: null, trialDay: null })),
      events: estado === 'vazio' ? [] : events.filter(noPeriodo),
      totalsByDay: estado === 'vazio' ? null : { signups: Object.fromEntries(Object.entries(totalsByDay.signups).filter(([d]) => d >= since)), trials: Object.fromEntries(Object.entries(totalsByDay.trials).filter(([d]) => d >= since)) },
    })
    return { ...resto, daily: porDia, days, role: papel, contacts: papel === 'admin' || q.get('contatos') === 'sim' }
  },
  getCampaignContacts: async () => ({ contacts: q.get('contatos') === 'vazio' ? [] : contatos }),
  createCampaignLink: async ({ name, code, channels }) => {
    if (code === 'ERRO') throw new Error('request_failed_500')
    const at = new Date().toISOString()
    links.unshift({ code, name, created_at: at, archived_at: null })
    if (!channels) return { code, name, url: campaignLink(code) }
    const kids = channelCodes(code)
    links.unshift(...kids.map(k => ({ code: k.code, name, created_at: at, archived_at: null, parent_code: code, channel: k.channel })))
    return { code, name, url: campaignLink(code), channels: kids.map(k => ({ ...k, url: campaignLink(k.code) })) }
  },
  archiveCampaignLink: async ({ code, archived }) => {
    for (const l of links.filter(x => x.code === code || x.parent_code === code)) l.archived_at = archived ? new Date().toISOString() : null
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
