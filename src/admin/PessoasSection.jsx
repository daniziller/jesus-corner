// PessoasSection.jsx — a área Pessoas: contas, assinaturas, atividade e
// acessos num lugar só. A busca (nome ou e-mail) e os filtros trabalham
// sobre a mesma lista; cada linha abre a ficha da pessoa. Dados de
// /api/admin/people (api/_lib/peopleView.js).
import { useEffect, useMemo, useRef, useState } from 'react'
import { usePainel } from './Painel'
import { peopleRight } from './hojeMath'
import { PEOPLE_FILTERS, filterPeople, countPeople } from './areasMath'
import { R as makeR, T as makeT, ctx, e, PersonRow, statusTag } from './painelEstilo'
import { A as makeA, a, Topo, Filtros, Campo, LinhaLink, Falha, BotaoGaveta } from './Topo'

const PAGE = 50

export default function PessoasSection({ lang, compact = false, initialFilter = 'all' }) {
  const { api, version, openPerson, go } = usePainel()
  const A = makeA(lang), T = makeT(lang), R = makeR(lang)
  const [data, setData] = useState(null)
  const [failed, setFailed] = useState(false)
  const [filter, setFilter] = useState(initialFilter)
  const [query, setQuery] = useState('')
  const [shown, setShown] = useState(PAGE)
  const requestRef = useRef(0)

  function load() {
    const id = ++requestRef.current
    api.getAdminPeople()
      .then(d => { if (requestRef.current === id) { setData(d); setFailed(false) } })
      .catch(() => { if (requestRef.current === id) setFailed(true) })
  }
  useEffect(() => { load(); return () => { requestRef.current++ } }, [version])

  const people = data?.people
  const counts = useMemo(() => (people ? countPeople(people) : {}), [people])
  const rows = useMemo(() => (people ? filterPeople(people, filter, query) : []), [people, filter, query])
  const c = ctx(lang)

  function tags(p) {
    return [
      p.lists.includes('pastDue') ? [A('tagPastDue'), 'warn'] : statusTag(p, lang),
      p.lists.includes('canceling') ? [R('state_canceling'), 'warn'] : null,
      p.lists.includes('left') ? [A('tagLeft')] : null,
    ].filter(Boolean)
  }

  return (
    <div style={{ ...a.wrap, ...(compact ? a.wrapCompact : null) }}>
      <Topo title={A('people')} sub={A('sub_people')} right={<BotaoGaveta panel={{ type: 'grant' }}>{A('grantBtn')}</BotaoGaveta>} />
      <Campo value={query} onChange={v => { setQuery(v); setShown(PAGE) }} placeholder={A('searchPeople')} />
      <Filtros wrap={!compact} label={A('filtersLabel')} value={filter} onChange={id => { setFilter(id); setShown(PAGE) }}
        items={PEOPLE_FILTERS.map(id => [id, A(`f_${id}`), people ? counts[id] : null])} />

      {failed && <Falha lang={lang} stale={!!data} onRetry={load} />}
      {!data && !failed && <p style={e.empty}>{T('loading')}</p>}
      {data && (
        <section aria-live="polite">
          <p style={{ ...e.note, margin: '0 0 8px' }}>{A(`why_${filter}`)}</p>
          {rows.length === 0 ? <p style={e.empty}>{query.trim() ? A('noMatch', { q: query.trim() }) : T('listEmpty')}</p> : (
            <div style={e.card}><ul style={e.list}>
              {rows.slice(0, shown).map((p, i) => (
                <PersonRow key={p.userId} lang={lang} row={p} first={i === 0} text={p.name ? p.email : null} tags={tags(p)} right={peopleRight(filter, p, c)} onOpen={openPerson} />
              ))}
            </ul></div>
          )}
          {rows.length > shown && <button type="button" style={e.link} onClick={() => setShown(n => n + PAGE)}>{A('showMore', { n: Math.min(PAGE, rows.length - shown), total: rows.length })}</button>}
        </section>
      )}

      <section>
        <h2 style={e.h3}>{A('peopleByDate')}</h2>
        <div style={e.card}><ul style={e.list}>
          <LinhaLink first title={A('title_activity')} text={A('sub_activity')} onClick={() => go('activity')} />
          <LinhaLink title={A('title_subscriptions')} text={A('sub_subscriptions')} onClick={() => go('subscriptions')} />
        </ul></div>
      </section>
    </div>
  )
}
