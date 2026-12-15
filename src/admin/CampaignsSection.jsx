// Área Campanhas do painel (2026-12-15): o relatório por código de anúncio
// e o criador de links. É a única parte do painel que a agência dos
// anúncios enxerga (CAMPAIGN_VIEWER_EMAILS — api/_lib/adminAuth.js), então
// vive num arquivo próprio, sem nada do resto do AdminScreen.
//
// Só totais: visitas, cadastros, testes grátis e assinaturas por código.
// Nenhum nome, e-mail ou conta chega aqui — o servidor
// (api/admin/campaigns.js) já devolve somado.
//
// `compact`: a versão do celular (cartões no lugar da tabela).
// `api`: de onde vêm os dados — o padrão é o servidor; a pré-visualização
// de desenvolvimento (dev/campanhas.jsx) passa dados de exemplo.
import { useCallback, useEffect, useMemo, useState } from 'react'
import AppIcon from '../icons/AppIcon'
import { t } from '../i18n'
import { downloadCsvRows } from './csv'
import { getCampaignReport, createCampaignLink, archiveCampaignLink } from './adminStore'
import { PERIODS, NAME_MAX, normalizeCode, cleanName, validateLink, suggestCode, campaignLink, reportCsvRows } from './campaignMath'

const FONT = 'var(--font-bento)'
const DEFAULT_API = { getCampaignReport, createCampaignLink, archiveCampaignLink }

export default function CampaignsSection({ lang, compact = false, api = DEFAULT_API }) {
  const C = useCallback((key, vars) => t(`admin.campaigns.${key}`, vars, lang), [lang])
  const nf = n => Number(n ?? 0).toLocaleString(lang === 'en' ? 'en-US' : 'pt-BR')
  const pf = n => (n == null ? '–' : `${Number(n).toLocaleString(lang === 'en' ? 'en-US' : 'pt-BR', { maximumFractionDigits: 1 })}%`)

  const [days, setDays] = useState(30)
  const [report, setReport] = useState(null)
  const [error, setError] = useState(false)
  const [creating, setCreating] = useState(false)
  const [copied, setCopied] = useState('')
  const [showArchived, setShowArchived] = useState(false)

  const load = useCallback(() => {
    setError(false)
    return api.getCampaignReport({ days }).then(setReport).catch(() => setError(true))
  }, [api, days])
  useEffect(() => { load() }, [load])

  const rows = useMemo(() => (report?.rows ?? []).filter(r => showArchived || !r.archived), [report, showArchived])
  const archivedCount = (report?.rows ?? []).filter(r => r.archived).length
  const totals = report?.totals

  function copy(url, code) {
    const done = () => { setCopied(code); setTimeout(() => setCopied(c => (c === code ? '' : c)), 1800) }
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(url).then(done).catch(() => window.prompt(C('copyFallback'), url))
    else window.prompt(C('copyFallback'), url)
  }

  function download() {
    if (!report) return
    const head = ['csvCode', 'csvName', 'csvLink', 'colVisits', 'colSignups', 'colLinked', 'colTrials', 'colPaid'].map(k => C(k))
    downloadCsvRows(`campanhas-${days || 'tudo'}.csv`, reportCsvRows({ ...report, rows }, head))
  }

  async function toggleArchive(row) {
    try {
      await api.archiveCampaignLink({ code: row.code, archived: !row.archived })
      await load()
    } catch { setError(true) }
  }

  const stats = [
    { key: 'visits', label: C('colVisits'), value: nf(totals?.visits), sub: C('statVisitsSub'), dark: true },
    { key: 'signups', label: C('colSignups'), value: nf(totals?.signups), sub: C('statRate', { pct: pf(totals?.signupRate) }) },
    { key: 'trials', label: C('colTrials'), value: nf(totals?.trials), sub: C('statAmongLinked', { n: nf(totals?.linked) }) },
    { key: 'paid', label: C('colPaid'), value: nf(totals?.paid), sub: C('statPaidRate', { pct: pf(totals?.paidRate) }), accent: true },
  ]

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
        <button type="button" style={s.ghostBtn} onClick={download} disabled={!rows.length}>
          <AppIcon name="Download" size={14} color="var(--bento-t2)" />
          {C('downloadBtn')}
        </button>
      </div>

      {error && <p style={s.error}>{C('loadError')}</p>}
      {!report && !error && <p style={s.hint}>{t('admin.loading', undefined, lang)}</p>}

      {report && (
        <>
          <div style={{ ...s.stats, ...(compact ? s.statsCompact : null) }}>
            {stats.map(st => (
              <div key={st.key} style={{ ...s.stat, ...(st.dark ? s.statDark : null) }}>
                <p style={{ ...s.statLabel, ...(st.dark ? { color: 'rgba(255,255,255,.5)' } : null) }}>{st.label}</p>
                <p style={{ ...s.statValue, ...(st.dark ? { color: '#fff' } : null), ...(st.accent ? { color: 'var(--bento-accent)' } : null) }}>{st.value}</p>
                <p style={{ ...s.statSub, ...(st.dark ? { color: 'rgba(255,255,255,.6)' } : null) }}>{st.sub}</p>
              </div>
            ))}
          </div>

          <div style={s.card}>
            <div style={s.cardHead}>
              <p style={s.kicker}>{C('tableTitle')}</p>
              {archivedCount > 0 && (
                <button type="button" style={s.linkBtn} onClick={() => setShowArchived(v => !v)}>
                  {showArchived ? C('hideArchived') : C('showArchived', { n: archivedCount })}
                </button>
              )}
            </div>

            {rows.length === 0 ? (
              <div style={s.empty}>
                <AppIcon name="Megaphone" size={24} color="var(--bento-t4)" />
                <p style={s.emptyTitle}>{C('emptyTitle')}</p>
                <p style={s.emptyText}>{C('emptyText')}</p>
                <button type="button" style={s.primaryBtn} onClick={() => setCreating(true)}>
                  <AppIcon name="Plus" size={15} color="var(--bento-ink)" />
                  {C('createBtn')}
                </button>
              </div>
            ) : compact ? (
              <div style={{ display: 'flex', flexDirection: 'column' }} data-celular="">
                {rows.map((r, i) => (
                  <div key={r.code} style={{ ...s.mRow, ...(i === 0 ? { borderTop: 'none', paddingTop: 8 } : null), ...(r.archived ? { opacity: 0.55 } : null) }}>
                    <AdCell row={r} C={C} copied={copied === r.code} onCopy={() => copy(r.link, r.code)} onArchive={() => toggleArchive(r)} />
                    <div style={s.mNums}>
                      {[['colVisits', r.visits], ['colSignups', r.signups], ['colTrials', r.trials], ['colPaid', r.paid]].map(([k, v]) => (
                        <div key={k} style={s.mNum}>
                          <p style={{ ...s.mNumValue, ...(k === 'colPaid' && v > 0 ? { color: 'var(--bento-accent)' } : null) }}>{nf(v)}</p>
                          <p style={s.mNumLabel}>{C(k)}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div role="table" aria-label={C('tableTitle')}>
                <div role="row" style={{ ...s.tRow, ...s.tHead }}>
                  <span role="columnheader" style={s.th}>{C('colAd')}</span>
                  {['colVisits', 'colSignups', 'colLinked', 'colTrials', 'colPaid'].map(k => <span key={k} role="columnheader" style={{ ...s.th, textAlign: 'right' }}>{C(k)}</span>)}
                </div>
                {rows.map(r => (
                  <div key={r.code} role="row" style={{ ...s.tRow, ...(r.archived ? { opacity: 0.55 } : null) }}>
                    <span role="cell" style={{ minWidth: 0 }}>
                      <AdCell row={r} C={C} copied={copied === r.code} onCopy={() => copy(r.link, r.code)} onArchive={() => toggleArchive(r)} />
                    </span>
                    <span role="cell" style={s.td}>{nf(r.visits)}</span>
                    <span role="cell" style={s.td}>{nf(r.signups)}<small style={s.tdSub}>{pf(r.signupRate)}</small></span>
                    <span role="cell" style={s.td}>{nf(r.linked)}</span>
                    <span role="cell" style={s.td}>{nf(r.trials)}</span>
                    <span role="cell" style={{ ...s.td, ...(r.paid > 0 ? { color: 'var(--bento-accent)' } : null) }}>{nf(r.paid)}<small style={s.tdSub}>{pf(r.paidRate)}</small></span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={s.legend}>
            <p style={s.kicker}>{C('legendTitle')}</p>
            {['Visits', 'Signups', 'Linked', 'Trials', 'Paid'].map(k => (
              <p key={k} style={s.legendRow}><strong style={s.legendTerm}>{C(`col${k}`)}</strong> {C(`legend${k}`)}</p>
            ))}
            <p style={s.legendNote}>{C('legendPrivacy')}</p>
          </div>
        </>
      )}

      {creating && (
        <CreateLinkDialog
          C={C}
          existingCodes={(report?.rows ?? []).map(r => r.code)}
          create={api.createCampaignLink}
          onCopy={copy}
          copied={copied}
          onClose={created => { setCreating(false); if (created) load() }}
        />
      )}
    </div>
  )
}

function AdCell({ row, C, copied, onCopy, onArchive }) {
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
        <button type="button" style={s.miniBtn} onClick={onArchive} aria-label={C(row.archived ? 'restoreAria' : 'archiveAria', { code: row.code })}>
          <AppIcon name={row.archived ? 'ArchiveRestore' : 'Archive'} size={12} color="var(--bento-t3)" />
          {row.archived ? C('restore') : C('archive')}
        </button>
      </div>
    </div>
  )
}

// "Criar link": nome do anúncio + código (sugerido pelo nome até a pessoa
// mexer nele). Depois de criado, mostra o link pronto para copiar.
function CreateLinkDialog({ C, existingCodes, create, onCopy, copied, onClose }) {
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [touched, setTouched] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [done, setDone] = useState(null)

  const effectiveCode = touched ? code : suggestCode(name, existingCodes)
  const check = validateLink({ name, code: effectiveCode }, existingCodes)
  const preview = campaignLink(effectiveCode || 'CODIGO')

  async function submit(e) {
    e.preventDefault()
    if (check !== 'ok') { setProblem(check); return }
    setBusy(true); setProblem('')
    try {
      const link = await create({ name: cleanName(name), code: effectiveCode })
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

        {done ? (
          <>
            <p style={s.dialogText}>{C('createdText', { name: done.name })}</p>
            <div style={s.linkBox}>
              <span style={s.linkBoxText}>{done.url}</span>
            </div>
            <button type="button" style={{ ...s.primaryBtn, width: '100%', justifyContent: 'center', padding: '13px 16px' }} onClick={() => onCopy(done.url, done.code)}>
              <AppIcon name={copied === done.code ? 'Check' : 'Copy'} size={15} color="var(--bento-ink)" />
              {copied === done.code ? C('copied') : C('copyLink')}
            </button>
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
              <input style={{ ...s.input, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', letterSpacing: 1 }} value={effectiveCode} maxLength={12} placeholder="VD01" onChange={e => { setTouched(true); setCode(normalizeCode(e.target.value)); setProblem('') }} />
              <span style={s.fieldHint}>{C('codeHint')}</span>
            </label>
            <div style={s.linkBox}>
              <span style={s.linkBoxLabel}>{C('previewLabel')}</span>
              <span style={s.linkBoxText}>{preview}</span>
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
  tRow:        { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 76px 96px 96px 76px 96px', alignItems: 'center', gap: 8, padding: '13px 0', borderTop: '1px solid var(--bento-line)' },
  tHead:       { borderTop: 'none', padding: '8px 0 10px' },
  th:          { font: `700 10px/1.2 ${FONT}`, letterSpacing: '.3px', textTransform: 'uppercase', color: 'var(--bento-t4)' },
  td:          { font: `800 15px/1 ${FONT}`, color: 'var(--bento-ink)', textAlign: 'right', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 },
  tdSub:       { font: `600 10.5px/1 ${FONT}`, color: 'var(--bento-t4)' },
  adTop:       { display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 },
  code:        { flexShrink: 0, borderRadius: 7, background: 'var(--bento-ink)', padding: '4px 7px', font: '700 10.5px/1 ui-monospace, SFMono-Regular, Menlo, monospace', letterSpacing: '.5px', color: '#fff' },
  adName:      { font: `700 13.5px/1.2 ${FONT}`, color: 'var(--bento-ink)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
  archivedTag: { flexShrink: 0, borderRadius: 999, background: 'var(--bento-line)', padding: '3px 8px', font: `700 9.5px/1 ${FONT}`, textTransform: 'uppercase', letterSpacing: '.4px', color: 'var(--bento-t3)' },
  adLinkRow:   { display: 'flex', alignItems: 'center', gap: 6, marginTop: 6, minWidth: 0, flexWrap: 'wrap' },
  adLink:      { font: '500 11.5px/1 ui-monospace, SFMono-Regular, Menlo, monospace', color: 'var(--bento-t3)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 },
  miniBtn:     { flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: 4, border: 'none', borderRadius: 7, background: 'var(--bento-line)', padding: '4px 8px', font: `700 10.5px/1 ${FONT}`, color: 'var(--bento-t2)', cursor: 'pointer' },
  mRow:        { display: 'flex', flexDirection: 'column', gap: 12, padding: '14px 0', borderTop: '1px solid var(--bento-line)' },
  mNums:       { display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 6 },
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
