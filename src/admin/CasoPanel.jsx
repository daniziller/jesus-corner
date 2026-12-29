// CasoPanel.jsx — um caso de denúncia na gaveta: a mensagem denunciada (ou o
// problema contado por um grupo), a conversa em volta, o histórico da pessoa
// e a decisão. Ao decidir, oferece o próximo caso da fila. Também as regras
// de conteúdo, a régua dessas decisões. Dados de /api/admin/moderation.
import { useCallback, useEffect, useState } from 'react'
import { t } from '../i18n'
import { usePainel } from './Painel'
import { casePerson } from './masterModerationStore'
import { blockBillingNote, blockBillingIsWarning } from './blockBillingNote'
import { caseCount, nextCase } from './areasMath'
import { dateLabel, whenLabel } from './hojeMath'
import { T as makeT, e, Fatos } from './painelEstilo'
import { A as makeA } from './Topo'

const C = lang => (key, vars) => t(`admin.moderation.${key}`, vars, lang)
const reasonText = (id, lang) => t(`report.reason.${id}`, undefined, lang)
const RULES = ['propaganda', 'cobranca', 'linguagem_agressiva', 'conteudo_improprio', 'outro']

// `resolved`: já foi decidido; mostra o caso, sem os botões.
export default function CasoPanel({ lang, kind, id, resolved = false }) {
  const { api, back, changed, inbox, open, openPerson, openGroup, openCase } = usePainel()
  const T = makeT(lang), A = makeA(lang), c = C(lang)
  const [detail, setDetail] = useState(null)
  const [failed, setFailed] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(null) // { decision, note }

  const load = useCallback(() => {
    setFailed(false)
    return api.getModerationCase(kind, id).then(setDetail).catch(() => setFailed(true))
  }, [api, kind, id])
  useEffect(() => { load() }, [load])

  if (!detail) {
    return failed
      ? <div role="alert"><p style={e.empty}>{c('loadFailed')}</p><button type="button" style={e.btn} onClick={load}>{T('retry')}</button></div>
      : <p style={e.empty}>{T('loading')}</p>
  }

  async function decide(decision) {
    if (busy) return
    if (decision === 'blocked_account' && !window.confirm(c('blockAccountConfirm'))) return
    setBusy(true)
    setError('')
    try {
      const result = await api.decideModerationCase({ kind, id, decision, reason: reason.trim() })
      // Bloqueio: o que houve com a assinatura (cancelada no Stripe, falha
      // ao cancelar, ou de loja — a pessoa cancela por lá).
      const note = decision === 'blocked_account' ? blockBillingNote(result) : null
      setDone({ decision, note: note && { text: t(note.key, note.vars, lang), warning: blockBillingIsWarning(result) } })
      changed(id)
    } catch (err) {
      setError(err?.message === 'already_decided' ? c('alreadyDecidedError') : err?.message === 'cannot_block_self' ? t('admin.person.blockSelfError', undefined, lang) : T('actionFailed'))
    } finally { setBusy(false) }
  }

  const now = new Date()
  const isMessage = detail.kind === 'message_report'
  const canAct = casePerson(detail)
  const next = done ? nextCase(inbox.data, id) : null
  const botao = (decision, label, look, needsReason = true) => {
    const off = busy || (needsReason && !reason.trim())
    return <button type="button" style={{ ...e.btn, ...look, opacity: off ? .5 : 1 }} disabled={off} onClick={() => decide(decision)}>{label}</button>
  }

  return (
    <>
      <h2 style={e.title}>{T(isMessage ? 'atMessageReport' : 'atAdminReport')}</h2>
      <p style={e.why}>{[detail.groupName, whenLabel(detail.createdAt, now, lang, T), resolved ? A('resolvedOne') : null].filter(Boolean).join(' · ')}</p>

      {isMessage ? (
        <>
          <p style={e.quote}>“{detail.messageSnapshot}”</p>
          {detail.context.length > 0 && (
            <>
              <h3 style={e.h3}>{c('context')}</h3>
              <div style={e.card}><ul style={e.list}>
                {detail.context.map((m, i) => (
                  <li key={m.id} style={{ ...e.row, display: 'block', minHeight: 0, ...(i === 0 ? { borderTop: 'none' } : null) }}>
                    <p style={{ ...e.rowText, margin: 0 }}>{m.name || '—'} · {whenLabel(m.createdAt, now, lang, T)}</p>
                    <p style={{ font: `${m.isReported ? 700 : 500} 14.5px/1.5 var(--font-bento)`, margin: '2px 0 0', overflowWrap: 'anywhere' }}>{m.body}</p>
                  </li>
                ))}
              </ul></div>
            </>
          )}
          <h3 style={e.h3}>{c('reasonsTitle')}</h3>
          <Fatos items={(detail.reasonBreakdown?.length ? detail.reasonBreakdown : [{ reason: detail.reason, count: 1 }]).map(r => [reasonText(r.reason, lang), r.count])} />
          {detail.reasonDetail && <><h3 style={e.h3}>{c('whoReported')}</h3><p style={{ ...e.quote, marginTop: 0 }}>{detail.reasonDetail}</p></>}
          <h3 style={e.h3}>{c('historyTitle')}</h3>
          <Fatos items={[
            [c('hPerson'), detail.reportedName || '—', detail.reportedUserId ? () => openPerson(detail.reportedUserId) : null],
            [c('hGroupReports'), (detail.priorReportsCount ?? 0) + 1],
            [c('hReports30d'), detail.reportsIn30Days ?? 1],
            [c('hGroups'), detail.groupsCount ?? 0],
            detail.subscriberSince && [c('hSince'), dateLabel(detail.subscriberSince, now, lang)],
            [c('hGroup'), detail.groupName || '—', detail.groupId ? () => openGroup(detail.groupId) : null],
            [c('hLeader'), detail.groupModeratorName || '—'],
          ]} />
          {!resolved && !done && <p style={e.note}>{c('leaderNote')}</p>}
        </>
      ) : (
        <>
          <p style={{ ...e.rowName, margin: 0 }}>{t(`reportProblem.category.${detail.category}`, undefined, lang)}</p>
          {detail.body && <p style={e.quote}>{detail.body}</p>}
          <Fatos items={[
            [c('hGroup'), detail.groupName || '—', detail.groupId ? () => openGroup(detail.groupId) : null],
            detail.attachedUserId && [c('attached'), detail.attachedName || '—', () => openPerson(detail.attachedUserId)],
          ]} />
        </>
      )}

      {done ? (
        <div style={{ ...e.form, marginTop: 16 }} role="status">
          <p style={e.notice}>{c('decided', { decision: c(`decision.${done.decision}`) })}</p>
          {done.note && <p role={done.note.warning ? 'alert' : undefined} style={{ ...(done.note.warning ? e.error : e.note), margin: '0 0 12px' }}>{done.note.text}</p>}
          <div style={e.btnRow}>
            {next && <button type="button" style={e.btn} onClick={() => { back(); openCase({ kind: next.caseKind, id: next.id }) }}>{c('nextBtn', { n: caseCount(inbox.data, id) })}</button>}
            <button type="button" style={{ ...e.btn, ...(next ? e.btnSoft : null) }} onClick={back}>{T('done')}</button>
          </div>
        </div>
      ) : !resolved && (
        <div style={{ ...e.form, marginTop: 16 }}>
          <label style={{ ...e.label, marginTop: 0 }} htmlFor="painel-caso-motivo">{c('reasonLabel')}</label>
          <textarea id="painel-caso-motivo" rows={3} style={e.field} value={reason} onChange={ev => setReason(ev.target.value)} />
          <p style={e.note}>{c(canAct ? 'reasonNote' : 'reasonNoteAlone')}</p>
          {error && <p role="alert" style={e.error}>{error}</p>}
          <div style={e.btnRow}>
            {isMessage && botao('deleted_message', c('deleteMessageBtn'))}
            {canAct && botao('muted_user', c('mute7Btn'), SOFT)}
            {canAct && botao('blocked_account', c('blockAccountBtn'), e.btnDanger)}
            {botao('archived', c('archiveBtn'), SOFT, false)}
          </div>
        </div>
      )}
      <button type="button" style={e.link} onClick={() => open({ type: 'rules' })}>{A('rulesBtn')}</button>
    </>
  )
}
// Dentro do cartão branco, o botão claro precisa de fundo próprio.
const SOFT = { background: 'var(--bento-line)' }

export function RegrasPanel({ lang }) {
  const c = C(lang)
  return (
    <>
      <h2 style={e.title}>{c('contentRulesTitle')}</h2>
      <p style={e.why}>{c('contentRulesIntro')}</p>
      {RULES.map(id => (
        <div key={id}>
          <h3 style={e.h3}>{reasonText(id, lang)}</h3>
          <p style={{ ...e.quote, marginTop: 0, background: 'var(--bento-card)', color: 'var(--bento-ink)' }}>{c(`contentRule.${id}`)}</p>
        </div>
      ))}
    </>
  )
}
