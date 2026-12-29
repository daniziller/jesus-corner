// comunidadeMath.js — as contas da aba Comunidade (redesenho de 2026-11:
// raiz com perfil, novidades, "esperando você", grupos e amigos). Pura, sem
// I/O — testes em scripts/test-comunidade.mjs. Quem busca os dados é
// GroupsScreen.jsx; quem desenha, src/components/comunidade/*.
//
// Os textos saem como { key, vars } (chaves de community.* em
// translations.js), pra tela traduzir — aqui só se decide QUAL frase.

// "1 pessoa" / "12 pessoas", "1 grupo" / "3 grupos"…: a chave certa pro
// número. `base` é o começo da chave (community.peopleOne/peopleMany).
export function plural(base, n) {
  return { key: `${base}${n === 1 ? 'One' : 'Many'}`, vars: { n } }
}

// ── Perfil ──────────────────────────────────────────────────────────────

// Mês (1–12) e ano do primeiro dia registrado na rotina — "Desde março".
// null se a pessoa ainda não tem nenhum dia.
export function sinceMonth(dailyRoutine) {
  const earliest = Object.keys(dailyRoutine ?? {}).filter(k => /^\d{4}-\d{2}-\d{2}$/.test(k)).sort()[0]
  if (!earliest) return null
  const [year, month] = earliest.split('-').map(Number)
  return { year, month }
}

// Os quatro números do cartão de perfil, na ordem em que aparecem. O
// percentual da Bíblia vai com uma casa (4,2), como no resto do app.
export function profileStats({ groups, friends, weeksInGoal, biblePercent }) {
  return [
    { id: 'groups', value: groups, label: plural('community.statGroups', groups).key },
    { id: 'friends', value: friends, label: plural('community.statFriends', friends).key },
    { id: 'weeks', value: weeksInGoal ?? 0, label: plural('community.statWeeks', weeksInGoal ?? 0).key },
    { id: 'bible', value: Math.round((biblePercent ?? 0) * 10) / 10, percent: true, label: 'community.statBible' },
  ]
}

// ── Foto de perfil ──────────────────────────────────────────────────────

export const AVATAR_SIZE = 512
export const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp']

// O recorte quadrado do meio da foto e o tamanho em que ela é guardada
// (nunca maior que a original — foto pequena não é esticada).
export function avatarCrop(width, height, max = AVATAR_SIZE) {
  const side = Math.min(width, height)
  return { sx: Math.round((width - side) / 2), sy: Math.round((height - side) / 2), side, size: Math.min(side, max) }
}

// ── Novidades ───────────────────────────────────────────────────────────

// O cartão de novidades: quantas mensagens novas, em quantos grupos, e um
// trecho da mais recente que dá pra mostrar (sala trancada e mensagem sem
// texto não entram no trecho). null sem nada novo.
// `summary`: [{ groupId, unreadCount }] · `messages`: da mais nova pra mais
// antiga, [{ isRead, locked, body, authorName, groupName, kind,
// contextBook, contextChapter }].
export function newsCard(summary, messages) {
  const withNew = (summary ?? []).filter(s => s.unreadCount > 0)
  const unread = withNew.reduce((sum, s) => sum + s.unreadCount, 0)
  if (unread === 0) return null
  const latest = (messages ?? []).find(m => !m.isRead && !m.locked && (m.body ?? '').trim())
  return {
    unread,
    groups: withNew.length,
    preview: latest ? { author: latest.authorName ?? null, group: latest.groupName, kind: latest.kind, book: latest.contextBook ?? null, chapter: latest.contextChapter ?? null, body: latest.body.trim() } : null,
  }
}

// ── Esperando você ──────────────────────────────────────────────────────

// Tudo o que pede uma resposta da pessoa, numa lista só: convites de plano
// do grupo, convites para entrar num grupo e pedidos de amizade — nessa
// ordem (o que mexe na leitura de hoje vem primeiro). Depois, para quem
// modera, os pedidos de entrada e as denúncias de cada grupo (`moderation`,
// de moderationPending): esses abrem a tela onde se responde (`open`), em
// vez de aceitar ou recusar ali mesmo.
export function waitingItems({ planInvites, groupInvites, friendRequests, moderation }) {
  return [
    ...(planInvites ?? []).map(inv => ({ kind: 'plan', id: `plan:${inv.planId}`, ref: inv.planId, title: inv.book, titleEn: inv.bookEn ?? inv.book, sub: { key: 'community.waitingPlan', vars: { group: inv.groupName } } })),
    ...(groupInvites ?? []).map(inv => ({ kind: 'group', id: `group:${inv.groupId}`, ref: inv.groupId, title: inv.groupName, sub: { key: 'community.waitingGroup', vars: { name: inv.invitedByName } } })),
    ...(friendRequests ?? []).map(req => ({ kind: 'friend', id: `friend:${req.friendshipId}`, ref: req.friendshipId, title: req.name, avatarUrl: req.avatarUrl ?? null, sub: { key: 'community.waitingFriend', vars: {} } })),
    ...(moderation ?? []).filter(g => g.joinRequests > 0).map(g => ({ kind: 'joinRequests', open: true, id: `joinRequests:${g.groupId}`, ref: g.groupId, title: g.groupName, sub: plural('community.waitingJoin', g.joinRequests) })),
    ...(moderation ?? []).filter(g => g.reports > 0).map(g => ({ kind: 'reports', open: true, id: `reports:${g.groupId}`, ref: g.groupId, title: g.groupName, sub: plural('community.waitingReport', g.reports) })),
  ]
}

// ── Meus grupos ─────────────────────────────────────────────────────────

export const GROUPS_SHOWN = 4

// A segunda linha de um grupo: "12 pessoas · Meta: Novo Testamento" — e,
// se a pessoa modera, "Você modera" no lugar da meta (cabe uma coisa só).
// `goalLabel`: o que a meta de leitura do grupo pede ("Novo Testamento"),
// já no idioma; sem meta, a linha fica só com as pessoas.
export function groupRowSub(group, memberCount, goalLabel = null) {
  const people = plural('community.people', memberCount ?? 0)
  if (group.myRole === 'moderator') return [people, { key: 'community.youModerate', vars: {} }]
  return goalLabel ? [people, { key: 'community.groupGoalLabel', vars: { goal: goalLabel } }] : [people]
}

// Os grupos da lista: os com mensagem nova primeiro (mais novas em cima),
// o resto na ordem em que vieram; `shown` corta em GROUPS_SHOWN até a
// pessoa pedir "Ver todos".
export function groupRows(groups, summary, showAll = false) {
  const unreadOf = Object.fromEntries((summary ?? []).map(s => [s.groupId, s.unreadCount]))
  const rows = (groups ?? []).map((g, index) => ({ ...g, unread: unreadOf[g.groupId] ?? 0, index }))
  rows.sort((a, b) => (b.unread > 0) - (a.unread > 0) || b.unread - a.unread || a.index - b.index)
  return { rows: showAll ? rows : rows.slice(0, GROUPS_SHOWN), hidden: Math.max(0, rows.length - GROUPS_SHOWN) }
}

// ── Meus amigos ─────────────────────────────────────────────────────────

export const FRIENDS_SHOWN = 4

// Os amigos da fileira (primeiro nome embaixo de cada um) e quantos são no
// total — pro "Ver os 5".
export function friendTiles(friends) {
  const list = friends ?? []
  return {
    tiles: list.slice(0, FRIENDS_SHOWN).map(f => ({ id: f.friendshipId, name: (f.name ?? '').trim().split(/\s+/)[0] ?? '', fullName: f.name ?? '', avatarUrl: f.avatarUrl ?? null })),
    total: list.length,
  }
}

// ── O grupo ─────────────────────────────────────────────────────────────

// A leitura de hoje da pessoa, se for um trecho com capítulo (reflexão de
// fim de livro e "escolha os textos" não abrem sala). null sem leitura.
export function todayReading(todaySession) {
  if (!todaySession || todaySession.needsThemePick || todaySession.type === 'reflection' || !todaySession.book || todaySession.chStart == null) return null
  return { book: todaySession.book, bookEn: todaySession.bookEn ?? todaySession.book, chStart: todaySession.chStart, chEnd: todaySession.chEnd ?? todaySession.chStart }
}

// "5 de 12 já leram hoje" e o quanto isso enche a barra. null sem números.
export function readingProgress(stats) {
  if (!stats || !(stats.members > 0)) return null
  const done = Math.min(stats.completed ?? 0, stats.members)
  return { done, total: stats.members, percent: Math.round((done / stats.members) * 100) }
}

// Quanto de um desafio foi lido: capítulos feitos sobre o total dos livros
// do desafio (nunca passa de 100).
export function challengePercent(done, books, chapterCounts) {
  const total = (books ?? []).reduce((sum, book) => sum + (chapterCounts[book] ?? 0), 0)
  return total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0
}

// O placar de um desafio: quem leu mais primeiro (empate: quem entrou
// antes), cada um com a posição e o percentual; `mine` é a linha da
// própria pessoa, se ela participa.
export function challengeBoard(challenge, leaderboard, chapterCounts, myUserId) {
  const total = (challenge?.books ?? []).reduce((sum, book) => sum + (chapterCounts[book] ?? 0), 0)
  // doneCount vem do banco (get_challenge_board, 0117); a lista de
  // capítulos só chega na linha da própria pessoa.
  const count = p => p.doneCount ?? (p.completedKeys ?? []).length
  const rows = [...(leaderboard ?? [])]
    .sort((a, b) => count(b) - count(a) || String(a.joinedAt ?? '').localeCompare(String(b.joinedAt ?? '')))
    .map((p, i) => ({ userId: p.userId, name: p.name, done: Math.min(count(p), total), percent: challengePercent(count(p), challenge.books, chapterCounts), position: i + 1, isMe: p.userId === myUserId }))
  return { total, rows, mine: rows.find(r => r.isMe) ?? null }
}

// O desafio criado com IA, dia a dia, para a tela Desafio: cada dia com a
// leitura e a situação ('done' feito, 'today' o de hoje, 'missed' já passou
// sem marcar, 'upcoming' ainda não chegou), o dia de hoje e quanto a pessoa
// já fez. `challenge` é o de getActiveGroupChallenge ({ startsAt:
// 'AAAA-MM-DD', days: [{ book, bookEn, chStart, chEnd, dayTitle }] });
// `completedDays`, os índices que a pessoa marcou.
export function aiChallengeView(challenge, completedDays, now = new Date()) {
  const days = challenge?.days ?? []
  if (!challenge || days.length === 0) return null
  const total = days.length
  const [y, m, d] = String(challenge.startsAt ?? '').split('-').map(Number)
  const start = new Date(y, (m || 1) - 1, d || 1)
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  // round, não floor: um dia com 23h ou 25h (horário de verão) conta um.
  const elapsed = Math.round((today.getTime() - start.getTime()) / 86400000)
  const todayIndex = elapsed >= 0 && elapsed < total ? elapsed : null
  const doneSet = new Set((completedDays ?? []).filter(i => Number.isInteger(i) && i >= 0 && i < total))
  const rows = days.map((day, index) => ({
    index, book: day.book, bookEn: day.bookEn ?? null, chStart: day.chStart, chEnd: day.chEnd ?? day.chStart, title: day.dayTitle ?? null,
    status: doneSet.has(index) ? 'done' : index === todayIndex ? 'today' : index < elapsed ? 'missed' : 'upcoming',
  }))
  return {
    total, todayIndex, done: doneSet.size, percent: Math.round((doneSet.size / total) * 100),
    today: todayIndex === null ? null : rows[todayIndex], rows,
  }
}

// "João 3" / "João 3-4" de um dia do desafio com IA, no idioma do app.
export function aiChallengeDayRef(day, lang = 'pt') {
  const book = lang === 'en' ? (day.bookEn ?? day.book) : day.book
  return `${book} ${day.chStart === day.chEnd ? day.chStart : `${day.chStart}-${day.chEnd}`}`
}

// Os quatro quadros da tela do grupo: Oração, Conversa, Desafio e Pessoas
// — o número grande e a linha de apoio de cada um. `value` nulo = sem
// número (nenhum desafio em andamento).
export function groupTiles({ prayers, comments, pinnedNotice, challenge, myPercent, members, otherChallengeTitle = null, joinRequests = 0, goal = null, studies = null, activities = null, isModerator = false }) {
  const open = (prayers ?? []).filter(p => p.status !== 'closed').length
  const talk = (comments ?? []).length
  const moderators = (members ?? []).filter(m => m.role === 'moderator').length
  // Os estudos sugeridos (null: ainda carregando, ou o banco não tem a
  // 0130 — sem quadro). Para quem modera, sugestão de membro vem antes.
  const suggested = (studies ?? []).filter(st => st.status === 'published').length
  const waiting = isModerator ? (studies ?? []).filter(st => st.status === 'pending').length : 0
  const studiesTile = studies === null ? [] : [{
    id: 'studies', value: suggested,
    sub: waiting > 0 ? plural('community.tileStudiesPending', waiting) : suggested === 0 ? { key: 'community.tileStudiesNone', vars: {} } : plural('community.tileStudies', suggested),
  }]
  // Os desafios variados: `activities` é { open, pending } em número (null:
  // carregando, ou o banco não tem a 0131 — sem quadro).
  const toApprove = isModerator ? activities?.pending ?? 0 : 0
  const activitiesTile = !activities ? [] : [{
    id: 'activities', value: activities.open,
    sub: toApprove > 0 ? plural('community.tileStudiesPending', toApprove) : activities.open === 0 ? { key: 'community.tileActivitiesNone', vars: {} } : plural('community.tileActivities', activities.open),
  }]
  return [
    { id: 'prayer', value: open, sub: plural('community.tilePrayer', open) },
    { id: 'talk', value: talk, sub: (pinnedNotice ?? '').trim() ? { key: `community.tileTalkPinned${talk === 1 ? 'One' : 'Many'}`, vars: { n: talk } } : plural('community.tileTalk', talk) },
    // O desafio do grupo é a leitura que a moderação define: com ela, o
    // quadro mostra o quanto a pessoa já leu dela (`goal`: { percent, name }).
    goal
      ? { id: 'challenge', value: goal.percent ?? 0, percent: true, sub: { key: 'community.tileChallengeName', vars: { name: goal.name } } }
      : challenge
      ? { id: 'challenge', value: myPercent ?? 0, percent: true, sub: { key: 'community.tileChallengeName', vars: { name: challenge.name || challenge.books.join(', ') } } }
      // Desafio criado com IA em andamento: sem percentual aqui (as
      // leituras ficam no Hoje), mas o quadro diz qual é.
      : otherChallengeTitle
        ? { id: 'challenge', value: null, sub: { key: 'community.tileChallengeName', vars: { name: otherChallengeTitle } } }
        : { id: 'challenge', value: null, sub: { key: 'community.tileChallengeNone', vars: {} } },
    // Para quem modera, pedido de entrada esperando resposta vem antes.
    ...activitiesTile,
    ...studiesTile,
    { id: 'people', value: (members ?? []).length, sub: joinRequests > 0 ? plural('community.tileRequests', joinRequests) : plural('community.tilePeople', moderators) },
  ]
}

// Sair do grupo: quem não é a única moderadora só sai; a única moderadora
// escolhe quem assume — e, se não há mais ninguém no grupo, sair é apagar.
export function leavePlan(members, myUserId) {
  const me = (members ?? []).find(m => m.userId === myUserId)
  const others = (members ?? []).filter(m => m.userId !== myUserId)
  if (me?.role !== 'moderator' || others.some(m => m.role === 'moderator')) return 'leave'
  return others.length === 0 ? 'deleteGroup' : 'pickModerator'
}

// ── Desafio do grupo ────────────────────────────────────────────────────

const DAY_MS = 24 * 60 * 60 * 1000

// Quantos dias faltam pro desafio acabar (0 = termina hoje).
export function daysLeft(endsAt, now = new Date()) {
  return Math.max(0, Math.ceil((new Date(endsAt).getTime() - now.getTime()) / DAY_MS) - 1)
}

// O próximo capítulo a ler num desafio: o primeiro, na ordem dos livros do
// desafio, que a pessoa ainda não leu nele. null com tudo lido.
export function nextChallengeChapter(challenge, myKeys, chapterCounts) {
  const read = new Set(myKeys ?? [])
  for (const book of challenge.books) {
    for (let ch = 1; ch <= (chapterCounts[book] ?? 0); ch++) if (!read.has(`${book}:${ch}`)) return { book, chapter: ch }
  }
  return null
}

// Um desafio que já acabou, numa linha: quantos participaram e quantos
// leram tudo.
export function pastChallengeSummary(challenge, leaderboard, chapterCounts) {
  const board = challengeBoard(challenge, leaderboard, chapterCounts, null)
  return { participants: board.rows.length, finished: board.rows.filter(r => r.percent === 100).length }
}

export const CHALLENGE_DURATIONS = [{ id: '7d', days: 7 }, { id: '14d', days: 14 }, { id: '30d', days: 30 }]

// O que falta pra propor um desafio (a chave da frase), ou null se está
// tudo preenchido.
// `todayKey` (AAAA-MM-DD do aparelho): a data escolhida não pode já ter
// passado — o desafio vai até o fim desse dia, então hoje ainda vale.
export function challengeFormError({ name, books, duration, customDate, todayKey = null }) {
  if (!(name ?? '').trim()) return 'community.challengeNeedsName'
  if (!books || books.length === 0) return 'community.challengeNeedsBook'
  if (duration === 'custom' && !customDate) return 'community.challengeNeedsDate'
  if (duration === 'custom' && todayKey && customDate < todayKey) return 'community.challengePastDate'
  return null
}

// Quando o desafio termina: no FIM do dia daqui a N dias, ou no FIM do dia
// escolhido, no fuso de quem propõe (`new Date('AAAA-MM-DD')` é meia-noite
// UTC — um desafio "até 30/10" acabava às 21h de 29/10 no Brasil). Os
// prontos também vão até 23:59: com "agora + N×24h" o último dia acabava
// na hora em que foi criado, e daysLeft dizia "falta 1 dia" de manhã e
// "termina hoje" à tarde do mesmo dia.
export function challengeEnd({ duration, customDate }, now = new Date()) {
  if (duration === 'custom') {
    const [y, m, d] = customDate.split('-').map(Number)
    return new Date(y, m - 1, d, 23, 59, 59, 999).toISOString()
  }
  const preset = CHALLENGE_DURATIONS.find(p => p.id === duration) ?? CHALLENGE_DURATIONS[0]
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + preset.days, 23, 59, 59, 999).toISOString()
}

// ── Pedidos de oração do grupo ──────────────────────────────────────────

// Os pedidos do grupo em duas listas: os abertos (como vieram, mais novos
// primeiro) e os encerrados.
export function prayerLists(requests) {
  const list = requests ?? []
  return { open: list.filter(r => r.status !== 'closed'), closed: list.filter(r => r.status === 'closed') }
}

// "Orei por isso" num pedido da lista: marca o dia e, só na primeira vez
// desta pessoa neste pedido, soma uma pessoa. `undo` desfaz exatamente
// isso (quando a gravação falha).
export function markPrayed(requests, id) {
  const target = requests.find(r => r.id === id)
  if (!target || target.isMine || target.prayingByMe) return { requests, undo: list => list }
  const first = !target.prayedEver
  return {
    requests: requests.map(r => (r.id === id ? { ...r, prayingByMe: true, prayedEver: true, prayCount: first ? r.prayCount + 1 : r.prayCount } : r)),
    undo: list => list.map(r => (r.id === id ? { ...r, prayingByMe: false, prayedEver: !first, prayCount: first ? Math.max(0, r.prayCount - 1) : r.prayCount } : r)),
  }
}

// ── Conversa do grupo ───────────────────────────────────────────────────

export const MAX_PINNED = 3

// Os recados em duas listas: os fixados (na ordem em que foram fixados) e
// os demais, do mais novo pro mais antigo.
export function talkLists(comments) {
  const list = comments ?? []
  return {
    pinned: list.filter(c => c.pinned).sort((a, b) => String(a.pinnedAt ?? '').localeCompare(String(b.pinnedAt ?? ''))),
    regular: list.filter(c => !c.pinned).sort((a, b) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? ''))),
  }
}

// O que a pessoa pode fazer com um recado, na ordem do menu: moderador
// fixa (até MAX_PINNED) e desafixa; autor e moderador apagam; os outros
// denunciam.
// `removableIds`: quem o moderador pode tirar do grupo (membros comuns que
// ainda estão nele — ver removableMemberIds). Sem a lista, a opção não
// aparece.
export function commentActions(comment, { myUserId, isModerator, pinnedCount, removableIds }) {
  const mine = comment.userId === myUserId
  const known = !comment.anonymous && !!comment.userId
  return [
    ...(isModerator && comment.pinned ? ['unpin'] : []),
    ...(isModerator && !comment.pinned && pinnedCount < MAX_PINNED ? ['pin'] : []),
    ...(mine || isModerator ? ['delete'] : []),
    ...(!mine ? ['report'] : []),
    // Bloquear só quando dá para saber quem é: no recado anônimo, o app
    // não recebe o autor (e a lista de bloqueados revelaria o nome).
    ...(!mine && known ? ['block'] : []),
    // Remover e bloquear do grupo: só o moderador, e só um membro comum.
    ...(isModerator && !mine && known && removableIds?.has(comment.userId) ? ['removeFromGroup'] : []),
  ]
}

// Membros comuns de um grupo (sem moderadores, sem a própria pessoa): os
// que o moderador pode remover. Moderador sai antes pela moderação.
export function removableMemberIds(members, myUserId) {
  return new Set((members ?? []).filter(m => m.role !== 'moderator' && m.userId !== myUserId).map(m => m.userId))
}

// Quem pode trocar o papel de quem (mesma regra de set_group_member_role,
// migração 0109). Tornar moderador: qualquer moderador. Tirar a moderação
// de outra pessoa: só quem criou o grupo, enquanto ainda modera; se quem
// criou já saiu, qualquer moderador. Quem criou nunca perde a moderação
// por aqui, e o grupo nunca fica sem moderador.
export function canChangeRole(member, { members, myUserId, isModerator, createdBy }) {
  if (!isModerator || !member || member.userId === myUserId) return false
  if (member.role !== 'moderator') return true
  if (member.userId === createdBy) return false
  const list = members ?? []
  const creatorModerates = !!createdBy && list.some(m => m.userId === createdBy && m.role === 'moderator')
  if (creatorModerates && myUserId !== createdBy) return false
  return list.some(m => m.role === 'moderator' && m.userId !== member.userId)
}

// Erro da troca de papel → chave do texto (community.*).
export function roleErrorKey(message) {
  const msg = String(message ?? '')
  if (msg.includes('only_creator_demotes')) return 'demoteOnlyCreator'
  if (msg.includes('cannot_demote_creator')) return 'demoteCreator'
  if (msg.includes('last_moderator')) return 'demoteLastModerator'
  return 'actionFailed'
}

// Curtir ou descurtir um recado da lista (e o mesmo de volta, se a
// gravação falhar — é só alternar de novo).
export function toggleLike(comments, id) {
  return comments.map(c => (c.id === id ? { ...c, likedByMe: !c.likedByMe, likeCount: Math.max(0, c.likeCount + (c.likedByMe ? -1 : 1)) } : c))
}

// ── Pessoas do grupo ────────────────────────────────────────────────────

// Os amigos que ainda não estão no grupo (os que dá pra convidar).
export function invitableFriends(friends, members) {
  const inGroup = new Set((members ?? []).map(m => m.userId))
  return (friends ?? []).filter(f => !inGroup.has(f.userId))
}

// ── Amigos ──────────────────────────────────────────────────────────────

// "5 amigos · 1 pedido" — a linha de apoio do cabeçalho de Amigos.
export function friendsHeader(friends, pending) {
  return [plural('community.friendsCount', friends), ...(pending > 0 ? [plural('community.requestsCount', pending)] : [])]
}

// A linha de apoio de um amigo na lista: o bloco que ele está lendo e
// quanto da Bíblia já leu — ou "Perfil privado". `reading` vem pronto de
// quem lê o progresso ({ block, blockEn, percent }); null enquanto carrega.
export function friendLine(summary, reading) {
  if (!summary) return null
  if (!summary.isPublic || !reading) return { key: 'community.friendPrivate', vars: {} }
  return { key: 'community.friendReading', vars: { block: reading.block, blockEn: reading.blockEn, percent: reading.percent } }
}

// Quem sugerir como amigo: gente dos grupos da pessoa que ainda não é
// amiga nem tem pedido pendente — cada um uma vez só, com o primeiro
// grupo em comum, no máximo `max`.
const SUGGESTIONS_SHOWN = 6
export function friendSuggestions(groups, myUserId, friends, pending, max = SUGGESTIONS_SHOWN) {
  const skip = new Set([myUserId, ...(friends ?? []).map(f => f.userId), ...(pending ?? []).map(p => p.userId)])
  const seen = new Map()
  for (const group of groups ?? []) {
    for (const m of group.members ?? []) {
      if (!skip.has(m.userId) && !seen.has(m.userId)) seen.set(m.userId, { userId: m.userId, name: m.name, groupName: group.name })
    }
  }
  return [...seen.values()].slice(0, max)
}

// De qual grupo é quem pediu amizade (o primeiro em comum), pra linha
// "Do Grupo Semente"; null se não é de grupo nenhum da pessoa.
export function requestOrigin(request, groups) {
  return (groups ?? []).find(g => (g.members ?? []).some(m => m.userId === request.userId))?.name ?? null
}

// A busca de Amigos manda o pedido por e-mail quando o texto parece um
// e-mail; senão trata como @usuário (com ou sem o @).
export function friendSearch(text) {
  const clean = (text ?? '').trim()
  if (!clean) return null
  return clean.includes('@') && clean.includes('.') && !clean.startsWith('@') ? { by: 'email', value: clean } : { by: 'username', value: clean.replace(/^@/, '') }
}

// Lista de pessoas de um grupo grande: a busca pelo nome (sem diferenciar
// acento nem maiúscula) e só as primeiras `limit` na tela — o resto entra
// com "Ver mais". `hidden` diz quantas ficaram de fora.
export const MEMBERS_PAGE = 50
export const MEMBERS_SEARCH_FROM = 20
function foldName(text) {
  return String(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
}
export function visibleMembers(members, query = '', limit = MEMBERS_PAGE) {
  const q = foldName(query)
  const matching = q ? (members ?? []).filter(m => foldName(m.name).includes(q)) : (members ?? [])
  return { rows: matching.slice(0, limit), matching: matching.length, hidden: Math.max(0, matching.length - limit) }
}
