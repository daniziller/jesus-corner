// HomeScreen.jsx — Hoje (redesenho de 2027-01-01), rota `/`. No celular, de
// cima para baixo:
//   1. a semana (FaixaSemana), sem cartão em volta;
//   2. o plano de hoje (CartaoPlano): a fazer, concluído ou descanso;
//   3. a frase da pessoa, aberta no meio da página — ou, sem frase, o
//      versículo do dia nesse lugar (TextoAberto);
//   4. a caminhada (CartaoCaminhada): a roda da Bíblia, três números e, no
//      Premium, a trilha em linhas finas;
//   5. Para você (ParaVoce): até três linhas, só com o que é verdade hoje;
//   6. Suas anotações (SuasAnotacoes), no Premium;
//   7. o versículo do dia, quando a frase ocupa o lugar 3.
// No laptop (useIsWide), a semana vai para o cabeçalho e o resto em duas
// colunas que terminam juntas: à esquerda 2, 3 e 4; à direita 5, 6 e 7.
// Nada aqui depende da hora em que a pessoa lê.
//
// Nada é calculado de novo: percentual, semanas, trilha, passos de hoje e
// anotações vêm da gamificação (src/gamification), do Meu Plano
// (src/meuPlano) e da Biblioteca; src/hoje/hojeMath.js só escolhe o que
// dizer. A tela pinta em camadas: a semana, a roda e o plano primeiro; o que
// depende de busca chega logo depois, com esqueleto — nunca um spinner.
import { useEffect, useMemo, useState } from 'react'
import { useIsWide } from '../utils/useIsDesktop'
import EstudoEsperando from '../components/estudos/EstudoEsperando'
import AppIcon from '../icons/AppIcon'
import { totalsByStep, totalsForDay, withStudyRows, shownMinutes } from '../metrics/sessionDurationMath'
import { t as translate } from '../i18n'
import { getPinnedApplicationEntry } from '../reflection/applicationPhraseStore'
import { getShowApplicationCard } from '../reflection/applicationCardVisibilityStore'
import { getActiveGroupChallenge, getMyGroupChallengeProgress, markGroupChallengeDayDone } from '../groups/groupChallengesStore'
import { getHomeVerse } from '../home/homeVerseStore'
import { renderVerseShareImage, shareVerseImage } from '../home/verseShareImage'
import { saveHighlight } from '../highlights/highlightsStore'
import { DEFAULT_HIGHLIGHT_COLOR } from '../data/highlightColors'
import { dateKey, parseLocalDateKey } from '../utils/dateKey'
import { getStepDays } from '../routine/stepDaysStore'
import { getPrayerMethod } from '../prayer/prayerMethodStore'
import { getReflectionMethod } from '../reflection/reflectionMethodStore'
import { computeMeuPlano, resolveMinutes } from '../meuPlano/meuPlanoMath'
import { loadActiveStudy } from '../meuPlano/activeStudy'
import CartaoPlano from '../components/hoje/CartaoPlano'
import PlanoTerminado from '../components/plano/PlanoTerminado'
import { modulesFor } from '../plan/planEndMath'
import FaixaSemana from '../components/hoje/FaixaSemana'
import CartaoCaminhada from '../components/hoje/CartaoCaminhada'
import ParaVoce from '../components/hoje/ParaVoce'
import SuasAnotacoes from '../components/hoje/SuasAnotacoes'
import { FraseAberta, VersiculoAberto, CartaoVersiculo } from '../components/hoje/TextoAberto'
import FolhaVersiculo from '../components/hoje/FolhaVersiculo'
import { computeTrilha } from '../gamification/trilhaMath'
import { computeWeeksInGoal, computeCurrentWeekGoal } from '../gamification/weeksMath'
import { formatPct } from '../gamification/format'
import { computeBibleProgress } from '../gamification/bibleProgressMath'
import { bookInfo } from '../data/gamificationBlocks'
import { loadGamificationStats } from '../gamification/evaluate'
import { bibleCardAria, bibleFinishedIso, bibleSummary, buildPlanCard, homePhrase, homeVerse, notesCard, paraVoceRows, requestsSummary, trailSummary, walkNumbers, weekStrip } from '../hoje/hojeMath'
import { getSeenPrayers, isReadTogetherDismissed, dismissReadTogether } from '../hoje/novidadesStore'
import { useBiblioteca } from '../biblioteca/useBiblioteca'
import { bibliotecaApi as realBibliotecaApi } from '../biblioteca/bibliotecaApi'
import { pedidosApi as realPedidosApi } from '../pedidos/pedidosApi'
import { bookNameFor } from '../utils/progress'
import { computeProjection } from '../plan/readingProjection'
import { getReadingGoal } from '../plan/readingGoalStore'
import { goalProgress, goalHomeLine, pauseOn, todayOnlyPause, formatGoalDate, parseGoalDateKey } from '../plan/readingGoalMath'
import { minutesForToday } from '../plan/readingTimes'
import TrialBanner from '../components/TrialBanner'
import { challengeOnToday } from '../groups/groupChallengeMath'
import { activitiesOnToday, todayRow, withMark } from '../groups/groupActivitiesMath'
import { getGroupReadingPulse } from '../groups/groupGoalStore'
import { getGroupActivities, markGroupActivity } from '../groups/groupActivitiesStore'


// "Terça, 2 de setembro" / "Tuesday, September 2" — mesmo formato de
// sempre (3c), a base da linha "{dia da semana}, {D} de {mês} · {tipo do
// dia}" do quadro 34a.
export function formatToday(lang) {
  const raw = new Date().toLocaleDateString(lang === 'en' ? 'en-US' : 'pt-BR', {
    weekday: 'long', day: 'numeric', month: 'long',
  })
  const s = lang === 'en' ? raw : raw.replace('-feira', '')
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function greetingFor(lang, name) {
  const h = new Date().getHours()
  const key = h < 12 ? 'greetingMorning' : h < 18 ? 'greetingAfternoon' : 'greetingEvening'
  return translate(`home.${key}`, { name }, lang)
}

// Segunda=0 … domingo=6 — mesma convenção de weekly_days/DAY_KEYS
// (routine/weeklyDaysMath.js), só que a partir de Date.getDay() (0=domingo).
function weekdayIndexMonday(date) {
  return (date.getDay() + 6) % 7
}

export default function HomeScreen({
  session, authUser, completedSet, stepMinutes,
  onNavigate, onReadToday, onLeaveGroupReading, onOpenProfile, onOpenGroupReading, onOpenGroupActivities, challengeInvite = null,
  onOpenWeeklySummary, weeklySummaries, onOpenBiblePassage, onOpenSermonNote, onOpenNote, onOpenStudy,
  applicationRefreshKey, todayKey, onOpenSuaBiblia, onOpenEstante, onOpenTrilha, gamification,
  bell = null, primeirosPassos = null, waitingStudy = null, onOpenWaiting,
  active = true, canJoinGroups = true, pedidosApi = realPedidosApi, bibliotecaApi = realBibliotecaApi, groupPulseApi = getGroupReadingPulse,
}) {
  const {
    lang, userName, avatarInitials, todaySession,
    routineModules, plan, dailyRoutine, currentBlock, hasNoPlan,
    activeStudyId,
  } = session
  const L = (k, vars) => translate(`home.${k}`, vars, lang)
  const email = authUser?.email

  // ── Dados que só existem via I/O (rede/Supabase) — um flag de
  // carregando só (nunca um spinner de tela cheia, ver handoff: "Esqueleto
  // dos blocos... nunca spinner"), preenchido em paralelo. Cada busca trata
  // a própria falha (RPC ainda sem migration, rede fora) devolvendo um
  // default seguro — uma falha isolada nunca derruba a tela inteira.
  const wide = useIsWide()
  const [loading, setLoading] = useState(true)
  const [pinnedEntry, setPinnedEntry] = useState(null)
  const [verse, setVerse] = useState(null)
  const [verseSaved, setVerseSaved] = useState(false)
  const [sharingVerse, setSharingVerse] = useState(false)
  const [verseOpen, setVerseOpen] = useState(false)

  // ── Bloco 2, dados dos passos com dias próprios — as mesmas fontes do
  // Meu Plano (MeuPlanoScreen.jsx), pra "Seu plano de hoje" nunca discordar
  // dele sobre o que é hoje. Enquanto os dias não chegam, o cartão do plano
  // fica em esqueleto, sem travar o resto da tela.
  const [stepDays, setStepDaysState] = useState(null)
  const [prayerMethod, setPrayerMethodState] = useState('acts')
  const [reflectionMethod, setReflectionMethodState] = useState('questions')
  const [activeStudy, setActiveStudy] = useState(null)
  // Desafio de leitura por IA do grupo (handoff-admin-42, 42n: "aparece no
  // Hoje de quem entrar, acima da leitura do plano") — pedido dela
  // (2026-09-13), antes do Bloco 4. Sem gate de loading próprio, mesmo
  // padrão de stepDays/activeStudy acima: só aparece quando resolver, sem
  // travar o resto da tela. Se a pessoa está em mais de um grupo com
  // desafio ativo simultâneo, mostra só o primeiro encontrado —
  // simplificação disclosed (raro, ver comentário na PR).
  const [groupChallenge, setGroupChallenge] = useState(null)

  // Bug real (varredura geral, 2026-09-19): `.catch(() => {})` deixava
  // `stepDays` em `null` pra sempre se a busca falhasse de verdade (não só
  // "ainda carregando") e o cartão do plano mostrava descanso pra sessão
  // inteira, indistinguível de um dia sem nenhum passo agendado mesmo.
  // Hoje o erro tem estado próprio no cartão, com "Tentar novamente".
  const [stepDaysLoadError, setStepDaysLoadError] = useState(false)
  function loadStepDays() {
    setStepDaysLoadError(false)
    getStepDays().then(setStepDaysState).catch(err => { console.error('Failed to load step days', err); setStepDaysLoadError(true) })
  }
  useEffect(() => {
    loadStepDays()
    setPrayerMethodState(getPrayerMethod())
    setReflectionMethodState(getReflectionMethod())
  }, [session.accountVersion])

  useEffect(() => {
    let alive = true
    const groups = session.myGroups ?? []
    // Comunidade (e o desafio gerado do grupo) é Premium: no grátis a
    // linha do desafio não aparece no Hoje.
    if (!session.hasPremium || groups.length === 0) { setGroupChallenge(null); return }
    Promise.all(groups.map(g => getActiveGroupChallenge(g.groupId).catch(() => null))).then(results => {
      if (!alive) return
      const active = results.find(Boolean)
      if (!active) { setGroupChallenge(null); return }
      // dayIndex 0-based: dia 0 = starts_at. Fora da janela (ainda não
      // começou, ou já passou do último dia) = não mostra nada — sem
      // "desafio encerrado" pendurado. parseLocalDateKey (não `new
      // Date(startsAt)` direto) — startsAt é uma "YYYY-MM-DD" e o
      // construtor puro lê isso como meia-noite UTC, virando o dia ~3h
      // antes da meia-noite local pra quem está em UTC-3 (bug real,
      // achado na varredura de 2026-09-19).
      const dayIndex = Math.floor((Date.now() - parseLocalDateKey(active.startsAt).getTime()) / 86400000)
      if (dayIndex < 0 || dayIndex >= active.totalDays) { setGroupChallenge(null); return }
      const day = active.days[dayIndex]
      getMyGroupChallengeProgress(active.id).then(completed => {
        if (!alive) return
        setGroupChallenge({ id: active.id, title: active.title, dayIndex, totalDays: active.totalDays, day, doneToday: completed.includes(dayIndex) })
      })
    })
    return () => { alive = false }
    // (`todayKey`: com o app aberto na virada do dia, o dia do desafio vira junto.)
  }, [session.myGroups, session.hasPremium, todayKey])

  async function handleMarkChallengeDone() {
    if (!groupChallenge || groupChallenge.doneToday) return
    setMarkFailed(false)
    setGroupChallenge(c => ({ ...c, doneToday: true }))
    try {
      await markGroupChallengeDayDone(groupChallenge.id, groupChallenge.dayIndex)
    } catch (err) {
      console.error('Failed to mark challenge day done', err)
      setGroupChallenge(c => (c ? { ...c, doneToday: false } : c))
      setMarkFailed(true)
    }
  }

  // Estudo ativo — a mesma carga do Meu Plano (título, dia atual).
  useEffect(() => {
    let alive = true
    loadActiveStudy(activeStudyId, lang).then(st => { if (alive) setActiveStudy(st) }).catch(() => {})
    return () => { alive = false }
  }, [activeStudyId, lang])

  // `applicationRefreshKey` (bug real, 2026-09-14, reportado por ela: "salvei
  // a aplicação do dia, mas não trocou"). Na época a Home ficava montada
  // o app inteiro; hoje ela é desenhada por screens[activeTab] em App.jsx e
  // monta de novo a cada visita, o que já relê a frase. O contador (App.jsx
  // incrementa nos dois lugares que mudam a frase fixada) segue valendo
  // para quando a frase muda com a Home na frente.
  useEffect(() => {
    let alive = true
    // getPinnedApplicationEntry funciona pra convidado também
    // (userDataStore.js resolve local vs. Supabase por dentro); uma falha
    // isolada não derruba a outra busca nem o resto da tela. O versículo
    // do dia não depende mais da sessão de leitura (é um dos 500 mais
    // lidos, ver home/homeVerseStore.js) — aparece todo dia, inclusive em
    // dia só de reflexão.
    Promise.allSettled([
      getPinnedApplicationEntry(email),
      getHomeVerse({ lang }),
    ]).then(([pinned, homeVerse]) => {
      if (!alive) return
      if (pinned.status === 'fulfilled') setPinnedEntry(pinned.value)
      if (homeVerse.status === 'fulfilled') setVerse(homeVerse.value)
      setLoading(false)
    })
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [email, lang, applicationRefreshKey, todayKey])

  const verseData = verse ?? { text: '', ref: '', version: null }
  const dateLabel = formatToday(lang)
  const greeting = greetingFor(lang, userName)

  useEffect(() => { setVerseSaved(false) }, [verseData.ref])

  // "Salvar" o versículo do dia (bloco 3) — grava como marcação
  // (highlightsStore.js, mesmo mecanismo da Bíblia/Notas), sem anotação
  // própria (texto vazio, só o realce) — reaproveita a infra que já
  // existe em vez de criar uma tabela nova só pra isto.
  async function handleSaveVerse() {
    if (verseSaved || !verseData.bookPt || !verseData.chapter || !verseData.verseNum) return
    setVerseSaved(true)
    try {
      await saveHighlight(email, {
        id: `hl-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        book: verseData.bookPt, bookEn: verseData.bookEn, chapter: verseData.chapter,
        verses: [verseData.verseNum], text: '', color: DEFAULT_HIGHLIGHT_COLOR,
        createdAt: new Date().toISOString(), date: todayKeyStr, sessionMode: 'browse',
      })
    } catch (err) {
      console.error('Failed to save verse of the day as highlight', err)
      // Nada foi gravado: o botão volta, para dar para tentar de novo.
      setVerseSaved(false)
    }
  }

  // "Compartilhar" (bloco 3) — gera uma imagem no formato do Instagram
  // Stories (1080×1920, com a marca e o @ do app) e abre o seletor nativo
  // de compartilhamento (home/verseShareImage.js) — é o que faz o
  // Instagram oferecer "Adicionar aos stories" no próprio seletor, não tem
  // API própria acessível de dentro de um PWA. Mesmo mecanismo já usado
  // pela retrospectiva do mês (recap/recapImage.js), só que vertical.
  async function handleShareVerse() {
    if (sharingVerse) return
    setSharingVerse(true)
    try {
      const blob = await renderVerseShareImage({
        text: verseData.text, ref: verseData.ref, version: verseData.version, label: L('verseOfDay'),
      }).catch(err => { console.error('Failed to render verse share image', err); return null })
      await shareVerseImage(blob, { title: L('verseOfDay'), text: `"${verseData.text}" — ${verseData.ref}` })
    } finally {
      setSharingVerse(false)
    }
  }

  // "Ir para o texto" (bloco 3) — toca no versículo, abre o capítulo na
  // aba Bíblia (mesma função já usada pela Biblioteca, por StudiesScreen e
  // InductiveMethodScreen pra deep-link num livro:capítulo específico —
  // ver openBiblePassage em App.jsx). Sem-efeito silencioso se o capítulo
  // não existir em nenhum bloco (não deveria acontecer, mas mesma postura
  // defensiva dos outros chamadores).
  function handleOpenVerseText() {
    if (!verseData.bookPt || !verseData.chapter) return
    onOpenBiblePassage?.(verseData.bookPt, verseData.chapter)
  }

  const todayKeyStr = dateKey()

  // ── Bloco 2 — SEU PLANO DE HOJE (handoff-hoje-50 §4) ──
  // Os passos de hoje e o estado de cada um saem do MESMO computeMeuPlano
  // do Meu Plano (mesmos dias por passo, mesmos minutos, mesma entrada de
  // hoje) — o Hoje nunca discorda da aba Meu Plano sobre o que é hoje.
  // buildPlanCard só escolhe as palavras do cartão.
  const todayWeekdayIdx = weekdayIndexMonday(new Date())
  // `planMinutes`: o tamanho das sessões (a conta da meta e da projeção).
  // `todayMinutes`: o que o cartão MOSTRA — a leitura é o trecho de hoje de
  // verdade, o mesmo número do Meu Plano e do relógio (readingTimes.js).
  const planMinutes = useMemo(() => resolveMinutes(stepMinutes, plan), [stepMinutes, plan])
  const todayMinutes = useMemo(() => minutesForToday(planMinutes, session), [planMinutes, session.todayReadingMinutes])
  const planDayEntry = dailyRoutine?.[todayKeyStr]
  // No grátis o cartão é "Sua leitura de hoje": só o passo de leitura entra
  // na conta (os outros são do plano guiado, Premium) e nada do Premium
  // aparece — pedido dela, 2026-12-15. Ver FREE_BUTTONS em hojeMath.js.
  const freePlan = !session.hasPremium
  const cardModules = useMemo(() => (freePlan ? ['reading'] : routineModules), [freePlan, routineModules])
  // Plano terminado: hoje não há leitura a pedir (planEndMath.js).
  const todayModules = useMemo(() => modulesFor(cardModules, session.readingOver), [cardModules, session.readingOver])
  const planState = useMemo(
    () => (stepDays ? computeMeuPlano({ routineModules: todayModules, stepDays, minutes: todayMinutes, dayEntry: planDayEntry, todayIdx: todayWeekdayIdx, hasActiveStudy: !!activeStudyId }) : null),
    [todayModules, stepDays, todayMinutes, planDayEntry, todayWeekdayIdx, activeStudyId],
  )
  // ── A caminhada e a semana ──
  // A roda: só completedSet (síncrono, 1.189 consultas num Set) — nada de rede,
  // nada que atrase a primeira pintura. Marcador = livro da sessão de hoje, se
  // for um livro da Bíblia (sem plano de leitura ativo, sem marcador).
  const bibleProgress = useMemo(() => computeBibleProgress(completedSet), [completedSet])
  const bibleReads = useMemo(() => {
    const out = {}
    for (const nome in bibleProgress.porLivro) out[nome] = bibleProgress.porLivro[nome].lidos
    return out
  }, [bibleProgress])
  const currentBibleBook = todaySession?.type !== 'reflection' && todaySession?.book && bookInfo(todaySession.book) ? todaySession.book : null
  // Semanas, tempo, trilha e a data de término vêm de UMA carga das fontes da
  // gamificação (a mesma de Minhas conquistas), que não segura o resto da
  // tela: enquanto não chega, só os números que dependem dela ficam em
  // esqueleto. Uma falha cai num default seguro (sem histórico, sem datas).
  const [gami, setGami] = useState(null)
  useEffect(() => {
    let alive = true
    loadGamificationStats({ completedSet, dailyRoutine, weeklyGoalDays: session.weeklyGoalDays })
      .then(d => { if (alive) setGami(d) })
      .catch(err => {
        console.error('[hoje] gamificação', err)
        if (alive) setGami({ row: { goalHistory: [], bookSeals: {} }, firstActivityIso: null, stats: { chapterRows: [] }, states: null })
      })
    return () => { alive = false }
  }, [completedSet, dailyRoutine, session.weeklyGoalDays])
  // A trilha, recalculada das mesmas fontes a partir do dia em que a pessoa
  // entrou nela (journey.startedAt, gravado pelo App na primeira abertura).
  const journey = gamification?.journey ?? gami?.row?.journey ?? null
  const trilha = useMemo(() => (gami?.stats?.progress && journey?.startedAt ? computeTrilha({ startedAt: journey.startedAt, stats: gami.stats }) : null), [gami, journey?.startedAt])
  const bibleFinishedAt = useMemo(
    () => (bibleProgress.bibliaInteira && gami ? bibleFinishedIso(gami.stats.chapterRows) : null),
    [bibleProgress.bibliaInteira, gami],
  )
  // O tempo com Deus, no total e hoje, com o tempo de estudo (que fica no
  // dia): a mesma conta das Métricas.
  const timeRows = useMemo(() => (gami ? withStudyRows(gami.stats.sessionRows, dailyRoutine) : null), [gami, dailyRoutine])
  const totalSeconds = timeRows ? shownMinutes(totalsByStep(timeRows)) * 60 : null
  const spentToday = timeRows ? shownMinutes(totalsForDay(timeRows, todayKeyStr)) : undefined
  const goalHistory = gami?.row.goalHistory ?? null
  const weeks = useMemo(() => (gami ? computeWeeksInGoal(dailyRoutine, goalHistory, session.weeklyGoalDays) : null), [gami, dailyRoutine, goalHistory, session.weeklyGoalDays])
  // Os dias da semana seguem o que está marcado no plano; no grátis, só a
  // leitura.
  const strip = weekStrip({ stepDays, routineModules: cardModules, weeklyDays: session.weeklyDays, dailyRoutine, lang })

  // A meta na linha do cartão grátis: quando a leitura termina, no ritmo de
  // hoje (minutos por dia × dias marcados) — a mesma conta do Meu Plano.
  // Com meta escolhida (Minha meta de leitura), a linha diz a data combinada
  // e, se a pessoa ficou para trás, quantos dias de leitura. Sem meta ainda,
  // diz quando a leitura termina no ritmo de hoje.
  const [readingGoal, setReadingGoalState] = useState(null)
  useEffect(() => {
    if (!freePlan) return
    let alive = true
    getReadingGoal().then(g => { if (alive) setReadingGoalState(g) }).catch(err => console.error('[hoje] meta de leitura', err))
    return () => { alive = false }
  }, [freePlan, session.readingGoalVersion])
  // O que o plano considera lido (sem o que ele ainda vai reler).
  const planSet = session.planCompletedSet ?? completedSet
  const freeGoalLine = useMemo(() => {
    if (!freePlan || hasNoPlan || !stepDays || session.planFinished) return ''
    if (readingGoal) return goalHomeLine(goalProgress({ goal: readingGoal, minutes: planMinutes.reading, weeklyDays: stepDays.reading, completedSet: planSet, books: session.planBooks ?? null }), lang)
    const { finishDateLabel } = computeProjection({ completedSet: planSet, readingMinutesPerDay: planMinutes.reading, weeklyDays: stepDays.reading, lang, books: session.planBooks ?? null, start: session.planStart, readingDoneToday: session.readingDoneToday })
    return finishDateLabel ? translate(session.planBooks ? 'hojeTx.freeGoalLineBooks' : 'hojeTx.freeGoalLine', { date: finishDateLabel }, lang) : ''
  }, [freePlan, hasNoPlan, stepDays, readingGoal, planSet, planMinutes.reading, session.planBooks, session.planStart?.book, session.planStart?.chapter, session.planFinished, session.readingDoneToday, lang])
  const pauseToday = freePlan && readingGoal ? pauseOn(readingGoal.pauses) : null
  // Só o que falta ler do trecho (readingTimes.js) — o par dos minutos.
  const todayReadingTitle = session.todayReadingTitle ?? ''
  const planCard = buildPlanCard({
    loadError: stepDaysLoadError, stepDays, routineModules: todayModules, state: planState, free: freePlan,
    nextModules: modulesFor(cardModules, session.readingOver, 'tomorrow'),
    ctx: {
      prayerMethod, reflectionMethod, study: activeStudy,
      // No grátis o título é o trecho inteiro de hoje ("Gênesis 1–2"), que é
      // o que a meta pede; no plano guiado, o capítulo onde a pessoa está.
      readingPassage: hasNoPlan ? '' : todayReadingTitle || (currentBlock?.book && currentBlock?.chapter ? `${bookNameFor(currentBlock.book, lang)} ${currentBlock.chapter}` : ''),
      // O que foi lido hoje no plano, não o último texto aberto.
      readingDonePassage: session.readingDonePassage ?? '',
      readToday: !!planDayEntry?.reading, spentMinutes: spentToday,
      // A próxima leitura do plano (readingTimes.js): o trecho e os minutos.
      nextPassage: session.nextReadingTitle ?? '', nextMinutes: session.nextReadingMinutes ?? null, pauses: readingGoal?.pauses ?? null,
      goalLine: freeGoalLine,
      // Hoje dentro de uma pausa da meta (férias): o cartão diz até quando.
      pausedUntil: pauseToday ? formatGoalDate(parseGoalDateKey(pauseToday.endKey), lang) : '',
      // "Hoje não vou ler" (uma pausa só de hoje): o cartão diz isso.
      skippedToday: !!pauseToday && !!todayOnlyPause(readingGoal),
      // Os minutos do trecho de hoje de verdade (livro curto e fim de livro
      // dão dias menores que o tamanho da sessão).
      readingMinutes: session.todayReadingMinutes ?? null,
    },
    lang,
  })
  // Os botões do cartão só navegam (ver PLAN_BUTTONS em hojeMath.js).
  function handlePlanAction(action) {
    if (action === 'plan') onNavigate?.('routine')
    else if (action === 'listen') onNavigate?.('handsFree')
    // Direto no texto de hoje, não na raiz da Bíblia.
    else if (action === 'read') { if (hasNoPlan) onNavigate?.('adjustPlan'); else onReadToday?.() }
    else if (action === 'adjust') onNavigate?.('adjustPlan')
    else if (action === 'goal') onNavigate?.('readingGoal')
    else if (action === 'retry') loadStepDays()
  }

  // ── A frase e o versículo ──
  // A frase fica até a pessoa trocar. Sem frase, ou com ela desligada no
  // Perfil (por dispositivo, applicationCardVisibilityStore.js), o versículo
  // do dia toma o lugar dela.
  const phrase = pinnedEntry ? homePhrase({ text: pinnedEntry.text, date: pinnedEntry.date, visible: getShowApplicationCard(), todayKey: todayKeyStr, lang }) : null
  const openVerse = homeVerse(verseData)

  // ── Para você ──
  // Pedidos de oração são da Comunidade (Premium). A Home monta de novo a
  // cada visita (screens[activeTab] em App.jsx), então o resumo é relido ao
  // voltar; `active` só pesa enquanto ela está na frente. Falha de leitura:
  // a linha não aparece.
  const [requests, setRequests] = useState(null)
  useEffect(() => {
    if (!active || !session.hasPremium) return
    let alive = true
    pedidosApi.load()
      .then(r => { if (alive) setRequests(requestsSummary(r.pedidos, getSeenPrayers())) })
      .catch(err => { console.error('[hoje] pedidos de oração', err); if (alive) setRequests(null) })
    return () => { alive = false }
  }, [active, session.hasPremium, pedidosApi])
  // Quantos do grupo já leram hoje: o banco só conta para quem modera (0129).
  const pulseGroupId = session.hasPremium && session.groupPlanGoal && (session.myGroups ?? []).find(g => g.groupId === session.groupPlanGoal.groupId)?.myRole === 'moderator' ? session.groupPlanGoal.groupId : null
  const [pulse, setPulse] = useState(null)
  useEffect(() => {
    if (!pulseGroupId) { setPulse(null); return }
    if (!active) return
    let alive = true
    groupPulseApi(pulseGroupId).then(p => { if (alive) setPulse(p) }).catch(err => console.error('[hoje] leitura do grupo', err))
    return () => { alive = false }
  }, [active, pulseGroupId, todayKeyStr, groupPulseApi])
  const [inviteDismissed, setInviteDismissed] = useState(isReadTogetherDismissed)

  // Os desafios variados da igreja de que a pessoa participa (migration
  // 0131): linhas de "Para você", com o botão de marcar.
  const [activities, setActivities] = useState([])
  const inGroups = session.hasPremium && (session.myGroups ?? []).length > 0
  useEffect(() => {
    if (!inGroups) { setActivities([]); return }
    if (!active) return
    let alive = true
    getGroupActivities(null, todayKeyStr).then(list => { if (alive) setActivities(list ?? []) }).catch(err => console.error('[hoje] desafios do grupo', err))
    return () => { alive = false }
  }, [active, inGroups, todayKeyStr, session.accountVersion])
  // A marca que não foi gravada volta atrás; sem o aviso, parecia que o
  // toque não tinha funcionado.
  const [markFailed, setMarkFailed] = useState(false)
  async function markActivity(id) {
    setMarkFailed(false)
    setActivities(list => withMark(list, id, todayKeyStr, true))
    try { await markGroupActivity(id, true, todayKeyStr) } catch (err) {
      console.error('[hoje] marcar desafio', err)
      setActivities(list => withMark(list, id, todayKeyStr, false))
      setMarkFailed(true)
    }
  }

  const latestSummary = (weeklySummaries ?? [])[0]
  const challengeDay = groupChallenge?.day
  const weekGoal = freePlan ? computeCurrentWeekGoal(dailyRoutine, goalHistory, session.weeklyGoalDays) : null
  const paraVoce = paraVoceRows({
    challenge: groupChallenge ? {
      title: groupChallenge.title, dayTitle: challengeDay.dayTitle, done: groupChallenge.doneToday,
      ref: `${lang === 'en' ? (challengeDay.bookEn ?? challengeDay.book) : challengeDay.book} ${challengeDay.chStart === challengeDay.chEnd ? challengeDay.chStart : `${challengeDay.chStart}-${challengeDay.chEnd}`}`,
    } : null,
    activities: activitiesOnToday(activities, todayKeyStr).map(a => todayRow(a, todayKeyStr, lang)),
    requests,
    group: pulse ? { read: pulse.readToday, total: pulse.following, passage: session.readingDonePassage || todayReadingTitle } : null,
    summary: latestSummary ? { seen: !!latestSummary.seen, period: recapPeriodLabel(latestSummary, lang) } : null,
    // O estudo que já está no plano de hoje aparece no cartão do plano.
    study: activeStudy && activeStudy.dayDone < activeStudy.dayTotal && !waitingStudy && !planDayEntry?.study && planState && !planState.steps.some(st => st.key === 'study') ? activeStudy : null,
    invite: canJoinGroups && !inviteDismissed && (session.myGroups ?? []).length === 0 && !!requests && !requests.fromFriends,
    week: weekGoal ? { done: weekGoal.feitos, goal: weekGoal.meta, daysLeft: 7 - todayWeekdayIdx - (planDayEntry?.reading || planDayEntry?.study ? 1 : 0) } : null,
    lang, free: freePlan,
  })
  function handleParaVoceOpen(key) {
    if (key === 'challenge') onOpenBiblePassage?.(challengeDay.book, challengeDay.chStart)
    else if (key.startsWith('activity:')) onOpenGroupActivities?.(activities.find(a => `activity:${a.id}` === key)?.groupId)
    else if (key === 'summary') onOpenWeeklySummary?.(latestSummary.weekKey)
    else if (key === 'requests') onNavigate?.('prayerRequests')
    else if (key === 'group') onOpenGroupReading?.()
    else if (key === 'study') onOpenStudy?.()
    else if (key === 'invite') onNavigate?.('groups')
    else if (key === 'week') onNavigate?.('metrics')
  }
  function handleParaVoceAction(key) {
    if (key === 'challenge') handleMarkChallengeDone()
    else if (key.startsWith('activity:')) markActivity(key.slice('activity:'.length))
    else if (key === 'invite') { dismissReadTogether(); setInviteDismissed(true) }
  }

  // ── Suas anotações (a Biblioteca é Premium) ──
  // No laptop sem frase, o cartão completa a coluna com as quatro últimas.
  const library = useBiblioteca({ api: bibliotecaApi, enabled: active && session.hasPremium, refreshKey: applicationRefreshKey })
  const notes = library.status === 'loading' ? null
    : library.status === 'error' ? { empty: false, count: null, rows: [] }
    : notesCard({ items: library.items, readByDay: library.readByDay, max: wide && !phrase ? 4 : 1, lang })

  // ── Os blocos, montados uma vez e arrumados de dois jeitos ──
  // Quem participa do desafio de leitura do grupo: o plano abaixo já é a
  // parte de hoje dele, e o cartão diz isso; quem ficou para trás vê como
  // terminar junto e pode mudar os dias.
  const challengeMark = challengeOnToday({ plan: session.groupToday, schedule: session.groupSchedule, groupName: session.groupPlanGoal ? session.groupChallengeName : '', lang })
  const blocoPlano = (
    <>
      <EstudoEsperando lang={lang} waiting={waitingStudy} onOpen={onOpenWaiting} />
      {challengeInvite && (
        <section style={styles.invite} aria-label={challengeInvite.label} data-convite="desafio">
          <p style={styles.inviteLabel}><AppIcon name="Award" size={13} strokeWidth={2.4} color="var(--bento-sand-ink)" />{challengeInvite.label}</p>
          <p style={styles.inviteTitle}>{challengeInvite.title}</p>
          <p style={styles.inviteText}>{challengeInvite.text}</p>
          <div style={styles.inviteActions}>
            <button type="button" style={styles.inviteOpen} onClick={challengeInvite.onOpen} data-acao="ver-desafio">{translate('groupGoal.homeInviteOpen', undefined, lang)}</button>
            <button type="button" style={styles.inviteLater} onClick={challengeInvite.onLater} data-acao="convite-agora-nao">{translate('groupGoal.homeInviteLater', undefined, lang)}</button>
          </div>
        </section>
      )}
      <PlanoTerminado
        end={session.planEnd} group={session.planEndGroup} wholeBible={!session.planBooks} hasPremium={session.hasPremium}
        lang={lang} onNavigate={onNavigate} onLeaveGroup={onLeaveGroupReading}
      />
      {/* Só havia a leitura no dia, e o plano terminou: o cartão acima basta. */}
      {todayModules.length > 0 || cardModules.length === 0 ? <CartaoPlano
        wide={wide} card={planCard}
        challenge={challengeMark && {
          ...challengeMark, action: translate(challengeMark.behind ? 'groupGoal.homeBehindAction' : 'groupGoal.homeTodayAction', undefined, lang),
          onOpen: challengeMark.behind ? () => onNavigate?.('adjustPlan') : onOpenGroupReading,
        }}
        onOpenPlan={() => (planCard.free ? handlePlanAction(planCard.button?.action ?? 'read') : onNavigate?.('routine'))} onAction={handlePlanAction} /> : null}
    </>
  )
  const bible = bibleSummary(bibleProgress, currentBibleBook, bibleFinishedAt, lang, b => bookNameFor(b, lang))
  // A trilha é do Premium: no grátis o cartão termina nos três números. Sem
  // trilha começada (a carga falhou), também.
  const trail = !session.hasPremium ? undefined : !gami ? null : trilha ? { ...trailSummary(trilha, lang), level: trilha.level, progressInLevel: trilha.progressInLevel } : undefined
  const blocoCaminhada = (
    <CartaoCaminhada
      wide={wide} trail={trail} numbers={walkNumbers({ weeks, seconds: totalSeconds, books: bibleProgress.livrosCompletos, lang })}
      bible={{ ...bible, pct: formatPct(bibleProgress.percent, lang), aria: bibleCardAria(bibleProgress, lang), reads: bibleReads, marker: bibleProgress.bibliaInteira ? null : currentBibleBook }}
      onOpenBible={onOpenSuaBiblia} onOpenMetrics={() => onNavigate?.('metrics')} onOpenShelf={onOpenEstante} onOpenTrail={onOpenTrilha}
    />
  )
  const blocoParaVoce = (paraVoce.length > 0 || markFailed) && (
    <div>
      {paraVoce.length > 0 && <ParaVoce rows={paraVoce} onOpen={handleParaVoceOpen} onAction={handleParaVoceAction} />}
      {markFailed && <p style={styles.markFailed} role="alert">{translate('groupActivities.markFailed', undefined, lang)}</p>}
    </div>
  )
  const verseActions = { verse: openVerse, onOpen: () => setVerseOpen(true), onShare: handleShareVerse }
  const blocoTexto = phrase ? <FraseAberta phrase={phrase} wide={wide} onOpen={() => onNavigate?.('applicationPhrases')} />
    : openVerse ? <VersiculoAberto {...verseActions} wide={wide} />
    : loading ? <div className="rb-context-skeleton" style={styles.skeletonText} /> : null
  // Num dia de descanso o cartão do plano já é de areia: o versículo fica branco.
  const blocoVersiculo = phrase && openVerse && <CartaoVersiculo {...verseActions} tone={planCard.tone === 'rest' ? 'white' : 'sand'} grow={wide} />
  const blocoAnotacoes = session.hasPremium && (
    <SuasAnotacoes card={notes} grow={wide && !blocoVersiculo} onOpenNote={onOpenNote} onNewSermon={onOpenSermonNote} onOpenLibrary={() => onNavigate?.('notes')} />
  )
  // Teste grátis de 3 dias (TrialBanner): só enquanto vale.
  const faixaTeste = <TrialBanner trial={session.trial} lang={lang} onSubscribe={() => onNavigate?.('upgrade')} />

  return (
    <div style={styles.screen}>
      <div style={wide ? styles.headerWide : styles.header}>
        <div>
          <p style={wide ? styles.greetingWide : styles.greeting}>{greeting}</p>
          <p style={wide ? styles.dateWide : styles.date}>{dateLabel}</p>
        </div>
        {/* `bell`: o sino de avisos, só no celular (no desktop ele mora na
            Sidebar, assim como o avatar — por isso o laptop não repete o
            avatar aqui) — vem pronto do App. */}
        {!wide && (
          <div style={styles.headerActions}>
            {bell}
            <button style={styles.avatar} onClick={() => onOpenProfile?.()} aria-label={translate('nav.profile', undefined, lang)}>
              {avatarInitials}
            </button>
          </div>
        )}
        {wide && <div style={styles.stripWide}><FaixaSemana days={strip} /></div>}
      </div>

      {wide ? (
        <div style={styles.bodyWide}>
          {faixaTeste}
          <div style={styles.columns}>
            <div style={{ ...styles.column, justifyContent: 'space-between' }}>
              {primeirosPassos}
              <div data-tour="today" style={styles.tourWrap}>{blocoPlano}</div>
              {blocoTexto}
              <div data-tour="progress" style={styles.tourWrap}>{blocoCaminhada}</div>
            </div>
            <div style={styles.column}>
              {blocoParaVoce}
              {blocoAnotacoes}
              {blocoVersiculo}
            </div>
          </div>
        </div>
      ) : (
        <div style={styles.body}>
          <FaixaSemana days={strip} />
          {faixaTeste}
          {primeirosPassos}
          <div data-tour="today" style={styles.tourWrap}>{blocoPlano}</div>
          {blocoTexto}
          <div data-tour="progress" style={styles.tourWrap}>{blocoCaminhada}</div>
          {blocoParaVoce}
          {blocoAnotacoes}
          {blocoVersiculo}
        </div>
      )}

      {verseOpen && verseData.text && (
        <FolhaVersiculo
          verse={verseData} saved={verseSaved} sharing={sharingVerse}
          onSave={handleSaveVerse} onShare={handleShareVerse}
          onOpenText={() => { setVerseOpen(false); handleOpenVerseText() }}
          onClose={() => setVerseOpen(false)}
        />
      )}
    </div>
  )
}

// "25 a 31 de agosto" — mesmo formato de weekRangeLabel
// (recap/weeklySummaryMath.js), reimplementado igual aqui só pra não puxar
// o módulo inteiro do resumo semanal (que também carrega chaptersRangeLabel
// etc., sem uso nesta tela) por uma função só.
function recapPeriodLabel(summary, lang) {
  const [sy, sm, sd] = summary.startKey.split('-').map(Number)
  const [ey, em, ed] = summary.endKey.split('-').map(Number)
  const start = new Date(sy, sm - 1, sd)
  const end = new Date(ey, em - 1, ed)
  const locale = lang === 'en' ? 'en-US' : 'pt-BR'
  if (sy === ey && sm === em) {
    const month = end.toLocaleDateString(locale, { month: 'long' })
    return lang === 'en' ? `${sd}–${ed} ${month}` : `${sd} a ${ed} de ${month}`
  }
  const startLabel = start.toLocaleDateString(locale, { day: 'numeric', month: 'short' })
  const endLabel = end.toLocaleDateString(locale, { day: 'numeric', month: 'short' })
  return lang === 'en' ? `${startLabel} – ${endLabel}` : `${startLabel} a ${endLabel}`
}

const FONT = 'var(--font-bento)'
const styles = {
  // O convite para o desafio de leitura do grupo.
  markFailed: { fontFamily: 'var(--font-bento)', fontSize: 12.5, fontWeight: 600, lineHeight: 1.4, color: 'var(--bento-now-text)', margin: '8px 4px 0' },
  invite: { flexShrink: 0, borderRadius: 24, background: 'var(--bento-sand)', padding: '16px 18px' },
  inviteLabel: { display: 'flex', alignItems: 'center', gap: 6, fontFamily: 'var(--font-bento)', fontSize: 10, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--bento-sand-ink)', margin: 0 },
  inviteTitle: { fontFamily: 'var(--font-bento)', fontSize: 19, fontWeight: 800, lineHeight: 1.2, letterSpacing: '-.5px', color: 'var(--bento-sand-ink-strong)', margin: '8px 0 0' },
  inviteText: { fontFamily: 'var(--font-bento)', fontSize: 13, fontWeight: 600, lineHeight: 1.4, color: 'var(--bento-sand-ink)', margin: '4px 0 0' },
  inviteActions: { display: 'flex', alignItems: 'center', gap: 6, marginTop: 12 },
  inviteLater: { height: 44, padding: '0 12px', border: 'none', background: 'none', fontFamily: 'var(--font-bento)', fontSize: 13, fontWeight: 700, color: 'var(--bento-sand-ink)', cursor: 'pointer' },
  inviteOpen: { flexShrink: 0, height: 44, padding: '0 16px', borderRadius: 13, border: 'none', background: 'var(--bento-ink)', fontFamily: 'var(--font-bento)', fontSize: 12.5, fontWeight: 800, color: '#fff', cursor: 'pointer' },
  // Embrulho só para o passeio guiado achar o cartão; não muda o layout.
  tourWrap: { display: 'contents' },
  screen: { background: 'var(--bento-bg)', height: '100%', overflowY: 'auto', WebkitOverflowScrolling: 'touch', display: 'flex', flexDirection: 'column' },
  header: { flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '20px 20px 0' },
  body: { padding: '12px 16px calc(var(--nav-height) + 24px)', display: 'flex', flexDirection: 'column', gap: 12 },
  headerActions: { display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 },
  greeting: { fontFamily: FONT, fontSize: 21, fontWeight: 800, lineHeight: 1.25, letterSpacing: '-.7px', color: 'var(--bento-ink)', margin: 0, maxWidth: 'calc((100vw - 150px) / var(--text-zoom, 1))', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  date: { fontFamily: FONT, fontSize: 13, fontWeight: 600, lineHeight: 1.25, color: 'var(--bento-t2)', margin: '1px 0 0' },
  avatar: {
    width: 38, height: 38, flexShrink: 0, borderRadius: 13, border: 'none', padding: 0, background: 'var(--bento-accent)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
    fontFamily: FONT, fontSize: 12, fontWeight: 800, lineHeight: '38px', color: 'var(--bento-ink)',
  },

  skeletonText: { flexShrink: 0, height: 76, borderRadius: 20, background: 'var(--bento-line)', margin: '18px 24px' },

  // ── Laptop (useIsWide): duas colunas ──
  headerWide: { flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 24, padding: '30px 36px 0' },
  stripWide: { width: 390, flexShrink: 0 },
  greetingWide: { fontFamily: FONT, fontSize: 30, fontWeight: 800, lineHeight: 1.05, letterSpacing: '-1.1px', color: 'var(--bento-ink)', margin: 0 },
  dateWide: { fontFamily: FONT, fontSize: 14, fontWeight: 500, lineHeight: 1.2, color: 'var(--bento-t2)', margin: '7px 0 0' },
  bodyWide: { padding: '20px 36px 36px', display: 'flex', flexDirection: 'column', gap: 14, flex: '1 0 auto' },
  columns: { display: 'grid', gridTemplateColumns: 'minmax(0, 1.62fr) minmax(0, 1fr)', gap: 14, alignItems: 'stretch' },
  column: { minWidth: 0, display: 'flex', flexDirection: 'column', gap: 14 },
}
