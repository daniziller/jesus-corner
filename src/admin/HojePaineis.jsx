// HojePaineis.jsx — o que a gaveta mostra a partir da tela Hoje: a lista
// por trás de um número, tudo o que aconteceu, tudo o que espera resposta,
// uma mensagem do Fale Conosco e um aviso automático.
import { useState } from 'react'
import { t } from '../i18n'
import AppIcon from '../icons/AppIcon'
import { usePainel } from './Painel'
import { rowRight, eventText, whenLabel, priceLabel } from './hojeMath'
import { T as makeT, R as makeR, ctx, e, PersonRow, statusTag } from './painelEstilo'

const EVENT_ACCENT = { subscribed: 'var(--bento-accent)', canceled: 'var(--bento-ink)', refunded: 'var(--bento-ink)' }

function tagsFor(id, row, lang) {
  const T = makeT(lang), R = makeR(lang)
  if (id === 'pastDue' || id === 'revenue') return []
  if (id === 'subscribers') return row.canceling ? [[R('state_canceling'), 'warn']] : []
  if (id === 'newSubs') return [row.plan ? [R(`plan_${row.plan}`)] : null, row.store ? [R(`store_${row.store}`)] : null, row.state && row.state !== 'active' ? [R(`state_${row.state}`), 'warn'] : null].filter(Boolean)
  if (id === 'opened' && row.openedOnly) return [statusTag(row, lang), [T('openedOnly')]].filter(Boolean)
  return [statusTag(row, lang)].filter(Boolean)
}

export function ListPanel({ lang, id, list, days, amount, vars }) {
  const { openPerson } = usePainel()
  const T = makeT(lang)
  return (
    <>
      <h2 style={e.title}>{T(`list_${id}`)}: {amount ?? list.total}</h2>
      <p style={e.why}>{T(`why_${id}`, { period: T(`in_${days}`), ...vars })}</p>
      {list.rows.length === 0 ? <p style={e.empty}>{T('listEmpty')}</p> : (
        <div style={e.card}><ul style={e.list}>
          {list.rows.map((row, i) => <PersonRow key={`${row.userId}-${row.at}-${i}`} lang={lang} row={row} first={i === 0} tags={tagsFor(id, row, lang)} right={rowRight(id, row, ctx(lang))} onOpen={openPerson} />)}
        </ul></div>
      )}
      {list.total > list.rows.length && <p style={e.note}>{T('listCut', { n: list.rows.length, total: list.total })}</p>}
    </>
  )
}

export function EventRows({ lang, rows }) {
  const { openPerson } = usePainel()
  const c = ctx(lang)
  return (
    <ul style={e.list}>
      {rows.map((ev, i) => (
        <PersonRow key={`${ev.kind}-${ev.userId}-${ev.at}-${i}`} lang={lang} row={ev} first={i === 0} accent={EVENT_ACCENT[ev.kind]} text={eventText(ev, c)}
          right={[ev.kind === 'subscribed' || ev.kind === 'refunded' ? priceLabel(ev, c.T, c.money) : null, whenLabel(ev.at, c.now, lang, c.T)]} onOpen={openPerson} />
      ))}
    </ul>
  )
}

export function EventsPanel({ lang, events, days }) {
  const T = makeT(lang)
  return (
    <>
      <h2 style={e.title}>{T('eventsTitle')}</h2>
      <p style={e.why}>{T('eventsWhy', { period: T(`in_${days}`) })}</p>
      <div style={e.card}><EventRows lang={lang} rows={events.rows} /></div>
      {events.total > events.rows.length && <p style={e.note}>{T('listCut', { n: events.rows.length, total: events.total })}</p>}
    </>
  )
}

// Título e detalhe de cada coisa que espera uma resposta.
function attentionText(item, lang) {
  const T = makeT(lang)
  const done = item.decision ? t(`admin.moderation.decision.${item.decision}`, undefined, lang) : null
  if (item.type === 'contact') return [T('atContact', { name: item.name || item.email || '—' }), item.message]
  if (item.type === 'alert') return [item.title, item.detail]
  if (item.caseKind === 'message_report') return [T('atMessageReport'), [item.groupName, item.reason && t(`report.reason.${item.reason}`, undefined, lang), done].filter(Boolean).join(' · ')]
  if (item.caseKind === 'admin_report') return [T('atAdminReport'), [item.groupName, item.category && t(`reportProblem.category.${item.category}`, undefined, lang)].filter(Boolean).join(' · ')]
  return [T('atAnswer'), [item.answerStatus && t(`admin.reports.status.${item.answerStatus}`, undefined, lang), item.question].filter(Boolean).join(' · ')]
}

export function AttentionRows({ lang, items, onSand = false, first = true }) {
  const { open, openCase } = usePainel()
  const c = ctx(lang)
  return items.map((item, i) => {
    const [title, detail] = attentionText(item, lang)
    return (
      <li key={`${item.type}-${item.id}`}>
        <button type="button" className="painel-linha" style={{ ...e.row, cursor: 'pointer', ...(first && i === 0 ? { borderTop: 'none' } : onSand ? { borderTop: '1px solid rgba(90,67,39,.18)' } : null) }}
          onClick={() => (item.type === 'case' ? openCase({ kind: item.caseKind, id: item.id, resolved: !!item.resolved }) : open({ type: item.type, item }))}>
          <span style={e.rowMain}>
            <span className="painel-linha-nome" style={e.rowName}>{title}</span>
            <span style={{ ...e.rowText, ...clamp, ...(onSand ? { color: 'var(--bento-sand-ink)' } : null) }}>{detail}</span>
            <span style={{ ...e.rowText, fontSize: 12.5, ...(onSand ? { color: 'var(--bento-sand-ink)' } : null) }}>{whenLabel(item.at, c.now, lang, c.T)}</span>
          </span>
          <AppIcon name="ChevronRight" size={18} color={onSand ? 'var(--bento-sand-ink)' : 'var(--bento-t2)'} />
        </button>
      </li>
    )
  })
}
const clamp = { display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }

export function AttentionPanel({ lang, items }) {
  const T = makeT(lang)
  return (
    <>
      <h2 style={e.title}>{T('needsYou')}: {items.length}</h2>
      <p style={e.why}>{T('needsYouWhy')}</p>
      <div style={e.card}><ul style={e.list}><AttentionRows lang={lang} items={items} /></ul></div>
    </>
  )
}

export function ContactPanel({ lang, item }) {
  const { api, back, changed, openPerson } = usePainel()
  const T = makeT(lang)
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [sent, setSent] = useState(false)

  async function send() {
    if (!body.trim() || busy) return
    setBusy(true)
    setFailed(false)
    try {
      await api.replyToContactMessage({ id: item.id, replyBody: body.trim() })
      setSent(true)
      changed(item.id)
    } catch { setFailed(true) } finally { setBusy(false) }
  }

  async function remove() {
    if (busy || !window.confirm(t('admin.contact.deleteConfirm', undefined, lang))) return
    setBusy(true)
    setFailed(false)
    try { await api.deleteContactMessage({ id: item.id }); changed(item.id); back() }
    catch { setFailed(true); setBusy(false) }
  }
  const removeBtn = <button type="button" style={{ ...e.btn, ...e.btnSoft }} disabled={busy} onClick={remove}>{t('admin.contact.deleteBtn', undefined, lang)}</button>

  return (
    <>
      <h2 style={e.title}>{T('atContact', { name: item.name || item.email || '—' })}</h2>
      <p style={e.why}>{[item.email, whenLabel(item.at, new Date(), lang, T)].filter(Boolean).join(' · ')}</p>
      <p style={e.quote}>{item.message}</p>
      {item.userId && <button type="button" style={e.link} onClick={() => openPerson(item.userId)}>{T('openProfile')}</button>}
      {item.resolved ? (
        <>
          <h3 style={e.h3}>{t('admin.contact.yourReply', undefined, lang)}</h3>
          <p style={{ ...e.quote, marginTop: 0, background: 'var(--bento-card)', color: 'var(--bento-ink)' }}>{item.reply}</p>
          {failed && <p role="alert" style={e.error}>{T('actionFailed')}</p>}
          <div style={e.btnRow}>{removeBtn}</div>
        </>
      ) : sent ? (
        <>
          <p role="status" style={e.empty}>{T('replySent')}</p>
          <button type="button" style={e.btn} onClick={back}>{T('done')}</button>
        </>
      ) : (
        <>
          <label style={e.label} htmlFor="painel-resposta">{T('replyLabel')}</label>
          <textarea id="painel-resposta" rows={6} style={e.field} value={body} onChange={ev => setBody(ev.target.value)} />
          <p style={e.note}>{T('replyNote')}</p>
          {failed && <p role="alert" style={e.error}>{T('actionFailed')}</p>}
          <div style={e.btnRow}><button type="button" style={{ ...e.btn, opacity: busy || !body.trim() ? .5 : 1 }} disabled={busy || !body.trim()} onClick={send}>{T('replySend')}</button>{removeBtn}</div>
        </>
      )}
    </>
  )
}

// Avisos que o app cria sozinho (grupo crescendo demais, muitos
// cancelamentos): ver api/detect-master-alerts.js.
export function AlertPanel({ lang, item }) {
  const { api, back, changed, openGroup } = usePainel()
  const T = makeT(lang)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  async function decide(decision) {
    setBusy(true)
    setFailed(false)
    try { await api.decideMasterAlert({ id: item.id, decision }); changed(item.id); back() }
    catch { setFailed(true); setBusy(false) }
  }
  return (
    <>
      <h2 style={e.title}>{item.title}</h2>
      <p style={e.why}>{whenLabel(item.at, new Date(), lang, T)}</p>
      <p style={e.quote}>{item.detail}</p>
      {failed && <p role="alert" style={e.error}>{T('actionFailed')}</p>}
      <div style={e.btnRow}>
        {item.alertKind === 'crescimento' && item.sourceId && <button type="button" style={e.btn} onClick={() => openGroup(item.sourceId)}>{T('seeGroup')}</button>}
        {!item.resolved && <button type="button" style={{ ...e.btn, ...e.btnSoft }} disabled={busy} onClick={() => decide('resolved')}>{T('markDone')}</button>}
      </div>
    </>
  )
}
