// HomeScreen.jsx — Hoje (handoff-hoje-50, H1), rota `/`. Quatro blocos,
// nesta ordem e nada entre eles:
//   1. Sua caminhada — o cartão da Bíblia (a roda em 132px) e os três
//      quadrados Semanas · Dias · Selos;
//   2. Seu plano de hoje — os passos de hoje com círculos e o único botão
//      laranja da tela (o mesmo "abrir o passo de agora e emendar os
//      seguintes" do Meu Plano);
//   3. Próxima conquista — "a mais perto" de Minhas conquistas;
//   4. Para hoje — resumo da semana (só não lido), versículo do dia,
//      aplicação de ontem com "Cumpri", anotar uma pregação (e o desafio
//      de leitura do grupo, quando há um ativo).
// As mensagens novas viraram o número na aba Comunidade (BottomNav.jsx).
//
// Nada aqui é calculado de novo: percentual, semanas, cápsulas, selos,
// passos de hoje e "a mais perto" vêm das funções da gamificação
// (src/gamification) e do Meu Plano (src/meuPlano); src/hoje/hojeMath.js
// só dá as palavras de cada bloco. A tela pinta em camadas: a roda e o
// cartão do plano primeiro; semanas, selos, conquista e as linhas que
// dependem de busca chegam logo depois, com esqueleto — nunca um spinner
// de tela cheia.
import { useEffect, useMemo, useState } from 'react'
import { useIsWide } from '../utils/useIsDesktop'
import EstudoEsperando from '../components/estudos/EstudoEsperando'
import AppIcon from '../icons/AppIcon'
import { totalsByStep, withStudyRows, shownMinutes } from '../metrics/sessionDurationMath'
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
import { computeMeuPlano, resolveMinutes, tomorrowCard } from '../meuPlano/meuPlanoMath'
import { loadActiveStudy } from '../meuPlano/activeStudy'
import CartaoPlano from '../components/hoje/CartaoPlano'
import PlanoTerminado from '../components/plano/PlanoTerminado'
import { modulesFor } from '../plan/planEndMath'
import CartaoTrilha from '../components/hoje/CartaoTrilha'
import ParaHoje from '../components/hoje/ParaHoje'
import CartaoFrase from '../components/hoje/CartaoFrase'
import FolhaVersiculo from '../components/hoje/FolhaVersiculo'
import { computeTrilha } from '../gamification/trilhaMath'
import CartaoBiblia from '../components/hoje/CartaoBiblia'
import QuadradosCaminhada from '../components/hoje/QuadradosCaminhada'
import { computeBibleProgress } from '../gamification/bibleProgressMath'
import { bookInfo } from '../data/gamificationBlocks'
import { loadGamificationStats } from '../gamification/evaluate'
import { recentSeals } from '../gamification/sealDetails'
import { bibleFinishedIso, buildPlanCard, homePhrase, paraHojeRows, requestsSummary, requestsLine } from '../hoje/hojeMath'
import { pedidosApi as realPedidosApi } from '../pedidos/pedidosApi'
import { bookNameFor } from '../utils/progress'
import { computeProjection } from '../plan/readingProjection'
import { getReadingGoal } from '../plan/readingGoalStore'
import { goalProgress, goalHomeLine, pauseOn, todayOnlyPause, formatGoalDate, parseGoalDateKey } from '../plan/readingGoalMath'
import { minutesForToday } from '../plan/readingTimes'
import TrialBanner from '../components/TrialBanner'
import { challengeOnToday } from '../groups/groupChallengeMath'
import { activitiesOnToday, todayRow, withMark } from '../groups/groupActivitiesMath'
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
  onOpenWeeklySummary, weeklySummaries, onOpenBiblePassage, onOpenSermonNote,
  applicationRefreshKey, todayKey, onOpenSuaBiblia, onOpenEstante, onOpenTrilha, gamification,
  bell = null, primeirosPassos = null, waitingStudy = null, onOpenWaiting,
  active = true, pedidosApi = realPedidosApi,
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
  // aparece — pedido dela, 2026-12-15. Ver buildFreePlanCard em hojeMath.js.
  const freePlan = !session.hasPremium
  const cardModules = useMemo(() => (freePlan ? ['reading'] : routineModules), [freePlan, routineModules])
  // Plano terminado: hoje não há leitura a pedir (planEndMath.js).
  const todayModules = useMemo(() => modulesFor(cardModules, session.readingOver), [cardModules, session.readingOver])
  const planState = useMemo(
    () => (stepDays ? computeMeuPlano({ routineModules: todayModules, stepDays, minutes: todayMinutes, dayEntry: planDayEntry, todayIdx: todayWeekdayIdx, hasActiveStudy: !!activeStudyId }) : null),
    [todayModules, stepDays, todayMinutes, planDayEntry, todayWeekdayIdx, activeStudyId],
  )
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
    return finishDateLabel ? translate('hojeTx.freeGoalLine', { date: finishDateLabel }, lang) : ''
  }, [freePlan, hasNoPlan, stepDays, readingGoal, planSet, planMinutes.reading, session.planBooks, session.planStart?.book, session.planStart?.chapter, session.planFinished, session.readingDoneToday, lang])
  const pauseToday = freePlan && readingGoal ? pauseOn(readingGoal.pauses) : null
  // Só o que falta ler do trecho (readingTimes.js) — o par dos minutos.
  const todayReadingTitle = session.todayReadingTitle ?? ''
  const planCard = buildPlanCard({
    loadError: stepDaysLoadError, stepDays, routineModules: todayModules, state: planState, free: freePlan,
    ctx: {
      prayerMethod, reflectionMethod, study: activeStudy,
      // No grátis o título é o trecho inteiro de hoje ("Gênesis 1–2"), que é
      // o que a meta pede; no plano guiado, o capítulo onde a pessoa está.
      readingPassage: hasNoPlan ? '' : todayReadingTitle || (currentBlock?.book && currentBlock?.chapter ? `${bookNameFor(currentBlock.book, lang)} ${currentBlock.chapter}` : ''),
      // O que foi lido hoje no plano, não o último texto aberto.
      readingDonePassage: session.readingDonePassage ?? '',
      goalLine: freeGoalLine,
      // O cartão oferece "Tempo de hoje" (sem meta ainda, a folha leva
      // para escolher uma). Com a leitura de hoje já feita, ou num plano
      // que não segue a meta (cronológico, por tema, do grupo), não aparece.
      // ("Mudar só hoje" saiu com a meta por data, 2026-12-20.)
      canSetToday: false,
      // Hoje dentro de uma pausa da meta (férias): o cartão diz até quando.
      pausedUntil: pauseToday ? formatGoalDate(parseGoalDateKey(pauseToday.endKey), lang) : '',
      // "Hoje não vou ler" (uma pausa só de hoje): o cartão diz isso, e dá
      // para voltar atrás em "Mudar só hoje".
      skippedToday: !!pauseToday && !!todayOnlyPause(readingGoal),
      // Os minutos do trecho de hoje de verdade (livro curto e fim de livro
      // dão dias menores que o tamanho da sessão).
      readingMinutes: session.todayReadingMinutes ?? null,
    },
    nextWeekdayIdx: stepDays ? (tomorrowCard({ routineModules: modulesFor(cardModules, session.readingOver, 'tomorrow'), stepDays, minutes: planMinutes, todayIdx: todayWeekdayIdx })?.weekdayIdx ?? null) : null,
    lang,
  })
  // O botão do cartão: 'start' é a MESMA função do botão do Meu Plano
  // (abre o passo de agora e emenda os seguintes); as outras só navegam.
  function handlePlanAction(action) {
    if (action === 'plan') onNavigate?.('routine')
    else if (action === 'listen') onNavigate?.('handsFree')
    // Direto no texto de hoje, não na raiz da Bíblia.
    else if (action === 'read') { if (hasNoPlan) onNavigate?.('adjustPlan'); else onReadToday?.() }
    else if (action === 'adjust') onNavigate?.('adjustPlan')
    else if (action === 'goal') onNavigate?.('readingGoal')
    else if (action === 'todayTime') onNavigate?.('todayTime')
    else if (action === 'retry') loadStepDays()
  }

  // ── Bloco 4 — PARA HOJE (handoff-hoje-50 §6) ──
  // A frase da pessoa tem o próprio cartão, no alto da tela (pedido dela,
  // 2026-12-29). A preferência de mostrar/esconder (Perfil, por
  // dispositivo, applicationCardVisibilityStore.js) continua valendo.
  const phrase = pinnedEntry ? homePhrase({ text: pinnedEntry.text, date: pinnedEntry.date, visible: getShowApplicationCard(), todayKey: todayKeyStr, lang }) : null

  // Pedidos de oração no Hoje (pedido dela, 2026-12-16): um botão só deles
  // — chega-se aos pedidos sem passar pelo plano — que diz quantos ainda
  // esperam a oração de hoje. Pedidos são da Comunidade (Premium): no
  // grátis o botão não aparece. A Home monta de novo a cada visita (screens[activeTab]
  // em App.jsx), então o resumo é relido ao voltar — orar na Súplica ou na
  // lista muda o número; `active` só pesa enquanto ela está na frente.
  // Falha de leitura: o botão fica com a frase genérica.
  const [requests, setRequests] = useState(null)
  useEffect(() => {
    if (!active || !session.hasPremium) return
    let alive = true
    pedidosApi.load()
      .then(r => { if (alive) setRequests(requestsSummary(r.pedidos)) })
      .catch(err => { console.error('[hoje] pedidos de oração', err); if (alive) setRequests(null) })
    return () => { alive = false }
  }, [active, session.hasPremium, pedidosApi])

  // Os desafios variados da igreja de que a pessoa participa (migration
  // 0131): linhas da lista "Para hoje", com o botão de marcar.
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
  const paraHoje = paraHojeRows({
    challenge: groupChallenge ? {
      title: groupChallenge.title, dayTitle: challengeDay.dayTitle, done: groupChallenge.doneToday,
      ref: `${lang === 'en' ? (challengeDay.bookEn ?? challengeDay.book) : challengeDay.book} ${challengeDay.chStart === challengeDay.chEnd ? challengeDay.chStart : `${challengeDay.chStart}-${challengeDay.chEnd}`}`,
    } : null,
    activities: activitiesOnToday(activities, todayKeyStr).map(a => todayRow(a, todayKeyStr, lang)),
    summary: latestSummary ? { seen: !!latestSummary.seen, period: recapPeriodLabel(latestSummary, lang) } : null,
    verse: verseData, verseLoading: loading,
    lang, free: !session.hasPremium,
  })
  function handleParaHojeOpen(key) {
    if (key === 'challenge') onOpenBiblePassage?.(challengeDay.book, challengeDay.chStart)
    else if (key.startsWith('activity:')) onOpenGroupActivities?.(activities.find(a => `activity:${a.id}` === key)?.groupId)
    else if (key === 'summary') onOpenWeeklySummary?.(latestSummary.weekKey)
    else if (key === 'verse') { if (verseData.text) setVerseOpen(true) }
    else if (key === 'sermon') onOpenSermonNote?.()
  }
  function handleParaHojeAction(key) {
    if (key === 'challenge') handleMarkChallengeDone()
    else if (key.startsWith('activity:')) markActivity(key.slice('activity:'.length))
  }

  // ── Bloco 1 — SUA CAMINHADA (handoff-hoje-50 §3) ──
  // A roda: só completedSet (síncrono, 1.189 consultas num Set) — nada de rede,
  // nada que atrase a primeira pintura. Memo: recalcula só quando o
  // progresso muda. Marcador = livro da sessão de hoje, se for um livro
  // da Bíblia (sem plano de leitura ativo, sem marcador).
  const bibleProgress = useMemo(() => computeBibleProgress(completedSet), [completedSet])
  const bibleReads = useMemo(() => {
    const out = {}
    for (const nome in bibleProgress.porLivro) out[nome] = bibleProgress.porLivro[nome].lidos
    return out
  }, [bibleProgress])
  const currentBibleBook = todaySession?.type !== 'reflection' && todaySession?.book && bookInfo(todaySession.book) ? todaySession.book : null
  // Semanas, selos e a data de término vêm de UMA carga das fontes da
  // gamificação (a mesma de Minhas conquistas), que não segura o resto da
  // tela: enquanto não chega, só os números e complementos que dependem
  // dela ficam em esqueleto. Uma falha cai no mesmo default seguro de
  // antes (sem histórico de meta, sem datas).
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
  const firstActivityKey = gami?.firstActivityIso ? dateKey(new Date(gami.firstActivityIso)) : null
  // Selos: a linha que o App mantém (atualizada logo depois de cada
  // avaliação) quando existe; senão a que veio na carga acima.
  const bookSeals = gamification?.bookSeals ?? gami?.row.bookSeals ?? null
  const sealNames = useMemo(() => (bookSeals ? recentSeals(bibleProgress.completos, bookSeals) : null), [bibleProgress, bookSeals])
  // Bloco 3 — SUA TRILHA (Trilha na montanha, dezembro de 2026): no lugar
  // da "Próxima conquista", logo depois do plano. Recalculada das mesmas
  // fontes da gamificação a partir do dia em que a pessoa entrou na trilha
  // (journey.startedAt, gravado pelo App na primeira abertura).
  const journey = gamification?.journey ?? gami?.row?.journey ?? null
  const trilha = useMemo(() => (gami?.stats?.progress && journey?.startedAt ? computeTrilha({ startedAt: journey.startedAt, stats: gami.stats }) : null), [gami, journey?.startedAt])
  const bibleFinishedAt = useMemo(
    () => (bibleProgress.bibliaInteira && gami ? bibleFinishedIso(gami.stats.chapterRows) : null),
    [bibleProgress.bibliaInteira, gami],
  )

  // Os blocos da tela, montados uma vez e arrumados de dois jeitos: no
  // celular, uma coluna na ordem do handoff (Bíblia → quadrados → plano →
  // trilha → Para hoje); no laptop (useIsWide), duas colunas — à esquerda
  // o que se faz hoje (plano e Para hoje), à direita a caminhada (Bíblia,
  // quadrados e trilha).
  // "Tempo com Deus" no total (só no laptop, quarto quadrado): soma das
  // sessões que a carga da gamificação já trouxe — nenhuma leitura a mais.
  const totalSeconds = useMemo(() => {
    if (!gami) return null
    // Com o tempo de estudo, que fica no dia: o mesmo total das Métricas.
    return shownMinutes(totalsByStep(withStudyRows(gami.stats.sessionRows, dailyRoutine))) * 60
  }, [gami, dailyRoutine])

  const blocoBiblia = (
    // Bloco 1 — SUA CAMINHADA (handoff-hoje-50 §3): o cartão da Bíblia
    // e os três quadrados Semanas · Dias · Selos.
    <CartaoBiblia
      wide={wide} progress={bibleProgress} reads={bibleReads} currentBook={currentBibleBook}
      finishedIso={bibleFinishedAt} onOpen={onOpenSuaBiblia}
    />
  )
  const blocoQuadrados = (
    <QuadradosCaminhada
      wide={wide} timeSeconds={wide ? totalSeconds : undefined}
      dailyRoutine={dailyRoutine} goalHistory={gami ? gami.row.goalHistory : null}
      weeklyGoalDays={session.weeklyGoalDays} weeklyDays={session.weeklyDays} firstActivityKey={firstActivityKey}
      livrosCompletos={bibleProgress.livrosCompletos} totalLivros={bibleProgress.totalLivros} sealNames={sealNames}
      onOpenMetrics={() => onNavigate?.('metrics')} onOpenEstante={onOpenEstante}
    />
  )
  // Bloco 2 — SEU PLANO DE HOJE (handoff-hoje-50 §4). Pinta assim que
  // os dias do plano chegam, sem esperar o resto da tela.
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
  // Bloco 3 — SUA TRILHA, com esqueleto enquanto a carga não vem. A trilha
  // é do Premium: no grátis o cartão não aparece (nada do Premium no Hoje
  // de quem está no grátis).
  const blocoTrilha = !session.hasPremium ? null : !gami
    ? <div className="rb-context-skeleton" style={{ ...styles.skeletonBlock, height: 84 }} />
    : trilha && <CartaoTrilha trilha={trilha} lang={lang} onOpen={onOpenTrilha} />
  // O botão "Pedidos de oração" (só Premium): leva à lista de pedidos, a
  // mesma que a Súplica mostra dentro do plano.
  const blocoPedidos = session.hasPremium && (
    <button type="button" style={styles.requests} onClick={() => onNavigate?.('prayerRequests')}>
      <span style={styles.requestsIcon} aria-hidden="true">
        <AppIcon name="HandHeart" size={20} strokeWidth={2} color="var(--bento-accent)" />
      </span>
      <span style={styles.requestsText}>
        <span style={styles.requestsTitle}>{translate('hojeTx.requestsTitle', undefined, lang)}</span>
        <span style={styles.requestsSub}>{requestsLine(requests, lang)}</span>
      </span>
      <span style={styles.requestsGo} aria-hidden="true">
        <AppIcon name="ArrowRight" size={16} strokeWidth={2.6} color="var(--bento-ink)" />
      </span>
    </button>
  )
  // Bloco 4 — PARA HOJE (handoff-hoje-50 §6).
  const blocoParaHoje = paraHoje.length > 0 && (
    <div>
      <ParaHoje rows={paraHoje} onOpen={handleParaHojeOpen} onAction={handleParaHojeAction} />
      {markFailed && <p style={styles.markFailed} role="alert">{translate('groupActivities.markFailed', undefined, lang)}</p>}
    </div>
  )
  const blocoFrase = phrase && <CartaoFrase phrase={phrase} wide={wide} onOpen={() => onNavigate?.('applicationPhrases')} />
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
      </div>

      {wide ? (
        <div style={styles.bodyWide}>
          {faixaTeste}
          {blocoFrase}
          {/* Sua caminhada em evidência: a roda da Bíblia e os quatro
              números numa faixa de ponta a ponta, antes do plano. */}
          <div style={styles.walkHead}>
            <p style={styles.walkLabel}>{translate('hojeTx.walk', undefined, lang)}</p>
            <button type="button" style={styles.walkLink} onClick={() => onNavigate?.('metrics')}>
              {translate('hojeTx.seeMetrics', undefined, lang)}
              <AppIcon name="ArrowRight" size={13} strokeWidth={2.2} color="var(--bento-t2)" />
            </button>
          </div>
          <div style={styles.walk}>
            {blocoBiblia}
            {blocoQuadrados}
          </div>
          <div style={styles.columns}>
            <div style={styles.colMain}>
              {primeirosPassos}
              <div data-tour="today" style={styles.tourWrap}>{blocoPlano}</div>
            </div>
            <div style={styles.colAside}>
              {blocoPedidos}
              {blocoParaHoje}
              {blocoTrilha}
            </div>
          </div>
        </div>
      ) : (
        <div style={styles.body}>
          {faixaTeste}
          {blocoFrase}
          {primeirosPassos}
          <div data-tour="progress" style={styles.tourWrap}>{blocoBiblia}</div>
          {blocoQuadrados}
          <div data-tour="today" style={styles.tourWrap}>{blocoPlano}</div>
          {blocoPedidos}
          {blocoTrilha}
          {blocoParaHoje}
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
  header: { flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '22px 20px 0' },
  body: { padding: '14px 20px calc(var(--nav-height) + 24px)', display: 'flex', flexDirection: 'column', gap: 10 },
  headerActions: { display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 },
  greeting: { fontFamily: FONT, fontSize: 21, fontWeight: 800, lineHeight: 1.1, letterSpacing: '-.7px', color: 'var(--bento-ink)', margin: 0, maxWidth: 'calc((100vw - 150px) / var(--text-zoom, 1))', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  date: { fontFamily: FONT, fontSize: 12.5, fontWeight: 500, lineHeight: 1.2, color: 'var(--bento-t2)', margin: '4px 0 0' },
  avatar: {
    width: 38, height: 38, flexShrink: 0, borderRadius: 13, border: 'none', padding: 0, background: 'var(--bento-accent)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
    fontFamily: FONT, fontSize: 12, fontWeight: 800, lineHeight: '38px', color: 'var(--bento-ink)',
  },

  skeletonBlock: { borderRadius: 24, background: 'var(--bento-line)' },

  // O botão "Pedidos de oração": um cartão de tinta, com a seta laranja.
  requests: { width: '100%', minHeight: 72, border: 'none', borderRadius: 24, background: 'var(--bento-ink)', padding: '14px 14px 14px 16px', display: 'flex', alignItems: 'center', gap: 13, cursor: 'pointer', textAlign: 'left', boxSizing: 'border-box' },
  requestsIcon: { width: 44, height: 44, flexShrink: 0, borderRadius: 15, background: 'rgba(255,255,255,.08)', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  requestsText: { flex: 1, minWidth: 0 },
  requestsTitle: { display: 'block', fontFamily: FONT, fontSize: 15.5, fontWeight: 800, lineHeight: 1.15, letterSpacing: '-.3px', color: '#fff', margin: '0 0 4px' },
  requestsSub: { display: 'block', fontFamily: FONT, fontSize: 12, fontWeight: 500, lineHeight: 1.3, color: 'rgba(255,255,255,.6)' },
  requestsGo: { width: 40, height: 40, flexShrink: 0, borderRadius: 14, background: 'var(--bento-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center' },

  // ── Laptop (useIsWide): duas colunas ──
  headerWide: { flex: 'none', display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', padding: '36px 36px 0' },
  greetingWide: { fontFamily: FONT, fontSize: 30, fontWeight: 800, lineHeight: 1.05, letterSpacing: '-1.1px', color: 'var(--bento-ink)', margin: 0 },
  dateWide: { fontFamily: FONT, fontSize: 14, fontWeight: 500, lineHeight: 1.2, color: 'var(--bento-t2)', margin: '7px 0 0' },
  bodyWide: { padding: '24px 36px 40px', display: 'flex', flexDirection: 'column', gap: 12 },
  walkHead: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 4px' },
  walkLabel: { fontFamily: FONT, fontSize: 10, fontWeight: 800, lineHeight: 1, letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--bento-t3)', margin: 0 },
  walkLink: { display: 'flex', alignItems: 'center', gap: 6, border: 'none', background: 'none', padding: '4px 0', cursor: 'pointer', fontFamily: FONT, fontSize: 12.5, fontWeight: 700, color: 'var(--bento-t2)' },
  walk: { display: 'grid', gridTemplateColumns: 'minmax(300px, 1.45fr) minmax(0, 2fr)', gap: 10, alignItems: 'stretch', marginBottom: 6 },
  columns: { display: 'grid', gridTemplateColumns: 'minmax(0, 1.55fr) minmax(320px, 1fr)', gap: 14, alignItems: 'start' },
  colMain: { minWidth: 0, display: 'flex', flexDirection: 'column', gap: 12 },
  colAside: { minWidth: 0, display: 'flex', flexDirection: 'column', gap: 12 },
}
