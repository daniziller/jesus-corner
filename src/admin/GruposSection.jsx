// GruposSection.jsx — a área Grupos: todos os grupos e igrejas do app, com
// busca e filtros; cada linha abre a ficha do grupo na gaveta
// (GrupoPanel.jsx). Dados de /api/admin/groups.
import { useEffect, useMemo, useRef, useState } from 'react'
import AppIcon from '../icons/AppIcon'
import { usePainel } from './Painel'
import { plural } from './hojeMath'
import { GROUP_FILTERS, averageMembers, countGroups, filterGroups } from './areasMath'
import { T as makeT, e, Tag } from './painelEstilo'
import { t } from '../i18n'
import { A as makeA, a, Topo, Filtros, Campo, Falha, BotaoGaveta } from './Topo'

const PAGE = 50
export const G = lang => (key, vars) => t(`admin.groups.${key}`, vars, lang)

export default function GruposSection({ lang, compact = false }) {
  const { api, version, open } = usePainel()
  const A = makeA(lang), T = makeT(lang), g = G(lang)
  const [data, setData] = useState(null)
  const [failed, setFailed] = useState(false)
  const [filter, setFilter] = useState('all')
  const [query, setQuery] = useState('')
  const [shown, setShown] = useState(PAGE)
  const requestRef = useRef(0)

  function load() {
    const id = ++requestRef.current
    api.getAdminGroupsList()
      .then(d => { if (requestRef.current === id) { setData(d); setFailed(false) } })
      .catch(() => { if (requestRef.current === id) setFailed(true) })
  }
  useEffect(() => { load(); return () => { requestRef.current++ } }, [version])

  const groups = data?.groups
  const counts = useMemo(() => (groups ? countGroups(groups) : {}), [groups])
  const rows = useMemo(() => (groups ? filterGroups(groups, filter, query) : []), [groups, filter, query])
  const average = groups ? averageMembers(groups) : 0

  return (
    <div style={{ ...a.wrap, ...(compact ? a.wrapCompact : null) }}>
      <Topo title={A('groups')} sub={g('sub')} right={<BotaoGaveta panel={{ type: 'export' }} soft>{A('exportBtn')}</BotaoGaveta>} />
      <Campo value={query} onChange={v => { setQuery(v); setShown(PAGE) }} placeholder={g('search')} />
      <Filtros wrap={!compact} label={A('filtersLabel')} value={filter} onChange={id => { setFilter(id); setShown(PAGE) }}
        items={GROUP_FILTERS.map(id => [id, g(`f_${id}`), counts[id] ?? null])} />

      {failed && <Falha lang={lang} stale={!!data} onRetry={load} />}
      {!data && !failed && <p style={e.empty}>{T('loading')}</p>}
      {data && (
        <section aria-live="polite">
          <p style={{ ...e.note, margin: '0 0 8px' }}>{g(`why_${filter}`)}{filter === 'all' && average > 0 ? ` ${g('average', { n: g(plural(average, 'people'), { n: average }) })}` : ''}</p>
          {rows.length === 0 ? <p style={e.empty}>{query.trim() ? g('noMatch', { q: query.trim() }) : g('empty')}</p> : (
            <div style={e.card}><ul style={e.list}>
              {rows.slice(0, shown).map((row, i) => <GroupRow key={row.id} lang={lang} group={row} first={i === 0} onOpen={() => open({ type: 'group', id: row.id })} />)}
            </ul></div>
          )}
          {rows.length > shown && <button type="button" style={e.link} onClick={() => setShown(n => n + PAGE)}>{A('showMore', { n: Math.min(PAGE, rows.length - shown), total: rows.length })}</button>}
        </section>
      )}
    </div>
  )
}

function GroupRow({ lang, group, first, onOpen }) {
  const g = G(lang)
  const tags = [
    group.flagged && [g('tagFlagged'), 'warn'],
    group.openReportsCount > 0 && [g(plural(group.openReportsCount, 'tagReports'), { n: group.openReportsCount }), 'warn'],
    group.stopped && [g('tagStopped')],
  ].filter(Boolean)
  return (
    <li>
      <button type="button" className="painel-linha" style={{ ...e.row, cursor: 'pointer', ...(first ? { borderTop: 'none' } : null) }} onClick={onOpen}>
        <span style={e.rowMain}>
          <span className="painel-linha-nome" style={e.rowName}>{group.name}</span>
          <span style={e.rowText}>{[group.adminName ? g('ledBy', { name: group.adminName }) : g('noLeader'), g(plural(group.memberCount, 'people'), { n: group.memberCount })].join(' · ')}</span>
          {tags.length > 0 && <span style={e.tags}>{tags.map(([label, tone]) => <Tag key={label} tone={tone}>{label}</Tag>)}</span>}
        </span>
        <span style={e.rowRight}>
          <span style={e.rightTop}>{group.readingPct == null ? '—' : `${group.readingPct}%`}</span>
          <span style={e.rightBottom}>{g(group.readingPct == null ? 'readingUnknown' : 'reading')}</span>
        </span>
        <AppIcon name="ChevronRight" size={18} color="var(--bento-t2)" />
      </button>
    </li>
  )
}
