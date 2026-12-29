// GrupoInicio.jsx — a tela de um grupo: no alto, o desafio de leitura, com
// UM botão principal por situação (participar; ler a parte de hoje da
// PESSOA) — as situações são de groupChallengeMath.js. Onde o grupo está
// pelo calendário e a sala do capítulo ficam numa linha menor. Depois, a
// apresentação da igreja e o aviso da liderança, o estudo novo, os quadros
// das partes do grupo (Oração, Conversa, Estudos, Pessoas; Desafio só sem
// desafio de leitura, por causa dos antigos), os desafios variados logo
// abaixo do de leitura, o último pedido de oração, o
// último recado, "Escrever no grupo" e "Sair do grupo".
//
// Busca o que mostra (sala, pedidos, recados, desafio em andamento); as
// contas são de comunidadeMath.js. `api` é trocável na pré-visualização.
import { useEffect, useState } from 'react'
import { t } from '../../i18n'
import AppIcon from '../../icons/AppIcon'
import Cabecalho from './Cabecalho'
import FolhaInferior from '../FolhaInferior'
import { avatarInitialsOf } from '../../utils/avatarInitials'
import { formatRelativeTime } from '../../utils/time'
import { getRoomStats } from '../../groups/chapterRoomStore'
import { getPrayerRequestsFeed, getMyPrayerIntentions } from '../../groups/prayerRequestsStore'
import { prayedTodayIds } from '../../pedidos/pedidosMath'
import { dateKey } from '../../utils/dateKey'
import { getComments } from '../../groups/commentsStore'
import { getChallengesForGroup, getChallengeLeaderboard } from '../../groups/challengesStore'
import { getGroupActiveChallenge } from '../../groups/groupChallengesStore'
import { getGroupSuggestedStudies } from '../../groups/groupStudiesStore'
import { newestStudyFor } from '../../groups/groupStudiesMath'
import VoltarAoMeuPlano from './VoltarAoMeuPlano'
import { DesafiosNoGrupo } from './GrupoDesafiosVariados'
import { useDesafiosDoGrupo, activitiesApi } from './useDesafiosDoGrupo'
import { activityGroups } from '../../groups/groupActivitiesMath'
import { orarPor } from '../../pedidos/orei'
import { plural, readingProgress, challengeBoard, groupTiles, markPrayed } from '../../comunidade/comunidadeMath'
import { groupGoalTodayChapter, groupReadingRelation, groupGoalScopeText, groupGoalDates, groupOwnProgress, groupDailyPlan, groupDayRangesText, groupDayLabel, groupGoalBooks, chaptersReadIn, chaptersADay } from '../../groups/groupGoalMath'
import { challengeState, catchUpLine } from '../../groups/groupChallengeMath'
import { goalOver } from '../../groups/groupReadingChoiceMath'
import { formatGoalDate, parseGoalDateKey } from '../../plan/readingGoalMath'
import { keptGroupReadingSeparate, keepGroupReadingSeparate, groupReadingDays, groupDayStartDone } from '../../groups/groupReadingAskStore'
import { bookNameFor } from '../../utils/progress'

const FONT = 'var(--font-bento)'
const TILE_ICONS = { prayer: 'Heart', talk: 'MessageCircle', challenge: 'BookMarked', activities: 'Award', studies: 'BookOpen', people: 'Users' }
const TILE_NAMES = { prayer: 'tilePrayerName', talk: 'tileTalkName', challenge: 'tileChallengeLabel', activities: 'tileActivitiesName', studies: 'tileStudiesName', people: 'tilePeopleName' }
const realApi = {
  roomStats: getRoomStats,
  // "Orei hoje" pelo dia do APARELHO (as próprias marcas), como a tela
  // Oração do grupo: o feed usa o dia do servidor e, das 21h à meia-noite,
  // o botão voltava ativo aqui.
  prayers: async groupId => {
    const [list, intentions] = await Promise.all([
      getPrayerRequestsFeed(groupId, 50),
      getMyPrayerIntentions().catch(() => null),
    ])
    const today = intentions ? prayedTodayIds(intentions, dateKey()) : null
    return today ? list.map(r => ({ ...r, prayingByMe: today.has(r.id) })) : list
  },
  comments: getComments,
  challenges: getChallengesForGroup,
  leaderboard: getChallengeLeaderboard,
  current: getGroupActiveChallenge,
  studies: getGroupSuggestedStudies,
  activities: activitiesApi,
  pray: orarPor,
  keptSeparate: keptGroupReadingSeparate,
  keepSeparate: keepGroupReadingSeparate,
  days: groupReadingDays,
  dayStart: groupDayStartDone,
}

// Pré-visualização sem desafios: a parte não aparece.
const NO_ACTIVITIES = { list: async () => null }

export default function GrupoInicio({
  lang, groupId, groupName, members, pinnedNotice, description = null, myUserId, chapterCounts, joinRequests = 0,
  // A meta de leitura do grupo: undefined enquanto carrega, null sem meta.
  goal, isModerator = false, readingWithThisGroup = false, groupSchedule = null, groupProgress = null, planDays = null, planReadingDone = false, onReadTogether, onOpenBible,
  // Não deu para saber se há desafio (`goal` undefined): erro e tentar de novo.
  goalFailed = false, onRetryGoal, onLeaveReading,
  // Lendo com este grupo: abre a leitura de hoje do plano (é a parte do
  // desafio). `readingWithOther`: já participa com outro grupo;
  // `otherRunning`: o desafio desse outro grupo está em andamento.
  onReadPlan, onAdjustDays, readingWithOther = false, otherRunning = false,
  onBack, onInvite, onOpen, onWrite, onOpenRoom, onLeave, onOpenStudy, onOpenPanel, api = realApi,
}) {
  const L = (k, vars) => t(`community.${k}`, vars, lang)
  const say = piece => t(piece.key, piece.vars, lang)
  const [roomStats, setRoomStats] = useState(null)
  // null enquanto não chegou; depois, a lista (vazia se a busca falhou).
  const [prayers, setPrayers] = useState(null)
  const [comments, setComments] = useState(null)
  const [challenge, setChallenge] = useState(undefined) // undefined = buscando; null = nenhum em andamento
  const [otherChallenge, setOtherChallenge] = useState(null)
  const [writeOpen, setWriteOpen] = useState(false)
  // null enquanto carrega e quando o banco ainda não tem os estudos do grupo.
  const [studies, setStudies] = useState(null)
  const desafios = useDesafiosDoGrupo(groupId, api.activities ?? NO_ACTIVITIES)

  // A leitura do grupo é a da META, pelo calendário dela: a mesma para
  // todos, sem olhar onde cada um está no próprio plano.
  const groupChapter = goal ? groupGoalTodayChapter(goal, chapterCounts) : null
  const reading = groupChapter ? { book: groupChapter.book, bookEn: bookNameFor(groupChapter.book, 'en'), chStart: groupChapter.chapter, chEnd: groupChapter.chapter } : null
  const [keptSeparate, setKeptSeparate] = useState(() => !!api.keptSeparate?.(groupId))
  const [joining, setJoining] = useState(false)
  const [joinFailed, setJoinFailed] = useState(false)
  const relation = groupReadingRelation({ goal, readingWithThisGroup, keptSeparate })

  // "Sim": a leitura do grupo vira a leitura diária (o App pergunta dos
  // capítulos já lidos e grava). "Manter separado": o plano não muda.
  async function makeItMine() {
    if (joining || !onReadTogether) return
    setJoining(true); setJoinFailed(false)
    try { await onReadTogether(goal) } catch (err) { console.error('[grupo] ler com o grupo', err); setJoinFailed(true) }
    setJoining(false)
  }
  function keepSeparate() {
    api.keepSeparate?.(groupId, true)
    setKeptSeparate(true)
  }

  useEffect(() => {
    if (!reading) { setRoomStats(null); return }
    api.roomStats(groupId, reading.book, reading.chStart).then(setRoomStats).catch(err => console.error('[grupo] sala', err))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupId, reading?.book, reading?.chStart])

  useEffect(() => {
    let alive = true
    api.prayers(groupId).then(list => { if (alive) setPrayers(list) }).catch(err => { console.error('[grupo] pedidos', err); if (alive) setPrayers([]) })
    api.comments(groupId).then(list => { if (alive) setComments(list) }).catch(err => { console.error('[grupo] recados', err); if (alive) setComments([]) })
    Promise.resolve(api.studies?.(groupId) ?? null).then(list => { if (alive) setStudies(list) }).catch(err => console.error('[grupo] estudos', err))
    api.challenges(groupId).then(async list => {
      const active = list.find(c => c.active) ?? null
      const board = active ? challengeBoard(active, await api.leaderboard(active.id), chapterCounts, myUserId) : null
      // Sem desafio de livros, pode haver um criado com IA em andamento.
      const other = active ? null : await Promise.resolve(api.current?.(groupId) ?? null).catch(() => null)
      if (alive) setOtherChallenge(other?.title ?? null)
      if (alive) setChallenge(active ? { ...active, myPercent: board.mine?.percent ?? 0 } : null)
    }).catch(err => { console.error('[grupo] desafio', err); if (alive) setChallenge(null) })
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupId])

  const ready = prayers !== null && comments !== null && challenge !== undefined
  // O quadro Desafio: o quanto a pessoa já leu da leitura do grupo.
  const own = goal && groupProgress ? groupOwnProgress(goal, groupProgress, chapterCounts) : null
  // A parte DA PESSOA hoje (a mesma conta de "O que ler em cada dia", no
  // Desafio): o capítulo do alto é onde o grupo está pelo calendário, e as
  // duas coisas podem ser diferentes — quem lê em outros dias, quem entrou
  // depois. Sem isso a tela do grupo e o Desafio diziam "hoje" para trechos
  // diferentes.
  const myDays = (!readingWithThisGroup && api.days?.(groupId)) || planDays
  const myPlan = goal && groupProgress
    ? groupDailyPlan({ goal, completedSet: groupProgress, chapterCounts, weeklyDays: myDays, todayClosed: readingWithThisGroup && planReadingDone, doneAtDayStart: api.dayStart ? api.dayStart(groupId, dateKey(), chaptersReadIn(groupGoalBooks(goal), groupProgress, chapterCounts)) : null })
    : null
  const todayKey = dateKey()
  const card = challengeState({ goal, relation, plan: myPlan, todayKey })
  const over = goalOver(goal, todayKey)
  const dateText = key => formatGoalDate(parseGoalDateKey(key), lang)
  const behind = relation === 'mine' && groupSchedule?.status === 'behind'
  // "Ler Marcos 4–5": quem lê com o grupo segue pelo plano (marca o passo do
  // dia); quem lê separado abre a Bíblia no primeiro capítulo da parte.
  function readMyPart() {
    if (relation === 'mine' && onReadPlan) onReadPlan()
    else onOpenBible?.(card.ranges[0].book, card.ranges[0].from)
  }
  const ownGoal = own ? { percent: own.percent, name: groupGoalScopeText(goal, lang) } : null
  const byStatus = desafios.activities && activityGroups(desafios.activities, desafios.todayKey)
  const tiles = groupTiles({
    activities: byStatus && { open: byStatus.open.length, pending: byStatus.pending.length },
    prayers, comments, pinnedNotice, challenge, myPercent: challenge?.myPercent, members, otherChallengeTitle: otherChallenge, joinRequests, goal: ownGoal, studies, isModerator })
    // Com desafio de leitura, ele já é o cartão do alto.
    .filter(tile => tile.id !== 'challenge' || goal === null)
  const newStudy = newestStudyFor(studies)
  const about = (description ?? '').trim()
  const notice = (pinnedNotice ?? '').trim()
  const progress = readingProgress(roomStats)
  // O pedido mais recente ainda aberto e o recado mais recente (os recados
  // chegam do mais antigo pro mais novo).
  const latestPrayer = (prayers ?? []).find(p => p.status !== 'closed') ?? null
  const latestNote = comments?.length ? comments[comments.length - 1] : null
  const nameOf = item => (item.anonymous ? L('anonymous') : item.authorName)

  // "Orei por isso" marca o dia e conta pessoas, não toques (markPrayed);
  // se a gravação falhar, volta ao que era.
  function pray() {
    const { requests, undo } = markPrayed(prayers, latestPrayer.id)
    if (requests === prayers) return
    setPrayers(requests)
    api.pray(latestPrayer).catch(err => { console.error('[grupo] orei', err); setPrayers(undo) })
  }

  const chapterLabel = reading ? `${bookNameFor(reading.book, lang)} ${reading.chStart}` : ''
  const headerSub = say(plural('community.people', members.length))

  return (
    <div style={s.screen} data-comunidade="grupo">
      <Cabecalho lang={lang} title={groupName} sub={headerSub} onBack={onBack}>
        <button type="button" style={s.invite} onClick={onInvite}>
          <AppIcon name="UserPlus" size={15} strokeWidth={2.2} color="var(--bento-ink)" />
          {L('invite')}
        </button>
      </Cabecalho>

      <div style={s.body}>
        {goal === null && isModerator && (
          <section aria-label={L('groupReadingLabel')} style={s.reading} data-grupo="sem-leitura">
            <p style={s.readingLabel}>{L('groupReadingLabel')}</p>
            <p style={s.readingMineText}>{L('groupReadingNone')}</p>
            <button type="button" style={s.readingBtn} onClick={() => onOpen('newChallenge')} data-acao="definir-desafio">{L('groupReadingSet')}</button>
          </section>
        )}
        {goal === undefined && goalFailed && (
          <section aria-label={L('groupReadingLabel')} style={s.reading} role="alert" data-grupo="leitura-erro">
            <p style={s.readingLabel}>{L('groupReadingLabel')}</p>
            <p style={s.readingMineText}>{t('groupGoal.loadFailed', undefined, lang)}</p>
            <button type="button" style={s.readingBtn} onClick={onRetryGoal}>{L('retry')}</button>
          </section>
        )}
        {reading && (
          <section aria-label={L('groupReadingLabel')} style={s.reading} data-grupo="leitura" data-relacao={relation} data-situacao={card.state}>
            <p style={s.readingLabel}>{L('groupReadingLabel')}</p>
            <div>
              <p style={s.readingTitle}>{groupGoalScopeText(goal, lang)}</p>
              <p style={s.readingGoal}>{groupGoalDates(goal, lang)}</p>
            </div>

            {card.state === 'invite' && (
              <>
                <p style={s.readingMineText}>{L('challengeJoinText', { date: dateText(goal.endKey) })}</p>
                {myPlan?.perDay > 0 && <p style={s.readingMineTitle}>{L('challengeJoinPace', { chapters: chaptersADay(myPlan.perDay, lang) })}</p>}
                {groupChapter.status === 'upcoming' && <p style={s.readingMineTitle}>{L('challengeStarts', { date: dateText(goal.startKey) })}</p>}
                {readingWithOther && <p style={s.readingMineText} data-aviso="outro-grupo">{otherRunning && groupChapter.status === 'upcoming' ? L('challengeJoinNext', { date: dateText(goal.startKey) }) : L('challengeJoinSwitch')}</p>}
                <button type="button" disabled={joining} style={{ ...s.readingBtn, ...(joining ? { opacity: .6 } : null) }} onClick={makeItMine} data-acao="ler-com-o-grupo">{L('groupReadingYes')}</button>
                <button type="button" disabled={joining} style={{ ...s.readingLink, alignSelf: 'center', margin: '-8px 0 -10px' }} onClick={keepSeparate} data-acao="manter-separado">{L('groupReadingKeep')}</button>
              </>
            )}
            {/* Quem participa: quanto já leu, a parte de hoje e o que fazer. */}
            {own && (relation !== 'ask' || card.state === 'done') && card.state !== 'waiting' && (
              <div>
                <div aria-hidden="true" style={s.readingTrack}><div style={{ ...s.readingFill, width: `${own.percent}%` }} /></div>
                <p style={{ ...s.readingStatus, marginTop: 8 }}>{t('groupGoal.ownProgress', { done: own.done, total: own.total, percent: own.percent }, lang)}</p>
              </div>
            )}
            {card.state === 'done' && <p style={s.readingMineTitle}>{L('challengeDone')}</p>}
            {over && <p style={s.readingMineText}>{L('challengeOver', { date: dateText(goal.endKey) })}</p>}
            {/* Passou da data: quem modera define o próximo, mesmo que já tenha lido tudo. */}
            {over && isModerator && <button type="button" style={s.readingBtn} onClick={() => onOpen('newChallenge')} data-acao="definir-desafio">{L('challengeSetNext')}</button>}
            {(over || card.state === 'done') && (
              <VoltarAoMeuPlano lang={lang} reading={relation === 'mine'} onLeave={onLeaveReading} textStyle={s.readingMineText} buttonStyle={over && isModerator ? { ...s.readingLink, alignSelf: 'flex-start', margin: '-8px 0 -10px' } : s.readingBtn} />
            )}
            {card.state === 'waiting' && <p style={s.readingMineText}>{L(relation === 'mine' ? 'challengeWaiting' : 'challengeStarts', { date: dateText(goal.startKey) })}</p>}
            {card.state === 'today' && (onOpenBible || onReadPlan) && (
              <button type="button" style={{ ...s.readingBtn, height: 'auto', minHeight: 54, padding: '10px 16px' }} onClick={readMyPart} data-acao="ler-minha-parte" data-minha-parte>{L('challengeReadPart', { ref: groupDayRangesText(card.ranges, lang) })}</button>
            )}
            {(card.state === 'todayDone' || card.state === 'next') && (
              <div data-minha-parte>
                <p style={{ ...s.readingMineTitle, display: 'flex', alignItems: 'center', gap: 7 }}>{card.state === 'todayDone' && <AppIcon name="Check" size={16} strokeWidth={2.6} color="var(--bento-accent)" />}{L(card.state === 'todayDone' ? 'challengeTodayDone' : 'challengeNoToday')}</p>
                {card.next && <p style={{ ...s.readingMineText, marginTop: 4 }}>{L('challengeNextPart', { day: groupDayLabel(card.next.dateKey, lang), ref: groupDayRangesText(card.next.ranges, lang) })}</p>}
              </div>
            )}
            {behind && myPlan?.status === 'running' && <p style={s.readingMineText} data-leitura="alcancar">{catchUpLine(myPlan, lang)}</p>}

            {!['invite', 'ended'].includes(card.state) && (
              <div style={s.readingMine}>
                {card.state !== 'waiting' && relation !== 'ask' && !(relation === 'mine' && card.state === 'done') && <p style={s.readingMineText} data-leitura={relation === 'mine' ? 'minha' : 'separada'}>{L(relation === 'mine' ? 'groupReadingIsMine' : 'groupReadingSeparate')}</p>}
                <div style={{ display: 'flex', flexWrap: 'wrap', columnGap: 20, margin: '-4px 0 -8px' }}>
                  <button type="button" style={s.readingLink} onClick={() => onOpen('challenge')} data-acao="dia-a-dia">{L('groupReadingSeeDays')}</button>
                  {relation === 'mine' && onAdjustDays && card.state !== 'done' && <button type="button" style={s.readingLink} onClick={onAdjustDays} data-acao="mudar-dias">{L('challengeChangeDays')}</button>}
                  {relation === 'separate' && card.state !== 'done' && <button type="button" disabled={joining} style={s.readingLink} onClick={makeItMine} data-acao="ler-com-o-grupo">{L('groupReadingMakeMine')}</button>}
                </div>
              </div>
            )}
            {joinFailed && <p style={s.readingMineText} role="alert">{L('groupReadingFailed')}</p>}

            {/* Onde o grupo está pelo calendário: informação, não a ação. */}
            {groupChapter.status === 'running' && (
              <button type="button" style={s.readingMyPart} onClick={() => onOpenRoom({ group: { groupId, name: groupName }, book: reading.book, bookEn: reading.bookEn, chapter: reading.chStart })} data-acao="abrir-sala">
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block' }}>{L('challengeGroupAt', { ref: chapterLabel })}</span>
                  <span style={{ ...s.readingStatus, display: 'block', marginTop: 2 }}>{progress ? L('readToday', { done: progress.done, total: progress.total }) : L('openRoom')}</span>
                </span>
                <AppIcon name="MessageCircle" size={17} strokeWidth={2.2} color="var(--bento-accent)" />
              </button>
            )}
          </section>
        )}

        <DesafiosNoGrupo lang={lang} desafios={desafios} onOpen={() => onOpen('activities')} />

        {(about || notice || (isModerator && onOpenPanel)) && (
          <section aria-label={groupName} style={s.church} data-grupo="igreja">
            {about && <p style={s.churchAbout}>{about}</p>}
            {notice && (
              <div style={s.churchNotice} data-aviso-da-lideranca>
                <p style={{ ...s.prayerLabel, display: 'flex', alignItems: 'center', gap: 6 }}><AppIcon name="Megaphone" size={13} strokeWidth={2.2} color="var(--bento-sand-ink)" />{L('churchNoticeLabel')}</p>
                <p style={s.churchNoticeText}>{notice}</p>
              </div>
            )}
            {!about && !notice && <p style={{ ...s.emptyText, color: 'var(--bento-t2)' }}>{L('churchAboutNone')}</p>}
            {isModerator && onOpenPanel && <button type="button" style={{ ...s.noteLink, margin: '-4px 0 -8px' }} onClick={onOpenPanel} data-acao="painel-da-lideranca">{L('churchPanel')}</button>}
          </section>
        )}

        {newStudy && (
          <section aria-label={t('groupStudies.newLabel', undefined, lang)} style={s.prayer} data-grupo="estudo-novo">
            <p style={s.prayerLabel}>{t('groupStudies.newLabel', undefined, lang)}</p>
            <div>
              <p style={s.studyTitle}>{newStudy.title}</p>
              <p style={{ ...s.prayerAuthor, marginTop: 5 }}>{[say(plural('groupStudies.days', newStudy.passages.length)), newStudy.people > 0 ? say(plural('groupStudies.people', newStudy.people)) : null].filter(Boolean).join(' · ')}</p>
            </div>
            {newStudy.note && <p style={{ ...s.emptyText, color: 'var(--bento-sand-ink-strong)' }}>“{newStudy.note}”</p>}
            <button type="button" style={{ ...s.prayBtn, alignSelf: 'flex-start' }} onClick={() => onOpenStudy(newStudy)} data-acao="ver-estudo-novo">{t('groupStudies.see', undefined, lang)}</button>
          </section>
        )}

        <nav aria-label={L('partsLabel')} style={s.tiles}>
          {tiles.map((tile, i) => (
            <button key={tile.id} type="button" style={{ ...s.tile, ...(i === tiles.length - 1 && tiles.length % 2 ? { gridColumn: '1 / -1' } : null) }} onClick={() => onOpen(tile.id)} data-quadro={tile.id}>
              <span style={s.tileName}>
                <AppIcon name={TILE_ICONS[tile.id]} size={15} strokeWidth={2.2} color="var(--bento-now-text)" />
                {L(TILE_NAMES[tile.id])}
              </span>
              <span style={s.tileValue}>{!ready && tile.id !== 'people' ? '–' : tile.value == null ? '—' : `${tile.value}${tile.percent ? '%' : ''}`}</span>
              <span style={s.tileSub}>{!ready && tile.id !== 'people' ? ' ' : say(tile.sub)}</span>
            </button>
          ))}
        </nav>

        {ready && (
          <section aria-label={L('lastPrayerLabel')} style={s.prayer} data-grupo="pedido">
            {latestPrayer ? (
              <>
                <p style={s.prayerLabel}>{L('lastPrayerLabel')} · {formatRelativeTime(latestPrayer.createdAt, lang)}</p>
                <p style={s.prayerBody}>“{latestPrayer.body}”</p>
                <p style={s.prayerAuthor}>{latestPrayer.isMine ? L('yourRequest') : nameOf(latestPrayer)}</p>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  {!latestPrayer.isMine && (
                    latestPrayer.prayingByMe
                      ? <p style={{ ...s.prayBtn, ...s.prayDone }}><AppIcon name="Check" size={15} strokeWidth={2.6} color="var(--bento-sand-ink-strong)" />{L('prayedToday')}</p>
                      : <button type="button" style={s.prayBtn} onClick={pray}><AppIcon name="Heart" size={15} strokeWidth={2.2} color="#fff" />{L('pray')}</button>
                  )}
                  <p style={s.prayCount}>{latestPrayer.prayCount === 0 ? L('prayedNone') : say(plural('community.prayed', latestPrayer.prayCount))}</p>
                </div>
              </>
            ) : (
              <>
                <p style={s.prayerLabel}>{L('lastPrayerLabel')}</p>
                <p style={s.emptyText}>{L('noPrayerYet')}</p>
              </>
            )}
          </section>
        )}

        {ready && (
          <section aria-label={L('lastNoteLabel')} style={s.note} data-grupo="recado">
            <p style={s.noteLabel}>{L('lastNoteLabel')}</p>
            {latestNote ? (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span aria-hidden="true" style={s.noteAvatar}>{avatarInitialsOf(nameOf(latestNote)).slice(0, 1)}</span>
                  <p style={s.noteAuthor}>{nameOf(latestNote)} <span style={s.noteTime}>· {formatRelativeTime(latestNote.createdAt, lang)}</span></p>
                </div>
                <p style={s.noteBody}>{latestNote.body}</p>
                <button type="button" style={s.noteLink} onClick={() => onOpen('talk')}>{L('seeTalk')}</button>
              </>
            ) : (
              <p style={{ ...s.emptyText, color: 'var(--bento-t2)' }}>{L('noNoteYet')}</p>
            )}
          </section>
        )}

        <button type="button" style={s.write} onClick={() => setWriteOpen(true)}>
          <AppIcon name="Plus" size={17} strokeWidth={2.4} color="var(--bento-ink)" />
          {L('write')}
        </button>
        <button type="button" style={s.leave} onClick={onLeave}>{L('leave')}</button>
      </div>

      {writeOpen && (
        <FolhaInferior onClose={() => setWriteOpen(false)} labelledBy="escrever-no-grupo" fixed>
          <h2 style={s.sheetTitle} id="escrever-no-grupo">{L('write')}</h2>
          <button type="button" style={s.sheetRow} onClick={() => { setWriteOpen(false); onWrite('talk') }}>
            <span aria-hidden="true" style={s.sheetIcon}><AppIcon name="MessageCircle" size={18} strokeWidth={2.1} color="var(--bento-ink)" /></span>
            <span style={s.sheetText}><span style={s.sheetRowTitle}>{L('writeNote')}</span><span style={s.sheetRowSub}>{L('writeNoteSub')}</span></span>
          </button>
          <button type="button" style={{ ...s.sheetRow, borderBottom: 'none' }} onClick={() => { setWriteOpen(false); onWrite('prayer') }}>
            <span aria-hidden="true" style={s.sheetIcon}><AppIcon name="Heart" size={18} strokeWidth={2.1} color="var(--bento-ink)" /></span>
            <span style={s.sheetText}><span style={s.sheetRowTitle}>{L('writePrayer')}</span><span style={s.sheetRowSub}>{L('writePrayerSub')}</span></span>
          </button>
        </FolhaInferior>
      )}
    </div>
  )
}

const s = {
  screen: { height: '100%', display: 'flex', flexDirection: 'column', background: 'var(--bento-bg)', fontFamily: FONT, color: 'var(--bento-ink)' },
  invite: { height: 44, flexShrink: 0, border: 'none', borderRadius: 14, background: 'var(--bento-card)', padding: '0 14px', fontFamily: FONT, fontSize: 12.5, fontWeight: 800, color: 'var(--bento-ink)', display: 'flex', alignItems: 'center', gap: 7, cursor: 'pointer' },
  body: { flex: 1, minHeight: 0, overflowY: 'auto', WebkitOverflowScrolling: 'touch', padding: '16px 20px calc(var(--nav-height) + 22px)', display: 'flex', flexDirection: 'column', gap: 10 },

  reading: { borderRadius: 26, background: 'var(--bento-ink)', padding: 22, display: 'flex', flexDirection: 'column', gap: 14 },
  readingLabel: { fontFamily: FONT, fontSize: 10, fontWeight: 800, letterSpacing: '.13em', textTransform: 'uppercase', color: 'var(--bento-accent)', margin: 0 },
  readingTitle: { fontFamily: FONT, fontSize: 25, fontWeight: 800, lineHeight: 1.12, letterSpacing: '-.9px', color: '#fff', margin: 0 },
  readingTrack: { height: 6, borderRadius: 99, background: 'rgba(255,255,255,.14)', overflow: 'hidden' },
  readingFill: { height: '100%', borderRadius: 99, background: 'var(--bento-accent)' },
  readingGoal: { fontFamily: FONT, fontSize: 12.5, fontWeight: 500, lineHeight: 1.4, color: 'rgba(255,255,255,.72)', margin: '8px 0 0' },
  readingMyPart: { width: '100%', minHeight: 48, border: 'none', borderRadius: 14, background: 'rgba(255,255,255,.1)', padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left', fontFamily: FONT, fontSize: 13, fontWeight: 700, lineHeight: 1.35, color: '#fff', cursor: 'pointer' },
  readingMine: { borderTop: '1px solid rgba(255,255,255,.1)', paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 6 },
  readingMineTitle: { fontFamily: FONT, fontSize: 14, fontWeight: 800, lineHeight: 1.3, color: '#fff', margin: 0 },
  readingMineText: { fontFamily: FONT, fontSize: 12.5, fontWeight: 500, lineHeight: 1.45, color: 'rgba(255,255,255,.72)', margin: 0 },
  readingLink: { alignSelf: 'flex-start', minHeight: 44, border: 'none', background: 'none', padding: 0, fontFamily: FONT, fontSize: 12.5, fontWeight: 800, color: 'var(--bento-accent)', cursor: 'pointer' },
  readingStatus: { fontFamily: FONT, fontSize: 12.5, fontWeight: 600, color: 'rgba(255,255,255,.75)', margin: 0 },
  readingBtn: { height: 50, border: 'none', borderRadius: 16, background: 'var(--bento-accent)', color: 'var(--bento-ink)', fontFamily: FONT, fontSize: 14, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, cursor: 'pointer' },

  tiles: { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 },
  tile: { border: 'none', borderRadius: 22, background: 'var(--bento-card)', padding: '14px 14px 13px', textAlign: 'left', fontFamily: FONT, color: 'var(--bento-ink)', display: 'flex', flexDirection: 'column', gap: 6, cursor: 'pointer' },
  tileName: { display: 'flex', alignItems: 'center', gap: 7, fontFamily: FONT, fontSize: 13.5, fontWeight: 800 },
  tileValue: { fontFamily: FONT, fontSize: 28, fontWeight: 800, lineHeight: 1, letterSpacing: '-1.2px' },
  tileSub: { minHeight: 15, fontFamily: FONT, fontSize: 11.5, fontWeight: 500, lineHeight: 1.3, color: 'var(--bento-t2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },

  church: { borderRadius: 24, background: 'var(--bento-card)', padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 12 },
  churchAbout: { fontFamily: FONT, fontSize: 14, fontWeight: 500, lineHeight: 1.5, color: 'var(--bento-quote-ink)', margin: 0, whiteSpace: 'pre-line', overflowWrap: 'anywhere' },
  churchNotice: { borderRadius: 18, background: 'var(--bento-sand)', padding: '13px 15px', display: 'flex', flexDirection: 'column', gap: 7 },
  churchNoticeText: { fontFamily: FONT, fontSize: 14.5, fontWeight: 700, lineHeight: 1.45, color: 'var(--bento-sand-ink-strong)', margin: 0, whiteSpace: 'pre-line', overflowWrap: 'anywhere' },
  studyTitle: { fontFamily: FONT, fontSize: 19, fontWeight: 800, lineHeight: 1.2, letterSpacing: '-.5px', color: 'var(--bento-sand-ink-strong)', margin: 0 },

  prayer: { borderRadius: 24, background: 'var(--bento-sand)', padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 10 },
  prayerLabel: { fontFamily: FONT, fontSize: 10, fontWeight: 800, letterSpacing: '.13em', textTransform: 'uppercase', color: 'var(--bento-sand-ink)', margin: 0 },
  prayerBody: { fontFamily: FONT, fontSize: 15, fontWeight: 700, lineHeight: 1.4, color: 'var(--bento-sand-ink-strong)', margin: 0 },
  prayerAuthor: { fontFamily: FONT, fontSize: 12, fontWeight: 600, color: 'var(--bento-sand-ink)', margin: 0 },
  prayBtn: { height: 44, border: 'none', borderRadius: 15, background: 'var(--bento-sand-icon)', color: '#fff', padding: '0 16px', margin: 0, fontFamily: FONT, fontSize: 13, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 7, cursor: 'pointer' },
  prayDone: { background: 'var(--bento-sand-line)', color: 'var(--bento-sand-ink-strong)', cursor: 'default' },
  prayCount: { fontFamily: FONT, fontSize: 12, fontWeight: 600, color: 'var(--bento-sand-ink)', margin: 0 },
  emptyText: { fontFamily: FONT, fontSize: 13.5, fontWeight: 600, lineHeight: 1.45, color: 'var(--bento-sand-ink)', margin: 0 },

  note: { borderRadius: 24, background: 'var(--bento-card)', padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 10 },
  noteLabel: { fontFamily: FONT, fontSize: 10, fontWeight: 800, letterSpacing: '.13em', textTransform: 'uppercase', color: 'var(--bento-t2)', margin: 0 },
  noteAvatar: { width: 34, height: 34, flexShrink: 0, borderRadius: 99, background: 'var(--bento-sand)', fontFamily: FONT, fontSize: 12, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' },
  noteAuthor: { fontFamily: FONT, fontSize: 13.5, fontWeight: 800, margin: 0 },
  noteTime: { fontWeight: 500, color: 'var(--bento-t2)' },
  noteBody: { fontFamily: FONT, fontSize: 13.5, fontWeight: 500, lineHeight: 1.45, color: 'var(--bento-quote-ink)', margin: 0, display: '-webkit-box', WebkitLineClamp: 4, WebkitBoxOrient: 'vertical', overflow: 'hidden' },
  noteLink: { alignSelf: 'flex-start', minHeight: 44, border: 'none', background: 'none', padding: '0 12px 0 0', margin: '-8px 0 -12px', fontFamily: FONT, fontSize: 12.5, fontWeight: 800, color: 'var(--bento-now-text)', cursor: 'pointer' },

  write: { height: 54, flexShrink: 0, marginTop: 6, border: 'none', borderRadius: 18, background: 'var(--bento-accent)', color: 'var(--bento-ink)', fontFamily: FONT, fontSize: 15, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, cursor: 'pointer' },
  leave: { height: 44, flexShrink: 0, border: 'none', background: 'none', fontFamily: FONT, fontSize: 13, fontWeight: 700, color: 'var(--bento-t2)', cursor: 'pointer' },

  sheetTitle: { fontFamily: FONT, fontSize: 20, fontWeight: 800, letterSpacing: '-.6px', color: 'var(--bento-ink)', margin: '0 0 6px' },
  sheetRow: { width: '100%', minHeight: 66, borderTop: 'none', borderLeft: 'none', borderRight: 'none', borderBottom: '1px solid var(--bento-line)', background: 'none', padding: '10px 0', display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left', fontFamily: FONT, color: 'var(--bento-ink)', cursor: 'pointer' },
  sheetIcon: { width: 40, height: 40, flexShrink: 0, borderRadius: 14, background: 'var(--bento-line)', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  sheetText: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 },
  sheetRowTitle: { fontFamily: FONT, fontSize: 14, fontWeight: 800 },
  sheetRowSub: { fontFamily: FONT, fontSize: 11.5, fontWeight: 500, color: 'var(--bento-t2)' },
}
