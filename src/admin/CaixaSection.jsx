// CaixaSection.jsx — a Caixa de entrada: tudo o que espera uma resposta
// (denúncias, problemas contados por grupos, respostas do app reportadas,
// Fale Conosco, pagamentos recusados e avisos automáticos) numa lista só, e
// o que já foi resolvido. Dados de /api/admin/inbox, buscados pelo
// PainelProvider (o número ao lado de Caixa no menu é o mesmo).
import { useState } from 'react'
import { usePainel } from './Painel'
import { plural } from './hojeMath'
import { inboxCount } from './areasMath'
import { T as makeT, e } from './painelEstilo'
import { A as makeA, a, Topo, Filtros, LinhaLink, Falha } from './Topo'
import { AttentionRows } from './HojePaineis'

export default function CaixaSection({ lang, compact = false }) {
  const { inbox: { data, failed, reload }, open, go } = usePainel()
  const A = makeA(lang), T = makeT(lang)
  const [tab, setTab] = useState('waiting')

  const due = data?.pastDue
  return (
    <div style={{ ...a.wrap, ...(compact ? a.wrapCompact : null) }}>
      <Topo title={A('inboxTitle')} sub={A('sub_inbox')} right={<button type="button" style={e.btn} onClick={() => go('messages')}>{A('title_messages')}</button>} />
      <Filtros label={A('filtersLabel')} value={tab} onChange={setTab} items={[['waiting', A('tabWaiting'), data ? inboxCount(data) : null], ['resolved', A('tabResolved'), null]]} />

      {failed && <Falha lang={lang} stale={!!data} onRetry={reload} />}
      {!data && !failed && <p style={e.empty}>{T('loading')}</p>}
      {data && tab === 'waiting' && (inboxCount(data) === 0 ? <p style={e.empty}>{T('allDone')}</p> : (
        <div style={e.card}><ul style={e.list}>
          {due.total > 0 && <LinhaLink first title={T(plural(due.total, 'pastDue'), { n: due.total })} text={T('pastDueSub')} onClick={() => open({ type: 'list', id: 'pastDue', list: due, days: 1 })} />}
          <AttentionRows lang={lang} items={data.waiting} first={due.total === 0} />
        </ul></div>
      ))}
      {data && tab === 'resolved' && (
        <>
          <p style={{ ...e.note, margin: 0 }}>{A('resolvedNote')}{data.avgCaseHours != null ? ` ${A(plural(data.avgCaseHours, 'avgHours'), { n: data.avgCaseHours })}` : ''}</p>
          {data.resolved.length === 0 ? <p style={e.empty}>{A('resolvedEmpty')}</p> : (
            <div style={e.card}><ul style={e.list}><AttentionRows lang={lang} items={data.resolved} /></ul></div>
          )}
        </>
      )}
      <section>
        <h2 style={e.h3}>{A('alsoHere')}</h2>
        <div style={e.card}><ul style={e.list}><LinhaLink first title={A('rulesBtn')} text={A('rulesSub')} onClick={() => open({ type: 'rules' })} /></ul></div>
      </section>
    </div>
  )
}
