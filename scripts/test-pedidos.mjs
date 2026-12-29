// Testes dos pedidos de oração (handoff-passos-pedidos-53-54), parte pura:
// a lista unificada, o "orei" e a lista da Súplica.
// node scripts/test-pedidos.mjs
import { readFileSync, readdirSync } from 'node:fs'
import {
  prayedTodayIds, mergePedidos, activePedidos, originLabel, peopleLine, supportLine,
  applyOrei, revertOrei, suplicaToggle, countsForOthers, prayedCounter, suplicaView, SUPLICA_LIMIT, suplicaSheetTabs, suplicaSheetView,
  DEFAULT_WHO_SEES, MAX_PEDIDO, whoSeesOptions, requestFormState, requestPayload, answerOptions, prayedSummary, answerSheetState,
  commentsLine, answeredPedidos, pedidosOfTab, pedidosTabs, answeredRow, answeredBlock, cardTap, othersCard, othersPrayedCount,
  isGroupPedido, pedidoSections, pedidoDetail, ativosByTag, pedidoLabel, pickWhoSees, NO_TAG_KEY,
} from '../src/pedidos/pedidosMath.js'
import { EMPTY_TAGS, MAX_TAGS, MAX_TAG_NAME, cleanTagName, normalizeTags, tagNameError, addTag, renameTag, removeTag, assignTag, tagOf } from '../src/pedidos/tagsMath.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : `\n    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`}`)
}

// Os arquivos de código, pra os testes de estrutura e de privacidade.
const ler = caminho => readFileSync(new URL(`../src/${caminho}`, import.meta.url), 'utf8')
const store = ler('groups/prayerRequestsStore.js')

const agora = new Date(2026, 10, 11, 10, 0).getTime()
const ha = dias => new Date(agora - dias * 86400000).toISOString()
// Como o armazenamento devolve (prayerRequestsStore.js).
const meu = (id, body, dias, extra = {}) => ({ id, body, scope: 'only_me', groupId: null, groupName: '', isMine: true, status: 'open', resposta: null, notaResposta: null, createdAt: ha(dias), respondidoEm: null, prayCount: 0, diasOrados: 0, prayedToday: false, prayedEver: false, commentCount: 0, ...extra })
const doGrupo = (id, body, dias, extra = {}) => ({ ...meu(id, body, dias), scope: 'group', groupId: 'g1', groupName: 'Grupo Semente', isMine: false, prayCount: 5, ...extra })
const doFeed = (id, body, dias, extra = {}) => ({ id, userId: 'u-outra-pessoa', authorName: 'Marina', body, anonymous: false, scope: 'friends', groupId: null, groupName: '', createdAt: ha(dias), prayCount: 2, prayingByMe: false, prayedEver: false, isMine: false, status: 'open', ...extra })

const minhas = [meu('a', 'Sabedoria para decidir sobre a mudança de cidade', 24, { diasOrados: 9, prayedEver: true }), doGrupo('b', 'A cirurgia da mãe da Marina, na quinta', 2), meu('c', 'Meu pai voltar a falar com meu irmão', 92)]
const feed = [doFeed('d', 'Prova de residência no sábado', 1), doFeed('e', 'Um pedido sem nome', 3, { anonymous: true, authorName: null }), { ...doFeed('b', 'repetido do grupo', 2), scope: 'group' }, { ...doFeed('a', 'meu no feed', 24), isMine: true }]
const marcas = [{ prayer_request_id: 'a', prayed_date: '2026-11-11' }, { prayer_request_id: 'a', prayed_date: '2026-11-10' }, { prayer_request_id: 'b', prayed_date: '2026-11-10' }]

// ── "Orei hoje" no dia do aparelho ──────────────────────────────────────
check('orei hoje: só as marcas com a data de hoje', [...prayedTodayIds(marcas, '2026-11-11')], ['a'])
check('virada do dia: a marca de ontem não vale para hoje', [[...prayedTodayIds(marcas, '2026-11-10')].sort(), [...prayedTodayIds(marcas, '2026-11-12')]], [['a', 'b'], []])
check('sem marcas', [[...prayedTodayIds([], '2026-11-11')], [...prayedTodayIds(null, '2026-11-11')]], [[], []])
// 23h30 em São Paulo já é o dia seguinte em UTC: quem decide é o dia do aparelho.
const servidorDizQueNao = [meu('a', 'x', 1, { prayedToday: false })]
check('o servidor (UTC) diz que não orei, mas a minha marca de hoje (dia do aparelho) diz que sim', mergePedidos({ mine: servidorDizQueNao, feed: [], intentions: [{ prayer_request_id: 'a', prayed_date: '2026-11-11' }], todayKey: '2026-11-11' })[0].prayedToday, true)
check('o servidor diz que orei "hoje" (UTC), mas no meu dia ainda não', mergePedidos({ mine: [meu('a', 'x', 1, { prayedToday: true })], feed: [], intentions: [{ prayer_request_id: 'a', prayed_date: '2026-11-11' }], todayKey: '2026-11-12' })[0].prayedToday, false)
check('sem as marcas (falha de leitura), vale o que o servidor disse', mergePedidos({ mine: [meu('a', 'x', 1, { prayedToday: true })], feed: [], intentions: null, todayKey: '2026-11-11' })[0].prayedToday, true)

// ── Lista unificada ─────────────────────────────────────────────────────
const lista = mergePedidos({ mine: minhas, feed, intentions: marcas, todayKey: '2026-11-11' })
check('lista: meus e dos grupos na ordem em que vieram, amigos depois; sem repetir', lista.map(p => [p.id, p.origin]), [['a', 'mine'], ['b', 'group'], ['c', 'mine'], ['d', 'friend'], ['e', 'friend']])
check('origem: "Meu", o nome do grupo, o nome de quem pediu, "Anônimo"', lista.map(p => originLabel(p)), [{ kind: 'mine', text: 'Meu' }, { kind: 'group', text: 'Grupo Semente' }, { kind: 'mine', text: 'Meu' }, { kind: 'friend', text: 'Marina' }, { kind: 'friend', text: 'Anônimo' }])
check('ativos: os respondidos ficam de fora', activePedidos([...lista, meu('z', 'respondido', 61, { status: 'closed', resposta: 'sim' })]).map(p => p.id), ['a', 'b', 'c', 'd', 'e'])

// ── Linhas de apoio ─────────────────────────────────────────────────────
check('quantas pessoas oraram', [peopleLine(5), peopleLine(1), peopleLine(0)], ['5 pessoas já oraram', '1 pessoa já orou', 'Ninguém orou ainda'])
check('Súplica: "Orando há 24 dias" nos meus, pessoas nos outros', lista.slice(0, 3).map(p => supportLine(p, { now: agora })), ['Orando há 24 dias', '5 pessoas já oraram', 'Orando há 3 meses'])
check('lista (O1): " · orei hoje" nos meus; "Há 2 dias · " nos outros', lista.slice(0, 4).map(p => supportLine(p, { list: true, now: agora })), ['Orando há 24 dias · orei hoje', 'Há 2 dias · 5 pessoas já oraram', 'Orando há 3 meses', 'Há 1 dia · 2 pessoas já oraram'])
check('pedido feito agora: em horas', supportLine({ ...meu('n', 'novo', 0), origin: 'mine' }, { now: agora }), 'Orando há 1 h')

// ── O "orei" ────────────────────────────────────────────────────────────
const [a, b, c, d, e] = lista
check('orar por pedido de outra pessoa, primeira vez: marca hoje e soma uma pessoa', (({ prayedToday, prayedEver, prayCount }) => ({ prayedToday, prayedEver, prayCount }))(applyOrei(d)), { prayedToday: true, prayedEver: true, prayCount: 3 })
check('orar de novo, outro dia, pelo mesmo pedido de outra pessoa: não é pessoa nova', applyOrei({ ...b, prayedEver: true }).prayCount, 5)
check('orar por pedido meu: só registra o dia (uma vez a mais), não soma pessoa', (({ prayedToday, prayCount, diasOrados }) => ({ prayedToday, prayCount, diasOrados }))(applyOrei(c)), { prayedToday: true, prayCount: 0, diasOrados: 1 })
check('uma vez por pedido por dia: marcar de novo no mesmo dia não muda nada', [applyOrei(a) === a, applyOrei(applyOrei(d)).prayCount, applyOrei(applyOrei(c)).diasOrados], [true, 3, 1])
// A Súplica deixa desmarcar — só a marca feita naquela mesma oração.
const marcadasAgora = new Set(['b'])
check('check da Súplica: não orado → marca', [suplicaToggle(b, marcadasAgora), suplicaToggle(c, new Set())], ['orar', 'orar'])
check('check da Súplica: marcado nesta oração → desmarca', suplicaToggle(applyOrei(b), marcadasAgora), 'desfazer')
check('check da Súplica: orado antes, hoje (fora desta oração) → fica como está', [suplicaToggle(a, marcadasAgora), suplicaToggle(a, new Set()), suplicaToggle(a, undefined)], [null, null, null])
check('desmarcar devolve o pedido de outra pessoa ao que era (a pessoa a mais sai)', (({ prayedToday, prayedEver, prayCount }) => ({ prayedToday, prayedEver, prayCount }))(revertOrei(applyOrei(d), d)), { prayedToday: false, prayedEver: false, prayCount: 2 })
check('desmarcar um pedido meu devolve o dia', (({ prayedToday, diasOrados }) => ({ prayedToday, diasOrados }))(revertOrei(applyOrei(c), c)), { prayedToday: false, diasOrados: 0 })
check('desmarcar num pedido em que eu já tinha orado outro dia: continuo contando como pessoa', (x => [x.prayedEver, x.prayCount])(revertOrei(applyOrei({ ...b, prayedEver: true }), { ...b, prayedEver: true })), [true, 5])

check('conta na família "Oração pelos outros"? só pedido de outra pessoa', [countsForOthers(a), countsForOthers(b), countsForOthers(d)], [false, true, true])

// ── As tags (pedido dela, 2026-12-16) ───────────────────────────────────
// São da pessoa: ela cria, renomeia e apaga; uma tag por pedido.
let tg = EMPTY_TAGS
tg = addTag(tg, '  Família ', 't1'); tg = addTag(tg, 'Trabalho', 't2'); tg = addTag(tg, 'Saúde', 't3')
check('criar tags: na ordem em que foram criadas, sem espaços sobrando', tg.tags, [{ id: 't1', name: 'Família' }, { id: 't2', name: 'Trabalho' }, { id: 't3', name: 'Saúde' }])
check('nome de tag: vazio, repetido (sem contar maiúsculas) e o limite', [tagNameError(tg, '   '), tagNameError(tg, 'família'), tagNameError(tg, 'FAMÍLIA '), tagNameError(tg, 'Familia'), tagNameError(tg, 'Amigos'), tagNameError({ tags: Array.from({ length: MAX_TAGS }, (_, i) => ({ id: `x${i}`, name: `x${i}` })), byRequest: {} }, 'Mais uma')], ['empty', 'duplicate', 'duplicate', null, null, 'limit'])
check('nome longo é cortado; espaços no meio viram um', [cleanTagName('a'.repeat(40)).length, MAX_TAG_NAME, cleanTagName('  Vida   espiritual ')], [24, 24, 'Vida espiritual'])
check('criar com nome que não serve não muda nada', [addTag(tg, 'família', 't9') === tg, addTag(tg, '', 't9') === tg], [true, true])
check('as tags são editáveis: renomear troca o nome e mantém os pedidos dela', (x => [x.tags[1], tagOf(x, 'c')])(renameTag(assignTag(tg, 'c', 't2'), 't2', 'Trabalho e estudos')), [{ id: 't2', name: 'Trabalho e estudos' }, { id: 't2', name: 'Trabalho e estudos' }])
check('renomear para o próprio nome (outra caixa) pode; para o nome de outra tag, não', [renameTag(tg, 't1', 'FAMÍLIA').tags[0].name, renameTag(tg, 't1', 'Saúde') === tg, renameTag(tg, 'nao-existe', 'X') === tg], ['FAMÍLIA', true, true])
const comMarcas = assignTag(assignTag(assignTag(tg, 'a', 't3'), 'c', 't1'), 'd', 't3')
check('pôr tag num pedido; uma tag por pedido — a nova troca a antiga', [comMarcas.byRequest, assignTag(comMarcas, 'a', 't1').byRequest.a], [{ a: 't3', c: 't1', d: 't3' }, 't1'])
check('tirar a tag (nulo, ou uma tag que não existe)', [assignTag(comMarcas, 'a', null).byRequest, assignTag(comMarcas, 'a', 'nao-existe').byRequest, assignTag(comMarcas, 'zz', null) === comMarcas], [{ c: 't1', d: 't3' }, { c: 't1', d: 't3' }, true])
check('apagar uma tag não apaga pedido: os dela voltam a ficar sem tag', (x => [x.tags.map(t => t.id), x.byRequest])(removeTag(comMarcas, 't3')), [['t1', 't2'], { c: 't1' }])
check('o que vem do banco é limpo: sem id ou nome, repetidas e marcas para tag que não existe saem', normalizeTags({ tags: [{ id: 't1', name: ' Família ' }, { id: 't1', name: 'Repetida' }, { id: '', name: 'Sem id' }, { id: 't4', name: '  ' }, null], byRequest: { a: 't1', b: 'sumiu' } }), { tags: [{ id: 't1', name: 'Família' }], byRequest: { a: 't1' } })
check('sem nada guardado (conta nova, coluna vazia)', [normalizeTags(null), normalizeTags({}), normalizeTags('x')], [EMPTY_TAGS, EMPTY_TAGS, EMPTY_TAGS])
check('feito num grupo? o escopo é que diz — meu ou de outra pessoa', [isGroupPedido(b), isGroupPedido({ ...a, scope: 'group', groupId: 'g1' }), isGroupPedido(a), isGroupPedido(d)], [true, true, false, false])

// Uma lista com dois grupos: os meus e os dos amigos se separam pelas tags
// da pessoa; os feitos em grupo (meus inclusive) ficam à parte, por grupo.
const comGrupos = [
  a,                                                                        // meu, orado hoje — tag Saúde
  b,                                                                        // do Grupo Semente
  c,                                                                        // meu — tag Família
  d,                                                                        // da Marina (amiga) — tag Saúde
  e,                                                                        // de amigo, sem nome — sem tag
  { ...meu('h', 'Emprego do Lucas', 3), scope: 'group', groupId: 'g1', groupName: 'Grupo Semente', origin: 'mine' },   // meu, feito no grupo
  { ...doGrupo('i', 'A viagem da Ana', 1), groupId: 'g2', groupName: 'Célula de quinta', origin: 'group' },
]
const secoes = pedidoSections(comGrupos, comMarcas)
check('seções: as tags da pessoa na ordem em que ela criou, só as que têm pedido, e "Sem tag" por último', secoes.personal.map(x => [x.key, x.kind, x.title, x.rows.map(r => r.id), x.counter]), [['tag:t1', 'tag', 'Família', ['c'], '0 de 1'], ['tag:t3', 'tag', 'Saúde', ['a', 'd'], '1 de 2'], [NO_TAG_KEY, 'notag', 'Sem tag', ['e'], '0 de 1']])
check('seções: os pedidos feitos em grupo ficam à parte, um bloco por grupo — os meus inclusive', secoes.groups.map(x => [x.key, x.kind, x.title, x.rows.map(r => r.id), x.counter]), [['grupo:g1', 'group', 'Grupo Semente', ['b', 'h'], '0 de 2'], ['grupo:g2', 'group', 'Célula de quinta', ['i'], '0 de 1']])
check('seções: nenhum pedido aparece duas vezes, nenhum fica de fora', [...secoes.personal, ...secoes.groups].flatMap(x => x.rows.map(r => r.id)).sort(), ['a', 'b', 'c', 'd', 'e', 'h', 'i'])
check('seções: uma tag posta num pedido de grupo não o tira do grupo', pedidoSections(comGrupos, assignTag(comMarcas, 'b', 't1')).groups[0].rows.map(r => r.id), ['b', 'h'])
check('seções: sem tags, tudo o que não é de grupo fica em "Sem tag"', pedidoSections(comGrupos).personal.map(x => [x.title, x.rows.map(r => r.id)]), [['Sem tag', ['a', 'c', 'd', 'e']]])
check('seções: os respondidos ficam de fora', pedidoSections([meu('z', 'respondido', 61, { status: 'closed' })], comMarcas), { personal: [], groups: [] })

// ── A lista da Súplica ──────────────────────────────────────────────────
const tres = lista.slice(0, 3)
check('contador: "1 de 3 orado" (o quadro S2)', suplicaView(tres).counter, '1 de 3 orado')
check('contador: plural e singular', [prayedCounter(2, 3), prayedCounter(0, 3), prayedCounter(1, 1), prayedCounter(3, 3)], ['2 de 3 orados', '0 de 3 orados', '1 de 1 orado', '3 de 3 orados'])
const sete = [...lista, meu('f', 'seis', 5), meu('g', 'sete', 6)]
// Sem tag nenhuma em uso e sem pedido de grupo: a lista simples de antes.
const soMeus = sete.filter(p => p.origin !== 'group')
check('só "Sem tag", sem grupo: a lista simples (flat), cinco de cada vez e "Ver os 6 pedidos"', (v => [v.flat, v.personal.length, v.groups.length, v.personal[0].rows.map(r => r.id), v.personal[0].more, v.counter])(suplicaView(soMeus)), [true, 1, 0, ['a', 'c', 'd', 'e', 'f'], 'Ver os 6 pedidos', '1 de 6 orado'])
check('exatamente cinco: sem a linha', suplicaView(soMeus.slice(0, 5)).personal[0].more, null)
check('com uma tag em uso, deixa de ser a lista simples', (v => [v.flat, v.personal.map(x => x.title)])(suplicaView(soMeus, { tags: comMarcas })), [false, ['Família', 'Saúde', 'Sem tag']])
// Com tags e grupos: seções que abrem e fecham, uma de cada vez.
const cartao1 = suplicaView(comGrupos, { tags: comMarcas })
check('cartão: as tags e, à parte, os grupos — com o contador de todos', [cartao1.flat, cartao1.personal.map(x => `${x.title} ${x.counter}`), cartao1.groups.map(x => `${x.title} ${x.counter}`), cartao1.counter, cartao1.total], [false, ['Família 0 de 1', 'Saúde 1 de 2', 'Sem tag 0 de 1'], ['Grupo Semente 0 de 2', 'Célula de quinta 0 de 1'], '1 de 7 orado', 7])
check('cartão: sem escolha, abre a primeira seção que ainda tem pedido sem "orei"', [cartao1.current, cartao1.personal.map(x => x.open), cartao1.personal[0].rows.map(r => r.id), cartao1.personal[1].rows], ['tag:t1', [true, false, false], ['c'], []])
check('cartão: uma seção já toda orada é pulada na escolha', suplicaView(comGrupos.map(p => (p.id === 'c' ? { ...p, prayedToday: true } : p)), { tags: comMarcas }).current, 'tag:t3')
check('cartão: orei por todos — abre a primeira', suplicaView(comGrupos.map(p => ({ ...p, prayedToday: true })), { tags: comMarcas }).current, 'tag:t1')
check('cartão: a pessoa abre um grupo — só ele fica aberto', (v => [v.current, v.personal.some(x => x.open), v.groups.map(x => [x.open, x.rows.map(r => r.id)])])(suplicaView(comGrupos, { tags: comMarcas, open: 'grupo:g1' })), ['grupo:g1', false, [[true, ['b', 'h']], [false, []]]])
check('cartão: a pessoa fechou todas (open nulo) — nenhuma aberta; uma seção que sumiu (tag apagada) volta à escolha do cartão', [suplicaView(comGrupos, { tags: comMarcas, open: null }).current, suplicaView(comGrupos, { tags: comMarcas, open: 'tag:t2' }).current], [null, 'tag:t1'])
const muitosDeSaude = [...comGrupos, ...['s1', 's2', 's3', 's4'].map(id => meu(id, id, 1))]
const marcasMuitas = ['s1', 's2', 's3', 's4'].reduce((st, id) => assignTag(st, id, 't3'), comMarcas)
check(`cartão: numa seção com mais de ${SUPLICA_LIMIT}, mostram-se ${SUPLICA_LIMIT} e "Ver os 6 pedidos" (abre a folha naquela seção)`, (x => [x.rows.length, x.total, x.more])(suplicaView(muitosDeSaude, { tags: marcasMuitas, open: 'tag:t3' }).personal[1]), [5, 6, 'Ver os 6 pedidos'])
check('nenhum pedido ativo: vazio, sem contador', (v => [v.personal, v.groups, v.total, v.empty, v.counter, v.current])(suplicaView([meu('z', 'respondido', 61, { status: 'closed' })])), [[], [], 0, true, null, null])
check('lista ainda não carregada', suplicaView(undefined).empty, true)

// ── A folha de pedidos da Súplica (todos, sem sair da oração) ───────────
const folha = (l, tab, tags = comMarcas, lang = 'pt') => suplicaSheetView(l, { tab, tags, lang })
check('folha: abas Todos · tags · Sem tag · grupos, com a contagem', suplicaSheetTabs(comGrupos, comMarcas).map(x => x.label), ['Todos · 7', 'Família · 1', 'Saúde · 2', 'Sem tag · 1', 'Grupo Semente · 2', 'Célula de quinta · 1'])
check('folha: só "Sem tag", sem grupo — a folha não mostra abas nem título de seção', (v => [v.tabs, v.sections.map(x => [x.title, x.rows.map(r => r.id)])])(folha([a, c], 'todos', EMPTY_TAGS)), [[], [[null, ['a', 'c']]]])
check('folha: sem Respondidos — na Súplica se ora pelos ativos', (v => v.sections.some(x => x.rows.some(r => r.id === 'z')))(folha([...comGrupos, meu('z', 'x', 61, { status: 'closed' })])), false)
check('folha: "Todos" traz todas as seções com o título, e marca onde começam os grupos', (v => [v.current, v.sections.map(x => [x.title, x.kind, x.rows.map(r => r.id)]), v.groupsLabel, v.total, v.counter, v.allPrayed, v.empty])(folha(comGrupos)), ['todos', [['Família', 'tag', ['c']], ['Saúde', 'tag', ['a', 'd']], ['Sem tag', 'notag', ['e']], ['Grupo Semente', 'group', ['b', 'h']], ['Célula de quinta', 'group', ['i']]], 'Dos grupos', 7, '1 de 7 orado', null, false])
check('folha: a aba de uma tag ou de um grupo só os dela, sem título — o contador continua o de todos', [folha(comGrupos, 'tag:t3').sections.map(x => [x.title, x.rows.map(r => r.id)]), folha(comGrupos, 'grupo:g1').sections.map(x => x.rows.map(r => r.id)), folha(comGrupos, 'grupo:g1').counter, folha(comGrupos, 'grupo:g1').groupsLabel], [[[null, ['a', 'd']]], [['b', 'h']], '1 de 7 orado', null])
check('folha: uma aba que não existe mais cai em Todos', (v => [v.current, v.sections.length])(folha(comGrupos, 'tag:t2')), ['todos', 5])
check('folha: só pedidos de grupo — sem "Dos grupos" (não há nada antes)', folha([b, comGrupos[6]]).groupsLabel, null)
check('folha: orei por todos hoje — a frase no lugar do número', (v => [v.counter, v.allPrayed])(folha(tres.map(p => ({ ...p, prayedToday: true })))), ['3 de 3 orados', 'Você orou por todos os pedidos de hoje.'])
check('folha: nenhum pedido', suplicaSheetView([]), { tabs: [], current: 'todos', sections: [], groupsLabel: null, total: 0, empty: true, counter: null, allPrayed: null })

// ── O pedido aberto (na Súplica e na lista) ─────────────────────────────
const aberto = (p, marks, tags = comMarcas) => pedidoDetail(p, { tags, sessionMarks: marks, now: agora })
check('pedido meu, ativo: a tag, "orei", escolher tag, "Como Deus respondeu?" e apagar', (v => [v.origin, v.meta, v.tagId, v.support, v.prayed, v.locked, v.button, v.canTag, v.canAnswer, v.canDelete])(aberto(c, new Set())), [{ kind: 'mine', text: 'Meu' }, 'Família', 't1', 'Orando há 3 meses', false, false, 'Orei por este pedido', true, true, true])
check('pedido de amigo: dá para pôr tag (é só de quem olha); responder e apagar, não — só quem pediu', (v => [v.origin.text, v.meta, v.support, v.canTag, v.canAnswer, v.canDelete])(aberto(d, new Set())), ['Marina', 'Saúde', '2 pessoas já oraram', true, false, false])
check('pedido sem tag: nada ao lado da origem', [aberto(e, new Set()).meta, aberto(e, new Set()).tagId], ['', null])
check('pedido meu feito num grupo: sem tag, com o nome do grupo — e pode ser apagado quando quiser', (v => [v.meta, v.canTag, v.canAnswer, v.canDelete])(aberto(comGrupos[5], new Set())), ['Grupo Semente', false, true, true])
check('pedido de outra pessoa num grupo: nem tag, nem apagar', (v => [v.meta, v.canTag, v.canDelete])(aberto(b, new Set())), ['', false, false])
check('na Súplica, orei nesta oração: o botão desfaz; orado antes, hoje: fica como está', [(v => [v.prayed, v.locked, v.button])(aberto(applyOrei(b), new Set(['b']))), (v => [v.prayed, v.locked, v.button])(aberto(a, new Set()))], [[true, false, 'Orei hoje · desfazer'], [true, true, 'Orei hoje']])
check('fora da Súplica (sem as marcas da oração) nada desmarca', (v => [v.locked, v.button])(aberto(applyOrei(b), undefined)), [true, 'Orei hoje'])
check('a linha dos comentários diz quantos há', [aberto({ ...b, commentCount: 2 }, new Set()).comments, aberto(b, new Set()).comments], ['Comentários · 2', 'Comentários'])

// ── A lista de pedidos (O1) ─────────────────────────────────────────────
const respondido = (id, body, criadoHa, respondidoHa, resposta, nota = null) => meu(id, body, criadoHa, { status: 'closed', resposta, notaResposta: nota, respondidoEm: ha(respondidoHa) })
const comRespondidos = mergePedidos({
  mine: [...minhas, respondido('r1', 'Que meu chefe mudasse', 300, 60, 'aprenda', 'Ele segue igual. Eu que aprendi a responder diferente.'), respondido('r2', 'Trabalho para a Juliana', 69, 10, 'sim', 'Começou em março, no lugar que ela nem tinha pedido.'), respondido('r3', 'A viagem em julho', 40, 30, 'nao')],
  feed, intentions: marcas, todayKey: '2026-11-11',
})
check('abas (o quadro O1, mais a dos amigos): contagens', pedidosTabs(comRespondidos), [{ key: 'ativos', label: 'Ativos · 5' }, { key: 'respondidos', label: 'Respondidos · 3' }, { key: 'grupo', label: 'Do grupo · 1' }, { key: 'amigos', label: 'Amigos · 2' }])
check('sem pedido de amigo, as três abas do quadro; "Do grupo · 0" continua', pedidosTabs(mergePedidos({ mine: [meu('a', 'x', 1)], feed: [], intentions: [], todayKey: '2026-11-11' })).map(t => t.label), ['Ativos · 1', 'Respondidos · 0', 'Do grupo · 0'])
check('aba Ativos: todos os ativos, na ordem da lista', pedidosOfTab(comRespondidos, 'ativos').map(p => p.id), ['a', 'b', 'c', 'd', 'e'])
check('aba Do grupo e aba Amigos: só pedidos de outras pessoas', [pedidosOfTab(comRespondidos, 'grupo').map(p => p.id), pedidosOfTab(comRespondidos, 'amigos').map(p => p.id), pedidosOfTab(comRespondidos, 'grupo').concat(pedidosOfTab(comRespondidos, 'amigos')).some(p => p.isMine)], [['b'], ['d', 'e'], false])
check('aba Respondidos: do mais recente ao mais antigo', [pedidosOfTab(comRespondidos, 'respondidos').map(p => p.id), answeredPedidos(comRespondidos).length], [['r2', 'r3', 'r1'], 3])
check('bloco RESPONDIDOS: os dois mais recentes e "Ver os 3"', (b => [b.total, b.more, b.rows.map(r => r.id)])(answeredBlock(comRespondidos)), [3, 'Ver os 3', ['r2', 'r3']])
check('bloco RESPONDIDOS: com um ou dois, sem "Ver os"; sem nenhum, sem bloco', [answeredBlock(comRespondidos.filter(p => p.id !== 'r1')).more, answeredBlock(lista)], [null, null])
check('respondido "Sim": selo cheio, "orado por 59 dias" (do pedido até a resposta), a frase entre aspas', answeredRow(comRespondidos.find(p => p.id === 'r2')), { id: 'r2', badge: 'Sim', solid: true, span: 'orado por 59 dias', body: 'Trabalho para a Juliana', note: '"Começou em março, no lugar que ela nem tinha pedido."' })
check('respondido "Aprenda": selo claro, "orado por 8 meses"; sem "o que eu vi", sem linha', [(r => [r.badge, r.solid, r.span])(answeredRow(comRespondidos.find(p => p.id === 'r1'))), (r => [r.badge, r.span, r.note])(answeredRow(comRespondidos.find(p => p.id === 'r3')))], [['Aprenda', false, 'orado por 8 meses'], ['Não', 'orado por 10 dias', null]])
check('a partir de 60 dias, em meses (a regra de tempo de sempre)', answeredRow(respondido('x', 'x', 71, 10, 'sim')).span, 'orado por 2 meses')
check('respondido no mesmo dia e em um dia: "1 h" e "1 dia"', [answeredRow(respondido('x', 'x', 1, 1, 'sim')).span, answeredRow(respondido('x', 'x', 2, 1, 'se_mova')).span, answeredRow(respondido('x', 'x', 2, 1, 'se_mova')).badge], ['orado por 1 h', 'orado por 1 dia', 'Se mova'])
check('toque no cartão: um pedido ativo (meu ou de outra pessoa) abre a folha do pedido; um já respondido, o detalhe', [cardTap(a), cardTap(b), cardTap(d), cardTap(comRespondidos.find(p => p.id === 'r2'))], ['folha', 'folha', 'folha', 'detalhe'])
// Na aba Ativos, as tags da pessoa filtram a lista.
check('filtro por tag: "Todas", cada tag com pedido e "Sem tag"; os de grupo só em "Todas"', (v => [v.options, v.current, v.rows.map(r => r.id)])(ativosByTag(comGrupos, comMarcas)), [[{ key: 'todas', label: 'Todas' }, { key: 'tag:t1', label: 'Família · 1' }, { key: 'tag:t3', label: 'Saúde · 2' }, { key: 'semtag', label: 'Sem tag · 1' }], 'todas', ['a', 'b', 'c', 'd', 'e', 'h', 'i']])
check('filtro por tag: uma tag só os pedidos dela; um filtro que sumiu cai em "Todas"', [ativosByTag(comGrupos, comMarcas, 'tag:t3').rows.map(r => r.id), ativosByTag(comGrupos, comMarcas, 'semtag').rows.map(r => r.id), ativosByTag(comGrupos, comMarcas, 'tag:t2').current], [['a', 'd'], ['e'], 'todas'])
check('sem tag nenhuma em uso não há o que filtrar: sem opções, todos os ativos', (v => [v.options, v.rows.length])(ativosByTag(comGrupos, EMPTY_TAGS)), [[], 7])
check('em cima do pedido, na lista: a origem e a tag que a pessoa pôs nele', [pedidoLabel(c, comMarcas), pedidoLabel(d, comMarcas), pedidoLabel(e, comMarcas), pedidoLabel(b, assignTag(comMarcas, 'b', 't1')), pedidoLabel({ ...b, isMine: true, origin: 'mine' }, comMarcas)], [{ kind: 'mine', text: 'Meu · Família' }, { kind: 'friend', text: 'Marina · Saúde' }, { kind: 'friend', text: 'Anônimo' }, { kind: 'group', text: 'Grupo Semente' }, { kind: 'mine', text: 'Meu · Grupo Semente' }])
check('comentários na linha da lista: plural, singular e nenhum', [commentsLine(2), commentsLine(1), commentsLine(0), supportLine({ ...b, commentCount: 2 }, { list: true, now: agora }), supportLine({ ...a, commentCount: 1 }, { list: true, now: agora }), supportLine({ ...b, commentCount: 2 }, { now: agora })], ['2 comentários', '1 comentário', '', 'Há 2 dias · 5 pessoas já oraram · 2 comentários', 'Orando há 24 dias · orei hoje · 1 comentário', '5 pessoas já oraram'])
// O cartão "orações pelos outros" — a família "Oração pelos outros".
check('47 orações (o quadro O1): "Faltam 3 para "Cinquenta orações"", barra em 92,5%', (c => [c.value, c.caption, c.line, c.progress])(othersCard(47)), ['47', 'orações pelos outros', 'Faltam 3 para "Cinquenta orações"', 0.925])
check('"Falta 1 para …", singular "1 oração", e do zero', [othersCard(49).line, othersCard(1).caption, othersCard(0).line, othersCard(0).progress, othersCard(10).line], ['Falta 1 para "Cinquenta orações"', 'oração pelos outros', 'Faltam 10 para "Dez orações"', 0, 'Faltam 40 para "Cinquenta orações"'])
check('último degrau: a segunda linha vira o nome dele e a barra some', (c => [c.value, c.line, c.progress])(othersCard(1200)), ['1.200', 'Intercessor', null])
check('a contagem é a da família: minhas marcas em pedidos de outras pessoas (uma por pedido por dia)', [othersPrayedCount(marcas, new Set(['a', 'c'])), othersPrayedCount([...marcas, { prayer_request_id: 'd', prayed_date: '2026-11-11' }], new Set(['a', 'c'])), othersPrayedCount(null, new Set())], [1, 2, null])

// ── Fazer um pedido (O2) ────────────────────────────────────────────────
check('"Só eu" é o padrão de "Quem vê"', [DEFAULT_WHO_SEES, requestFormState().publishing, requestFormState({ body: 'x' }).button], ['only_me', false, 'Guardar pedido'])
const grupos2 = [{ groupId: 'g1', name: 'Grupo Semente' }, { groupId: 'g2', name: 'Célula de quinta' }]
const quemVe = (choice, groups = grupos2) => whoSeesOptions({ groups, memberCounts: { g1: 6, g2: 1 }, friendsCount: 12, choice })
check('"Quem vê": três blocos, sempre os mesmos — Só eu · Meus amigos · Grupo', quemVe('only_me').options, [{ key: 'only_me', title: 'Só eu', sub: 'no seu diário', on: true }, { key: 'friends', title: 'Meus amigos', sub: '12 pessoas', on: false }, { key: 'group', title: 'Grupo', sub: '2 grupos', on: false }])
check('"Grupo" escolhido: aparece "Qual grupo", com os grupos da pessoa; fora dele, não', [quemVe('group').groupOptions.map(o => [o.key, o.title, o.sub, o.on]), quemVe('group:g2').groupOptions.map(o => o.on), quemVe('group:g2').options.map(o => o.on), quemVe('friends').groupOptions], [[['group:g1', 'Grupo Semente', '6 pessoas', false], ['group:g2', 'Célula de quinta', '1 pessoa', false]], [false, true], [false, false, true], []])
check('o toque em "Grupo": com vários, espera a pessoa dizer qual; com um só, já escolhe; mantém o que já estava escolhido', [pickWhoSees('group', { groups: grupos2, choice: 'only_me' }), pickWhoSees('group', { groups: grupos2.slice(0, 1), choice: 'friends' }), pickWhoSees('group', { groups: grupos2, choice: 'group:g2' }), pickWhoSees('friends', { groups: grupos2, choice: 'group:g2' }), pickWhoSees('group', { groups: [], choice: 'only_me' })], ['group', 'group:g1', 'group:g2', 'friends', 'group'])
check('"Grupo" sem dizer qual não publica; sem grupo nenhum, o aviso', [requestFormState({ body: 'x', choice: 'group' }).canSubmit, requestFormState({ body: 'x', choice: 'group:g1' }).canSubmit, quemVe('group', []).noGroups, quemVe('group', []).options[2].sub, quemVe('only_me', []).noGroups], [false, true, 'Você ainda não participa de nenhum grupo. Entre em um na Comunidade para pedir oração ali.', 'nenhum ainda', null])
check('a linha das tags some num pedido de grupo (esses se separam por grupo)', [requestFormState({ choice: 'only_me' }).showTags, requestFormState({ choice: 'friends' }).showTags, requestFormState({ choice: 'group' }).showTags, requestFormState({ choice: 'group:g1' }).showTags], [true, true, false, false])
check('plurais: "1 grupo", "1 pessoa" e "0 pessoas"', [whoSeesOptions({ groups: grupos2.slice(0, 1), friendsCount: 1 }).options.map(o => o.sub), whoSeesOptions().options.map(o => o.sub)], [['no seu diário', '1 pessoa', '1 grupo'], ['no seu diário', '0 pessoas', 'nenhum ainda']])
const frase = 'Meu pai começa o tratamento na terça e eu estou com medo.'
check('estado 1 — "Só eu" (o quadro O2): guarda, sem cartão de anonimato', requestFormState({ body: frase, choice: 'only_me' }), { publishing: false, showAnonymous: false, showTags: true, button: 'Guardar pedido', note: 'Fica só com você, no seu diário de oração. Para pedir oração a outras pessoas, escolha seus amigos ou um grupo acima.', counter: '57 / 240', over: false, canSubmit: true })
check('estado 2 — um grupo escolhido: publica, com "Publicar sem meu nome" e o aviso do número', (st => [st.publishing, st.showAnonymous, st.button, st.note])(requestFormState({ body: frase, choice: 'group:g1' })), [true, true, 'Publicar pedido', 'Você recebe só o número de pessoas que oraram, nunca os nomes. Pode encerrar o pedido quando quiser.'])
check('"Meus amigos" também é publicar', requestFormState({ body: frase, choice: 'friends' }).button, 'Publicar pedido')
check('botão desabilitado com o campo vazio, só com espaços, ou acima de 240', [requestFormState({ body: '' }).canSubmit, requestFormState({ body: '   \n' }).canSubmit, requestFormState({ body: 'a'.repeat(241) }).canSubmit, requestFormState({ body: 'a'.repeat(241) }).over, requestFormState({ body: 'a'.repeat(240) }).canSubmit, MAX_PEDIDO], [false, false, false, true, true, 240])
check('o que é gravado com "Só eu": nunca leva grupo nem anonimato, mesmo se a chave ficou ligada', requestPayload({ body: `  ${frase} `, choice: 'only_me', anonymous: true }), { body: frase, scope: 'only_me', groupId: null, anonymous: false })
check('só publica com um grupo (ou os amigos) escolhido', [requestPayload({ body: frase }), requestPayload({ body: frase, choice: 'group:g1' }), requestPayload({ body: frase, choice: 'group:g1', anonymous: true }), requestPayload({ body: frase, choice: 'friends' })], [{ body: frase, scope: 'only_me', groupId: null, anonymous: false }, { body: frase, scope: 'group', groupId: 'g1', anonymous: false }, { body: frase, scope: 'group', groupId: 'g1', anonymous: true }, { body: frase, scope: 'friends', groupId: null, anonymous: false }])
const folhaPedido = ler('components/pedidos/FolhaFazerPedido.jsx')
check('a folha abre em "Só eu" (salvo de dentro de um grupo) e com "Publicar sem meu nome" desligado — nada é lembrado', [/initialChoice = DEFAULT_WHO_SEES/.test(folhaPedido), /useState\(initialChoice\)/.test(folhaPedido), /const \[anonymous, setAnonymous\] = useState\(false\)/.test(folhaPedido), /localStorage|sessionStorage|defaultGroupId|lastChoice/.test(folhaPedido)], [true, true, true, false])
check('de dentro do grupo, a folha já vem com o grupo escolhido', /initialChoice=\{`group:\$\{groupId\}`\}/.test(ler('components/comunidade/GrupoOracao.jsx')), true)
check('a gravação recebe o que requestPayload devolve — a tag não vai junto: é só de quem criou', [/api\.createPrayerRequest\(requestPayload\(\{ body, choice, anonymous \}\)\)/.test(folhaPedido), /tagId|category/.test(JSON.stringify(requestPayload({ body: frase, choice: 'friends' })))], [true, false])
check('a tela recebe o id do pedido criado e a tag escolhida, e põe a tag nele', [/onCreated\?\.\(\{ id: id \?\? null, tagId: chosenTag \}\)/.test(folhaPedido), /\.select\('id'\)\s*\.single\(\)/.test(store), /if \(id && tagId\) pedidos\.marcarTag\(id, tagId\)/.test(ler('components/pedidos/FolhasDePedidos.jsx'))], [true, true, true])
check('a tag é opcional: nenhuma vem escolhida', /const \[tagId, setTagId\] = useState\(null\)/.test(folhaPedido), true)

// ── Como Deus respondeu? (O3) ───────────────────────────────────────────
check('as cinco respostas, na ordem da grade, com os apoios', answerOptions().map(o => `${o.title} / ${o.sub}`), ['Sim / Veio como eu pedi', 'Não / Ele fechou a porta', 'Espere / Ainda não é o tempo', 'Aprenda / A situação ficou; eu mudei', 'Se mova / A resposta pedia um passo meu'])
check('nenhuma vem escolhida: botão "Guardar o pedido", desabilitado', [answerSheetState(null), answerSheetState(undefined).canSave], [{ canSave: false, keepsActive: false, button: 'Guardar o pedido' }, false])
check('"Sim", "Não", "Aprenda", "Se mova": guardam o pedido', ['sim', 'nao', 'aprenda', 'se_mova'].map(k => answerSheetState(k)), Array(4).fill({ canSave: true, keepsActive: false, button: 'Guardar o pedido' }))
check('"Espere" mantém o pedido ativo e o botão diz "Seguir orando"', answerSheetState('espere'), { canSave: true, keepsActive: true, button: 'Seguir orando' })
check('"Espere" não chama o servidor: o pedido não muda', /if \(response === 'espere'\) return/.test(store), true)
check('"Orado por 24 dias · 9 vezes" (o quadro O3)', prayedSummary(a, agora), 'Orado por 24 dias · 9 vezes')
check('"Orado por 1 dia · 1 vez"; meses; sem marca nenhuma, só o tempo', [prayedSummary(meu('x', 'x', 1, { diasOrados: 1 }), agora), prayedSummary(meu('x', 'x', 92, { diasOrados: 40 }), agora), prayedSummary(c, agora)], ['Orado por 1 dia · 1 vez', 'Orado por 3 meses · 40 vezes', 'Orado por 3 meses'])

// ── Privacidade ─────────────────────────────────────────────────────────
// Quem pediu vê só o número: nenhum pedido carrega quem orou, nem o id de
// outra pessoa.
const chavesProibidas = ['userId', 'user_id', 'author_id', 'prayedBy', 'sharers', 'names']
check('nenhum pedido da lista carrega id ou nome de quem orou', lista.flatMap(p => Object.keys(p).filter(k => chavesProibidas.includes(k))), [])
check('o número de quem orou é só um número', lista.every(p => typeof p.prayCount === 'number'), true)
check('pedido de amigo publicado sem nome: o nome de quem pediu não passa', [lista[4].authorName, originLabel(lista[4]).text], ['', 'Anônimo'])
check('pedido de grupo: a origem é o grupo, nunca o nome de quem pediu', [lista[1].authorName, originLabel(lista[1]).text], ['', 'Grupo Semente'])
// O armazenamento só lê as PRÓPRIAS marcas de "orei" e nunca nomes de quem orou.
const leituras = [...store.matchAll(/\.from\('group_prayer_intentions'\)\s*\.select\([^)]*\)([\s\S]*?)(?:\n\s*if|\n\s*return)/g)]
check('toda leitura das marcas de "orei" filtra pela própria pessoa', [leituras.length > 0, leituras.every(m => /\.eq\('user_id', userId\)/.test(m[1]))], [true, true])

// ── O "orei" é um só ────────────────────────────────────────────────────
// A Súplica (S2) marca pelo mesmo caminho da lista de pedidos: pedidos/
// orei.js. Nenhuma peça dela fala direto com a gravação.
const orei = ler('pedidos/orei.js')
check('orei.js é quem grava e desfaz a marca', [/markPraying\(request\.id\)/.test(orei), /unmarkPrayingToday\(request\.id\)/.test(orei)], [true, true])
check('orar por pedido próprio não avisa a família "Oração pelos outros"', /function notify\(request\) \{\s*if \(!countsForOthers\(request\)\) return/.test(orei), true)
const pecasDaSuplica = ['screens/PrayerScreen.jsx', 'components/passos/PedidosDaSuplica.jsx', 'components/passos/FolhaPedidosDaSuplica.jsx', 'components/passos/LinhaDoPedido.jsx', 'pedidos/usePedidos.js', 'pedidos/pedidosApi.js']
check('a Súplica não chama a gravação por fora do orei.js', pecasDaSuplica.filter(f => /markPraying|unmarkPrayingToday|group_prayer_intentions/.test(ler(f))), [])
check('a lista de pedidos usa o orarPor/desfazerOrei do orei.js', /orar: orarPor,\s*desfazer: desfazerOrei/.test(ler('pedidos/pedidosApi.js')), true)
// Uma vez por pedido por dia: a marca é (pedido, pessoa, dia do aparelho) e repetir não cria outra.
check('a gravação é uma por pedido por dia, no dia do aparelho', [/prayed_date: dateKey\(\)/.test(store), /onConflict: 'prayer_request_id,user_id,prayed_date', ignoreDuplicates: true/.test(store)], [true, true])
check('desfazer só apaga a própria marca de hoje', /\.delete\(\)\s*\.eq\('prayer_request_id', requestId\)\s*\.eq\('user_id', userId\)\s*\.eq\('prayed_date', dateKey\(\)\)/.test(store), true)
// Fora do orei.js, ninguém grava a marca: lista, detalhe do pedido e aba de oração dos grupos.
const fontes = readdirSync(new URL('../src/', import.meta.url), { recursive: true }).filter(f => /\.(jsx?|mjs)$/.test(String(f))).map(String)
check('em todo o app, só o orei.js (e o próprio armazenamento) chama markPraying', fontes.filter(f => /markPraying\(/.test(ler(f))).sort(), ['groups/prayerRequestsStore.js', 'pedidos/orei.js'])
const telaLista = ler('screens/PrayerRequestsScreen.jsx')
const cartao = ler('components/pedidos/CartaoDoPedido.jsx')
check('a lista (O1) marca pelo mesmo caminho da Súplica', [/usePedidos\(/.test(telaLista), /onOrar=\{pedidos\.orar\}/.test(telaLista), /markPraying|group_prayer_intentions/.test(telaLista + cartao)], [true, true, false])
check('o botão da lista não desmarca: só chama o "orei" quando ainda não orei hoje', [/if \(!pedido\.prayedToday\) onOrar\(pedido\)/.test(cartao), /onDesfazer|desfazer/.test(telaLista + cartao)], [true, false])
check('um botão por pedido: "orei", com aria-pressed; sem "Orei por isso" nem "Arquivar"', [(cartao.match(/aria-label=\{t\('pedidosTx\.prayedAria'\)\}/g) ?? []).length, /aria-pressed=\{pedido\.prayedToday\}/.test(cartao), /Orei por isso|Arquivar/.test(cartao + telaLista)], [1, true, false])
check('a lista e os cartões só mostram contagem — nenhum nome de quem orou', /prayedBy|sharers|quemOrou/.test(telaLista + cartao + ler('components/pedidos/BlocoRespondidos.jsx')), false)
// A Súplica não mostra nome de quem orou nem abre comentário.
const suplica = ler('components/passos/PedidosDaSuplica.jsx') + ler('components/passos/LinhaDoPedido.jsx') + ler('components/passos/FolhaPedidosDaSuplica.jsx')
check('a Súplica só mostra texto, origem e contagem — sem nomes de quem orou, sem comentários', /prayedBy|comment|Comment/.test(suplica), false)
// Ver todos os pedidos não sai da oração: o rótulo e "Ver os {n}" abrem a
// folha; só a saída secundária da folha pausa e vai à lista.
const telaOracao = ler('screens/PrayerScreen.jsx')
check('o cartão da Súplica abre a folha (na seção de onde a pessoa veio), não a lista', [/onOpenAll=\{key => \{ setRequestsSheetTab\(key \?\? 'todos'\); setRequestsSheetOpen\(true\) \}\}/.test(telaOracao), /onOpenAll=\{[^}]*pause\(\)/.test(telaOracao)], [true, false])
check('a folha tem o relógio da etapa e só a "lista completa" pausa a oração', [/<FolhaPedidosDaSuplica[\s\S]*?clock=\{stageTimer\}/.test(telaOracao), /onOpenFullList=\{\(\) => \{ setRequestsSheetOpen\(false\); pauseToLeave\(\); onNavigate\?\.\('prayerRequests'\) \}\}/.test(telaOracao)], [true, true])
// Os pedidos são clicáveis (pedido dela, 2026-12-16): o toque no texto abre
// o pedido por cima da oração, sem pausar; só ir aos comentários pausa.
const linha = ler('components/passos/LinhaDoPedido.jsx')
const folhaDoPedido = ler('components/passos/FolhaDoPedido.jsx')
check('a linha do pedido tem dois alvos: o texto (abre) e o check (orei)', [/onClick: \(\) => onOpen\(p\)/.test(linha), /aria-pressed=\{p\.prayedToday\}/.test(linha)], [true, true])
const folhas = ler('components/pedidos/FolhasDePedidos.jsx')
check('o cartão e a folha abrem o pedido por cima da oração, sem pausar', [(telaOracao.match(/onOpenPedido=\{folhas\.openPedido\}/g) ?? []).length, /<FolhasDePedidos[\s\S]*?clock=\{stageTimer\} inPrayer/.test(telaOracao), /openPedido: p => setOpenId\(p\.id\)/.test(folhas)], [2, true, true])
check('do pedido aberto, só os comentários saem da oração — e pausam antes', /onOpenComments=\{onOpenRequest \? p => \{ setRequestsSheetOpen\(false\); pauseToLeave\(\); onOpenRequest\(p\) \} : undefined\}/.test(telaOracao), true)
check('o pedido aberto marca pelo mesmo "orei" e não mostra quem orou', [/suplicaToggle\(p, sessionMarks\)/.test(folhaDoPedido), /markPraying|unmarkPrayingToday|group_prayer_intentions|prayedBy/.test(folhaDoPedido)], [true, false])
// As tags são só da pessoa: ficam na linha dela em user_data, não no pedido.
const tagsStore = ler('pedidos/tagsStore.js')
const migTags = readFileSync(new URL('../supabase/migrations/0106_tags_dos_pedidos.sql', import.meta.url), 'utf8')
check('as tags ficam em user_data.prayer_tags (só a pessoa lê) — nada é gravado no pedido', [/updateRow\(\{ prayer_tags: clean \}\)/.test(tagsStore), /alter table public\.user_data\s+add column if not exists prayer_tags jsonb not null default '\{\}'::jsonb/.test(migTags), /group_prayer_requests\s+add column|category/.test(migTags + store)], [true, true, false])
check('gravar tags lê o que está no servidor antes (duas telas montadas não se sobrescrevem) e a tela relê ao voltar a aparecer', [/withRowLock\(async \(\) => \{\s+const row = await fetchRow\(\)/.test(tagsStore), /changeTags: changePrayerTags/.test(ler('pedidos/pedidosApi.js')), /api\.changeTags\(change\)/.test(ler('pedidos/usePedidos.js')), /enabled: acts && !!session\.hasPremium, active \}/.test(ler('screens/PrayerScreen.jsx'))], [true, true, true, true])
check('as tags são editáveis e isso fica à vista: a pílula "Editar tags" no cartão, na folha, na lista e onde se escolhe a tag', ['components/passos/PedidosDaSuplica.jsx', 'components/passos/FolhaPedidosDaSuplica.jsx', 'screens/PrayerRequestsScreen.jsx', 'components/pedidos/SeletorDeTag.jsx'].map(f => /editTags/.test(ler(f)) && /name="Pencil"/.test(ler(f))), [true, true, true, true])
check('a folha das tags renomeia e apaga; apagar pede confirmação', (f => [/onRename\(tag\.id, draft\)/.test(f), /setConfirmId\(tag\.id\)/.test(f), /setConfirmId\(null\); onDelete\(tag\.id\)/.test(f)])(ler('components/pedidos/FolhaDeTags.jsx')), [true, true, true])
// Apagar um pedido meu quando quiser (inclusive o publicado num grupo).
check('apagar um pedido: só no que é meu, com confirmação, pela gravação que a RLS guarda', [/view\.canDelete && onDelete && \(confirming \?/.test(folhaDoPedido), /remove: request => deletePrayerRequest\(request\.id\)/.test(ler('pedidos/pedidosApi.js')), /onDelete=\{pedidos\.apagar\}/.test(folhas)], [true, true, true])
// Fora do plano: a lista de pedidos usa as mesmas folhas, sem relógio e sem desfazer.
check('a lista de pedidos (fora do plano) abre as mesmas folhas; só na oração o "orei" desfaz', [/<FolhasDePedidos/.test(telaLista), /inPrayer/.test(telaLista), /sessionMarks=\{inPrayer \? pedidos\.sessionMarks : undefined\}/.test(folhas)], [true, false, true])
check('o cartão e a folha usam a mesma linha de pedido', [/<LinhaDoPedido\s/.test(ler('components/passos/PedidosDaSuplica.jsx')), /<LinhaDoPedido\s/.test(ler('components/passos/FolhaPedidosDaSuplica.jsx'))], [true, true])

// ── Em inglês ─────────────────────────────────────────────────────────
check('en: origem e linha de apoio', [originLabel({ origin: 'mine' }, 'en').text, originLabel({ origin: 'friend', anonymous: true }, 'en').text, peopleLine(0, 'en'), peopleLine(1, 'en'), peopleLine(5, 'en')], ['Mine', 'Anonymous', 'No one has prayed yet', '1 person has prayed', '5 people have prayed'])
check('en: linha de apoio de um pedido meu', supportLine({ origin: 'mine', createdAt: new Date(agora - 3 * 86400000).toISOString(), prayedToday: true, commentCount: 2 }, { list: true, now: agora, lang: 'en' }), 'Praying for 3 days · prayed today · 2 comments')
check('en: contador e "ver todos" da súplica', [prayedCounter(1, 3, 'en'), suplicaView(lista, { lang: 'en' }).counter.endsWith('prayed')], ['1 of 3 prayed', true])
check('en: a folha da súplica', [suplicaSheetTabs(comGrupos, comMarcas, 'en').map(x => x.label), suplicaSheetView(tres.map(p => ({ ...p, prayedToday: true })), { lang: 'en' }).allPrayed], [['All · 7', 'Família · 1', 'Saúde · 2', 'No tag · 1', 'Grupo Semente · 2', 'Célula de quinta · 1'], "You've prayed for every request today."])
check('en: seções e o pedido aberto', [pedidoSections(comGrupos, comMarcas, 'en').personal[1].counter, suplicaSheetView(comGrupos, { tags: comMarcas, lang: 'en' }).groupsLabel, pedidoDetail(c, { sessionMarks: new Set(), lang: 'en' }).button, ativosByTag(comGrupos, comMarcas, 'todas', 'en').options[0].label], ['1 of 2', 'From groups', 'I prayed for this request', 'All'])
check('en: abas', pedidosTabs(lista, 'en').map(x => x.label.split(' · ')[0]).slice(0, 3), ['Active', 'Answered', 'Group'])
check('en: respostas', answerOptions('en').map(o => o.title), ['Yes', 'No', 'Wait', 'Learn', 'Move'])
check('en: formulário', [requestFormState({ body: 'x', choice: 'friends', lang: 'en' }).button, requestFormState({ body: 'x', lang: 'en' }).button, whoSeesOptions({ friendsCount: 1, lang: 'en' }).options.map(o => `${o.title}/${o.sub}`)], ['Post request', 'Save request', ['Only me/in your journal', 'My friends/1 person', 'Group/none yet']])
check('en: folha da resposta', [answerSheetState('espere', 'en').button, answerSheetState('sim', 'en').button, commentsLine(1, 'en'), commentsLine(3, 'en')], ['Keep praying', 'Save the request', '1 comment', '3 comments'])
check('en: cartão "orações pelos outros"', [othersCard(1, 'en').caption, othersCard(47, 'en').caption], ['prayer for others', 'prayers for others'])

// ── No grupo: encerrar pergunta como Deus respondeu, e há comentários ──
const telaDoGrupo = ler('components/comunidade/GrupoOracao.jsx')
check('grupo: "Encerrar pedido" abre "Como Deus respondeu?", com a saída sem responder', [/onClick=\{\(\) => setAnswering\(r\)\}>\{L\('closeRequest'\)\}/.test(telaDoGrupo), /onCloseOnly=/.test(telaDoGrupo)], [true, true])
check('grupo: cada pedido leva aos comentários', [/<PrayerRequestDetailScreen /.test(telaDoGrupo), (telaDoGrupo.match(/\{comments\(r\)\}/g) ?? []).length], [true, 2])
check('grupo: "Espere" não arquiva', /if \(response !== 'espere'\) \{ await api\.archive\(/.test(telaDoGrupo), true)
check('encerrado sem resposta não vira "Sim"', [answeredRow({ id: 'x', body: 'b', createdAt: new Date().toISOString() }).badge, answeredRow({ id: 'x', body: 'b', createdAt: new Date().toISOString() }, 'en').badge, /\?\? 'closedTag'/.test(ler('screens/PrayerRequestDetailScreen.jsx'))], ['Encerrado', 'Closed', true])

if (failures > 0) { console.error(`\n${failures} teste(s) falharam.`); process.exit(1) }
console.log('\nTodos os testes dos pedidos (parte pura) passaram.')
