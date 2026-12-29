// HojeSection.jsx — a entrada do painel (computador e, com `compact`,
// celular): o dia numa frase, quatro números, o que precisa de você e o que
// aconteceu. Todo número abre a lista de quem está por trás dele e todo
// nome abre a ficha da pessoa (src/admin/Painel.jsx). Dados de
// /api/admin/today (api/_lib/todayView.js).
import { useEffect, useRef, useState } from 'react'
import AppIcon from '../icons/AppIcon'
import { formatAmount } from '../billing/formatAmount'
import { useAtualizarSozinho } from '../comunidade/useAtualizarSozinho'
import { usePainel } from './Painel'
import { moneyText, plural, plural3 } from './hojeMath'
import { T as makeT, e } from './painelEstilo'
import { AttentionRows, EventRows } from './HojePaineis'

const PERIODS = [1, 7, 30]
const SHOW_ATTENTION = 5
const SHOW_EVENTS = 8

export default function HojeSection({ lang, compact = false }) {
  const { api, open, version } = usePainel()
  const T = makeT(lang)
  const [days, setDays] = useState(1)
  const [data, setData] = useState(null)
  const [failed, setFailed] = useState(false)
  // Só a resposta mais recente vale: trocar de período depressa não deixa a
  // atrasada aparecer no lugar.
  const requestRef = useRef(0)

  function load() {
    const id = ++requestRef.current
    return api.getAdminToday({ days })
      .then(d => { if (requestRef.current === id) { setData(d); setFailed(false) } })
      .catch(() => { if (requestRef.current === id) setFailed(true) })
  }
  useEffect(() => { load() }, [days, version])
  useAtualizarSozinho(load, { intervalMs: 5 * 60000 })
  useEffect(() => () => { requestRef.current++ }, [])

  const now = new Date()
  const dateText = now.toLocaleDateString(lang === 'en' ? 'en-US' : 'pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
  // Os textos seguem o período dos dados na tela, não o botão recém-tocado.
  const shownDays = data?.days ?? days
  const stale = !!data && data.days !== days

  const lists = data?.lists
  const openList = id => open({ type: 'list', id, list: lists[id], days: shownDays, amount: id === 'revenue' ? money.join(' + ') : null })
  const inline = (id, base) => {
    const n = lists[id].total
    const text = T(plural3(n, base), { n })
    return n === 0 ? <span>{text}</span> : <button type="button" className="painel-frase" onClick={() => openList(id)}>{text}</button>
  }
  // Reais primeiro; as outras moedas vão embaixo, nunca somadas.
  const money = data ? moneyText(data.mrrCents, formatAmount) : []

  const cards = data ? [
    ['subscribers', T('cardSubscribers'), lists.subscribers.total,
      [T(plural3(data.newSubscribers30d, 'cardNew'), { n: data.newSubscribers30d }), lists.canceling.total ? T(plural(lists.canceling.total, 'cardCanceling'), { n: lists.canceling.total }) : null].filter(Boolean).join(' · ')],
    ['revenue', T('cardRevenue'), money[0],
      money.length > 1 ? T('cardRevenueMore', { value: money.slice(1).join(' + ') }) : T('cardRevenueSub')],
    ['opened', T('cardOpened'), lists.opened.total, T('cardOpenedSub', { n: data.accounts })],
    ['trials', T('cardTrials'), lists.trials.total, T(plural3(data.trialsEndingToday, 'cardTrialsEnding'), { n: data.trialsEndingToday })],
  ] : []

  return (
    <div style={{ ...s.wrap, ...(compact ? s.wrapCompact : null) }}>
      <div style={s.top}>
        <div style={{ minWidth: 0 }}>
          <h1 style={s.h1}>{T('title')}</h1>
          <p style={s.sub}>{dateText.charAt(0).toUpperCase() + dateText.slice(1)}</p>
          {lists?.online.total > 0 && (
            <button type="button" style={s.online} onClick={() => openList('online')}><span style={s.dot} aria-hidden="true" />{T(plural(lists.online.total, 'online'), { n: lists.online.total })}</button>
          )}
        </div>
        <div style={{ ...s.seg, ...(compact ? { width: '100%' } : null) }} role="group" aria-label={T('periodLabel')}>
          {PERIODS.map(p => <button key={p} type="button" aria-pressed={days === p} style={{ ...s.segBtn, ...(compact ? { flex: 1 } : null), ...(days === p ? s.segOn : null) }} onClick={() => setDays(p)}>{T(`period_${p}`)}</button>)}
        </div>
      </div>

      {failed && (
        <div style={{ ...e.card, padding: 18 }} role="alert">
          <p style={{ ...e.empty, marginTop: 0 }}>{T(data ? 'refreshFailed' : 'loadFailed')}</p>
          <button type="button" style={{ ...e.btn, ...s.retry }} onClick={load}>{T('retry')}</button>
        </div>
      )}
      {!data && !failed && <p style={e.empty}>{T('loading')}</p>}

      {data && (
        <div style={{ opacity: stale ? .5 : 1, display: 'flex', flexDirection: 'column', gap: 12 }} aria-busy={stale}>
          <p style={{ ...s.phrase, ...(compact ? s.phraseCompact : null) }}>
            {T(`lead_${shownDays}`)} {inline('newSubs', 'newSubs')}, {inline('newAccounts', 'newAccounts')} {T('and')} {inline('opened', 'people')} {T('inApp')}
          </p>

          <div style={{ ...s.cards, ...(compact ? s.cardsCompact : null) }}>
            {cards.map(([id, label, value, sub]) => (
              <button key={id} type="button" className="painel-numero" style={s.card} onClick={() => openList(id)}>
                <span style={s.cardLabel}>{label}</span>
                <span style={{ ...s.cardValue, ...(compact ? { fontSize: 27 } : null) }}>{value}</span>
                <span style={s.cardSub}>{sub}</span>
              </button>
            ))}
          </div>

          <div style={{ ...s.two, ...(compact ? { gridTemplateColumns: 'minmax(0, 1fr)' } : null) }}>
            <section style={s.sand}>
              <h2 style={{ ...s.h2, color: 'var(--bento-sand-ink-strong)' }}>{T('needsYou')}</h2>
              {lists.pastDue.total + data.attention.length === 0 ? <p style={{ ...e.empty, color: 'var(--bento-sand-ink)' }}>{T('allDone')}</p> : (
                <ul style={e.list}>
                  {lists.pastDue.total > 0 && (
                    <li>
                      <button type="button" className="painel-linha" style={{ ...e.row, borderTop: 'none', cursor: 'pointer' }} onClick={() => openList('pastDue')}>
                        <span style={e.rowMain}>
                          <span className="painel-linha-nome" style={e.rowName}>{T(plural(lists.pastDue.total, 'pastDue'), { n: lists.pastDue.total })}</span>
                          <span style={{ ...e.rowText, color: 'var(--bento-sand-ink)' }}>{T('pastDueSub')}</span>
                        </span>
                        <AppIcon name="ChevronRight" size={18} color="var(--bento-sand-ink)" />
                      </button>
                    </li>
                  )}
                  <AttentionRows lang={lang} items={data.attention.slice(0, SHOW_ATTENTION)} onSand first={lists.pastDue.total === 0} />
                </ul>
              )}
              {data.attention.length > SHOW_ATTENTION && <button type="button" style={e.link} onClick={() => open({ type: 'attention', items: data.attention })}>{T('seeAll', { n: data.attention.length })}</button>}
            </section>

            <section style={s.white}>
              <h2 style={s.h2}>{T('eventsTitle')}</h2>
              {data.events.total === 0 ? <p style={e.empty}>{T(`eventsNone_${shownDays}`)}</p> : <EventRows lang={lang} rows={data.events.rows.slice(0, SHOW_EVENTS)} />}
              {data.events.total > SHOW_EVENTS && <button type="button" style={e.link} onClick={() => open({ type: 'events', events: data.events, days: shownDays })}>{T('seeAll', { n: data.events.total })}</button>}
            </section>
          </div>
        </div>
      )}
    </div>
  )
}

const s = {
  wrap: { display: 'flex', flexDirection: 'column', gap: 20, padding: '32px 32px 48px', fontFamily: 'var(--font-bento)', color: 'var(--bento-ink)' },
  wrapCompact: { padding: '22px 16px 28px', gap: 16 },
  top: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 14 },
  h1: { font: '800 34px/1.05 var(--font-bento)', letterSpacing: '-.035em', margin: 0 },
  sub: { font: '500 15px/1.4 var(--font-bento)', color: 'var(--bento-t2)', margin: '6px 0 0' },
  online: { display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 44, border: 'none', background: 'none', padding: 0, cursor: 'pointer', font: '700 14px/1.3 var(--font-bento)', color: 'var(--bento-ink)' },
  dot: { width: 9, height: 9, borderRadius: 99, background: '#2E7D32' },
  seg: { display: 'flex', background: 'var(--bento-toggle-off)', borderRadius: 14, padding: 4, boxSizing: 'border-box' },
  segBtn: { minHeight: 44, border: 'none', background: 'none', borderRadius: 11, padding: '0 16px', cursor: 'pointer', font: '700 14px/1 var(--font-bento)', color: 'var(--bento-t2)' },
  segOn: { background: 'var(--bento-card)', color: 'var(--bento-ink)' },
  phrase: { font: '700 32px/1.4 var(--font-bento)', letterSpacing: '-.03em', maxWidth: '23em', margin: '0 0 12px' },
  phraseCompact: { fontSize: 24 },
  cards: { display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 12 },
  cardsCompact: { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' },
  card: { display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0, border: 'none', borderRadius: 22, background: 'var(--bento-card)', padding: '18px 18px', textAlign: 'left', cursor: 'pointer', color: 'var(--bento-ink)' },
  cardLabel: { font: '600 14px/1.3 var(--font-bento)', color: 'var(--bento-t2)' },
  cardValue: { font: '800 33px/1.1 var(--font-bento)', letterSpacing: '-.04em', whiteSpace: 'nowrap' },
  cardSub: { font: '500 13px/1.35 var(--font-bento)', color: 'var(--bento-t2)' },
  two: { display: 'grid', gridTemplateColumns: 'minmax(0, 5fr) minmax(0, 7fr)', gap: 12, alignItems: 'start' },
  h2: { font: '800 18px/1.3 var(--font-bento)', letterSpacing: '-.02em', margin: '0 0 6px' },
  sand: { borderRadius: 22, background: 'var(--bento-sand)', padding: 18, minWidth: 0 },
  white: { borderRadius: 22, background: 'var(--bento-card)', padding: 18, minWidth: 0 },
  retry: { marginTop: 4 },
}
