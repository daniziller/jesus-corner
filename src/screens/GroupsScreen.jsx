import { useState, useEffect } from 'react'
import { t } from '../i18n'
import AppIcon from '../icons/AppIcon'
import { BIBLE_BLOCKS, SESSIONS_BY_PLAN } from '../data/bibleBlocks'
import { computeBookChapterCounts } from '../utils/progress'
import { getFriends, getPendingRequests, respondToFriendRequest } from '../friends/friendsStore'
import {
  loadMyGroups, getPendingGroupInvites, getGroupDetail, createGroup, respondToGroupInvite, leaveGroup,
  redeemGroupInviteCode, getGroupMemberCounts, leaveGroupWithNewModerator, deleteGroup, getPendingJoinRequests, getModerationPending,
} from '../groups/groupsStore'
import AddFriendsScreen from './AddFriendsScreen'
import CreateGroupSheet from '../components/CreateGroupSheet'
import { logActivity } from '../activity/activityStore'
import { avatarInitialsOf } from '../utils/avatarInitials'
import { getGroupMessagesSummary, getGroupMessages, markGroupRead } from '../groups/messagesStore'
import ComunidadeRaiz from '../components/comunidade/ComunidadeRaiz'
import GrupoInicio from '../components/comunidade/GrupoInicio'
import GrupoDesafio from '../components/comunidade/GrupoDesafio'
import GrupoOracao from '../components/comunidade/GrupoOracao'
import GrupoEstudos from '../components/comunidade/GrupoEstudos'
import GrupoDesafiosVariados from '../components/comunidade/GrupoDesafiosVariados'
import GrupoConversa from '../components/comunidade/GrupoConversa'
import GrupoPessoas from '../components/comunidade/GrupoPessoas'
import Cabecalho from '../components/comunidade/Cabecalho'
import FolhaDeConfirmacao from '../components/FolhaDeConfirmacao'
import { leavePlan } from '../comunidade/comunidadeMath'
import { getMyGroupsReadingGoals, getGroupReadingGoal } from '../groups/groupGoalStore'
import { groupGoalScopeText, joinedDateKey } from '../groups/groupGoalMath'
import { takesPart } from '../groups/groupReadingChoiceMath'
import { useAtualizarSozinho } from '../comunidade/useAtualizarSozinho'
import { useIsWide } from '../utils/useIsDesktop'

// Todos os 66 livros (pt/en), na mesma ordem/nomes usados em completed_keys
// — reaproveitado do mesmo dado que já alimenta a Jornada, pra montar o
// seletor de livros ao propor um desafio.
const ALL_BLOCKS_WITH_BOOKS = BIBLE_BLOCKS.map(b => ({ id: b.id, name: b.name, nameEn: b.nameEn, books: b.books, booksEn: b.booksEn }))
// Contagem de capítulos por livro independe do plano escolhido (o texto é
// sempre o mesmo) — usa o plano 'standard' só como fonte dos dados brutos.
const BOOK_CHAPTER_COUNTS = computeBookChapterCounts(SESSIONS_BY_PLAN.standard)

// A leitura de um grupo em que a pessoa ainda não leu nada.
const NO_KEYS = new Set()
export default function GroupsScreen({ session, authUser, avatarUrl, onAvatarChange, pendingGroupPlanInvites, onRespondGroupPlanInvite, onSocialChange, onOpenGroupRoom, onOpenBiblePassage, onOpenMessages, onOpenProfile, onOpenGroupAdmin, onOpenGroupStudy, onReadPlan, onOpenAdjustPlan, onGroupGoalChanged, onChooseGroupReading, groupGoalProgress = null, onMarkGroupReading, onUnmarkGroupReading, readingDays = null, entryTarget, onEntryTargetConsumed }) {
  const { lang } = session
  const [myGroups, setMyGroups] = useState([])
  const [memberCounts, setMemberCounts] = useState({})
  const [groupInvites, setGroupInvites] = useState([])
  const [openGroupId, setOpenGroupId] = useState(null)
  const [friendsOpen, setFriendsOpen] = useState(false)
  const [createSheetOpen, setCreateSheetOpen] = useState(false)
  // Por qual parte o grupo abre: 'people' quando a pessoa vem responder um
  // pedido de entrada; a tela do grupo nos outros casos.
  const [openGroupView, setOpenGroupView] = useState('home')
  // Sobe a cada abertura: tocar num aviso do grupo que já está aberto leva
  // ao destino do aviso, mesmo sendo o mesmo de antes.
  const [openCount, setOpenCount] = useState(0)
  // Pedidos de entrada e denúncias dos grupos que a pessoa modera.
  const [moderation, setModeration] = useState([])
  const [reloadKey, setReloadKey] = useState(0)
  // Amigos e pedidos de amizade recebidos — a raiz mostra os primeiros
  // amigos numa fileira e deixa responder aos pedidos ali mesmo.
  const [friends, setFriends] = useState([])
  const [friendRequests, setFriendRequests] = useState([])
  // Mensagens dos grupos: o resumo por grupo (selo de cada linha e o sino)
  // e as mais recentes, pro trecho do cartão de novidades (ver
  // messagesStore.js e newsCard em comunidadeMath.js).
  const [messagesSummary, setMessagesSummary] = useState([])
  const [messages, setMessages] = useState([])
  // Enquanto os grupos não chegam, a raiz mostra o esqueleto — sem isso a
  // tela de "primeira vez" piscava pra quem já tem grupo.
  const [loaded, setLoaded] = useState(false)
  // A busca falhou: a tela oferece tentar de novo, em vez de dizer que o
  // grupo não existe mais.
  const [loadFailed, setLoadFailed] = useState(false)
  // As metas de leitura dos grupos da pessoa: o rótulo de cada grupo
  // ("Meta: Novo Testamento") na lista e no cabeçalho do grupo.
  const [groupGoals, setGroupGoals] = useState([])
  const goalLabels = Object.fromEntries(groupGoals.map(g => [g.groupId, groupGoalScopeText(g, lang)]))

  function openGroupAt(groupId, view = 'home') {
    setOpenGroupView(view)
    setOpenGroupId(groupId)
    setOpenCount(n => n + 1)
  }

  function reload() {
    setReloadKey(k => k + 1)
    onSocialChange?.()
  }
  // Lista de grupos, selos e novidades em dia ao voltar ao app (e de minuto
  // em minuto): um grupo do qual a pessoa foi removida some da lista.
  useAtualizarSozinho(() => setReloadKey(k => k + 1), { intervalMs: 60000 })

  useEffect(() => {
    setLoadFailed(false)
    loadMyGroups().then(groups => {
      setMyGroups(groups)
      setLoaded(true)
      if (groups.length) getGroupMemberCounts(groups.map(g => g.groupId)).then(setMemberCounts).catch(() => {})
    }).catch(err => { console.error('Failed to load groups', err); setLoadFailed(true) })
    getModerationPending().then(setModeration).catch(err => console.error('Failed to load moderation pending', err))
    getPendingGroupInvites().then(setGroupInvites).catch(err => console.error('Failed to load group invites', err))
    getFriends().then(setFriends).catch(() => {})
    getPendingRequests().then(setFriendRequests).catch(() => {})
    getGroupMessagesSummary().then(setMessagesSummary).catch(() => {})
    getGroupMessages(20).then(setMessages).catch(() => {})
    getMyGroupsReadingGoals().then(setGroupGoals).catch(() => {})
  }, [reloadKey])

  // Uma tela interna aberta (um grupo ou Amigos) toma o lugar da lista no
  // celular — cada uma tem o seu cabeçalho, como a raiz.
  const detailOpen = !!openGroupId || friendsOpen

  const openGroup = myGroups.find(g => g.groupId === openGroupId) ?? null

  // Abrir um grupo marca as mensagens dele como lidas — ao entrar e de novo
  // ao sair (o que chegou durante a visita também foi visto). Depois, o
  // selo da linha, o cartão de novidades e o da aba se atualizam.
  useEffect(() => {
    if (!openGroupId) return
    const id = openGroupId
    const refresh = () => {
      getGroupMessagesSummary().then(setMessagesSummary).catch(() => {})
      getModerationPending().then(setModeration).catch(() => {})
      onSocialChange?.()
    }
    markGroupRead(id).then(refresh)
    return () => { markGroupRead(id).then(refresh) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openGroupId])

  // Chegando de 33b ("Ver" num item de mensagem/pedido de amizade) — abre
  // direto no grupo certo ou em Adicionar amigos, mesmo padrão de
  // browseJumpTarget em JourneyScreen.jsx/App.jsx. Só roda quando o alvo
  // muda de verdade (App.jsx zera pra null depois de consumido).
  useEffect(() => {
    if (!entryTarget) return
    if (entryTarget.type === 'group') {
      setFriendsOpen(false)
      // Entrou no grupo agora há pouco (outro aparelho, pedido aceito): a
      // lista daqui ainda não o tem. Busca de novo antes de dizer que não há.
      if (loaded && !myGroups.some(g => g.groupId === entryTarget.groupId)) { setLoaded(false); setReloadKey(k => k + 1) }
      openGroupAt(entryTarget.groupId, entryTarget.view)
    }
    else if (entryTarget.type === 'friends') setFriendsOpen(true)
    onEntryTargetConsumed?.()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entryTarget])

  async function handleCreateGroup(name) {
    const created = await createGroup(name)
    setCreateSheetOpen(false)
    // Recarrega a lista antes de abrir: sem o grupo novo nela, a tela
    // mostraria "grupo indisponível" por um instante.
    await loadMyGroups().then(setMyGroups).catch(() => setLoaded(false))
    reload()
    openGroupAt(created.groupId)
  }

  // "Esperando você": responder a um convite de plano do grupo, a um
  // convite para entrar num grupo ou a um pedido de amizade. O convite de
  // plano é diferente do de membro: a pessoa já é do grupo, só decide se
  // troca a leitura de hoje pelo plano que o moderador enviou (ver
  // App.jsx/respondToGroupPlanInvite — nunca troca sem essa decisão).
  async function answerWaiting(item, accept) {
    if (item.kind === 'plan') await onRespondGroupPlanInvite?.(item.ref, accept)
    else if (item.kind === 'group') {
      await respondToGroupInvite(item.ref, accept)
      if (accept) logActivity('joined_group', { groupName: item.title }).catch(err => console.error('Failed to log activity', err))
    } else await respondToFriendRequest(item.ref, accept)
    reload()
  }

  // Entrar num grupo pelo código de convite — não entra na hora: cria um
  // pedido que um moderador do grupo aprova depois. Devolve o nome do grupo.
  async function joinWithCode(code) {
    const { name } = await redeemGroupInviteCode(code)
    reload()
    return name
  }

  return (
    <div className="master-detail">
      {/* Master: a tela inicial da Comunidade (ComunidadeRaiz.jsx). */}
      <div className={`master-pane${detailOpen ? ' hide-on-mobile' : ''}`} style={{ overflowY: 'auto', WebkitOverflowScrolling: 'touch', height: '100%', background: 'var(--bento-bg)' }}>
        <ComunidadeRaiz
          session={session} authUser={authUser} avatarUrl={avatarUrl} onAvatarChange={onAvatarChange}
          loaded={loaded} loadFailed={loadFailed} onRetry={reload} groups={myGroups} memberCounts={memberCounts} goalLabels={goalLabels} messagesSummary={messagesSummary} messages={messages}
          planInvites={pendingGroupPlanInvites} groupInvites={groupInvites} friendRequests={friendRequests} moderation={moderation} friends={friends}
          onOpenModeration={item => (item.kind === 'reports' ? onOpenGroupAdmin?.(item.ref) : openGroupAt(item.ref, 'people'))}
          onOpenMessages={() => onOpenMessages?.()} onOpenProfile={() => onOpenProfile?.()} onOpenGroup={id => openGroupAt(id)} onOpenFriends={() => setFriendsOpen(true)}
          onCreateGroup={() => setCreateSheetOpen(true)} onJoinWithCode={joinWithCode} onAnswer={answerWaiting}
        />
      </div>

      {/* Detail: grupo selecionado (5d) ou Adicionar amigos (24c) */}
      <div className={`detail-pane${!detailOpen ? ' hide-on-mobile' : ''}`}>
        {friendsOpen ? (
          <AddFriendsScreen session={session} authUser={authUser} onBack={() => setFriendsOpen(false)} onChange={reload} />
        ) : openGroup ? (
          <GroupDetailView
            key={`${openGroupId}:${openGroupView}:${openCount}:${session.groupPrefsVersion ?? 0}`}
            initialView={openGroupView}
            groupId={openGroupId}
            groupName={openGroup.name}
            lang={lang}
            authUser={authUser}
            hasAI={session.hasAI}
            onOpenGroupRoom={onOpenGroupRoom}
            onOpenStudy={(study, view) => onOpenGroupStudy?.(openGroupId, study, view)}
            onOpenPanel={onOpenGroupAdmin ? () => onOpenGroupAdmin(openGroupId, { back: true }) : undefined}
            onOpenBiblePassage={onOpenBiblePassage}
            groupSchedule={session.groupReading?.groupId === openGroupId ? session.groupSchedule : null}
            readingWithThisGroup={takesPart(session.groupReading, openGroupId)}
            readingWithOther={!!session.groupReading && !takesPart(session.groupReading, openGroupId)}
            otherRunning={!!session.groupReading && !session.groupReading.waiting}
            onReadPlan={session.groupPlanGoal?.groupId === openGroupId && !session.readingAltPlanActive ? onReadPlan : undefined}
            onOpenAdjustPlan={onOpenAdjustPlan}
            onChooseGroupReading={onChooseGroupReading}
            groupProgress={groupGoalProgress ? (groupGoalProgress[openGroupId] ?? NO_KEYS) : null} onMarkGroupReading={onMarkGroupReading} onUnmarkGroupReading={onUnmarkGroupReading} readingDays={readingDays} planReadingDone={!!session.readingDoneToday} joinedKey={joinedDateKey(openGroup.joinedAt)}
            onGroupGoalChanged={() => { setReloadKey(k => k + 1); onGroupGoalChanged?.() }}
            onBack={() => setOpenGroupId(null)}
            onLeft={() => { setOpenGroupId(null); reload() }}
          />
        ) : openGroupId && !loaded ? (
          <div style={styles.gScreen} data-comunidade={loadFailed ? 'grupo-erro' : 'grupo-carregando'}>
            <Cabecalho lang={lang} title={t('community.title', undefined, lang)} onBack={() => setOpenGroupId(null)} />
            {loadFailed ? (
              <div style={styles.gCenter} role="alert">
                <p style={styles.gCenterText}>{t('community.groupLoadError', undefined, lang)}</p>
                <button type="button" style={styles.gRetry} onClick={reload}>{t('community.retry', undefined, lang)}</button>
              </div>
            ) : (
              <div aria-hidden="true" style={styles.gBody}>
                {[236, 216, 150].map(h => <div key={h} className="rb-context-skeleton" style={{ height: h, flexShrink: 0, borderRadius: 24, background: 'var(--bento-line)' }} />)}
              </div>
            )}
          </div>
        ) : (
          // Grupo que não está mais na lista (removida, notificação antiga),
          // com a lista já carregada: no celular esta tela ocupa tudo — precisa
          // de um jeito de voltar.
          <GroupsEmptyState lang={lang} onBack={openGroupId ? () => setOpenGroupId(null) : null} />
        )}
      </div>

      {createSheetOpen && (
        <CreateGroupSheet lang={lang} onClose={() => setCreateSheetOpen(false)} onCreate={handleCreateGroup} />
      )}
    </div>
  )
}

function GroupsEmptyState({ lang, onBack = null }) {
  // No laptop o painel vazio ganha um contorno: sem ele, metade da janela
  // ficava só com um texto solto no meio.
  const wide = useIsWide()
  return (
    <div style={{ height: '100%', ...(wide ? emptyPanelWide : null), display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 24, textAlign: 'center', position: 'relative' }}>
      {onBack && (
        <button type="button" onClick={onBack} aria-label={t('a11y.goBack', undefined, lang)} data-voltar=""
          style={{ position: 'absolute', top: 'calc(env(safe-area-inset-top, 0px) + 14px)', left: 16, width: 40, height: 40, borderRadius: 12, border: 'none', background: 'var(--bento-card, #fff)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
          <AppIcon name="ChevronLeft" size={20} color="var(--bento-t2)" />
        </button>
      )}
      <AppIcon name="Users" size={30} color="var(--bento-t4)" />
      <p style={{ fontFamily: 'var(--font-bento)', fontSize: 13, fontWeight: 700, color: 'var(--bento-t3)' }}>{t(onBack ? 'groups.groupGoneTitle' : 'groups.emptyStateTitle', undefined, lang)}</p>
      <p style={{ fontFamily: 'var(--font-bento)', fontSize: 12.5, fontWeight: 500, color: 'var(--bento-t4)', maxWidth: 260 }}>{t(onBack ? 'groups.groupGoneSub' : 'groups.emptyStateSub', undefined, lang)}</p>
    </div>
  )
}

/* ── Um grupo: a tela do grupo e as partes dele ── */
// Abrir um grupo cai na tela do grupo (GrupoInicio.jsx); Oração, Conversa,
// Desafio e Pessoas abrem a partir dos quadros dela. Sair do grupo passa
// por uma folha de confirmação — e, para a única moderadora, por escolher
// quem assume (ver leavePlan em comunidadeMath.js).
function GroupDetailView({ initialView = 'home', groupId, groupName, lang, authUser, hasAI, onOpenGroupRoom, onOpenStudy, onOpenPanel, onOpenBiblePassage, groupSchedule = null, readingWithThisGroup = false, readingWithOther = false, otherRunning = false, onReadPlan, onOpenAdjustPlan, onGroupGoalChanged, onChooseGroupReading, groupProgress = null, onMarkGroupReading, onUnmarkGroupReading, readingDays = null, planReadingDone = false, joinedKey = null, onBack, onLeft }) {
  const L = (k, vars) => t(`community.${k}`, vars, lang)
  // 'home' | 'challenge' | 'newChallenge' (o desafio, com o formulário aberto) | 'prayer' | 'writePrayer' | 'talk' | 'activities' | 'studies' | 'people' | 'invite' | 'leaveModerator'
  const [view, setView] = useState(initialView)
  const [detail, setDetail] = useState(null)
  const [detailLoadError, setDetailLoadError] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  // A confirmação aberta: { kind: 'leave' | 'delete' | 'hand', member? }.
  const [confirming, setConfirming] = useState(null)

  function reload() { setReloadKey(k => k + 1) }

  // A meta de leitura do grupo (undefined enquanto carrega, null sem
  // meta): é ela que a tela do grupo mostra como "leitura do grupo" —
  // nunca a leitura individual de quem abriu.
  const [goal, setGoal] = useState(undefined)
  // Falha de rede não é "sem desafio": `goal` fica como estava.
  const [goalFailed, setGoalFailed] = useState(false)
  useEffect(() => {
    let alive = true
    getGroupReadingGoal(groupId).then(found => { if (alive) { setGoal(found ?? null); setGoalFailed(false) } }).catch(err => { console.error('[grupo] meta', err); if (alive) setGoalFailed(true) })
    return () => { alive = false }
  }, [groupId, reloadKey, view])
  // "Ler com o grupo": a pessoa escolheu que a leitura do grupo seja a dela.
  const readTogether = onChooseGroupReading ? chosen => onChooseGroupReading(groupId, chosen) : undefined
  // O desafio acabou (ou ela leu tudo): o plano de antes volta.
  const leaveReading = onChooseGroupReading ? () => onChooseGroupReading(null) : undefined

  useEffect(() => {
    setDetailLoadError(false)
    // Grupo que não existe mais (ou falha de rede): a tela avisa e deixa
    // tentar de novo — nunca fica em branco.
    getGroupDetail(groupId).then(found => { if (found) setDetail(found); else setDetailLoadError(true) }).catch(err => {
      console.error('Failed to load group detail', err)
      // Uma atualização de fundo que falha não derruba a tela aberta (a
      // nota que a pessoa estava escrevendo se perdia).
      setDetail(prev => { if (!prev) setDetailLoadError(true); return prev })
    })
  }, [groupId, reloadKey])
  // Quem entra, sai ou é removido aparece sem sair e entrar no grupo.
  useAtualizarSozinho(reload, { intervalMs: 60000 })

  const myMembership = detail?.members.find(m => m.userId === authUser?.id)
  const isModerator = myMembership?.role === 'moderator'
  const otherMembers = (detail?.members ?? []).filter(m => m.userId !== authUser?.id)
  // Para quem modera: quantos pediram para entrar pelo código e esperam
  // resposta (o quadro Pessoas avisa; a resposta é na tela Pessoas).
  const [joinRequests, setJoinRequests] = useState(0)
  useEffect(() => {
    if (!isModerator) { setJoinRequests(0); return }
    getPendingJoinRequests(groupId).then(list => setJoinRequests(list.length)).catch(() => {})
  }, [groupId, isModerator, reloadKey, view])

  // Quem sai sendo a única moderadora escolhe outra pessoa pra assumir, ou
  // apaga o grupo — nunca deixa o grupo sem moderador. Sem mais ninguém no
  // grupo, sair é apagar.
  function startLeaving() {
    const plan = leavePlan(detail.members, authUser?.id)
    if (plan === 'pickModerator') setView('leaveModerator')
    else setConfirming({ kind: plan === 'deleteGroup' ? 'delete' : 'leave' })
  }

  async function confirmLeaving() {
    if (confirming.kind === 'leave') await leaveGroup(groupId)
    else if (confirming.kind === 'delete') await deleteGroup(groupId)
    else await leaveGroupWithNewModerator(groupId, confirming.member.userId)
    onLeft()
  }

  const confirmation = confirming && (
    <FolhaDeConfirmacao
      lang={lang} onClose={() => setConfirming(null)} onConfirm={confirmLeaving}
      title={confirming.kind === 'leave' ? L('leaveTitle', { group: groupName }) : confirming.kind === 'delete' ? L('deleteTitle', { group: groupName }) : L('handTitle', { name: confirming.member.name })}
      text={confirming.kind === 'leave' ? L('leaveText') : confirming.kind === 'delete' ? L(otherMembers.length === 0 ? 'deleteSoloText' : 'deleteText') : L('handText', { name: confirming.member.name })}
      keeps={confirming.kind === 'delete' ? null : L('leaveKeeps')}
      confirmLabel={L(confirming.kind === 'leave' ? 'leaveConfirm' : confirming.kind === 'delete' ? 'deleteConfirm' : 'handConfirm')}
      cancelLabel={L(confirming.kind === 'leave' ? 'leaveCancel' : confirming.kind === 'delete' ? 'deleteCancel' : 'handCancel')}
    />
  )

  if (detailLoadError) {
    return (
      <div style={styles.gScreen} data-comunidade="grupo-erro">
        <Cabecalho lang={lang} title={groupName} onBack={onBack} />
        <div style={styles.gCenter}>
          <p style={styles.gCenterText}>{L('groupLoadError')}</p>
          <button type="button" style={styles.gRetry} onClick={reload}>{L('retry')}</button>
        </div>
      </div>
    )
  }

  if (!detail) {
    return (
      <div style={styles.gScreen} data-comunidade="grupo-carregando">
        <Cabecalho lang={lang} title={groupName} onBack={onBack} />
        <div aria-hidden="true" style={styles.gBody}>
          {[236, 216, 150].map(h => <div key={h} className="rb-context-skeleton" style={{ height: h, flexShrink: 0, borderRadius: 24, background: 'var(--bento-line)' }} />)}
        </div>
      </div>
    )
  }

  if (view === 'leaveModerator') {
    return (
      <div style={styles.gScreen} data-comunidade="escolher-moderador">
        <Cabecalho lang={lang} title={L('pickTitle')} sub={L('pickSub')} onBack={() => setView('home')} />
        <div style={styles.gBody}>
          <p style={styles.gIntro}>{L('pickIntro')}</p>
          <div style={styles.gListCard}>
            {otherMembers.map((m, i) => (
              <button key={m.userId} type="button" style={{ ...styles.gRow, ...(i === otherMembers.length - 1 ? { borderBottom: 'none' } : null) }} onClick={() => setConfirming({ kind: 'hand', member: m })}>
                <span aria-hidden="true" style={styles.gAvatar}>{avatarInitialsOf(m.name).slice(0, 1)}</span>
                <span style={styles.gRowName}>{m.name}</span>
                <AppIcon name="ChevronRight" size={15} strokeWidth={2.4} color="var(--bento-t2)" />
              </button>
            ))}
          </div>
          <button type="button" style={styles.gTextBtn} onClick={() => setConfirming({ kind: 'delete' })}>{L('pickDelete')}</button>
        </div>
        {confirmation}
      </div>
    )
  }

  if (view === 'home') {
    return (
      <>
        <GrupoInicio
          lang={lang} groupId={groupId} groupName={groupName}
          members={detail.members} pinnedNotice={detail.pinnedNotice} description={detail.description}
          onOpenStudy={study => onOpenStudy(study, 'home')} onOpenPanel={onOpenPanel}
          goal={goal} isModerator={isModerator} readingWithThisGroup={readingWithThisGroup} groupSchedule={groupSchedule} groupProgress={groupProgress} planDays={readingDays} planReadingDone={planReadingDone} onReadTogether={readTogether} onOpenBible={onOpenBiblePassage} onReadPlan={onReadPlan} onAdjustDays={onOpenAdjustPlan} readingWithOther={readingWithOther} otherRunning={otherRunning}
          goalFailed={goalFailed} onRetryGoal={reload} onLeaveReading={leaveReading}
          myUserId={authUser?.id} chapterCounts={BOOK_CHAPTER_COUNTS} joinRequests={joinRequests}
          onBack={onBack}
          onInvite={() => setView('invite')}
          onOpen={setView}
          onWrite={part => setView(part === 'prayer' ? 'writePrayer' : 'talk')}
          onOpenRoom={target => onOpenGroupRoom?.(target)}
          onLeave={startLeaving}
        />
        {confirmation}
      </>
    )
  }

  const back = () => setView('home')
  const common = { lang, groupId, groupName, myUserId: authUser?.id, isModerator, onBack: back }
  if (view === 'challenge' || view === 'newChallenge') return <GrupoDesafio {...common} startNew={view === 'newChallenge'} onLeaveReading={leaveReading} groupProgress={groupProgress} onMarkRead={onMarkGroupReading ? keys => onMarkGroupReading(groupId, keys) : undefined} onUnmarkRead={onUnmarkGroupReading ? keys => onUnmarkGroupReading(groupId, keys) : undefined} planDays={readingDays} planReadingDone={planReadingDone} joinedKey={joinedKey} chapterCounts={BOOK_CHAPTER_COUNTS} blocks={ALL_BLOCKS_WITH_BOOKS} onOpenBible={onOpenBiblePassage} groupSchedule={groupSchedule} readingWithThisGroup={readingWithThisGroup} onReadTogether={readTogether ?? onOpenAdjustPlan} onGoalChanged={() => { setGoal(undefined); onGroupGoalChanged?.() }} />
  if (view === 'activities') return <GrupoDesafiosVariados {...common} onOpenBible={onOpenBiblePassage} />
  if (view === 'studies') return <GrupoEstudos {...common} onOpenStudy={study => onOpenStudy(study, 'studies')} />
  if (view === 'talk') return <GrupoConversa {...common} members={detail.members} pinnedNotice={detail.pinnedNotice} onMembersChange={reload} />
  if (view === 'people' || view === 'invite') return <GrupoPessoas {...common} members={detail.members} createdBy={detail.createdBy} focusInvite={view === 'invite'} onChange={reload} />
  return <GrupoOracao {...common} authUser={authUser} hasAI={hasAI} startWriting={view === 'writePrayer'} />
}

const styles = {
  // Telas de dentro do grupo (erro, carregando, escolher quem assume a
  // moderação).
  gScreen: { height: '100%', display: 'flex', flexDirection: 'column', background: 'var(--bento-bg)' },
  gBody: { flex: 1, minHeight: 0, overflowY: 'auto', WebkitOverflowScrolling: 'touch', padding: '16px 20px calc(var(--nav-height) + 22px)', display: 'flex', flexDirection: 'column', gap: 10 },
  gCenter: { flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24 },
  gCenterText: { fontFamily: 'var(--font-bento)', fontSize: 13.5, fontWeight: 500, lineHeight: 1.45, color: 'var(--bento-t2)', textAlign: 'center', margin: 0 },
  gRetry: { height: 46, padding: '0 22px', border: 'none', borderRadius: 15, background: 'var(--bento-ink)', fontFamily: 'var(--font-bento)', fontSize: 13.5, fontWeight: 800, color: '#fff', cursor: 'pointer' },
  gIntro: { fontFamily: 'var(--font-bento)', fontSize: 13.5, fontWeight: 500, lineHeight: 1.5, color: 'var(--bento-quote-ink)', margin: '0 2px 4px' },
  gListCard: { borderRadius: 24, background: 'var(--bento-card)', padding: '4px 18px' },
  gRow: { width: '100%', minHeight: 60, borderTop: 'none', borderLeft: 'none', borderRight: 'none', borderBottom: '1px solid var(--bento-line)', background: 'none', padding: '10px 0', display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left', cursor: 'pointer' },
  gAvatar: { width: 38, height: 38, flexShrink: 0, borderRadius: 99, background: 'var(--bento-sand)', fontFamily: 'var(--font-bento)', fontSize: 13, fontWeight: 800, color: 'var(--bento-ink)', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  gRowName: { flex: 1, minWidth: 0, fontFamily: 'var(--font-bento)', fontSize: 14, fontWeight: 800, color: 'var(--bento-ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  gTextBtn: { height: 48, flexShrink: 0, border: 'none', background: 'none', fontFamily: 'var(--font-bento)', fontSize: 13.5, fontWeight: 700, color: 'var(--bento-now-text)', cursor: 'pointer' },
}

const emptyPanelWide = { boxSizing: 'border-box', height: 'calc(100% - 68px)', margin: '36px 36px 32px 8px', borderRadius: 28, border: '1.5px dashed var(--bento-t5)' }
