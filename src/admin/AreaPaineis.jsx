// AreaPaineis.jsx — o que os botões das áreas abrem na gaveta: dar acesso,
// baixar planilha, as pessoas de um grupo e uma resposta do app reportada.
import { useEffect, useState } from 'react'
import { t } from '../i18n'
import { usePainel } from './Painel'
import { whenLabel } from './hojeMath'
import { T as makeT, e, PersonRow } from './painelEstilo'
import { A as makeA, LinhaLink } from './Topo'
import { downloadNumbers, downloadGroups, downloadModerationLog } from './planilhas'

export function GrantPanel({ lang }) {
  const { go } = usePainel()
  const A = makeA(lang)
  return (
    <>
      <h2 style={e.title}>{A('grantBtn')}</h2>
      <p style={e.why}>{A('grantWhy')}</p>
      <div style={e.card}><ul style={e.list}>
        <LinhaLink first title={A('title_access')} text={A('sub_access')} onClick={() => go('access')} />
        <LinhaLink title={A('title_invites')} text={A('sub_invites')} onClick={() => go('invites')} />
      </ul></div>
    </>
  )
}

export function ExportPanel({ lang }) {
  const { api } = usePainel()
  const A = makeA(lang), T = makeT(lang)
  const [state, setState] = useState('idle')
  async function run(job) {
    if (state === 'busy') return
    setState('busy')
    try { setState((await job(api)) ? 'done' : 'empty') } catch { setState('failed') }
  }
  return (
    <>
      <h2 style={e.title}>{A('exportBtn')}</h2>
      <p style={e.why}>{A('exportWhy')}</p>
      <div style={e.card}><ul style={e.list}>
        <LinhaLink first title={A('exportNumbers')} text={A('exportNumbersSub')} onClick={() => run(downloadNumbers)} />
        <LinhaLink title={A('exportGroups')} text={A('exportGroupsSub')} onClick={() => run(downloadGroups)} />
        <LinhaLink title={A('exportModeration')} text={A('exportModerationSub')} onClick={() => run(downloadModerationLog)} />
      </ul></div>
      {state === 'failed' ? <p role="alert" style={e.error}>{T('actionFailed')}</p>
        : state !== 'idle' && <p role="status" style={e.note}>{A({ busy: 'exportBusy', done: 'exportDone', empty: 'exportEmpty' }[state])}</p>}
    </>
  )
}

export function MembersPanel({ lang, group }) {
  const { openPerson } = usePainel()
  const A = makeA(lang), T = makeT(lang)
  const now = new Date()
  return (
    <>
      <h2 style={e.title}>{group.name}</h2>
      <p style={e.why}>{A('membersWhy')}</p>
      {group.members.length === 0 ? <p style={e.empty}>{T('listEmpty')}</p> : (
        <div style={e.card}><ul style={e.list}>
          {group.members.map((m, i) => <PersonRow key={m.userId} lang={lang} row={m} first={i === 0} tags={m.leader ? [[T('leader')]] : []} right={[whenLabel(m.at, now, lang, T), A('joined')]} onOpen={openPerson} />)}
        </ul></div>
      )}
    </>
  )
}

const RP = lang => key => t(`admin.reports.${key}`, undefined, lang)

function passageLabel(key) {
  const m = String(key ?? '').match(/^(.+):(\d+):(\d+)-(\d+)$/)
  return m ? `${m[1]} ${m[2]}:${m[3] === m[4] ? m[3] : `${m[3]}-${m[4]}`}` : key
}
// `answer` é o objeto que veio do servidor ({ outcome, reply, … }).
function answerText(answer) {
  if (!answer || typeof answer !== 'object') return typeof answer === 'string' ? answer : ''
  return answer.outcome === 'answer' ? answer.reply ?? '' : `[${answer.outcome}] ${answer.reply ?? answer.nearTopic ?? ''}`.trim()
}

export function AnswerPanel({ lang, item }) {
  const { api, back, changed, openPerson } = usePainel()
  const T = makeT(lang), Q = RP(lang)
  const [detail, setDetail] = useState(null)
  const [failed, setFailed] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let alive = true
    api.getModerationCase('ai_answer', item.id).then(d => { if (alive) setDetail(d) }).catch(() => { if (alive) setFailed('loadFailed') })
    return () => { alive = false }
  }, [item.id])

  async function setStatus(status) {
    setBusy(true)
    setFailed('')
    try { await api.updateAnswerReport({ id: item.id, status }); changed(item.id); back() }
    catch { setFailed('actionFailed'); setBusy(false) }
  }

  const answer = detail?.answer
  return (
    <>
      <h2 style={e.title}>{T('atAnswer')}</h2>
      <p style={e.why}>{[detail && passageLabel(detail.passageKey), detail?.tone && t(`admin.reports.tone.${detail.tone}`, undefined, lang), whenLabel(item.at, new Date(), lang, T)].filter(Boolean).join(' · ')}</p>
      {!detail && !failed && <p style={e.empty}>{T('loading')}</p>}
      {detail && (
        <>
          <h3 style={e.h3}>{Q('question')}</h3>
          <p style={{ ...e.quote, marginTop: 0 }}>{detail.question}</p>
          <h3 style={e.h3}>{Q('answer')}</h3>
          <div style={{ ...e.quote, marginTop: 0, background: 'var(--bento-card)', color: 'var(--bento-ink)' }}>
            {answerText(answer)}
            {answer?.supportCitation && <p style={{ margin: '10px 0 0', fontStyle: 'italic' }}>{answer.supportCitation.reference}: “{answer.supportCitation.quote}”</p>}
            {answer?.expansionCitation && <p style={{ margin: '8px 0 0' }}>{answer.expansionCitation.reference}: {answer.expansionCitation.note}</p>}
          </div>
          {detail.reason && <><h3 style={e.h3}>{Q('reason')}</h3><p style={{ ...e.quote, marginTop: 0 }}>{detail.reason}</p></>}
          {detail.reporterId && <button type="button" style={e.link} onClick={() => openPerson(detail.reporterId)}>{makeA(lang)('whoReported')}</button>}
          <div style={e.btnRow}>
            {detail.status === 'pending' || !detail.status ? (
              <>
                <button type="button" style={e.btn} disabled={busy} onClick={() => setStatus('reviewed')}>{Q('markReviewed')}</button>
                <button type="button" style={{ ...e.btn, ...e.btnSoft }} disabled={busy} onClick={() => setStatus('dismissed')}>{Q('dismiss')}</button>
              </>
            ) : <button type="button" style={{ ...e.btn, ...e.btnSoft }} disabled={busy} onClick={() => setStatus('pending')}>{Q('reopen')}</button>}
          </div>
        </>
      )}
      {failed && <p role="alert" style={e.error}>{T(failed)}</p>}
    </>
  )
}
