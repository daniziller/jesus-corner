// GrupoDesafio.jsx — o desafio de um grupo: a leitura que a moderação define
// (GrupoMeta) e o que ler em cada dia. O grupo tem UM desafio, e é esse.
// Desafios dos tipos antigos (de livros, propostos por membros, e os de
// tema) não podem mais ser criados; um que já estava em andamento continua
// aparecendo aqui até terminar — com o progresso, o placar e, para quem
// modera, "Concluir".
import { useEffect, useState } from 'react'
import { t } from '../../i18n'
import AppIcon from '../../icons/AppIcon'
import Cabecalho from './Cabecalho'
import FolhaDeConfirmacao from '../FolhaDeConfirmacao'
import GrupoMeta from './GrupoMeta'
import { e } from './estilos'
import { avatarInitialsOf } from '../../utils/avatarInitials'
import { bookNameFor } from '../../utils/progress'
import { getChallengesForGroup, getChallengeLeaderboard, completeChallenge } from '../../groups/challengesStore'
import { getGroupActiveChallenge, getActiveGroupChallenge, getMyGroupChallengeProgress, markGroupChallengeDayDone } from '../../groups/groupChallengesStore'
import { plural, challengeBoard, daysLeft, nextChallengeChapter, aiChallengeView, aiChallengeDayRef } from '../../comunidade/comunidadeMath'

const ROWS_SHOWN = 4
// Dias do desafio com IA à mostra antes de "ver todos".
const DAYS_SHOWN = 5
const realApi = {
  list: getChallengesForGroup, board: getChallengeLeaderboard, complete: completeChallenge, current: getGroupActiveChallenge,
  aiChallenge: getActiveGroupChallenge, aiProgress: getMyGroupChallengeProgress, aiMarkDay: markGroupChallengeDayDone,
}

export default function GrupoDesafio({ lang, groupId, groupName, isModerator, myUserId, chapterCounts, blocks, onBack, onOpenBible, groupSchedule = null, readingWithThisGroup = false, onReadTogether, onGoalChanged, goalApi, groupProgress = null, onMarkRead, onUnmarkRead, planDays = null, planReadingDone = false, dayApi, joinedKey = null, startNew = false, onLeaveReading, api = realApi }) {
  const L = (k, vars) => t(`community.${k}`, vars, lang)
  const say = piece => t(piece.key, piece.vars, lang)
  // null enquanto carrega; depois, [{ challenge, leaderboard }].
  const [items, setItems] = useState(null)
  // O desafio em andamento do grupo, de qualquer tipo (o de livros desta
  // tela ou o criado com IA): o grupo tem um por vez.
  const [current, setCurrent] = useState(null)
  // O desafio criado com IA em andamento ({ challenge, completed }), para
  // mostrar os dias e o progresso aqui; null quando não há.
  const [ai, setAi] = useState(null)
  const [allDays, setAllDays] = useState(false)
  const [completing, setCompleting] = useState(null)
  const [expanded, setExpanded] = useState([])

  async function reload() {
    try {
      const list = await api.list(groupId)
      const now = await Promise.resolve(api.current?.(groupId) ?? null).catch(() => null)
      setCurrent(now)
      // Sem conseguir carregar os dias, a tela ainda diz qual é o desafio.
      const challenge = now?.kind === 'ai' && api.aiChallenge ? await api.aiChallenge(groupId).catch(() => null) : null
      setAi(challenge ? { challenge, completed: await Promise.resolve(api.aiProgress?.(challenge.id) ?? []).catch(() => []) } : null)
      setItems(await Promise.all(list.map(async challenge => ({ challenge, leaderboard: await api.board(challenge.id) }))))
    } catch (err) {
      console.error('[grupo] desafios', err)
      setItems(current => current ?? [])
    }
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { reload() }, [groupId])

  // Marca um dia do desafio com IA como lido: aparece na hora e volta atrás
  // se o servidor recusar.
  async function markAiDay(index) {
    if (!ai || ai.completed.includes(index)) return
    const before = ai.completed
    setAi(a => (a ? { ...a, completed: [...a.completed, index] } : a))
    try {
      await api.aiMarkDay(ai.challenge.id, index)
    } catch (err) {
      console.error('[grupo] dia do desafio', err)
      setAi(a => (a ? { ...a, completed: before } : a))
    }
  }

  const aiView = ai ? aiChallengeView(ai.challenge, ai.completed) : null

  const active = (items ?? []).filter(i => i.challenge.active)
  const locale = lang === 'en' ? 'en' : 'pt-BR'
  const day = iso => new Date(iso).toLocaleDateString(locale, { day: 'numeric', month: 'short' })
  const books = challenge => challenge.books.map(b => bookNameFor(b, lang)).join(', ')

  return (
    <div style={e.screen} data-comunidade="desafio">
      <Cabecalho lang={lang} title={L('challengeTitle')} sub={groupName} onBack={onBack} />
      <div style={e.body}>
        {/* A meta de leitura do grupo (0117): o que todos leem e até quando. */}
        <GrupoMeta
          lang={lang} groupId={groupId} isModerator={isModerator} chapterCounts={chapterCounts} blocks={blocks}
          schedule={groupSchedule} readingWithThisGroup={readingWithThisGroup} onReadTogether={onReadTogether} onChanged={onGoalChanged} {...(goalApi ? { api: goalApi } : {})}
          groupProgress={groupProgress} onMarkRead={onMarkRead} onUnmarkRead={onUnmarkRead} planDays={planDays} planReadingDone={planReadingDone} onOpenBible={onOpenBible} dayApi={dayApi} joinedKey={joinedKey}
          startNew={startNew} onLeaveReading={onLeaveReading}
        />
        {/* Desafio criado com IA: a leitura de hoje, o progresso e os dias. */}
        {items && active.length === 0 && current && !aiView && (
          <section style={e.inkCard} data-desafio="no-hoje">
            <p style={e.inkLabel}>{L('challengeRunning')}</p>
            <p style={s.title}>{current.title}</p>
            <p style={s.meta}>{L('challengeInToday')}</p>
          </section>
        )}
        {items && active.length === 0 && current && aiView && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }} data-desafio="com-ia">
            <section style={e.inkCard}>
              <p style={e.inkLabel}>{L('challengeRunning')}{aiView.todayIndex !== null ? ` · ${L('aiDayOf', { day: aiView.todayIndex + 1, total: aiView.total })}` : ''}</p>
              <div>
                <p style={s.title}>{ai.challenge.title}</p>
                {ai.challenge.explanation && <p style={{ ...s.meta, marginTop: 8 }}>{ai.challenge.explanation}</p>}
              </div>
              <div style={s.mine}>
                <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
                  <p style={s.mineText}>{L('aiYouDid', { done: aiView.done, total: aiView.total })}</p>
                  <p style={s.minePercent}>{aiView.percent}%</p>
                </div>
                <div role="img" aria-label={L('percentRead', { n: aiView.percent })} style={s.track}><div style={{ ...s.fill, width: `${aiView.percent}%` }} /></div>
              </div>
              {aiView.today && onOpenBible && (
                <button type="button" style={s.read} onClick={() => onOpenBible(aiView.today.book, aiView.today.chStart)} data-acao="ler-hoje">
                  {L('readNext', { ref: aiChallengeDayRef(aiView.today, lang) })}
                  <AppIcon name="ArrowRight" size={16} strokeWidth={2.4} color="var(--bento-ink)" />
                </button>
              )}
              {aiView.today && (aiView.today.status === 'done'
                ? <p style={{ ...s.mineText, textAlign: 'center' }} data-hoje="feito">{L('aiTodayDone')}</p>
                : <button type="button" style={s.finish} onClick={() => markAiDay(aiView.today.index)} data-acao="marcar-hoje">{L('aiMarkToday')}</button>)}
              {!aiView.today && <p style={s.meta}>{L('aiNotStarted')}</p>}
            </section>

            <h2 style={e.label}>{L('aiDaysLabel')}</h2>
            <section style={e.listCard} aria-label={L('aiDaysLabel')}>
              {(() => {
                // Fechada, a lista começa no primeiro dia que ficou sem marcar
                // (se houver) ou na véspera de hoje.
                const firstMissed = aiView.rows.findIndex(r => r.status === 'missed')
                const anchor = firstMissed >= 0 ? firstMissed : (aiView.todayIndex ?? 0) - 1
                const from = allDays ? 0 : Math.max(0, Math.min(anchor, aiView.total - DAYS_SHOWN))
                const shown = allDays ? aiView.rows : aiView.rows.slice(from, from + DAYS_SHOWN)
                return shown.map((r, i) => (
                  <div key={r.index} style={{ ...e.row, ...(i === shown.length - 1 && aiView.total <= DAYS_SHOWN ? e.rowLast : null) }} data-dia={r.index + 1} data-situacao={r.status}>
                    <span style={s.position}>{r.index + 1}</span>
                    <span style={e.rowText}>
                      <span style={e.rowTitle}>{aiChallengeDayRef(r, lang)}</span>
                      {r.title && <span style={e.rowSub}>{r.title}</span>}
                    </span>
                    {r.status === 'missed'
                      ? <button type="button" style={e.small} onClick={() => markAiDay(r.index)}>{L('aiMarkDay')}</button>
                      : <span style={{ ...e.badge, ...(r.status === 'done' ? { background: 'var(--bento-sand)', color: 'var(--bento-sand-ink-strong)' } : r.status === 'today' ? { background: 'var(--bento-ink)', color: '#fff' } : null) }}>{L(`aiDay_${r.status}`)}</span>}
                  </div>
                ))
              })()}
              {aiView.total > DAYS_SHOWN && (
                <button type="button" style={{ ...e.textBtn, width: '100%', minHeight: 48 }} onClick={() => setAllDays(v => !v)}>
                  {allDays ? L('seeLess') : L('aiSeeAllDays', { n: aiView.total })}
                </button>
              )}
            </section>
          </div>
        )}

        {active.map(({ challenge, leaderboard }) => {
          const board = challengeBoard(challenge, leaderboard, chapterCounts, myUserId)
          const left = daysLeft(challenge.endsAt)
          const next = board.mine && nextChallengeChapter(challenge, leaderboard.find(p => p.userId === myUserId)?.completedKeys, chapterCounts)
          const open = expanded.includes(challenge.id)
          const rows = open ? board.rows : board.rows.slice(0, ROWS_SHOWN)
          return (
            <div key={challenge.id} style={{ display: 'flex', flexDirection: 'column', gap: 10 }} data-desafio={challenge.id}>
              <section style={e.inkCard}>
                <p style={e.inkLabel}>{L('challengeRunning')} · {left === 0 ? L('endsToday') : say(plural('community.daysLeft', left))}</p>
                <div>
                  <p style={s.title}>{challenge.name || books(challenge)}</p>
                  <p style={s.meta}>{[challenge.name ? books(challenge) : null, L('dateRange', { start: day(challenge.startsAt), end: day(challenge.endsAt) }), L('proposedBy', { name: challenge.createdByName })].filter(Boolean).join(' · ')}</p>
                  {challenge.description && <p style={{ ...s.meta, marginTop: 8 }}>{challenge.description}</p>}
                </div>
                <div style={s.mine}>
                  {board.mine ? (
                    <>
                      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
                        <p style={s.mineText}>{L('youRead', { done: board.mine.done, total: board.total })}</p>
                        <p style={s.minePercent}>{board.mine.percent}%</p>
                      </div>
                      <div role="img" aria-label={L('percentRead', { n: board.mine.percent })} style={s.track}><div style={{ ...s.fill, width: `${board.mine.percent}%` }} /></div>
                    </>
                  ) : <p style={s.mineText}>{L('youNotIn')}</p>}
                </div>
                {next && onOpenBible && (
                  <button type="button" style={s.read} onClick={() => onOpenBible(next.book, next.chapter)}>
                    {L('readNext', { ref: `${bookNameFor(next.book, lang)} ${next.chapter}` })}
                    <AppIcon name="ArrowRight" size={16} strokeWidth={2.4} color="var(--bento-ink)" />
                  </button>
                )}
                {isModerator && <button type="button" style={s.finish} onClick={() => setCompleting(challenge)}>{L('finishChallenge')}</button>}
              </section>

              {board.rows.length > 0 && (
                <>
                  <h2 style={e.label}>{L('whoIsWhere')}</h2>
                  <section style={e.listCard} aria-label={L('whoIsWhere')}>
                    {rows.map((r, i) => (
                      <div key={r.userId} style={{ ...s.rank, ...(r.isMe ? s.rankMe : i === rows.length - 1 && board.rows.length <= ROWS_SHOWN ? e.rowLast : null) }} data-posicao={r.position}>
                        <span style={s.position}>{r.position}</span>
                        <span aria-hidden="true" style={{ ...e.avatar, ...(r.isMe ? { background: 'var(--bento-ink)', color: '#fff' } : null) }}>{avatarInitialsOf(r.name).slice(0, 1)}</span>
                        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
                          <p style={{ ...s.rankName, ...(r.isMe ? { fontWeight: 800 } : null) }}>{r.isMe ? L('you') : r.name}</p>
                          <div aria-hidden="true" style={{ ...s.bar, ...(r.isMe ? { background: 'rgba(26,23,20,.12)' } : null) }}><div style={{ ...s.fill, width: `${r.percent}%` }} /></div>
                        </div>
                        <p style={s.percent}>{r.percent}%</p>
                      </div>
                    ))}
                    {board.rows.length > ROWS_SHOWN && (
                      <button type="button" style={{ ...e.textBtn, width: '100%', minHeight: 48 }} onClick={() => setExpanded(list => (open ? list.filter(id => id !== challenge.id) : [...list, challenge.id]))}>
                        {open ? L('seeLess') : say(plural('community.seePeople', board.rows.length))}
                      </button>
                    )}
                  </section>
                </>
              )}
            </div>
          )
        })}

      </div>

      {completing && (
        <FolhaDeConfirmacao
          lang={lang} title={L('finishTitle', { name: completing.name || books(completing) })} text={L('finishText')}
          confirmLabel={L('finishChallenge')} cancelLabel={L('keepRunning')}
          onClose={() => setCompleting(null)} onConfirm={async () => { await api.complete(completing.id); setCompleting(null); await reload() }}
        />
      )}
    </div>
  )
}

const s = {
  title: { fontFamily: e.font, fontSize: 24, fontWeight: 800, lineHeight: 1.1, letterSpacing: '-.9px', color: '#fff', margin: 0 },
  meta: { fontFamily: e.font, fontSize: 12.5, fontWeight: 500, lineHeight: 1.4, color: 'rgba(255,255,255,.72)', margin: '6px 0 0' },
  mine: { borderTop: '1px solid rgba(255,255,255,.1)', paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 8 },
  mineText: { fontFamily: e.font, fontSize: 13, fontWeight: 700, color: '#fff', margin: 0 },
  minePercent: { fontFamily: e.font, fontSize: 13, fontWeight: 800, color: 'var(--bento-accent)', margin: 0 },
  track: { height: 8, borderRadius: 99, background: 'rgba(255,255,255,.14)', overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 99, background: 'var(--bento-accent)' },
  read: { height: 48, border: 'none', borderRadius: 16, background: 'var(--bento-accent)', color: 'var(--bento-ink)', fontFamily: e.font, fontSize: 14, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, cursor: 'pointer' },
  finish: { height: 44, border: 'none', borderRadius: 15, background: 'rgba(255,255,255,.12)', color: '#fff', fontFamily: e.font, fontSize: 13, fontWeight: 800, cursor: 'pointer' },
  rank: { minHeight: 56, display: 'flex', alignItems: 'center', gap: 12, padding: '8px 0', borderBottom: '1px solid var(--bento-line)' },
  rankMe: { margin: '0 -10px', padding: '8px 10px', borderRadius: 16, borderBottom: 'none', background: 'var(--bento-mark)' },
  position: { width: 16, flexShrink: 0, fontFamily: e.font, fontSize: 12, fontWeight: 800, color: 'var(--bento-t2)' },
  rankName: { fontFamily: e.font, fontSize: 13.5, fontWeight: 700, color: 'var(--bento-ink)', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  bar: { height: 6, borderRadius: 99, background: 'var(--bento-line)', overflow: 'hidden' },
  percent: { width: 44, flexShrink: 0, textAlign: 'right', fontFamily: e.font, fontSize: 12.5, fontWeight: 800, color: 'var(--bento-ink)', margin: 0 },
}
