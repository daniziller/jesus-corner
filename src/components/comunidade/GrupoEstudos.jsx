// GrupoEstudos.jsx — os estudos do grupo da igreja: os que a liderança
// sugeriu, para cada pessoa escolher fazer, e "Sugerir um estudo". Quem
// modera publica na hora e aprova ou recusa as sugestões dos membros.
//
// Quantas pessoas estão fazendo aparece em número, nunca com nomes.
import { useEffect, useRef, useState } from 'react'
import { t } from '../../i18n'
import AppIcon from '../../icons/AppIcon'
import Cabecalho from './Cabecalho'
import FolhaInferior from '../FolhaInferior'
import FolhaDeConfirmacao from '../FolhaDeConfirmacao'
import { e, Esqueleto } from './estilos'
import { plural } from '../../comunidade/comunidadeMath'
import { getGroupSuggestedStudies, suggestGroupStudy, publishGroupStudy, removeGroupStudy } from '../../groups/groupStudiesStore'
import { suggestableStudies, publishedStudies, pendingStudies, STUDY_NOTE_MAX } from '../../groups/groupStudiesMath'
import { getReadyMadeStudies } from '../../studies/publicStudiesStore'
import { getAiStudies } from '../../studies/aiStudiesStore'

const FONT = 'var(--font-bento)'
const realApi = {
  list: getGroupSuggestedStudies, suggest: suggestGroupStudy, publish: publishGroupStudy, remove: removeGroupStudy,
  mine: getAiStudies, readyMade: getReadyMadeStudies,
}

export default function GrupoEstudos({ lang, groupId, groupName, isModerator, onBack, onOpenStudy, api = realApi }) {
  const S = (k, vars) => t(`groupStudies.${k}`, vars, lang)
  const say = piece => t(piece.key, piece.vars, lang)
  const [studies, setStudies] = useState(null)
  const [failed, setFailed] = useState(false)
  const [suggesting, setSuggesting] = useState(false)
  const [removing, setRemoving] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const [notice, setNotice] = useState('')

  async function reload() {
    try { setStudies(await api.list(groupId) ?? []); setFailed(false) } catch (err) { console.error('[grupo] estudos', err); setFailed(true) }
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { reload() }, [groupId])

  async function publish(study) {
    setBusyId(study.id); setNotice('')
    try { await api.publish(study.id); await reload(); setNotice(S('publishedNotice')) } catch (err) { console.error('[grupo] publicar estudo', err); setNotice(S('actionFailed')) }
    setBusyId(null)
  }

  const published = publishedStudies(studies)
  const pending = pendingStudies(studies)

  return (
    <div style={e.screen} data-comunidade="estudos">
      <Cabecalho lang={lang} title={S('title')} sub={groupName} onBack={onBack} />
      <div style={e.body}>
        {notice && <p style={{ ...e.sandCard, ...s.notice }} role="status">{notice}</p>}
        {studies === null && !failed && <Esqueleto heights={[160, 160]} />}
        {failed && (
          <section style={e.card} role="alert">
            <p style={e.empty}>{S('loadFailed')}</p>
            <button type="button" style={{ ...e.small, marginTop: 12 }} onClick={reload}>{t('community.retry', undefined, lang)}</button>
          </section>
        )}

        {pending.length > 0 && (
          <>
            <h2 style={e.label}>{S(isModerator ? 'pendingLabel' : 'pendingMineLabel')}</h2>
            {pending.map(study => (
              <section key={study.id} style={e.sandCard} data-estudo-pendente={study.id}>
                <StudyText lang={lang} study={study} />
                <div style={s.actions}>
                  <button type="button" style={{ ...e.small, background: 'rgba(255,255,255,.6)' }} onClick={() => onOpenStudy(study)}>{S('see')}</button>
                  {isModerator && <button type="button" style={{ ...e.small, ...s.dark }} disabled={busyId === study.id} onClick={() => publish(study)} data-acao="publicar-estudo">{S('publish')}</button>}
                  <button type="button" style={e.textBtn} onClick={() => setRemoving(study)}>{S(isModerator ? 'decline' : 'withdraw')}</button>
                </div>
              </section>
            ))}
          </>
        )}

        {studies !== null && !failed && published.length === 0 && (
          <section style={e.card} data-estudos="nenhum">
            <p style={e.empty}>{S(isModerator ? 'emptyModerator' : 'empty')}</p>
          </section>
        )}
        {published.length > 0 && pending.length > 0 && <h2 style={e.label}>{S('publishedLabel')}</h2>}
        {published.map(study => (
          <section key={study.id} style={e.card} data-estudo={study.id}>
            <StudyText lang={lang} study={study} />
            <p style={s.people}>{study.people === 0 ? S('peopleNone') : say(plural('groupStudies.people', study.people))}</p>
            <div style={s.actions}>
              <button type="button" style={{ ...e.small, ...(study.startedByMe ? null : s.dark) }} onClick={() => onOpenStudy(study)} data-acao="abrir-estudo">{S(study.startedByMe ? 'open' : 'see')}</button>
              {study.startedByMe && <span style={e.badge}>{S('mine')}</span>}
              {isModerator && <button type="button" style={{ ...e.textBtn, marginLeft: 'auto' }} onClick={() => setRemoving(study)} data-acao="tirar-estudo">{S('remove')}</button>}
            </div>
          </section>
        ))}

        {studies !== null && !failed && (
          <button type="button" style={{ ...e.primary, flexShrink: 0, marginTop: 6 }} onClick={() => { setNotice(''); setSuggesting(true) }} data-acao="sugerir-estudo">
            <AppIcon name="Plus" size={17} strokeWidth={2.4} color="var(--bento-ink)" />
            {S('suggest')}
          </button>
        )}
      </div>

      {suggesting && (
        <FolhaSugerir
          lang={lang} isModerator={isModerator} api={api} onClose={() => setSuggesting(false)}
          onSend={async (study, note) => {
            const result = await api.suggest(groupId, study, note)
            setSuggesting(false)
            setNotice(S(result === 'published' ? 'publishedNotice' : 'sentNotice'))
            await reload()
          }}
        />
      )}
      {removing && (
        <FolhaDeConfirmacao
          lang={lang} title={S('removeTitle', { title: removing.title })} text={S(removing.status === 'pending' ? 'removePendingText' : 'removeText')}
          confirmLabel={S(removing.status === 'pending' ? (isModerator ? 'decline' : 'withdraw') : 'remove')}
          onClose={() => setRemoving(null)}
          onConfirm={async () => { await api.remove(removing.id); setRemoving(null); setNotice(''); await reload() }}
        />
      )}
    </div>
  )
}

// Título, quantos dias, quem sugeriu e o recado dessa pessoa.
function StudyText({ lang, study }) {
  const say = piece => t(piece.key, piece.vars, lang)
  const by = study.isMine ? t('groupStudies.byYou', undefined, lang) : study.authorName ? t('groupStudies.by', { name: study.authorName }, lang) : null
  return (
    <>
      <p style={s.title}>{study.title}</p>
      <p style={s.meta}>{[say(plural('groupStudies.days', study.passages.length)), by].filter(Boolean).join(' · ')}</p>
      {study.note ? <p style={s.note}>“{study.note}”</p> : study.overview ? <p style={s.overview}>{study.overview}</p> : null}
    </>
  )
}

// Escolher o estudo (os da pessoa e os prontos do app) e escrever por que
// ele vale a pena.
function FolhaSugerir({ lang, isModerator, api, onClose, onSend }) {
  const say = piece => t(piece.key, piece.vars, lang)
  const S = (k, vars) => t(`groupStudies.${k}`, vars, lang)
  const [rows, setRows] = useState(null)
  const [chosen, setChosen] = useState(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const aliveRef = useRef(true)

  useEffect(() => {
    aliveRef.current = true
    Promise.all([api.mine().catch(() => []), api.readyMade().catch(() => [])])
      .then(([mine, readyMade]) => { if (aliveRef.current) setRows(suggestableStudies({ mine, readyMade })) })
    return () => { aliveRef.current = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function send() {
    setBusy(true); setError('')
    try {
      await onSend(chosen.study, note.trim())
    } catch (err) {
      console.error('[grupo] sugerir estudo', err)
      setError(S(/too_many_pending/.test(err.message) ? 'errPending' : /group_studies_full/.test(err.message) ? 'errFull' : 'actionFailed'))
      setBusy(false)
    }
  }

  const row = r => (
    <button key={r.id} type="button" style={e.sheetRow} onClick={() => setChosen(r)} data-escolher-estudo={r.id}>
      <span style={{ ...e.rowText }}>
        <span style={{ ...e.rowTitle, whiteSpace: 'normal' }}>{r.study.title}</span>
        <span style={e.rowSub}>{say(plural('groupStudies.days', r.days))}</span>
      </span>
      <AppIcon name="ChevronRight" size={16} strokeWidth={2.4} color="var(--bento-t2)" />
    </button>
  )
  const mine = (rows ?? []).filter(r => r.origin === 'mine')
  const ready = (rows ?? []).filter(r => r.origin === 'ready')

  return (
    <FolhaInferior onClose={busy ? () => {} : onClose} labelledBy="sugerir-estudo" fixed form>
      {!chosen ? (
        <>
          <h2 style={e.sheetTitle} id="sugerir-estudo">{S('suggest')}</h2>
          <p style={{ ...e.empty, marginBottom: 8 }}>{S('pickText')}</p>
          {rows === null && <Esqueleto heights={[56, 56]} />}
          {rows?.length === 0 && <p style={e.empty}>{S('pickNone')}</p>}
          {mine.length > 0 && <p style={e.label}>{S('pickMine')}</p>}
          {mine.map(row)}
          {ready.length > 0 && <p style={{ ...e.label, paddingTop: 16 }}>{S('pickReady')}</p>}
          {ready.map(row)}
        </>
      ) : (
        <>
          <h2 style={e.sheetTitle} id="sugerir-estudo">{chosen.study.title}</h2>
          <p style={{ ...e.empty, marginBottom: 12 }}>{S(isModerator ? 'confirmModerator' : 'confirmMember')}</p>
          <label style={s.field}>
            <span style={s.fieldLabel}>{S('noteLabel')}</span>
            <textarea style={s.textarea} rows={3} maxLength={STUDY_NOTE_MAX} value={note} onChange={ev => setNote(ev.target.value)} placeholder={S('notePlaceholder')} data-campo="recado-do-estudo" />
          </label>
          <p style={{ ...e.rowSub, margin: '0 4px 12px' }}>{S('privacy')}</p>
          {error && <p style={{ ...e.error, marginBottom: 10 }} role="alert">{error}</p>}
          <button type="button" style={{ ...e.primary, ...(busy ? { opacity: .5 } : null) }} disabled={busy} onClick={send} data-acao="enviar-estudo">{busy ? t('community.joinWorking', undefined, lang) : S(isModerator ? 'publish' : 'send')}</button>
          <button type="button" style={{ ...e.textBtn, width: '100%', color: 'var(--bento-t2)' }} disabled={busy} onClick={() => { setChosen(null); setError('') }}>{S('pickOther')}</button>
        </>
      )}
    </FolhaInferior>
  )
}

const s = {
  title: { fontFamily: FONT, fontSize: 18, fontWeight: 800, letterSpacing: '-.5px', lineHeight: 1.2, color: 'var(--bento-ink)', margin: 0 },
  meta: { fontFamily: FONT, fontSize: 12.5, fontWeight: 600, lineHeight: 1.4, color: 'var(--bento-t2)', margin: '5px 0 0' },
  note: { fontFamily: FONT, fontSize: 14, fontWeight: 600, lineHeight: 1.45, color: 'var(--bento-quote-ink)', margin: '10px 0 0' },
  overview: { fontFamily: FONT, fontSize: 13.5, fontWeight: 500, lineHeight: 1.45, color: 'var(--bento-quote-ink)', margin: '10px 0 0', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' },
  people: { fontFamily: FONT, fontSize: 12.5, fontWeight: 700, color: 'var(--bento-t2)', margin: '10px 0 0' },
  actions: { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  dark: { background: 'var(--bento-ink)', color: '#fff' },
  notice: { fontFamily: FONT, fontSize: 13.5, fontWeight: 700, lineHeight: 1.4, color: 'var(--bento-sand-ink-strong)', margin: 0 },
  field: { display: 'block', borderRadius: 20, background: 'var(--bento-card)', padding: '14px 16px', marginBottom: 10 },
  fieldLabel: { display: 'block', fontFamily: FONT, fontSize: 9.5, fontWeight: 800, letterSpacing: '.13em', textTransform: 'uppercase', color: 'var(--bento-t2)' },
  textarea: { display: 'block', width: '100%', boxSizing: 'border-box', border: 'none', outline: 'none', resize: 'none', background: 'none', padding: 0, margin: '8px 0 0', fontFamily: FONT, fontSize: 16, fontWeight: 500, lineHeight: 1.4, color: 'var(--bento-ink)' },
}
