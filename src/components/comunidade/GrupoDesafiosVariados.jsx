// GrupoDesafiosVariados.jsx — os desafios do grupo da igreja que não são de
// leitura: oração, decorar um versículo, jejum, servir alguém ou livre. Quem
// modera publica na hora e aprova ou recusa as sugestões dos membros.
//
// Não há lista de quem fez nem ranking, nem para a moderação: só números.
// O desafio de leitura fica em GrupoDesafio.jsx e no alto da tela do grupo.
//
// `DesafiosNoGrupo` é o cartão da tela do grupo, logo abaixo do de leitura.
import { useState } from 'react'
import { t } from '../../i18n'
import AppIcon from '../../icons/AppIcon'
import Cabecalho from './Cabecalho'
import FolhaDeConfirmacao from '../FolhaDeConfirmacao'
import FolhaNovoDesafio from './FolhaNovoDesafio'
import { e, Esqueleto } from './estilos'
import { useDesafiosDoGrupo, activitiesApi } from './useDesafiosDoGrupo'
import { kindOf, activityState, activityWhen, activityPeople, activityVerseRef, activityGroups, markLabels, hideWords, PRACTICE_LEVELS, MAX_RUNNING } from '../../groups/groupActivitiesMath'

const FONT = 'var(--font-bento)'

export default function GrupoDesafiosVariados({ lang, groupId, groupName, isModerator, onBack, onOpenBible, api = activitiesApi }) {
  const A = (k, vars) => t(`groupActivities.${k}`, vars, lang)
  const { activities, failed, busyId, actionFailed, todayKey, reload, run, mark, join } = useDesafiosDoGrupo(groupId, api)
  const [creating, setCreating] = useState(false)
  const [removing, setRemoving] = useState(null)
  const [leaving, setLeaving] = useState(null)
  const [notice, setNotice] = useState('')
  const { pending, open, over } = activityGroups(activities, todayKey)
  const full = isModerator && open.length >= MAX_RUNNING

  async function publish(activity) {
    setNotice('')
    if (await run(activity.id, () => api.publish(activity.id))) setNotice(A('publishedNotice'))
  }
  const card = activity => (
    <CartaoDesafio
      key={activity.id} lang={lang} activity={activity} todayKey={todayKey} busy={busyId === activity.id} isModerator={isModerator} api={api} full={full}
      onJoin={() => { setNotice(''); join(activity) }} onMark={done => mark(activity, done)} onLeave={() => setLeaving(activity)}
      onPublish={() => publish(activity)} onRemove={() => setRemoving(activity)} onOpenBible={onOpenBible}
    />
  )

  return (
    <div style={e.screen} data-comunidade="desafios">
      <Cabecalho lang={lang} title={A('title')} sub={groupName} onBack={onBack} />
      <div style={e.body}>
        {notice && <p style={{ ...e.sandCard, ...s.notice }} role="status">{notice}</p>}
        {actionFailed && <p style={{ ...e.error, padding: '0 4px' }} role="alert">{A('actionFailed')}</p>}
        {activities === null && !failed && <Esqueleto heights={[180, 180]} />}
        {failed && (
          <section style={e.card} role="alert">
            <p style={e.empty}>{A('loadFailed')}</p>
            <button type="button" style={{ ...e.small, marginTop: 12 }} onClick={() => reload()}>{t('community.retry', undefined, lang)}</button>
          </section>
        )}

        {pending.length > 0 && <h2 style={e.label}>{A(isModerator ? 'pendingLabel' : 'pendingMineLabel')}</h2>}
        {pending.map(card)}
        {pending.length > 0 && open.length > 0 && <h2 style={e.label}>{A('openLabel')}</h2>}
        {open.map(card)}
        {activities !== null && !failed && open.length === 0 && (
          <section style={e.card} data-desafios="nenhum"><p style={e.empty}>{A(isModerator ? 'emptyModerator' : 'empty')}</p></section>
        )}

        {activities !== null && !failed && (
          <>
            <button type="button" style={{ ...e.primary, flexShrink: 0, marginTop: 6, ...(full ? { opacity: .5 } : null) }} disabled={full} onClick={() => { setNotice(''); setCreating(true) }} data-acao="novo-desafio">
              <AppIcon name="Plus" size={17} strokeWidth={2.4} color="var(--bento-ink)" />
              {A(isModerator ? 'create' : 'suggest')}
            </button>
            {full && <p style={{ ...e.rowSub, padding: '0 4px' }}>{A('errFull')}</p>}
            <p style={{ ...e.rowSub, padding: '0 4px' }}>{A('privacy')}</p>
          </>
        )}

        {over.length > 0 && <h2 style={e.label}>{A('overLabel')}</h2>}
        {over.map(card)}
      </div>

      {creating && (
        <FolhaNovoDesafio
          lang={lang} isModerator={isModerator} todayKey={todayKey} onClose={() => setCreating(false)}
          onSend={async activity => {
            const result = await api.suggest(groupId, activity)
            setCreating(false)
            setNotice(A(result === 'published' ? 'publishedNotice' : 'sentNotice'))
            await reload()
          }}
        />
      )}
      {removing && (
        <FolhaDeConfirmacao
          lang={lang} title={A('removeTitle', { title: removing.title })} text={A(removing.status === 'pending' ? 'removePendingText' : 'removeText')}
          confirmLabel={A(removing.status === 'pending' ? (isModerator ? 'decline' : 'withdraw') : 'remove')}
          onClose={() => setRemoving(null)}
          onConfirm={async () => { await api.remove(removing.id); setRemoving(null); setNotice(''); await reload() }}
        />
      )}
      {leaving && (
        <FolhaDeConfirmacao
          lang={lang} title={A('leaveTitle')} text={A('leaveText')} confirmLabel={A('leave')} onClose={() => setLeaving(null)}
          onConfirm={async () => { await api.join(leaving.id, false); setLeaving(null); await reload() }}
        />
      )}
    </div>
  )
}

function CartaoDesafio({ lang, activity, todayKey, busy, isModerator, api, full, onJoin, onMark, onLeave, onPublish, onRemove, onOpenBible }) {
  const A = (k, vars) => t(`groupActivities.${k}`, vars, lang)
  const { status, doneNow } = activityState(activity, todayKey)
  const labels = markLabels(activity, lang)
  const pending = status === 'pending'
  const by = activity.isMine ? A('byYou') : activity.authorName ? A('by', { name: activity.authorName }) : null
  return (
    <section style={pending ? e.sandCard : e.card} data-desafio={activity.id} data-situacao={status}>
      <p style={s.kind}><AppIcon name={kindOf(activity.kind).icon} size={14} strokeWidth={2.2} color="var(--bento-now-text)" />{A(`kind_${activity.kind}`)}</p>
      <h3 style={s.title}>{activity.title}</h3>
      <p style={s.meta}>{activityWhen(activity, todayKey, lang)}</p>
      {activity.details && <p style={s.details}>{activity.details}</p>}
      {activity.kind === 'verse' && <Versiculo lang={lang} activity={activity} api={api} onOpenBible={onOpenBible} />}
      {activity.kind === 'fasting' && status !== 'over' && <p style={s.care} data-aviso="jejum">{A('fastingCare')}</p>}
      <p style={s.people}>{[pending ? null : activityPeople(activity, todayKey, lang), by].filter(Boolean).join(' · ')}</p>

      <div style={s.actions}>
        {pending && isModerator && <button type="button" style={{ ...e.small, ...s.dark, ...(full ? { opacity: .5 } : null) }} disabled={busy || full} onClick={onPublish} data-acao="publicar-desafio">{A('publish')}</button>}
        {pending && <button type="button" style={e.textBtn} onClick={onRemove}>{A(isModerator ? 'decline' : 'withdraw')}</button>}
        {(status === 'running' || status === 'upcoming') && !activity.joined && <button type="button" style={{ ...e.small, ...s.dark }} disabled={busy} onClick={onJoin} data-acao="participar-do-desafio">{A('join')}</button>}
        {status === 'upcoming' && activity.joined && <span style={e.badge}>{A('joined')}</span>}
        {status === 'running' && activity.joined && (
          <button type="button" style={{ ...e.small, ...s.mark, ...(doneNow ? s.marked : s.accent) }} disabled={busy} aria-pressed={doneNow} onClick={() => onMark(!doneNow)} data-acao="marcar-desafio">
            {doneNow && <AppIcon name="Check" size={15} strokeWidth={2.8} color="var(--bento-ink)" />}{doneNow ? labels.done : labels.mark}
          </button>
        )}
        {activity.joined && (status === 'running' || status === 'upcoming') && <button type="button" style={{ ...e.textBtn, color: 'var(--bento-t2)' }} onClick={onLeave} data-acao="sair-do-desafio">{A('leave')}</button>}
        {!pending && isModerator && <button type="button" style={{ ...e.textBtn, marginLeft: 'auto' }} onClick={onRemove} data-acao="tirar-desafio">{A('remove')}</button>}
      </div>
    </section>
  )
}

// O versículo na tradução da pessoa, com o treino: a cada toque somem mais
// palavras, até ficar só a primeira letra de cada uma.
function Versiculo({ lang, activity, api, onOpenBible }) {
  const A = (k, vars) => t(`groupActivities.${k}`, vars, lang)
  const [text, setText] = useState(null)
  const [state, setState] = useState('closed') // closed · loading · open · failed
  const [level, setLevel] = useState(0)
  async function open() {
    setState('loading')
    try {
      const loaded = await api.verseText(activity, lang)
      setText(loaded); setState(loaded ? 'open' : 'failed')
    } catch (err) { console.error('[grupo] versículo do desafio', err); setState('failed') }
  }
  return (
    <div style={s.verse} data-versiculo={state}>
      <p style={s.verseRef}>{activityVerseRef(activity, lang)}</p>
      {state === 'open' && <p style={s.verseText} aria-live="polite">{hideWords(text, level)}</p>}
      {state === 'failed' && <p style={e.error} role="alert">{A('verseFailed')}</p>}
      <div style={{ display: 'flex', flexWrap: 'wrap', columnGap: 16 }}>
        {state !== 'open' && <button type="button" style={s.verseBtn} disabled={state === 'loading'} onClick={open} data-acao="ver-versiculo">{A('verseSee')}</button>}
        {state === 'open' && <button type="button" style={s.verseBtn} onClick={() => setLevel(l => (l + 1) % PRACTICE_LEVELS)} data-acao="treinar">{A(level === 0 ? 'practice' : level === PRACTICE_LEVELS - 1 ? 'practiceShow' : 'practiceMore')}</button>}
        {onOpenBible && <button type="button" style={s.verseBtn} onClick={() => onOpenBible(activity.book, activity.chapter)}>{A('verseBible')}</button>}
      </div>
    </div>
  )
}

// Na tela do grupo: os que não terminaram, um por linha, com participar ou
// marcar ali mesmo. Vazio, o cartão não aparece (o quadro Desafios basta).
export function DesafiosNoGrupo({ lang, desafios, onOpen }) {
  const A = (k, vars) => t(`groupActivities.${k}`, vars, lang)
  const { activities, todayKey, busyId, actionFailed, mark, join } = desafios
  const rows = activityGroups(activities, todayKey).open
  if (rows.length === 0) return null
  return (
    <section style={e.card} aria-label={A('groupLabel')} data-grupo="desafios">
      <p style={{ ...e.label, padding: '0 0 4px' }}>{A('groupLabel')}</p>
      {rows.map((a, i) => {
        const { status, doneNow } = activityState(a, todayKey)
        const labels = markLabels(a, lang)
        return (
          <div key={a.id} style={{ ...e.row, ...(i === rows.length - 1 ? e.rowLast : null) }} data-desafio={a.id}>
            <button type="button" style={s.rowMain} onClick={onOpen}>
              <span style={{ ...e.rowTitle, whiteSpace: 'normal' }}>{a.title}</span>
              <span style={e.rowSub}>{[activityWhen(a, todayKey, lang), a.people > 0 ? activityPeople(a, todayKey, lang) : null].filter(Boolean).join(' · ')}</span>
            </button>
            {!a.joined
              ? <button type="button" style={{ ...e.small, ...s.dark }} disabled={busyId === a.id} onClick={() => join(a)} data-acao="participar-do-desafio">{A('join')}</button>
              : status === 'upcoming' ? <span style={s.rowDone}>{A('joined')}</span>
              : doneNow ? <span style={s.rowDone}><AppIcon name="Check" size={14} strokeWidth={2.8} color="var(--bento-now-text)" />{labels.done}</span>
              : <button type="button" style={{ ...e.small, ...s.accent }} disabled={busyId === a.id} onClick={() => mark(a, true)} data-acao="marcar-desafio">{labels.mark}</button>}
          </div>
        )
      })}
      {actionFailed && <p style={{ ...e.error, paddingBottom: 6 }} role="alert">{A('actionFailed')}</p>}
    </section>
  )
}

const s = {
  notice: { fontFamily: FONT, fontSize: 13.5, fontWeight: 700, lineHeight: 1.4, color: 'var(--bento-sand-ink-strong)', margin: 0 },
  kind: { display: 'flex', alignItems: 'center', gap: 6, fontFamily: FONT, fontSize: 11.5, fontWeight: 800, color: 'var(--bento-now-text)', margin: 0 },
  title: { fontFamily: FONT, fontSize: 18, fontWeight: 800, letterSpacing: '-.5px', lineHeight: 1.2, color: 'var(--bento-ink)', margin: '8px 0 0', overflowWrap: 'anywhere' },
  meta: { fontFamily: FONT, fontSize: 12.5, fontWeight: 600, lineHeight: 1.4, color: 'var(--bento-t2)', margin: '5px 0 0' },
  details: { fontFamily: FONT, fontSize: 14, fontWeight: 500, lineHeight: 1.5, color: 'var(--bento-quote-ink)', margin: '10px 0 0', whiteSpace: 'pre-line', overflowWrap: 'anywhere' },
  care: { fontFamily: FONT, fontSize: 12.5, fontWeight: 600, lineHeight: 1.45, color: 'var(--bento-sand-ink-strong)', background: 'var(--bento-sand)', borderRadius: 14, padding: '10px 12px', margin: '12px 0 0' },
  people: { fontFamily: FONT, fontSize: 12.5, fontWeight: 700, lineHeight: 1.4, color: 'var(--bento-t2)', margin: '10px 0 0' },
  actions: { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  dark: { background: 'var(--bento-ink)', color: '#fff' },
  accent: { background: 'var(--bento-accent)', color: 'var(--bento-ink)' },
  mark: { display: 'flex', alignItems: 'center', gap: 7 },
  marked: { background: 'var(--bento-line)', color: 'var(--bento-ink)' },
  verse: { borderRadius: 18, background: 'var(--bento-bg)', padding: '12px 14px 4px', marginTop: 12 },
  verseRef: { fontFamily: FONT, fontSize: 12.5, fontWeight: 800, color: 'var(--bento-ink)', margin: 0 },
  verseText: { fontFamily: FONT, fontSize: 15.5, fontWeight: 600, lineHeight: 1.55, color: 'var(--bento-ink)', margin: '8px 0 2px', overflowWrap: 'anywhere' },
  verseBtn: { minHeight: 44, border: 'none', background: 'none', padding: 0, fontFamily: FONT, fontSize: 12.5, fontWeight: 800, color: 'var(--bento-now-text)', cursor: 'pointer' },
  rowMain: { flex: 1, minWidth: 0, minHeight: 44, border: 'none', background: 'none', padding: 0, textAlign: 'left', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 3, cursor: 'pointer' },
  rowDone: { flexShrink: 0, display: 'flex', alignItems: 'center', gap: 5, fontFamily: FONT, fontSize: 12.5, fontWeight: 800, color: 'var(--bento-now-text)' },
}
