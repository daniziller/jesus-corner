// pedidosMath.js — a parte pura dos pedidos de oração (handoff-passos-
// pedidos-53-54, S2 e O1–O3): juntar os pedidos numa lista só, o estado do
// "orei" (hoje × outro dia, no dia do APARELHO), o que cada linha diz e a
// lista da Súplica.
//
// Privacidade (HANDOFF §0, regra 1): um pedido aqui nunca carrega quem
// orou — só quantas pessoas (`prayCount`). O nome que pode aparecer é o de
// quem PEDIU, e só num pedido de amigo que não foi publicado sem nome.
import { relativeTimeSpan } from '../prayer/prayerRequestFormat.js'
import { FAMILIES, degrauName } from '../data/achievements.js'
import { familyState, oracaoStats } from '../gamification/familiesMath.js'
import { formatInt } from '../gamification/format.js'
import { tr, trN } from '../i18n/tr.js'
import { EMPTY_TAGS, tagOf } from './tagsMath.js'

const tx = (lang, key, vars) => tr(lang, `pedidosTx.${key}`, vars)
const txN = (lang, base, n, vars) => trN(lang, `pedidosTx.${base}`, n, { n: formatInt(n, lang), ...vars })

// Os pedidos em que já orei hoje, pelas minhas próprias marcas (a única
// coisa que a conta deixa ler de group_prayer_intentions). `todayKey` é o
// dia do aparelho (utils/dateKey) — é ele que vira à meia-noite da pessoa,
// não o do servidor.
export function prayedTodayIds(intentions, todayKey) {
  const ids = new Set()
  for (const row of intentions ?? []) if (row?.prayed_date === todayKey) ids.add(row.prayer_request_id)
  return ids
}

// Junta numa lista só: os meus pedidos e os dos meus grupos (`mine`, de
// getMyPrayerRequests) e os dos meus amigos (`feed`, de
// getPrayerRequestsFeed — só entram os de escopo 'friends' de outra
// pessoa). Cada pedido ganha `origin`: 'mine' | 'group' | 'friend'.
// `intentions` nulo (não deu pra carregar) mantém o "orei hoje" que veio
// do servidor.
export function mergePedidos({ mine, feed, intentions, todayKey }) {
  const today = intentions ? prayedTodayIds(intentions, todayKey) : null
  const prayedToday = (id, fallback) => (today ? today.has(id) : !!fallback)
  const out = (mine ?? []).map(r => ({
    ...r,
    origin: r.isMine ? 'mine' : 'group',
    authorName: '',
    anonymous: false,
    prayedToday: prayedToday(r.id, r.prayedToday),
  }))
  const seen = new Set(out.map(r => r.id))
  for (const r of feed ?? []) {
    if (r.isMine || r.scope !== 'friends' || seen.has(r.id)) continue
    out.push({
      id: r.id, body: r.body, scope: r.scope, groupId: null, groupName: '', isMine: false,
      status: r.status ?? 'open', resposta: null, notaResposta: null,
      createdAt: r.createdAt, respondidoEm: null,
      prayCount: r.prayCount, diasOrados: 0, prayedEver: !!r.prayedEver, commentCount: 0,
      origin: 'friend', authorName: r.anonymous ? '' : (r.authorName ?? ''), anonymous: !!r.anonymous,
      prayedToday: prayedToday(r.id, r.prayingByMe),
    })
  }
  return out
}

// Os pedidos ativos, na ordem em que a lista veio.
export function activePedidos(list) {
  return (list ?? []).filter(r => r.status !== 'closed')
}

// A origem, em cima do pedido: "Meu" (laranja), o nome do grupo, ou — num
// pedido de amigo — o nome de quem pediu ("Anônimo" se foi publicado sem
// nome). Vira maiúscula por CSS.
export function originLabel(p, lang = 'pt') {
  if (p.origin === 'mine') return { kind: 'mine', text: tx(lang, 'mine') }
  if (p.origin === 'group') return { kind: 'group', text: p.groupName || tx(lang, 'group') }
  return { kind: 'friend', text: p.anonymous || !p.authorName ? tx(lang, 'anonymous') : p.authorName }
}

// "5 pessoas já oraram" · "1 pessoa já orou" · "Ninguém orou ainda".
export function peopleLine(n, lang = 'pt') {
  if (!n) return tx(lang, 'nobodyYet')
  return n === 1 ? tx(lang, 'onePrayed') : tx(lang, 'manyPrayed', { n })
}

// "2 comentários" · "1 comentário" · "" — os comentários de um pedido
// continuam existindo (decisão dela, 2026-11); a lista só diz quantos há.
export function commentsLine(n, lang = 'pt') {
  return n > 0 ? txN(lang, 'comments', n) : ''
}

// A linha de apoio de um pedido. Meu: "Orando há 24 dias" — o tempo desde
// que o pedido foi feito — e, na lista (O1), " · orei hoje". De outra
// pessoa: quantas pessoas oraram; na lista, com "Há 2 dias · " na frente.
// Na lista, havendo comentários, a contagem vem no fim.
export function supportLine(p, { list = false, now = Date.now(), lang = 'pt' } = {}) {
  const span = relativeTimeSpan(p.createdAt, lang, now)
  const base = p.origin === 'mine'
    ? `${tx(lang, 'prayingFor', { span })}${list && p.prayedToday ? tx(lang, 'prayedTodaySuffix') : ''}`
    : list ? `${tx(lang, 'agoSpan', { span })} · ${peopleLine(p.prayCount, lang)}` : peopleLine(p.prayCount, lang)
  const comments = list ? commentsLine(p.commentCount, lang) : ''
  return comments ? `${base} · ${comments}` : base
}

// ── O "orei" ────────────────────────────────────────────────────────────

// O pedido depois de um "orei": marcado hoje. Em pedido de outra pessoa,
// soma uma pessoa só na primeira vez que EU oro por ele (a contagem é de
// pessoas, não de dias); em pedido meu, soma uma vez (um dia a mais).
// Marcar duas vezes no mesmo dia não muda nada.
export function applyOrei(p) {
  if (p.prayedToday) return p
  return {
    ...p,
    prayedToday: true,
    prayedEver: true,
    prayCount: p.isMine || p.prayedEver ? p.prayCount : p.prayCount + 1,
    diasOrados: p.isMine ? p.diasOrados + 1 : p.diasOrados,
  }
}

// O pedido de volta ao que era antes de um "orei" desfeito (Súplica):
// `before` é o próprio pedido como estava antes da marca.
export function revertOrei(p, before) {
  return { ...p, prayedToday: false, prayedEver: !!before.prayedEver, prayCount: before.prayCount, diasOrados: before.diasOrados }
}

// O que o toque no check da Súplica faz: marca ('orar'); desmarca
// ('desfazer') só a marca feita NESTA oração (`sessionMarks`: os ids
// marcados desde que a tela abriu); um pedido orado antes, hoje, fica como
// está (null) — fora da Súplica nada desmarca.
export function suplicaToggle(p, sessionMarks) {
  if (!p.prayedToday) return 'orar'
  return sessionMarks?.has(p.id) ? 'desfazer' : null
}

// Conta na família "Oração pelos outros"? Só pedido de outra pessoa.
export function countsForOthers(p) {
  return !p.isMine
}

// ── As tags e os grupos ─────────────────────────────────────────────────
// Pedido dela (2026-12-16): os pedidos dentro do plano viravam "uma lista
// enorme". Agora se separam pelas TAGS que a própria pessoa cria (tagsMath:
// são só dela, editáveis) e, à parte, pelos GRUPOS em que foram feitos.

// Feito num grupo? Esses pedidos — os meus e os dos outros — ficam à
// parte, por grupo, e não levam tag.
export function isGroupPedido(p) {
  return p?.scope === 'group' && !!p.groupId
}

export const NO_TAG_KEY = 'semtag'

// Os pedidos ativos, em seções: primeiro as TAGS da pessoa (na ordem em
// que ela criou, só as que têm pedido), depois "Sem tag" (os pedidos dela e
// os de amigos em que ela ainda não pôs tag), depois os GRUPOS (um por
// grupo, na ordem em que aparecem na lista). Cada seção traz o seu
// contador curto ("1 de 3").
export function pedidoSections(list, tags = EMPTY_TAGS, lang = 'pt') {
  const active = activePedidos(list)
  const section = (key, kind, title, rows) => {
    const prayed = rows.filter(r => r.prayedToday).length
    return { key, kind, title, rows, total: rows.length, prayed, counter: tx(lang, 'sectionCounter', { prayed, total: rows.length }), done: prayed === rows.length }
  }
  const personal = active.filter(p => !isGroupPedido(p))
  const tagged = (tags?.tags ?? [])
    .map(tag => section(`tag:${tag.id}`, 'tag', tag.name, personal.filter(p => tagOf(tags, p.id)?.id === tag.id)))
    .filter(sec => sec.total > 0)
  const untagged = personal.filter(p => !tagOf(tags, p.id))
  const personalSections = untagged.length ? [...tagged, section(NO_TAG_KEY, 'notag', tx(lang, 'noTag'), untagged)] : tagged
  const byGroup = new Map()
  for (const p of active) {
    if (!isGroupPedido(p)) continue
    if (!byGroup.has(p.groupId)) byGroup.set(p.groupId, [])
    byGroup.get(p.groupId).push(p)
  }
  const groups = [...byGroup].map(([id, rows]) => section(`grupo:${id}`, 'group', rows.find(r => r.groupName)?.groupName || tx(lang, 'group'), rows))
  return { personal: personalSections, groups }
}

// Só "Sem tag", sem grupo: a pessoa ainda não separou nada — a lista
// simples, sem cabeçalho de seção.
const isPlain = all => all.length === 1 && all[0].key === NO_TAG_KEY

// ── A lista da Súplica (S2) ─────────────────────────────────────────────

export const SUPLICA_LIMIT = 5

// "1 de 3 orado" · "2 de 3 orados" · "1 de 1 orado".
export function prayedCounter(prayed, total, lang = 'pt') {
  return tx(lang, prayed === 1 ? 'counterOne' : 'counterMany', { prayed, total })
}

// O cartão "Pedidos de oração" da Súplica: os pedidos ativos em seções que
// abrem e fecham — as tags da pessoa ("Sem tag" por último) e, à parte, os
// grupos (`groups`). Uma seção aberta de cada vez (`open`); sem escolha,
// abre a primeira que ainda tem pedido sem "orei" hoje (ou a primeira, se
// já orei por todos). Aberta, mostra cinco pedidos — com mais, a linha
// "Ver os {n} pedidos" abre a folha da Súplica naquela seção.
//
// `flat`: sem tag nenhuma em uso e sem pedido de grupo — o cartão é a
// lista simples, sem cabeçalho. Sem pedido nenhum, `empty`.
export function suplicaView(list, { lang = 'pt', open, tags = EMPTY_TAGS } = {}) {
  const active = activePedidos(list)
  const total = active.length
  const { personal, groups } = pedidoSections(list, tags, lang)
  const all = [...personal, ...groups]
  const flat = isPlain(all)
  // `open` nulo: a pessoa fechou todas. Indefinido (ou uma seção que não
  // existe mais): a escolha é do cartão.
  const auto = (all.find(sec => !sec.done) ?? all[0])?.key ?? null
  const current = flat ? all[0].key : open === null ? null : all.some(sec => sec.key === open) ? open : auto
  const shape = sec => ({
    key: sec.key, kind: sec.kind, title: sec.title, total: sec.total, counter: sec.counter, done: sec.done,
    open: sec.key === current,
    rows: sec.key === current ? sec.rows.slice(0, SUPLICA_LIMIT) : [],
    more: sec.key === current && sec.total > SUPLICA_LIMIT ? tx(lang, 'seeAllRequests', { n: sec.total }) : null,
  })
  return {
    personal: personal.map(shape),
    groups: groups.map(shape),
    flat,
    current,
    total,
    empty: total === 0,
    counter: total ? prayedCounter(active.filter(r => r.prayedToday).length, total, lang) : null,
  }
}

// ── A folha de pedidos da Súplica ───────────────────────────────────────
// Pedido dela (2026-11-18): ver TODOS os pedidos sem sair da oração — o
// rótulo do cartão e "Ver os {n} pedidos" abriam a lista (O1), que pausava
// o relógio e trocava de tela. Agora abrem uma folha por cima da Súplica,
// com o relógio da etapa dentro dela, as abas e o mesmo "orei".

// As abas da folha: "Todos" sempre; depois uma por TAG que tem pedido,
// "Sem tag" e uma por GRUPO (dentro da oração, uma aba vazia é só ruído).
// Com uma seção só, a folha não mostra abas. Sem "Respondidos": na Súplica
// se ora pelos pedidos ativos.
export function suplicaSheetTabs(list, tags = EMPTY_TAGS, lang = 'pt') {
  const { personal, groups } = pedidoSections(list, tags, lang)
  const count = n => formatInt(n, lang)
  return [
    { key: 'todos', label: `${tx(lang, 'tab_todos')} · ${count(activePedidos(list).length)}` },
    ...[...personal, ...groups].map(sec => ({ key: sec.key, label: `${sec.title} · ${count(sec.total)}` })),
  ]
}

// O que a folha mostra na aba escolhida: em "Todos", todas as seções, uma
// embaixo da outra, cada uma com o seu título; numa aba de tag ou de
// grupo, só aquela seção. `groupsLabel` marca onde começam os grupos. O
// contador é o de TODOS os ativos ("2 de 7 orados", o mesmo do cartão) e,
// quando já orei por todos hoje, a frase `allPrayed` vem no lugar dele.
// Uma aba que não existe mais (a tag foi apagada, o último pedido saiu)
// cai em "Todos".
export function suplicaSheetView(list, { tab = 'todos', tags = EMPTY_TAGS, lang = 'pt' } = {}) {
  const { personal, groups } = pedidoSections(list, tags, lang)
  const all = [...personal, ...groups]
  const tabs = suplicaSheetTabs(list, tags, lang)
  const current = tabs.some(x => x.key === tab) ? tab : 'todos'
  const active = activePedidos(list)
  const prayed = active.filter(r => r.prayedToday).length
  const shown = current === 'todos' ? all : all.filter(sec => sec.key === current)
  const plain = isPlain(all)
  return {
    tabs: all.length > 1 ? tabs : [],
    current,
    sections: shown.map(sec => ({ key: sec.key, kind: sec.kind, title: plain || current !== 'todos' ? null : sec.title, counter: sec.counter, rows: sec.rows })),
    groupsLabel: current === 'todos' && personal.length > 0 && groups.length > 0 ? tx(lang, 'fromGroups') : null,
    total: active.length,
    empty: active.length === 0,
    counter: active.length ? prayedCounter(prayed, active.length, lang) : null,
    allPrayed: active.length > 0 && prayed === active.length ? tx(lang, 'allPrayedToday') : null,
  }
}

// ── O pedido aberto ─────────────────────────────────────────────────────
// Pedido dela (2026-12-16): os pedidos da Súplica não eram clicáveis. O
// toque no texto abre o pedido numa folha — na Súplica, por cima da
// oração, com o relógio correndo; na lista de pedidos, por cima da lista.
// Nela: de quem é, a tag, o pedido inteiro, a linha de apoio e o "orei".
// `canTag`: os blocos de tag (todo pedido ativo que não é de grupo — meu
// ou de amigo). Num pedido MEU: "Como Deus respondeu?" (ativo) e "Apagar
// pedido" (`canDelete` — quando ela quiser, inclusive os que publicou num
// grupo). Os comentários ficam na tela do pedido.
//
// `sessionMarks`: as marcas feitas nesta oração — só na Súplica o "orei"
// desfaz. Fora dela (sem `sessionMarks`), orado hoje fica como está.
export function pedidoDetail(p, { tags = EMPTY_TAGS, sessionMarks, now = Date.now(), lang = 'pt' } = {}) {
  const origin = originLabel(p, lang)
  const inGroup = isGroupPedido(p)
  const tag = inGroup ? null : tagOf(tags, p.id)
  const action = suplicaToggle(p, sessionMarks)
  const open = p.status !== 'closed'
  return {
    origin,
    // Ao lado da origem: a tag do pedido; num pedido MEU feito em grupo, o
    // nome do grupo (nos dos outros ele já é a origem).
    meta: tag?.name ?? (inGroup && origin.kind === 'mine' ? (p.groupName || tx(lang, 'group')) : ''),
    tagId: tag?.id ?? null,
    body: p.body,
    support: supportLine(p, { now, lang }),
    prayed: !!p.prayedToday,
    locked: action === null,
    button: tx(lang, p.prayedToday ? (action === 'desfazer' ? 'detailUndo' : 'detailPrayedToday') : 'detailPray'),
    canTag: open && !inGroup,
    canAnswer: !!p.isMine && open,
    canDelete: !!p.isMine,
    comments: commentsLine(p.commentCount, lang) ? tx(lang, 'commentsN', { n: formatInt(p.commentCount, lang) }) : tx(lang, 'comments'),
  }
}

// ── A lista de pedidos (O1) ─────────────────────────────────────────────

// Os respondidos (só os meus chegam aqui), do mais recente ao mais antigo.
export function answeredPedidos(list) {
  return (list ?? [])
    .filter(r => r.status === 'closed')
    .sort((a, b) => String(b.respondidoEm ?? '').localeCompare(String(a.respondidoEm ?? '')))
}

// O que cada aba mostra. "Do grupo" e "Amigos": só pedidos de outras
// pessoas, ainda ativos.
export function pedidosOfTab(list, tab) {
  if (tab === 'respondidos') return answeredPedidos(list)
  const active = activePedidos(list)
  if (tab === 'grupo') return active.filter(r => r.origin === 'group')
  if (tab === 'amigos') return active.filter(r => r.origin === 'friend')
  return active
}

// A aba Ativos da lista, filtrada por tag: as opções ("Todas", cada tag que
// tem pedido e "Sem tag" — só quando há pelo menos uma tag em uso; senão
// não há o que filtrar) e os pedidos da opção escolhida. Os pedidos de
// grupo só aparecem em "Todas" (e na aba "Do grupo"): eles não levam tag.
// Um filtro que não existe mais cai em "Todas".
export function ativosByTag(list, tags = EMPTY_TAGS, filter = 'todas', lang = 'pt') {
  const active = activePedidos(list)
  const { personal } = pedidoSections(list, tags, lang)
  const usable = personal.some(sec => sec.kind === 'tag')
  const options = usable
    ? [{ key: 'todas', label: tx(lang, 'tagAll') }, ...personal.map(sec => ({ key: sec.key, label: `${sec.title} · ${formatInt(sec.total, lang)}` }))]
    : []
  const current = options.some(o => o.key === filter) ? filter : 'todas'
  return { options, current, rows: current === 'todas' ? active : personal.find(sec => sec.key === current).rows }
}

// O que vai em cima de um pedido na lista: a origem e, se a pessoa pôs uma
// tag nele, a tag ("Meu · Família").
export function pedidoLabel(p, tags = EMPTY_TAGS, lang = 'pt') {
  const origin = originLabel(p, lang)
  // Um pedido meu feito num grupo diz em qual: "Meu · Grupo Semente".
  if (isGroupPedido(p)) return origin.kind === 'mine' && p.groupName ? { kind: origin.kind, text: `${origin.text} · ${p.groupName}` } : origin
  const tag = tagOf(tags, p.id)
  return tag ? { kind: origin.kind, text: `${origin.text} · ${tag.name}` } : origin
}

// As abas, com a contagem: "Ativos · 3" | "Respondidos · 12" | "Do grupo ·
// 1" — e "Amigos · 2" quando há pedido de amigo (a aba dos amigos não está
// no quadro; entra só quando tem o que mostrar).
export function pedidosTabs(list, lang = 'pt') {
  const tab = key => ({ key, label: `${tx(lang, `tab_${key}`)} · ${formatInt(pedidosOfTab(list, key).length, lang)}` })
  const tabs = [tab('ativos'), tab('respondidos'), tab('grupo')]
  if (pedidosOfTab(list, 'amigos').length > 0) tabs.push(tab('amigos'))
  return tabs
}

const RESPONSE_KEYS = ['sim', 'nao', 'espere', 'aprenda', 'se_mova']

// Um pedido respondido: o selo da resposta (só "Sim" é cheio), "orado por
// {tempo}" — do dia do pedido até o da resposta —, o pedido e, se houver,
// a linha "o que eu vi", entre aspas.
export function answeredRow(p, lang = 'pt') {
  const note = String(p.notaResposta ?? '').trim()
  return {
    id: p.id,
    badge: RESPONSE_KEYS.includes(p.resposta) ? tx(lang, `resp_${p.resposta}`) : tx(lang, 'closedBadge'),
    solid: p.resposta === 'sim',
    span: tx(lang, 'prayedForLower', { span: relativeTimeSpan(p.createdAt, lang, p.respondidoEm ? new Date(p.respondidoEm).getTime() : Date.now()) }),
    body: p.body,
    note: note ? `"${note}"` : null,
  }
}

// O bloco "RESPONDIDOS" da aba Ativos: os dois mais recentes e, havendo
// mais, "Ver os {n}" (leva à aba Respondidos). Sem respondidos, não há
// bloco.
export function answeredBlock(list, lang = 'pt') {
  const all = answeredPedidos(list)
  if (!all.length) return null
  return { total: all.length, more: all.length > 2 ? tx(lang, 'seeAllN', { n: formatInt(all.length, lang) }) : null, rows: all.slice(0, 2).map(p => answeredRow(p, lang)) }
}

// O que o toque no cartão abre (fora do botão "orei"): um pedido ativo —
// meu ou de outra pessoa — abre a folha do pedido (pedidoDetail: tag,
// "orei", "Como Deus respondeu?", apagar, comentários); um já respondido
// abre o detalhe, onde ficam os comentários.
export function cardTap(p) {
  return p.status !== 'closed' ? 'folha' : 'detalhe'
}

// O cartão "orações pelos outros": quantas vezes orei por pedidos de
// outras pessoas, quanto falta para o próximo degrau da família "Oração
// pelos outros" e a barra entre o degrau atual e o próximo. No último
// degrau, a segunda linha vira o nome dele e a barra some.
export function othersCard(value, lang = 'pt') {
  const state = familyState(FAMILIES.find(f => f.id === 'oracao'), Math.max(0, value ?? 0), () => null)
  const top = !state.next
  return {
    value: formatInt(state.value, lang),
    caption: tx(lang, state.value === 1 ? 'othersOne' : 'othersMany'),
    line: top
      ? degrauName('oracao', 6, lang)
      : tx(lang, state.remaining === 1 ? 'leftOne' : 'leftMany', { n: formatInt(state.remaining, lang), name: degrauName('oracao', state.next.degrau, lang) }),
    progress: top ? null : state.progress,
    aria: top
      ? `${formatInt(state.value, lang)} ${tx(lang, 'othersMany')}. ${degrauName('oracao', 6, lang)}.`
      : `${formatInt(state.value, lang)} ${tx(lang, state.value === 1 ? 'othersOne' : 'othersMany')}. ${tx(lang, state.remaining === 1 ? 'leftAriaOne' : 'leftAriaMany', { n: formatInt(state.remaining, lang), name: degrauName('oracao', state.next.degrau, lang) })}.`,
  }
}

// Quantas vezes orei por pedidos de outras pessoas — a mesma conta da
// família (as minhas marcas, menos as dos meus próprios pedidos).
export function othersPrayedCount(intentions, myRequestIds) {
  return intentions ? oracaoStats(intentions, myRequestIds).value : null
}

// ── Fazer um pedido (O2) ────────────────────────────────────────────────

export const MAX_PEDIDO = 240
// "Só eu" é o padrão de "Quem vê", SEMPRE: toda vez que a folha abre. A
// última escolha não é lembrada, e abrir a folha de dentro de um grupo
// não muda isso.
export const DEFAULT_WHO_SEES = 'only_me'

const peopleCount = (n, lang) => txN(lang, 'people', n ?? 0)

// "Quem vê" (pedido dela, 2026-12-16): três blocos, sempre os mesmos —
// "Só eu", "Meus amigos" e "Grupo". Com "Grupo", a pessoa escolhe QUAL
// grupo (`groupOptions`); com um grupo só, ele já vem escolhido. A escolha
// é 'only_me' | 'friends' | 'group' (grupo ainda não escolhido) |
// 'group:<id>'.
export function whoSeesOptions({ groups = [], memberCounts = {}, friendsCount = 0, choice = DEFAULT_WHO_SEES, lang = 'pt' } = {}) {
  const inGroup = choice === 'group' || choice.startsWith('group:')
  return {
    options: [
      { key: 'only_me', title: tx(lang, 'onlyMe'), sub: tx(lang, 'inJournal'), on: choice === 'only_me' },
      { key: 'friends', title: tx(lang, 'myFriends'), sub: peopleCount(friendsCount, lang), on: choice === 'friends' },
      { key: 'group', title: tx(lang, 'aGroup'), sub: groups.length ? txN(lang, 'groupsCount', groups.length) : tx(lang, 'noGroupsShort'), on: inGroup },
    ],
    groupOptions: inGroup ? groups.map(g => ({ key: `group:${g.groupId}`, title: g.name, sub: peopleCount(memberCounts[g.groupId], lang), on: choice === `group:${g.groupId}` })) : [],
    noGroups: inGroup && groups.length === 0 ? tx(lang, 'noGroupsNote') : null,
  }
}

// O toque num bloco de "Quem vê". Em "Grupo": mantém o grupo já escolhido;
// com um grupo só, escolhe ele; senão fica em 'group' até a pessoa dizer
// qual.
export function pickWhoSees(key, { groups = [], choice = DEFAULT_WHO_SEES } = {}) {
  if (key !== 'group') return key
  if (choice.startsWith('group:')) return choice
  return groups.length === 1 ? `group:${groups[0].groupId}` : 'group'
}

// Os dois estados da folha, pelo que está escolhido em "Quem vê": com "Só
// eu", o pedido é guardado ("Guardar pedido"); com um grupo ou "Meus
// amigos", publicado ("Publicar pedido") — e aí aparecem o cartão
// "Publicar sem meu nome" e o aviso de que só o número de quem orou é
// mostrado. O botão fica desabilitado com o campo vazio (ou acima do
// limite) e enquanto "Grupo" está escolhido sem dizer qual. `showTags`: a
// linha das tags — os pedidos feitos em grupo não levam tag.
export function requestFormState({ body = '', choice = DEFAULT_WHO_SEES, lang = 'pt' } = {}) {
  const used = body.trim().length
  const publishing = choice !== 'only_me'
  const inGroup = choice === 'group' || choice.startsWith('group:')
  return {
    publishing,
    showAnonymous: publishing,
    showTags: !inGroup,
    button: tx(lang, publishing ? 'publish' : 'keep'),
    note: tx(lang, publishing ? 'notePublish' : 'noteKeep'),
    counter: `${formatInt(used, lang)} / ${MAX_PEDIDO}`,
    over: used > MAX_PEDIDO,
    canSubmit: used > 0 && used <= MAX_PEDIDO && choice !== 'group',
  }
}

// O que vai para a gravação. Um pedido só é publicado se a pessoa escolheu
// um grupo (ou os amigos); "Só eu" nunca leva grupo nem anonimato.
export function requestPayload({ body, choice = DEFAULT_WHO_SEES, anonymous = false }) {
  const text = String(body ?? '').trim()
  if (choice.startsWith('group:')) return { body: text, scope: 'group', groupId: choice.slice('group:'.length), anonymous: !!anonymous }
  if (choice === 'friends') return { body: text, scope: 'friends', groupId: null, anonymous: !!anonymous }
  return { body: text, scope: 'only_me', groupId: null, anonymous: false }
}

// ── Como Deus respondeu? (O3) ───────────────────────────────────────────

// As cinco respostas, na ordem da grade (a quinta ocupa a linha inteira).
export function answerOptions(lang = 'pt') {
  return RESPONSE_KEYS.map(key => ({ key, title: tx(lang, `resp_${key}`), sub: tx(lang, `respSub_${key}`) }))
}

// "Orado por 24 dias · 9 vezes" — o tempo desde que o pedido foi feito e
// em quantos dias eu marquei "orei" nele. Sem marca nenhuma, só o tempo.
export function prayedSummary(p, now = Date.now(), lang = 'pt') {
  const span = tx(lang, 'prayedForUpper', { span: relativeTimeSpan(p.createdAt, lang, now) })
  const n = p.diasOrados ?? 0
  return n > 0 ? `${span} · ${txN(lang, 'times', n)}` : span
}

// O botão da folha. Nenhuma resposta vem escolhida, e sem escolha ele
// fica desabilitado. "Espere" não responde o pedido: ele CONTINUA ativo
// (`keepsActive`) e o botão diz "Seguir orando"; as outras quatro guardam
// o pedido em Respondidos.
export function answerSheetState(selected, lang = 'pt') {
  const keepsActive = selected === 'espere'
  return {
    canSave: RESPONSE_KEYS.includes(selected),
    keepsActive,
    button: tx(lang, keepsActive ? 'keepPraying' : 'keepRequest'),
  }
}
