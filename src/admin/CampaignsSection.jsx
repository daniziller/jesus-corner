// Área Campanhas do painel (2026-12-15): o relatório por código de anúncio
// e o criador de links. É a única parte do painel que a agência dos
// anúncios enxerga (CAMPAIGN_VIEWER_EMAILS — api/_lib/adminAuth.js), então
// vive num arquivo próprio, sem nada do resto do AdminScreen.
//
// O relatório segue os quatro blocos que a agência pediu, por anúncio e por
// dia: visitas e cadastros · uso do app · Premium · receita. São só somas —
// nenhum nome, e-mail ou conta chega aqui; o servidor
// (api/admin/campaigns.js) já devolve somado. A única lista com pessoas é a
// de contato publicitário, no fim da tela: só quem autorizou esse contato,
// e só para quem o servidor libera (ContactsCard).
//
// `compact`: a versão do celular (cartões no lugar da tabela).
// `api`: de onde vêm os dados — o padrão é o servidor; a pré-visualização
// de desenvolvimento (dev/campanhas.jsx) passa dados de exemplo.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import AppIcon from '../icons/AppIcon'
import { t } from '../i18n'
import { downloadCsvRows } from './csv'
import { getCampaignReport, createCampaignLink, archiveCampaignLink, getCampaignContacts } from './adminStore'
import { PERIODS, NAME_MAX, UNKNOWN_CODE, normalizeCode, cleanName, validateLink, suggestCode, campaignLink, campaignLinkWithUtm, storeLink, channelCodes, CHANNEL_CODE_MAX, reportCsvRows, dailyCsvRows, contactsCsvRows, revenuePlans } from './campaignMath'

const FONT = 'var(--font-bento)'
const DEFAULT_API = { getCampaignReport, createCampaignLink, archiveCampaignLink, getCampaignContacts }

// Os quatro blocos do relatório e as colunas de cada um. `money`: colunas de
// receita ([plano, lado]); as outras são campos da linha.
export const GROUPS = [
  { key: 'acquisition', cols: ['visits', 'signupStarts', 'signups', 'linked'] },
  { key: 'usage', cols: ['firstOpens', 'day3', 'day7'] },
  { key: 'premium', cols: ['trials', 'subsMonthly', 'subsAnnual', 'renewals', 'cancels', 'trialToPaid'] },
  { key: 'revenue', money: [['monthly', 'received'], ['monthly', 'refunded'], ['annual', 'received'], ['annual', 'refunded']] },
]
const DAY_PAGE = 60

export default function CampaignsSection({ lang, compact = false, api = DEFAULT_API }) {
  const C = useCallback((key, vars) => t(`admin.campaigns.${key}`, vars, lang), [lang])
  const locale = lang === 'en' ? 'en-US' : 'pt-BR'
  const nf = n => (n == null ? '–' : Number(n).toLocaleString(locale))
  const pf = n => (n == null ? '–' : `${Number(n).toLocaleString(locale, { maximumFractionDigits: 1 })}%`)
  const mf = (cents, cur) => (Number(cents) || 0) === 0 ? '–' : (Number(cents) / 100).toLocaleString(locale, { style: 'currency', currency: (cur || 'brl').toUpperCase() })
  const df = day => { const [y, m, d] = String(day).split('-'); return lang === 'en' ? `${m}/${d}/${y}` : `${d}/${m}/${y}` }

  const [days, setDays] = useState(30)
  const [report, setReport] = useState(null)
  const [error, setError] = useState(false)
  const [creating, setCreating] = useState(false)
  const [copied, setCopied] = useState('')
  const [showArchived, setShowArchived] = useState(false)
  const [group, setGroup] = useState('acquisition')
  const [view, setView] = useState('ads')
  const [currencyPick, setCurrencyPick] = useState('')
  const [dayLimit, setDayLimit] = useState(DAY_PAGE)
  // Anúncios por rede começam abertos (com uma linha por rede embaixo).
  const [closed, setClosed] = useState(() => new Set())
  const toggleOpen = code => setClosed(prev => { const next = new Set(prev); if (next.has(code)) next.delete(code); else next.add(code); return next })

  // Só a resposta do último pedido vale (trocar de período rápido deixava
  // o botão em "7 d" com os números de 90 d).
  const loadSeq = useRef(0)
  const load = useCallback(() => {
    const seq = ++loadSeq.current
    setError(false)
    return api.getCampaignReport({ days }).then(r => { if (seq === loadSeq.current) setReport(r) }).catch(() => { if (seq === loadSeq.current) setError(true) })
  }, [api, days])
  useEffect(() => { load() }, [load])
  useEffect(() => { setDayLimit(DAY_PAGE) }, [days, view, showArchived])

  const rows = useMemo(() => (report?.rows ?? []).filter(r => showArchived || !r.archived), [report, showArchived])
  const archivedCount = (report?.rows ?? []).filter(r => r.archived).length
  const totals = showArchived ? report?.totals : (report?.totalsActive ?? report?.totals)
  const unknown = report?.unknown
  const currencies = report?.currencies?.length ? report.currencies : ['brl']
  const currency = currencies.includes(currencyPick) ? currencyPick : currencies[0]
  // Inclui os códigos das redes (para a vista por dia e para não repetir código ao criar).
  const names = useMemo(() => new Map((report?.rows ?? []).flatMap(r => [r, ...(r.channels ?? []).map(ch => ({ ...ch, archived: r.archived }))]).map(r => [r.code, r])), [report])
  const dayRows = useMemo(() => (report?.daily ?? []).filter(d => d.code === UNKNOWN_CODE || (names.has(d.code) && (showArchived || !names.get(d.code).archived))), [report, names, showArchived])

  const activeGroup = GROUPS.find(g => g.key === group)
  // Cobrança sem plano identificado ganha as próprias colunas quando existe,
  // para a tabela fechar com o cartão de receita.
  const moneyCols = revenuePlans(report).includes('other') ? [...(activeGroup.money ?? []), ['other', 'received'], ['other', 'refunded']] : activeGroup.money
  const columns = activeGroup.money
    ? moneyCols.map(([plan, side]) => ({ key: `${side}-${plan}`, label: C(`money.${side}`, { plan: C(`plan.${plan}`) }), value: r => mf(r.revenue?.[currency]?.[plan]?.[side], currency), strong: r => (r.revenue?.[currency]?.[plan]?.[side] ?? 0) > 0 && side === 'received' }))
    : activeGroup.cols.map(k => ({ key: k, label: C(`col.${k}`), value: r => nf(r[k]), sub: k === 'signups' ? r => (r.signupRate == null ? null : pf(r.signupRate)) : k === 'trialToPaid' ? r => (r.trialToPaidRate == null ? null : pf(r.trialToPaidRate)) : null }))
  const money = (r, side) => ['monthly', 'annual', 'other'].reduce((sum, plan) => sum + (r?.revenue?.[currency]?.[plan]?.[side] ?? 0), 0)
  const hasUnknown = unknown && (['signups', 'trials', 'subsMonthly', 'subsAnnual', 'renewals', 'cancels', 'refunds'].some(k => unknown[k]) || Object.keys(unknown.revenue ?? {}).length > 0)

  function copy(url, code) {
    const done = () => { setCopied(code); setTimeout(() => setCopied(c => (c === code ? '' : c)), 1800) }
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(url).then(done).catch(() => window.prompt(C('copyFallback'), url))
    else window.prompt(C('copyFallback'), url)
  }

  // Os rótulos das planilhas (todas as colunas, não só o bloco aberto).
  const csvLabels = () => ({
    code: C('csvCode'), name: C('csvName'), link: C('csvLink'), day: C('csvDay'), unknown: C('unknownName'),
    channel: C('csvChannel'), allChannels: C('allChannels'), channelName: ch => C(`channel.${ch}`),
    ...Object.fromEntries(['visits', 'signupStarts', 'signups', 'firstOpens', 'day3', 'day7', 'trials', 'subsMonthly', 'subsAnnual', 'renewals', 'cancels', 'refunds', 'linked', 'trialToPaid', 'paid'].map(k => [k, C(`col.${k}`)])),
    received: (plan, cur) => `${C('money.received', { plan: C(`plan.${plan}`) })} (${cur})`,
    refunded: (plan, cur) => `${C('money.refunded', { plan: C(`plan.${plan}`) })} (${cur})`,
  })
  function download(kind) {
    if (!report) return
    const scoped = { ...report, rows, days: dayRows }
    if (kind === 'days') downloadCsvRows(`campanhas-por-dia-${days || 'tudo'}.csv`, dailyCsvRows(scoped, csvLabels()))
    else downloadCsvRows(`campanhas-${days || 'tudo'}.csv`, reportCsvRows(scoped, csvLabels()))
  }

  async function toggleArchive(row) {
    try {
      await api.archiveCampaignLink({ code: row.code, archived: !row.archived })
      await load()
    } catch { setError(true) }
  }

  const stats = [
    { key: 'visits', label: C('col.visits'), value: nf(totals?.visits), sub: C('statVisitsSub'), dark: true },
    { key: 'signupStarts', label: C('col.signupStarts'), value: nf(totals?.signupStarts), sub: C('statDone', { n: nf(totals?.signups) }) },
    { key: 'signups', label: C('col.signups'), value: nf(totals?.signups), sub: C('statRate', { pct: pf(totals?.signupRate) }) },
    { key: 'firstOpens', label: C('col.firstOpens'), value: nf(totals?.firstOpens), sub: C('statReturn', { d3: nf(totals?.day3), d7: nf(totals?.day7) }) },
    { key: 'trials', label: C('col.trials'), value: nf(totals?.trials), sub: C('statTrialToPaid', { n: nf(totals?.trialToPaid) }) },
    { key: 'subs', label: C('statNewSubs'), value: nf(totals?.subs), sub: C('statPlans', { m: nf(totals?.subsMonthly), a: nf(totals?.subsAnnual) }) },
    { key: 'renewals', label: C('col.renewals'), value: nf(totals?.renewals), sub: C('statCancels', { n: nf(totals?.cancels) }) },
    { key: 'revenue', label: C('statRevenue'), value: mf(money(totals, 'received'), currency), sub: C('statRefunded', { v: mf(money(totals, 'refunded'), currency) }), accent: true },
  ]

  const tableRows = view === 'days'
    ? dayRows.slice(0, dayLimit).map(d => ({ id: `${d.day}|${d.code}`, row: d, day: d.day, ad: d.code === UNKNOWN_CODE ? null : names.get(d.code) }))
    : [
      ...rows.flatMap(r => [
        { id: r.code, row: r, ad: r },
        ...(r.channels && !closed.has(r.code) ? r.channels.map(ch => ({ id: `${r.code}|${ch.code}`, row: ch, ad: ch, sub: true })) : []),
      ]),
      ...(hasUnknown ? [{ id: 'unknown', row: unknown, ad: null }] : []),
    ]
  const adCell = (ad, sub) => (sub
    ? <ChannelCell row={ad} C={C} copied={copied === ad.code} onCopy={() => copy(ad.link, ad.code)} copiedStore={copied === `${ad.code}-lojas`} onCopyStore={() => copy(storeLink(ad.code), `${ad.code}-lojas`)} />
    : <AdCell row={ad} C={C} copied={copied === ad.code} onCopy={() => copy(ad.link, ad.code)} copiedStore={copied === `${ad.code}-lojas`} onCopyStore={() => copy(storeLink(ad.code), `${ad.code}-lojas`)} onArchive={() => toggleArchive(ad)} open={!closed.has(ad.code)} onToggle={() => toggleOpen(ad.code)} />)
  const grid = { gridTemplateColumns: `${view === 'days' ? '84px ' : ''}minmax(0, 1fr) repeat(${columns.length}, ${columns.length > 4 ? 84 : 104}px)` }

  return (
    <div style={{ ...s.body, ...(compact ? s.bodyCompact : null) }}>
      <div style={{ ...s.header, ...(compact ? s.headerCompact : null) }}>
        <div style={{ minWidth: 0 }}>
          <p style={s.title}>{C('title')}</p>
          <p style={s.subtitle}>{C('subtitle')}</p>
        </div>
        <button type="button" style={s.primaryBtn} onClick={() => setCreating(true)}>
          <AppIcon name="Plus" size={15} color="var(--bento-ink)" />
          {C('createBtn')}
        </button>
      </div>

      <div style={s.toolbar}>
        <div style={s.chips} role="group" aria-label={C('periodLabel')}>
          {PERIODS.map(p => (
            <button key={p} type="button" aria-pressed={days === p} style={{ ...s.chip, ...(days === p ? s.chipOn : null) }} onClick={() => setDays(p)}>{C(`period.${p}`)}</button>
          ))}
        </div>
        <div style={s.chips}>
          <button type="button" style={s.ghostBtn} onClick={() => download('ads')} disabled={!rows.length}>
            <AppIcon name="Download" size={14} color="var(--bento-t2)" />
            {C('downloadBtn')}
          </button>
          <button type="button" style={s.ghostBtn} onClick={() => download('days')} disabled={!dayRows.length}>
            <AppIcon name="Download" size={14} color="var(--bento-t2)" />
            {C('downloadDaysBtn')}
          </button>
        </div>
      </div>

      {error && <p style={s.error}>{C('loadError')}</p>}
      {!report && !error && <p style={s.hint}>{t('admin.loading', undefined, lang)}</p>}

      {report && (
        <>
          <div style={{ ...s.stats, ...(compact ? s.statsCompact : null) }}>
            {stats.map(st => (
              <div key={st.key} style={{ ...s.stat, ...(st.dark ? s.statDark : null) }} data-stat={st.key}>
                <p style={{ ...s.statLabel, ...(st.dark ? { color: 'rgba(255,255,255,.5)' } : null) }}>{st.label}</p>
                <p style={{ ...s.statValue, ...(st.dark ? { color: '#fff' } : null), ...(st.accent ? { color: 'var(--bento-accent)' } : null) }}>{st.value}</p>
                <p style={{ ...s.statSub, ...(st.dark ? { color: 'rgba(255,255,255,.6)' } : null) }}>{st.sub}</p>
              </div>
            ))}
          </div>

          <div style={s.card}>
            <div style={{ ...s.cardHead, flexWrap: 'wrap' }}>
              <div style={s.chips} role="group" aria-label={C('viewLabel')}>
                {['ads', 'days'].map(v => (
                  <button key={v} type="button" aria-pressed={view === v} style={{ ...s.tab, ...(view === v ? s.tabOn : null) }} onClick={() => setView(v)}>{C(`view.${v}`)}</button>
                ))}
              </div>
              {archivedCount > 0 && (
                <button type="button" style={s.linkBtn} onClick={() => setShowArchived(v => !v)}>
                  {showArchived ? C('hideArchived') : C('showArchived', { n: archivedCount })}
                </button>
              )}
            </div>

            <div style={{ ...s.chips, margin: '10px 0 4px' }} role="group" aria-label={C('groupLabel')}>
              {GROUPS.map(g => (
                <button key={g.key} type="button" aria-pressed={group === g.key} style={{ ...s.chipSmall, ...(group === g.key ? s.chipOn : null) }} onClick={() => setGroup(g.key)}>{C(`group.${g.key}`)}</button>
              ))}
              {group === 'revenue' && currencies.length > 1 && currencies.map(cur => (
                <button key={cur} type="button" aria-pressed={currency === cur} style={{ ...s.chipSmall, ...(currency === cur ? s.chipOn : null) }} onClick={() => setCurrencyPick(cur)}>{cur.toUpperCase()}</button>
              ))}
            </div>
            <p style={s.groupNote}>{C(`groupNote.${group}`)}</p>

            {rows.length === 0 && view === 'ads' ? (
              <div style={s.empty}>
                <AppIcon name="Megaphone" size={24} color="var(--bento-t4)" />
                <p style={s.emptyTitle}>{C('emptyTitle')}</p>
                <p style={s.emptyText}>{C('emptyText')}</p>
                <button type="button" style={s.primaryBtn} onClick={() => setCreating(true)}>
                  <AppIcon name="Plus" size={15} color="var(--bento-ink)" />
                  {C('createBtn')}
                </button>
              </div>
            ) : tableRows.length === 0 ? (
              <p style={s.hint}>{C('emptyDays')}</p>
            ) : compact ? (
              <div style={{ display: 'flex', flexDirection: 'column' }} data-celular="">
                {tableRows.map(({ id, row, ad, day, sub }, i) => (
                  <div key={id} style={{ ...s.mRow, ...(i === 0 ? { borderTop: 'none', paddingTop: 8 } : null), ...(sub ? s.subRow : null), ...(ad?.archived ? { opacity: 0.55 } : null) }}>
                    {day && <p style={s.dayTag}>{df(day)}</p>}
                    {!ad ? <UnknownCell C={C} /> : view === 'days'
                      ? <div style={s.adTop}><span style={s.code}>{ad.code}</span><span style={s.adName}>{ad.name}</span>{ad.channel && <span style={s.channelTag}>{C(`channel.${ad.channel}`)}</span>}</div>
                      : adCell(ad, sub)}
                    <div style={{ ...s.mNums, gridTemplateColumns: `repeat(${columns.length > 4 ? 3 : columns.length === 3 ? 3 : 2}, minmax(0, 1fr))` }}>
                      {columns.map(col => (
                        <div key={col.key} style={s.mNum}>
                          <p style={{ ...s.mNumValue, ...(col.strong?.(row) ? { color: 'var(--bento-accent)' } : null) }}>{col.value(row)}</p>
                          <p style={s.mNumLabel}>{col.label}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div role="table" aria-label={C(`view.${view}`)}>
                <div role="row" style={{ ...s.tRow, ...grid, ...s.tHead }}>
                  {view === 'days' && <span role="columnheader" style={s.th}>{C('csvDay')}</span>}
                  <span role="columnheader" style={s.th}>{C('colAd')}</span>
                  {columns.map(col => <span key={col.key} role="columnheader" style={{ ...s.th, textAlign: 'right' }}>{col.label}</span>)}
                </div>
                {tableRows.map(({ id, row, ad, day, sub }) => (
                  <div key={id} role="row" style={{ ...s.tRow, ...grid, ...(sub ? s.subRow : null), ...(ad?.archived ? { opacity: 0.55 } : null) }} data-linha={id}>
                    {day && <span role="cell" style={s.dayCell}>{df(day)}</span>}
                    <span role="cell" style={{ minWidth: 0 }}>
                      {!ad ? <UnknownCell C={C} /> : view === 'days'
                        ? <div style={s.adTop}><span style={s.code}>{ad.code}</span><span style={s.adName}>{ad.name}</span>{ad.channel && <span style={s.channelTag}>{C(`channel.${ad.channel}`)}</span>}</div>
                        : adCell(ad, sub)}
                    </span>
                    {columns.map(col => (
                      <span key={col.key} role="cell" style={{ ...s.td, ...(col.strong?.(row) ? { color: 'var(--bento-accent)' } : null) }}>
                        {col.value(row)}
                        {col.sub?.(row) && <small style={s.tdSub}>{col.sub(row)}</small>}
                      </span>
                    ))}
                  </div>
                ))}
                {view === 'ads' && rows.length > 1 && (
                  <div role="row" style={{ ...s.tRow, ...grid, ...s.tTotal }} data-linha="total">
                    <span role="cell" style={s.totalLabel}>{C('totalRow')}</span>
                    {columns.map(col => <span key={col.key} role="cell" style={s.td}>{col.value(totals)}</span>)}
                  </div>
                )}
              </div>
            )}
            {view === 'days' && dayRows.length > dayLimit && (
              <button type="button" style={{ ...s.linkBtn, marginTop: 12 }} onClick={() => setDayLimit(n => n + DAY_PAGE)}>{C('showMoreDays', { n: dayRows.length - dayLimit })}</button>
            )}
          </div>

          <div style={s.legend}>
            <p style={s.kicker}>{C('legendTitle')}</p>
            {['visits', 'signupStarts', 'signups', 'linked', 'firstOpens', 'day3', 'trials', 'subsMonthly', 'renewals', 'cancels', 'trialToPaid', 'revenue', 'unknown', 'installs'].map(k => (
              <p key={k} style={s.legendRow}><strong style={s.legendTerm}>{C(`legendTerm.${k}`)}</strong> {C(`legend.${k}`)}</p>
            ))}
            <p style={s.legendNote}>{C('legendPrivacy')}</p>
          </div>

          <ContactsCard C={C} api={api} compact={compact} canSee={report.contacts === true} />
        </>
      )}

      {creating && (
        <CreateLinkDialog
          C={C}
          existingCodes={[...names.keys()]}
          create={api.createCampaignLink}
          onCopy={copy}
          copied={copied}
          onClose={created => { setCreating(false); if (created) load() }}
        />
      )}
    </div>
  )
}

function UnknownCell({ C }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={s.adTop}>
        <span style={{ ...s.code, background: 'var(--bento-line)', color: 'var(--bento-t2)' }}>?</span>
        <span style={s.adName}>{C('unknownName')}</span>
      </div>
      <p style={s.unknownHint}>{C('unknownHint')}</p>
    </div>
  )
}

// Contato publicitário: a única lista com pessoas desta área. Só entra quem
// marcou, no cadastro ou em Privacidade, que aceita esse contato — com o
// canal que escolheu. A lista só é pedida ao servidor quando alguém clica
// (cada pedido fica no registro de acessos do painel) e não traz de qual
// anúncio a pessoa veio.
function ContactsCard({ C, api, compact, canSee }) {
  const [list, setList] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  if (!canSee) return null

  async function open() {
    setBusy(true); setError(false)
    try { setList((await api.getCampaignContacts()).contacts ?? []) } catch { setError(true) } finally { setBusy(false) }
  }
  function download() {
    downloadCsvRows('contato-publicitario.csv', contactsCsvRows(list ?? [], { name: C('contacts.name'), email: C('contacts.email'), phone: C('contacts.phone'), channels: C('contacts.channels'), since: C('contacts.since'), channelEmail: C('contacts.channelEmail'), channelPhone: C('contacts.channelPhone') }))
  }
  const channels = c => [c.byEmail ? C('contacts.channelEmail') : null, c.byPhone ? C('contacts.channelPhone') : null].filter(Boolean).join(' · ')

  return (
    <div style={s.card} data-cartao="contatos">
      <div style={{ ...s.cardHead, alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ minWidth: 0 }}>
          <p style={s.kicker}>{C('contacts.title')}</p>
          <p style={{ ...s.groupNote, margin: '8px 0 0' }}>{C('contacts.subtitle')}</p>
        </div>
        {list === null
          ? <button type="button" style={s.ghostBtn} onClick={open} disabled={busy}>{busy ? C('contacts.loading') : C('contacts.open')}</button>
          : <button type="button" style={s.ghostBtn} onClick={download} disabled={!list.length}><AppIcon name="Download" size={14} color="var(--bento-t2)" />{C('contacts.download')}</button>}
      </div>
      {error && <p style={{ ...s.error, marginTop: 10 }}>{C('contacts.error')}</p>}
      {list && list.length === 0 && <p style={s.hint}>{C('contacts.empty')}</p>}
      {list && list.length > 0 && (
        <div role="table" aria-label={C('contacts.title')} style={{ marginTop: 8 }}>
          {!compact && (
            <div role="row" style={{ ...s.tRow, ...s.cGrid, ...s.tHead }}>
              {['name', 'email', 'phone', 'channels'].map(k => <span key={k} role="columnheader" style={s.th}>{C(`contacts.${k}`)}</span>)}
            </div>
          )}
          {list.slice(0, 50).map((c, i) => (
            <div key={i} role="row" style={compact ? s.mRow : { ...s.tRow, ...s.cGrid }}>
              <span role="cell" style={s.cName}>{c.name || '–'}</span>
              <span role="cell" style={s.cText}>{c.byEmail ? c.email : '–'}</span>
              <span role="cell" style={s.cText}>{c.byPhone && c.phone ? c.phone : '–'}</span>
              <span role="cell" style={s.cText}>{channels(c)}</span>
            </div>
          ))}
          {list.length > 50 && <p style={s.hint}>{C('contacts.more', { n: list.length - 50 })}</p>}
        </div>
      )}
    </div>
  )
}

function AdCell({ row, C, copied, onCopy, copiedStore, onCopyStore, onArchive, open, onToggle }) {
  if (row.channels) {
    // Anúncio por rede: os links ficam em cada rede (linhas de baixo).
    return (
      <div style={{ minWidth: 0 }}>
        <div style={s.adTop}>
          <span style={s.code}>{row.code}</span>
          <span style={s.adName}>{row.name}</span>
          {row.archived && <span style={s.archivedTag}>{C('archivedTag')}</span>}
        </div>
        <div style={s.adLinkRow}>
          <button type="button" style={s.miniBtn} onClick={onToggle} aria-expanded={open} aria-label={C(open ? 'channelsHideAria' : 'channelsShowAria', { code: row.code })}>
            <AppIcon name={open ? 'ChevronUp' : 'ChevronDown'} size={12} color="var(--bento-t3)" />
            {C('channelsCount', { n: row.channels.filter(ch => ch.channel !== 'other').length })}
          </button>
          <button type="button" style={s.miniBtn} onClick={onArchive} aria-label={C(row.archived ? 'restoreAria' : 'archiveAria', { code: row.code })}>
            <AppIcon name={row.archived ? 'ArchiveRestore' : 'Archive'} size={12} color="var(--bento-t3)" />
            {row.archived ? C('restore') : C('archive')}
          </button>
        </div>
      </div>
    )
  }
  return (
    <div style={{ minWidth: 0 }}>
      <div style={s.adTop}>
        <span style={s.code}>{row.code}</span>
        <span style={s.adName}>{row.name}</span>
        {row.archived && <span style={s.archivedTag}>{C('archivedTag')}</span>}
      </div>
      <div style={s.adLinkRow}>
        <span style={s.adLink}>{row.link.replace('https://', '')}</span>
        <button type="button" style={s.miniBtn} onClick={onCopy} aria-label={C('copyAria', { code: row.code })}>
          <AppIcon name={copied ? 'Check' : 'Copy'} size={12} color={copied ? '#2E8B57' : 'var(--bento-t3)'} />
          {copied ? C('copied') : C('copy')}
        </button>
        <button type="button" style={s.miniBtn} onClick={onCopyStore} aria-label={C('copyStoreAria', { code: row.code })}>
          <AppIcon name={copiedStore ? 'Check' : 'Smartphone'} size={12} color={copiedStore ? '#2E8B57' : 'var(--bento-t3)'} />
          {copiedStore ? C('copied') : C('copyStore')}
        </button>
        <button type="button" style={s.miniBtn} onClick={onArchive} aria-label={C(row.archived ? 'restoreAria' : 'archiveAria', { code: row.code })}>
          <AppIcon name={row.archived ? 'ArchiveRestore' : 'Archive'} size={12} color="var(--bento-t3)" />
          {row.archived ? C('restore') : C('archive')}
        </button>
      </div>
    </div>
  )
}

// Uma rede de um anúncio por rede: o link do site e o das lojas dela.
// 'other' = alguém usou o código do anúncio em si (sem rede).
function ChannelCell({ row, C, copied, onCopy, copiedStore, onCopyStore }) {
  return (
    <div style={{ minWidth: 0, paddingLeft: 14, borderLeft: '2px solid var(--bento-line)' }}>
      <div style={s.adTop}>
        <span style={s.channelTag}>{C(`channel.${row.channel}`)}</span>
        <span style={{ ...s.code, background: 'var(--bento-line)', color: 'var(--bento-t2)' }}>{row.code}</span>
      </div>
      {row.channel !== 'other' && (
        <div style={s.adLinkRow}>
          <button type="button" style={s.miniBtn} onClick={onCopy} aria-label={C('copyAria', { code: row.code })}>
            <AppIcon name={copied ? 'Check' : 'Copy'} size={12} color={copied ? '#2E8B57' : 'var(--bento-t3)'} />
            {copied ? C('copied') : C('copySite')}
          </button>
          <button type="button" style={s.miniBtn} onClick={onCopyStore} aria-label={C('copyStoreAria', { code: row.code })}>
            <AppIcon name={copiedStore ? 'Check' : 'Smartphone'} size={12} color={copiedStore ? '#2E8B57' : 'var(--bento-t3)'} />
            {copiedStore ? C('copied') : C('copyStore')}
          </button>
        </div>
      )}
    </div>
  )
}

// "Criar link": nome do anúncio + código (sugerido pelo nome até a pessoa
// mexer nele). Depois de criado, mostra o link pronto para copiar.
function CreateLinkDialog({ C, existingCodes, create, onCopy, copied, onClose }) {
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [touched, setTouched] = useState(false)
  const [byChannel, setByChannel] = useState(true)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [done, setDone] = useState(null)

  const suggested = suggestCode(name, existingCodes.flatMap(c => [c, ...channelCodes(c).map(k => k.code)]))
  const effectiveCode = (touched ? code : suggested).slice(0, byChannel ? CHANNEL_CODE_MAX : 12)
  const check = validateLink({ name, code: effectiveCode, channels: byChannel }, existingCodes)
  const preview = campaignLink(effectiveCode || 'CODIGO')

  async function submit(e) {
    e.preventDefault()
    if (check !== 'ok') { setProblem(check); return }
    setBusy(true); setProblem('')
    try {
      const link = await create({ name: cleanName(name), code: effectiveCode, channels: byChannel })
      setDone(link)
    } catch (err) {
      const reason = String(err?.message ?? '').replace('invalid_', '')
      setProblem(['name', 'code', 'taken'].includes(reason) ? reason : 'server')
    } finally { setBusy(false) }
  }

  return (
    <div style={s.overlay} role="dialog" aria-modal="true" aria-label={C('createTitle')} onClick={e => { if (e.target === e.currentTarget) onClose(Boolean(done)) }}>
      <form style={s.dialog} onSubmit={submit} data-folha="criar-link">
        <div style={s.dialogHead}>
          <p style={s.dialogTitle}>{done ? C('createdTitle') : C('createTitle')}</p>
          <button type="button" style={s.closeBtn} onClick={() => onClose(Boolean(done))} aria-label={C('close')}><AppIcon name="X" size={16} color="var(--bento-t2)" /></button>
        </div>

        {done?.channels ? (
          <>
            <p style={s.dialogText}>{C('createdChannelsText', { name: done.name })}</p>
            {done.channels.map(ch => (
              <div key={ch.code} style={{ ...s.linkBox, background: 'var(--bento-line)' }} data-rede={ch.channel}>
                <span style={{ ...s.linkBoxLabel, color: 'var(--bento-t4)' }}>{C(`channel.${ch.channel}`)}</span>
                <span style={{ ...s.linkBoxText, color: 'var(--bento-ink)', fontSize: 11.5 }}>{ch.url}</span>
                <span style={{ ...s.linkBoxText, color: 'var(--bento-ink)', fontSize: 11.5 }}>{storeLink(ch.code)}</span>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button type="button" style={{ ...s.miniBtn, background: 'var(--bento-card)' }} onClick={() => onCopy(ch.url, ch.code)}>
                    <AppIcon name={copied === ch.code ? 'Check' : 'Copy'} size={12} color={copied === ch.code ? '#2E8B57' : 'var(--bento-t3)'} />
                    {copied === ch.code ? C('copied') : C('copySite')}
                  </button>
                  <button type="button" style={{ ...s.miniBtn, background: 'var(--bento-card)' }} onClick={() => onCopy(storeLink(ch.code), `${ch.code}-lojas`)}>
                    <AppIcon name={copied === `${ch.code}-lojas` ? 'Check' : 'Smartphone'} size={12} color={copied === `${ch.code}-lojas` ? '#2E8B57' : 'var(--bento-t3)'} />
                    {copied === `${ch.code}-lojas` ? C('copied') : C('copyStore')}
                  </button>
                </div>
              </div>
            ))}
            <p style={s.dialogHint}>{C('createdChannelsHint')}</p>
          </>
        ) : done ? (
          <>
            <p style={s.dialogText}>{C('createdText', { name: done.name })}</p>
            <div style={s.linkBox}>
              <span style={s.linkBoxText}>{done.url}</span>
            </div>
            <button type="button" style={{ ...s.primaryBtn, width: '100%', justifyContent: 'center', padding: '13px 16px' }} onClick={() => onCopy(done.url, done.code)}>
              <AppIcon name={copied === done.code ? 'Check' : 'Copy'} size={15} color="var(--bento-ink)" />
              {copied === done.code ? C('copied') : C('copyLink')}
            </button>
            <div style={{ ...s.linkBox, background: 'var(--bento-line)' }}>
              <span style={{ ...s.linkBoxLabel, color: 'var(--bento-t4)' }}>{C('utmLabel')}</span>
              <span style={{ ...s.linkBoxText, color: 'var(--bento-ink)', fontSize: 11.5 }}>{campaignLinkWithUtm(done.code)}</span>
              <button type="button" style={{ ...s.miniBtn, alignSelf: 'flex-start', background: 'var(--bento-card)' }} onClick={() => onCopy(campaignLinkWithUtm(done.code), `${done.code}-utm`)}>
                <AppIcon name={copied === `${done.code}-utm` ? 'Check' : 'Copy'} size={12} color={copied === `${done.code}-utm` ? '#2E8B57' : 'var(--bento-t3)'} />
                {copied === `${done.code}-utm` ? C('copied') : C('copy')}
              </button>
              <span style={s.fieldHint}>{C('utmHint')}</span>
            </div>
            <div style={{ ...s.linkBox, background: 'var(--bento-line)' }}>
              <span style={{ ...s.linkBoxLabel, color: 'var(--bento-t4)' }}>{C('storeLabel')}</span>
              <span style={{ ...s.linkBoxText, color: 'var(--bento-ink)', fontSize: 11.5 }}>{storeLink(done.code)}</span>
              <button type="button" style={{ ...s.miniBtn, alignSelf: 'flex-start', background: 'var(--bento-card)' }} onClick={() => onCopy(storeLink(done.code), `${done.code}-lojas`)}>
                <AppIcon name={copied === `${done.code}-lojas` ? 'Check' : 'Copy'} size={12} color={copied === `${done.code}-lojas` ? '#2E8B57' : 'var(--bento-t3)'} />
                {copied === `${done.code}-lojas` ? C('copied') : C('copy')}
              </button>
              <span style={s.fieldHint}>{C('storeHint')}</span>
            </div>
            <p style={s.dialogHint}>{C('createdHint')}</p>
          </>
        ) : (
          <>
            <label style={s.field}>
              <span style={s.fieldLabel}>{C('nameLabel')}</span>
              <input style={s.input} value={name} maxLength={NAME_MAX} autoFocus placeholder={C('namePlaceholder')} onChange={e => { setName(e.target.value); setProblem('') }} />
              <span style={s.fieldHint}>{C('nameHint')}</span>
            </label>
            <label style={s.field}>
              <span style={s.fieldLabel}>{C('codeLabel')}</span>
              <input style={{ ...s.input, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', letterSpacing: 1 }} value={effectiveCode} maxLength={byChannel ? CHANNEL_CODE_MAX : 12} placeholder="VD01" onChange={e => { setTouched(true); setCode(normalizeCode(e.target.value)); setProblem('') }} />
              <span style={s.fieldHint}>{byChannel ? C('codeHintChannels') : C('codeHint')}</span>
            </label>
            <label style={s.checkRow}>
              <input type="checkbox" checked={byChannel} onChange={e => { setByChannel(e.target.checked); setProblem('') }} />
              <span>
                <span style={s.fieldLabel}>{C('byChannelLabel')}</span>
                <span style={{ ...s.fieldHint, display: 'block' }}>{C('byChannelHint')}</span>
              </span>
            </label>
            <div style={s.linkBox}>
              <span style={s.linkBoxLabel}>{C('previewLabel')}</span>
              {byChannel
                ? channelCodes(effectiveCode || 'CODIGO').map(k => <span key={k.channel} style={s.linkBoxText}>{C(`channel.${k.channel}`)}: {campaignLink(k.code)}</span>)
                : <span style={s.linkBoxText}>{preview}</span>}
            </div>
            {problem && <p style={s.error}>{C(`problem.${problem}`)}</p>}
            <div style={s.dialogActions}>
              <button type="button" style={s.ghostBtn} onClick={() => onClose(false)}>{C('cancel')}</button>
              <button type="submit" style={{ ...s.primaryBtn, ...(busy || !cleanName(name) ? { opacity: 0.5 } : null) }} disabled={busy || !cleanName(name)}>{busy ? C('creating') : C('createConfirm')}</button>
            </div>
          </>
        )}
      </form>
    </div>
  )
}

const s = {
  body:        { padding: '24px 28px 32px', display: 'flex', flexDirection: 'column', gap: 14 },
  bodyCompact: { padding: '16px 14px 28px' },
  header:      { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  headerCompact: { flexDirection: 'column', alignItems: 'stretch' },
  title:       { font: `800 24px/1.1 ${FONT}`, letterSpacing: '-.9px', color: 'var(--bento-ink)', margin: 0 },
  subtitle:    { font: `500 12.5px/1.4 ${FONT}`, color: 'var(--bento-t3)', margin: '5px 0 0' },
  toolbar:     { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' },
  chips:       { display: 'flex', gap: 6, flexWrap: 'wrap' },
  chip:        { border: 'none', background: 'var(--bento-card)', borderRadius: 10, padding: '8px 14px', font: `700 12px/1 ${FONT}`, color: 'var(--bento-t3)', cursor: 'pointer' },
  chipOn:      { background: 'var(--bento-ink)', color: '#fff' },
  primaryBtn:  { flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: 7, border: 'none', borderRadius: 12, background: 'var(--bento-accent)', padding: '11px 16px', font: `800 13px/1 ${FONT}`, color: 'var(--bento-ink)', cursor: 'pointer' },
  ghostBtn:    { display: 'inline-flex', alignItems: 'center', gap: 7, border: 'none', borderRadius: 10, background: 'var(--bento-card)', padding: '9px 14px', font: `700 12px/1 ${FONT}`, color: 'var(--bento-t2)', cursor: 'pointer' },
  linkBtn:     { border: 'none', background: 'none', padding: 0, font: `700 11.5px/1 ${FONT}`, color: 'var(--bento-accent)', cursor: 'pointer' },
  hint:        { font: `500 12.5px/1 ${FONT}`, color: 'var(--bento-t4)', padding: '10px 2px', margin: 0 },
  error:       { font: `600 12.5px/1.4 ${FONT}`, color: 'var(--bento-accent)', background: 'rgba(240,102,43,.1)', borderRadius: 8, padding: '8px 10px', margin: 0 },
  stats:       { display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 10 },
  statsCompact: { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' },
  stat:        { borderRadius: 20, background: 'var(--bento-card)', padding: '18px 20px', minWidth: 0 },
  statDark:    { background: 'var(--bento-ink)' },
  statLabel:   { font: `800 10px/1 ${FONT}`, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--bento-t4)', margin: '0 0 12px' },
  statValue:   { font: `800 28px/1 ${FONT}`, letterSpacing: '-1.2px', color: 'var(--bento-ink)', margin: '0 0 8px' },
  statSub:     { font: `600 11.5px/1.3 ${FONT}`, color: 'var(--bento-t3)', margin: 0 },
  card:        { borderRadius: 24, background: 'var(--bento-card)', padding: '18px 20px' },
  cardHead:    { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, margin: '0 0 6px' },
  kicker:      { font: `800 10.5px/1 ${FONT}`, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--bento-t4)', margin: 0 },
  tRow:        { display: 'grid', alignItems: 'center', gap: 8, padding: '13px 0', borderTop: '1px solid var(--bento-line)' },
  tHead:       { borderTop: 'none', padding: '8px 0 10px' },
  tTotal:      { borderTop: '2px solid var(--bento-divider)' },
  totalLabel:  { font: `800 11px/1 ${FONT}`, letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--bento-t3)' },
  tab:         { border: 'none', background: 'none', borderRadius: 10, padding: '8px 12px', font: `800 13px/1 ${FONT}`, color: 'var(--bento-t4)', cursor: 'pointer' },
  tabOn:       { background: 'var(--bento-line)', color: 'var(--bento-ink)' },
  chipSmall:   { border: 'none', background: 'var(--bento-line)', borderRadius: 999, padding: '7px 12px', font: `700 11.5px/1 ${FONT}`, color: 'var(--bento-t3)', cursor: 'pointer' },
  groupNote:   { font: `500 12px/1.45 ${FONT}`, color: 'var(--bento-t3)', margin: '6px 0 4px' },
  dayCell:     { font: `700 12px/1 ${FONT}`, color: 'var(--bento-t2)', fontVariantNumeric: 'tabular-nums' },
  dayTag:      { font: `800 11px/1 ${FONT}`, color: 'var(--bento-t3)', margin: 0 },
  unknownHint: { font: `500 11.5px/1.35 ${FONT}`, color: 'var(--bento-t3)', margin: '6px 0 0' },
  cGrid:       { gridTemplateColumns: 'minmax(0, 1.1fr) minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, .9fr)' },
  cName:       { font: `700 13px/1.25 ${FONT}`, color: 'var(--bento-ink)', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  cText:       { font: `500 12.5px/1.25 ${FONT}`, color: 'var(--bento-t2)', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  th:          { font: `700 10px/1.2 ${FONT}`, letterSpacing: '.3px', textTransform: 'uppercase', color: 'var(--bento-t4)' },
  td:          { font: `800 15px/1 ${FONT}`, color: 'var(--bento-ink)', textAlign: 'right', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 },
  tdSub:       { font: `600 10.5px/1 ${FONT}`, color: 'var(--bento-t4)' },
  adTop:       { display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 },
  subRow:      { borderTop: '1px dashed var(--bento-line)', padding: '9px 0' },
  channelTag:  { flexShrink: 0, borderRadius: 7, background: 'rgba(212,160,23,.16)', padding: '4px 8px', font: `800 10.5px/1 ${FONT}`, color: 'var(--bento-ink)' },
  checkRow:    { display: 'flex', alignItems: 'flex-start', gap: 10, cursor: 'pointer' },
  code:        { flexShrink: 0, borderRadius: 7, background: 'var(--bento-ink)', padding: '4px 7px', font: '700 10.5px/1 ui-monospace, SFMono-Regular, Menlo, monospace', letterSpacing: '.5px', color: '#fff' },
  adName:      { font: `700 13.5px/1.2 ${FONT}`, color: 'var(--bento-ink)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
  archivedTag: { flexShrink: 0, borderRadius: 999, background: 'var(--bento-line)', padding: '3px 8px', font: `700 9.5px/1 ${FONT}`, textTransform: 'uppercase', letterSpacing: '.4px', color: 'var(--bento-t3)' },
  adLinkRow:   { display: 'flex', alignItems: 'center', gap: 6, marginTop: 6, minWidth: 0, flexWrap: 'wrap' },
  adLink:      { font: '500 11.5px/1 ui-monospace, SFMono-Regular, Menlo, monospace', color: 'var(--bento-t3)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 },
  miniBtn:     { flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: 4, border: 'none', borderRadius: 7, background: 'var(--bento-line)', padding: '4px 8px', font: `700 10.5px/1 ${FONT}`, color: 'var(--bento-t2)', cursor: 'pointer' },
  mRow:        { display: 'flex', flexDirection: 'column', gap: 12, padding: '14px 0', borderTop: '1px solid var(--bento-line)' },
  mNums:       { display: 'grid', gap: 6 },
  mNum:        { borderRadius: 12, background: 'var(--bento-line)', padding: '9px 8px', minWidth: 0 },
  mNumValue:   { font: `800 16px/1 ${FONT}`, color: 'var(--bento-ink)', margin: '0 0 5px' },
  mNumLabel:   { font: `600 9.5px/1.15 ${FONT}`, color: 'var(--bento-t3)', margin: 0 },
  empty:       { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, padding: '28px 12px 18px', textAlign: 'center' },
  emptyTitle:  { font: `800 15px/1.2 ${FONT}`, color: 'var(--bento-ink)', margin: '4px 0 0' },
  emptyText:   { font: `500 12.5px/1.45 ${FONT}`, color: 'var(--bento-t3)', margin: '0 0 8px', maxWidth: 360 },
  legend:      { borderRadius: 24, background: 'var(--bento-sand)', padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 7 },
  legendRow:   { font: `500 12.5px/1.45 ${FONT}`, color: 'var(--bento-sand-ink)', margin: 0 },
  legendTerm:  { fontWeight: 800 },
  legendNote:  { font: `600 12px/1.45 ${FONT}`, color: 'var(--bento-sand-ink)', margin: '4px 0 0', opacity: 0.8 },
  overlay:     { position: 'fixed', inset: 0, zIndex: 80, background: 'rgba(28,25,23,.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 },
  dialog:      { width: '100%', maxWidth: 440, borderRadius: 24, background: 'var(--bento-card)', padding: '20px 20px 18px', display: 'flex', flexDirection: 'column', gap: 14, boxShadow: '0 24px 60px rgba(0,0,0,.25)' },
  dialogHead:  { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  dialogTitle: { font: `800 18px/1.15 ${FONT}`, letterSpacing: '-.5px', color: 'var(--bento-ink)', margin: 0 },
  dialogText:  { font: `500 13px/1.45 ${FONT}`, color: 'var(--bento-t2)', margin: 0 },
  dialogHint:  { font: `500 12px/1.45 ${FONT}`, color: 'var(--bento-t3)', margin: 0, textAlign: 'center' },
  dialogActions: { display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 2 },
  closeBtn:    { width: 32, height: 32, border: 'none', borderRadius: 10, background: 'var(--bento-line)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
  field:       { display: 'flex', flexDirection: 'column', gap: 5 },
  fieldLabel:  { font: `700 10px/1 ${FONT}`, color: 'var(--bento-t4)', letterSpacing: '.3px', textTransform: 'uppercase' },
  fieldHint:   { font: `500 11.5px/1.35 ${FONT}`, color: 'var(--bento-t3)' },
  input:       { width: '100%', border: '1px solid var(--bento-divider)', borderRadius: 10, padding: '11px 12px', font: `600 13.5px/1.2 ${FONT}`, color: 'var(--bento-ink)', outline: 'none', background: 'var(--bento-line)', boxSizing: 'border-box' },
  linkBox:     { borderRadius: 12, background: 'var(--bento-ink)', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 },
  linkBoxLabel: { font: `800 9.5px/1 ${FONT}`, letterSpacing: '.12em', textTransform: 'uppercase', color: 'rgba(255,255,255,.5)' },
  linkBoxText: { font: '600 13px/1.3 ui-monospace, SFMono-Regular, Menlo, monospace', color: '#fff', wordBreak: 'break-all' },
}
