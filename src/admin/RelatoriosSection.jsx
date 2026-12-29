// RelatoriosSection.jsx — a área Relatórios (o que se olha com calma, uma
// vez por semana) e o relatório "Quem continua voltando".
import { useEffect, useState } from 'react'
import { usePainel } from './Painel'
import { REPORTS } from './areasMath'
import { T as makeT, e } from './painelEstilo'
import { A as makeA, a, Topo, LinhaLink, Falha, BotaoGaveta } from './Topo'

export default function RelatoriosSection({ lang, compact = false }) {
  const { go } = usePainel()
  const A = makeA(lang)
  return (
    <div style={{ ...a.wrap, ...(compact ? a.wrapCompact : null) }}>
      <Topo title={A('reports')} sub={A('sub_reports')} right={<BotaoGaveta panel={{ type: 'export' }} soft>{A('exportBtn')}</BotaoGaveta>} />
      <div style={e.card}><ul style={e.list}>
        {REPORTS.map((id, i) => <LinhaLink key={id} first={i === 0} title={A(`title_${id}`)} text={A(`sub_${id}`)} onClick={() => go(id)} />)}
      </ul></div>
    </div>
  )
}

export function VoltandoSection({ lang, compact = false }) {
  const { api, open } = usePainel()
  const A = makeA(lang), T = makeT(lang)
  const [data, setData] = useState(null)
  const [failed, setFailed] = useState(false)
  const [tries, setTries] = useState(0)
  useEffect(() => {
    let alive = true
    setFailed(false)
    api.getAdminReturning().then(d => { if (alive) setData(d) }).catch(() => { if (alive) setFailed(true) })
    return () => { alive = false }
  }, [tries])

  const weeks = data?.weeks.filter(w => w.eligible > 0) ?? []
  return (
    <div style={{ ...a.wrap, ...(compact ? a.wrapCompact : null) }}>
      {!compact && <Topo title={A('title_retention')} sub={A('sub_retention')} />}
      <p style={{ ...e.note, margin: 0 }}>{A('returnWhy')}</p>
      {failed && <Falha lang={lang} onRetry={() => setTries(n => n + 1)} />}
      {!data && !failed && <p style={e.empty}>{T('loading')}</p>}
      {data && weeks.length === 0 && <p style={e.empty}>{A('returnEmpty')}</p>}
      {weeks.length > 0 && (
        <div style={e.card}><ul style={e.list}>
          {weeks.map((w, i) => (
            <li key={w.week}>
              <button type="button" className="painel-linha" style={{ ...e.row, cursor: 'pointer', ...(i === 0 ? { borderTop: 'none' } : null) }} onClick={() => open({ type: 'list', id: 'returned', list: w.list, days: 1, vars: { week: w.week } })}>
                <span style={e.rowMain}>
                  <span className="painel-linha-nome" style={e.rowName}>{A('returnWeek', { n: w.week })}</span>
                  <span style={v.track} aria-hidden="true"><span style={{ ...v.fill, width: `${w.pct}%` }} /></span>
                </span>
                <span style={e.rowRight}>
                  <span style={{ ...e.rightTop, fontSize: 18 }}>{w.pct}%</span>
                  <span style={e.rightBottom}>{A('returnOf', { n: w.list.total, total: w.eligible })}</span>
                </span>
              </button>
            </li>
          ))}
        </ul></div>
      )}
    </div>
  )
}

const v = {
  track: { display: 'block', height: 10, borderRadius: 6, background: 'var(--bento-line)', overflow: 'hidden', marginTop: 4 },
  fill: { display: 'block', height: '100%', minWidth: 3, borderRadius: 6, background: 'var(--bento-accent)' },
}
