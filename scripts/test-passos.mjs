// Testes das telas de dentro do plano (handoff-passos-pedidos-53-54),
// parte pura: barra do dia, cabeçalho, relógio e a oração ACTS.
// node scripts/test-passos.mjs
import { readFileSync } from 'node:fs'
import {
  stepPosition, dayBarSegments, dayBarAria, stepSubtitle, clockDisplay, clockAria,
  actsTrail, actsTrailAria, stageMinutes, stageCardLabel, actsFooter, starterText, insertStarter, stageClock, stageClockAria,
} from '../src/passos/passosMath.js'
import { PRAYER_STAGES } from '../src/prayer/prayerStages.js'
import { readingThread } from '../src/biblia/bibliaMath.js'
import { minutesHeadline, readingLabel, dayRows, dayNumbers, dayPhrase, studyDayDone } from '../src/passos/diaConcluidoMath.js'
import { reflectionQuestions, reflectionView, answerPreview, reflectionFinishLabel, passageCard, combineQaText } from '../src/passos/reflexaoMath.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : `\n    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`}`)
}

// ── Barra do dia e cabeçalho ────────────────────────────────────────────
const hoje = ['prayer', 'reading', 'reflection']
const minutos = { prayer: 10, reading: 15, study: 15, reflection: 5 }
check('posição do passo: "1 de 3", "2 de 3", "3 de 3"', hoje.map(k => { const p = stepPosition(hoje, k); return `${p.n} de ${p.total}` }), ['1 de 3', '2 de 3', '3 de 3'])
check('passo fora do plano de hoje aparece sozinho', [stepPosition(['reading'], 'prayer'), stepPosition([], 'prayer'), stepPosition(undefined, 'reflection').total], [{ keys: ['prayer'], n: 1, total: 1 }, { keys: ['prayer'], n: 1, total: 1 }, 1])
check('barra na oração (S1): o primeiro é agora, os outros por vir; flex = minutos', dayBarSegments({ todaysSteps: hoje, minutes: minutos, dayEntry: {}, current: 'prayer' }), [{ key: 'prayer', minutes: 10, status: 'now' }, { key: 'reading', minutes: 15, status: 'upcoming' }, { key: 'reflection', minutes: 5, status: 'upcoming' }])
check('barra na leitura (S3): oração feita, leitura agora', dayBarSegments({ todaysSteps: hoje, minutes: minutos, dayEntry: { prayer: true }, current: 'reading' }).map(s => s.status), ['done', 'now', 'upcoming'])
check('barra na reflexão (S4): os dois primeiros feitos', dayBarSegments({ todaysSteps: hoje, minutes: minutos, dayEntry: { prayer: true, reading: true }, current: 'reflection' }).map(s => s.status), ['done', 'done', 'now'])
check('refazer um passo já feito: ele é o "agora", não "feito"', dayBarSegments({ todaysSteps: hoje, minutes: minutos, dayEntry: { prayer: true, reading: true, reflection: true }, current: 'prayer' }).map(s => s.status), ['now', 'done', 'done'])
check('fora de ordem: reflexão antes da leitura', dayBarSegments({ todaysSteps: hoje, minutes: minutos, dayEntry: { prayer: true }, current: 'reflection' }).map(s => s.status), ['done', 'upcoming', 'now'])
check('dia de estudo: quatro segmentos', dayBarSegments({ todaysSteps: ['prayer', 'reading', 'study', 'reflection'], minutes: minutos, dayEntry: {}, current: 'prayer' }).map(s => s.minutes), [10, 15, 15, 5])
check('minutos faltando não quebram a barra', dayBarSegments({ todaysSteps: ['prayer'], minutes: undefined, dayEntry: null, current: 'prayer' }), [{ key: 'prayer', minutes: 1, status: 'now' }])
check('texto alternativo da barra', [dayBarAria(hoje, 'prayer'), dayBarAria(hoje, 'reflection'), dayBarAria([], 'reading')], ['Passo 1 de 3, Oração', 'Passo 3 de 3, Reflexão', 'Passo 1 de 1, Leitura'])
check('linha do cabeçalho: "Passo 1 de 3 · ACTS"', [stepSubtitle(hoje, 'prayer', 'ACTS'), stepSubtitle(hoje, 'reflection', 'com perguntas'), stepSubtitle(['prayer'], 'prayer', 'ACTS'), stepSubtitle(hoje, 'reading')], ['Passo 1 de 3 · ACTS', 'Passo 3 de 3 · com perguntas', 'Passo 1 de 1 · ACTS', 'Passo 2 de 3'])

// ── Relógio ─────────────────────────────────────────────────────────────
check('relógio: o tempo que falta', [clockDisplay(600, 134), clockDisplay(600, 0), clockDisplay(600, 599.6)], [{ text: '07:46', overtime: false }, { text: '10:00', overtime: false }, { text: '00:00', overtime: false }])
check('relógio: zerado, conta para cima', clockDisplay(600, 675), { text: '01:15', overtime: true })
check('leitor de tela ouve minutos, não segundos', [clockAria(600, 134, true), clockAria(600, 139, true)], ['Faltam 8 minutos. Toque para pausar.', 'Faltam 8 minutos. Toque para pausar.'])
check('leitor de tela: singular, pausado e tempo encerrado', [clockAria(600, 545, true), clockAria(600, 134, false), clockAria(600, 600, true), clockAria(600, 700, true)], ['Falta 1 minuto. Toque para pausar.', 'Faltam 8 minutos. Relógio pausado. Toque para continuar.', 'Tempo previsto encerrado. Toque para pausar.', 'Tempo previsto encerrado há 2 minutos. Toque para pausar.'])

// ── ACTS ────────────────────────────────────────────────────────────────
check('as quatro etapas, nesta ordem', PRAYER_STAGES.map(s => s.title.pt), ['Adoração', 'Confissão', 'Gratidão', 'Súplica'])
check('trilha na Confissão (S1): feita, atual, por vir, por vir', actsTrail(PRAYER_STAGES, 1), [{ id: 'adoracao', name: 'Adoração', status: 'done' }, { id: 'confissao', name: 'Confissão', status: 'now' }, { id: 'gratidao', name: 'Gratidão', status: 'upcoming' }, { id: 'suplica', name: 'Súplica', status: 'upcoming' }])
check('trilha na Súplica (S2): três feitas, a última atual', actsTrail(PRAYER_STAGES, 3).map(s => s.status), ['done', 'done', 'done', 'now'])
check('trilha na Adoração: a primeira atual', actsTrail(PRAYER_STAGES, 0).map(s => s.status), ['now', 'upcoming', 'upcoming', 'upcoming'])
check('texto alternativo da trilha', [actsTrailAria(PRAYER_STAGES, 1), actsTrailAria(PRAYER_STAGES, 3)], ['Etapa 2 de 4, Confissão', 'Etapa 4 de 4, Súplica'])
check('minutos da etapa: "2,5" · "3" · "3,8" · "1,3"', [stageMinutes(150), stageMinutes(180), stageMinutes(225), stageMinutes(75), stageMinutes(0)], ['2,5', '3', '3,8', '1,3', '0'])
check('rótulo do cartão preto', [stageCardLabel(1, 4, 150), stageCardLabel(3, 4, 150), stageCardLabel(0, 4, 300)], ['Etapa 2 de 4 · 2,5 min', 'Etapa 4 de 4 · 2,5 min', 'Etapa 1 de 4 · 5 min'])
check('rodapé: o botão nomeia a próxima etapa', [0, 1, 2].map(i => actsFooter(PRAYER_STAGES, i)), [{ skip: 'Pular', last: false, primary: 'Confissão' }, { skip: 'Pular', last: false, primary: 'Gratidão' }, { skip: 'Pular', last: false, primary: 'Súplica' }])
check('rodapé na Súplica: "Terminar a oração"', actsFooter(PRAYER_STAGES, 3), { skip: 'Pular', last: true, primary: 'Terminar a oração' })

// Textos fixos das etapas.
const confissao = PRAYER_STAGES[1]
check('Confissão: a orientação do quadro S1', confissao.explanation.pt, 'Diga o que pesa, com nome. Não é para se acusar — é para entregar. Nada do que você contar aqui é novidade para Deus.')
check('Confissão: as três frases do quadro S1', confissao.starters.pt, ['Senhor, eu errei em…', 'Tenho carregado sozinho…', 'Me ajuda a largar…'])
check('Súplica: a orientação do quadro S2, e sem frases de começo', [PRAYER_STAGES[3].explanation.pt, PRAYER_STAGES[3].starters], ['Peça. Pelos seus e pelos outros. Marque o pedido depois de orar por ele.', undefined])
check('as três primeiras etapas têm três frases de começo, todas com reticências', PRAYER_STAGES.slice(0, 3).map(s => [s.starters.pt.length, s.starters.pt.every(x => x.endsWith('…'))]), [[3, true], [3, true], [3, true]])

// ── Pastilhas de frase ──────────────────────────────────────────────────
check('a frase entra sem as reticências', [starterText('Senhor, eu errei em…'), starterText('Senhor, eu errei em...'), starterText('Sem reticências')], ['Senhor, eu errei em', 'Senhor, eu errei em', 'Sem reticências'])
check('campo vazio: recebe a frase, com o cursor pronto no fim', [insertStarter('', 'Senhor, eu errei em…'), insertStarter('   \n', 'Senhor, eu errei em…'), insertStarter(undefined, 'Me ajuda a largar…')], ['Senhor, eu errei em ', 'Senhor, eu errei em ', 'Me ajuda a largar '])
check('campo com texto: a frase entra numa linha nova', insertStarter('Hoje foi difícil.', 'Me ajuda a largar…'), 'Hoje foi difícil.\nMe ajuda a largar ')
check('a mesma frase de novo, logo depois de posta, não repete', [insertStarter('Senhor, eu errei em ', 'Senhor, eu errei em…'), insertStarter('Hoje foi difícil.\nMe ajuda a largar ', 'Me ajuda a largar…')], ['Senhor, eu errei em ', 'Hoje foi difícil.\nMe ajuda a largar '])
check('a mesma frase depois de a pessoa completar entra de novo, em linha nova', insertStarter('Senhor, eu errei em casa.', 'Senhor, eu errei em…'), 'Senhor, eu errei em casa.\nSenhor, eu errei em ')
check('duas frases diferentes em sequência', insertStarter(insertStarter('', 'Senhor, eu errei em…'), 'Tenho carregado sozinho…'), 'Senhor, eu errei em\nTenho carregado sozinho ')

// ── S3: a leitura com relógio ───────────────────────────────────────────
check('fio da leitura do plano: "Passo 2 de 3 · 40 de 50 lidos"', readingThread({ lidos: 40, total: 50 }, { step: stepSubtitle(hoje, 'reading') }), { ratio: 0.8, text: 'Passo 2 de 3 · 40 de 50 lidos' })
check('fio: singular, nada lido e leitura fora dos passos de hoje', [readingThread({ lidos: 1, total: 4 }, { step: stepSubtitle(hoje, 'reading') }).text, readingThread({ lidos: 0, total: 150 }, { step: stepSubtitle(['prayer', 'reading', 'study', 'reflection'], 'reading') }).text, readingThread({ lidos: 3, total: 3 }, { step: stepSubtitle(['prayer'], 'reading') }).text], ['Passo 2 de 3 · 1 de 4 lido', 'Passo 2 de 4 · 0 de 150 lidos', 'Passo 1 de 1 · 3 de 3 lidos'])
check('fio da leitura livre continua como era', [readingThread({ lidos: 6, total: 150 }, { free: true }).text, readingThread({ lidos: 6, total: 150 }).text], ['6 de 150 lidos · leitura livre', '6 de 150 lidos'])
check('relógio da leitura: 15 min, 3:28 lidos → "11:32"', clockDisplay(900, 208).text, '11:32')
// Uma tela de leitura só: a do plano é a da aba Bíblia, com o mesmo topo e
// o mesmo rodapé, em outro modo.
const leitura = readFileSync(new URL('../src/screens/ReadingBlockView.jsx', import.meta.url), 'utf8')
check('a leitura do plano usa o topo e o rodapé da leitura da Bíblia', [(leitura.match(/<LeituraTopo\b/g) ?? []).length, (leitura.match(/<LeituraRodape\b/g) ?? []).length, /StepTimerPill|readerDoneBtn|readerToolsBtn/.test(leitura)], [1, 2, false])
check('o texto bíblico é o mesmo componente nos dois modos', (leitura.match(/<BibleTextPanel\b/g) ?? []).length, 1)
check('o rodapé termina a leitura onde a pessoa está; no fim do livro, conclui', /<LeituraRodape ref=\{measureFooter\} onTools=\{[^}]*\} onConclude=\{heroSession\.type === 'reflection' \? handleConcludePress : handleStopPress\}( concludeLabel=\{[^}]*\})?( above=\{audioMiniPlayer\})? \/>/.test(leitura), true)

// ── S4: a reflexão com perguntas ────────────────────────────────────────
const fixa = 'Em uma frase: resuma seu estudo de hoje.'
const geradas = ['José passou treze anos entre o poço e o palácio. O que você está esperando há mais tempo do que gostaria?', 'Quem Deus usou na sua vida por um caminho que você não escolheria?']
const tres = reflectionQuestions(geradas, fixa)
check('as três perguntas: duas geradas e a fixa por último', tres.map(q => q.fixed), [false, false, true])
check('sem perguntas geradas (sem trecho, ou a geração falhou): só a fixa', [reflectionQuestions(null, fixa), reflectionQuestions([], fixa).length], [[{ text: fixa, fixed: true }], 1])
const fim = { todaysSteps: hoje, dayEntry: { prayer: true, reading: true } }
const p1 = reflectionView({ questions: tres, current: 0, answers: ['', '', ''], ...fim })
check('pergunta 1 (o quadro S4): rótulo, marcadores, apoio e botões', [p1.label, p1.markers, p1.question, p1.placeholder, p1.secondary, p1.primary], ['Pergunta 1 de 3', [true, false, false], geradas[0], 'Escreva se quiser. Pensar também conta.', 'Trocar', 'Próxima pergunta'])
check('pergunta 1: cartão "Depois" com a 2 (Opcional) e a 3 (Vira a sua frase do dia), sem toque', p1.list, { title: 'Depois', rows: [{ index: 1, n: 2, text: geradas[1], sub: 'Opcional', tappable: false }, { index: 2, n: 3, text: fixa, sub: 'Vira a sua frase do dia', tappable: false }] })
const p2 = reflectionView({ questions: tres, current: 1, answers: ['Um emprego.', '', ''], ...fim })
check('pergunta 2: "Depois" só com a 3; "Trocar" continua', [p2.label, p2.markers, p2.secondary, p2.primary, p2.list.title, p2.list.rows.map(r => r.n)], ['Pergunta 2 de 3', [false, true, false], 'Trocar', 'Próxima pergunta', 'Depois', [3]])
const p3 = reflectionView({ questions: tres, current: 2, answers: ['Um emprego.\nHá dois anos.', '  ', ''], ...fim })
check('pergunta 3: é a frase do dia, "Trocar" some, o botão termina o dia', [p3.label, p3.placeholder, p3.secondary, p3.primary, p3.last], ['Pergunta 3 de 3 · sua frase do dia', 'Sua frase de aplicação — aparece no Início até você trocar.', null, 'Terminar o dia', true])
check('pergunta 3: cartão "Já respondidas", com o começo da resposta ou "Sem resposta", e toque que volta', p3.list, { title: 'Já respondidas', rows: [{ index: 0, n: 1, text: geradas[0], sub: 'Um emprego.', tappable: true }, { index: 1, n: 2, text: geradas[1], sub: 'Sem resposta', tappable: true }] })
check('avançar com o campo vazio é permitido em todas (o botão nunca depende do texto)', [0, 1, 2].map(i => reflectionView({ questions: tres, current: i, answers: [], ...fim }).primary), ['Próxima pergunta', 'Próxima pergunta', 'Terminar o dia'])
check('a reflexão não é o último passo de hoje: "Terminar a reflexão"', [reflectionFinishLabel(hoje, { prayer: true }), reflectionFinishLabel(hoje, {}), reflectionView({ questions: tres, current: 2, todaysSteps: hoje, dayEntry: { reading: true } }).primary], ['Terminar a reflexão', 'Terminar a reflexão', 'Terminar a reflexão'])
check('é o último passo: "Terminar o dia" (também sozinha, e refeita com o dia já completo)', [reflectionFinishLabel(hoje, { prayer: true, reading: true }), reflectionFinishLabel(['reflection'], {}), reflectionFinishLabel([], null), reflectionFinishLabel(hoje, { prayer: true, reading: true, reflection: true })], ['Terminar o dia', 'Terminar o dia', 'Terminar o dia', 'Terminar o dia'])
const so = reflectionView({ questions: reflectionQuestions(null, fixa), current: 0, ...fim })
check('só a pergunta fixa: "Pergunta 1 de 1 · sua frase do dia", sem "Trocar", sem cartão de lista', [so.label, so.markers, so.secondary, so.primary, so.list], ['Pergunta 1 de 1 · sua frase do dia', [true], null, 'Terminar o dia', null])
check('índice fora da lista não quebra', [reflectionView({ questions: tres, current: 9, ...fim }).index, reflectionView({ questions: tres, current: -1, ...fim }).index], [2, 0])
check('começo da resposta: a primeira linha com texto', [answerPreview('\n  Esperar sem cobrar.  \nResto'), answerPreview(''), answerPreview(undefined), answerPreview('   \n ')], ['Esperar sem cobrar.', 'Sem resposta', 'Sem resposta', 'Sem resposta'])
check('cartão do trecho: marcado', passageCard({ reference: 'Gênesis 41', text: 'Deus me fez esquecer todo o meu sofrimento.', marked: true }), { label: 'Gênesis 41 · o trecho que você marcou', text: '"Deus me fez esquecer todo o meu sofrimento."' })
check('cartão do trecho: sem marcação, o primeiro versículo', passageCard({ reference: 'Gênesis 40-41', text: ' Algum tempo depois… ', marked: false }), { label: 'Gênesis 40-41 · você acabou de ler', text: '"Algum tempo depois…"' })
check('cartão do trecho: sem trecho ou sem texto, não aparece', [passageCard({ reference: '', text: 'x', marked: false }), passageCard({ reference: 'Gênesis 41', text: '', marked: true })], [null, null])
check('nota do dia: perguntas respondidas, uma embaixo da outra', combineQaText(geradas, ['Um emprego.', ' Minha avó. ']), `${geradas[0]}\nUm emprego.\n\n${geradas[1]}\nMinha avó.`)
check('nota do dia: pergunta sem resposta não entra; nada respondido, nota vazia', [combineQaText(geradas, ['', 'Minha avó.']), combineQaText(geradas, ['', '  ']), combineQaText(null, [])], [`${geradas[1]}\nMinha avó.`, '', ''])

// A tela: um campo só por vez, e nada da reflexão vai a grupo.
const reflexao = readFileSync(new URL('../src/screens/ReflectionScreen.jsx', import.meta.url), 'utf8')
const comPerguntas = reflexao.slice(reflexao.indexOf('if (withQuestions) {'), reflexao.indexOf('// ── Livre (37b) — sem mudança'))
check('com perguntas: um cartão de pergunta (um campo) por vez', [(comPerguntas.match(/<CartaoPergunta\b/g) ?? []).length, /<textarea/.test(comPerguntas)], [2, false])
check('a reflexão só grava na Biblioteca da própria pessoa — nada de grupo, sala ou comentário', /groupsStore|chapterRoomStore|commentsStore|messagesStore|postToRoom|shareTo/.test(reflexao), false)
check('"Trocar" não aparece na pergunta fixa e a troca mexe só na pergunta atual', [/secondary: q\.fixed \? null : tx\(lang, 'swap'\)/.test(readFileSync(new URL('../src/passos/reflexaoMath.js', import.meta.url), 'utf8')), /prev\.map\(\(q, i\) => \(i === idx \? \(pair\[idx\] \?\? pair\[0\]\) : q\)\)/.test(reflexao)], [true, true])

// ── S5: o dia concluído ─────────────────────────────────────────────────
check('topo: "32 minutos / com Deus." (10 + 17 + 5)', minutesHeadline(600 + 1020 + 300), ['32 minutos', 'com Deus.'])
check('topo: singular, menos de um minuto conta um, e mil com ponto', [minutesHeadline(60)[0], minutesHeadline(20)[0], minutesHeadline(89)[0], minutesHeadline(61200)[0]], ['1 minuto', '1 minuto', '1 minuto', '1.020 minutos'])
check('topo: sem tempo registrado, sem número inventado', [minutesHeadline(0), minutesHeadline(undefined)], [['Seu tempo', 'com Deus.'], ['Seu tempo', 'com Deus.']])
const gn41 = { book: 'Gênesis', chStart: 41, chEnd: 41, type: 'reading' }
check('trecho lido: um capítulo, um intervalo, reflexão de fechamento, nada', [readingLabel(gn41), readingLabel({ book: 'Gênesis', chStart: 40, chEnd: 41 }), readingLabel({ book: 'Jonas', type: 'reflection' }), readingLabel(null)], ['Gênesis 41', 'Gênesis 40–41', '', ''])
const segundos = { prayer: 600, reading: 1020, reflection: 300 }
check('dia com leitura (o quadro S5): três linhas, minutos reais, barra pelos minutos', dayRows({ steps: hoje, seconds: segundos, reading: readingLabel(gn41) }), [{ key: 'prayer', name: 'Oração', minutes: '10 min', flex: 10 }, { key: 'reading', name: 'Leitura · Gênesis 41', minutes: '17 min', flex: 17 }, { key: 'reflection', name: 'Reflexão', minutes: '5 min', flex: 5 }])
const estudo = { title: 'Ansiedade', dayN: 3, dayTotal: 7, dayDone: 2 }
check('dia de estudo: "Estudo · Ansiedade, dia 2", sem minutos quando o tempo dele não foi registrado', dayRows({ steps: ['prayer', 'study', 'reflection'], seconds: { prayer: 480, reading: 0, reflection: 200 }, study: estudo }), [{ key: 'prayer', name: 'Oração', minutes: '8 min', flex: 8 }, { key: 'study', name: 'Estudo · Ansiedade, dia 2', minutes: '', flex: 1 }, { key: 'reflection', name: 'Reflexão', minutes: '3 min', flex: 3 }])
check('passo sem tempo registrado: sem minutos, um fio na barra; menos de 1 min vale "1 min"', dayRows({ steps: ['prayer', 'reading'], seconds: { prayer: 0, reading: 25 } }).map(r => [r.name, r.minutes, r.flex]), [['Oração', '', 1], ['Leitura', '1 min', 1]])
check('dia do estudo feito hoje: os dias feitos; antes de concluir, o dia da vez; nunca passa do total', [studyDayDone(estudo), studyDayDone({ title: 'x', dayN: 1, dayTotal: 7, dayDone: 0 }), studyDayDone({ title: 'x', dayN: 8, dayTotal: 7, dayDone: 7 }), studyDayDone(null)], [2, 1, 7, null])
const livro = { name: 'Gênesis', lidos: 41, total: 50, blocoId: 'pentateuco' }
check('três números (o quadro S5): semana, livro na cor do bloco, Bíblia', dayNumbers({ week: { feitos: 2, meta: 6 }, book: livro, biblePercent: 4.3 }), [{ key: 'week', value: '2 de 6', caption: 'dias nesta semana' }, { key: 'book', value: '41 de 50', caption: 'em Gênesis', blocoId: 'pentateuco' }, { key: 'bible', value: '4,3%', caption: 'da Bíblia' }])
check('dia sem leitura: "dia 2 de 7" / "no estudo"', dayNumbers({ week: { feitos: 5, meta: 4 }, study: estudo, biblePercent: 12 }).map(n => [n.value, n.caption]), [['5 de 4', 'dias nesta semana'], ['dia 2 de 7', 'no estudo'], ['12%', 'da Bíblia']])
check('com leitura E estudo, o do meio é o livro; sem um nem outro, ficam dois', [dayNumbers({ week: { feitos: 1, meta: 4 }, book: livro, study: estudo, biblePercent: 0 })[1].key, dayNumbers({ week: { feitos: 1, meta: 4 }, biblePercent: 0 }).map(n => n.key), dayNumbers({ week: null, biblePercent: 100 }).map(n => n.value)], ['book', ['week', 'bible'], ['100%']])
check('frase de hoje: entre aspas; sem frase, o cartão não aparece', [dayPhrase(' Deus não desperdiça a espera. '), dayPhrase(''), dayPhrase('   '), dayPhrase(undefined)], ['"Deus não desperdiça a espera."', null, null, null])

// A tela: sem festa, um botão preto, e os controles da imagem só no editor.
const dia = readFileSync(new URL('../src/screens/DayCompleteScreen.jsx', import.meta.url), 'utf8')
const editor = readFileSync(new URL('../src/screens/DayShareScreen.jsx', import.meta.url), 'utf8')
check('S5 não tem confete, "Parabéns" nem emoji', /confet|Parabéns|Incrível|🎉/i.test(dia.replace(/\/\/[^\n]*/g, '')), false)
check('S5 termina num botão só, preto: "Voltar ao plano"', [(dia.match(/<RodapeDoPasso\b/g) ?? []).length, /primary=\{\{ label: P\('backToPlan'\), onClick: onBack, dark: true \}\}/.test(dia)], [1, true])
check('compartilhar e salvar a imagem ficam no editor, não no resumo', [/shareDayCompleteImage|downloadDayCompleteImage|renderDayCompleteImage/.test(dia), /shareDayCompleteImage/.test(editor) && /downloadDayCompleteImage/.test(editor)], [false, true])

// ── Privacidade: o que se escreve na oração não sai da tela ─────────────
// O cartão de escrita e a tela da oração não importam nenhum lugar de
// guardar ou enviar texto (notas, biblioteca, grupo, rede).
const forbidden = /notesStore|commentsStore|chapterRoomStore|groupsStore|supabaseClient|fetch\(|localStorage|sessionStorage/
const escrita = readFileSync(new URL('../src/components/passos/CartaoDeEscrita.jsx', import.meta.url), 'utf8')
check('o cartão de escrita não guarda nem envia o texto', forbidden.test(escrita), false)
const oracao = readFileSync(new URL('../src/screens/PrayerScreen.jsx', import.meta.url), 'utf8')
check('a tela da oração nunca passa o que foi escrito a um armazenamento', /(saveNote|postComment|postToRoom|sendMessage)\(/.test(oracao), false)
check('o texto das etapas só vive no estado da tela (stageNotes)', [/stageNotes/.test(oracao), /stageNotes[^\n]*(save|post|send|store)\w*\(/i.test(oracao)], [true, false])

// ── Em inglês ─────────────────────────────────────────────────────────
check('en: barra e relógio', [dayBarAria(hoje, 'reading', 'en'), clockAria(600, 0, true, 'en'), clockAria(600, 660, false, 'en')], ['Step 2 of 3, Reading', '10 minutes left. Tap to pause.', 'Planned time ended 1 minute ago. Clock paused. Tap to continue.'])
check('en: etapa da oração', [actsTrailAria(PRAYER_STAGES, 1, 'en'), stageCardLabel(0, 4, 150, 'en'), actsFooter(PRAYER_STAGES, 3, 'en').skip, actsFooter(PRAYER_STAGES, 3, 'en').primary], ['Stage 2 of 4, Confession', 'Stage 1 of 4 · 2.5 min', 'Skip', 'Finish prayer'])
const vEn = reflectionView({ questions: reflectionQuestions(['A?', 'B?'], 'C?'), current: 0, todaysSteps: hoje, dayEntry: {}, lang: 'en' })
check('en: reflexão', [vEn.label, vEn.secondary, vEn.primary, vEn.list.title, vEn.list.rows.map(r => r.sub)], ['Question 1 of 3', 'Swap', 'Next question', 'Later', ['Optional', 'Becomes your phrase of the day']])
check('en: botão final e cartão do trecho', [reflectionFinishLabel(hoje, { prayer: true, reading: true }, 'en'), passageCard({ reference: 'Genesis 41', text: 'x', marked: true }, 'en').label, answerPreview('', 'en')], ['Finish the day', 'Genesis 41 · the passage you marked', 'No answer'])
check('en: dia concluído', [minutesHeadline(1920, 'en'), minutesHeadline(0, 'en'), readingLabel({ book: 'Gênesis', chStart: 41, chEnd: 42 }, 'en')], [['32 minutes', 'with God.'], ['Your time', 'with God.'], 'Genesis 41–42'])
check('en: os três números', dayNumbers({ week: { feitos: 1, meta: 4 }, book: { name: 'Gênesis', lidos: 41, total: 50 }, biblePercent: 4.3, lang: 'en' }).map(n => `${n.value} ${n.caption}`), ['1 of 4 days this week', '41 of 50 in Genesis', '4.3% of the Bible'])

// ── O relógio de cada etapa (cartão preto) ────────────────────────────
check('relógio da etapa: o que falta e a barra', [stageClock(150, 0), stageClock(150, 48), stageClock(150, 150)], [{ text: '02:30', overtime: false, progress: 0 }, { text: '01:42', overtime: false, progress: 0.32 }, { text: '00:00', overtime: false, progress: 1 }])
check('relógio da etapa: passou do tempo, conta para cima e a barra fica cheia', stageClock(150, 170), { text: '00:20', overtime: true, progress: 1 })
check('relógio da etapa: etapa que "Pular" deixou maior', stageClock(200, 50).text, '02:30')
check('leitor de tela da etapa', [stageClockAria(150, 48), stageClockAria(150, 100), stageClockAria(150, 150), stageClockAria(150, 48, 'en')], ['Faltam 2 minutos nesta etapa', 'Falta 1 minuto nesta etapa', 'Tempo da etapa encerrado', '2 minutes left in this stage'])
const oracaoTela = readFileSync(new URL('../src/screens/PrayerScreen.jsx', import.meta.url), 'utf8')
check('a tela passa o relógio da etapa para o cartão preto', [/clock=\{stageTimer\}/.test(oracaoTela), /elapsed - stageElapsedBefore/.test(oracaoTela)], [true, true])

// ── A imagem de "Compartilhar meu dia" (layout escuro, 17/11) ─────────
const imagem = readFileSync(new URL('../src/routine/dayCompleteImage.js', import.meta.url), 'utf8')
check('a imagem desenha a roda da Bíblia com a geometria do app', [/computeSlices\('livros'\)/.test(imagem), /function drawWheel/.test(imagem), /markerAngle\(current/.test(imagem)], [true, true, true])
check('o tempo vai em destaque laranja, a frase entre aspas e os passos numa barra', [/fillStyle = ACCENT; ctx.fill\(\)\n\s+ctx\.fillStyle = '#FFFFFF'; ctx\.fillText\(L\.minutes/.test(imagem), /include\.phrase && data\.phrase[\s\S]*\\u201C\$\{data\.phrase\}/.test(imagem), /include\.times[\s\S]*steps\.forEach/.test(imagem)], [true, true, true])
check('o editor passa o livro, a semana e a roda para a imagem', [/book=\{book\} week=\{week\} reads=\{reads\}/.test(dia), /currentBook: book\?\.name/.test(editor), /week: week \?/.test(editor)], [true, true, true])
check('nenhum texto fixo em português dentro da imagem', /['"`](Dia|Minha frase|faltam|dias nesta|da Bíblia|com Deus)/.test(imagem), false)
const { STRINGS: S2 } = await import('../src/i18n/translations.js')
check('os textos novos da imagem existem nos dois idiomas', ['sealLeftOne', 'sealLeftMany', 'sealDone'].every(k => S2.pt.dayComplete[k] && S2.en.dayComplete[k]), true)

// ── O relógio não recomeça sozinho no fim do dia (18/11) ──────────────
const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')
const corpo = nome => app.slice(app.indexOf(`function ${nome}(`), app.indexOf('\n  }\n', app.indexOf(`function ${nome}(`)))
check('terminar a Reflexão/Oração não recria a tela na hora (ela ligaria o relógio sozinha)', [/setReflectionRunKey/.test(corpo('finishReflectionStep')), /setPrayerRunKey/.test(corpo('finishPrayerStep'))], [false, false])
check('a tela recomeça só quando a aba já é outra', [/resetStepScreenLater\('reflection'\)/.test(corpo('finishReflectionStep')), /resetStepScreenLater\('prayer'\)/.test(corpo('finishPrayerStep')), /activeTab !== 'reflection' && reflectionNeedsResetRef\.current/.test(app), /activeTab !== 'prayer' && prayerNeedsResetRef\.current/.test(app)], [true, true, true, true])
const reflexaoTela = readFileSync(new URL('../src/screens/ReflectionScreen.jsx', import.meta.url), 'utf8')
check('a Reflexão só liga o relógio sozinha quando está na frente, e para ao terminar o dia', [/!active \|\| autoStartedRef\.current/.test(reflexaoTela), /async function finishDay\(\) \{[\s\S]*?pause\(\)/.test(reflexaoTela)], [true, true])

// ── O relógio do plano (18/11): conta para cima, pausa e play ─────────
const pc = await import('../src/timer/planClockMath.js')
{
  let c = { accumulated: 0, startedAt: null }
  c = pc.resumeClock(c, 1000)
  check('o relógio do plano conta para cima', [pc.planSeconds(c, 61000), pc.formatElapsed(pc.planSeconds(c, 61000))], [60, '01:00'])
  c = pc.pauseClock(c, 31000)
  check('pausado, não anda', [pc.planSeconds(c, 999999), c.startedAt], [30, null])
  check('retomar duas vezes não recomeça a conta', pc.planSeconds(pc.resumeClock(pc.resumeClock(c, 50000), 70000), 80000), 60)
  check('passa a mostrar as horas depois da primeira hora', [pc.formatElapsed(59 * 60 + 59), pc.formatElapsed(3600 + 125)], ['59:59', '1:02:05'])
  check('o tempo guardado só vale no mesmo dia', [pc.restoreSaved({ date: '2026-11-18', seconds: 300 }, '2026-11-18'), pc.restoreSaved({ date: '2026-11-17', seconds: 300 }, '2026-11-18'), pc.restoreSaved(null, '2026-11-18'), pc.restoreSaved({ date: '2026-11-18', seconds: -4 }, '2026-11-18')], [300, 0, 0, 0])
  check('o leitor de tela ouve só os minutos', [pc.elapsedMinutes(59), pc.elapsedMinutes(61), pc.elapsedMinutes(-3)], [0, 1, 0])
}
{
  const hook = readFileSync(new URL('../src/timer/useStepTimer.js', import.meta.url), 'utf8')
  check('o relógio do passo não recomeça se já está andando', /const start = useCallback\(\(\) => \{\s*if \(startedAtRef\.current\) return/.test(hook), true)
  const link = readFileSync(new URL('../src/timer/useStepClockInPlan.js', import.meta.url), 'utf8')
  check('passo ligado ao plano: pausa junto, não volta depois de concluído, pausa ao sair do plano', [/if \(!plan\.running\) \{ pause\(\); return \}/.test(link), /if \(doneRef\.current\) return/.test(link), /wasInPlanRef\.current = false; pause\(\)/.test(link)], [true, true, true])
  const telas = ['PrayerScreen', 'ReflectionScreen'].map(n => readFileSync(new URL(`../src/screens/${n}.jsx`, import.meta.url), 'utf8'))
  check('Oração e Reflexão usam o relógio do plano dentro do plano', telas.map(x => /useStepClockInPlan\(\{ active, start, pause, doneRef \}\)/.test(x) && /const toggleClock = plan\.inPlan \? plan\.toggle : toggleRunning/.test(x) && !/onToggle=\{toggleRunning\}/.test(x) && /plan\.inPlan \|\| !/.test(x)), [true, true])
  const leitura = readFileSync(new URL('../src/screens/ReadingBlockView.jsx', import.meta.url), 'utf8')
  check('a Leitura também segue o relógio do plano', [/onToggle=\{toggleReadingClock\}/.test(leitura), /setClockPaused\(!planClock\.running\)/.test(leitura)], [true, true])
  check('fora do plano, quem flutua é o relógio do passo; dentro, o do plano', [/const floatingTimer = floatingTimerFor\(\{\s*inPlan,/.test(app), /\{inPlan && \(\s*<PlanClockBar/.test(app)], [true, true])
  check('o relógio do plano para em "Terminar o dia" e zera no Dia concluído', [/if \(nextIdx >= gf\.steps\.length\) planClock\.pause\(\)/.test(app), /activeTab === 'routineComplete'\) planClock\.reset\(\)/.test(app)], [true, true])
}

if (failures > 0) { console.error(`\n${failures} teste(s) falharam.`); process.exit(1) }
console.log('\nTodos os testes dos passos (parte pura) passaram.')
