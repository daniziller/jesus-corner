// RespostaDoDia.jsx — a resposta que a pessoa acabou de dar no dia do
// estudo e o que dá para fazer com ela: editar, mandar para o grupo e
// virar pedido de oração. A mesma peça nos dois fechos: o de um dia comum
// (StudyDayCompleteScreen.jsx, 41e) e o do último, que é também o do
// estudo (StudyCompleteScreen.jsx, 41g).
//
// `useRespostaDoDia` guarda o estado e as gravações; a tela chama
// `finalize()` ao SAIR (é ali que o pedido de oração nasce) e desliga os
// botões de saída com `leaving`.
import { useState } from 'react'
import { t } from '../../i18n'
import { markStudyDayEditing, markStudyDayPrayerRequest } from '../../studies/studyDayStore'
import { createPrayerRequest } from '../../groups/prayerRequestsStore'
import { postComment } from '../../groups/commentsStore'

const FONT = 'var(--font-bento)'

function firstExcerpt(text, maxLen = 40) {
  if (!text) return ''
  const firstSentence = text.split(/(?<=[.!?])\s/)[0] ?? text
  if (firstSentence.length <= maxLen) return firstSentence.replace(/[.!?]$/, '')
  return `${text.slice(0, maxLen).trim()}…`
}

export function useRespostaDoDia({ session, authUser, study, day, dayIndex, onStudyUpdated }) {
  const { lang } = session
  const L = (k, vars) => t(`studyDayComplete.${k}`, vars, lang)

  // `answer` é o rascunho do campo de edição; `savedAnswer` é o que está
  // gravado. "Cancelar" volta pro gravado — antes o texto não salvo ficava
  // na tela e era ele que ia pro grupo e virava pedido de oração.
  const [savedAnswer, setSavedAnswer] = useState(day.answer ?? '')
  const [answer, setAnswer] = useState(day.answer ?? '')
  const [editing, setEditing] = useState(false)
  const [savingEdit, setSavingEdit] = useState(false)
  const [editError, setEditError] = useState(false)
  const [turnIntoPrayer, setTurnIntoPrayer] = useState(day.turnedIntoPrayer ?? true)
  const [groupPickerOpen, setGroupPickerOpen] = useState(false)
  const [sentToGroup, setSentToGroup] = useState(false)
  const [sendError, setSendError] = useState(false)
  const [leaving, setLeaving] = useState(false)

  async function handleSaveEdit() {
    setSavingEdit(true)
    setEditError(false)
    try {
      const updated = await markStudyDayEditing(authUser.email, study.id, day.id, answer)
      onStudyUpdated?.(updated)
      setSavedAnswer(answer.trim())
      setAnswer(answer.trim())
      setEditing(false)
    } catch (err) {
      console.error('Failed to edit study day answer', err)
      setEditError(true)
    } finally {
      setSavingEdit(false)
    }
  }

  async function handleSendToGroup(groupId) {
    setGroupPickerOpen(false)
    setSendError(false)
    try {
      await postComment(groupId, `${L('groupShareLabel', { title: study.title, n: dayIndex + 1 })}\n\n${savedAnswer}`)
      setSentToGroup(true)
    } catch (err) {
      console.error('Failed to send study answer to group', err)
      setSendError(true)
    }
  }

  // Finaliza (ambos os botões do rodapé passam por aqui) — só cria o
  // pedido de oração na SAÍDA da tela, uma vez (day.turnedIntoPrayer já
  // persistido evita duplicar se a pessoa voltar aqui de novo).
  // Uma falha aqui NUNCA prende a pessoa na tela (ela não tem seta de
  // voltar): antes um erro ao marcar o dia rejeitava finalize() e nenhum
  // botão do rodapé navegava. O dia só é marcado depois que o pedido foi
  // criado de verdade — se a criação falha, o pedido não some calado
  // atrás de um turnedIntoPrayer=true.
  async function finalize() {
    if (leaving) return
    setLeaving(true)
    try {
      if (turnIntoPrayer && !day.turnedIntoPrayer && savedAnswer.trim()) {
        await createPrayerRequest({ body: savedAnswer.trim(), scope: 'only_me' })
        const updated = await markStudyDayPrayerRequest(authUser.email, study.id, day.id, true)
        onStudyUpdated?.(updated)
      }
    } catch (err) {
      console.error('Failed to turn study answer into a prayer request', err)
    } finally {
      setLeaving(false)
    }
  }

  return {
    lang, groups: session.myGroups ?? [], savedAnswer, answer, setAnswer, editing, setEditing, savingEdit, editError, setEditError,
    turnIntoPrayer, setTurnIntoPrayer, groupPickerOpen, setGroupPickerOpen, sentToGroup, sendError,
    handleSaveEdit, handleSendToGroup, finalize, leaving,
  }
}

// O que você escreveu (branco) e "Virar pedido de oração" (preto).
export default function RespostaDoDia({ resposta }) {
  const {
    lang, groups, savedAnswer, answer, setAnswer, editing, setEditing, savingEdit, editError, setEditError,
    turnIntoPrayer, setTurnIntoPrayer, setGroupPickerOpen, sentToGroup, sendError, handleSaveEdit,
  } = resposta
  const L = (k, vars) => t(`studyDayComplete.${k}`, vars, lang)
  const excerpt = firstExcerpt(savedAnswer)
  return (
    <>
      {/* O que você escreveu (branco). */}
      <div style={s.card}>
        <p style={s.cardLabel}>{L('writtenLabel')}</p>
        {editing ? (
          <>
            <textarea style={s.editInput} value={answer} onChange={e => setAnswer(e.target.value)} rows={4} autoFocus />
            <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
              <button style={s.actionBtn} onClick={() => { setAnswer(savedAnswer); setEditError(false); setEditing(false) }} disabled={savingEdit}>{L('cancelEdit')}</button>
              <button style={{ ...s.actionBtn, background: 'var(--bento-ink)', color: '#fff' }} onClick={handleSaveEdit} disabled={savingEdit}>{L('saveEdit')}</button>
            </div>
            {editError && <p role="alert" style={s.editError}>{t('studyDay.actionError', undefined, lang)}</p>}
          </>
        ) : (
          <>
            <p style={s.writtenText}>{savedAnswer || L('noAnswer')}</p>
            <div style={{ display: 'flex', gap: 8 }}>
              <button style={s.actionBtn} onClick={() => setEditing(true)}>{L('editAction')}</button>
              {groups.length > 0 && !!savedAnswer.trim() && (
                <button style={s.actionBtn} onClick={() => setGroupPickerOpen(true)} disabled={sentToGroup}>
                  {sentToGroup ? L('sentToGroup') : L('sendToGroupAction')}
                </button>
              )}
            </div>
            {sendError && <p role="alert" style={s.editError}>{t('studyDay.actionError', undefined, lang)}</p>}
          </>
        )}
      </div>

      {/* Virar pedido de oração (preto). */}
      {!!savedAnswer.trim() && (
        <div style={s.darkCard}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={s.darkLabel}>{L('prayerLabel')}</p>
            <p style={s.prayerText}>{L('prayerLine', { excerpt })}</p>
          </div>
          <button
            role="switch" aria-checked={turnIntoPrayer} aria-label={L('prayerLabel')}
            onClick={() => setTurnIntoPrayer(v => !v)}
            style={{ ...s.switch, background: turnIntoPrayer ? 'var(--bento-accent)' : 'rgba(255,255,255,.15)', justifyContent: turnIntoPrayer ? 'flex-end' : 'flex-start' }}
          >
            <span style={s.switchThumb} />
          </button>
        </div>
      )}
    </>
  )
}

// "Mandar para o grupo": em qual deles.
export function FolhaDeGrupos({ resposta }) {
  const { lang, groups, groupPickerOpen, setGroupPickerOpen, handleSendToGroup } = resposta
  const L = (k, vars) => t(`studyDayComplete.${k}`, vars, lang)
  if (!groupPickerOpen) return null
  return (
    <div className="folha-veu" style={s.sheetBackdrop} onClick={() => setGroupPickerOpen(false)}>
      <div className="folha-painel" style={s.sheet} onClick={e => e.stopPropagation()}>
        <div style={s.sheetHandleWrap}><div className="folha-alca" style={s.sheetHandle} /></div>
        <p style={s.sheetTitle}>{L('sendToGroupAction')}</p>
        {groups.map(g => (
          <button key={g.groupId} style={s.groupRow} onClick={() => handleSendToGroup(g.groupId)}>{g.name}</button>
        ))}
      </div>
    </div>
  )
}

const s = {
  card: { borderRadius: 24, background: 'var(--bento-card)', padding: '18px 20px' },
  cardLabel: { fontFamily: FONT, fontSize: 10.5, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--bento-t4)', margin: '0 0 10px' },
  writtenText: { fontFamily: FONT, fontSize: 14.5, fontWeight: 500, lineHeight: 1.5, color: 'var(--bento-ink)', margin: '0 0 14px' },
  editInput: { width: '100%', border: 'none', outline: 'none', background: 'var(--bento-line)', borderRadius: 14, padding: 12, fontFamily: FONT, fontSize: 14, fontWeight: 500, lineHeight: 1.5, color: 'var(--bento-ink)', resize: 'none', boxSizing: 'border-box' },
  editError: { fontFamily: FONT, fontSize: 12, fontWeight: 600, color: 'var(--bento-accent)', margin: '10px 0 0' },
  actionBtn: { flex: 1, height: 42, borderRadius: 14, border: 'none', background: 'var(--bento-line)', fontFamily: FONT, fontSize: 12.5, fontWeight: 700, color: 'var(--bento-ink)', cursor: 'pointer' },
  darkCard: { display: 'flex', alignItems: 'center', gap: 14, borderRadius: 24, background: 'var(--bento-ink)', padding: '18px 20px' },
  darkLabel: { fontFamily: FONT, fontSize: 10.5, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: 'rgba(255,255,255,.45)', margin: '0 0 6px' },
  prayerText: { fontFamily: FONT, fontSize: 14, fontWeight: 600, lineHeight: 1.4, color: '#fff', margin: 0 },
  switch: { width: 46, height: 28, flexShrink: 0, borderRadius: 99, border: 'none', padding: '0 3px', display: 'flex', alignItems: 'center', transition: 'background .15s', cursor: 'pointer' },
  switchThumb: { width: 22, height: 22, borderRadius: '50%', background: '#fff' },
  sheetBackdrop: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,.4)', zIndex: 50, display: 'flex', alignItems: 'flex-end' },
  sheet: { width: '100%', background: 'var(--bento-bg)', borderRadius: '24px 24px 0 0', padding: '10px 20px calc(20px + var(--safe-bottom))', display: 'flex', flexDirection: 'column', gap: 6 },
  sheetHandleWrap: { display: 'flex', justifyContent: 'center', padding: '4px 0 10px' },
  sheetHandle: { width: 36, height: 4, borderRadius: 2, background: 'var(--bento-line)' },
  sheetTitle: { fontFamily: FONT, fontSize: 14, fontWeight: 800, color: 'var(--bento-ink)', margin: '0 0 8px', textAlign: 'center' },
  groupRow: { height: 46, borderRadius: 14, border: 'none', background: 'var(--bento-card)', fontFamily: FONT, fontSize: 13.5, fontWeight: 700, color: 'var(--bento-ink)', cursor: 'pointer', textAlign: 'left', padding: '0 16px' },
}
