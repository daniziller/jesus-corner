// GrupoMeta.jsx — o desafio de leitura do grupo: a leitura que a moderação
// define, no alto do Desafio do grupo: o que o grupo lê, de quando a quando e quantos capítulos por
// dia. O moderador define, muda ou tira a meta (FolhaMetaDoGrupo); quem
// lê com o grupo vê onde está no cronograma; os outros, como ler junto
// (a escolha fica em Ajustar meu plano). Logo abaixo, "O que ler em cada
// dia" (GrupoLeituraPorDia).
import { useEffect, useState } from 'react'
import { t } from '../../i18n'
import FolhaDeConfirmacao from '../FolhaDeConfirmacao'
import FolhaMetaDoGrupo from './FolhaMetaDoGrupo'
import GrupoLeituraPorDia from './GrupoLeituraPorDia'
import { e, Esqueleto } from './estilos'
import { getGroupReadingGoal, setGroupReadingGoal, clearGroupReadingGoal } from '../../groups/groupGoalStore'
import { groupGoalScopeText, groupGoalDates, groupChaptersPerDay, groupScheduleLine, groupOwnProgress } from '../../groups/groupGoalMath'

const realApi = { get: getGroupReadingGoal, set: setGroupReadingGoal, clear: clearGroupReadingGoal }

export default function GrupoMeta({ lang, groupId, isModerator, chapterCounts, blocks, schedule = null, readingWithThisGroup = false, onReadTogether, onChanged, groupProgress = null, onMarkRead, onUnmarkRead, planDays = null, planReadingDone = false, onOpenBible, dayApi, joinedKey = null, api = realApi }) {
  const G = (k, vars) => t(`groupGoal.${k}`, vars, lang)
  // undefined enquanto carrega; null sem meta.
  const [goal, setGoal] = useState(undefined)
  const [editing, setEditing] = useState(false)
  const [removing, setRemoving] = useState(false)

  async function reload() {
    try { setGoal(await api.get(groupId)) } catch (err) { console.error('[grupo] meta', err); setGoal(null) }
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { reload() }, [groupId])

  if (goal === undefined) return <Esqueleto heights={[150]} />

  const perDay = goal ? groupChaptersPerDay(goal, chapterCounts) : null
  // O quanto da leitura do grupo a pessoa já leu (progresso próprio, 0121).
  const own = goal && groupProgress ? groupOwnProgress(goal, groupProgress, chapterCounts) : null
  return (
    <>
      <section style={goal ? e.sandCard : e.card} data-meta-do-grupo={goal ? goal.scope : 'nenhuma'}>
        <p style={e.sandLabel}>{G('title')}</p>
        {goal ? (
          <>
            <p style={s.title}>{groupGoalScopeText(goal, lang)}</p>
            <p style={s.meta}>{groupGoalDates(goal, lang)}</p>
            {/* Com "O que ler em cada dia" logo abaixo, o número que vale é o da pessoa (pelos dias dela): dois ritmos diferentes confundem. */}
            {perDay !== null && !groupProgress && <p style={s.meta}>{G('perDay', { n: perDay.toLocaleString(lang === 'en' ? 'en-US' : 'pt-BR') })}</p>}
            <p style={s.meta} data-definida-pela-moderacao>{G('setByModerator')}</p>
            {own && <p style={s.status} data-meu-progresso={own.done}>{G('ownProgress', { done: own.done.toLocaleString(lang === 'en' ? 'en-US' : 'pt-BR'), total: own.total.toLocaleString(lang === 'en' ? 'en-US' : 'pt-BR'), percent: own.percent })}</p>}
            {readingWithThisGroup && schedule && <p style={{ ...s.status, ...(schedule.status === 'behind' || schedule.status === 'ended' ? s.statusLate : null) }} data-cronograma={schedule.status}>{groupScheduleLine(schedule, lang)}</p>}
            <p style={s.meta} data-moderador-ve>{G('moderatorSees')}</p>
            {!readingWithThisGroup && (onReadTogether
              ? <button type="button" style={{ ...e.small, marginTop: 12, background: 'var(--bento-ink)', color: '#fff' }} onClick={() => onReadTogether(goal)} data-ler-com-o-grupo>{G('readTogether')}</button>
              : <p style={s.meta}>{G('howToFollow')}</p>)}
          </>
        ) : (
          <p style={{ ...e.empty, marginTop: 8 }}>{G(isModerator ? 'noneModerator' : 'none')}</p>
        )}
        {isModerator && (
          <div style={s.actions}>
            <button type="button" style={e.small} onClick={() => setEditing(true)} data-acao="definir-meta">{G(goal ? 'edit' : 'set')}</button>
            {goal && <button type="button" style={e.textBtn} onClick={() => setRemoving(true)} data-acao="tirar-meta">{G('remove')}</button>}
          </div>
        )}
      </section>
      {/* O que ler em cada dia, pelos dias de leitura da pessoa e pelo que falta para ela. */}
      {goal && groupProgress && (
        <GrupoLeituraPorDia
          lang={lang} groupId={groupId} goal={goal} completedSet={groupProgress} onMarkRead={onMarkRead} onUnmarkRead={onUnmarkRead} chapterCounts={chapterCounts} planDays={planDays} planReadingDone={planReadingDone}
          readingWithThisGroup={readingWithThisGroup} joinedKey={joinedKey} onOpenBible={onOpenBible} {...(dayApi ? { api: dayApi } : {})}
        />
      )}
      {editing && (
        <FolhaMetaDoGrupo
          lang={lang} blocks={blocks} chapterCounts={chapterCounts} initial={goal}
          onClose={() => setEditing(false)}
          onSave={async form => { await api.set(groupId, form); setEditing(false); await reload(); onChanged?.() }}
        />
      )}
      {removing && (
        <FolhaDeConfirmacao
          lang={lang} title={G('removeTitle')} text={G('removeBody')} confirmLabel={G('remove')}
          onClose={() => setRemoving(false)} onConfirm={async () => { await api.clear(groupId); setRemoving(false); await reload(); onChanged?.() }}
        />
      )}
    </>
  )
}

const FONT = 'var(--font-bento)'
const s = {
  title: { fontFamily: FONT, fontSize: 19, fontWeight: 800, letterSpacing: '-.5px', lineHeight: 1.2, color: 'var(--bento-ink)', margin: '8px 0 4px' },
  meta: { fontFamily: FONT, fontSize: 12.5, fontWeight: 500, lineHeight: 1.45, color: 'var(--bento-t2)', margin: '2px 0 0' },
  status: { fontFamily: FONT, fontSize: 13, fontWeight: 800, lineHeight: 1.4, color: 'var(--bento-ink)', margin: '10px 0 0' },
  statusLate: { color: 'var(--bento-now-text)' },
  actions: { display: 'flex', alignItems: 'center', gap: 10, marginTop: 14 },
}
