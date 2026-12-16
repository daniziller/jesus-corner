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
    category: r.category ?? null,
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
      category: r.category ?? null,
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

// ── Os temas ────────────────────────────────────────────────────────────
// Pedido dela (2026-12-16): os pedidos dentro do plano viravam "uma lista
// enorme". Cada pedido passa a ter um TEMA, escolhido por quem pede (e que
// só quem pediu troca). Um pedido sem tema — todos os de antes — conta
// como "Outros".

export const CATEGORIES = ['saude', 'familia', 'trabalho', 'espiritual', 'relacionamentos', 'outros']
export const DEFAULT_CATEGORY = 'outros'

export function categoryOf(p) {
  return CATEGORIES.includes(p?.category) ? p.category : DEFAULT_CATEGORY
}

export function categoryLabel(key, lang = 'pt') {
  return tx(lang, `cat_${CATEGORIES.includes(key) ? key : DEFAULT_CATEGORY}`)
}

// Os blocos de "Tema" (fazer um pedido; trocar o tema de um pedido meu).
export function categoryOptions(lang = 'pt') {
  return CATEGORIES.map(key => ({ key, title: categoryLabel(key, lang) }))
}

// Feito num grupo? Esses pedidos — os meus e os dos outros — ficam à
// parte, por grupo, fora dos temas (pedido dela, 2026-12-16).
export function isGroupPedido(p) {
  return p?.scope === 'group' && !!p.groupId
}

// Os pedidos ativos, em seções: primeiro os TEMAS (os meus pedidos e os
// dos amigos, na ordem de CATEGORIES, só os temas que têm pedido), depois
// os GRUPOS (um por grupo, na ordem em que aparecem na lista). Cada seção
// traz o seu contador curto ("1 de 3").
export function pedidoSections(list, lang = 'pt') {
  const active = activePedidos(list)
  const section = (key, kind, title, rows) => {
    const prayed = rows.filter(r => r.prayedToday).length
    return { key, kind, title, rows, total: rows.length, prayed, counter: tx(lang, 'sectionCounter', { prayed, total: rows.length }), done: prayed === rows.length }
  }
  const personal = active.filter(p => !isGroupPedido(p))
  const themes = CATEGORIES
    .map(cat => section(`tema:${cat}`, 'theme', categoryLabel(cat, lang), personal.filter(p => categoryOf(p) === cat)))
    .filter(sec => sec.total > 0)
  const byGroup = new Map()
  for (const p of active) {
    if (!isGroupPedido(p)) continue
    if (!byGroup.has(p.groupId)) byGroup.set(p.groupId, [])
    byGroup.get(p.groupId).push(p)
  }
  const groups = [...byGroup].map(([id, rows]) => section(`grupo:${id}`, 'group', rows.find(r => r.groupName)?.groupName || tx(lang, 'group'), rows))
  return { themes, groups }
}

// O que vai em cima de cada pedido, dentro de uma seção. Num TEMA: de quem
// é ("Meu", o nome do amigo, "Anônimo"). Num GRUPO, o nome do grupo já
// está no título da seção: aí aparece o tema do pedido (e "Meu" na frente,
// se for meu); sem tema, "Meu" ou o nome do grupo.
export function pedidoTag(p, sectionKind, lang = 'pt') {
  const origin = originLabel(p, lang)
  if (sectionKind !== 'group') return origin
  const cat = categoryOf(p)
  const theme = cat === DEFAULT_CATEGORY ? '' : categoryLabel(cat, lang)
  if (p.isMine) return { kind: 'mine', text: theme ? `${origin.text} · ${theme}` : origin.text }
  return { kind: 'group', text: theme || origin.text }
}

// ── A lista da Súplica (S2) ─────────────────────────────────────────────

export const SUPLICA_LIMIT = 5

// "1 de 3 orado" · "2 de 3 orados" · "1 de 1 orado".
export function prayedCounter(prayed, total, lang = 'pt') {
  return tx(lang, prayed === 1 ? 'counterOne' : 'counterMany', { prayed, total })
}

// O cartão "Pedidos de oração" da Súplica: os pedidos ativos em seções que
// abrem e fecham — os temas e, à parte, os grupos (`groups`). Uma seção
// aberta de cada vez (`open`); sem escolha, abre a primeira que ainda tem
// pedido sem "orei" hoje (ou a primeira, se já orei por todos). Aberta,
// mostra cinco pedidos — com mais, a linha "Ver os {n} pedidos" abre a
// folha da Súplica naquela seção.
//
// `flat`: sem tema nenhum escolhido e sem pedido de grupo, há só a seção
// "Outros" — aí o cartão é a lista simples de antes, sem cabeçalho.
// Sem pedido nenhum, `empty`.
export function suplicaView(list, { lang = 'pt', open } = {}) {
  const active = activePedidos(list)
  const total = active.length
  const { themes, groups } = pedidoSections(list, lang)
  const all = [...themes, ...groups]
  const flat = all.length === 1 && all[0].key === `tema:${DEFAULT_CATEGORY}`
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
    themes: themes.map(shape),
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

// As abas da folha: "Todos" sempre; depois uma por TEMA que tem pedido e
// uma por GRUPO (dentro da oração, uma aba vazia é só ruído). Com uma aba
// só — ou só "Todos" e uma seção —, a folha não mostra abas. Sem
// "Respondidos": na Súplica se ora pelos pedidos ativos.
export function suplicaSheetTabs(list, lang = 'pt') {
  const { themes, groups } = pedidoSections(list, lang)
  const count = n => formatInt(n, lang)
  return [
    { key: 'todos', label: `${tx(lang, 'tab_todos')} · ${count(activePedidos(list).length)}` },
    ...[...themes, ...groups].map(sec => ({ key: sec.key, label: `${sec.title} · ${count(sec.total)}` })),
  ]
}

// O que a folha mostra na aba escolhida: em "Todos", todas as seções, uma
// embaixo da outra, cada uma com o seu título; numa aba de tema ou de
// grupo, só aquela seção. `groupsLabel` marca onde começam os grupos. O
// contador é o de TODOS os ativos ("2 de 7 orados", o mesmo do cartão) e,
// quando já orei por todos hoje, a frase `allPrayed` vem no lugar dele.
// Uma aba que não existe mais (o último pedido daquele tema saiu) cai em
// "Todos".
export function suplicaSheetView(list, tab = 'todos', lang = 'pt') {
  const { themes, groups } = pedidoSections(list, lang)
  const all = [...themes, ...groups]
  const tabs = suplicaSheetTabs(list, lang)
  const current = tabs.some(x => x.key === tab) ? tab : 'todos'
  const active = activePedidos(list)
  const prayed = active.filter(r => r.prayedToday).length
  const shown = current === 'todos' ? all : all.filter(sec => sec.key === current)
  // Só "Outros", sem grupo: a lista simples, sem título de seção.
  const plain = all.length === 1 && all[0].key === `tema:${DEFAULT_CATEGORY}`
  return {
    tabs: all.length > 1 ? tabs : [],
    current,
    sections: shown.map(sec => ({ key: sec.key, kind: sec.kind, title: plain || current !== 'todos' ? null : sec.title, counter: sec.counter, rows: sec.rows })),
    groupsLabel: current === 'todos' && themes.length > 0 && groups.length > 0 ? tx(lang, 'fromGroups') : null,
    total: active.length,
    empty: active.length === 0,
    counter: active.length ? prayedCounter(prayed, active.length, lang) : null,
    allPrayed: active.length > 0 && prayed === active.length ? tx(lang, 'allPrayedToday') : null,
  }
}

// ── O pedido aberto, dentro da oração ───────────────────────────────────
// Pedido dela (2026-12-16): os pedidos da Súplica não eram clicáveis. O
// toque no texto abre o pedido por cima da oração, com o relógio correndo:
// de quem é, o tema, o pedido inteiro, a linha de apoio e o "orei". Num
// pedido MEU e ativo aparecem também "Trocar o tema" e "Como Deus
// respondeu?". Os comentários ficam na tela do pedido — a linha diz que
// abrir pausa a oração.
export function pedidoDetail(p, { sessionMarks, now = Date.now(), lang = 'pt' } = {}) {
  const origin = originLabel(p, lang)
  const group = isGroupPedido(p) ? (p.groupName || tx(lang, 'group')) : ''
  const action = suplicaToggle(p, sessionMarks)
  const mineOpen = !!p.isMine && p.status !== 'closed'
  return {
    origin,
    // "Saúde" · "Saúde · Grupo da célula" (o grupo só quando o pedido é meu:
    // nos outros o nome do grupo já é a origem).
    meta: [categoryLabel(categoryOf(p), lang), origin.kind === 'mine' ? group : ''].filter(Boolean).join(' · '),
    body: p.body,
    support: supportLine(p, { now, lang }),
    prayed: !!p.prayedToday,
    // Orado hoje, antes desta oração: fica como está (fora da Súplica nada
    // desmarca).
    locked: action === null,
    button: tx(lang, p.prayedToday ? (action === 'desfazer' ? 'detailUndo' : 'detailPrayedToday') : 'detailPray'),
    canEditTheme: mineOpen,
    canAnswer: mineOpen,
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
    badge: RESPONSE_KEYS.includes(p.resposta) ? tx(lang, `resp_${p.resposta}`) : '',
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

// O que o toque no cartão abre (fora do botão "orei"): um pedido meu,
// ativo, abre "Como Deus respondeu?" (O3); os outros — de outra pessoa, ou
// já respondidos — abrem o detalhe, onde ficam os comentários.
export function cardTap(p) {
  return p.isMine && p.status !== 'closed' ? 'responder' : 'detalhe'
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

// Os blocos de "Quem vê", na ordem: "Só eu" primeiro, depois os grupos da
// pessoa e "Meus amigos".
export function whoSeesOptions({ groups = [], memberCounts = {}, friendsCount = 0, lang = 'pt' } = {}) {
  return [
    { key: 'only_me', title: tx(lang, 'onlyMe'), sub: tx(lang, 'inJournal') },
    ...groups.map(g => ({ key: `group:${g.groupId}`, title: g.name, sub: peopleCount(memberCounts[g.groupId], lang) })),
    { key: 'friends', title: tx(lang, 'myFriends'), sub: peopleCount(friendsCount, lang) },
  ]
}

// Os dois estados da folha, pelo que está escolhido em "Quem vê": com "Só
// eu", o pedido é guardado ("Guardar pedido"); com um grupo ou "Meus
// amigos", publicado ("Publicar pedido") — e aí aparecem o cartão
// "Publicar sem meu nome" e o aviso de que só o número de quem orou é
// mostrado. O botão fica desabilitado com o campo vazio (ou acima do
// limite).
export function requestFormState({ body = '', choice = DEFAULT_WHO_SEES, lang = 'pt' } = {}) {
  const used = body.trim().length
  const publishing = choice !== 'only_me'
  return {
    publishing,
    showAnonymous: publishing,
    button: tx(lang, publishing ? 'publish' : 'keep'),
    note: tx(lang, publishing ? 'notePublish' : 'noteKeep'),
    counter: `${formatInt(used, lang)} / ${MAX_PEDIDO}`,
    over: used > MAX_PEDIDO,
    canSubmit: used > 0 && used <= MAX_PEDIDO,
  }
}

// O que vai para a gravação. Um pedido só é publicado se a pessoa escolheu
// um grupo (ou os amigos); "Só eu" nunca leva grupo nem anonimato. O tema
// é opcional: sem escolha (ou com um valor que não existe) vai nulo, e o
// pedido aparece em "Outros".
export function requestPayload({ body, choice = DEFAULT_WHO_SEES, anonymous = false, category = null }) {
  const text = String(body ?? '').trim()
  const theme = CATEGORIES.includes(category) ? category : null
  if (choice.startsWith('group:')) return { body: text, scope: 'group', groupId: choice.slice('group:'.length), anonymous: !!anonymous, category: theme }
  if (choice === 'friends') return { body: text, scope: 'friends', groupId: null, anonymous: !!anonymous, category: theme }
  return { body: text, scope: 'only_me', groupId: null, anonymous: false, category: theme }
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
