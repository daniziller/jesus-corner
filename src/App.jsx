import { useState, useMemo, useEffect, useRef, lazy, Suspense } from 'react'
import { computeWeeksInGoal as computeWeeksInGoalWithHistory } from './gamification/weeksMath'
import { computeBibleProgress } from './gamification/bibleProgressMath'
import { Analytics as VercelAnalytics } from '@vercel/analytics/react'
import AppIcon from './icons/AppIcon'
import BottomNav from './components/BottomNav'
import Sidebar from './components/Sidebar'
import { BibleListenProvider } from './audio/BibleListenProvider'
import EscutaGlobal from './components/escuta/EscutaGlobal'
import { useIsDesktop } from './utils/useIsDesktop'
import AuthScreen, { HAS_AUTH_KEY } from './screens/AuthScreen'
import OnboardingFlow from './screens/OnboardingFlow'
import WelcomeScreen from './screens/WelcomeScreen'
import EntradaMoldura from './components/EntradaMoldura'
import BrandMark from './components/BrandMark'
import BrandLogo from './components/BrandLogo'
import SignupScreen from './screens/SignupScreen'
import ConsentRefreshScreen from './screens/ConsentRefreshScreen'
import AiConsentSheet from './privacy/AiConsentSheet'
import { needsConsentRefresh, flushPendingConsents } from './privacy/consent'
import { pingCampaign } from './analytics/campaignTrack'
import LanguageSelectScreen from './screens/LanguageSelectScreen'
import { migrateGuestRow, resetSessionGuard } from './backend/userDataStore'
import { migrateGuestExtraTables } from './backend/guestTableStore'
import { clearGuestInviteState } from './onboarding/guestInviteStore'
import { saveOnboardingAnswers, getOnboardingAnswers, clearOnboardingAnswers, savePendingReminder, getPendingReminder, clearPendingReminder } from './onboarding/onboardingAnswers'
import HomeScreen from './screens/HomeScreen'
import PrayerScreen from './screens/PrayerScreen'
import PrayerRequestsScreen from './screens/PrayerRequestsScreen'
import PrayerRequestDetailScreen from './screens/PrayerRequestDetailScreen'
import BlessingScreen from './screens/BlessingScreen'
import ReadingChoiceScreen from './screens/ReadingChoiceScreen'
import PhysicalReadingScreen from './screens/PhysicalReadingScreen'
import ReadingSummaryScreen from './screens/ReadingSummaryScreen'
import ReflectionScreen from './screens/ReflectionScreen'
import FloatingTimerPill from './components/timer/FloatingTimerPill'
import { floatingTimerFor } from './timer/floatingTimerMath'
import PlanClockBar from './components/timer/PlanClockBar'
import { usePlanClock } from './timer/usePlanClock'
import { PlanClockContext } from './timer/PlanClockContext'
import { getFreeReadingPosition } from './bible/freeReadingPositionStore'
import { PassageNavContext } from './original/PassageNavContext'
import ReadingOrganizeScreen from './screens/ReadingOrganizeScreen'
import StudyOrganizeScreen from './screens/StudyOrganizeScreen'
import AiSettingsScreen from './screens/AiSettingsScreen'
import ContactScreen from './screens/ContactScreen'
import PessoasBloqueadasScreen from './screens/PessoasBloqueadasScreen'
import BibliotecaScreen from './screens/BibliotecaScreen'
import PaginaDeAnotacao from './screens/PaginaDeAnotacao'
import NotaDeVersiculoScreen from './screens/NotaDeVersiculoScreen'
import { recoverLocalDraft, recoverLocalNote } from './anotar/recuperarRascunho'
import ApplicationPhrasesScreen from './screens/ApplicationPhrasesScreen'
import ThemePlanScreen from './screens/ThemePlanScreen'
import AddStudyScreen from './screens/AddStudyScreen'
import PublicStudiesScreen from './screens/PublicStudiesScreen'
import CreateStudyScreen from './screens/CreateStudyScreen'
import StudyProposalScreen from './screens/StudyProposalScreen'
import CreateAiStudyScreen from './screens/CreateAiStudyScreen'
import StudyProposalNewScreen from './screens/StudyProposalNewScreen'
import GroupPlanReaderScreen from './screens/GroupPlanReaderScreen'
import ChronologicalPlanScreen from './screens/ChronologicalPlanScreen'
import JourneyScreen from './screens/JourneyScreen'
import GroupsScreen from './screens/GroupsScreen'
import MessagesScreen from './screens/MessagesScreen'
import StudiesScreen from './screens/StudiesScreen'
import MetricsScreen from './screens/MetricsScreen'
import MetricsBlocksScreen from './screens/MetricsBlocksScreen'
import ProfileScreen from './screens/ProfileScreen'
import ProfileSheet from './screens/ProfileSheet'
import FolhaDeConfirmacao from './components/FolhaDeConfirmacao'
import LanguageSettingsScreen from './screens/LanguageSettingsScreen'
import AppearanceScreen from './screens/AppearanceScreen'
import GroupAdminScreen from './screens/GroupAdminScreen'
import ReportedMessageScreen from './screens/ReportedMessageScreen'
import GroupMembersScreen from './screens/GroupMembersScreen'
import GroupReadingActivityScreen from './screens/GroupReadingActivityScreen'
import CreateGroupChallengeScreen from './screens/CreateGroupChallengeScreen'
import GroupChallengeProposalScreen from './screens/GroupChallengeProposalScreen'
import ReportProblemScreen from './screens/ReportProblemScreen'
import UpgradeScreen from './screens/UpgradeScreen'
import AdminMfaGate from './admin/AdminMfaGate'
import HandsFreeScreen from './screens/HandsFreeScreen'
import OfflineScreen from './screens/OfflineScreen'
import NotificationBell from './components/NotificationBell'
import { getCurrentUser, logout, waitForPendingLogout, updateLanguage, needsPasswordChange, onAuthEvent, ensureAccountLanguage, takeIntentionalSignOut, hasStoredSession, isConnectionError } from './auth/authStore'
import { LOGIN_LINK } from './auth/loginLink'
import { getCompletedSet, markKeysDone, markKeysUndone } from './progress/progressStore'
import { restartReading } from './reading/reiniciarStore'
import { markChaptersManually, unmarkChaptersManually } from './bible/manualChapterMarks'
import { logChaptersRead, getAllChapterReadRows } from './bible/chapterReadLog'
import { deriveProgress, pickActiveBlock, computeOverallStats, computeGamificationStats, sessionKeys, computeCompletedBooks, computeBookChapterCounts, bookNameFor } from './utils/progress'
import { isAtLeast } from './utils/age'
import { getPrayerStats } from './prayer/prayerStatsStore'
import { readWhenSaved } from './backend/userDataStore'
import { canRefreshAccount, awayLongEnough } from './backend/refreshMath'
import { getDailyRoutine, setStepDone, setThemePicks, setStepProgress, setPlanRead, setBookReflectionDay, addStudySeconds } from './routine/dailyRoutineStore'
import { dayStepsFor, afterReadingPath, historyBackToReading } from './passos/passosDoDiaMath'
import { planBaseSet, planReadOf, withPlanReadEntry, dayReading, doneReadingLabel, withBookReflection, passageUpTo, closesToday, closesReadingDay, keysReadNow, keysMinutes } from './plan/dayReadingMath'
import { DEFAULT_ROUTINE_MODULES, computeWeekGoalProgress, computeWeeksInGoal, DEFAULT_WEEKLY_GOAL_DAYS } from './routine/routineStreak'
import { getWeeklyGoalDays } from './routine/weeklyGoalStore'
import { getRoutineModules, setRoutineModules as persistRoutineModules } from './routine/routineModulesStore'
import { getActiveStudyId, setActiveStudyId as persistActiveStudyId } from './studies/activeStudyStore'
import {
  getBibleOrderMode, setBibleOrderMode as persistBibleOrderMode, getCustomBookOrder, setCustomBookOrder as persistCustomBookOrder,
  getPlanPosition, setPlanPosition as persistPlanPosition,
} from './reading/bibleOrderStore'
import { planQueue, splitPointsFor, findPlanSession, sessionAt, planTotals, resolveNextChapter, orderedPlanSessions } from './reading/bibleOrderMath'
import { getStepDays, setStepDays as persistStepDays, stepsScheduledForWeekday, nextScheduledWeekday } from './routine/stepDaysStore'
import { getStudyFinishPrefs } from './studies/studyFinishPrefsStore'
import { WEEKDAY_FULL, goalWeekDays, sameWeekDays, countTrue } from './routine/weeklyDaysMath'
import { STEP_ORDER } from './routine/planTodayRows'
import { dateKey } from './utils/dateKey'
import { getSelectedPlanId, setSelectedPlanId } from './plan/planStore'
import { getActiveAltPlan, setActiveAltPlan as persistActiveAltPlan } from './plan/activePlanStore'
import { resolveActivePlanSessions } from './plan/resolveActivePlan'
import { getStepMinutes, setStepMinutes as persistStepMinutes } from './plan/stepMinutesStore'
import { getWeeklyDays, setWeeklyDays as persistWeeklyDays } from './routine/weeklyDaysStore'
import { getThemePlans, saveThemePlan, generateThemePlan, regenerateThemePassage } from './themePlans/themePlansStore'
import { publishStudy, recordStudyUse } from './studies/publicStudiesStore'
import { formatGoalDate, parseGoalDateKey } from './plan/readingGoalMath'
import { startGroupStudy } from './groups/groupStudiesStore'
import { groupStudyPreview } from './groups/groupStudiesMath'
import { challengeInvite } from './groups/groupChallengeMath'
import { saveAiStudy, getAiStudies } from './studies/aiStudiesStore'
import { getInductiveStudies } from './studies/inductiveStudiesStore'
import { libraryStudyDestination, savedStudyPreview, startingSessions, studyFinished } from './studies/meusEstudosMath'
import { STUDIES } from './data/studies'
import { studyQuota, currentDayOf, getStudyGenerationsThisMonth } from './studies/estudosStore'
import { studyDayChapterKeys, nextGuidedIdxAfterStudy } from './studies/studyDayMath'
import { studyDaysOf } from './studies/studyDurationOptions'
import StudyDayScreen from './screens/StudyDayScreen'
import StudyDayCompleteScreen from './screens/StudyDayCompleteScreen'
import StudyDetailScreen from './screens/StudyDetailScreen'
import StudyDayReadScreen from './screens/StudyDayReadScreen'
import StudyCompleteScreen from './screens/StudyCompleteScreen'
import { themeTextKey, deriveThemeTexts } from './themePlans/themeTexts'
import { getReadingOrder, setReadingOrder as persistReadingOrder } from './reading/readingOrderStore'
import { getReadingSeconds } from './reading/readingTimeStore'
import ChapterRoomScreen from './screens/ChapterRoomScreen'
import DayCompleteScreen from './screens/DayCompleteScreen'
import SuaBibliaScreen from './screens/SuaBibliaScreen'
import ConquistasScreen from './screens/ConquistasScreen'
import FamiliaScreen from './screens/FamiliaScreen'
import NovaConquistaScreen from './screens/NovaConquistaScreen'
import TrilhaScreen from './screens/TrilhaScreen'
import MapaTrilhaScreen from './screens/MapaTrilhaScreen'
import NovaParadaScreen from './screens/NovaParadaScreen'
import EstanteScreen from './screens/EstanteScreen'
import SeloScreen from './screens/SeloScreen'
import LivroCompletoScreen from './screens/LivroCompletoScreen'
import { onChapterOpened } from './gamification/rereadTracker'
import { onOreiPelosOutros } from './pedidos/orei'
import { startReread, recordRereadChapter } from './gamification/achievementsMath'
import { updateGamification } from './gamification/achievementsStore'
import { bookInfo as gamificationBookInfo } from './data/gamificationBlocks'
import MeuPlanoScreen from './screens/MeuPlanoScreen'
import SeuPlanoScreen from './screens/SeuPlanoScreen'
import MeuPlanoGratisScreen from './screens/MeuPlanoGratisScreen'
import TempoLeituraScreen from './screens/TempoLeituraScreen'
import MontandoEstudo from './components/estudos/MontandoEstudo'
import { waitingStudy as pickWaitingStudy, proposalFromDraft, planForDraft } from './studies/studyDraftsMath'
import { listStudyDrafts, discardStudyDraft, saveStudyDraftPlan } from './studies/studyDraftsStore'
import TourGuiado from './components/tutorial/TourGuiado'
import PrimeirosPassos from './components/tutorial/PrimeirosPassos'
import DicaDeTela from './components/tutorial/DicaDeTela'
import LembreteSheet from './components/tutorial/LembreteSheet'
import { readTutorial, writeTutorial, startTutorial, clearTutorial } from './tutorial/tutorialStore'
import { TAB_TO_ITEM, withItemDone, checklistVisible, tipFor, withTipSeen, shouldAskReminder, reminderDaysFrom } from './tutorial/tutorialMath'
import { takeLegacyReadingGoal, clearLegacyReadingGoal } from './plan/readingGoalStore'
import { todayOverride, DAILY_MINUTES_MAX } from './plan/readingGoalMath'
import { planReadingWpm, setReadingWpm } from './plan/readingSpeed'
import { getReadingPaceSessions, getUseLearnedPace } from './reading/readingPaceStore'
import { todayReadingMinutes, nextReadingMinutes, unreadPassageTitle, passageMinutes, todayPassage } from './plan/readingTimes'
import AjustarPlanoScreen from './screens/AjustarPlanoScreen'
import { getGroupMessagesSummary } from './groups/messagesStore'
import { totalUnreadMessages } from './groups/messagesBadge'
import { setPrayerMethod as persistPrayerMethod } from './prayer/prayerMethodStore'
import { setReflectionMethod as persistReflectionMethod } from './reflection/reflectionMethodStore'
import { setReadingClockPrefs as persistReadingClockPrefs } from './reading/readingClockPrefsStore'
import { STEP_KEYS as PLAN_STEP_KEYS } from './routine/stepDaysMath'
import { evaluateGamification, markAchievementsSeen } from './gamification/evaluate'
import { ensureJourneyStarted, markLevelCelebrated, setShowToFriends } from './gamification/trilhaStore'
import { getGamificationRow } from './gamification/achievementsStore'
import MonthRecapScreen, { monthLabel } from './screens/MonthRecapScreen'
import { ensureSnapshotAndGetDueRecap, markRecapShown } from './recap/monthlyRecapStore'
import { recapSummary, recapTiles } from './recap/monthlyRecapMath'
import { getAllSessions } from './metrics/sessionDurationStore'
import WeeklySummaryNumbersScreen from './screens/WeeklySummaryNumbersScreen'
import WeeklySummaryTextScreen from './screens/WeeklySummaryTextScreen'
import WeeklySummaryPrayerGroupScreen from './screens/WeeklySummaryPrayerGroupScreen'
import { getWeeklySummaries, markWeeklySummarySeen } from './recap/weeklySummaryStore'
import { renderRecapImage, shareRecapImage } from './recap/recapImage'
import { getHighlights } from './highlights/highlightsStore'
import { saveNote, getNotes } from './notes/notesStore'
import { setNotesOwner, sendAllNotes, hasPendingNotes, leavePendingNotes, forgetPendingNotes } from './notes/notasPendentesStore'
import { useConfirmacao } from './components/FolhaDeConfirmacao'
import { getLastReadPosition, setLastReadPosition } from './reading/lastReadPositionStore'
import { PLANS } from './data/bibleBlocks'
import { getAppLanguage, setAppLanguage } from './i18n/appLanguageStore'
import { getFontSizePt, setFontSizePt, zoomForFontSize, DEFAULT_FONT_SIZE_PT } from './utils/textScaleStore'
import { detectLanguageFromIp } from './i18n/detectLanguage'
import { t, currentLanguage } from './i18n'
import { getMyActiveChallenges, recordChallengeProgress } from './groups/challengesStore'
import { getPendingGroupInvitesCount, getModerationPending, getMyGroups } from './groups/groupsStore'
import { markNotificationsReadOfType } from './notifications/notificationsStore'
import { noticeTarget, targetFromUrl, withoutTarget, moderationCount } from './notifications/noticesMath'
import { getMyGroupReading, setMyGroupReading, checkGroupReadingGoal, saveGroupReadingChoice, getMyGroupsReadingGoals, getMyGroupGoalProgress, addGroupGoalProgress, removeGroupGoalProgress } from './groups/groupGoalStore'
import { syncGroupReadingPrefs, groupDayStartDone, seenGroupGoal, rememberGroupGoal, setGroupReadingOwner, dismissedChallengeInvites, dismissChallengeInvite, keptGroupReadingSeparate, groupDeskMarks, setGroupDeskMarks } from './groups/groupReadingAskStore'
import { deskMark, deskUndo } from './groups/groupDeskMath'
import { useAtualizarSozinho } from './comunidade/useAtualizarSozinho'
import { mergedBookReflection, pendingBookReflection, bookFinishedToday, nextStepAfter } from './biblia/bookRecapMath'
import { planEndKind, readingOverFrom, modulesFor } from './plan/planEndMath'
import { OUTSIDE } from './biblia/origemMath'
import { planSetOf, alreadyReadInBooks, alreadyReadOptions, applyAlreadyReadChoice, rereadWithout } from './plan/planRereadMath'
import FolhaTrechosJaLidos from './components/FolhaTrechosJaLidos'
import FolhaDeAviso from './components/FolhaDeAviso'
import { joinGroupReading, leaveGroupReading, groupRereadOnLeave, groupGoalStamp, groupRereadForGoal, keysToRanges, groupSchedule, groupDayRangesText, groupQueueOutdated, groupGoalScopeText, groupGoalBooks, keysForGroupGoal, joinedDateKey, chaptersReadIn } from './groups/groupGoalMath'
import { groupPlanFor, groupGoalWaits, rangesChapters } from './groups/groupPlanMath'
import { goalOver, goalAllRead, takesPart, withNextGroup, withoutNextGroup, afterLeaving, nextGroupStep } from './groups/groupReadingChoiceMath'
import {
  getMyPendingGroupPlanInvites, getMyAcceptedGroupPlans,
  respondToGroupReadingPlan,
} from './groups/groupPlansStore'
import { getPendingFriendRequestsCount, sendFriendRequestByUserId } from './friends/friendsStore'
import { getMyProfile } from './profile/profileStore'
import { getMySubscription, isPremiumActive } from './billing/subscriptionStore'
import { resolveEntitlement } from './billing/entitlement'
import { recordAccountPlatform, recordPresence, PRESENCE_INTERVAL_MS } from './analytics/accountPlatform'
import { trialRecap } from './billing/trialRecapMath'
import { applyPendingTrialAndLoad, trialEndSeen, markTrialEndSeen, savePendingTrial, clearPendingTrial } from './billing/trialStore'
import { checkAdminRole } from './admin/adminStore'
import { applyPendingInvite } from './invites/inviteStore'
import { savePendingFriendUsername, takePendingFriendLink } from './friends/inviteLinkStore'
import { friendUsernameFromPath, friendUsernameFromUrl, showsInvitePage } from './friends/friendLinkMath'
import { onAppLink } from './native/appInfo'
import { isNativeApp } from './lib/apiUrl'
import FriendInvitePage from './screens/FriendInvitePage'
import FriendLinkSheet from './components/FriendLinkSheet'
import TrialEndedScreen from './screens/TrialEndedScreen'
import { applyPendingOnboardingChoices } from './onboarding/pendingOnboardingChoices'
import { installSystemBack, rearmSystemBack, shouldTrapSystemBack } from './navigation/systemBack'
import { logActivity } from './activity/activityStore'
import { syncPushTimezone, subscribeToPush, unsubscribeFromPush, unsubscribeThisDeviceOnly, updateReminderLanguage, moveReminderToPlanDays, getMyReminderSchedule, reminderPermissionGranted, requestReminderPermission } from './notifications/pushStore'
import { avatarInitialsOf } from './utils/avatarInitials'
import { keysForChallenge } from './groups/challengeKeys'

// Telas em colunas no laptop (o Hoje redesenhado e as que já eram lista +
// detalhe: Comunidade e Estudos): ganham a coluna larga
// (--wide-width em index.css) em vez da padrão de 760px.
const WIDE_TABS = new Set(['home', 'routine', 'groups', 'studies', 'profile', 'metrics'])

// O painel admin tem mais de 200 KB e só é
// usado por quem é admin: carregado sob demanda, fica fora do arquivo
// principal, que tem de caber no limite do modo offline (vite.config.js).
const AdminScreen = lazy(() => import('./screens/AdminScreen'))
const CampaignsPanelScreen = lazy(() => import('./screens/CampaignsPanelScreen'))

// Junta os pontos em que a divisão em sessões recomeça ({ livro: cap }).
// O primeiro capítulo por ler de um trecho: { book, chapter } ou null.
const STUDY_BUILD_CANCELLED = Symbol('study-build-cancelled')

function firstUnreadOf(s, completedSet) {
  if (!s?.book || s.type === 'reflection' || s.chStart == null || s.chEnd == null || !completedSet) return null
  for (let ch = s.chStart; ch <= s.chEnd; ch++) if (!completedSet.has(`${s.book}:${ch}`)) return { book: s.book, chapter: ch }
  return null
}
function defaultBlockIdFor(completedSet, planId, readingOrder, readingMinutesPerDay = null) {
  return pickActiveBlock(deriveProgress(completedSet, planId, readingOrder, readingMinutesPerDay).blocks).id
}

// ─────────────────────────────────────────
// Monta o estado de "sessão do app" (em produção: substituir por Context
// API ou Zustand) a partir do usuário logado + progresso já derivado.
// A ideia central é "1 sessão = 1 dia": o plano (Leve/Padrão/Intensivo)
// muda o TAMANHO das sessões, então "dias restantes" é só a contagem de
// sessões que faltam no plano atual.
// ─────────────────────────────────────────
function buildSession(authUser, blocks, sessionsByBlock, dailyRoutine, planId, completedSet, prayerStats, readingOrder, activeAltPlan, themePlans, routineModules, activeStudyId, lastReadPosition, groupPlans, stepMinutes, planOrder, trueSet = completedSet, trueProgress = null) {
  // `completedSet` aqui é o que o PLANO considera lido (sem o que ele ainda
  // vai reler); `trueSet`/`trueProgress` são tudo o que está marcado, para
  // os números de progresso da Bíblia.
  const lang = authUser.language ?? 'pt'
  const todayRoutine = dailyRoutine[dateKey()] ?? {}

  // Plano ativo pra fins de "sessão de hoje" — o fixo de sempre, ou um plano
  // por tema/cronológico que a pessoa tenha destacado na aba Plano (ver
  // resolveActivePlanSessions acima). blocks/sessionsByBlock ORIGINAIS
  // (parâmetros desta função) continuam intactos pra gamificação/Progresso —
  // só a leitura "de hoje" muda de fonte. todayThemePicks (quais textos a
  // pessoa escolheu ler hoje, se o plano ativo for por tema) também vem do
  // dia de hoje na rotina — ver src/routine/dailyRoutineStore.js/setThemePicks.
  const todayThemePicks = todayRoutine.themePicks
  const activePlanData = resolveActivePlanSessions(activeAltPlan, themePlans, completedSet, blocks, sessionsByBlock, planId, todayThemePicks, groupPlans, stepMinutes?.reading, planOrder)
  // Sessão (e bloco) onde o plano realmente está — a primeira ainda não
  // concluída na fila do plano: a ordem escolhida (da Bíblia, cronológica,
  // minha ordem, livre) a partir do ponto de partida (ver bibleOrderMath.js).
  // Depende só do completedSet e da fila — nunca marca nada como lido.
  const { session: currentSession, block: activeBlock } = activePlanData.current
  // Tudo lido: o trecho acima é o último do plano, já lido (planEndMath.js).
  const planFinished = planId !== 'none' && ['fixed', 'chrono'].includes(activePlanData.kind) && !!activePlanData.current.finished
  // A fila do plano de sempre — mesmo com um estudo ou o cronológico em
  // destaque, é ela que diz onde o plano de sempre ficou e quanto falta.
  const fixedQueue = planQueue('fixed', planOrder.mode, planOrder.customOrder, planOrder.position, planOrder.readingOrder)
  const fixedTotals = planTotals({ blocks, sessionsByBlock, ...fixedQueue })
  // Onde o plano fixo (Gênesis…) ficou pausado, pra mostrar em Meu Plano
  // (quadro 22c: "Gênesis pausado em 41 · Retomar já") enquanto um estudo
  // (activeAltPlan) estiver ativo — sempre calculado a partir de
  // blocks/sessionsByBlock ORIGINAIS (não activePlanData.blocks, que já
  // seriam os do estudo), então não depende de qual plano está "de hoje".
  const pausedFixedSession = activePlanData.kind !== 'fixed'
    ? findPlanSession({ blocks, sessionsByBlock, ...fixedQueue }).session
    : null
  const overall = computeOverallStats(trueProgress?.blocks ?? blocks)
  const planRaw = PLANS.find(p => p.id === planId) ?? PLANS.find(p => p.id === 'standard')
  // Minutos de cada passo (Bloco 4 do redesign) — a fonte real agora é
  // stepMinutes (conta, sincroniza entre aparelhos — ver stepMinutesStore.js),
  // não mais o ritmo escolhido; planRaw só entra como PADRÃO enquanto a
  // pessoa não tiver salvo nada ainda (stepMinutes.<passo> null). Leitura é
  // a única sem 0 como resposta válida (ver validação no store) — sempre
  // um número, nunca desliga o passo.
  const plan = {
    ...planRaw,
    label: lang === 'en' ? planRaw.labelEn : planRaw.label,
    prayerMinutes: stepMinutes?.prayer ?? planRaw.prayerMinutes,
    readingMinutes: stepMinutes?.reading ?? planRaw.readingMinutes,
    reflectionMinutes: stepMinutes?.reflection ?? planRaw.reflectionMinutes,
  }
  const activePlan = {
    kind: activePlanData.kind,
    paceId: activePlanData.paceId ?? null,
    icon: activePlanData.icon,
    label: lang === 'en' ? activePlanData.labelEn : activePlanData.label,
    readingMinutes: activePlanData.readingMinutes,
    doneCount: activePlanData.doneCount,
    totalCount: activePlanData.totalCount,
    percent: activePlanData.percent,
    needsThemePick: activePlanData.needsThemePick ?? false,
    // Plano por tema: os textos de hoje ("Livro:início-fim"), escolhidos à
    // mão ou pelo tempo da meta de leitura. Lendo com o grupo: a parte de
    // hoje do grupo, que pode passar de um livro para outro.
    todayKeys: activePlanData.todayKeys ?? null,
    pickedByGoal: !!activePlanData.pickedByGoal,
  }

  // Progresso real (capítulo a capítulo) da sessão do dia — permite mostrar
  // "Iniciar sessão" (0%), "Continuar sessão" (entre 0 e 100%) ou "Revisar
  // sessão" (100%, já lida por completo) na Home.
  // (`chapters`: um trecho que passa por cima de capítulos já lidos.)
  const csKeys = currentSession.chapters ? currentSession.chapters.map(ch => `${currentSession.book}:${ch}`) : sessionKeys(currentSession)
  const csDoneCount = csKeys.filter(k => completedSet.has(k)).length
  const sessionProgress = csKeys.length ? Math.round((csDoneCount / csKeys.length) * 100) : 0
  const chapterSpan = currentSession.type === 'reflection' ? 0 : csKeys.length
  const chapterWord = lang === 'en' ? (chapterSpan === 1 ? 'chapter' : 'chapters') : (chapterSpan === 1 ? 'capítulo' : 'capítulos')

  // computeGamificationStats devolve capítulos/livros/blocos concluídos —
  // dado real, usado em Métricas e na Home. O campo `xp` que ela também
  // calcula (e o sistema de XP/nível/conquistas que crescia em cima dele)
  // saiu na varredura de identidade (Bloco 1, FLUXO-DO-APP.md seção 11).
  const gami = computeGamificationStats(trueSet, trueProgress?.sessionsByBlock ?? sessionsByBlock, trueProgress?.blocks ?? blocks)

  const displayTitle = lang === 'en' ? currentSession.titleEn : currentSession.title
  const displayPassage = lang === 'en' ? currentSession.passageEn : currentSession.passage
  const blockName = lang === 'en' ? activeBlock.nameEn : activeBlock.name

  // Bloco atual da Bíblia pra Home (redesign 1a) — nome do bloco em foco,
  // ícone, percentual, e "Livro X de Y capítulos" quando a sessão de hoje é
  // de leitura (reflexão de fim de livro não tem capítulo). O total de
  // capítulos do livro sai da mesma fonte de Progresso/Notas.
  const bookChapterCounts = computeBookChapterCounts(sessionsByBlock)
  const currentBookDisplay = lang === 'en' ? (currentSession.bookEn || currentSession.book) : currentSession.book
  // Progresso do LIVRO onde a pessoa está (não do bloco inteiro) — "80% de
  // Gênesis" no quadro 29a ("Onde você está"). Conta capítulos concluídos
  // com a mesma chave de sessionKeys ("livro:capítulo"), 1 a 1 até o total
  // do livro; reflexão de fim de livro não entra nessa conta.
  const bookTotalChapters = bookChapterCounts[currentSession.book] ?? 0
  let bookChaptersDone = 0
  for (let ch = 1; ch <= bookTotalChapters; ch++) {
    if (completedSet.has(`${currentSession.book}:${ch}`)) bookChaptersDone++
  }
  const bookPercent = bookTotalChapters > 0 ? Math.round((bookChaptersDone / bookTotalChapters) * 100) : 0
  let firstUnreadChapter = currentSession.chStart
  if (currentSession.chStart != null && currentSession.chEnd != null) {
    for (let ch = currentSession.chStart; ch <= currentSession.chEnd; ch++) {
      if (!completedSet.has(`${currentSession.book}:${ch}`)) { firstUnreadChapter = ch; break }
    }
  }
  const currentBlock = {
    name: blockName,
    icon: activeBlock.icon,
    percent: activeBlock.percent ?? 0,
    // Peças soltas pro painel 12a ("Gênesis 40 de 50").
    // O nome em português, que é o id do livro: quem mostra traduz
    // (bookNameFor). Em inglês ele ia traduzido e as comparações com o id
    // (próximo livro do resumo do mês, testamento da Bíblia) falhavam.
    book: currentSession.book,
    // O primeiro capítulo AINDA POR LER do trecho (num trecho 10–18 com 10
    // e 11 lidos, a pessoa está no 12 — o mesmo começo que o cartão mostra).
    // Com o plano terminado não há mais "onde a pessoa está".
    chapter: (planFinished || currentSession.type === 'reflection' || currentSession.chStart == null) ? null : firstUnreadChapter,
    bookChapters: bookChapterCounts[currentSession.book] ?? null,
    bookPercent,
    chapterLabel: (currentSession.type === 'reflection' || currentSession.chStart == null)
      ? null
      : t('textosDoPlano.chapterOfBook', { book: currentBookDisplay, chapter: currentSession.chStart, total: bookChapterCounts[currentSession.book] ?? '?' }, lang),
  }
  // Plano Livre não tem "Sessão N de X" — cada sessão já é 1 capítulo só.
  // Planos por tema/cronológico sempre têm (mesmo formato de sessão com id
  // sequencial + sessionsTotal do bloco/plano sintético).
  const blockLine = (activePlanData.kind === 'fixed' && planId === 'free')
    ? blockName
    : t('textosDoPlano.sessionOf', { block: blockName, n: currentSession.id, total: activeBlock.sessionsTotal }, lang)

  return {
    lang,
    userName: authUser.name.trim().split(/\s+/)[0],
    avatarInitials: avatarInitialsOf(authUser.name),
    // Por CAPÍTULOS lidos (de 1.189), como a roda do Hoje e as Métricas.
    // Antes era por sessões do plano e mudava com os minutos por dia: o
    // Perfil dizia 93% com a Bíblia toda lida.
    biblePercent: computeBibleProgress(trueSet).percent,
    atPercent: overall.atPercent,
    ntPercent: overall.ntPercent,
    chaptersRead: gami.chaptersRead,
    totalChapters: gami.totalChapters,
    totalBooks: gami.totalBooks,
    sessionsLeft: fixedTotals.total - fixedTotals.done,
    // A ordem da leitura contínua (35i) e a fila do plano em destaque
    // ({ bookOrder, start } — nula nos planos por tema e de grupo). A
    // leitura do plano usa a fila pra saber qual é a sessão seguinte.
    bibleOrderMode: planOrder.mode,
    planQueue: activePlanData.queue,
    // Em "minha ordem" o plano tem só os livros escolhidos: a projeção de
    // término conta só eles. Nas outras ordens, a Bíblia inteira (null).
    planBooks: planOrder.mode === 'custom' ? fixedQueue.bookOrder : null,
    // De onde o plano parte: no meio de um livro, muda a conta do término.
    planStart: activePlanData.queue?.start ?? null,
    // "Sem plano" (28d) — a pessoa escolheu não ter um trecho do dia pra
    // Leitura; ela lê e marca livre pela aba Bíblia (28c). Home/Meu Plano
    // checam isso pra trocar "sessão de hoje" por um convite pra ler livre
    // em vez de fingir que existe um alvo — Oração/Reflexão continuam
    // normais, é só a LEITURA que muda de figura.
    hasNoPlan: planId === 'none',
    planFinished,
    plan,
    activePlan,
    readingOrder,
    // Quais passos entram na rotina diária, independente do plano de
    // leitura acima (ver routineModulesStore.js) — Home/Rotina/Reflexão e
    // o RoutineStepSwitcher leem daqui em vez de plan.modules.
    routineModules: routineModules ?? DEFAULT_ROUTINE_MODULES,
    activeStudyId: activeStudyId ?? null,
    // Quadro 22c ("Gênesis pausado em 41 · Retomar já") — null quando não
    // há nada pausado (plano fixo já é o de hoje, ver activePlan.kind).
    pausedFixedSession: pausedFixedSession
      ? { title: lang === 'en' ? pausedFixedSession.titleEn ?? pausedFixedSession.title : pausedFixedSession.title }
      : null,
    // Nome do 1º bloco na ordem ATUAL (Pentateuco ou Evangelhos) — usado no
    // texto de "Reiniciar leitura" da aba Perfil, pra não ficar hardcoded
    // "Pentateuco" quando a ordem for NT primeiro (ver ProfileScreen.jsx).
    dailyRoutine,
    todayRoutine,
    currentBlock,
    // "Você parou em Gênesis 41" + "ontem às 6:48" (29a) — última posição
    // salva por lastReadPositionStore.js (por dispositivo, ver o arquivo).
    // Pode ser diferente de currentBlock.chapter: aquele é o PRÓXIMO
    // capítulo pendente (pra "Continuar em 42"), este é o ÚLTIMO que a
    // pessoa de fato abriu/concluiu.
    lastReadPosition: lastReadPosition
      ? { book: lastReadPosition.book, chapter: lastReadPosition.chapter, readAt: lastReadPosition.readAt ?? null }
      : null,
    // Plano por tema ativo sem escolha de hoje ainda (activePlan.needsThemePick)
    // — Home/Rotina mostram um convite pra escolher os textos em vez de uma
    // sessão normal (ver DailyRoutineCard/todaySessionCard), então título/
    // subtítulo aqui viram só esse convite; number/progress ficam neutros.
    todaySession: activePlan.needsThemePick
      ? {
        number: 0,
        title: t('textosDoPlano.chooseTodayTitle', undefined, lang),
        subtitle: t('textosDoPlano.chooseTodaySubtitle', undefined, lang),
        block: blockLine,
        progress: 0,
        needsThemePick: true,
      }
      : {
        number: currentSession.id,
        title: displayTitle,
        titleEn: currentSession.titleEn,
        subtitle: currentSession.type === 'reflection'
          ? displayPassage
          : `${displayPassage} · ${chapterSpan} ${chapterWord}`,
        block: blockLine,
        progress: sessionProgress,
        needsThemePick: false,
        // Cru da sessão de leitura de hoje — o modo mãos-livres
        // (HandsFreeScreen.jsx) precisa disso pra buscar e ler o texto em
        // voz alta. `type` distingue sessão de leitura de sessão de
        // reflexão de fechamento de livro (essa não tem texto pra ler).
        book: currentSession.book,
        bookEn: currentSession.bookEn,
        chStart: currentSession.chStart ?? null,
        chEnd: currentSession.chEnd ?? null,
        type: currentSession.type,
        // Palavras da sessão: a estimativa do tempo da leitura no mãos-livres.
        words: currentSession.words ?? null,
      },
  }
}

// Tela de cada parabéns pendente da gamificação.
function celebrationTab(c) {
  return c.kind === 'livro' ? 'livroCompleto' : c.kind === 'trilha' ? 'novaParada' : 'novaConquista'
}

const DEFAULT_PRAYER_STATS = { requestsAdded: 0, requestsAnswered: 0, timerCompletions: 0 }

// Pedidos de amizade + convites de grupo pendentes e, para quem modera,
// pedidos de entrada e denúncias dos grupos, somados — alimenta o
// sino de notificações (AppHeader/Sidebar) e o indicador na aba Comunidade
// (ver Sidebar/BottomNav, que só precisa saber se a soma é > 0).
async function getPendingSocialCount() {
  const [friendRequests, groupInvites, moderation] = await Promise.all([
    getPendingFriendRequestsCount(),
    getPendingGroupInvitesCount(),
    getModerationPending(),
  ])
  return friendRequests + groupInvites + moderationCount(moderation)
}

// Estatísticas de acesso (Vercel Web Analytics, sem cookies): o link de
// convite traz o nome de usuário no endereço (/d/fulano) — sai antes de
// enviar (revisão de LGPD, 2026-11-18). Também tira query e âncora, que
// podem carregar parâmetros de convite.
function analyticsBeforeSend(event) {
  try {
    const u = new URL(event.url)
    u.pathname = u.pathname.replace(/^\/d\/[^/]+/, '/d/[usuario]')
    u.search = ''
    u.hash = ''
    return { ...event, url: u.toString() }
  } catch {
    return null
  }
}
function Analytics() {
  return <VercelAnalytics beforeSend={analyticsBeforeSend} />
}

// Conjunto vazio estável: a leitura de um grupo em que a pessoa ainda não leu nada.
const NO_KEYS = new Set()
export default function App() {
  // Sidebar (nav lateral) só é visível em telas ≥768px (ver index.css) —
  // antes ficava sempre montada, só escondida por CSS no mobile, o que
  // disparava os efeitos de montagem dela (busca de notificações etc.) à
  // toa em todo carregamento no celular. Agora só monta quando realmente
  // aparece.
  const isDesktop = useIsDesktop()
  // Fica true assim que a sessão do Supabase (logado ou não) e, se logado, o
  // progresso salvo, terminam de carregar — antes disso mostramos uma tela
  // de carregamento em vez de renderizar com dados parciais/errados.
  const [bootstrapped, setBootstrapped] = useState(false)
  const [authUser, setAuthUser] = useState(null)
  // Espelho de authUser pro ouvinte de eventos de sessão (registrado uma vez
  // só, então não enxerga o estado atual pelo closure).
  const authUserRef = useRef(null)
  authUserRef.current = authUser
  const resetSessionStateRef = useRef(null)
  // Sessão ativa cujo consentimento obrigatório está faltando ou é de uma
  // versão anterior da política (ver POLICY_VERSION em src/privacy/consent.js).
  // Bloqueia o app até a pessoa reconsentir ou sair — o AuthScreen já cobre
  // o caso de quem chega pelo login; isto cobre quem já estava com sessão
  // aberta quando a política mudou.
  const [consentRefreshNeeded, setConsentRefreshNeeded] = useState(false)
  // Conta antiga (senha era um PIN de 6 dígitos) que ainda não trocou: a
  // troca era pedida só no login, e recarregar a página pulava a tela.
  const [passwordChangeNeeded, setPasswordChangeNeeded] = useState(false)
  // "Já tenho conta" (boas-vindas 13a / ritmo do convidado / criar conta
  // 13c) — força AuthScreen em modo login mesmo num dispositivo que nunca
  // autenticou aqui (sem isso, cairia sempre nas boas-vindas do convidado,
  // mesmo pra quem já tem conta).
  // Também começa ligado quando a pessoa chega pelo botão "Entrar" do site
  // (?entrar=1 — ver auth/loginLink.js).
  const [authScreenForced, setAuthScreenForced] = useState(LOGIN_LINK)
  // Botão de voltar do login (13b) num dispositivo que já autenticou antes:
  // em vez de cair de novo no login, mostra as boas-vindas de novo.
  const [loginDismissed, setLoginDismissed] = useState(false)
  // A sessão caiu sem a pessoa tocar em "Sair" (token revogado, saiu em
  // outra aba deste aparelho): a tela de entrar explica o que aconteceu.
  const [sessionEndedNotice, setSessionEndedNotice] = useState(false)
  // Link de amigo aberto (/d/usuario): a folha que pergunta antes de mandar
  // o pedido (SH7, ver FriendLinkSheet e takePendingFriendLink).
  const [friendLink, setFriendLink] = useState(null)
  // Convite de amigo aberto no navegador do iPhone: antes do site, uma
  // página que oferece abrir no app (FriendInvitePage.jsx).
  const [inviteLanding, setInviteLanding] = useState(() => (
    !isNativeApp() && showsInvitePage(navigator.userAgent) ? friendUsernameFromPath(window.location.pathname) : null
  ))
  // Abriu sem conseguir falar com o servidor e há uma conta salva neste
  // aparelho: mostra "Sem conexão" em vez da tela de entrar (ver OfflineScreen).
  const [offlineAtStart, setOfflineAtStart] = useState(false)
  // Boas-vindas (13a) — a capa do app pra quem nunca autenticou neste
  // dispositivo. "Começar a ler" segue pro onboarding de 7 telas
  // (OnboardingFlow, 15a–15e); "Já tenho conta" vai pro login.
  // Reidrata de localStorage (jc_onboarding_answers) se o onboarding já
  // tinha sido concluído numa visita anterior — ex: refresh/PWA reiniciado
  // com o SignupScreen ainda aberta. Sem isso, welcomeDone/
  // pendingSignupAnswers voltavam pro estado inicial e a pessoa era jogada
  // de volta pras Boas-vindas → onboarding inteiro de novo (bug real,
  // varredura geral 2026-09-19; ver comentário em onboardingAnswers.js).
  const [welcomeDone, setWelcomeDone] = useState(() => getOnboardingAnswers() != null)
  // Onboarding concluído, esperando o cadastro (obrigatório desde
  // 2026-09-07 — ver finishOnboarding) — guarda as respostas só pra
  // alimentar o cartão "o que vai pra conta" do SignupScreen (planId); o
  // progresso de verdade já foi salvo na linha local de
  // convidado por finishOnboarding, antes deste estado ser setado.
  const [pendingSignupAnswers, setPendingSignupAnswers] = useState(() => getOnboardingAnswers())
  // Voltar do cadastro (A-x4): as respostas voltam para o questionário, que
  // reabre no resultado em vez de recomeçar do zero.
  const [onboardingDraft, setOnboardingDraft] = useState(null)
  // Perfil como folha (quadro 19a) — sobe por cima da tela atual (com a
  // barra de abas continuando visível/tocável embaixo dela), em vez de
  // navegar pra uma aba própria. Alcançado pelo avatar (Home e AppHeader,
  // nas telas ainda com AppHeader — ver comentário mais abaixo). O
  // Sidebar de telas ≥768px continua indo pra 'profile' (ProfileScreen
  // antigo, tela cheia) — layout de desktop fora do escopo deste redesign.
  const [profileOpen, setProfileOpen] = useState(false)
  // Status da assinatura (Stripe) — ver src/billing/subscriptionStore.js.
  // null enquanto não carregou ou pra quem nunca assinou.
  const [subscription, setSubscription] = useState(null)
  // Teste grátis de 3 dias do Premium (premium_trials, 2026-12-09) — a
  // linha { started_at, ends_at } ou null. resolveEntitlement soma os dois.
  const [trial, setTrial] = useState(null)
  // Re-render quando o teste acaba (ver o efeito logo abaixo de entitlement):
  // resolveEntitlement olha o relógio a cada render, então basta acordar.
  const [, setTrialClock] = useState(0)
  // "Seus 3 dias terminaram" já respondida nesta abertura (a marca de vista
  // fica no aparelho, ver trialEndSeen).
  const [trialEndDismissed, setTrialEndDismissed] = useState(false)
  // Assinar a partir dessa tela abre a assinatura já no pagamento.
  const [upgradeDirect, setUpgradeDirect] = useState(false)
  // Só true pra quem está na allowlist ADMIN_EMAILS (checado no servidor,
  // ver api/_lib/adminAuth.js) — controla só se a aba Admin aparece; a
  // segurança de verdade é sempre re-checada em cada api/admin/*.js.
  // Qual painel a conta tem: 'admin' (os dois: Admin e Marketing),
  // 'campaigns' (só o de Marketing — a agência) ou nenhum. Vem do servidor
  // (api/admin/check.js), que é quem de fato libera ou recusa cada pedido.
  const [adminRole, setAdminRole] = useState(null)
  const isAdmin = adminRole === 'admin'
  const isCampaignViewer = adminRole === 'campaigns'
  // Três tiers (ver src/billing/entitlement.js): 'free' (leitura + oração/
  // reflexão avulsas + progresso básico), 'premium' (+ voz natural, mãos-
  // livres, rotina guiada, XP/níveis/conquistas, cronológico, notas,
  // comunidade) e 'premium_ai' (+ recursos de IA). Não há mais paywall
  // rígido — o tier grátis usa o app, só com menos recursos; cada recurso
  // pago gatea a si mesmo onde é usado (lockedTabs abaixo + session.hasPremium/
  // hasAI nas telas + PremiumRequired/PremiumLockCard).
  const entitlement = resolveEntitlement(subscription, trial)
  const hasPremium = entitlement.hasPremium
  // No instante em que o teste acaba, o app volta pro grátis sozinho (sem
  // precisar fechar e abrir) — e também ao voltar pro app depois de horas
  // em segundo plano, quando o timer do navegador pode ter dormido.
  useEffect(() => {
    if (!entitlement.onTrial || !entitlement.trialEndsAt) return
    const wake = () => setTrialClock(n => n + 1)
    const ms = Math.min(Math.max(Date.parse(entitlement.trialEndsAt) - Date.now() + 1000, 1000), 2 ** 31 - 1)
    const timer = setTimeout(wake, ms)
    const onVisible = () => { if (document.visibilityState === 'visible') wake() }
    document.addEventListener('visibilitychange', onVisible)
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', onVisible) }
  }, [entitlement.onTrial, entitlement.trialEndsAt])
  // Campanhas: quem chegou por um link de anúncio avisa os passos depois
  // do cadastro — abriu o app, voltou no 3º/7º dia, começou o teste,
  // assinou (analytics/campaignTrack.js). Ao entrar e ao voltar pro app é
  // no máximo um aviso por dia; quando o teste ou a assinatura muda, avisa
  // na hora. Sem código de anúncio no aparelho, não faz nada.
  const campaignPingKey = `${trial?.started_at ?? ''}|${subscription?.status ?? ''}|${subscription?.plan ?? ''}`
  const lastCampaignPingKey = useRef(null)
  useEffect(() => {
    if (!bootstrapped || !authUser) return
    const changed = lastCampaignPingKey.current !== null && lastCampaignPingKey.current !== campaignPingKey
    lastCampaignPingKey.current = campaignPingKey
    pingCampaign({ changed })
    const onVisible = () => { if (document.visibilityState === 'visible') pingCampaign() }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [bootstrapped, authUser, campaignPingKey])
  // Lido dentro de timers (runGamificationCheck) — o valor da renderização
  // em que o timer nasceu pode já estar velho quando ele dispara.
  const hasPremiumRef = useRef(hasPremium)
  hasPremiumRef.current = hasPremium
  // Restrição de idade (18+) da Comunidade é independente da assinatura —
  // contas sem data de nascimento (criadas antes desse campo existir) não
  // são restringidas por idade (ver isAtLeast). O cadastro novo já exige
  // 18+ (ver src/privacy/minAge.js); este gate cobre as contas 12–17 que
  // podem existir de antes desse corte.
  const meetsMinAge = isAtLeast(authUser?.birthdate, 18)
  // disabledTabs — a aba nem existe (idade), fica esmaecida na barra.
  // lockedTabs — a aba existe e aparece normal na barra (redesign 1e —
  // "tirar os cadeados da barra", etapa 6), mas pede Premium: o clique é
  // encaminhado pra tela de assinar (ver navigateTo) em vez de abrir a
  // aba; a tela em si mostra o cadeado (PremiumRequired/PremiumLockCard).
  const disabledTabs = meetsMinAge ? [] : ['groups']
  // 'notes' (Biblioteca) sempre foi Premium (decisão da restrição do tier
  // grátis, antes desta leva) — agora que ocupa slot fixo na barra
  // (redesign 1e/etapa 6, no lugar de Progresso), precisa estar aqui pro
  // clique ser encaminhado pra 'upgrade' em vez de abrir uma tela em
  // branco (a Biblioteca só monta pra hasPremium, ver mais abaixo).
  // 'routine' (Meu Plano) saiu daqui em 2026-12-15: no grátis a aba abre o
  // plano de leitura (MeuPlanoGratisScreen.jsx).
  const lockedTabs = hasPremium ? [] : ['groups', 'notes']
  const [appLanguage, setAppLanguageState] = useState(getAppLanguage)
  const [completedSet, setCompletedSet] = useState(() => new Set())
  const [activeTab, setActiveTab] = useState('home')
  // Painel admin (23a-d, Bloco 14) roda fora do chrome do app inteiro — ver
  // .admin-active em index.css. Precisa ficar ANTES dos retornos antecipados
  // de bootstrap/login (mais abaixo) pra não virar um hook condicional: como
  // 'activeTab' só existe de verdade DEPOIS do login, chamar este useEffect
  // junto da tela principal (só alcançada pós-login) fazia a árvore de hooks
  // ter uma quantidade diferente entre a tela de login e a tela do app,
  // travando o React inteiro em branco ("Rendered more hooks than during
  // the previous render") assim que alguém terminava o cadastro/onboarding.
  useEffect(() => {
    document.documentElement.classList.toggle('admin-active', activeTab === 'admin' || activeTab === 'marketing')
  }, [activeTab])
  // Voltar do sistema no Android instalado (SH3, ver navigation/systemBack.js):
  // fecha a folha aberta, senão faz o que a seta da tela faz, senão vai
  // para Hoje; em Hoje, sem nada aberto, deixa o app sair.
  const activeTabRef = useRef(activeTab)
  activeTabRef.current = activeTab
  const goToTabRef = useRef(null)
  useEffect(() => {
    if (!shouldTrapSystemBack()) return undefined
    return installSystemBack({
      fallback: () => {
        if (activeTabRef.current === 'home') return false
        goToTabRef.current?.('home')
        return true
      },
    })
  }, [])
  useEffect(() => { rearmSystemBack() }, [activeTab])
  // Leitura social (17a–17c): grupos da pessoa (o botão "Grupo" do leitor usa
  // o primeiro), a sala de capítulo aberta e a retrospectiva do mês devida.
  const [myGroups, setMyGroups] = useState([])
  const [adminGroupId, setAdminGroupId] = useState(null)
  // Textos de um plano por tema novo que já estavam lidos (ver
  // offerUnmarkAlreadyRead): a folha pergunta se desmarca.
  const [unmarkOffer, setUnmarkOffer] = useState(null)
  const [chapterRoom, setChapterRoom] = useState(null) // { group, book, bookEn, chapter }
  // Detalhe de um pedido de oração (comentários, 2026-09-19) — o request
  // inteiro (já carregado na lista), não só o id, pra abrir sem esperar
  // outra ida ao servidor.
  const [prayerRequestDetail, setPrayerRequestDetail] = useState(null)
  // Fila de mensagens denunciadas do grupo (handoff-admin-42, 42l).
  const [reportedMessageGroupId, setReportedMessageGroupId] = useState(null)
  // 42j/42k (handoff-admin-42, Bloco 2) — mesma ideia de reportedMessageGroupId.
  const [groupMembersGroupId, setGroupMembersGroupId] = useState(null)
  const [groupReadingActivityGroupId, setGroupReadingActivityGroupId] = useState(null)
  // 42m→42n (handoff-admin-42, Bloco 3) — a proposta viaja de uma tela pra
  // outra só em memória (não persiste nada até "Publicar para o grupo").
  const [challengeProposal, setChallengeProposal] = useState(null)
  const [monthRecap, setMonthRecap] = useState(null)
  const recapCheckedFor = useRef(null)
  // Resumo semanal (31a/31b/31c, Bloco 13) — histórico já pronto, gravado
  // pelo cron de domingo à noite (ver api/send-weekly-digest.js); o app só
  // lê. `weekSummaryIndex` é qual semana as 3 telas estão mostrando agora
  // (0 = mais recente) — mora aqui, não em cada tela, pra sobreviver à
  // navegação entre as 3.
  const [weeklySummaries, setWeeklySummaries] = useState([])
  const [weekSummaryIndex, setWeekSummaryIndex] = useState(0)
  // Sobe quando um aviso do sino é lido por outro caminho (o resumo aberto
  // pelo Hoje): o sino busca de novo.
  const [noticesVersion, setNoticesVersion] = useState(0)
  // Devolve a lista, para quem abre o resumo logo em seguida. O "já visto"
  // marcado agora há pouco vale mais que uma resposta que saiu antes.
  function refreshWeeklySummaries() {
    return getWeeklySummaries().then(list => {
      setWeeklySummaries(prev => {
        const seen = new Set(prev.filter(s => s.seen).map(s => s.weekKey))
        return list.map(s => (seen.has(s.weekKey) ? { ...s, seen: true } : s))
      })
      return list
    })
  }
  useEffect(() => {
    if (!authUser?.email) { setWeeklySummaries([]); return }
    refreshWeeklySummaries().catch(err => console.error('Failed to load weekly summaries', err))
  }, [authUser?.email])
  // O resumo chega no domingo à noite: quem deixou o app aberto o vê ao
  // voltar para ele, sem precisar recarregar.
  useAtualizarSozinho(() => refreshWeeklySummaries().catch(err => console.error('Failed to refresh weekly summaries', err)), { intervalMs: 15 * 60 * 1000, enabled: !!authUser?.email })

  // O único caminho para o resumo da semana: o Hoje, o sino, as Métricas, o
  // push e o e-mail passam por aqui, então abrir por um deles vale para
  // todos (o cartão do Hoje some e o aviso do sino fica lido). Marca como
  // visto na hora — otimista, volta atrás se a gravação falhar. Abre na
  // semana mais recente, a não ser que o aviso seja de outra.
  function openWeeklySummary(index = 0, list = weeklySummaries) {
    setWeekSummaryIndex(index)
    goToTab('weeklySummaryNumbers')
    markNotificationsReadOfType('weekly_summary').then(() => setNoticesVersion(n => n + 1)).catch(err => console.error('Failed to mark notices as read', err))
    const summary = list[index]
    if (!summary || summary.seen) return
    const setSeen = seen => setWeeklySummaries(prev => prev.map(s => s.weekKey === summary.weekKey ? { ...s, seen } : s))
    setSeen(true)
    markWeeklySummarySeen(summary.weekKey).catch(err => {
      console.error('Failed to mark weekly summary as seen', err)
      setSeen(false)
    })
  }
  // Pelo push ou pelo e-mail: o resumo pode ter chegado depois que o app
  // abriu, então busca a lista antes.
  function openLatestWeeklySummary() {
    refreshWeeklySummaries()
      .catch(err => { console.error('Failed to load weekly summaries', err); return undefined })
      .then(list => openWeeklySummary(0, list))
  }
  // O endereço que abriu o app pode pedir o resumo da semana (toque no push
  // com o app fechado, botão do e-mail). Guardado e tirado do endereço na
  // hora, antes de saber se há sessão — quem precisa entrar cai nele depois.
  const pendingOpenRef = useRef(null)
  const openTargetRef = useRef(null)
  useEffect(() => {
    const target = targetFromUrl(window.location.search)
    if (!target) return
    pendingOpenRef.current = target
    window.history.replaceState({}, '', `${window.location.pathname}${withoutTarget(window.location.search)}${window.location.hash}`)
  }, [])
  useEffect(() => {
    if (!bootstrapped || !authUser || !pendingOpenRef.current) return
    openTargetRef.current?.(pendingOpenRef.current)
    pendingOpenRef.current = null
  }, [bootstrapped, authUser])
  // Com o app já aberto, o toque no push só o traz para a frente: o service
  // worker manda o endereço por mensagem (src/sw.js).
  openTargetRef.current = target => { if (target === 'summary' && authUser) openLatestWeeklySummary() }
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.serviceWorker?.addEventListener) return undefined
    const onMessage = event => {
      if (event.data?.type !== 'abrir-endereco') return
      const target = targetFromUrl(event.data.url)
      if (target) openTargetRef.current?.(target)
    }
    navigator.serviceWorker.addEventListener('message', onMessage)
    return () => navigator.serviceWorker.removeEventListener('message', onMessage)
  }, [])
  // Um aviso do sino (ou um pedido de quem modera), aberto no lugar certo.
  // Os destinos são de noticesMath.js; navigateTo cuida de quem não tem a
  // Comunidade liberada.
  function openNotice(notice) {
    const target = noticeTarget(notice, weeklySummaries)
    if (target?.kind === 'summary') openWeeklySummary(target.index)
    else if (target?.kind === 'upgrade') navigateTo('upgrade')
    else if (target?.kind === 'groupAdmin') openGroupAdmin(target.groupId)
    else if (target?.kind === 'group') {
      if (target.groupId && !lockedTabs.includes('groups') && !disabledTabs.includes('groups')) setGroupsEntryTarget({ type: 'group', groupId: target.groupId, view: target.view })
      navigateTo('groups')
    }
  }
  // `back`: aberto de dentro do grupo — voltar cai no grupo, não na lista.
  function openGroupAdmin(groupId, { back = false } = {}) {
    if (back) setGroupsEntryTarget({ type: 'group', groupId, view: 'home' })
    setAdminGroupId(groupId)
    goToTab('groupAdmin')
  }
  // Pilha de abas visitadas — alimenta o botão "Voltar" global (header/
  // sidebar, ver goBack abaixo), pra sempre devolver a pessoa pra página
  // que ela estava antes, não importa por qual tela do app ela veio. Toda
  // troca de aba de verdade empilha a aba que estava sendo deixada (ver
  // goToTab); "Voltar" desempilha e volta pra ela, sem empilhar de novo (senão
  // "Voltar" agindo pra frente e pra trás criaria um loop). Teto de 20
  // entradas — suficiente pra qualquer sequência real de navegação, evita
  // a pilha crescer sem limite numa sessão longa.
  const [tabHistory, setTabHistory] = useState([])
  // "Rotina guiada" — quando a pessoa toca em Iniciar em Meu Plano, o app
  // encadeia os passos (Oração → Leitura → Reflexão): cada passo, ao ser
  // concluído, abre o próximo sozinho, sem voltar pro menu. null = fora do
  // modo guiado. { steps: [...], idx } — steps é só prayer/reading/reflection
  // que estão ligados, na ordem; idx é o passo atual. Ver advanceGuided e
  // startGuidedRoutine.
  const [guidedFlow, setGuidedFlow] = useState(null)
  const guidedFlowRef = useRef(null)
  guidedFlowRef.current = guidedFlow
  // O relógio do plano (pedido de 18/11): conta para cima todo o tempo em
  // que a pessoa está dentro do plano guiado, com pausa e play, numa faixa
  // no topo (PlanClockBar). Anda ao entrar no plano, pausa ao sair dele
  // (continuar o plano no mesmo dia retoma de onde parou) e zera no Dia
  // concluído. Os relógios dos passos andam juntos com ele (ver
  // timer/PlanClockContext.js e timer/useStepClockInPlan.js).
  const planClock = usePlanClock()
  const inPlan = guidedFlow != null
  useEffect(() => {
    if (inPlan) planClock.resume()
    else planClock.pause()
  }, [inPlan]) // eslint-disable-line react-hooks/exhaustive-deps
  const planLink = useMemo(() => ({ inPlan, running: planClock.running, toggle: planClock.toggle }), [inPlan, planClock.running, planClock.toggle])
  // Ver openBiblePassage e original/PassageNavContext.js.
  const openBiblePassageRef = useRef(null)
  const startSermonFromReadingRef = useRef(null)
  // Como a leitura do plano estava ao abrir a anotação da pregação; só vale
  // para a volta dela (qualquer outra tela apaga).
  const readingReturnRef = useRef(null)
  useEffect(() => { if (activeTab !== 'sermonNote') readingReturnRef.current = null }, [activeTab])
  const passageNav = useMemo(() => ({
    openPassage: (...args) => openBiblePassageRef.current?.(...args),
    startSermonNote: (...args) => startSermonFromReadingRef.current?.(...args),
    readingReturn: () => readingReturnRef.current,
  }), [])
  // Snapshot pra tela de fechamento do dia (37c, DayCompleteScreen) —
  // { steps, day }, montado no fim da rotina guiada (ver advanceGuided
  // abaixo) e limpo ao voltar pra Hoje. steps é a mesma lista de
  // guidedFlow.steps (prayer/reading/reflection incluídos nesta rotina);
  // `day` é a data: o que foi lido sai do registro desse dia (dayReading),
  // nunca do último texto aberto.
  const [routineCompleteInfo, setRoutineCompleteInfo] = useState(null)
  const [lastPrayerSeconds, setLastPrayerSeconds] = useState(0)
  // Gamificação (handoff-gamificacao-43-46, HANDOFF §7): a linha gravada
  // (conquistas ganhas, selos, histórico de meta), a família aberta em G6
  // e o parabéns pendente desta sessão — UM só, escolhido por prioridade
  // (livro → bloco → maior degrau) em pickCelebration, mostrado depois da
  // tela de conclusão (DayCompleteScreen) ou, fora do fluxo guiado, na
  // próxima volta ao Hoje — nunca no meio de uma sessão.
  // Rascunho de "Ajustar meu plano" (handoff-meu-plano-47, HANDOFF §12.1):
  // { saved, draft } vive aqui, não na tela, pra sobreviver à ida e volta
  // a 35i/35j/lembrete. Limpo ao salvar ou descartar.
  const [adjustDraft, setAdjustDraft] = useState(null)
  // "Mudar meus dias" (P6) abre o Ajustar já com a Leitura aberta em "EM QUE
  // DIAS"; o botão Ajustar dos cabeçalhos abre tudo fechado.
  const [adjustOpenStep, setAdjustOpenStep] = useState(null)
  const [gamification, setGamification] = useState(null)
  // O histórico da meta semanal (user_data.weekly_goal_history).
  const [goalHistory, setGoalHistory] = useState(null)
  useEffect(() => {
    if (!authUser?.id) { setGoalHistory(null); return undefined }
    let alive = true
    getGamificationRow().then(row => { if (alive) setGoalHistory(row.goalHistory) }).catch(() => {})
    return () => { alive = false }
  }, [authUser?.id])
  const gamificationRef = useRef(null)
  gamificationRef.current = gamification
  const [familiaId, setFamiliaId] = useState(null)
  // Estante (G9) rolada até uma prateleira, e o livro aberto em G10.
  const [estanteScroll, setEstanteScroll] = useState(null)
  const [seloBook, setSeloBook] = useState(null)
  const [pendingCelebration, setPendingCelebration] = useState(null)
  const pendingCelebrationRef = useRef(null)
  pendingCelebrationRef.current = pendingCelebration
  const gamificationTimerRef = useRef(null)
  // Trava enquanto a transição de um passo pro próximo está agendada (ver
  // advanceGuided) — evita agendar duas vezes se markRoutineStep disparar
  // mais de uma vez pro mesmo passo.
  const guidedAdvancingRef = useRef(false)
  // Espelho do `session` do render atual — funções de callback (toggleSession,
  // advanceGuided) precisam ler a sessão de hoje sem depender da ordem em
  // que são declaradas (session só é montada bem mais abaixo, no render).
  const sessionRef = useRef(null)
  // Espelhos síncronos de estado lidos por handlers (ver goBack,
  // toggleSession/toggleChapter/markChaptersManuallyFor, advanceGuided).
  const tabHistoryRef = useRef([])
  tabHistoryRef.current = tabHistory
  const screensRef = useRef(null)
  const persistentTabsRef = useRef(new Set(['prayer', 'reflection']))
  // Dia que compõe o key de Oração/Reflexão (ver o render). Só avança com a
  // tela fora da frente e o relógio parado: avaliar dateKey() direto no key
  // remontava a tela no meio de uma sessão que passava da meia-noite (bastava
  // pausar ou bloquear o celular), perdendo etapa, notas e o tempo corrido.
  const prayerDayRef = useRef(dateKey())
  const reflectionDayRef = useRef(dateKey())
  const completedSetRef = useRef(completedSet)
  completedSetRef.current = completedSet
  const guidedAdvanceTimerRef = useRef(null)
  // Remonta Oração/Reflexão a cada passo concluído (ver o key no JSX) — mas
  // só depois que a pessoa sai da tela. No modo guiado, o fim da Reflexão
  // espera GUIDED_ADVANCE_MS antes de abrir o "Dia concluído"; remontar na
  // hora fazia a Reflexão nova nascer ainda "na frente" (active) e ligar o
  // relógio sozinha, que reaparecia zerado no pill flutuante do fim do dia
  // (achado em 18/11). Agora o passo concluído só marca que precisa
  // recomeçar, e a troca acontece quando a aba já é outra.
  const [prayerRunKey, setPrayerRunKey] = useState(0)
  const [reflectionRunKey, setReflectionRunKey] = useState(0)
  const prayerNeedsResetRef = useRef(false)
  const reflectionNeedsResetRef = useRef(false)
  // A aba da frente agora — para quem termina o passo pelo pill flutuante,
  // de outra aba: aí a tela já não está na frente e pode recomeçar na hora.
  const activeTabNowRef = useRef(activeTab)
  activeTabNowRef.current = activeTab
  function resetStepScreenLater(step) {
    if (activeTabNowRef.current !== step) { (step === 'prayer' ? setPrayerRunKey : setReflectionRunKey)(k => k + 1); return }
    ;(step === 'prayer' ? prayerNeedsResetRef : reflectionNeedsResetRef).current = true
  }
  useEffect(() => {
    if (activeTab !== 'prayer' && prayerNeedsResetRef.current) { prayerNeedsResetRef.current = false; setPrayerRunKey(k => k + 1) }
    if (activeTab !== 'reflection' && reflectionNeedsResetRef.current) { reflectionNeedsResetRef.current = false; setReflectionRunKey(k => k + 1) }
  }, [activeTab])
  // Dia concluído: o plano de hoje acabou, o relógio do plano zera.
  useEffect(() => { if (activeTab !== 'upgrade') setUpgradeDirect(false) }, [activeTab])
  useEffect(() => { if (activeTab === 'routineComplete') planClock.reset() }, [activeTab]) // eslint-disable-line react-hooks/exhaustive-deps
  // Biblioteca recarrega a cada visita à aba (ver BibliotecaScreen/refreshKey).
  const [notesRefreshKey, setNotesRefreshKey] = useState(0)
  useEffect(() => { if (activeTab === 'notes') setNotesRefreshKey(k => k + 1) }, [activeTab])
  // Um rascunho de anotação (ou uma nota de versículo) que ficou só no aparelho — o app foi fechado
  // no meio da escrita, antes de a gravação chegar à conta — é gravado ao
  // abrir o app (ver anotar/recuperarRascunho.js).
  useEffect(() => {
    if (!authUser?.email) return
    recoverLocalDraft().then(data => recoverLocalNote(undefined, data).then(after => { if (data.recovered || after.recoveredNote) setNotesRefreshKey(k => k + 1) }))
      .catch(err => console.error('Failed to recover note draft', err))
  }, [authUser?.email])
  // O que a pessoa escreveu e a conta ainda não confirmou (Reflexão, fim do
  // livro, notas da leitura) vai ao abrir o app, quando a internet volta e
  // quando o app volta para a frente (ver notes/notasPendentesStore.js).
  setNotesOwner(authUser?.id ?? null)
  useEffect(() => {
    const send = () => {
      if (document.visibilityState === 'hidden' || !hasPendingNotes()) return
      sendAllNotes().then(sent => { if (sent) { setNotesRefreshKey(k => k + 1); setApplicationRefreshVersion(v => v + 1) } })
    }
    send()
    window.addEventListener('online', send)
    document.addEventListener('visibilitychange', send)
    return () => { window.removeEventListener('online', send); document.removeEventListener('visibilitychange', send) }
  }, [authUser?.id])
  // Oração e Reflexão têm cronômetro rodando de verdade (setInterval, wake
  // lock) — se a tela desmontasse ao trocar de aba, como as outras, o
  // cronômetro perderia todo o progresso (useState/useRef voltam do zero ao
  // remontar). Por isso, uma vez visitada, essa aba fica sempre montada (só
  // escondida via CSS quando não é a ativa — ver perto do JSX que lê esses
  // refs), e o cronômetro continua contando mesmo com a pessoa em outra aba
  // do app. Ref (não state) porque só precisa "travar" true na hora certa do
  // render — não precisa disparar um re-render próprio pra isso.
  const prayerVisitedRef = useRef(false)
  const reflectionVisitedRef = useRef(false)
  // Pill flutuante global (pedido dela, 2026-10-22): o relógio de Oração/
  // Reflexão já continua contando com a pessoa em outra aba (prayerVisitedRef/
  // reflectionVisitedRef acima) — isto só EXPÕE esse estado pra fora.
  // timerControlsRef é mutável, reescrito a cada render da tela (toggle/
  // finish/computeElapsed/label mais atuais, sem efeito nem re-render);
  // *TimerRunning é o único pedacinho reativo (liga/pausa real, não cada
  // tick) que decide se o pill aparece.
  const prayerTimerControlsRef = useRef({})
  const reflectionTimerControlsRef = useRef({})
  const [prayerTimerRunning, setPrayerTimerRunning] = useState(false)
  const [reflectionTimerRunning, setReflectionTimerRunning] = useState(false)
  // O relógio pausado que a pessoa tirou da frente; volta a aparecer depois
  // que ele andar de novo.
  const [dismissedTimers, setDismissedTimers] = useState({ prayer: false, reflection: false })
  useEffect(() => { if (prayerTimerRunning) setDismissedTimers(prev => ({ ...prev, prayer: false })) }, [prayerTimerRunning])
  useEffect(() => { if (reflectionTimerRunning) setDismissedTimers(prev => ({ ...prev, reflection: false })) }, [reflectionTimerRunning])
  // A Biblioteca também fica sempre montada (mesma técnica): abrir um
  // item (a Bíblia, uma anotação) e usar "Voltar" devolve a tela como
  // estava — o tipo aberto, a busca, os filtros, a rolagem.
  const notesVisitedRef = useRef(false)
  // Estudos também — mesmo motivo: o formulário do estudo indutivo
  // (Observação/Interpretação/Verdade Atemporal/Aplicação, ver
  // StudiesScreen.jsx) tem um botão "Ler o texto na Bíblia" que pula pra
  // outra aba antes de a pessoa necessariamente ter salvo o que escreveu.
  const studiesVisitedRef = useRef(false)
  const [planId, setPlanId] = useState('standard')
  const [readingOrder, setReadingOrderState] = useState('ot_first')
  const [weeklyGoalDays, setWeeklyGoalDaysState] = useState(DEFAULT_WEEKLY_GOAL_DAYS)
  // A meta mudou com o app aberto: lê o histórico de novo, depois da
  // gravação (setWeeklyDays grava a entrada nova).
  useEffect(() => {
    if (!authUser?.id) return undefined
    let alive = true
    const timer = setTimeout(() => { getGamificationRow().then(row => { if (alive) setGoalHistory(row.goalHistory) }).catch(() => {}) }, 1500)
    return () => { alive = false; clearTimeout(timer) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weeklyGoalDays])
  // Dias específicos da semana (Bloco 2/8, weekly_days) — weeklyGoalDays
  // acima continua existindo em paralelo (compatibilidade, ver
  // weeklyDaysStore.js), mas quem decide QUAIS dias marcar/lembrar é este
  // array de 7 booleanos, editável de verdade em Ajustar meu plano (27a).
  const [weeklyDays, setWeeklyDaysState] = useState([true, true, true, true, true, false, false])
  // Minutos reais de cada passo (Bloco 4 do redesign, item 2/6 da seção 5 —
  // ver stepMinutesStore.js) — null em cada campo até carregar/enquanto sem
  // preferência salva (quem lê decide o padrão: session.plan.*Minutes cobre
  // isso em buildSession). reading, desde a decisão tomada com a autora
  // neste bloco, é a fonte REAL do tamanho da sessão de leitura do plano
  // fixo (ver deriveProgress/dynamicSessions.js) — substitui os 4 ritmos
  // fixos (Leve/Padrão/Intensivo), mantidos só pro plano Livre/navegação.
  const [stepMinutes, setStepMinutesState] = useState({ prayer: null, reading: null, reflection: null })
  // Dias por passo (turno 35, stepDaysStore.js) — precisado aqui (não só em
  // HomeScreen/MeuPlanoScreen) pra "Começar meu plano" (startGuidedRoutine
  // abaixo) encadear os passos de HOJE de verdade, incluindo Estudo — antes
  // usava um GUIDED_STEPS fixo [oração,leitura,reflexão] que ignorava
  // stepDays e nunca sabia de Estudo, discordando do que Meu Plano/Home já
  // mostravam (achado corrigindo o pacote 36-37, ver startGuidedRoutine).
  const [stepDays, setStepDaysState] = useState(null)
  const [activeBlockId, setActiveBlockId] = useState(1)
  // "Último texto lido" ({ book, chapter }, por dispositivo — ver
  // lastReadPositionStore.js). Alimenta o card "Continue sua leitura" da
  // Home e o botão "Continuar sessão", que reabrem exatamente esse
  // capítulo (ver findPlanSession). Relido do localStorage a
  // cada troca de aba e a cada capítulo marcado — é onde ele muda (dentro
  // de ReadingBlockView e em toggleChapter/toggleSession abaixo).
  const [lastReadPosition, setLastReadPositionState] = useState(getLastReadPosition)
  // Plano ativo "alternativo" (por tema ou cronológico) em destaque na aba
  // Plano — null significa "sem alternativo", plano ativo é o fixo de
  // sempre (planId acima). Ver resolveActivePlanSessions/buildSession.
  const [activeAltPlan, setActiveAltPlanState] = useState(null)
  // A ordem cronológica é Premium. Quem a escolheu e não assina (ou a
  // assinatura acabou) segue na ordem bíblica, sem cair na tela de pagamento
  // a cada "ler hoje"; a escolha fica guardada e volta a valer se a pessoa
  // assinar (decisão de 2026-12-09). Use este, não activeAltPlan, para
  // decidir o que ler.
  const readingAltPlan = activeAltPlan?.type === 'chrono' && !hasPremium ? null : activeAltPlan
  // Planos por tema salvos — levantado pra cá (em vez de só existir dentro
  // de ThemePlanScreen.jsx) porque buildSession roda de forma síncrona a
  // cada render e precisa saber as sessões do plano por tema ativo sem
  // esperar um fetch.
  const [themePlans, setThemePlans] = useState([])
  // Turno 41, Bloco 2 — cota mensal de verdade (41b): a criação por IA
  // (CreateAiStudyScreen.jsx/35d) persiste em ai_studies, não theme_plans
  // (ver saveAiStudyDraftAsPersonalCopy), então a cota precisa ler daqui,
  // não de themePlans (que é o que api/generate-theme-plan.js já conferia
  // — checagem real mas contra o array errado, nunca disparava).
  const [aiStudies, setAiStudies] = useState([])
  // Gerações de estudo do mês (study_generations_monthly, migração 0091):
  // desde 2026-12-09 cada geração que deu certo gasta uma vaga da cota,
  // mesmo sem salvar (Refazer também). Relido ao abrir as telas que mostram
  // a cota — voltar da proposta já traz o número novo.
  const [studyGenerations, setStudyGenerations] = useState(0)
  useEffect(() => {
    if (!['themePlan', 'createAiStudy', 'studyProposalNew'].includes(activeTab)) return
    getStudyGenerationsThisMonth().then(setStudyGenerations).catch(() => {})
  }, [activeTab])
  // Plano recém-gerado em CreateStudyScreen.jsx (22a), ainda não salvo —
  // vive só entre a geração e a decisão em StudyProposalScreen.jsx (22b:
  // "Salvar p/ depois" ou "Começar"). Null fora dessa janela.
  const [generatedStudyPlan, setGeneratedStudyPlan] = useState(null)
  // Planos do grupo (22d) que EU já aceitei — mesmo motivo de themePlans
  // acima: buildSession precisa saber as sessões do plano de grupo ativo
  // sem esperar um fetch. Convites ainda pendentes (não aceitos/recusados)
  // ficam à parte, só pro banner de GroupsScreen (ver refreshGroupPlans).
  const [groupPlans, setGroupPlans] = useState([])
  const [pendingGroupPlanInvites, setPendingGroupPlanInvites] = useState([])
  // Plano de grupo aberto pelo painel do moderador (o último enviado ao
  // grupo dele) — que pode não ser o plano ativo da pessoa, nem um que ela
  // aceitou. null = o leitor mostra o plano de grupo ativo dela.
  const [readerGroupPlan, setReaderGroupPlan] = useState(null)
  // "Auto-abrir" — consumidos por ThemePlanScreen/ChronologicalPlanScreen
  // quando "Continuar sessão" (Home/Rotina) aponta pra um plano alternativo,
  // mesmo padrão de journeyEntryMode/journeyPassage abaixo.
  const [themeAutoOpenId, setThemeAutoOpenId] = useState(null)
  // Textos pra restringir a leitura quando abre um plano por tema vindo de
  // "Continuar sessão"/"Começar leitura de hoje" — null mostra o plano
  // inteiro (ex: abrindo pela lista completa em PlanScreen.jsx). Só vale
  // enquanto themeAutoOpenId aponta pro MESMO plano (ver ThemePlanScreen.jsx).
  const [themeAutoOpenKeys, setThemeAutoOpenKeys] = useState(null)
  // Estudo pra abrir automaticamente ao entrar na aba Estudos (o passo
  // Estudo de Meu Plano, ver openActiveStudy) — mesmo padrão de
  // themeAutoOpenId acima. Consumido (limpo) pelo próprio
  // StudiesScreen assim que abre o estudo, senão voltar depois pra Estudos
  // pela barra reabriria o mesmo estudo sem a pessoa ter pedido.
  const [libraryOpenStudyId, setLibraryOpenStudyId] = useState(null)
  const [chronoAutoOpenMovementId, setChronoAutoOpenMovementId] = useState(null)
  // A sessão a abrir dentro desse movimento ("Continuar" abre onde o plano
  // está, que com ponto de partida pode não ser a primeira por ler do
  // movimento). O trecho inteiro, não o id: a divisão muda quando a pessoa
  // lê, e com ela os ids. null = a primeira por ler.
  const [chronoPassage, setChronoPassage] = useState(null)
  // Rotina diária (Oração/Leitura/Reflexão) — alimenta a meta semanal
  // (isDayGoalMet/computeWeeksInGoal, routineStreak.js), não mais um login
  // diário.
  const [dailyRoutine, setDailyRoutine] = useState({})
  // Espelho síncrono pra callbacks agendados (avaliação da gamificação).
  const dailyRoutineRef = useRef({})
  dailyRoutineRef.current = dailyRoutine
  // Quais passos entram na rotina diária (ver routineModulesStore.js) — e
  // qual Estudo guiado está ativo no momento (activeStudyStore.js), pro
  // passo "study" saber pra onde continuar. Ambos independentes do plano de
  // leitura (planId acima).
  const [routineModules, setRoutineModulesState] = useState(DEFAULT_ROUTINE_MODULES)
  const [activeStudyId, setActiveStudyIdState] = useState(null)
  // Ordem da leitura contínua da Bíblia (turno 35, 35i). A cronológica é
  // espelhada em activeAltPlan (ver saveBibleOrderMode mais abaixo),
  // reusando o plano cronológico que já existia; "minha ordem" e "ordem
  // livre" seguem no plano de sempre, mudando só a fila (ver planQueue em
  // bibleOrderMath.js). Mesmo completedSet em todas — trocar de ordem
  // nunca reseta progresso.
  const [bibleOrderMode, setBibleOrderModeState] = useState('canonical')
  // "Minha ordem": os livros que fazem parte do plano, na ordem que a
  // pessoa montou (null = nunca configurou). E de onde o plano segue —
  // `start`, o ponto de partida escolhido nas ordens da Bíblia,
  // cronológica e minha ordem; `free`, onde a pessoa está na ordem livre.
  // Nenhum dos dois marca nada como lido (ver bibleOrderMath.js).
  const [customBookOrder, setCustomBookOrderState] = useState(null)
  const [planPosition, setPlanPositionState] = useState({ start: null, free: null })
  // "Ler mesmo assim" (src/plan/planRereadMath.js): capítulos já marcados
  // como lidos que o plano ainda vai percorrer. O plano enxerga o que foi
  // lido sem eles (planCompletedSet); o resto do app (aba Bíblia, métricas,
  // selos) continua vendo tudo o que está marcado. Guardado junto da
  // posição do plano (reading_plan_position.reread). Os refs servem a
  // chamadas em sequência, que não podem partir de um valor antigo.
  const [planReread, setPlanRereadState] = useState([])
  const planRereadRef = useRef([])
  const planPositionRef = useRef(planPosition)
  planPositionRef.current = planPosition
  function setPlanRereadLocal(list) { planRereadRef.current = list; setPlanRereadState(list) }
  // A pergunta "você já leu N capítulos deste plano" (FolhaTrechosJaLidos):
  // { count, options, resolve } enquanto está aberta.
  const [alreadyReadAsk, setAlreadyReadAsk] = useState(null)
  // "Ler com o grupo" (migration 0117): { groupId, saved } quando a pessoa
  // segue a meta de leitura de um grupo — o plano dela vira "Minha ordem"
  // com os livros da meta, e `saved` é como estava para voltar a "Ler
  // sozinho". groupReadingGoal é a meta desse grupo (null = sem meta ou
  // ainda buscando). Escolhido em Ajustar meu plano (LeituraEmGrupo.jsx).
  // Guardado com a conta de quem é: na troca de conta, a escolha da conta
  // anterior não pode valer (nem por um instante) para a nova.
  const [groupReadingOf, setGroupReadingOf] = useState(null)
  const groupReading = groupReadingOf && groupReadingOf.userId === authUser?.id ? groupReadingOf.value : null
  // `waiting`: escolheu ler com um grupo que ainda não começou — segue no
  // próprio plano até o dia combinado, e aí o plano passa a ser o do grupo.
  // groupJoined: já lendo com o grupo.
  const groupJoined = groupReading && !groupReading.waiting ? groupReading : null
  const groupReadingRef = useRef(null)
  groupReadingRef.current = groupReading
  const [groupReadingGoal, setGroupReadingGoal] = useState(null)
  // Sobe quando a meta de um grupo muda nesta sessão (o moderador salvou):
  // o cronograma é buscado de novo.
  const [groupGoalVersion, setGroupGoalVersion] = useState(0)
  const [prayerStats, setPrayerStats] = useState(DEFAULT_PRAYER_STATS)
  // De onde veio a última sessão de leitura marcada como concluída antes de
  // ir pra Reflexão (ver ReadingBlockView.jsx/onGoToReflection) — só o
  // suficiente pra reabrir EXATAMENTE aquela sessão (não a próxima, que já
  // avançou — ver findPlanSession), de qualquer uma das 3
  // superfícies de leitura (plano fixo, por tema, cronológico). Local só —
  // nunca persistido, não precisa sobreviver a um F5. null = nenhuma
  // sessão recente conhecida (Reflexão aberta direto pela aba, por
  // exemplo) — nesse caso o botão de voltar simplesmente não aparece.
  const [lastReadSession, setLastReadSession] = useState(null)
  // Foto de perfil (profiles.avatar_url) — mora fora de authUser porque não
  // é user_metadata, é a tabela profiles (pensada pra ser visível a amigos).
  // Refletida no Sidebar/AppHeader assim que muda (ver onProfileUpdated).
  const [myAvatarUrl, setMyAvatarUrl] = useState(null)
  // Desafios de grupo ativos dos quais participo (challengeId + livros do
  // escopo) — usado só pra decidir, ao marcar um capítulo como lido, se
  // ele também conta pro placar de algum desafio (ver toggleSession/
  // toggleChapter mais abaixo). Nenhuma tela de leitura precisa saber que
  // desafios existem.
  const [activeChallenges, setActiveChallenges] = useState([])
  // Pedidos de amizade + convites de grupo pendentes — alimenta o sino de
  // notificações e a bolinha na aba Comunidade.
  const [pendingSocialCount, setPendingSocialCount] = useState(0)
  // Total de mensagens novas dos grupos — o número sobre a aba Comunidade
  // (handoff-hoje-50 §7), no lugar do quadrado "Mensagens novas" do Hoje.
  const [unreadMessages, setUnreadMessages] = useState(0)
  // Controla se a aba Jornada (agora também dona da Leitura) abre no mapa de
  // blocos (visão geral) ou já direto na leitura do bloco ativo — usado pelo
  // botão "Continuar sessão" da Home pra pular a etapa do mapa.
  const [journeyEntryMode, setJourneyEntryMode] = useState('overview')
  // A anotação longa (aba `sermonNote`): o que abrir — { fresh: true,
  // type, details } (uma nova; `details` abre os detalhes por cima) ·
  // { noteId } (um rascunho) · { noteId, saved: true } (uma já finalizada,
  // na tela da anotação guardada) · {} (o rascunho em andamento, pelo
  // lápis flutuante da Bíblia).
  const [noteTarget, setNoteTarget] = useState({ fresh: true, type: 'sermon' })
  // A nota em um versículo (aba `verseNote`, N4): { highlightId } (uma
  // nota tocada na Biblioteca) ou {} (uma nova: o seletor vem antes).
  const [verseNoteTarget, setVerseNoteTarget] = useState({})
  // Barra de abas fixa só na raiz da aba Bíblia (B1) — JourneyScreen.jsx
  // avisa quando a navegação livre passa dela (o livro, a leitura, a
  // busca), pra esconder a barra igual à leitura
  // guiada (immersiveReading abaixo), sem precisar de um activeTab à parte
  // pra cada tela empilhada dentro da aba.
  const [journeyPastRoot, setJourneyPastRoot] = useState(false)
  // Qual tela da aba Bíblia está aberta ('root', 'book', 'search', 'theme'
  // ou 'text') — no laptop, o livro e a busca mantêm a Sidebar e só o texto
  // aberto fica em tela cheia (ver sidebarHidden e wideContent abaixo).
  const [journeyView, setJourneyView] = useState('root')
  // A Biblioteca fora da raiz (uma tela de tipo, a busca) também não tem
  // barra de abas (handoff-biblioteca-55).
  const [libraryPastRoot, setLibraryPastRoot] = useState(false)
  // Idem, com o TEXTO aberto no plano por tema ou no cronológico: a barra
  // ficava por cima de "Terminar a leitura por aqui".
  const [planTextOpen, setPlanTextOpen] = useState(false)
  // A lupa da tela Estudos volta para a Biblioteca com a busca aberta em
  // "Estudos" (objeto novo a cada pedido).
  const [librarySearchRequest, setLibrarySearchRequest] = useState(null)
  // O trecho a abrir quando entryMode é 'reading' — garante que a Leitura
  // abra exatamente o mesmo que a Home mostrou. O trecho em si, não o id: a
  // divisão em sessões muda quando a pessoa lê, e com ela os ids.
  const [journeyPassage, setJourneyPassage] = useState(null)
  // "Sempre mostrar o resumo de onde a história está" ao vir da Bênção
  // (pedido dela, 2026-09-08/09) — só o caminho Oração→Bênção→"ir para a
  // leitura" força o recap de contexto (10c/ChapterContextScreen), mesmo
  // se a pessoa já tiver visto aquele capítulo antes (ver
  // isChapterContextSeen/chapterContextStore.js). Os outros jeitos de
  // "continuar sessão" (Home, Meu Plano, Oração, Reflexão, Estudos)
  // seguem a regra normal, só na primeira vez. Consumido (limpo) assim
  // que a Leitura monta com o valor — ver useEffect logo abaixo — pra não
  // ficar forçando o recap de novo se a pessoa pular pra outro capítulo
  // dentro da mesma visita.
  const [forceChapterContextNext, setForceChapterContextNext] = useState(false)
  useEffect(() => {
    if (activeTab === 'journey' && forceChapterContextNext) setForceChapterContextNext(false)
  }, [activeTab, forceChapterContextNext])
  // Pedido de pular direto pra um livro+capítulo específico em modo livre
  // (browse) — usado pelos links de passagem bíblica das anotações de
  // sermão (ver openBiblePassage abaixo). Objeto novo a cada pedido (nunca
  // reaproveitado), pra JourneyScreen.jsx sempre detectar a mudança mesmo
  // quando o alvo é o mesmo capítulo de antes.
  const [browseJumpTarget, setBrowseJumpTarget] = useState(null)
  // De onde veio o texto aberto na aba Bíblia (ver biblia/origemMath.js).
  const bibleOriginRef = useRef(null)
  // Pular de 33b (Mensagens) pra um grupo específico ou pra Adicionar
  // amigos (24c) dentro da Comunidade — mesmo padrão de browseJumpTarget
  // acima: GroupsScreen.jsx consome e limpa sozinho (useEffect).
  const [groupsEntryTarget, setGroupsEntryTarget] = useState(null)
  // Acessibilidade: tamanho do texto — por dispositivo (19a, "Aparência e
  // texto"), ver src/utils/textScaleStore.js e a regra .app-content-inner
  // { zoom: var(--text-zoom) } em index.css.
  const [fontSizePt, setFontSizePtState] = useState(getFontSizePt)

  useEffect(() => {
    document.documentElement.style.setProperty('--text-zoom', String(zoomForFontSize(fontSizePt)))
  }, [fontSizePt])

  // <html lang> acompanha o idioma do app (index.html nasce com pt-BR): sem
  // isso, leitor de tela e tradutor do navegador liam a interface em inglês
  // como se fosse português. Sem lista de dependências de propósito — o
  // idioma muda por caminhos fora do estado do App (idioma do aparelho
  // antes do login) e a atribuição é barata.
  useEffect(() => {
    const lang = authUser?.language ?? currentLanguage()
    const tag = lang === 'en' ? 'en' : 'pt-BR'
    if (document.documentElement.lang !== tag) document.documentElement.lang = tag
  })

  function changeFontSizePt(pt) {
    setFontSizePtState(pt)
    setFontSizePt(pt)
  }

  // Atalho rápido do "T" no cabeçalho/barra lateral (AppHeader.jsx/
  // Sidebar.jsx) — alterna entre o tamanho padrão e um "grande" (20pt),
  // mesmo espírito do liga/desliga antigo; o controle fino (os 5 tamanhos)
  // mora só em 19a.
  const largeText = fontSizePt > DEFAULT_FONT_SIZE_PT
  function toggleLargeText() {
    changeFontSizePt(largeText ? DEFAULT_FONT_SIZE_PT : 20)
  }

  // A ordem da leitura contínua e a fila do plano de sempre — os livros em
  // ordem e de onde o plano segue. A divisão em sessões recomeça no ponto
  // de partida, pra sessão de hoje começar exatamente ali.
  // Há meta de leitura valendo (os planos por tema usam o tempo dela para
  // escolher os textos de hoje).
  const readingGoalOn = (stepMinutes.reading ?? 0) > 0
  // O dia de hoje, conferido quando o app volta para a frente e a cada
  // minuto: com o app aberto de um dia para o outro, o que vale "só hoje"
  // (troca do trecho, pausa) e as telas do dia precisam virar junto.
  const [todayKey, setTodayKey] = useState(() => dateKey())
  useEffect(() => {
    const check = () => setTodayKey(prev => { const now = dateKey(); return now === prev ? prev : now })
    const onVisible = () => { if (document.visibilityState === 'visible') check() }
    document.addEventListener('visibilitychange', onVisible)
    const timer = setInterval(check, 60000)
    return () => { document.removeEventListener('visibilitychange', onVisible); clearInterval(timer) }
  }, [])
  // De volta ao app depois de alguns minutos, o plano e o que já foi feito
  // são lidos de novo: a pessoa pode ter lido ou mudado o plano em outro
  // aparelho. Só nas telas de início (refreshMath.js), nunca no meio de uma
  // leitura, e nunca por cima de algo que ainda não foi gravado.
  const [accountVersion, setAccountVersion] = useState(0)
  const hiddenAtRef = useRef(null)
  const refreshDueRef = useRef(false)
  const canRefreshRef = useRef(null)
  canRefreshRef.current = () => canRefreshAccount({
    tab: activeTabRef.current, guided: guidedFlowRef.current != null, timerRunning: prayerTimerRunning || reflectionTimerRunning,
    inBibleText: journeyEntryMode === 'reading' || journeyPastRoot,
  })
  const refreshAccountRef = useRef(null)
  refreshAccountRef.current = async () => {
    const userId = authUserRef.current?.id
    if (!userId || !refreshDueRef.current || !canRefreshRef.current()) return
    refreshDueRef.current = false
    const fresh = await readWhenSaved(() => Promise.all([
      getCompletedSet(), getDailyRoutine(), getPlanPosition(), getSelectedPlanId(), getReadingOrder(), getBibleOrderMode(), getCustomBookOrder(),
      getActiveAltPlan(), getThemePlans(), getAiStudies(), getActiveStudyId(), getRoutineModules(), getStepMinutes(), getStepDays(), getWeeklyDays(), getWeeklyGoalDays(), getMyGroupReading(),
    ]))
    if (authUserRef.current?.id !== userId) return
    // Algo foi gravado enquanto lia, ou a pessoa já abriu a leitura: fica
    // para a próxima vez que ela estiver numa tela de início.
    if (!fresh || !canRefreshRef.current()) { refreshDueRef.current = true; return }
    const [set, routine, position, freshPlanId, order, mode, customOrder, altPlan, themes, studies, studyId, modules, minutes, days, week, goalDays, ofGroup] = fresh
    completedSetRef.current = set
    setCompletedSet(set)
    setDailyRoutine(routine)
    setPlanPositionState({ start: position.start, free: position.free })
    setPlanRereadLocal(position.reread ?? [])
    setPlanId(freshPlanId)
    setReadingOrderState(order)
    setBibleOrderModeState(mode)
    setCustomBookOrderState(customOrder)
    setGroupReadingOf(ofGroup ? { userId, value: ofGroup } : null)
    setActiveAltPlanState(altPlan)
    setThemePlans(themes)
    setAiStudies(studies)
    setActiveStudyIdState(studyId)
    setRoutineModulesState(modules)
    setStepMinutesState(minutes)
    setStepDaysState(days)
    setWeeklyDaysState(week)
    setWeeklyGoalDaysState(goalDays)
    // As telas que leem sozinhas (dias dos passos, meta, frase do dia).
    setAccountVersion(v => v + 1)
    bumpApplicationRefresh()
  }
  const refreshAccount = () => refreshAccountRef.current().catch(err => console.error('Failed to refresh the plan', err))
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') { hiddenAtRef.current = Date.now(); return }
      if (awayLongEnough(hiddenAtRef.current, Date.now())) refreshDueRef.current = true
      hiddenAtRef.current = null
      refreshAccount()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // Voltou no meio de uma leitura: relê quando ela sair para o início.
  useEffect(() => { refreshAccount() }, [activeTab]) // eslint-disable-line react-hooks/exhaustive-deps

  // A escolha "Ler com o grupo" e a meta desse grupo, buscadas à parte da
  // carga principal (não seguram a abertura do app).
  useEffect(() => {
    const userId = authUser?.id
    if (!userId) { setGroupReadingOf(null); setGroupReadingGoal(null); return }
    let alive = true
    getMyGroupReading()
      .then(value => { if (alive) setGroupReadingOf(value ? { userId, value } : null) })
      .catch(err => console.error('Failed to load group reading', err))
    return () => { alive = false }
  }, [authUser?.id])
  // A meta do grupo é buscada de novo a cada dia, quando os grupos da
  // pessoa mudam (entrou, saiu, foi removida) e quando a meta é salva. Se
  // a meta não existe mais para ela — saiu ou foi removida do grupo, o
  // grupo foi apagado, ou o moderador tirou a meta — a pessoa volta a ler
  // sozinha, com o plano que tinha antes. Só com a resposta confirmada:
  // falha de rede ou sessão expirada não tiram ninguém da leitura em grupo.
  const [groupReadingEndedNotice, setGroupReadingEndedNotice] = useState(false)
  const [readingTimeCappedNotice, setReadingTimeCappedNotice] = useState(false)
  useEffect(() => {
    const groupId = groupReading?.groupId
    if (!groupId) { setGroupReadingGoal(null); return }
    let alive = true
    setGroupReadingGoal(prev => (prev?.groupId === groupId ? prev : seenGroupGoal(groupId)))
    checkGroupReadingGoal(groupId)
      .then(({ goal, confirmed }) => {
        if (!alive) return
        if (goal) { setGroupReadingGoal(goal); rememberGroupGoal(goal) }
        // O app tirou a pessoa da leitura em grupo sozinho: avisa, para o
        // plano não mudar sem ela saber por quê.
        else if (confirmed) chooseGroupReading(null).then(() => setGroupReadingEndedNotice(true)).catch(err => console.error('Failed to leave group reading', err))
      })
      .catch(err => console.error('Failed to load group reading goal', err))
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupReading?.groupId, todayKey, myGroups, groupGoalVersion])
  // A leitura de cada grupo da pessoa e o progresso PRÓPRIO dela em cada
  // uma (migration 0121): só conta o que ela leu depois que a leitura do
  // grupo existe — a marcação pessoal de antes não entra. É o que a tela
  // do grupo, o cronograma e "o que ler em cada dia" usam.
  const [myGroupGoals, setMyGroupGoals] = useState([])
  // null enquanto não carregou: "ainda não sei" não pode parecer "não leu nada".
  const [groupGoalProgress, setGroupGoalProgress] = useState(null)
  const myGroupGoalsRef = useRef([])
  myGroupGoalsRef.current = myGroupGoals
  const groupGoalProgressRef = useRef(null)
  groupGoalProgressRef.current = groupGoalProgress
  // Enquanto as leituras dos grupos não carregaram, o que a pessoa lê fica
  // guardado aqui e entra assim que carregarem (antes, se perdia).
  const groupGoalsLoadedRef = useRef(false)
  const pendingGroupKeysRef = useRef([])
  // Cada marcação/desfazer feito aqui sobe este número: uma busca que saiu
  // antes dele não sobrescreve o que a pessoa acabou de fazer.
  const groupProgressWritesRef = useRef(0)
  const [groupGoalRetry, setGroupGoalRetry] = useState(0)
  // Só para o Hoje se redesenhar depois de "Agora não" no convite do desafio.
  const [, setInviteDismissals] = useState(0)
  // Só muda quando a lista de grupos muda de verdade (a busca dos grupos
  // cria uma lista nova a cada abertura de grupo).
  const myGroupIdsKey = myGroups.map(g => g.groupId).sort().join(',')
  useEffect(() => {
    if (!authUser?.id) {
      setMyGroupGoals([]); setGroupGoalProgress(null)
      groupGoalsLoadedRef.current = false; pendingGroupKeysRef.current = []
      return
    }
    let alive = true
    let retry = null
    const writesAtStart = groupProgressWritesRef.current
    Promise.all([getMyGroupsReadingGoals(), getMyGroupGoalProgress()])
      .then(([goals, progress]) => {
        if (!alive) return
        setMyGroupGoals(goals)
        myGroupGoalsRef.current = goals
        const loaded = Object.fromEntries(Object.entries(progress).map(([id, keys]) => [id, new Set(keys)]))
        const fresh = groupProgressWritesRef.current === writesAtStart
        const current = fresh ? loaded : (groupGoalProgressRef.current ?? loaded)
        if (fresh) setGroupGoalProgress(loaded)
        // O "lidos no começo do dia" de cada grupo, antes de qualquer
        // leitura desta sessão: a parte de hoje não muda conforme ela lê.
        for (const goal of goals) {
          groupDayStartDone(goal.groupId, todayKey, chaptersReadIn(groupGoalBooks(goal), current[goal.groupId] ?? NO_KEYS, bookChapterCounts))
        }
        groupGoalsLoadedRef.current = true
        const pending = pendingGroupKeysRef.current
        pendingGroupKeysRef.current = []
        if (pending.length) feedGroupReadings(pending)
      })
      .catch(err => {
        console.error('Failed to load group reading progress', err)
        // Fica como estava (null = "ainda não sei") e tenta de novo.
        if (alive) retry = setTimeout(() => setGroupGoalRetry(n => n + 1), 20000)
      })
    return () => { alive = false; if (retry) clearTimeout(retry) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authUser?.id, todayKey, myGroupIdsKey, groupGoalVersion, groupGoalRetry])
  // A meta muda no aparelho do moderador: quem está com o app aberto relê
  // as metas e o progresso ao voltar para o app (e a cada 5 min), senão
  // lia um livro novo da meta e a leitura não contava, ou via o progresso
  // de antes de uma rodada nova.
  useAtualizarSozinho(() => setGroupGoalVersion(n => n + 1), { intervalMs: 300000, enabled: !!authUser?.id && myGroupIdsKey !== '' })
  // Envios ainda sem resposta do banco, por grupo: a resposta de um não
  // apaga o que outro acabou de somar.
  const groupInflightRef = useRef({})
  // Soma capítulos lidos à leitura de um grupo: aparece na hora e o banco
  // devolve a lista conferida. Se o banco recusar, volta atrás.
  function addToGroupReading(groupId, keys) {
    if (!groupId || keys.length === 0) return Promise.resolve()
    groupProgressWritesRef.current++
    // Garante o "começo do dia" antes de somar: o que entra agora é leitura
    // de hoje.
    const goal = myGroupGoalsRef.current.find(g => g.groupId === groupId)
    if (goal && groupGoalProgressRef.current) groupDayStartDone(groupId, dateKey(), chaptersReadIn(groupGoalBooks(goal), groupGoalProgressRef.current[groupId] ?? NO_KEYS, bookChapterCounts))
    let before
    setGroupGoalProgress(prev => { before = prev?.[groupId]; return { ...prev, [groupId]: new Set([...(prev?.[groupId] ?? []), ...keys]) } })
    const inflight = groupInflightRef.current
    const mine = { keys }
    inflight[groupId] = [...(inflight[groupId] ?? []), mine]
    const done = () => { inflight[groupId] = (inflight[groupId] ?? []).filter(x => x !== mine) }
    return addGroupGoalProgress(groupId, keys)
      .then(saved => {
        done()
        if (!saved) return
        // A lista do banco é a verdade (depois de uma rodada nova ela vem
        // zerada); por cima, só o que outros envios ainda em curso somaram.
        const others = (inflight[groupId] ?? []).flatMap(x => x.keys)
        setGroupGoalProgress(prev => ({ ...prev, [groupId]: new Set([...saved, ...others]) }))
        // O banco não contou: a meta mudou (livros, rodada, terminou).
        // Avisa quem marcou e relê a meta.
        const kept = new Set(saved)
        if (keys.some(k => !kept.has(k))) {
          setGroupGoalVersion(n => n + 1)
          const err = new Error('não contou na leitura do grupo')
          err.code = 'not_counted'
          throw err
        }
      }, err => {
        done()
        console.error('Failed to record group reading progress', err)
        setGroupGoalProgress(prev => ({ ...prev, [groupId]: new Set([...(prev?.[groupId] ?? [])].filter(k => !keys.includes(k) || before?.has(k))) }))
        throw err
      })
  }
  // "Marcar como lido" no Desafio. Para quem tem a leitura do grupo como
  // plano, é a mesma leitura do Hoje: marca também no plano da pessoa, com
  // os capítulos que ele estava relendo (e a leitura do dia fecha quando o
  // trecho de hoje está todo lido). O "Desfazer" devolve só o que esta
  // marcação mudou — ver groupDeskMath.js.
  function markGroupDayRead(groupId, keys) {
    const sent = addToGroupReading(groupId, keys)
    if (groupReadingRef.current?.groupId === groupId && !groupReadingRef.current.waiting) {
      const day = dateKey()
      const { mark, entry } = deskMark({ keys, completedSet: completedSetRef.current, reread: planRereadRef.current, previous: groupDeskMarks(groupId), day, readingDone: !!dailyRoutine[day]?.reading })
      setGroupDeskMarks(groupId, entry)
      for (const range of keysToRanges(mark)) toggleSession({ ...range, type: 'reading' }, true, { keepReading: true, plan: true })
    }
    return sent
  }
  function unmarkGroupDayRead(groupId, keys) {
    const undone = removeFromGroupReading(groupId, keys)
    const day = dateKey()
    const { unmark, reread, reopenDay, entry } = deskUndo({ keys, entry: groupDeskMarks(groupId), day })
    setGroupDeskMarks(groupId, entry)
    for (const range of keysToRanges(unmark)) toggleSession({ ...range, type: 'reading' }, false)
    if (reread.length) {
      savePlanReread([...rereadWithout(planRereadRef.current, reread), ...reread])
      trackPlanRead(reread, false)
    }
    if (reopenDay && dailyRoutine[day]?.reading) markRoutineStep('reading', false)
    return undone
  }
  // Desfaz um "Marcar como lido" (migration 0122): some na hora; se o banco
  // recusar (ou ainda não tiver a função), volta como estava e avisa.
  function removeFromGroupReading(groupId, keys) {
    if (!groupId || keys.length === 0) return Promise.resolve()
    groupProgressWritesRef.current++
    const back = () => setGroupGoalProgress(prev => ({ ...prev, [groupId]: new Set([...(prev?.[groupId] ?? []), ...keys]) }))
    setGroupGoalProgress(prev => ({ ...prev, [groupId]: new Set([...(prev?.[groupId] ?? [])].filter(k => !keys.includes(k))) }))
    return removeGroupGoalProgress(groupId, keys)
      .then(saved => {
        if (!saved) { back(); throw new Error('sem a função de desfazer') }
        setGroupGoalProgress(prev => ({ ...prev, [groupId]: new Set(saved) }))
      }, err => { back(); throw err })
  }
  // As escolhas da leitura de cada grupo (manter separado, dias) valem em
  // todos os aparelhos: ao entrar, a conta e o aparelho se acertam.
  // As chaves do aparelho são da conta logada (num celular de duas pessoas,
  // uma não herda as escolhas da outra).
  setGroupReadingOwner(authUser?.id ?? null)
  const [groupPrefsVersion, setGroupPrefsVersion] = useState(0)
  useEffect(() => {
    if (!authUser?.id) return
    // Se a conta trouxe escolhas novas, as telas do grupo releem.
    syncGroupReadingPrefs()
      .then(changed => { if (changed) setGroupPrefsVersion(n => n + 1) })
      .catch(err => console.error('Failed to sync group reading preferences', err))
  }, [authUser?.id])
  // Lendo com o grupo, a fila é sempre a da meta: se o moderador trocou os
  // livros, a fila acompanha (sem mexer no que já foi lido). E se o plano
  // deixou de ser "Minha ordem" por outro caminho (outro aparelho, versão
  // antiga do app), a pessoa já não lê com o grupo: a escolha é desfeita,
  // ficando o plano como está.
  useEffect(() => {
    if (!authUser || !groupJoined) return
    if (bibleOrderMode !== 'custom') { endGroupReadingKeepingPlan(); return }
    if (groupReadingGoal && !groupReadingGoal.seen && groupReadingGoal.groupId === groupReading.groupId && groupQueueOutdated(groupReadingGoal, customBookOrder)) saveCustomBookOrder(groupGoalBooks(groupReadingGoal))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupReadingGoal, groupReading, bibleOrderMode, customBookOrder])
  // O próximo desafio, aceito enquanto ela ainda lia com outro grupo: no dia
  // em que ele começa, vira a leitura do plano; se o de agora acabar antes,
  // ela volta ao próprio plano e espera (groupReadingChoiceMath.js).
  const groupStartBusyRef = useRef(false)
  useEffect(() => {
    if (!authUser?.id || !hasPremium || !groupReading?.next || groupGoalProgress == null || groupStartBusyRef.current) return
    const step = nextGroupStep({ groupReading, goals: myGroupGoals, todayKey })
    if (!step) return
    groupStartBusyRef.current = true
    const run = step.kind === 'start' ? chooseGroupReading(step.goal.groupId, step.goal)
      : step.kind === 'leave' ? chooseGroupReading(null)
      : chooseGroupReading(groupReading.groupId, null, { dropNext: true })
    run.catch(err => console.error('Failed to follow the next group', err)).finally(() => { groupStartBusyRef.current = false })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authUser?.id, hasPremium, groupReading, myGroupGoals, groupGoalProgress, todayKey])
  // Todos começam juntos: chegou o dia do grupo, o plano de quem esperava
  // passa a ser o do grupo. E se o moderador adiou o início (rodada nova), a
  // pessoa volta ao próprio plano até lá.
  useEffect(() => {
    if (!authUser?.id || !hasPremium || !groupReading || !groupReadingGoal || groupReadingGoal.seen || groupReadingGoal.groupId !== groupReading.groupId) return
    if (groupGoalWaits(groupReadingGoal, todayKey) === !!groupReading.waiting || groupStartBusyRef.current) return
    // Esperou e não abriu o app até o desafio acabar: não há mais o que esperar.
    if (groupReading.waiting && goalOver(groupReadingGoal, todayKey)) { endGroupReadingKeepingPlan(); return }
    // Entrando: espera o progresso do grupo, para não reler o que já contou.
    if (groupReading.waiting && groupGoalProgress == null) return
    groupStartBusyRef.current = true
    chooseGroupReading(groupReading.groupId, groupReadingGoal)
      .catch(err => console.error('Failed to follow the group start', err))
      .finally(() => { groupStartBusyRef.current = false })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authUser?.id, hasPremium, groupReading, groupReadingGoal, groupGoalProgress, todayKey])
  // Rodada nova (outro início) ou livros novos na meta: o "o que reler"
  // acompanha — os capítulos do grupo já marcados na conta e que ainda
  // não estão na leitura do grupo. Espera o progresso do grupo carregar.
  // Escolha antiga, sem a marca da rodada: só anota a marca.
  useEffect(() => {
    if (!authUser?.id || !groupJoined || !groupReadingGoal || groupReadingGoal.seen || groupReadingGoal.groupId !== groupReading.groupId || groupGoalWaits(groupReadingGoal, todayKey)) return
    const stamp = groupGoalStamp(groupReadingGoal)
    if (!stamp || groupReading.goalStamp === stamp) return
    if (groupReading.goalStamp && groupGoalProgress == null) return
    const groupKeys = groupGoalProgress?.[groupReading.groupId]
    const answer = groupReading.goalStamp
      ? groupRereadForGoal({ goal: groupReadingGoal, completedSet: completedSetRef.current, groupKeys: groupKeys ? [...groupKeys] : [], reread: planRereadRef.current, groupReading, chapterCounts: bookChapterCounts })
      : { reread: planRereadRef.current, added: groupReading.rereadAdded ?? [] }
    const value = { ...groupReading, rereadAdded: answer.added, goalStamp: stamp }
    setGroupReadingOf({ userId: authUser.id, value })
    savePlanReread(answer.reread)
    setMyGroupReading(value).catch(err => console.error('Failed to update group reading round', err))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authUser?.id, groupReading, groupReadingGoal, groupGoalProgress])
  // O que o PLANO considera lido: o marcado, menos o que ele ainda vai
  // reler. É o mesmo conjunto quando não há nada a reler.
  const planCompletedSet = useMemo(() => planSetOf(completedSet, planReread), [completedSet, planReread])
  // De onde a divisão do plano segue: o que já estava lido antes da leitura
  // de hoje (dayReadingMath.js). O trecho do dia fica o mesmo enquanto a
  // pessoa lê; terminada a leitura — ou parada antes do fim, ou num dia sem
  // ler —, o próximo começa exatamente onde ela parou.
  const planToday = dailyRoutine[todayKey]
  const planBase = useMemo(
    () => planBaseSet(planCompletedSet, planToday),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [planCompletedSet, planToday?.planRead, planToday?.reading]
  )
  // Lendo com o grupo, a data final é a do grupo e a leitura de cada dia sai
  // dela e dos dias da semana da pessoa (groupPlanMath.js), não do tempo por
  // dia que ela tinha escolhido: com mais dias, menos leitura em cada um.
  const groupPlanGoal = groupJoined && hasPremium && planId !== 'none' && groupReadingGoal?.groupId === groupJoined.groupId ? groupReadingGoal : null
  const readingWeekDays = stepDays?.reading ?? weeklyDays
  const groupPlan = useMemo(
    () => (groupPlanGoal ? groupPlanFor({ goal: groupPlanGoal, readSet: planBase, weeklyDays: readingWeekDays, readingDone: !!planToday?.reading }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [groupPlanGoal, planBase, readingWeekDays, planToday?.reading, todayKey]
  )
  // `goalMinutes`: o tempo que a meta pede hoje (plano por tema).
  // `groupKeys`: a parte de hoje do grupo.
  const planOrder = useMemo(
    () => ({
      mode: bibleOrderMode, customOrder: customBookOrder, position: planPosition, readingOrder,
      extraSplit: null,
      goalMinutes: readingGoalOn ? (stepMinutes.reading ?? null) : null,
      readSet: planBase,
      groupKeys: groupPlan?.todayKeys ?? null,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bibleOrderMode, customBookOrder, planPosition, readingOrder, todayKey, readingGoalOn, stepMinutes.reading, planBase, groupPlan]
  )
  // "Montar as leituras pelo meu ritmo" (Organizar a leitura): o plano usa a
  // velocidade da pessoa (readingSpeed.js) para dividir a leitura e contar os
  // minutos. Decidida aqui, antes de qualquer conta do plano. Lendo com o
  // grupo ou num plano por tema, o tamanho da leitura não é dela.
  const [learnedPace, setLearnedPace] = useState(null)
  useEffect(() => {
    if (!authUser?.id) { setLearnedPace(null); return undefined }
    let alive = true
    Promise.all([getUseLearnedPace(), getReadingPaceSessions()])
      .then(([on, samples]) => { if (alive) setLearnedPace({ on, samples }) })
      .catch(err => console.error('Failed to load reading pace', err))
    return () => { alive = false }
  }, [authUser?.id, todayKey, accountVersion])
  const planWpm = planReadingWpm({
    on: !!learnedPace?.on && hasPremium, samples: learnedPace?.samples, todayKey,
    applies: !groupJoined && readingAltPlan?.type !== 'theme' && readingAltPlan?.type !== 'group',
  })
  setReadingWpm(planWpm)
  const fixedQueue = useMemo(
    () => planQueue('fixed', bibleOrderMode, customBookOrder, planPosition, readingOrder),
    [bibleOrderMode, customBookOrder, planPosition, readingOrder]
  )
  const { blocks, sessionsByBlock } = useMemo(
    () => deriveProgress(planCompletedSet, planId, readingOrder, stepMinutes.reading, splitPointsFor(fixedQueue.start), planBase, groupPlan?.cuts ?? null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [planCompletedSet, planBase, groupPlan, planId, readingOrder, stepMinutes.reading, planWpm, fixedQueue, todayKey]
  )
  // O progresso de verdade (tudo o que está marcado), para métricas e
  // selos. Sem nada a reler, é o mesmo objeto do plano.
  const trueProgress = useMemo(
    () => (planCompletedSet === completedSet
      ? { blocks, sessionsByBlock }
      : deriveProgress(completedSet, planId, readingOrder, stepMinutes.reading, splitPointsFor(fixedQueue.start), completedSet)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [blocks, sessionsByBlock, planCompletedSet, completedSet, planId, readingOrder, stepMinutes.reading, planWpm, fixedQueue, todayKey]
  )
  // As próximas leituras do plano de sempre, na ordem da fila — a lista
  // "Próximas leituras" do Meu Plano do grátis (MeuPlanoGratisScreen.jsx).
  const upcomingReadingSessions = useMemo(
    () => {
      // No cronológico (Premium), as próximas leituras são as dele — com o
      // tamanho de sessão e a divisão da meta (ver resolveActivePlan.js).
      if (readingAltPlan?.type === 'chrono') {
        const active = resolveActivePlanSessions(readingAltPlan, themePlans, planCompletedSet, blocks, sessionsByBlock, planId, null, groupPlans, stepMinutes.reading, planOrder)
        if (active.kind === 'chrono') {
          return orderedPlanSessions({ blocks: active.blocks, sessionsByBlock: active.sessionsByBlock, ...active.queue })
            .filter(e => e.session.type !== 'reflection' && e.session.status !== 'done')
            .slice(0, 12).map(e => e.session)
        }
      }
      return orderedPlanSessions({ blocks, sessionsByBlock, ...fixedQueue })
        .filter(e => e.session.type !== 'reflection' && e.session.status !== 'done')
        .slice(0, 12).map(e => e.session)
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [blocks, sessionsByBlock, fixedQueue, readingAltPlan, themePlans, planCompletedSet, planId, groupPlans, stepMinutes.reading, planWpm, planOrder]
  )
  // Total de capítulos por livro — usado pelo fluxo "onde começar" (28d/28e,
  // Bloco 6) pra saber quantos capítulos tem o livro escolhido, sem
  // depender de estar dentro de buildSession.
  const bookChapterCounts = useMemo(() => computeBookChapterCounts(sessionsByBlock), [sessionsByBlock])

  // ── Retrospectiva do mês (17b) ──
  // Uma vez por sessão de usuário: garante o snapshot do mês e, se o mês
  // anterior tem retrospectiva ainda não mostrada, abre a tela.
  useEffect(() => {
    if (!bootstrapped || !authUser || recapCheckedFor.current === (authUser.email ?? 'guest')) return
    recapCheckedFor.current = authUser.email ?? 'guest'
    let cancelled = false
    ;(async () => {
      const [seconds, hl, notes, chapterReadRows, sessionRows] = await Promise.all([
        getReadingSeconds().catch(() => 0), getHighlights(authUser.email).catch(() => []), getNotes(authUser.email).catch(() => ({})),
        getAllChapterReadRows().catch(() => null), getAllSessions().catch(() => null),
      ])
      const recap = await ensureSnapshotAndGetDueRecap({
        chaptersRead: [...completedSet].filter(k => !k.endsWith(':reflection')).length,
        readingSeconds: seconds,
        // Livro concluído = todos os capítulos lidos (como os selos).
        completedBooks: computeBibleProgress(completedSet).completos,
        completedKeys: [...completedSet],
        chapterReadRows, sessionRows,
        highlights: hl,
        notes,
        dailyRoutine,
        weeklyGoalDays,
      })
      if (!cancelled && recap) { setMonthRecap(recap); goToTab('monthRecap') }
    })().catch(err => console.error('Failed to compute month recap', err))
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bootstrapped, authUser])

  // Sessões "1 capítulo = 1 sessão" (plano Livre), independentes do plano de
  // leitura ativo — usadas só quando a pessoa está navegando livremente
  // pela aba Bíblia (fora do fluxo guiado da Rotina), pra mostrar divisão
  // por capítulo em vez de "Sessão N de X" (ver ReadingBlockView, mode
  // 'browse'). Só depende de completedSet, nunca de planId.
  const { sessionsByBlock: browseSessionsByBlock } = useMemo(() => deriveProgress(completedSet, 'free'), [completedSet])

  // Bootstrap inicial: verifica se já existe uma sessão do Supabase e, se
  // houver, carrega todo o progresso salvo de uma vez (registrando também o
  // acesso de hoje pra sequência de dias seguidos) antes de liberar a tela.
  useEffect(() => {
    let cancelled = false
    async function bootstrap() {
      let user = await getCurrentUser()
      // Conta sem idioma salvo (ex: entrou com Google/Apple) recebe o do
      // aparelho, pra os e-mails do servidor saírem no idioma certo.
      if (user) ensureAccountLanguage().catch(() => {})
      if (cancelled) return
      if (!user && hasStoredSession() && typeof navigator !== 'undefined' && navigator.onLine === false) {
        // Conta salva, mas a sessão venceu e não dá pra renovar sem rede:
        // não é um logout — espera a internet voltar.
        setOfflineAtStart(true)
        setBootstrapped(true)
        return
      }
      if (!user) {
        // Ninguém logado ainda — se o dispositivo também não tem idioma
        // escolhido, tenta detectar pelo IP (Brasil → pt, resto → en) antes
        // de decidir se mostra a tela de escolha manual. Falha silenciosa:
        // sem detecção, cai de volta pra tela de escolha normal.
        if (!getAppLanguage()) {
          const detected = await detectLanguageFromIp()
          if (!cancelled && detected) {
            setAppLanguage(detected)
            setAppLanguageState(detected)
          }
        }
        // Sem sessão real — decisão de produto de 2026-09-07: ninguém lê
        // sem conta, nem quem já tinha um resto de progresso de convidado
        // salvo neste aparelho de antes desta mudança (redesign 1g/etapa 7,
        // encerrado — ver App.jsx no PR que apagou o modo convidado). O
        // render mais abaixo mostra Boas-vindas → Onboarding → Cadastro; o
        // progresso local antigo (se existir) migra pra dentro da conta
        // assim que ela for criada (migrateGuestRow(), sempre "servidor
        // vence" — ver userDataStore.js), sem se perder.
        if (!cancelled) setBootstrapped(true)
        return
      } else {
        // Sessão real encontrada com progresso de convidado ainda por
        // migrar (ex: voltando do redirect de confirmação de email depois
        // de ler como convidado e só então cadastrar) — mesma função que
        // SignupScreen chama no caminho comum. Sem progresso de convidado,
        // não faz nada. migrateGuestRow() sempre faz "servidor vence" —
        // nunca sobrescreve um campo que a conta já tinha, mesmo aqui: este
        // branch roda em QUALQUER carregamento do app com sessão real +
        // resto de convidado no aparelho, não só logo após um cadastro de
        // verdade (não dá pra saber diferenciar isso só pelo momento da
        // chamada) — ver o comentário de migrateGuestRow em
        // userDataStore.js pra a perda de dado real que essa distinção
        // causou numa conta em produção.
        await migrateGuestRow().catch(err => console.error('Failed to migrate guest progress', err))
        // Bloco 2 do redesign — session_seconds/chapters_read (tabelas à
        // parte de user_data) têm sua própria migração de convidado, ver
        // src/backend/guestTableStore.js.
        await migrateGuestExtraTables().catch(err => console.error('Failed to migrate guest extra tables', err))
        clearGuestInviteState()
        // Quem confirma o e-mail pelo link volta por aqui, não por
        // handleAuthenticated — sem isto o lembrete escolhido no
        // onboarding nunca virava inscrição e as respostas ficavam
        // guardadas no aparelho. Sem esperar: subscribeToPush aguarda o
        // service worker.
        clearOnboardingAnswers()
        applyPendingReminder()
      }

      // Aplica plano/ordem de leitura pendentes (salvos no onboarding se a
      // confirmação de email interrompeu o cadastro) ANTES de ler
      // plano/ordem abaixo — senão a leitura corre em paralelo com essa
      // escrita e pode vencer a corrida, mostrando o default por engano
      // mesmo com o valor certo já salvo um instante depois.
      await applyPendingOnboardingChoices(user.email)
      if (cancelled) return

      const [set, userPlanId, userReadingOrder, userWeeklyGoalDays, userWeeklyDays, userStepMinutes, userStepDays, userActiveAltPlan, userThemePlans, userAiStudies, routine, userRoutineModules, userActiveStudyId, userBibleOrderMode, stats, challenges, pendingSocial, myProfile, mySubscription, adminStatus, inviteApplied, groups, acceptedGroupPlans, pendingGroupPlans, userCustomBookOrder, userPlanPosition, myTrial] = await Promise.all([
        getCompletedSet(user.email),
        getSelectedPlanId(user.email),
        getReadingOrder(user.email),
        getWeeklyGoalDays(user.email),
        getWeeklyDays(),
        getStepMinutes(),
        getStepDays(),
        getActiveAltPlan(user.email),
        getThemePlans(user.email),
        getAiStudies(user.email),
        getDailyRoutine(),
        getRoutineModules(user.email),
        getActiveStudyId(user.email),
        getBibleOrderMode(),
        getPrayerStats(user.email),
        getMyActiveChallenges(),
        getPendingSocialCount(),
        getMyProfile(),
        getMySubscription(),
        checkAdminRole(),
        applyPendingInvite(),
      getMyGroups().catch(() => []),
      getMyAcceptedGroupPlans().catch(() => []),
      getMyPendingGroupPlanInvites().catch(() => []),
        getCustomBookOrder(),
        getPlanPosition(),
        // Teste grátis de 3 dias escolhido no fim do onboarding (ver
        // src/billing/trialStore.js): começa aqui, já com a conta.
        applyPendingTrialAndLoad(user).catch(() => null),
      ])
      if (cancelled) return
      // Username de /d/:username salvo antes de existir sessão (ver
      // App.jsx mais abaixo e src/friends/inviteLinkStore.js) — não afeta
      // assinatura, por isso fica fora do Promise.all de cima. Não manda o
      // pedido: abre a folha que pergunta (FriendLinkSheet).
      takePendingFriendLink(user.id)
        .then(link => { if (link && !cancelled) setFriendLink(link) })
        .catch(err => console.error('Failed to read the friend link', err))

      // Se um convite de acesso grátis acabou de ser aplicado, a assinatura
      // buscada acima (em paralelo) já está desatualizada — busca de novo
      // pra os recursos Premium liberarem sozinhos, sem precisar de F5.
      const finalSubscription = inviteApplied ? await getMySubscription() : mySubscription
      if (cancelled) return

      setAuthUser(user)
      setCompletedSet(set)
      setPlanId(userPlanId)
      setReadingOrderState(userReadingOrder)
      setWeeklyGoalDaysState(userWeeklyGoalDays)
      setWeeklyDaysState(userWeeklyDays)
      setStepMinutesState(userStepMinutes)
      setStepDaysState(userStepDays)
      setActiveAltPlanState(userActiveAltPlan)
      setThemePlans(userThemePlans)
      setAiStudies(userAiStudies)
      setActiveBlockId(defaultBlockIdFor(set, userPlanId, userReadingOrder, userStepMinutes.reading))
      setDailyRoutine(routine)
      setRoutineModulesState(userRoutineModules)
      syncGoalWithPlan(userStepDays, userRoutineModules, userWeeklyDays)
      setActiveStudyIdState(userActiveStudyId)
      setBibleOrderModeState(userBibleOrderMode)
      setCustomBookOrderState(userCustomBookOrder)
      setPlanPositionState({ start: userPlanPosition.start, free: userPlanPosition.free })
      setPlanRereadLocal(userPlanPosition.reread ?? [])
      setPrayerStats(stats)
      setActiveChallenges(challenges)
      setPendingSocialCount(pendingSocial)
      setMyAvatarUrl(myProfile?.avatarUrl ?? null)
    setMyGroups(groups ?? [])
      setGroupPlans(acceptedGroupPlans ?? [])
      setPendingGroupPlanInvites(pendingGroupPlans ?? [])
      setSubscription(finalSubscription)
      setTrial(myTrial)
      setAdminRole(adminStatus)
      // Quem só tem o painel de Marketing cai direto nele ao entrar.
      if (adminStatus === 'campaigns') setActiveTab('marketing')
      // Consentimento em dia? Se a política mudou de versão desde o último
      // "aceito", reapresenta antes de liberar o app (LGPD — não basta
      // pegar quem passa pelo login). Falha fechada, com o que o aparelho
      // já confirmou como reserva (ver needsConsentRefresh em consent.js).
      await flushPendingConsents().catch(() => false)
      setPasswordChangeNeeded(await needsPasswordChange().catch(() => false))
      setConsentRefreshNeeded(await needsConsentRefresh(user.id))
      setBootstrapped(true)
    }
    // Sem .catch, qualquer falha (sem rede no PWA instalado, 5xx do
    // Supabase) deixava o splash pra sempre (varredura 2026-10-25). Cai
    // na tela de entrada sem estado parcial — entrar de novo refaz tudo.
    bootstrap().catch(err => {
      console.error('Bootstrap failed', err)
      if (cancelled) return
      setAuthUser(null)
      // Conta salva no aparelho + falha de conexão (sem rede, ou o servidor
      // fora do ar): "Sem conexão" com "Tentar de novo", em vez
      // da tela de entrar, que parecia um logout e também não funciona sem
      // rede.
      if (hasStoredSession() && isConnectionError(err)) setOfflineAtStart(true)
      setBootstrapped(true)
    })
    return () => { cancelled = true }
  }, [])

  // A sessão pode cair sem a pessoa tocar em "Sair": saiu em outra aba deste
  // aparelho, token revogado ou expirado. ("Sair" vale só para o aparelho
  // onde a pessoa tocou — ver logout() em authStore.) Antes nada no App percebia — a tela seguia mostrando a
  // conta e tudo o que a pessoa fazia ia parar no armazenamento de
  // convidado, sumindo ou sendo misturado na próxima conta que entrasse.
  // Agora volta pra tela de entrada. Nunca chama logout() daqui: o signOut
  // emite SIGNED_OUT de novo.
  useEffect(() => {
    return onAuthEvent((event, session) => {
      const current = authUserRef.current
      if (!current) return
      if (event === 'SIGNED_OUT') {
        // Sessão que caiu sozinha: o aparelho para de receber os lembretes
        // da conta que saiu (o Sair de propósito já cancela, com a sessão
        // ainda aberta, e apaga a linha no banco).
        if (!takeIntentionalSignOut()) {
          setSessionEndedNotice(true)
          unsubscribeThisDeviceOnly()
        }
        setTimeout(() => resetSessionStateRef.current?.(), 0)
      } else if (event === 'SIGNED_IN' && session?.user?.id && session.user.id !== current.id) {
        // Outra aba entrou numa conta diferente: o estado em memória é da
        // conta anterior.
        window.location.reload()
      }
    })
  }, [])

  // Mantém o fuso horário guardado da inscrição de push em dia com o do
  // aparelho — assim o lembrete de leitura continua tocando na hora local
  // escolhida (ex: 7h) mesmo depois de a pessoa mudar de fuso, sem precisar
  // reconfigurar. Fire-and-forget, só grava se o fuso mudou (ver
  // syncPushTimezone em src/notifications/pushStore.js).
  useEffect(() => {
    if (!authUser) return
    syncPushTimezone().catch(err => console.error('Failed to sync push timezone', err))
  }, [authUser?.email])

  // Mantém as estatísticas de oração, o indicador de pendência e os
  // desafios ativos em dia ao trocar de aba — evita mostrar conquistas
  // desatualizadas, uma bolinha de pendência que já devia ter sumido, ou
  // deixar de contar progresso de um desafio que outra pessoa do grupo
  // acabou de criar enquanto eu já estava com o app aberto.
  // dailyRoutine NÃO entra aqui de propósito: os três gatilhos que a mudam
  // (toggleSession/toggleChapter, onPrayerCompleted, o toggle da Home) já
  // atualizam o estado local direto via markRoutineStep — uma busca "atrasada"
  // aqui poderia sobrescrever essa atualização otimista com um dado velho.
  useEffect(() => {
    if (!authUser?.email) return
    getPrayerStats(authUser.email).then(setPrayerStats).catch(err => {
      console.error('Failed to refresh prayer stats', err)
    })
    getPendingSocialCount().then(setPendingSocialCount).catch(err => {
      console.error('Failed to refresh pending social indicator', err)
    })
    // getGroupMessagesSummary trata a própria falha (devolve []).
    getGroupMessagesSummary().then(summary => setUnreadMessages(totalUnreadMessages(summary)))
    getMyActiveChallenges().then(setActiveChallenges).catch(err => {
      console.error('Failed to refresh active challenges', err)
    })
  }, [authUser?.email, activeTab])

  // Relê o "último texto lido" do localStorage — ReadingBlockView grava lá
  // enquanto a pessoa lê (localStorage não dispara re-render do App
  // sozinho). Ao voltar pra Home (ou qualquer troca de aba) o card
  // "Continue sua leitura" já reflete onde ela parou. completedSet cobre o
  // caso de marcar um capítulo sem sair da leitura.
  useEffect(() => {
    setLastReadPositionState(getLastReadPosition())
  }, [activeTab, completedSet])

  // Navegação genérica entre abas — ao ir pra Jornada por essa via (menu
  // inferior, header, etc.) sempre reseta pro mapa de blocos (visão geral).
  // Rotina e Comunidade são restritas a assinantes (Comunidade também a
  // maiores de 18) — a Sidebar/BottomNav já escondem o clique, mas essa
  // checagem aqui é a segunda linha de defesa (mesmo espírito de "UI
  // esconde, a fonte da verdade decide" já usado nas policies RLS de
  // group_comments). 'upgrade' nunca é bloqueada — é pra onde a pessoa vai
  // justamente pra resolver o bloqueio.
  function navigateTo(tab) {
    if (tab === 'howToUse') { replayTutorial(); return }
    // "Tempo de leitura de hoje" é uma folha por cima da tela, não uma tela.
    // (Rotas antigas da meta com data: caem em "Meu tempo de leitura".)
    if (tab === 'todayTime' || tab === 'readingGoalDays') tab = 'readingGoal'
    if (disabledTabs.includes(tab) && tab !== 'upgrade') return
    // Ajustar aberto pelo botão dos cabeçalhos: tudo fechado (A1). Só
    // "Mudar meus dias" pede um passo aberto, e ele chama setAdjustOpenStep
    // antes de navegar — por isso o reset fica em goToTab, não aqui.
    // Aba que existe mas exige Premium (Meu Plano, Comunidade pra quem não
    // assina) — o clique leva pra tela de assinar em vez de abrir.
    if (lockedTabs.includes(tab)) { goToTab('upgrade'); return }
    // Sair do modo guiado se a pessoa navegar explicitamente pra fora do
    // fluxo (Oração/Leitura/Reflexão) — ex: tocar em Início ou Comunidade.
    if (guidedFlowRef.current && !['prayer', 'prayerRequests', 'prayerRequestDetail', 'blessing', 'readingChoice', 'physicalReading', 'reflection', 'journey', 'themePlan', 'chronologicalPlan'].includes(tab)) {
      setGuidedFlow(null)
    }
    if (tab === 'journey') setJourneyEntryMode('overview')
    if (tab === 'weeklySummaryNumbers') { openWeeklySummary(); return }
    goToTab(tab)
  }

  // Troca de aba "de baixo nível" — usada por navigateTo (clique explícito
  // em aba/menu) e por toda função interna que pula direto pra uma tela
  // específica (continueToday, openBiblePassage, goToReflectionFrom etc.),
  // pra QUALQUER jeito de trocar de aba empilhar no histórico igual (ver
  // tabHistory acima) — sem isso, "Voltar" só funcionaria depois de cliques
  // no menu, não depois de atalhos como "Continuar sessão".
  function goToTab(tab) {
    if (tab !== 'adjustPlan' && adjustOpenStep) setAdjustOpenStep(null)
    // Parabéns pendente da gamificação (ver pendingCelebration): aparece
    // na volta ao Hoje, fora do fluxo guiado — nunca no meio de uma sessão.
    if (tab === 'home' && pendingCelebrationRef.current && !guidedFlowRef.current) tab = celebrationTab(pendingCelebrationRef.current)
    // Todo caminho para a Reflexão passa por aqui. No fim de um livro ela é a
    // página do livro (mergedBookReflection) — a não ser que a do dia já
    // esteja em andamento, com o relógio correndo.
    const bookReflection = tab === 'reflection' && !reflectionTimerRunning ? sessionRef.current?.bookReflection : null
    if (bookReflection) {
      setActiveBlockId(bookReflection.blockId)
      setJourneyPassage(bookReflection.passage)
      setJourneyEntryMode('reading')
      tab = 'journey'
    }
    if (tab !== activeTab) setTabHistory(prev => [...prev.slice(-19), activeTab])
    setActiveTab(tab)
  }
  goToTabRef.current = goToTab

  // Botão "Voltar" global (AppHeader/Sidebar) — desempilha a última aba
  // visitada e volta pra ela, SEM resetar entryMode/auto-open — mesmo
  // tratamento que themePlan/chronologicalPlan já tinham (voltam pra
  // sessão exata que a pessoa estava, não pro início). Journey tinha um
  // reset forçado pro mapa de blocos aqui antes, que descartava a posição
  // de leitura (ex: "Continuar sessão" → trocar de aba → Voltar caía no
  // mapa geral, não no capítulo que estava lendo) — removido de propósito.
  function goBack() {
    // Pula entradas do histórico cuja tela não existe mais (varredura
    // 2026-10-25): várias saídas zeram o estado que sustenta a tela e só
    // então navegam (ex.: setAiStudyDraft(null) + goToTab — ou
    // routineComplete depois de "Voltar para Hoje"), deixando no histórico
    // uma aba cujo `screens[...]` virou null. Voltar pra ela dava página em
    // branco sem cabeçalho nem barra (navHidden), sem saída a não ser
    // recarregar. Nada mais salvou? Vai pra Home.
    const hist = tabHistoryRef.current
    let i = hist.length - 1
    // Oração, Reflexão e (no Premium) Anotações/Estudos não estão no mapa
    // `screens` — ficam montadas por fora — e não podem ser puladas.
    // Com a leitura de hoje feita, "Onde você vai ler hoje?" também sai do
    // caminho: ela já mostraria o trecho de amanhã como se fosse o de hoje.
    const readingDone = !!dailyRoutine[dateKey()]?.reading
    const gone = tab => (screensRef.current?.[tab] == null && !persistentTabsRef.current.has(tab)) || (readingDone && (tab === 'readingChoice' || tab === 'physicalReading'))
    while (i >= 0 && gone(hist[i])) i--
    const target = i >= 0 ? hist[i] : 'home'
    setTabHistory(i >= 0 ? hist.slice(0, i) : [])
    setActiveTab(target)
  }

  // A seta da leitura de um plano por tema, cronológico ou de grupo: sai do
  // modo guiado e volta para onde a pessoa estava, como na leitura de sempre.
  function leaveReader() {
    exitGuidedRoutine()
    goBack()
  }
  function openChapterRoom(target) { setChapterRoom(target); goToTab('chapterRoom') }

  // "Voltar ao app" (menu do AdminScreen): o painel ocupa a tela inteira e
  // troca a navegação do app pela dele. goBack() sozinho já resolve o caso normal (sempre chega em
  // admin vindo do Perfil, que empilha em tabHistory), mas cai pra 'home'
  // se por algum motivo o histórico estiver vazio — nunca deixa o botão
  // sem fazer nada.
  function exitAdmin() {
    if (tabHistory.length === 0) { goToTab('home'); return }
    goBack()
  }

  // ── Rotina guiada ─────────────────────────────────────────────────────
  // Quanto tempo o passo recém-concluído fica na tela ("concluído!") antes
  // de o app abrir o próximo — respiro pra pessoa perceber a transição.
  const GUIDED_ADVANCE_MS = 2600

  function guidedTabFor(step) {
    if (step === 'prayer') return 'prayer'
    if (step === 'reflection') return 'reflection'
    return null
  }

  // Passos de HOJE, na ordem em que a rotina guiada os encadeia — MESMA
  // conta de MeuPlanoScreen.jsx/HomeScreen.jsx (stepDays por passo). Antes
  // disto, "Começar meu plano" usava um GUIDED_STEPS fixo [oração,leitura,
  // reflexão] que ignorava stepDays e nunca incluía Estudo — discordando
  // do que a própria lista de Meu Plano/Home já mostravam (achado
  // corrigindo o pacote 36-37: o botão "abre o passo da vez" precisa
  // abrir o MESMO passo que a lista aponta como "agora").
  //
  // A substituição leitura→estudo daqui (quando havia activeStudyId) saiu
  // em 2026-09-09: era resquício do modelo antigo de "estudo ativo
  // substitui a leitura", já abandonado pelas trilhas independentes
  // (Meu Plano/HomeScreen.jsx não fazem mais essa troca desde o
  // handoff-app-completo) — só este arquivo ainda fazia, e junto com o
  // mesmo achado dela (toggle desligado não pausava o Estudo de verdade)
  // podia encadear pro passo Estudo mesmo com o toggle dele desligado.
  // Cada passo agora só entra aqui se estiver de fato ligado E agendado
  // pra hoje — leitura e estudo, se os dois estiverem, aparecem os dois,
  // na ordem de STEP_ORDER. Leitura e Estudo são 100% independentes: o
  // único critério é o calendário de CADA passo (Ajustar meu plano) — os
  // dois podem coincidir no mesmo dia sem problema (ver comentário em
  // stepDaysMath.js).
  // No grátis, os passos do dia são os que ele faz no plano (dayStepsFor,
  // passosDoDiaMath.js).
  function todaysGuidedSteps() {
    return dayStepsFor({
      scheduled: scheduledStepsToday(), hasPremium,
      todayRoutine: dailyRoutine[dateKey()], reflectionOpen: activeTab === 'reflection',
    })
  }
  function scheduledStepsToday() {
    const enabled = new Set(routineModules ?? DEFAULT_ROUTINE_MODULES)
    const activeSteps = STEP_ORDER.filter(k => enabled.has(k))
    const todayIdx = (new Date().getDay() + 6) % 7
    const steps = stepDays ? stepsScheduledForWeekday(stepDays, activeSteps, todayIdx) : []
    // Plano terminado: hoje não há leitura a pedir, e o dia fecha com os
    // outros passos (planEndMath.js).
    return modulesFor(steps, session.readingOver)
  }

  // Passo aberto (handoff-meu-plano-47, HANDOFF §3.4/§10): grava
  // `${step}Progress.startedAt` na entrada de hoje na 1ª abertura do passo
  // — é o que faz o botão do Meu Plano dizer "Continuar …" se a pessoa sair
  // no meio. Não mexe em nada de constância (ver dailyRoutineStore.js).
  function markStepOpened(step) {
    if (!authUser) return
    const key = dateKey()
    const today = dailyRoutineRef.current[key] ?? {}
    if (today[step] || today[`${step}Progress`]?.startedAt) return
    const startedAt = new Date().toISOString()
    setDailyRoutine(prev => ({ ...prev, [key]: { ...prev[key], [`${step}Progress`]: { ...(prev[key]?.[`${step}Progress`] ?? {}), startedAt } } }))
    setStepProgress(step, { startedAt }).catch(err => console.error('Failed to persist step progress', err))
  }

  // Relógio de Oração/Reflexão pausou (sair da tela também pausa): guarda
  // os segundos já corridos em `${step}Progress.elapsedSeconds`, pra o
  // cartão do Meu Plano mostrar o que falta. A leitura não passa por aqui:
  // os segundos dela já vão pra session_seconds em lotes (ReadingBlockView).
  // `dayRef`: o dia em que a tela começou — uma sessão que virou a noite não
  // vira tempo já feito no dia seguinte.
  function persistStepElapsed(step, controlsRef, dayRef) {
    if (!authUser || dayRef.current !== dateKey()) return
    const elapsed = Math.round(controlsRef.current?.computeElapsed?.() ?? 0)
    if (elapsed <= 0) return
    const key = dateKey()
    if (dailyRoutineRef.current[key]?.[step]) return
    // Na oração por etapas, também a etapa em que parou (resumeStep). E a
    // hora de início, para quem abriu o passo por fora do plano: sem ela o
    // cartão não desconta o tempo que a tela vai continuar.
    const startedAt = dailyRoutineRef.current[key]?.[`${step}Progress`]?.startedAt ?? new Date().toISOString()
    const patch = { startedAt, elapsedSeconds: elapsed, ...controlsRef.current?.stage }
    setDailyRoutine(prev => ({ ...prev, [key]: { ...prev[key], [`${step}Progress`]: { ...(prev[key]?.[`${step}Progress`] ?? {}), ...patch } } }))
    setStepProgress(step, patch).catch(err => console.error('Failed to persist step elapsed', err))
  }
  const prayerWasRunningRef = useRef(false)
  const reflectionWasRunningRef = useRef(false)
  useEffect(() => {
    if (prayerWasRunningRef.current && !prayerTimerRunning) persistStepElapsed('prayer', prayerTimerControlsRef, prayerDayRef)
    prayerWasRunningRef.current = prayerTimerRunning
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prayerTimerRunning])
  useEffect(() => {
    if (reflectionWasRunningRef.current && !reflectionTimerRunning) persistStepElapsed('reflection', reflectionTimerControlsRef, reflectionDayRef)
    reflectionWasRunningRef.current = reflectionTimerRunning
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reflectionTimerRunning])

  // Iniciar em Meu Plano — encadeia os passos ligados. Com 0 ou 1 passo não
  // há o que encadear: só abre aquele passo (ou nada), sem o "modo guiado".
  function startGuidedRoutine() {
    // Rotina guiada é recurso Premium — sem assinatura, o botão leva pra
    // tela de assinar (a aba Meu Plano já é travada, mas a Home também tem
    // um atalho de "Começar").
    if (!hasPremium) { goToTab('upgrade'); return }
    const steps = todaysGuidedSteps()
    if (steps.length === 0) return
    // Começa no passo ATUAL — o primeiro ainda não feito hoje (redesign 1c:
    // "vai para o passo atual da rotina, não para o início dela"). Se todos
    // já foram feitos, reabre o último.
    const today = dailyRoutine[dateKey()] ?? {}
    let startIdx = steps.findIndex(s => !today[s])
    if (startIdx < 0) startIdx = steps.length - 1
    const openStep = step => { markStepOpened(step); return step === 'reading' ? goToReadingStep() : step === 'study' ? openActiveStudy() : goToTab(step) }
    // Sem passos pra encadear a partir daqui (só sobrou 1) — abre direto,
    // sem o "modo guiado". O Estudo encadeia quando abre no dia do estudo
    // (studyStepChains); senão, abre sem o modo guiado, como antes.
    if (steps.length - startIdx <= 1 || (steps[startIdx] === 'study' && !studyStepChains())) { openStep(steps[startIdx]); return }
    setGuidedFlow({ steps, idx: startIdx })
    openStep(steps[startIdx])
  }

  function exitGuidedRoutine() {
    guidedAdvancingRef.current = false
    setGuidedFlow(null)
  }

  // Próximo passo do modo guiado ainda não feito hoje (o passo atual
  // acabou de ser concluído). Usado por advanceGuided, finishPrayerStep e
  // goToReflectionFrom, para que nenhum leve de volta a um passo já feito.
  function nextUndoneGuidedIdx(gf, todayDone) {
    let nextIdx = gf.idx + 1
    while (nextIdx < gf.steps.length && todayDone?.[gf.steps[nextIdx]]) nextIdx++
    return nextIdx
  }

  // Um passo da rotina guiada foi concluído — agenda (com um respiro de
  // GUIDED_ADVANCE_MS, pra pessoa ver o "concluído") a abertura do próximo
  // passo, ou o fim da rotina. Ignora se o modo guiado não está ativo, se
  // já há uma transição agendada, ou se o passo que terminou não é o passo
  // atual (marcar um capítulo de outro dia também dispara
  // markRoutineStep('reading')). A troca de `idx` só acontece na hora de
  // navegar — assim o banner/aviso de "indo para X" continua visível na
  // tela do passo que acabou durante a espera.
  // `todayDone`: o dia como fica depois do que acabou de ser marcado, quando
  // mais de um passo se fecha junto (finishBookReflection).
  function advanceGuided(fromStep, todayDone = null) {
    const gf = guidedFlowRef.current
    if (!gf || guidedAdvancingRef.current || gf.steps[gf.idx] !== fromStep) return
    guidedAdvancingRef.current = true
    // Pula os passos já feitos hoje (ex.: o estudo feito avulso de manhã):
    // senão o dia do estudo de amanhã abria no mesmo dia.
    const nextIdx = todayDone ? nextUndoneGuidedIdx(gf, todayDone) : nextUndoneGuidedIdx(gf, dailyRoutine[dateKey()])
    // Último passo: o relógio do plano para no toque de "Terminar o dia",
    // não depois da pausa até o Dia concluído.
    if (nextIdx >= gf.steps.length) planClock.pause()
    guidedAdvanceTimerRef.current = setTimeout(() => {
      guidedAdvancingRef.current = false
      guidedAdvanceTimerRef.current = null
      if (guidedFlowRef.current !== gf) return // pessoa saiu do modo guiado nesse meio-tempo
      if (nextIdx >= gf.steps.length) {
        setGuidedFlow(null)
        setRoutineCompleteInfo({ steps: gf.steps, day: dateKey() })
        goToTab('routineComplete')
        return
      }
      const nextStep = gf.steps[nextIdx]
      // Estudo: no dia do estudo (formato novo) o encadeamento continua —
      // a conclusão leva ao fim do dia do estudo, cujo "Continuar meu
      // plano" segue para o próximo passo (continueStudyDayToNextStep).
      // Nos outros formatos não há sinal de conclusão: sai do modo guiado.
      if (nextStep === 'study') {
        if (studyStepChains()) {
          setGuidedFlow({ steps: gf.steps, idx: nextIdx })
          markStepOpened('study')
        } else setGuidedFlow(null)
        openActiveStudy()
        return
      }
      setGuidedFlow({ steps: gf.steps, idx: nextIdx })
      markStepOpened(nextStep)
      if (nextStep === 'reading') goToReadingStep()
      else goToTab(guidedTabFor(nextStep))
    }, GUIDED_ADVANCE_MS)
  }

  // Fim da Oração (pacote 36-37) — diferente dos outros passos, a Oração
  // não encadeia direto pro próximo (advanceGuided, com banner e delay):
  // ela sempre passa pela bênção (36f) primeiro, que tem seus PRÓPRIOS
  // botões pra continuar. Por isso avança o bookkeeping de guidedFlow na
  // hora (sem esperar GUIDED_ADVANCE_MS) e vai direto pra 'blessing' — sem
  // isso o auto-avanço de advanceGuided pularia a bênção e iria direto pro
  // próximo passo, contra o quadro (36b/36c → 36f → 35f/37c).
  // `seconds`: o que a oração durou de verdade, para a bênção dizer.
  function finishPrayerStep(seconds = 0) {
    setLastPrayerSeconds(seconds)
    markRoutineStep('prayer')
    resetStepScreenLater('prayer')
    const gf = guidedFlowRef.current
    if (gf && gf.steps[gf.idx] === 'prayer') {
      // Próximo passo ainda NÃO feito hoje (varredura 2026-10-25) — quem
      // leu antes de orar não pode ser mandado de volta pra Leitura; a
      // Bênção faz a mesma conta (BlessingScreen/nextStepKey). Estudo
      // encerra o modo guiado, igual a advanceGuided (não há sinal de
      // conclusão do Estudo — o fluxo ficaria preso apontando pra ele).
      const nextIdx = nextUndoneGuidedIdx(gf, dailyRoutine[dateKey()])
      const nextStep = gf.steps[nextIdx]
      setGuidedFlow(nextIdx >= gf.steps.length || (nextStep === 'study' && !studyStepChains()) ? null : { steps: gf.steps, idx: nextIdx })
    }
    goToTab('blessing')
  }

  // "Terminar o dia" em 36f, quando a Oração era o último passo de hoje —
  // interino: ainda leva pro fecho antigo (routineComplete) até o Bloco 5
  // desta leva (37c/37d) trazer o fecho de verdade.
  function finishDayFromBlessing() {
    setGuidedFlow(null)
    // `?.length` e não `??` — num dia de folga todaysSteps é [] (não
    // null), e o fecho escrevia "Nenhum passos feitos" (varredura
    // 2026-10-25) pra quem repôs a Oração num dia sem passos.
    setRoutineCompleteInfo({ steps: session.todaysSteps?.length ? session.todaysSteps : ['prayer'], day: dateKey() })
    goToTab('routineComplete')
  }

  function backToPlanFromBlessing() {
    exitGuidedRoutine()
    goToTab('routine')
  }

  // Todos os capítulos da leitura de hoje já concluídos? (usado pra saber
  // se o passo "Leitura" da rotina guiada pode avançar — marcar 1 de 3
  // capítulos não conta.)
  function guidedReadingComplete(set) {
    // Plano por tema com os textos de hoje definidos, ou a parte de hoje do
    // grupo: todos eles lidos.
    const todayKeys = sessionRef.current?.activePlan?.todayKeys
    if (todayKeys?.length) {
      return todayKeys.every(k => {
        const i = k.lastIndexOf(':')
        const [a, b] = k.slice(i + 1).split('-').map(Number)
        for (let ch = a; ch <= b; ch++) if (!set.has(`${k.slice(0, i)}:${ch}`)) return false
        return true
      })
    }
    const ts = sessionRef.current?.todaySession
    if (!ts || ts.needsThemePick || ts.chStart == null) return true
    for (let ch = ts.chStart; ch <= ts.chEnd; ch++) {
      if (!set.has(`${ts.book}:${ch}`)) return false
    }
    return true
  }

  // Link pessoal de amigo (24c, "jesuscorner.app/d/username" — ver
  // src/friends/inviteLinkStore.js) — o app não tem roteamento de verdade
  // (é tudo estado do React), então quem abre /d/:username cai aqui uma vez
  // no carregamento: guarda o username e limpa a URL na hora, ANTES de
  // saber se a pessoa já tem sessão ou não. takePendingFriendLink()
  // (chamada no bootstrap e em handleAuthenticated), assim que existir
  // sessão, descobre de quem é o link e abre a folha que pergunta antes de
  // mandar o pedido (FriendLinkSheet) — cobre tanto quem já estava logado
  // quanto quem precisa criar conta/entrar primeiro.
  useEffect(() => {
    const username = friendUsernameFromPath(window.location.pathname)
    if (!username) return
    window.history.replaceState({}, '', '/')
    savePendingFriendUsername(username)
  }, [])

  // O mesmo convite aberto direto no app de iPhone (link do site ou botão
  // "Abrir no app"): não muda o endereço, chega por um aviso do próprio app.
  // Com a pessoa já dentro da conta, a pergunta abre na hora; sem conta, o
  // nome fica guardado até ela entrar, como acima.
  const [appLinkCount, setAppLinkCount] = useState(0)
  useEffect(() => onAppLink(url => {
    const username = friendUsernameFromUrl(url)
    if (!username) return
    savePendingFriendUsername(username)
    setAppLinkCount(n => n + 1)
  }), [])
  useEffect(() => {
    if (!appLinkCount || !authUser?.id) return
    takePendingFriendLink(authUser.id)
      .then(link => { if (link) setFriendLink(link) })
      .catch(err => console.error('Failed to read the friend link', err))
  }, [appLinkCount, authUser?.id])

  // Depois de voltar do Stripe Checkout (success_url leva pra cá com
  // ?checkout=success) — o webhook grava a assinatura de forma assíncrona,
  // então tenta buscar de novo por até ~2 minutos (1,5 s nas primeiras
  // tentativas, depois a cada 5 s): 6 s não bastavam quando o webhook
  // atrasava, e a pessoa pagava e seguia vendo o paywall. Depende só do id
  // — editar o perfil troca o objeto authUser e cancelava a busca no meio.
  useEffect(() => {
    if (!authUser) return
    const params = new URLSearchParams(window.location.search)
    if (params.get('checkout') !== 'success') return
    window.history.replaceState({}, '', window.location.pathname)
    let cancelled = false
    let attempts = 0
    async function poll() {
      const sub = await getMySubscription()
      if (cancelled) return
      setSubscription(sub)
      attempts += 1
      if (!isPremiumActive(sub) && attempts < 26) setTimeout(poll, attempts < 4 ? 1500 : 5000)
    }
    poll()
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authUser?.id])

  // Origem da conta (site, app da Play, app do iPhone) para o painel do
  // admin — uma vez por abertura, depois da primeira pintura.
  useEffect(() => {
    if (authUser?.id) recordAccountPlatform(authUser.id)
  }, [authUser?.id])
  // …e, com o app na frente, um sinal a cada 2 min: é o "online agora" do painel.
  useAtualizarSozinho(() => recordPresence(authUser?.id), { intervalMs: PRESENCE_INTERVAL_MS, enabled: !!authUser?.id })

  // Gamificação — na primeira abertura depois da atualização, a migração
  // retroativa silenciosa (tudo que a pessoa já tem vira ganho e já
  // visto, sem fila de parabéns; idempotente, marcada por
  // gamification_migrated_at). Nas seguintes, só carrega a linha. Roda
  // depois da primeira pintura (efeito), nunca no caminho do boot.
  useEffect(() => {
    if (!authUser) return
    let cancelled = false
    getGamificationRow().then(async row => {
      // Trilha na montanha: a primeira abertura depois da atualização marca
      // a partida — os pontos contam daqui pra frente.
      if (!row.journey?.startedAt) {
        try { row = { ...row, journey: await ensureJourneyStarted() } } catch (err) { console.error('[trilha] iniciar', err) }
      }
      if (cancelled) return
      if (row.migratedAt) { setGamification(row); return }
      return evaluateGamification({ completedSet: completedSetRef.current, dailyRoutine, weeklyGoalDays, silent: true })
        .then(res => { if (!cancelled) setGamification(res.row) })
    }).catch(err => console.error('[gamificação] carregar/migrar', err))
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authUser])

  // Avaliação das conquistas depois de uma ação que muda o que a pessoa
  // tem (sessão concluída, capítulo marcado) — com um pequeno atraso pra
  // as gravações em paralelo (chapters_read, session_seconds) chegarem
  // antes da leitura, e pra várias marcações seguidas virarem uma
  // avaliação só. O parabéns fica pendente até o momento certo (ver
  // showAfterDayComplete/goToTab).
  function scheduleGamificationCheck() {
    runGamificationCheck()
  }
  // `onDone(celebration)` recebe o parabéns que ficou pendente (ou null).
  function runGamificationCheck(onDone) {
    if (!authUser) { onDone?.(null); return }
    if (gamificationTimerRef.current) clearTimeout(gamificationTimerRef.current)
    gamificationTimerRef.current = setTimeout(() => {
      gamificationTimerRef.current = null
      evaluateGamification({ completedSet: completedSetRef.current, dailyRoutine: dailyRoutineRef.current, weeklyGoalDays })
        .then(res => {
          setGamification(res.row)
          // Parabéns de parada nova só pra quem tem a trilha (Premium); sem
          // marcar como visto, ele aparece quando a pessoa assinar.
          const trailLocked = res.celebration?.kind === 'trilha' && !hasPremiumRef.current
          if (res.celebration && !trailLocked && !pendingCelebrationRef.current) {
            const celebration = { ...res.celebration, data: res }
            pendingCelebrationRef.current = celebration
            setPendingCelebration(celebration)
          }
          onDone?.(pendingCelebrationRef.current)
        })
        .catch(err => { console.error('[gamificação] avaliar', err); onDone?.(null) })
    }, 1500)
  }

  // Leitura livre (handoff-biblia-52 §5): quando marcar o capítulo completa
  // o livro, um bloco ou sobe um degrau, a tela de parabéns entra na hora,
  // no lugar do cartão de capítulo marcado — sem esperar a volta ao Hoje.
  // Devolve uma promessa: true se a tela abriu; false se, feita a
  // avaliação, não havia parabéns a mostrar (aí a leitura mostra o cartão).
  function celebrateGamificationNow() {
    return new Promise(resolve => {
      runGamificationCheck(celebration => {
        if (!celebration) { resolve(false); return }
        goToTab(celebrationTab(celebration))
        resolve(true)
      })
    })
  }

  // Selos (G9/G10, HANDOFF §6): abrir a estante (rolada até um bloco, vindo
  // de G2), abrir o selo de um livro completo, "Ler {Livro} de novo"
  // (abre um rastro de releitura e leva ao capítulo 1) e abrir um livro
  // num capítulo específico ("O próximo selo").
  function openEstante(blockId = null) {
    setEstanteScroll(blockId)
    goToTab('estante')
  }
  function openSelo(nome) {
    setSeloBook(nome)
    goToTab('selo')
  }
  // A Biblioteca aberta já no que a pessoa pediu (as notas de um livro, uma
  // reflexão); o primeiro "voltar" sai dela para a tela de onde veio.
  function openLibraryAt(request) {
    setLibrarySearchRequest({ ...request, fromOutside: true })
    navigateTo('notes')
  }
  function readBookAgain(nome) {
    updateGamification(row => ({ bookSeals: startReread(row.bookSeals, nome, { now: new Date().toISOString() }) }))
      .then(setGamification).catch(err => console.error('[releitura] iniciar', err))
    openBiblePassage(nome, 1)
  }
  function openBookAt(nome, chapter) {
    openBiblePassage(nome, chapter ?? 1)
  }

  // Releitura: cada capítulo aberto na leitura livre de um livro com rastro
  // em andamento entra no rastro; ao completar, o selo ganha um ponto
  // (até três). Não mexe em roda, Leitura nem Livros completos.
  useEffect(() => {
    if (!authUser) return
    return onChapterOpened((book, chapter) => {
      if (!gamificationRef.current?.bookSeals?.[book]?.reread) return
      const total = gamificationBookInfo(book)?.capitulos
      if (!total) return
      updateGamification(row => ({ bookSeals: recordRereadChapter(row.bookSeals, book, chapter, total).seals }))
        .then(setGamification).catch(err => console.error('[releitura] capítulo', err))
    })
  }, [authUser])

  // "Orei" por um pedido de outra pessoa (Súplica ou lista de pedidos, ver
  // pedidos/orei.js) conta na família "Oração pelos outros": reavalia as
  // conquistas, como qualquer outro passo que soma.
  const scheduleGamificationCheckRef = useRef(null)
  scheduleGamificationCheckRef.current = scheduleGamificationCheck
  useEffect(() => {
    if (!authUser) return
    return onOreiPelosOutros(() => scheduleGamificationCheckRef.current?.())
  }, [authUser])

  // "Salvar plano" do Ajustar novo: grava só o que mudou, pelas mesmas
  // gravações que 35c já usava (routine_modules, *_minutes, modos,
  // step_days, reading_clock_prefs) — formato intacto, nenhum campo novo.
  // Acerto da meta semanal ao carregar a conta: contas que mudaram os dias
  // no Ajustar antes de a meta acompanhar (e contas novas que ficaram com
  // seg–sex) passam a usar os dias de leitura escolhidos. Só grava quando
  // está diferente.
  function syncGoalWithPlan(userStepDays, userRoutineModules, userWeeklyDays) {
    if (!userStepDays) return
    const goalDays = goalWeekDays(userStepDays, userRoutineModules, userWeeklyDays)
    if (sameWeekDays(goalDays, userWeeklyDays)) return
    setWeeklyDaysState(goalDays)
    setWeeklyGoalDaysState(countTrue(goalDays))
    persistWeeklyDays(goalDays).catch(err => console.error('Falha ao acertar a meta semanal', err))
  }

  // O lembrete que segue os dias do plano vai junto quando eles mudam.
  function moveReminder(before, after) {
    moveReminderToPlanDays(before, after).catch(err => console.error('Failed to move the reminder', err))
  }
  async function saveAdjustedPlan(saved, draft) {
    if (!authUser) return
    const jobs = []
    const modulesChanged = PLAN_STEP_KEYS.some(k => saved.enabled[k] !== draft.enabled[k])
    if (modulesChanged) {
      const next = PLAN_STEP_KEYS.filter(k => draft.enabled[k])
      setRoutineModulesState(next)
      jobs.push(persistRoutineModules(authUser.email, next))
    }
    const minutesPatch = {}
    for (const k of PLAN_STEP_KEYS) if (saved.minutes[k] !== draft.minutes[k]) minutesPatch[k] = draft.minutes[k]
    if (Object.keys(minutesPatch).length) {
      setStepMinutesState(prev => ({ ...prev, ...minutesPatch }))
      jobs.push(persistStepMinutes(minutesPatch))
    }
    if (saved.prayerMethod !== draft.prayerMethod) persistPrayerMethod(draft.prayerMethod)
    if (saved.reflectionMethod !== draft.reflectionMethod) persistReflectionMethod(draft.reflectionMethod)
    // Oração e Reflexão ficam montadas por fora do mapa de telas e leem
    // método e minutos só ao montar — sem remontar, a mudança só valia
    // depois de concluir o passo ou recarregar o app.
    if (saved.prayerMethod !== draft.prayerMethod || 'prayer' in minutesPatch) setPrayerRunKey(k => k + 1)
    if (saved.reflectionMethod !== draft.reflectionMethod || 'reflection' in minutesPatch) setReflectionRunKey(k => k + 1)
    const daysPatch = {}
    for (const k of PLAN_STEP_KEYS) if (JSON.stringify(saved.stepDays[k]) !== JSON.stringify(draft.stepDays[k])) daysPatch[k] = draft.stepDays[k]
    if (Object.keys(daysPatch).length) {
      setStepDaysState(prev => (prev ? { ...prev, ...daysPatch } : prev))
      jobs.push(persistStepDays(daysPatch))
    }
    // A meta semanal acompanha os dias de leitura (ou de estudo, pra quem
    // só faz estudo) — ver goalWeekDays em weeklyDaysMath.js.
    if (Object.keys(daysPatch).length || modulesChanged) {
      const nextModules = modulesChanged ? PLAN_STEP_KEYS.filter(k => draft.enabled[k]) : routineModules
      const goalDays = goalWeekDays(draft.stepDays, nextModules, weeklyDays)
      if (!sameWeekDays(goalDays, weeklyDays)) {
        setWeeklyDaysState(goalDays)
        setWeeklyGoalDaysState(countTrue(goalDays))
        jobs.push(persistWeeklyDays(goalDays))
      }
    }
    const clockPatch = {}
    for (const c of ['showOnReading', 'warnAtZero', 'askToContinue']) if (saved.clock[c] !== draft.clock[c]) clockPatch[c] = draft.clock[c]
    if (Object.keys(clockPatch).length) jobs.push(persistReadingClockPrefs(clockPatch))
    await Promise.all(jobs)
    if (daysPatch.reading) moveReminder(saved.stepDays.reading, daysPatch.reading)
  }

  // "Meu tempo de leitura" (TempoLeituraScreen.jsx, pedido dela,
  // 2026-12-20): a pessoa escolhe só os minutos de leitura por dia e o app
  // calcula quando a Bíblia termina. Vale no grátis e no Premium.
  async function saveReadingTime({ minutes, readingDays = null }) {
    if (!authUser) return
    // (Lendo com o grupo o tempo é calculado: vem sem `minutes`, e o que a
    // pessoa tinha escolhido fica guardado.)
    if (minutes != null) {
      await persistStepMinutes({ reading: minutes })
      setStepMinutesState(prev => ({ ...prev, reading: minutes }))
    }
    // Quem estava "sem plano" volta a ter o plano da Bíblia — um plano que
    // começa: pergunta sobre os capítulos dele que já estão lidos (fechar a
    // pergunta deixa como está, que é pular).
    if (planId === 'none') {
      const answer = bibleOrderMode === 'free' ? null : await askAlreadyRead(booksOfOrder(bibleOrderMode, customBookOrder))
      if (answer) {
        savePlanReread(answer.reread)
        unmarkAlreadyRead(answer.unmark)
      }
      selectPlan('standard')
    }
    // Os dias da semana de leitura, escolhidos na mesma tela.
    if (Array.isArray(readingDays) && readingDays.some(Boolean)) {
      const nextStepDays = { ...(stepDays ?? await getStepDays()), reading: readingDays }
      setStepDaysState(nextStepDays)
      await persistStepDays({ reading: readingDays })
      moveReminder(stepDays?.reading ?? weeklyDays, readingDays)
      // A meta semanal acompanha os dias de leitura, como no Ajustar.
      const goalDays = goalWeekDays(nextStepDays, routineModules, weeklyDays)
      if (!sameWeekDays(goalDays, weeklyDays)) {
        setWeeklyDaysState(goalDays)
        setWeeklyGoalDaysState(countTrue(goalDays))
        await persistWeeklyDays(goalDays)
      }
    }
  }
  // Os dias de leitura mudaram (Organizar leitura): valem para o app todo.
  // A meta semanal acompanha, como em "Tempo de leitura" e no Ajustar.
  async function recalcGoalForReadingDays(readingDays) {
    if (!authUser || !Array.isArray(readingDays) || !readingDays.some(Boolean)) return
    const nextStepDays = { ...(stepDays ?? {}), reading: readingDays }
    setStepDaysState(prev => (prev ? { ...prev, reading: readingDays } : prev))
    moveReminder(stepDays?.reading ?? weeklyDays, readingDays)
    const goalDays = goalWeekDays(nextStepDays, routineModules, weeklyDays)
    if (!sameWeekDays(goalDays, weeklyDays)) {
      setWeeklyDaysState(goalDays)
      setWeeklyGoalDaysState(countTrue(goalDays))
      await persistWeeklyDays(goalDays)
    }
  }
  // Plano por tema ou de grupo em destaque: o trecho de hoje é dele, não da
  // leitura contínua da Bíblia (o cronológico É a leitura contínua).
  const goalIgnoresPlan = readingAltPlan?.type === 'theme' || readingAltPlan?.type === 'group'
  const readingGoalVersion = accountVersion
  // Quem tinha meta com data (aposentada em 2026-12-20): o tempo por dia
  // que a meta pedia continua valendo como o tempo de leitura da pessoa, e
  // a meta sai da conta. Com o tempo de hoje trocado, vale o dos outros
  // dias. Os dias de leitura continuam os mesmos.
  const convertedGoalRef = useRef(null)
  useEffect(() => {
    if (!authUser?.id || !stepDays || convertedGoalRef.current === authUser.id) return
    convertedGoalRef.current = authUser.id
    let alive = true
    ;(async () => {
      try {
        const goal = await takeLegacyReadingGoal()
        if (!alive) return
        const others = goal ? todayOverride(goal)?.others : null
        const wanted = Number.isFinite(others) && others > 0 ? Math.round(others) : stepMinutes?.reading
        // As telas de tempo vão até 120 min: acima disso (uma meta antiga
        // e curta pedia dias longos), fica 120 e a pessoa é avisada uma vez
        // — antes as telas mostravam 120 e o plano usava outro número.
        const current = Number.isInteger(wanted) && wanted > DAILY_MINUTES_MAX ? DAILY_MINUTES_MAX : wanted
        if (Number.isInteger(current) && current > 0 && current !== stepMinutes?.reading) {
          await persistStepMinutes({ reading: current })
          if (alive) setStepMinutesState(prev => ({ ...prev, reading: current }))
          if (alive && current < wanted) setReadingTimeCappedNotice(true)
        }
        if (goal) await clearLegacyReadingGoal()
      } catch (err) {
        convertedGoalRef.current = null
        console.error('[tempo de leitura] conversão da meta antiga', err)
      }
    })()
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authUser?.id, stepDays])

  function finishCelebration(nextTab = 'home') {
    const done = pendingCelebrationRef.current
    if (done?.kind === 'trilha') {
      markLevelCelebrated(done.level)
        .then(journey => setGamification(g => (g ? { ...g, journey } : g)))
        .catch(err => console.error('[trilha] parabéns visto', err))
    }
    setPendingCelebration(null)
    pendingCelebrationRef.current = null
    goToTab(nextTab)
  }

  // Perfil → "Mostrar meu nível aos amigos".
  function toggleTrailVisibility(show, level) {
    return setShowToFriends(show, level)
      .then(journey => setGamification(g => (g ? { ...g, journey } : g)))
  }

  function markGamificationSeen(ids) {
    markAchievementsSeen(ids).then(setGamification).catch(err => console.error('[gamificação] marcar vistas', err))
  }

  // Botão "Continue sua leitura" da Home/Rotina: abre a sessão onde o
  // plano em destaque está — no plano de sempre e no cronológico, a
  // primeira por ler na fila do plano (ver findPlanSession em
  // bibleOrderMath.js); nos planos por tema e de grupo, a tela deles.
  function continueToday() {
    // Mesmo cálculo da leitura de hoje (resolveActivePlan.js): um estudo
    // que acabou ou sumiu já devolveu a pessoa ao plano da Bíblia, então
    // não abre a tela de um plano que não tem mais o que ler.
    const todayThemePicks = dailyRoutine[dateKey()]?.themePicks
    const active = resolveActivePlanSessions(readingAltPlan, themePlans, planCompletedSet, blocks, sessionsByBlock, planId, todayThemePicks, groupPlans, stepMinutes?.reading, planOrder)
    // "Sem plano" (28d) — não existe "sessão de hoje" pra abrir; manda pra
    // aba Bíblia em modo livre, onde a pessoa lê e marca o que quiser (ver
    // session.hasNoPlan em buildSession).
    if (planId === 'none' && active.kind === 'fixed') {
      goToTab('journey')
      return
    }
    if (active.kind === 'theme') {
      // Sem escolha de hoje ainda — manda pra aba Plano, onde mora o
      // checklist de textos, em vez de abrir a leitura direto (não saberia
      // o que abrir).
      if (active.needsThemePick) {
        goToTab('routine')
        return
      }
      setThemeAutoOpenId(activeAltPlan.planId)
      // Os textos de hoje: os escolhidos à mão ou, com meta, os que a meta
      // separou (active.todayKeys).
      setThemeAutoOpenKeys(active.todayKeys ?? (todayThemePicks?.planId === activeAltPlan.planId ? todayThemePicks.keys : null))
      goToTab('themePlan')
      return
    }
    // Plano terminado: não há trecho por ler; quem quiser ler, lê livre.
    if (active.current.finished && (active.kind === 'fixed' || active.kind === 'chrono')) {
      setJourneyEntryMode('overview')
      goToTab('journey')
      return
    }
    if (active.kind === 'chrono') {
      setChronoAutoOpenMovementId(active.current.block.id)
      setChronoPassage(active.current.session)
      goToTab('chronologicalPlan')
      return
    }
    // Plano do grupo (22d) — sem "sessão de hoje" restrita como o por tema,
    // então abre direto no leitor (GroupPlanReaderScreen.jsx acha sozinho
    // onde a pessoa parou, via completedSet).
    if (active.kind === 'group') {
      setReaderGroupPlan(null)
      goToTab('groupPlanReader')
      return
    }
    const { session: resumeSession, block } = findPlanSession({ blocks, sessionsByBlock, ...fixedQueue })
    openReadingPassage(block.id, resumeSession)
  }

  // "Ir para a leitura" na Bênção (36f, fim da Oração) — mesmo
  // continueToday de sempre, só que marcando forceChapterContextNext
  // primeiro (ver comentário dele acima). Função à parte (em vez de dar
  // um parâmetro novo a continueToday) de propósito: continueToday é
  // passada como referência de função pra vários componentes
  // (`onContinueSession={continueToday}`), incluindo um `onClick`
  // direto (JourneyScreen.jsx) que chamaria com o SyntheticEvent do
  // clique como argumento — dar um parâmetro novo a ela abriria essa
  // brecha; um wrapper sem parâmetro nenhum não tem esse risco.
  function continueSessionFromBlessing() {
    setForceChapterContextNext(true)
    goToReadingStep()
  }

  // "Onde você vai ler hoje?" (pedido dela, 2026-10-25) — toda vez que o
  // PLANO manda pra Leitura (Começar meu plano, encadeamento guiado, "Ir
  // para a leitura" na Bênção, "Continuar meu plano" no fim do Estudo/
  // Reflexão), passa primeiro por ReadingChoiceScreen: ler no app (o
  // continueToday de sempre) ou na Bíblia física (PhysicalReadingScreen —
  // só o que ler e o botão de marcar). Só faz sentido no plano fixo com
  // sessão de leitura de verdade: tema/cronológico/grupo têm seus próprios
  // leitores, "sem plano" não tem sessão de hoje, e reflexão de fim de
  // livro não tem capítulo pra ler fora do app — esses seguem direto.
  // Atalhos de leitura fora do plano ("Continue sua leitura" na Home,
  // reabrir um passo já feito) continuam em continueToday, sem a pergunta.
  function readingChoiceApplies() {
    if (readingAltPlan || planId === 'none') return false
    const ts = sessionRef.current?.todaySession
    return !!ts && !sessionRef.current.planFinished && !ts.needsThemePick && ts.type !== 'reflection' && ts.chStart != null
  }
  function goToReadingStep() {
    if (!readingChoiceApplies()) { continueToday(); return }
    goToTab('readingChoice')
  }
  function chooseReadPhysical() {
    // Contexto do capítulo é coisa do leitor do app — se a pessoa vier da
    // Bênção e escolher a Bíblia física, não deixa a flag armada pra
    // aparecer numa abertura futura qualquer do leitor.
    setForceChapterContextNext(false)
    goToTab('physicalReading')
  }
  // "Marcar como lida" na Bíblia física — mesmo efeito do "Concluir" do
  // leitor: marca todos os capítulos da sessão de hoje (toggleSession →
  // progresso, passo do dia, "último lido", e advanceGuided em modo
  // guiado). lastReadSession é preenchido pra a Reflexão saber
  // qual capítulo foi lido, como quando se lê no app. Fora do modo guiado
  // ninguém encadeia o próximo passo, então volta pra Meu Plano.
  // `upTo`: até qual capítulo a pessoa leu. Antes do fim do trecho, a
  // leitura de hoje fica feita e o plano segue dali.
  function finishPhysicalReading(upTo = null) {
    // A parte de hoje do grupo com mais de um livro: `upTo` é a chave
    // ("Jonas:2") do último capítulo lido; os trechos de antes vão inteiros.
    const parts = sessionRef.current?.todayParts
    if (parts) {
      const all = parts.flatMap(p => p.keys)
      const last = all.includes(upTo) ? upTo : all[all.length - 1]
      const at = parts.findIndex(p => p.keys.includes(last))
      const ch = Number(last.slice(last.lastIndexOf(':') + 1))
      const { blockId, passage } = parts[at]
      const s = ch < passage.chEnd ? passageUpTo(passage, ch) : passage
      for (const p of parts.slice(0, at)) toggleSession(p.passage, true, { plan: true, keepReading: true })
      rememberReadSession({ tab: 'journey', blockId, passage: s, book: s.book, bookEn: s.bookEn, chStart: s.chStart, chEnd: s.chEnd, words: s.words, type: s.type })
      toggleSession(s, true, { plan: true, stop: last !== all[all.length - 1] })
      const flow = guidedFlowRef.current
      if (!(flow && flow.steps[flow.idx] === 'reading')) goToTab('routine')
      return
    }
    const { session: whole, block, finished } = findPlanSession({ blocks, sessionsByBlock, ...fixedQueue })
    if (!whole || finished) return
    const stop = upTo != null && upTo < whole.chEnd
    const s = stop ? passageUpTo(whole, upTo) : whole
    rememberReadSession({ tab: 'journey', blockId: block.id, passage: s, book: s.book, bookEn: s.bookEn, chStart: s.chStart, chEnd: s.chEnd, words: s.words, type: s.type })
    toggleSession(s, true, { plan: true, stop })
    const gf = guidedFlowRef.current
    if (gf && gf.steps[gf.idx] === 'reading') return
    goToTab('routine')
  }

  // A última leitura concluída, com a hora: a Reflexão só fala dela enquanto
  // é a de hoje (ver lastReadChapterInfo).
  function rememberReadSession(descriptor) {
    setLastReadSession({ ...descriptor, day: dateKey(), at: Date.now() })
  }

  // Abre a leitura do plano num trecho: o de hoje (continueToday) ou o que a
  // pessoa acabou de ler ("Voltar à leitura", backToLastReadSession).
  function openReadingPassage(blockId, passage) {
    setActiveBlockId(blockId)
    setJourneyPassage(passage)
    setJourneyEntryMode('reading')
    goToTab('journey')
  }

  // "A reflexão de Êxodo está esperando você" (Meu Plano).
  function openPendingBookReflection({ blockId, passage }) {
    openReadingPassage(blockId, passage)
  }

  // Lendo com o grupo, a parte de hoje passa para outro livro: a leitura já
  // está aberta e só troca de trecho.
  function openTodayPart({ blockId, passage }) {
    setActiveBlockId(blockId)
    setJourneyPassage(passage)
  }

  // Uma passagem citada numa anotação, um trecho marcado ou uma referência
  // da Biblioteca — abre a aba Bíblia em modo livre (browse),
  // já no capítulo certo, sem depender do plano de leitura ativo. Livro+
  // capítulo (não uma sessão do plano) é a única coisa que a anotação de
  // sermão guarda, então usa browseSessionsByBlock (1 sessão = 1 capítulo)
  // em vez de sessionsByBlock. Passa por goToTab (não setActiveTab direto)
  // pra "Voltar" (ver goBack) devolver a pessoa pra onde ela estava — a
  // Biblioteca ou a anotação que estava aberta, por exemplo.
  // `verse` (a Biblioteca: um trecho marcado, uma passagem citada): a
  // leitura abre com aquele versículo em foco; `extra.noteId`, com a nota
  // daquela marcação aberta — o mesmo caminho dos resultados da busca da
  // Bíblia (JourneyScreen.jsx/openChapterFromSearch).
  function openBiblePassage(book, chapter, verse, extra) {
    const block = blocks.find(b => b.books.includes(book))
    if (!block) return
    const targetSession = (browseSessionsByBlock[block.id] ?? []).find(
      s => s.book === book && s.chStart <= chapter && s.chEnd >= chapter
    )
    if (!targetSession) return
    // Vindo de outra tela, a leitura livre abre por cima da aba (não a do
    // plano, que podia ter ficado aberta) e o primeiro "‹" volta para lá.
    if (activeTab !== 'journey') setJourneyEntryMode('overview')
    setBrowseJumpTarget({ blockId: block.id, sessionId: targetSession.id, ...(activeTab !== 'journey' ? { origin: OUTSIDE } : null), ...(extra?.noteKey ? { noteKey: extra.noteKey } : null), ...(verse != null ? { focus: { book, chapter, verse, noteId: extra?.noteId ?? null } } : null) })
    goToTab('journey')
  }

  // "Ler este capítulo" na passagem aberta por cima da leitura
  // (PassageLayer.jsx): chega às folhas por PassageNavContext. Função
  // estável que chama sempre a openBiblePassage mais recente.
  openBiblePassageRef.current = openBiblePassage

  // Abre um LIVRO na aba Bíblia (grade de capítulos, BookChapterScreen),
  // não um capítulo — toque numa fatia da roda (G2) e, nas etapas
  // seguintes da gamificação, selo em andamento/"O próximo selo" (G9).
  // Mesmo mecanismo de browseJumpTarget de openBiblePassage, com
  // `bookName` em vez de blockId/sessionId (ver JourneyScreen.jsx).
  function openBibleBook(book) {
    setBrowseJumpTarget({ bookName: book, ...(activeTab !== 'journey' ? { origin: OUTSIDE } : null) })
    goToTab('journey')
  }

  // A página de anotação (aba `sermonNote`, sem barra de navegação —
  // AnotarScreen.jsx). "Anotar um sermão" (Home) e "Nova" (Biblioteca)
  // abrem sempre uma anotação nova; o lápis flutuante da Bíblia retoma o
  // rascunho em andamento. Fechar a página guarda o rascunho (um rascunho
  // vazio não deixa rastro); só "Finalizar" encerra a anotação.
  function openNewNote(type = 'sermon', details = null) {
    setNoteTarget({ fresh: true, type, details })
    goToTab('sermonNote')
  }
  const openSermonNoteFromHome = () => openNewNote('sermon')
  // "Anotar uma pregação" de dentro da leitura (folha Ferramentas): uma
  // anotação nova que já nasce com o capítulo aberto. Na leitura livre,
  // fechar a anotação volta ao mesmo capítulo, no versículo onde a pessoa
  // estava (a aba Bíblia remonta do zero ao voltar). Na do plano, volta ao
  // mesmo capítulo, posição e relógio (`reading`).
  function startSermonFromReading({ book, bookEn = null, chapter, free = false, reading = null }) {
    readingReturnRef.current = reading
    setNoteTarget({ fresh: true, type: 'sermon', passage: { book, bookEn, chapter }, returnTo: free ? { book, chapter, origin: bibleOriginRef.current } : null })
    goToTab('sermonNote')
  }
  startSermonFromReadingRef.current = startSermonFromReading
  function closeSermonNote() {
    const back = noteTarget?.returnTo
    if (back) {
      const pos = getFreeReadingPosition()
      const verse = pos && pos.book === back.book && pos.chapter === back.chapter && pos.verse > 1 ? pos.verse : null
      const block = blocks.find(b => b.books.includes(back.book))
      const target = block && (browseSessionsByBlock[block.id] ?? []).find(s => s.book === back.book && s.chStart <= back.chapter && s.chEnd >= back.chapter)
      if (target) setBrowseJumpTarget({ origin: back.origin ?? null, ...(verse ? { focus: { book: back.book, chapter: back.chapter, verse, scrollOnly: true } } : { blockId: block.id, sessionId: target.id }) })
    }
    goBack()
  }
  function resumeSermonNote() {
    setNoteTarget({})
    goToTab('sermonNote')
  }
  // Tocar uma anotação na Biblioteca: a já finalizada abre na tela da
  // anotação guardada (N5); um rascunho, direto na página de escrever.
  function editSermonNoteFromLibrary(noteId, { draft = false } = {}) {
    setNoteTarget({ noteId, saved: !draft })
    goToTab('sermonNote')
  }
  // A nota em um versículo fora da leitura: uma nova (pela folha "Nova")
  // ou uma já guardada (tocada na Biblioteca).
  function openVerseNote(highlightId = null) {
    setVerseNoteTarget(highlightId ? { highlightId } : {})
    goToTab('verseNote')
  }

  // A última anotação, tocada no Hoje: abre no mesmo lugar em que a
  // Biblioteca abriria (BibliotecaScreen.jsx, openItem). O que só existe
  // dentro dela (reflexão, frase, pergunta) abre lá, já no item.
  function openNoteFromHome(item) {
    if (item.type === 'pregacao') editSermonNoteFromLibrary(item.id, { draft: item.draft })
    else if (item.type === 'marcacao') openBiblePassage(item.book, item.chapter, item.verses?.[0], item.note ? { noteId: item.id } : undefined)
    else if (item.type === 'nota' && item.id) openVerseNote(item.id)
    else if (item.type === 'nota' && item.book) openBiblePassage(item.book, item.chapter, undefined, { noteKey: item.noteKey })
    else openLibraryAt({ itemKey: item.key })
  }

  // "Começar leitura de hoje" no card do plano por tema ativo (ver
  // PlanScreen.jsx) — grava a escolha do dia e já abre a leitura restrita a
  // só esses textos.
  function openThemePlanToday(planId, keys) {
    chooseThemeTexts(planId, keys)
    setThemeAutoOpenId(planId)
    setThemeAutoOpenKeys(keys)
    goToTab('themePlan')
  }

  // "Adicionar sessões à rotina do dia" logo depois de gerar um plano por
  // tema novo (ver ThemePlanScreen.jsx) — diferente de openThemePlanToday
  // acima, não pula direto pra leitura: torna o plano ativo, grava a
  // escolha de hoje e manda pra aba Rotina, já mostrando o tempo calculado
  // (activePlan.readingMinutes, ver resolveActivePlan.js).
  function addThemePlanToRoutine(planId, keys) {
    selectActivePlan({ type: 'theme', planId })
    chooseThemeTexts(planId, keys)
    goToTab('routine')
  }

  // "Começar a leitura" do plano por tema (ThemePlanScreen.jsx — plano
  // recém-gerado, ainda não ativo). selectActivePlan é idempotente
  // (reselecionar o mesmo plano não tem efeito colateral), então esta MESMA
  // função serve pros dois casos: garante que o plano está ativo e já pula
  // pra leitura, restrita aos textos escolhidos (ver openThemePlanToday).
  function startThemePlanReadingToday(planId, keys) {
    selectActivePlan({ type: 'theme', planId })
    openThemePlanToday(planId, keys)
  }

  // Etapa 10 (22a/22b) — CreateStudyScreen gera o plano (IA ou, no formato
  // Livro, 100% local) mas ainda não salva nada; StudyProposalScreen
  // mostra a proposta e só aqui, na decisão final, o plano vira real.
  function reviewGeneratedStudy(plan) {
    setGeneratedStudyPlan(plan)
    goToTab('studyProposal')
  }

  // "Refazer" (quadro 22b) — pede outra proposta inteira pro MESMO
  // assunto, sem sair da tela de revisão. Só existe pra planos com `scope`
  // (formato Livro não tem assunto pra regenerar — o botão nem aparece
  // nesse caso, ver StudyProposalScreen.jsx).
  // Manda os dias (o servidor recusa sem eles): os que a proposta guardou,
  // ou a duração padrão da tela nova (studyDaysOf, item N8).
  async function refazerGeneratedStudy(currentPlan) {
    const fresh = await generateThemePlan(currentPlan.scope, 'standard', session.lang, studyDaysOf(currentPlan))
    setGeneratedStudyPlan({ ...fresh, format: currentPlan.format })
  }

  // Publica no banco de estudos (migration 0053) quando 26f escolheu
  // 'invited'/'public' — chamado DEPOIS de salvar a cópia pessoal (Salvar
  // p/ depois/Começar), nunca no lugar dela; as duas coisas não se
  // misturam (ver StudyProposalScreen.jsx). Falha aqui não desfaz a cópia
  // pessoal já salva — só loga, pra não travar quem só queria começar a
  // ler por causa de um erro de publicação.
  async function publishStudyIfShared(plan, shareOptions) {
    if (!shareOptions) return
    try {
      await publishStudy({
        title: plan.title,
        overview: plan.overview ?? null,
        format: plan.format ?? 'thematic',
        tags: shareOptions.tags,
        passages: plan.passages,
        visibility: shareOptions.visibility,
        inviteeIds: shareOptions.inviteeIds,
      })
    } catch (err) {
      console.error('Failed to publish study to the bank', err)
    }
  }

  // As passagens que a IA (ou, no formato Livro, o próprio livro escolhido)
  // trouxe podem coincidir com capítulos já lidos antes, fora desse plano
  // — sem desmarcar, o checklist de textos do plano mostraria esses textos
  // como "concluído", travados pra não poderem ser escolhidos de novo,
  // mesmo sendo a primeira vez que a pessoa lê aquele texto DENTRO desse
  // plano. Chamado nos dois pontos em que um plano novo vira real (22b:
  // "Salvar p/ depois" e "Começar").
  function offerUnmarkAlreadyRead(plan) {
    const newTexts = deriveThemeTexts(plan.passages)
    const alreadyReadTexts = newTexts.filter(txt => sessionKeys(txt).some(k => completedSet.has(k)))
    // A pergunta é a folha de confirmação (desenhada junto do Perfil, lá
    // embaixo) — antes era a caixa do navegador.
    if (alreadyReadTexts.length > 0) setUnmarkOffer(alreadyReadTexts)
  }

  // "Salvar p/ depois" (22b) — persiste o plano na lista, mas não o torna
  // ativo. Aparece na lista de planos de ThemePlanScreen pra ativar depois.
  // `shareOptions` (26f, null em 'só eu') publica no banco à parte — ver
  // publishStudyIfShared.
  async function saveStudyForLater(plan, shareOptions) {
    if (!authUser) return
    const updated = await saveThemePlan(authUser.email, plan)
    setThemePlans(updated)
    setGeneratedStudyPlan(null)
    offerUnmarkAlreadyRead(plan)
    await publishStudyIfShared(plan, shareOptions)
    goToTab('routine')
  }

  // "Começar hoje/amanhã" (22b) — salva e ativa de uma vez. `startedToday`
  // decide se pula direto pra leitura (ainda não leu nada hoje) ou só
  // ativa e volta pra Meu Plano (leitura de hoje já em andamento — mesma
  // regra do quadro: "'hoje' aparece se ainda não leu"). `shareOptions`
  // como em saveStudyForLater acima.
  async function startGeneratedStudy(plan, startedToday, shareOptions) {
    if (!authUser) return
    const updated = await saveThemePlan(authUser.email, plan)
    setThemePlans(updated)
    setGeneratedStudyPlan(null)
    offerUnmarkAlreadyRead(plan)
    await publishStudyIfShared(plan, shareOptions)
    const passages = updated.find(p => p.id === plan.id)?.passages ?? plan.passages
    const keys = passages[0] ? [themeTextKey(passages[0])] : []
    if (startedToday) addThemePlanToRoutine(plan.id, keys)
    else startThemePlanReadingToday(plan.id, keys)
  }

  // ── Turno 35, Bloco 4 (35d/35e/35h) ──────────────────────────────────
  // Fluxo NOVO, paralelo ao de cima: em vez de theme_plans/activeAltPlan.
  // theme (sem contagem de dia fixa), salva em ai_studies e ativa via
  // selectActiveStudy — a mesma fonte que "Estudos"/StudiesScreen.jsx já
  // usa e que o "Estudo ativo" (35b, já em produção desde o Bloco 2)
  // espera. Decisão tomada com a autora ao montar este bloco, pra 35b
  // funcionar de verdade pra um estudo criado por 35d, sem misturar com o
  // fluxo antigo de plano por tema (que CreateStudyScreen.jsx/
  // ThemePlanScreen.jsx continuam servindo do jeito de sempre).
  const [aiStudyDraft, setAiStudyDraft] = useState(null) // { ...plan, mode: 'generate'|'preview', publicToBank }
  // Trava de corrida (varredura geral, 2026-09-19) — handleGeneratePersonalStudy/
  // handleRefazeAiStudyDraft/handleSwapAiStudyDay chamam a IA e escrevem
  // direto em aiStudyDraft quando a resposta chega, sem checar se ainda é
  // a geração que a pessoa está esperando. Sequência real: gera com o
  // tema A numa rede lenta, volta, gera com o tema B (rápido, resolve
  // primeiro, aprova, aiStudyDraft já virou outra coisa) — quando a
  // resposta abandonada de A finalmente chega, ela reaparecia por cima do
  // que estiver ali agora. Cada chamada tira um número aqui ANTES de
  // chamar a IA; só aplica o resultado se ainda for o número mais recente
  // quando a resposta voltar.
  const aiStudyGenerationRef = useRef(0)
  // A tela de espera "Montando seu estudo" ({ cancel }) ou null.
  const [studyBuilding, setStudyBuilding] = useState(null)
  // As linhas de study_drafts (migração 0132): o estudo que o servidor
  // ainda monta, a proposta que espera a decisão ou a que não deu certo.
  // É o que traz de volta um estudo quando o app fechou no meio.
  const [studyDrafts, setStudyDrafts] = useState([])
  const waitingStudy = studyBuilding ? null : pickWaitingStudy(studyDrafts, Date.now(), activeTab === 'studyProposalNew' ? aiStudyDraft?.draftId : null)
  const waitingStudyState = waitingStudy?.state ?? null
  const studyUserId = authUser?.id ?? null
  useEffect(() => {
    if (!studyUserId || !entitlement.hasAI) { setStudyDrafts([]); return }
    let alive = true
    const load = () => {
      if (document.visibilityState !== 'visible') return
      listStudyDrafts().then(rows => { if (alive) setStudyDrafts(rows) }).catch(() => {})
    }
    load()
    document.addEventListener('visibilitychange', load)
    const timer = waitingStudyState === 'building' ? setInterval(load, 8000) : null
    return () => { alive = false; document.removeEventListener('visibilitychange', load); if (timer) clearInterval(timer) }
  }, [studyUserId, entitlement.hasAI, waitingStudyState, studyBuilding, activeTab === 'studyProposalNew'])
  async function dropStudyDraft(id) {
    if (!id) return
    setStudyDrafts(rows => rows.filter(r => r.id !== id))
    await discardStudyDraft(id).catch(err => console.error('Failed to discard study draft', err))
  }
  function openWaitingStudy(waiting) {
    if (waiting.state === 'ready') {
      aiStudyGenerationRef.current++
      setAiStudyDraft(proposalFromDraft(waiting.row))
      goToTab('studyProposalNew')
      return
    }
    dropStudyDraft(waiting.id)
    navigateTo('createAiStudy')
  }
  // Tutorial de primeiro uso (src/tutorial/tutorialMath.js): passeio pelo
  // Hoje, primeira leitura guiada, lista "Primeiros passos", dicas de
  // tela e o convite do lembrete. Estado por aparelho.
  const [tutorial, setTutorialState] = useState(readTutorial)
  const [reminderSheetOpen, setReminderSheetOpen] = useState(false)
  function updateTutorial(fn) {
    setTutorialState(prev => {
      const next = fn(prev)
      if (next !== prev) writeTutorial(next)
      return next
    })
  }
  const hasAuthUser = !!authUser
  // Abrir a tela da tarefa já conta o item da lista.
  useEffect(() => {
    const item = TAB_TO_ITEM[activeTab]
    // "Abrir a Bíblia" é a tela dos livros, não a leitura do dia.
    if (item === 'bible' && journeyEntryMode === 'reading') return
    if (item && hasAuthUser) updateTutorial(st => withItemDone(st, item))
  }, [activeTab, hasAuthUser, journeyEntryMode])
  const hasReadSomething = completedSet.size > 0
  useEffect(() => {
    if (hasReadSomething && hasAuthUser) updateTutorial(st => withItemDone(st, 'read'))
  }, [hasReadSomething, hasAuthUser, tutorial.active])
  // O convite do lembrete: uma vez, na volta ao Hoje depois da 1ª leitura.
  const askReminderNow = hasAuthUser && activeTab === 'home' && tutorial.tour === 'done' && !pendingCelebration && shouldAskReminder(tutorial)
  useEffect(() => {
    if (!askReminderNow) return
    setReminderSheetOpen(true)
    updateTutorial(st => ({ ...st, reminderAsked: true }))
  }, [askReminderNow])
  async function chooseTutorialReminder({ hour, minute }) {
    if (!(await requestReminderPermission())) return false
    const days = reminderDaysFrom(Array.isArray(stepDays?.reading) ? stepDays.reading : weeklyDays)
    await subscribeToPush({ hour, minute, days })
    updateTutorial(st => withItemDone(st, 'reminder'))
    setReminderSheetOpen(false)
    return true
  }
  // "Como usar o app" (Perfil): recomeça o tutorial inteiro.
  function replayTutorial() {
    setTutorialState(startTutorial())
    setProfileOpen(false)
    goToTab('home')
  }
  function handleChecklistItem(id) {
    if (id === 'read') continueToday()
    else if (id === 'time') navigateTo('readingGoal')
    else if (id === 'reminder') setReminderSheetOpen(true)
    else if (id === 'plan') navigateTo('routine')
    else if (id === 'bible') navigateTo('journey')
  }
  // Turno 41, Bloco 3 — o dia que ACABOU de ser concluído em 41d (por
  // enquanto 'studyDay' sempre mostra o dia ATUAL, que já avançou pro
  // seguinte no instante em que 41e precisa mostrar o que a pessoa
  // acabou de fazer — guardado à parte só durante a transição).
  const [justCompletedStudyDay, setJustCompletedStudyDay] = useState(null) // { studyId, dayId }
  // Um estudo concluído (ou parado) aberto por dentro, e o dia já feito
  // aberto em leitura — `studyReview`/`studyDayRead` em `screens`.
  const [reviewStudyId, setReviewStudyId] = useState(null)
  const [readStudyDay, setReadStudyDay] = useState(null) // { studyId, dayIndex }
  // 41g "A partir de amanhã" — os dias que voltaram a ser leitura
  // contínua (só existe quando finalizeCompletedStudy decidiu devolver).
  const [returnedStudyDays, setReturnedStudyDays] = useState(null)

  async function handleGeneratePersonalStudy({ scope, format, days, publicToBank, plan }) {
    // Tira o número ANTES de qualquer ramo (mesmo o síncrono, sem IA) —
    // invalida uma geração anterior ainda em voo, pra ela não sobrescrever
    // este resultado quando (se) chegar depois (ver aiStudyGenerationRef).
    const myGeneration = ++aiStudyGenerationRef.current
    if (plan) {
      // Formato Livro — já montado 100% local (buildBookPlan), sem IA.
      // buildBookPlan devolve passages "crus" (só book/chStart/chEnd/words,
      // sem título/minutos) — precisa do mesmo deriveThemeTexts que
      // qualquer outro plano por tema usa pra virar o formato que 35e
      // espera (title/passage/minutes/id por dia).
      setAiStudyDraft({ ...plan, format, scope: null, days: plan.passages.length, publicToBank: false, mode: 'generate', passages: deriveThemeTexts(plan.passages) })
      goToTab('studyProposalNew')
      return
    }
    const fresh = await buildStudyWaiting({ scope, format, days, publicToBank })
    if (!fresh || aiStudyGenerationRef.current !== myGeneration) return // cancelada, ou abandonada por uma geração mais nova
    setAiStudyDraft({ ...fresh, format, publicToBank, mode: 'generate' })
    goToTab('studyProposalNew')
  }

  // Monta o estudo com a tela de espera por cima. A IA leva de meio minuto a
  // alguns minutos: a pessoa vê uma tela que diz isso (pedido dela,
  // 2026-12-20), com "Cancelar". Um erro fecha a espera e volta pra tela de
  // onde veio, que mostra o aviso. "Cancelar" avisa o servidor, que para e
  // não conta a vaga do mês. Bloquear o celular ou perder a internet não
  // perde o estudo: ele fica em study_drafts (migração 0132).
  // Devolve o plano, com `draftId`, ou null se a pessoa cancelou.
  async function buildStudyWaiting({ scope, format, days, publicToBank }) {
    const abort = new AbortController()
    const draftId = crypto.randomUUID()
    let cancel
    const cancelled = new Promise(resolve => { cancel = () => { abort.abort(); resolve(STUDY_BUILD_CANCELLED) } })
    setStudyBuilding({ cancel })
    try {
      const fresh = await Promise.race([
        generateThemePlan(scope, 'standard', session.lang, days, { signal: abort.signal, draft: { id: draftId, format, publicToBank } }),
        cancelled,
      ])
      if (fresh === STUDY_BUILD_CANCELLED) { aiStudyGenerationRef.current++; return null }
      return { ...fresh, draftId }
    } catch (err) {
      // A falha já aparece na tela: não precisa do aviso no Hoje.
      if (err.message !== 'study_still_building') dropStudyDraft(draftId)
      throw err
    } finally {
      setStudyBuilding(null)
    }
  }

  // "Montar estudo de N dias" (39l, Bloco 6 do pacote 39) — chama o MESMO
  // caminho de cima (handleGeneratePersonalStudy), com o `scope` sendo a
  // descrição do tema em texto livre (aiScope/aiScopeEn, ver
  // src/bible/themes.js), exatamente como CreateAiStudyScreen.jsx manda o
  // texto que a pessoa digitou. A IA escolhe/distribui as passagens de
  // novo a partir desse assunto — não é garantido que sejam os MESMOS
  // trechos listados em ThemeAsStudyScreen.jsx (é o comportamento real de
  // "chama o mesmo gerador de 35d", não uma cópia direta da lista). Nada
  // entra no plano até a aprovação em 35e, como qualquer outro estudo por
  // IA.
  function buildThemeStudy(theme, days) {
    const scope = session.lang === 'en' ? (theme.aiScopeEn ?? theme.aiScope) : theme.aiScope
    return handleGeneratePersonalStudy({ scope, format: 'thematic', days, publicToBank: false })
  }

  async function handleRefazeAiStudyDraft() {
    if (!aiStudyDraft?.scope) return
    const myGeneration = ++aiStudyGenerationRef.current
    const { scope, days, format, publicToBank, draftId: oldDraftId } = aiStudyDraft
    const fresh = await buildStudyWaiting({ scope, format, days, publicToBank })
    if (!fresh || aiStudyGenerationRef.current !== myGeneration) return
    setAiStudyDraft(prev => ({ ...prev, ...fresh }))
    dropStudyDraft(oldDraftId)
  }

  async function handleSwapAiStudyDay(index) {
    if (!aiStudyDraft?.scope) return
    const others = aiStudyDraft.passages.filter((_, i) => i !== index)
    const myGeneration = ++aiStudyGenerationRef.current
    const replacement = await regenerateThemePassage(aiStudyDraft.scope, others, 'standard', session.lang)
    if (aiStudyGenerationRef.current !== myGeneration) return
    // Mantém o MESMO id (dia) do trecho trocado — api/regenerate-theme-
    // passage.js não sabe qual posição está sendo substituída, então não
    // devolve um id; sem isso, o progresso desse dia (studies_completed,
    // studyId:sessionId) ficaria com uma chave quebrada assim que o estudo
    // virasse ativo.
    const next = { ...aiStudyDraft, passages: aiStudyDraft.passages.map((p, i) => (i === index ? { ...replacement, id: p.id } : p)) }
    setAiStudyDraft(next)
    if (next.draftId) saveStudyDraftPlan(next.draftId, planForDraft(next)).catch(() => {})
  }

  // "Descartar proposta": some daqui e do servidor.
  async function handleDiscardAiStudyDraft() {
    const id = aiStudyDraft?.draftId
    if (id) await discardStudyDraft(id)
    setStudyDrafts(rows => rows.filter(r => r.id !== id))
    goBack()
    setAiStudyDraft(null)
  }

  // Publica no banco (migration 0053) — mesmo mecanismo de sempre
  // (publicStudiesStore.js), só chamado quando o toggle de 35d estava
  // ligado. Falha aqui não desfaz a cópia pessoal já salva, só loga (mesmo
  // espírito de publishStudyIfShared acima).
  async function publishAiStudyIfRequested(draft) {
    if (!draft.publicToBank) return
    try {
      await publishStudy({ title: draft.title, overview: draft.overview ?? null, format: draft.format ?? 'thematic', tags: [], passages: draft.passages, visibility: 'public' })
    } catch (err) {
      console.error('Failed to publish AI study to the bank', err)
    }
  }

  async function saveAiStudyDraftAsPersonalCopy(draft) {
    const id = draft.id ?? `ai-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    // `origin: 'created'` (turno 41, Bloco 2) — este é o caminho de CRIAR
    // de verdade (35d, texto livre → IA), o único que consome a cota
    // mensal (ver studyQuota em estudosStore.js e o cartão de limite em
    // CreateAiStudyScreen.jsx).
    const study = { id, title: draft.title, overview: draft.overview ?? null, scope: draft.scope ?? null, format: draft.format ?? 'thematic', createdAt: draft.createdAt ?? new Date().toISOString(), sessions: draft.passages, origin: 'created' }
    const updated = await saveAiStudy(authUser.email, study)
    setAiStudies(updated)
    return updated.find(s => s.id === id) ?? study
  }

  async function handleSaveAiStudyForLater() {
    if (!authUser || !aiStudyDraft) return
    await saveAiStudyDraftAsPersonalCopy(aiStudyDraft)
    await publishAiStudyIfRequested(aiStudyDraft)
    dropStudyDraft(aiStudyDraft.draftId)
    setAiStudyDraft(null)
    goToTab('addStudy')
  }

  async function handleStartAiStudy() {
    if (!authUser || !aiStudyDraft) return
    const saved = await saveAiStudyDraftAsPersonalCopy(aiStudyDraft)
    await publishAiStudyIfRequested(aiStudyDraft)
    await selectActiveStudy(saved.id)
    dropStudyDraft(aiStudyDraft.draftId)
    setAiStudyDraft(null)
    // "Começar agora"/"Começar amanhã" (41c) — bug real (2026-09-09,
    // reportado por ela): antes só ia pra Meu Plano ("entra no plano",
    // README) sem realmente abrir o dia 1, pré-datando 41d, que não
    // existia ainda. Agora abre 41d de verdade — `saved` (não
    // `aiStudies`/openActiveStudy) porque o estado ainda não assentou
    // nesta mesma função (ver comentário de goToStudyOrFallback).
    goToStudyOrFallback(saved)
  }

  // Prévia de um cartão de 35h (Jesus Corner/grupo/banco público/salvos) —
  // mesma tela de 35e, sem Refazer/trocar dia (sem `scope` pra regenerar
  // nada) e com "Começar" só. `study.sourceStudyId`/`isPublicBank` (banco
  // público) alimentam recordStudyUse ao adotar.
  function handleOpenStudyPreview(study) {
    setAiStudyDraft({ ...study, mode: 'preview' })
    goToTab('studyProposalNew')
  }

  // Um estudo sugerido no grupo da igreja: a mesma prévia. Voltar cai no
  // grupo, na parte de onde a pessoa veio.
  function openGroupStudy(groupId, study, view = 'studies') {
    setGroupsEntryTarget({ type: 'group', groupId, view })
    handleOpenStudyPreview(groupStudyPreview(study, groupId))
  }

  // Um estudo tocado na Biblioteca (cartão Estudos ou busca) abre ele
  // mesmo, não a lista (item N15) — destino em libraryStudyDestination,
  // os mesmos caminhos da tela Estudos. Relê as listas na hora (a busca
  // inclui os indutivos, que o App não guarda em estado).
  async function openLibraryStudy(studyId) {
    const [ai, inductive] = await Promise.all([
      getAiStudies(authUser?.email).catch(() => aiStudies),
      getInductiveStudies(authUser?.email).catch(() => []),
    ])
    const dest = libraryStudyDestination(studyId, { activeStudyId, ai, inductive, catalog: STUDIES })
    if (dest.kind === 'detail') { setAiStudies(ai); navigateTo('studyDetail') }
    else if (dest.kind === 'review') { setAiStudies(ai); setReviewStudyId(dest.id); navigateTo('studyReview') }
    else if (dest.kind === 'legacy') { setLibraryOpenStudyId(dest.id); navigateTo('studies') }
    else if (dest.kind === 'preview') handleOpenStudyPreview(dest.draft)
    else navigateTo('addStudy')
  }

  function openStudyDayRead(studyId, dayIndex) {
    setReadStudyDay({ studyId, dayIndex })
    goToTab('studyDayRead')
  }

  async function handleStartPreviewStudy() {
    if (aiStudyDraft) await startStudyFrom(aiStudyDraft)
  }

  // "Fazer de novo"/"Continuar o estudo" no estudo aberto por dentro: o
  // mesmo caminho da prévia, com a cópia da própria pessoa.
  async function startStudyFrom(draft) {
    if (!authUser) return
    // Estudo do grupo da igreja: conta que a pessoa começou (só o número
    // aparece no grupo). Falhar aqui não impede de começar.
    if (draft.groupStudyId) {
      setGroupsEntryTarget(null)
      startGroupStudy(draft.groupStudyId).catch(err => console.error('Failed to record group study start', err))
    }
    // Já existe uma cópia em andamento deste estudo (adotado antes, aberto
    // de novo pelo cartão de origem): só ativa e abre. Regravar substituía
    // as sessões pelas do cartão — sem os dias concluídos, sem as notas —
    // e o progresso voltava ao dia 1. Estudo terminado segue recomeçando,
    // a partir da cópia dela (startingSessions guarda o que ela escreveu).
    let existing = null
    if (draft.sourceStudyId) {
      const current = await getAiStudies(authUser.email)
      existing = current.find(s => s.id === draft.sourceStudyId) ?? null
      if (existing?.sessions?.length && !studyFinished(existing)) {
        setAiStudies(current)
        await selectActiveStudy(existing.id)
        setAiStudyDraft(null)
        goToStudyOrFallback(existing)
        return
      }
    }
    // Reusa o id de origem (Jesus Corner/grupo/salvos) em vez de gerar um
    // novo — pra "Salvos" isso significa só ativar o que já existia, sem
    // duplicar; pra Jesus Corner/grupo/banco público, cada conta guarda a
    // própria cópia em ai_studies (arrays por usuário), então reusar o
    // mesmo id não colide com o de mais ninguém.
    const id = draft.sourceStudyId ?? `ai-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    // `createdAt` preserva o original quando já existe (reabrir/recomeçar
    // um "Salvo" não é um evento novo — achado corrigindo a cota do Bloco
    // 2: antes esta linha SEMPRE carimbava agora, então só reabrir um
    // estudo salvo bastava pra "criar" de novo contra a cota). `origin`
    // (idem) — Jesus Corner/grupo/banco público/salvos NUNCA consomem
    // cota (regra 4 §3); só o "Salvos" reabre o próprio 'created' de
    // quando foi gerado a primeira vez (draft.origin já vem certo
    // dos cartões de 41a/41i, ver onOpenPreview).
    const study = { id, title: draft.title, overview: draft.overview ?? null, format: draft.format ?? 'thematic', scope: draft.scope ?? existing?.scope ?? null, createdAt: existing?.createdAt ?? draft.createdAt ?? new Date().toISOString(), sessions: startingSessions(draft.sessions, existing), origin: existing?.origin ?? draft.origin ?? 'created' }
    const updated = await saveAiStudy(authUser.email, study)
    setAiStudies(updated)
    const saved = updated.find(s => s.id === id) ?? study
    if (draft.fromPublicBank && draft.sourceStudyId) {
      recordStudyUse(draft.sourceStudyId).catch(err => console.error('Failed to record study use', err))
    }
    await selectActiveStudy(saved.id)
    setAiStudyDraft(null)
    goToStudyOrFallback(saved) // mesmo motivo de handleStartAiStudy acima
  }

  // "Aceitar"/"Recusar" um convite de plano do grupo (banner em
  // GroupsScreen.jsx) — aceitar troca a leitura de hoje pro plano do grupo
  // (mesmo mecanismo de ativar qualquer plano alternativo, ver
  // selectActivePlan); recusar só grava a resposta, nada muda pra pessoa.
  async function respondToGroupPlanInvite(planId, accept) {
    await respondToGroupReadingPlan(planId, accept)
    if (accept) selectActivePlan({ type: 'group', planId })
    refreshSocialState()
  }

  // Tocar numa sessão da lista "Sessões do plano" (PlanScreen.jsx) quando o
  // plano ativo é o cronológico — mesma ideia de openReadingPassage acima,
  // só que abrindo o movimento certo em ChronologicalPlanScreen em vez do
  // mapa de blocos de sempre.
  function openChronoSession(movementId, passage = null) {
    setChronoAutoOpenMovementId(movementId)
    setChronoPassage(passage)
    goToTab('chronologicalPlan')
  }

  // "Concluir"/"Finalizar por aqui" numa sessão de leitura (ver
  // ReadingBlockView.jsx/onGoToReflection, chamado por JourneyScreen/
  // ThemePlanScreen/ChronologicalPlanScreen/GroupPlanReaderScreen/
  // BookChapterScreen — todos só encapam ReadingBlockView, então este é o
  // ÚNICO ponto de saída da leitura) — guarda COMO voltar exatamente pra
  // essa sessão (ver backToLastReadSession) e abre 37e (pacote 36-37,
  // ReadingSummaryScreen) ANTES da Reflexão, não mais direto nela. Mesmo
  // padrão arquitetural de 36f (Oração também passa por uma tela de
  // transição própria antes do próximo passo, em vez de pular direto).
  // Marcar via checkbox solto (toggleChapter/toggleSession, sem passar por
  // "Concluir") continua indo direto — o handoff só pede 37e nesses dois
  // gatilhos específicos.
  function goToReflectionFrom(descriptor) {
    rememberReadSession(descriptor)
    // Modo guiado (varredura 2026-10-25): "Concluir" acabou de marcar a
    // sessão (toggleSession → advanceGuided), que agendou abrir a Reflexão
    // em GUIDED_ADVANCE_MS — e arrancava a pessoa de 37e no meio do resumo.
    // Aqui a transição é a própria 37e, então cancela o timer e avança o
    // bookkeeping na hora (mesma ideia de finishPrayerStep com a Bênção);
    // "Começar a reflexão" leva pra Reflexão já no passo certo. Se a
    // Leitura era o último passo, o modo guiado só termina — a Reflexão
    // extra que 37e oferece segue fora do fluxo, como sempre foi.
    // Também sem timer pendente: quem escolheu "Continuar lendo" segurou o
    // avanço (toggleSession com keepReading) e conclui depois por aqui.
    const gf = guidedFlowRef.current
    if (gf && gf.steps[gf.idx] === 'reading' && (guidedAdvancingRef.current || dailyRoutine[dateKey()]?.reading || guidedReadingComplete(completedSetRef.current))) {
      clearTimeout(guidedAdvanceTimerRef.current)
      guidedAdvanceTimerRef.current = null
      guidedAdvancingRef.current = false
      // Estudo em seguida: segue no modo guiado quando o dia do estudo
      // avisa a conclusão (studyStepChains) — 37e oferece "Começar o
      // estudo" no lugar de "Começar a reflexão".
      const nextIdx = nextUndoneGuidedIdx(gf, dailyRoutine[dateKey()])
      setGuidedFlow(nextIdx >= gf.steps.length || (gf.steps[nextIdx] === 'study' && !studyStepChains()) ? null : { steps: gf.steps, idx: nextIdx })
    }
    goToTab('readingSummary')
  }

  // Dia concluído com os passos já feitos hoje.
  function openDayComplete() {
    planClock.pause()
    setGuidedFlow(null)
    const doneSteps = (session.todaysSteps ?? []).filter(k => session.todayRoutine?.[k])
    setRoutineCompleteInfo({ steps: doneSteps.length ? doneSteps : ['reading'], day: dateKey() })
    goToTab('routineComplete')
  }

  // Os botões de 37e (afterReadingPath, passosDoDiaMath.js): o próximo passo
  // de hoje, terminar o dia ou voltar ao Hoje. No modo guiado, o próximo
  // passo já é o da vez (ver goToReflectionFrom).
  function leaveReadingSummary(to) {
    if (to === 'finish') { openDayComplete(); return }
    if (to === 'home') {
      exitGuidedRoutine()
      goToTab('home')
      // O dia fica para depois: Voltar não traz esta tela de volta.
      setTabHistory([])
      return
    }
    if (to !== 'reflection') markStepOpened(to)
    if (to === 'study') openActiveStudy()
    else goToTab(guidedTabFor(to))
  }

  // Botão "Voltar à sessão de leitura" na Reflexão — reabre a sessão que
  // ficou guardada em lastReadSession, reaproveitando os MESMOS mecanismos
  // de "abrir sessão específica" que já existem pra cada superfície de
  // leitura, exceto no caso do plano por tema: openThemePlanToday chama
  // chooseThemeTexts de novo, o que RESTRINGIRIA a escolha de hoje só a
  // esse texto — se a pessoa tinha escolhido vários textos pra hoje e leu
  // só um antes de refletir, isso apagaria os outros da escolha do dia. Só
  // reabre a tela no texto certo, sem tocar na escolha já salva.
  function backToLastReadSession() {
    if (!lastReadSession) return
    const d = lastReadSession
    const fromSummary = activeTab === 'readingSummary'
    if (d.tab === 'journey') openReadingPassage(d.blockId, d.passage)
    else if (d.tab === 'themePlan') {
      setThemeAutoOpenId(d.planId)
      setThemeAutoOpenKeys(d.keys)
      goToTab('themePlan')
    }
    else if (d.tab === 'chronologicalPlan') openChronoSession(d.movementId, d.passage)
    else if (d.tab === 'groupPlanReader') { setReaderGroupPlan(null); goToTab('groupPlanReader') }
    if (fromSummary) setTabHistory(prev => historyBackToReading(prev, d.tab))
  }

  // Rebusca a assinatura e atualiza o estado — usado depois de resgatar um
  // convite de acesso grátis ou fechar uma compra (ver UpgradeScreen.jsx),
  // pra liberar os recursos Premium sozinho, sem precisar de F5.
  async function refreshSubscription() {
    const sub = await getMySubscription()
    setSubscription(sub)
  }

  // Chamado pelo botão final do onboarding (15e, OnboardingFlow) — grava as
  // respostas na linha local de convidado (setSelectedPlanId e cia. escrevem
  // nela em vez do backend real, ver userDataStore.js, enquanto não existe
  // sessão) e manda pro cadastro (SignupScreen) em vez de liberar a leitura
  // direto. Decisão de produto de 2026-09-07: ninguém lê sem criar conta —
  // o onboarding só recolhe as preferências, a conta é obrigatória logo em
  // seguida. O que foi salvo aqui migra pra dentro da conta assim que o
  // cadastro terminar (migrateGuestRow(), sempre "servidor vence").
  //
  // Bloco 8 do redesign: antes esta função gravava oração/reflexão nas
  // stores antigas (prayerDurationStore/reflectionDurationStore, só
  // localStorage) e a meta semanal só como número — desde o Bloco 4/27a a
  // fonte real dos três passos é stepMinutesStore.js (sincroniza entre
  // aparelhos) e weekly_days (quais dias, não só quantos). Ficar gravando
  // nos dois lugares antigos deixava Meu Plano/Oração/Reflexão sem ver o que
  // a pessoa respondeu no onboarding assim que ela criasse conta de verdade.
  async function finishOnboarding(answers) {
    // Começo de uso (normalmente como convidado): termina uma saída ainda em
    // andamento e zera a trava de sessão (ver resetSessionState).
    await waitForPendingLogout()
    resetSessionGuard()
    await setSelectedPlanId(null, answers.planId)
    // Cada passo do 15f é independente agora — zerar Oração ou Reflexão
    // desliga só aquele passo (Leitura nunca zera, é a única obrigatória).
    const modules = ['reading']
    if (answers.prayerMinutes > 0) modules.push('prayer')
    if (answers.reflectionMinutes > 0) modules.push('reflection')
    await persistRoutineModules(null, modules)
    await persistWeeklyDays(answers.weeklyDays)
    await persistStepMinutes({ prayer: answers.prayerMinutes, reading: answers.readingMinutes, reflection: answers.reflectionMinutes })
    // "Onde começar" (28d, pergunta extra no fim do onboarding) — mesma
    // escolha de "onde começar", só que com email explícito nulo:
    // authUser ainda não existe neste ponto (handleAuthenticated só roda
    // logo abaixo), então os wrappers que checam `if (authUser)` (selectPlan,
    // selectActivePlan) não persistiriam nada; aqui chama a store de baixo
    // nível direto, do mesmo jeito que setSelectedPlanId(null, ...) acima já
    // fazia.
    // Refazendo o questionário (voltou do cadastro), a escolha anterior não
    // pode sobrar: quem tinha escolhido a ordem cronológica e agora escolhe
    // outra não pode continuar com o plano cronológico gravado (A-x4).
    if (answers.startOrder !== 'chrono') await persistActiveAltPlan(null, null)
    // Pelo mesmo motivo, o ponto de partida de uma escolha anterior ("Começo
    // em {livro}") sai quando a nova escolha não tem livro.
    if (answers.startOrder === 'chrono' || answers.startOrder === 'none' || !answers.startBook) {
      const position = { start: null, free: null }
      await persistPlanPosition(position)
      setPlanPositionState(position)
      setPlanRereadLocal([])
    }
    if (answers.startOrder === 'chrono') {
      await persistActiveAltPlan(null, { type: 'chrono', paceId: answers.planId })
    } else if (answers.startOrder === 'none') {
      await setSelectedPlanId(null, 'none')
    } else if (answers.startBook) {
      const block = blocks.find(b => b.books.includes(answers.startBook))
      await persistReadingOrder(null, block && block.id >= 5 ? 'nt_first' : 'ot_first')
      // O resultado do onboarding promete "Começo em {livro} 1": o ponto de
      // partida do plano (ver bibleOrderMath.js) começa ali, sem marcar
      // nada como lido. Antes só o testamento era guardado e o plano abria
      // em Gênesis ou Mateus.
      const position = { start: { book: answers.startBook, chapter: 1 }, free: null }
      await persistPlanPosition(position)
      setPlanPositionState(position)
      setPlanRereadLocal([])
    }
    saveOnboardingAnswers(answers)
    // "Começar 3 dias grátis" (OnboardingPlans): guardado até a conta
    // existir; quem voltou e trocou para o grátis não leva o teste junto.
    if (answers.trial) savePendingTrial()
    else clearPendingTrial()
    // O lembrete (15c) só vira inscrição push com uma conta de verdade —
    // fica pendente até o primeiro login (ver applyPendingReminder).
    savePendingReminder(answers.reminder ?? null)
    // Conta nova: o tutorial de primeiro uso começa no primeiro acesso.
    setTutorialState(startTutorial())
    // Sincroniza o estado local de plano AGORA — sem sessão nenhuma ainda,
    // o próximo bootstrap (que recarregaria isso do banco) só roda depois
    // do cadastro; SignupScreen usa `planId` pra montar o cartão "o que vai
    // pra conta".
    setPlanId(answers.planId)
    setPendingSignupAnswers(answers)
  }

  // Lembrete pendente de um onboarding antigo (o horário era perguntado
  // antes do cadastro; hoje o convite vem depois da primeira leitura, em
  // LembreteSheet.jsx). Aplicado assim que existe usuário real e a
  // permissão já foi dada, nos dias de leitura escolhidos.
  async function applyPendingReminder() {
    const pending = getPendingReminder()
    if (!pending) return
    // Web: Notification.permission; app de iPhone: permissão das
    // notificações locais (ver pushStore.js).
    if (!(await reminderPermissionGranted())) return
    try {
      // Já existe lembrete deste aparelho nesta conta (ajustado em Perfil
      // depois): não troca pelo horário antigo do onboarding.
      if (await getMyReminderSchedule()) { clearPendingReminder(); return }
      await subscribeToPush({ hour: pending.hour, minute: pending.minute, days: reminderDaysFrom(await getWeeklyDays().catch(() => null)) })
      clearPendingReminder()
    } catch (err) {
      console.error('Failed to apply onboarding reminder', err)
    }
  }

  // Chamado depois de login/cadastro bem-sucedidos (inclusive o "login"
  // sintético do convidado acima): busca todo o progresso salvo do usuário
  // de uma vez só, e só então atualiza o estado (evita um frame renderizando
  // o usuário novo com dados do usuário anterior/vazios).
  async function handleAuthenticated(user) {
    await waitForPendingLogout()
    resetSessionGuard()
    setSessionEndedNotice(false)
    ensureAccountLanguage().catch(() => {})
    // migrateGuestRow() só migra de verdade quando há sessão real — no
    // "login" sintético do convidado (sem sessão nenhuma) não faz nada, é
    // seguro chamar sempre (ver src/backend/userDataStore.js). Sempre
    // "servidor vence" pros campos que competem, pra não trocar o progresso
    // real da conta pelas migalhas do convidado — inclusive aqui, no
    // caminho de LOGIN, que cobre quem entra numa conta JÁ existente depois
    // de ter lido um pouco como convidado no mesmo dispositivo.
    await migrateGuestRow().catch(err => console.error('Failed to migrate guest progress', err))
    await migrateGuestExtraTables().catch(err => console.error('Failed to migrate guest extra tables', err))
    clearGuestInviteState()
    // Conta real criada/logada — as respostas do onboarding não têm mais
    // função nenhuma (só existiam pra sobreviver a um refresh antes do
    // cadastro terminar, ver welcomeDone/pendingSignupAnswers acima).
    // Limpa pra não reaparecer indevidamente numa visita futura como
    // convidado no mesmo aparelho, depois de um logout.
    clearOnboardingAnswers()
    applyPendingReminder()
    // Mesmo motivo do bootstrap acima: aplicar ANTES de ler, pra não correr
    // contra a leitura de plano/ordem logo abaixo.
    await applyPendingOnboardingChoices(user?.email)
    const [set, userPlanId, userReadingOrder, userWeeklyGoalDays, userWeeklyDays, userStepMinutes, userStepDays, userActiveAltPlan, userThemePlans, userAiStudies, stats, routine, userRoutineModules, userActiveStudyId, userBibleOrderMode, challenges, pendingSocial, myProfile, mySubscription, adminStatus, inviteApplied, groups, acceptedGroupPlans, pendingGroupPlans, userCustomBookOrder, userPlanPosition, myTrial] = await Promise.all([
      getCompletedSet(user.email),
      getSelectedPlanId(user.email),
      getReadingOrder(user.email),
      getWeeklyGoalDays(user.email),
      getWeeklyDays(),
      getStepMinutes(),
      getStepDays(),
      getActiveAltPlan(user.email),
      getThemePlans(user.email),
      getAiStudies(user.email),
      getPrayerStats(user.email),
      getDailyRoutine(),
      getRoutineModules(user.email),
      getActiveStudyId(user.email),
      getBibleOrderMode(),
      getMyActiveChallenges(),
      getPendingSocialCount(),
      getMyProfile(),
      getMySubscription(),
      checkAdminRole(),
      applyPendingInvite(),
      getMyGroups().catch(() => []),
      getMyAcceptedGroupPlans().catch(() => []),
      getMyPendingGroupPlanInvites().catch(() => []),
      getCustomBookOrder(),
      getPlanPosition(),
      applyPendingTrialAndLoad(user).catch(() => null),
    ])
    takePendingFriendLink(user.id)
      .then(link => { if (link) setFriendLink(link) })
      .catch(err => console.error('Failed to read the friend link', err))
    const finalSubscription = inviteApplied ? await getMySubscription() : mySubscription
    // O AuthScreen só chama onAuthenticated depois de resolver o próprio
    // gate de consentimento, então aqui já está em dia (limpa um eventual
    // true herdado de antes do logout).
    setConsentRefreshNeeded(false)
    setAuthUser(user)
    setCompletedSet(set)
    setPlanId(userPlanId)
    setReadingOrderState(userReadingOrder)
    setWeeklyGoalDaysState(userWeeklyGoalDays)
    setWeeklyDaysState(userWeeklyDays)
    setStepMinutesState(userStepMinutes)
    setStepDaysState(userStepDays)
    setActiveAltPlanState(userActiveAltPlan)
    setThemePlans(userThemePlans)
    setAiStudies(userAiStudies)
    setActiveBlockId(defaultBlockIdFor(set, userPlanId, userReadingOrder, userStepMinutes.reading))
    setPrayerStats(stats)
    setDailyRoutine(routine)
    setRoutineModulesState(userRoutineModules)
    syncGoalWithPlan(userStepDays, userRoutineModules, userWeeklyDays)
    setActiveStudyIdState(userActiveStudyId)
    setBibleOrderModeState(userBibleOrderMode)
    setCustomBookOrderState(userCustomBookOrder)
    setPlanPositionState({ start: userPlanPosition.start, free: userPlanPosition.free })
    setPlanRereadLocal(userPlanPosition.reread ?? [])
    setActiveChallenges(challenges)
    setPendingSocialCount(pendingSocial)
    setMyAvatarUrl(myProfile?.avatarUrl ?? null)
    setMyGroups(groups ?? [])
    setGroupPlans(acceptedGroupPlans ?? [])
    setPendingGroupPlanInvites(pendingGroupPlans ?? [])
    setSubscription(finalSubscription)
    setTrial(myTrial)
    setAdminRole(adminStatus)
    if (adminStatus === 'campaigns') setActiveTab('marketing')
  }

  // Chamado pelo ProfileScreen depois de salvar uma edição de perfil —
  // atualiza name/birthdate (que vivem em authUser) e a foto na hora (UI
  // otimista, o ProfileScreen já persistiu antes de chamar isso).
  function handleProfileUpdated({ name, birthdate, avatarUrl }) {
    if (!authUser) return
    setAuthUser({ ...authUser, name, birthdate })
    if (avatarUrl !== undefined) setMyAvatarUrl(avatarUrl)
  }

  // Bug real (2026-09-14, reportado por ela): a frase de aplicação fixada
  // na Home (application:pinned) só é buscada por HomeScreen.jsx num
  // useEffect que não reage a "a frase mudou" — Home fica montada a
  // sessão inteira, então trocar a frase em ApplicationPhrasesScreen.jsx
  // ou confirmar o "trocar" na Reflexão nunca refletia no cartão. Chamado
  // nos dois lugares que podem mudar application:pinned; HomeScreen.jsx
  // inclui este número na lista de dependências do próprio fetch.
  const [applicationRefreshVersion, setApplicationRefreshVersion] = useState(0)
  function bumpApplicationRefresh() { setApplicationRefreshVersion(v => v + 1) }

  // Sair por vontade própria. A inscrição de push deste aparelho é apagada
  // ANTES do signOut (o delete precisa do JWT da conta): sem isso, o
  // aparelho seguia recebendo os lembretes e o resumo semanal da conta que
  // saiu, e a próxima conta não conseguia gravar o próprio horário (a linha
  // do endpoint era da outra pessoa, e a RLS barrava). Com limite de tempo:
  // sem service worker registrado, serviceWorker.ready nunca resolve.
  function handleLogout() {
    clearPendingReminder()
    clearTutorial()
    setTutorialState(readTutorial())
    // O texto que faltava enviar sai do aparelho; vai uma última tentativa.
    const leavingId = authUser?.id ?? null
    const leavingNotes = leavePendingNotes(leavingId)
    // logout() fica registrado em authStore até terminar: entrar com outra
    // conta nesses segundos espera por ele (ver waitForPendingLogout).
    logout(() => Promise.race([
      Promise.all([unsubscribeFromPush(), leavingNotes]),
      new Promise(resolve => setTimeout(resolve, 3000)),
    ]))
      .catch(err => console.error('Failed to logout', err))
      .finally(() => { resetSessionGuard(); forgetPendingNotes(leavingId) })
    resetSessionState()
  }

  // O botão "Sair": se há texto que ainda não chegou à conta, tenta enviar
  // e, sem conseguir, avisa antes — a cópia do aparelho sai junto.
  const [askBeforeLogout, logoutSheet] = useConfirmacao()
  async function requestLogout() {
    const leavingId = authUser?.id ?? null
    if (leavingId && hasPendingNotes(leavingId)) {
      await Promise.race([sendAllNotes(leavingId), new Promise(resolve => setTimeout(resolve, 3000))])
      if (hasPendingNotes(leavingId) && !(await askBeforeLogout({ title: t('salvarTx.logoutTitle'), text: t('salvarTx.logoutText'), confirmLabel: t('salvarTx.logoutConfirm') }))) return
    }
    handleLogout()
  }

  resetSessionStateRef.current = resetSessionState

  // Zera tudo o que é da conta, sem chamar o signOut — usado pelo
  // handleLogout e quando a sessão cai sozinha (ver o efeito de onAuthEvent).
  //
  // Não zera a trava de sessão (resetSessionGuard) aqui: as telas ainda vão
  // desmontar e gravar o que tinham pendente (tempo de leitura etc.). Na
  // saída voluntária essa gravação vai pra conta certa (a sessão ainda
  // existe até o signOut) e a trava é zerada depois dele; quando a sessão
  // caiu sozinha, a trava faz essa gravação falhar em vez de cair na linha
  // de convidado (que depois migraria pra conta seguinte). Quem volta a
  // usar o app zera a trava ao entrar (handleAuthenticated/finishOnboarding).
  function resetSessionState() {
    setAuthUser(null)
    setCompletedSet(new Set())
    setPlanId('standard')
    setReadingOrderState('ot_first')
    setWeeklyGoalDaysState(DEFAULT_WEEKLY_GOAL_DAYS)
    setWeeklyDaysState([true, true, true, true, true, false, false])
    setStepMinutesState({ prayer: null, reading: null, study: null, reflection: null })
    setActiveAltPlanState(null)
    setThemePlans([])
    setAiStudies([])
    setStudyDrafts([])
    setRoutineModulesState(DEFAULT_ROUTINE_MODULES)
    setActiveStudyIdState(null)
    setBibleOrderModeState('canonical')
    setCustomBookOrderState(null)
    setPlanPositionState({ start: null, free: null })
    setPlanRereadLocal([])
    setPrayerStats(DEFAULT_PRAYER_STATS)
    setActiveChallenges([])
    setPendingSocialCount(0)
    setUnreadMessages(0)
    setMyAvatarUrl(null)
    setSubscription(null)
    setTrial(null)
    setAdminRole(null)
    setMyGroups([])
    setGroupPlans([])
    setPendingGroupPlanInvites([])
    setReaderGroupPlan(null)
    setChapterRoom(null)
    setMonthRecap(null)
    // Estado transitório por pessoa (varredura 2026-10-25) — sem zerar,
    // outra conta no mesmo aparelho herdava faixa de modo guiado, rascunho
    // de estudo, perfil aberto, "último lido" etc.
    setGuidedFlow(null)
    guidedAdvancingRef.current = false
    planClock.reset()
    setRoutineCompleteInfo(null)
    setLastReadSession(null)
    setAiStudyDraft(null)
    setGeneratedStudyPlan(null)
    setJustCompletedStudyDay(null)
    setProfileOpen(false)
    setStepDaysState(null)
    setDailyRoutine({})
    // O que ficava da conta anterior pra próxima no mesmo aparelho: o
    // parabéns ainda não mostrado, as conquistas carregadas, um ajuste de
    // plano não salvo e o grupo escolhido no painel.
    setPendingCelebration(null)
    setGamification(null)
    setAdjustDraft(null)
    setAdminGroupId(null)
    setPasswordChangeNeeded(false)
    // Caches por pessoa no localStorage (sem namespace por conta): a
    // próxima conta no mesmo aparelho via as perguntas à IA, o "você parou
    // em…" e os capítulos recentes de quem saiu.
    try {
      for (const k of ['jc_passage_questions', 'jc_last_read_position', 'jc_recent_chapters', 'jc_free_reading_position', 'jc_library_recent_searches', 'jc_bible_recent_searches', 'jc_activity_seen_at', 'jc_listen_last', 'jc_chapter_context_seen']) localStorage.removeItem(k)
    } catch { /* sem localStorage */ }
    setLastReadPositionState(null)
    setActiveTab('home')
    setTabHistory([])
  }

  // Chamado pelo GroupsScreen depois de qualquer ação que possa mudar
  // desafios ativos ou pendências (aceitar convite, sair de um grupo,
  // entrar num desafio novo) — evita esperar a próxima troca de aba pra
  // essas listas ficarem em dia.
  function refreshSocialState() {
    if (!authUser?.email) return
    // Os grupos também: criar, entrar ou sair de um grupo muda a linha
    // "Administração do grupo" do Perfil e o papel na sala do capítulo —
    // antes só um recarregamento do app atualizava.
    Promise.all([getMyActiveChallenges(), getPendingSocialCount(), getMyAcceptedGroupPlans(), getMyPendingGroupPlanInvites(), getMyGroups()])
      .then(([challenges, pendingSocial, acceptedGroupPlans, pendingGroupPlans, groups]) => {
        setMyGroups(groups ?? [])
        setActiveChallenges(challenges)
        setPendingSocialCount(pendingSocial)
        setGroupPlans(acceptedGroupPlans)
        setPendingGroupPlanInvites(pendingGroupPlans)
      })
      .catch(err => console.error('Failed to refresh social state', err))    // O selo de mensagens novas da aba Comunidade (abrir um grupo marca lido).
    getGroupMessagesSummary().then(summary => setUnreadMessages(totalUnreadMessages(summary)))
  }

  function selectPlan(id) {
    setPlanId(id)
    if (authUser) {
      setSelectedPlanId(authUser.email, id).catch(err => console.error('Failed to persist plan', err))
    }
  }

  // Escolher qual plano fica em destaque (aba Plano) e vira "sessão de
  // hoje" (Home/Rotina) — ref = {type:'fixed', id} | {type:'theme', planId}
  // | {type:'chrono', paceId}. Escolher um plano fixo reusa o selectPlan de
  // sempre e zera o alternativo; escolher tema/cronológico NÃO muda planId
  // (o plano fixo de fundo continua governando a aba Bíblia/Progresso).
  function selectActivePlan(ref) {
    if (ref.type === 'fixed') {
      selectPlan(ref.id)
      setActiveAltPlanState(null)
      if (authUser) {
        persistActiveAltPlan(authUser.email, null).catch(err => console.error('Failed to clear active alt plan', err))
      }
      return
    }
    setActiveAltPlanState(ref)
    if (authUser) {
      persistActiveAltPlan(authUser.email, ref).catch(err => console.error('Failed to persist active alt plan', err))
    }
  }

  // A posição e "o que reler" moram na mesma coluna: toda gravação leva os
  // dois, senão um apagaria o outro.
  function savePlanPosition(next) {
    const position = { start: next.start ?? null, free: next.free ?? null }
    planPositionRef.current = position
    setPlanPositionState(position)
    persistPlanPosition({ ...position, reread: planRereadRef.current }).catch(err => console.error('Failed to persist plan position', err))
  }
  function savePlanReread(list) {
    if (list === planRereadRef.current) return
    setPlanRereadLocal(list)
    persistPlanPosition({ ...planPositionRef.current, reread: list }).catch(err => console.error('Failed to persist plan reread', err))
  }
  // Capítulo concluído no plano, desmarcado ou marcado à mão: sai de "o
  // que reler" (rereadWithout devolve a mesma lista quando nada sai).
  function dropReread(keys) {
    const next = rereadWithout(planRereadRef.current, keys)
    savePlanReread(next)
    return next
  }

  // Ao começar um plano (ordem nova, ler com o grupo): se ele passa por
  // capítulos já marcados como lidos, pergunta o que fazer — pular, ler
  // mesmo assim ou desmarcar (planRereadMath.js). Devolve a nova lista
  // "o que reler" e o que desmarcar; null se a pessoa desistiu (nada
  // muda). Sem nada lido no plano, não pergunta.
  async function askAlreadyRead(books) {
    const base = completedSetRef.current
    const list = alreadyReadInBooks(books, base, bookChapterCounts)
    const total = (books ?? []).reduce((n, b) => n + (bookChapterCounts[b] ?? 0), 0)
    const options = alreadyReadOptions(list, total)
    if (options.length === 0) return { reread: [], unmark: [] }
    const choice = await new Promise(resolve => setAlreadyReadAsk({ count: list.length, options, resolve }))
    setAlreadyReadAsk(null)
    if (!choice) return null
    return applyAlreadyReadChoice(choice, list, planRereadRef.current)
  }
  // Desmarca os capítulos escolhidos em "desmarcar".
  function unmarkAlreadyRead(keys) {
    if (!authUser || keys.length === 0) return
    const nextSet = new Set(completedSetRef.current)
    keys.forEach(k => nextSet.delete(k))
    completedSetRef.current = nextSet
    setCompletedSet(nextSet)
    markKeysUndone(authUser.email, keys).catch(err => console.error('Failed to unmark already read chapters', err))
  }
  // Os livros de uma ordem de leitura (o plano que está para começar).
  function booksOfOrder(mode, customOrder) {
    return planQueue(mode === 'chronological' ? 'chrono' : 'fixed', mode, customOrder, { start: null, free: null }, readingOrder).bookOrder ?? []
  }

  // Ordem da leitura contínua da Bíblia (35i) — turno 35. A cronológica
  // espelha em activeAltPlan (reusa o plano cronológico que já existia);
  // as outras três seguem no plano de sempre, mudando só a fila. Mesmo
  // completedSet em todas — nunca reseta progresso. Só troca de verdade a
  // sessão de "Ler agora" quando NÃO há um estudo (tema/grupo) pausando o
  // plano principal no momento — trocar a ordem enquanto um estudo está
  // ativo só vale pra quando ele acabar.
  function saveBibleOrderMode(mode) {
    // Ao entrar na ordem livre, o plano segue de onde a pessoa está agora
    // (e não de onde a ordem livre tinha ficado da última vez).
    if (mode === 'free' && bibleOrderMode !== 'free') {
      const queue = planQueue(bibleOrderMode === 'chronological' ? 'chrono' : 'fixed', bibleOrderMode, customBookOrder, planPosition, readingOrder)
      savePlanPosition({ ...planPosition, free: resolveNextChapter(planCompletedSet, queue.bookOrder, bookChapterCounts, queue.start) })
    }
    setBibleOrderModeState(mode)
    persistBibleOrderMode(mode).catch(err => console.error('Failed to persist bible order mode', err))
    // Um estudo que já acabou não pausa mais nada (ver resolveActivePlan.js).
    const studyKind = sessionRef.current?.activePlan?.kind
    const noStudyPausing = studyKind !== 'theme' && studyKind !== 'group'
    if (!noStudyPausing) return
    if (mode === 'chronological') {
      selectActivePlan({ type: 'chrono', paceId: planId === 'none' ? 'standard' : planId })
    } else if (activeAltPlan?.type === 'chrono') {
      selectActivePlan({ type: 'fixed', id: planId })
    }
  }

  // "Minha ordem" (35i): os livros que fazem parte do plano, na ordem que
  // a pessoa montou.
  function saveCustomBookOrder(order) {
    setCustomBookOrderState(order)
    persistCustomBookOrder(order).catch(err => console.error('Failed to persist custom book order', err))
  }

  // "Ler com o grupo" / "Ler sozinho" (Ajustar meu plano). Com o grupo, o
  // plano vira "Minha ordem" com os livros da meta do grupo — os dias da
  // semana continuam os da pessoa, e o tempo por dia passa a sair da data do
  // grupo — guardando a ordem de antes; sozinho, volta a
  // ela. O progresso nunca muda: só a fila. Grava tudo de uma vez ANTES de
  // mexer na tela (saveGroupReadingChoice): se a gravação falhar, nada muda.
  // Quem já aceitou outro desafio (`next`) passa a esperar por ele ao deixar
  // o de agora. `dropNext`: desiste também desse próximo ("Sozinho") ou, com
  // o grupo atual, só dele.
  async function chooseGroupReading(groupId, goal = null, { dropNext = false } = {}) {
    const userId = authUser?.id
    if (!userId) return
    if (!groupId) {
      if (!groupReading) return
      // Ainda esperando o grupo começar: o plano nunca deixou de ser o dela.
      if (!groupJoined) { endGroupReadingKeepingPlan({ dropNext }); return }
      const waitFor = dropNext ? null : afterLeaving(groupReading)
      const back = leaveGroupReading(groupReading)
      // Volta o ponto de partida de antes e tira de "o que reler" o que
      // entrou só por causa do grupo.
      const reread = groupRereadOnLeave(groupReading, planRereadRef.current)
      const position = { start: back.start, free: planPositionRef.current?.free ?? null }
      await saveGroupReadingChoice({ mode: back.mode, customOrder: back.customOrder, groupReading: waitFor, planPosition: { ...position, reread } })
      planPositionRef.current = position
      setPlanPositionState(position)
      setPlanRereadLocal(reread)
      setGroupReadingOf(waitFor ? { userId, value: waitFor } : null)
      setGroupReadingGoal(null)
      setCustomBookOrderState(back.customOrder)
      saveBibleOrderMode(back.mode)
      return
    }
    if (dropNext) {
      const value = withoutNextGroup(groupReading)
      await setMyGroupReading(value)
      setGroupReadingOf(value ? { userId, value } : null)
      return
    }
    // Desafio que já acabou não vira plano: a fila ficaria presa nos livros dele.
    if (goalOver(goal, todayKey)) throw new Error('o desafio de leitura já acabou')
    // Aceitou o desafio futuro de outro grupo com um em andamento: segue no
    // de agora até o outro começar (ou até este acabar).
    if (groupGoalWaits(goal, todayKey) && groupJoined && groupJoined.groupId !== groupId && !goalOver(groupReadingGoal, todayKey)) {
      const value = withNextGroup(groupReading, groupId)
      await setMyGroupReading(value)
      setGroupReadingOf({ userId, value })
      return
    }
    const keepNext = groupReading?.groupId === groupId && groupReading.next ? { next: groupReading.next } : null
    // Todos começam juntos: antes do dia combinado, a escolha fica guardada e
    // a pessoa segue no próprio plano (voltando a ele, se lia com um grupo).
    if (groupGoalWaits(goal, todayKey)) {
      if (groupJoined) await chooseGroupReading(null, null, { dropNext: true })
      const value = { groupId, waiting: true, ...keepNext }
      await setMyGroupReading(value)
      setGroupReadingOf({ userId, value })
      setGroupReadingGoal(goal)
      rememberGroupGoal(goal)
      return
    }
    const next = joinGroupReading({ goal, groupId, current: { mode: bibleOrderMode, customOrder: customBookOrder, start: planPositionRef.current?.start }, previous: groupJoined })
    if (!next) return
    // Sem plano de leitura, "ler com o grupo" liga o plano: é ele que leva a
    // leitura do grupo para o Hoje (sem isso a escolha era gravada e a tela
    // continuava perguntando).
    if (planId === 'none') selectPlan('standard')
    // A leitura do grupo é para todos passarem pelo texto juntos: o plano
    // percorre também os capítulos que a pessoa já leu antes, sem
    // perguntar e sem desmarcar nada ("ler mesmo assim").
    // O que entra em "o que reler" por causa do grupo fica anotado na
    // escolha, para sair de novo quando a pessoa deixar o grupo. E a
    // leitura do grupo começa do início dos livros dele: o ponto de partida
    // pessoal fica guardado para a volta.
    // Fica de fora o que já contou na leitura do grupo (quem lia separado).
    const answer = groupRereadForGoal({ goal, completedSet: completedSetRef.current, groupKeys: [...(groupGoalProgressRef.current?.[groupId] ?? [])], reread: planRereadRef.current, groupReading: groupJoined, chapterCounts: bookChapterCounts })
    const value = { ...next.groupReading, rereadAdded: answer.added, goalStamp: groupGoalStamp(goal), ...keepNext }
    const position = { start: null, free: planPositionRef.current?.free ?? null }
    await saveGroupReadingChoice({ mode: 'custom', customOrder: next.customOrder, groupReading: value, planPosition: { ...position, reread: answer.reread } })
    planPositionRef.current = position
    setPlanPositionState(position)
    setPlanRereadLocal(answer.reread)
    setGroupReadingOf({ userId, value })
    setGroupReadingGoal(goal)
    rememberGroupGoal(goal)
    setCustomBookOrderState(next.customOrder)
    saveBibleOrderMode('custom')
  }
  // Deixa de ler com o grupo SEM mexer no plano (a pessoa já escolheu outro).
  // O próximo desafio que ela aceitou continua valendo.
  function endGroupReadingKeepingPlan({ dropNext = false } = {}) {
    const waitFor = dropNext ? null : afterLeaving(groupReading)
    setGroupReadingOf(waitFor ? { userId: authUser?.id, value: waitFor } : null)
    setGroupReadingGoal(null)
    setMyGroupReading(waitFor).catch(err => console.error('Failed to clear group reading', err))
  }
  // Em "Organizar a leitura", mudar a ordem ou os livros à mão é escolher o
  // próprio plano: quem lia com o grupo passa a ler sozinho. Trocando de
  // ordem, "Minha ordem" volta a ter os livros de antes do grupo.
  // Uma ordem nova (que não a livre) é um plano que começa: antes, a
  // pergunta sobre os capítulos dele que já estão lidos. Desistir na
  // pergunta deixa tudo como estava.
  async function saveBibleOrderModeByHand(mode) {
    // Saindo do grupo por escolher outro plano: o que entrou em "o que
    // reler" só por causa do grupo sai antes da pergunta do plano novo.
    if (groupJoined) savePlanReread(groupRereadOnLeave(groupReading, planRereadRef.current))
    if (mode !== 'free' && mode !== bibleOrderMode && planId !== 'none') {
      const customOrder = mode === 'custom' && groupJoined ? leaveGroupReading(groupReading).customOrder : customBookOrder
      const answer = await askAlreadyRead(booksOfOrder(mode, customOrder))
      if (!answer) return
      savePlanReread(answer.reread)
      unmarkAlreadyRead(answer.unmark)
    }
    if (groupJoined) {
      if (mode !== 'custom') saveCustomBookOrder(leaveGroupReading(groupReading).customOrder)
      endGroupReadingKeepingPlan()
    }
    saveBibleOrderMode(mode)
  }
  function saveCustomBookOrderByHand(order) {
    if (groupJoined) {
      savePlanReread(groupRereadOnLeave(groupReading, planRereadRef.current))
      endGroupReadingKeepingPlan()
    }
    saveCustomBookOrder(order)
  }

  // Escolhe quais textos de um plano por tema a pessoa vai ler HOJE (card do
  // plano ativo, ver PlanScreen.jsx) — mesmo padrão otimista de
  // markRoutineStep abaixo: atualiza dailyRoutine local na hora, persiste em
  // segundo plano. Reseta sozinho a cada dia novo (ver
  // src/routine/dailyRoutineStore.js/setThemePicks).
  function chooseThemeTexts(planId, keys) {
    if (!authUser) return
    const key = dateKey()
    setDailyRoutine(prev => ({ ...prev, [key]: { ...prev[key], themePicks: { planId, keys } } }))
    setThemePicks(planId, keys).catch(err => console.error('Failed to persist theme picks', err))
  }

  // Troca a ordem de leitura (AT primeiro / NT primeiro) — chamado a partir
  // do seletor na aba Perfil (mesmo padrão de selectPlan acima). blocks/
  // sessionsByBlock/todaySession recalculam sozinhos (useMemo depende de
  // readingOrder), então a próxima sessão sugerida já reflete a nova ordem
  // na hora, sem perder nada do progresso já lido.
  function selectReadingOrder(order) {
    // Quem deixou o Premium com "minha ordem" ou a ordem livre continuaria
    // nela sem ter como sair: escolher aqui volta à ordem da Bíblia.
    if (!hasPremium && (bibleOrderMode === 'custom' || bibleOrderMode === 'free')) saveBibleOrderMode('canonical')
    setReadingOrderState(order)
    if (authUser) {
      persistReadingOrder(authUser.email, order).catch(err => console.error('Failed to persist reading order', err))
    }
  }

  // Troca o idioma do app (chamado a partir do seletor na aba Perfil) —
  // atualiza o estado local na hora (UI otimista) e salva em segundo plano.
  // O idioma do aparelho muda junto (a tela de entrada, depois de sair) e o
  // lembrete do iPhone passa para o idioma novo.
  function changeLanguage(language) {
    if (!authUser) return
    setAuthUser({ ...authUser, language })
    setAppLanguage(language)
    setAppLanguageState(language)
    updateReminderLanguage(language).catch(err => console.error('Failed to update the reminder language', err))
    updateLanguage(authUser.email, language).catch(err => console.error('Failed to persist language', err))
  }

  // "Reiniciar a leitura do zero" (folha de Sua Bíblia e do Perfil, já com
  // a senha conferida): os capítulos lidos voltam a "por ler", o plano
  // volta ao começo e, se a pessoa pediu, saem também selos, conquistas de
  // leitura e datas das leituras (`extras` — ver reiniciarMath.js). Só
  // muda a tela depois de gravado: se a gravação falhar, a folha avisa e
  // nada muda.
  async function handleResetProgress(extras) {
    if (!authUser) return
    await restartReading(extras)
    setCompletedSet(new Set())
    setPlanPositionState({ start: null, free: null })
    setPlanRereadLocal([])
    getGamificationRow().then(setGamification).catch(err => console.error('[gamificação] recarregar', err))
    // Primeiro bloco da ordem de leitura ATUAL, não sempre o 1 (Pentateuco)
    // — com NT primeiro, reiniciar deve voltar pros Evangelhos.
    setActiveBlockId(defaultBlockIdFor(new Set(), planId, readingOrder, stepMinutes.reading))
    setActiveTab('home')
    setTabHistory([])
  }

  // Grava, nos desafios de grupo ativos, os capítulos lidos nesta ação que
  // pertencem ao(s) livro(s) do escopo de cada desafio. É assim que "só
  // conta o que foi lido depois de entrar no desafio" funciona, sem
  // precisar comparar datas (ver reading_challenge_progress na migração).
  // Conta também o capítulo que já estava marcado e foi relido agora (C7
  // da varredura): quem entra num desafio e relê um livro que já tinha
  // lido antes precisa ver a releitura contar. Gravar de novo é seguro:
  // recordChallengeProgress junta sem duplicar.
  // `readNow: false` — marcação à mão de quem já tinha lido antes do app
  // ("Marcar lidos"): não é leitura feita agora, então não entra na leitura
  // do grupo, em que todos começam do zero e leem juntos.
  // O capítulo lido agora conta na leitura de cada grupo que o tem.
  // Só nos grupos em que a pessoa respondeu que lê a leitura do grupo (no
  // plano ou separada) e cuja leitura já começou: quem nunca respondeu não
  // entra na barra nem no painel, e ler antes do início não é "adiantar".
  // ("Marcar como lido" no Desafio, que é escolha dela, não passa aqui.)
  function feedGroupReadings(doneKeys) {
    const today = dateKey()
    for (const goal of myGroupGoalsRef.current) {
      const answered = takesPart(groupReadingRef.current, goal.groupId) || keptGroupReadingSeparate(goal.groupId)
      if (!answered || (goal.startKey && goal.startKey > today)) continue
      const matching = keysForGroupGoal(doneKeys, goal)
      if (matching.length > 0) addToGroupReading(goal.groupId, matching).catch(() => {})
    }
  }
  function recordChallengeProgressForKeys(doneKeys, { readNow = true } = {}) {
    if (doneKeys.length === 0) return
    // A leitura dos grupos da pessoa (0121): o capítulo lido agora conta
    // nela, mesmo que já estivesse marcado na conta.
    if (readNow) {
      if (groupGoalsLoadedRef.current) feedGroupReadings(doneKeys)
      else pendingGroupKeysRef.current = [...pendingGroupKeysRef.current, ...doneKeys].slice(-1500)
    }
    if (activeChallenges.length === 0) return
    for (const challenge of activeChallenges) {
      const matching = keysForChallenge(doneKeys, challenge.books)
      if (matching.length > 0) {
        recordChallengeProgress(challenge.challengeId, matching).catch(err => {
          console.error('Failed to record challenge progress', err)
        })
      }
    }
  }

  // Detecta, comparando o completedSet antes/depois de uma ação, se algum
  // livro acabou de ser concluído — e registra o marco no feed de atividade
  // dos amigos (ver src/activity/activityStore.js). O marco de "subiu de
  // nível" saiu daqui na varredura de identidade (Bloco 1, FLUXO-DO-APP.md
  // seção 11) — XP/nível não existem mais em lugar nenhum do app.
  function detectAndLogMilestones(prevSet, nextSet) {
    // Livro concluído = todos os capítulos lidos (como os selos); antes
    // pedia também a reflexão de fim de livro, que a leitura livre não marca.
    const prevBooks = new Set(computeBibleProgress(prevSet).completos)
    const nextBooks = new Set(computeBibleProgress(nextSet).completos)
    for (const book of nextBooks) {
      if (!prevBooks.has(book)) {
        logActivity('book_completed', { book }).catch(err => console.error('Failed to log activity', err))
      }
    }
  }

  // Marca um passo da rotina diária (oração/leitura/reflexão) como
  // concluído — atualiza o estado local na hora (a meta semanal/calendário
  // da Home reagem no mesmo instante) e persiste em segundo plano. Usado tanto
  // por gatilhos automáticos (marcar um capítulo, terminar o cronômetro de
  // oração/reflexão) quanto pelo toggle manual que ainda existir na Home.
  // Junto grava o plano ativo no momento — é ele que decide, dali pra
  // frente, quais passos aquele dia específico precisa pra contar como
  // completo (ver isDayComplete em routineStreak.js), mesmo que a pessoa
  // troque de plano depois.
  function markRoutineStep(step, done = true, { readingMinutes: givenMinutes = null } = {}) {
    if (!authUser) return
    const key = dateKey()
    // Os minutos do trecho de hoje, guardados quando a leitura é feita: a
    // "sessão de hoje" avança para a de amanhã, e as telas continuam
    // mostrando o tempo do que foi lido (src/plan/readingTimes.js).
    // (O número é o da última tela desenhada: aqui os capítulos já foram
    // marcados, e a conta do que falta daria o trecho inteiro.)
    const readingMinutes = step === 'reading' && done ? (givenMinutes ?? sessionRef.current?.todayReadingMinutes ?? null) : null
    setDailyRoutine(prev => {
      const today = { ...prev[key], planId }
      // Mesma gravação de src/routine/dailyRoutineStore.js (inclusive a hora
      // de conclusão em `${step}At`, usada só pelo cartão de passo feito).
      if (done) { today[step] = true; today[`${step}At`] = new Date().toISOString() }
      else { delete today[step]; delete today[`${step}At`] }
      if (done && step !== 'reading') delete today[`${step}Progress`]
      if (step === 'reading') {
        if (!done) delete today.readingMinutes
        else if (readingMinutes && !(today.readingMinutes > 0)) today.readingMinutes = readingMinutes
      }
      return { ...prev, [key]: today }
    })
    setStepDone(step, done, planId, readingMinutes ? { readingMinutes } : null).catch(err => console.error('Failed to persist routine step', err))
    if (done) scheduleGamificationCheck()
    // Reflexão concluída — "Voltar à sessão de leitura" (ver
    // lastReadSession/backToLastReadSession abaixo) deixa de fazer sentido
    // depois disso, então some sozinho em vez de continuar apontando pra
    // uma sessão já fechada.
    if (step === 'reflection' && done) setLastReadSession(null)
  }

  // Qual Estudo guiado está ativo (ver activeStudyStore.js) — passar null
  // limpa a escolha (ex: encerrar/trocar de estudo, ver StudyOrganizeScreen.
  // jsx "Encerrar"). Trilhas independentes (handoff-app-completo, achado
  // conferindo Hoje contra Meu Plano): ativar um estudo NÃO pausa mais a
  // leitura contínua — Bíblia e Estudo têm dias próprios e podem coincidir
  // no mesmo dia (antes pausava até uma data de fim calculada; esse
  // cálculo saiu, junto com activeStudyMath.js).
  async function selectActiveStudy(studyId) {
    if (!authUser) return
    setActiveStudyIdState(studyId)
    persistActiveStudyId(authUser.email, studyId).catch(err => console.error('Failed to persist active study', err))
  }

  // "Ler agora" em Meu Plano (35b) quando o passo de hoje é o Estudo ativo —
  // abre aquele estudo específico (ver libraryOpenStudyId).
  // Botão "Começar/Continuar" do passo Estudo (hoje o cartão preto de
  // MeuPlanoScreen.jsx) — antes, sem nenhum estudo ativo escolhido ainda (o
  // toggle de Estudo pode estar ligado sem study nenhum selecionado, ver
  // PR #132), essa função só dava `return` e o botão não fazia nada
  // (bug real, 2026-09-09). Agora leva pra "Adicionar estudo" pra
  // escolher/criar um, mesmo destino do cartão "Meus estudos".
  // Turno 41, Bloco 3: ai_studies guarda DOIS formatos de sessão — o
  // antigo (StudiesScreen.jsx, "criar por tema" com sections/
  // reflectionQuestions, sem pergunta única por dia) e o novo (41b/41c em
  // diante, com book/chStart/chEnd — o que 41d sabe abrir). Só o novo
  // ganha a tela nova; um estudo antigo ainda ativo continua abrindo do
  // jeito de sempre (StudiesScreen), sem quebrar quem já tinha um rodando
  // antes deste bloco.
  function isNewFormatStudy(study) {
    return !!study?.sessions?.[0]?.book
  }
  // Recebe o Estudo já pronto (`study`), nunca relê de `aiStudies`/
  // `activeStudyId` por conta própria — achado num bug real (2026-09-09,
  // reportado por ela): chamar isso *na mesma função* que ACABOU de
  // `setAiStudies`/`selectActiveStudy` via closure em `aiStudies`/
  // `activeStudyId` lia os valores de ANTES do setState (React só aplica
  // no próximo render), então caía sempre no fallback errado logo depois
  // de criar/adotar um estudo. `openActiveStudy()` abaixo (chamado de
  // fora, sem acabar de mudar nada) ainda lê o estado — ali é seguro.
  function goToStudyOrFallback(study) {
    if (study && isNewFormatStudy(study)) {
      if (currentDayOf(study).day) { goToTab('studyDay'); return }
      // Todos os dias já feitos: volta pro hub de estudos.
      goToTab('addStudy')
      return
    }
    if (study) { setLibraryOpenStudyId(study.id); goToTab('studies'); return }
    goToTab('addStudy')
  }
  // O estudo pode seguir no "Continuar meu plano" quando abre no dia do
  // estudo (formato novo): é ali que a conclusão avisa o App (onCompleted).
  // Estudo antigo ou do catálogo abre outra tela, sem esse aviso — então
  // o modo guiado termina ali, como antes.
  function studyStepChains() {
    const mine = activeStudyId ? aiStudies.find(s => s.id === activeStudyId) : null
    return !!(mine && isNewFormatStudy(mine) && currentDayOf(mine).day)
  }
  function openActiveStudy() {
    if (!activeStudyId) { goToTab('addStudy'); return }
    const mine = aiStudies.find(s => s.id === activeStudyId)
    // Estudo ativo do catálogo pronto (ou indutivo) não está em aiStudies:
    // abre na tela de estudos, em vez de cair em "Adicionar estudo".
    if (!mine) { setLibraryOpenStudyId(activeStudyId); goToTab('studies'); return }
    goToStudyOrFallback(mine)
  }

  // Fecho de um dia (41d → 41e) — guarda qual dia foi concluído (a
  // referência "atual" já avançou pro seguinte) e marca o passo "Estudo"
  // de hoje como feito (mesmo evento que StudiesScreen.jsx já disparava
  // ao concluir uma sessão do estudo ativo).
  // Regra 4 §8 — "ao terminar, encadear o próximo salvo e/ou devolver os
  // dias à leitura". studyFinishPrefsStore.js já documentava isso como
  // pendente ("o gatilho que as consome ainda não existe") — este é esse
  // gatilho, disparado só na conclusão NATURAL do último dia (41g), não
  // num "Pausar"/"Encerrar" manual (41f/41h) — abandonar antes do fim não
  // implica escolher o próximo nem devolver dia nenhum.
  async function finalizeCompletedStudy(finishedStudyId) {
    try {
      const prefs = await getStudyFinishPrefs()
      // Com um próximo estudo na fila, os dias de Estudo continuam sendo
      // dele — devolver à leitura deixava o novo estudo sem dia nenhum.
      if (prefs.autoNext) {
        const queued = aiStudies.find(s => s.id !== finishedStudyId && !(s.sessions ?? []).every(sess => sess.completedAt))
        if (queued) { await selectActiveStudy(queued.id); return }
      }
      if (prefs.returnDays) {
        // Guarda os dias de ANTES de limpar — 41g mostra "Seg, qua e sex
        // voltam a ser leitura contínua" citando os dias reais que
        // tinham Estudo, não o array já zerado.
        setReturnedStudyDays(stepDays?.study ?? null)
        const cleared = [false, false, false, false, false, false, false]
        setStepDaysState(prev => (prev ? { ...prev, study: cleared } : prev))
        persistStepDays({ study: cleared }).catch(err => console.error('Failed to return study days to reading', err))
      }
      await selectActiveStudy(null)
    } catch (err) {
      console.error('Failed to finalize completed study', err)
    }
  }

  // Os capítulos lidos no dia do estudo contam como lidos — progresso,
  // selos de livro, conquistas e resumos (antes ficavam de fora, e quem
  // estudava parecia ter lido menos). Não fecha o passo Leitura: o trecho
  // do estudo é outro texto, com o seu próprio passo.
  function markStudyChaptersRead(keys) {
    if (!authUser || !keys.length) return
    // A leitura do grupo e os desafios contam o que foi lido agora, mesmo
    // que o capítulo já estivesse marcado na Bíblia da pessoa.
    recordChallengeProgressForKeys(keys)
    const base = completedSetRef.current
    const newlyDoneKeys = keys.filter(k => !base.has(k))
    if (!newlyDoneKeys.length) return
    const nextSet = new Set(base)
    newlyDoneKeys.forEach(k => nextSet.add(k))
    if (hasPremium) detectAndLogMilestones(base, nextSet)
    completedSetRef.current = nextSet
    setCompletedSet(nextSet)
    markKeysDone(authUser.email, newlyDoneKeys).catch(err => console.error('Failed to persist study chapters', err))
    logChaptersRead(newlyDoneKeys, 'sessao')
    scheduleGamificationCheck()
  }

  // O tempo de estudo de hoje, para o Dia concluído somar.
  function addStudyTime(seconds) {
    const n = Math.max(0, Math.round(seconds ?? 0))
    if (!authUser || !n) return
    const key = dateKey()
    setDailyRoutine(prev => ({ ...prev, [key]: { ...prev[key], studySeconds: (prev[key]?.studySeconds ?? 0) + n } }))
    addStudySeconds(n).catch(err => console.error('Failed to persist study seconds', err))
  }

  function handleStudyDayCompleted(studyId, dayId, isLastDay) {
    markRoutineStep('study', true)
    const doneDay = aiStudies.find(s => s.id === studyId)?.sessions?.find(d => d.id === dayId)
    markStudyChaptersRead(studyDayChapterKeys(doneDay))
    setJustCompletedStudyDay({ studyId, dayId })
    if (isLastDay) {
      finalizeCompletedStudy(studyId)
      goToTab('studyComplete')
      return
    }
    goToTab('studyDayComplete')
  }

  // "Continuar meu plano" (41e) — mesma ideia de advanceGuided, mas sem
  // modo guiado: acha o primeiro passo de hoje ainda não feito e abre
  // direto; se não sobrou nenhum, vai pro resumo do dia (mesmo destino de
  // sempre quando o último passo termina).
  function continueStudyDayToNextStep() {
    // No modo guiado, segue o encadeamento (o estudo era o passo atual).
    const gf = guidedFlowRef.current
    if (gf && gf.steps[gf.idx] === 'study') {
      const nextIdx = nextGuidedIdxAfterStudy(gf.steps, gf.idx, session.todayRoutine)
      if (nextIdx < 0) {
        planClock.pause()
        setGuidedFlow(null)
        setRoutineCompleteInfo({ steps: gf.steps, day: dateKey() })
        goToTab('routineComplete')
        return
      }
      const nextStep = gf.steps[nextIdx]
      setGuidedFlow({ steps: gf.steps, idx: nextIdx })
      markStepOpened(nextStep)
      if (nextStep === 'reading') goToReadingStep()
      else goToTab(guidedTabFor(nextStep))
      return
    }
    const nextKey = (session.todaysSteps ?? []).find(k => !session.todayRoutine?.[k])
    if (!nextKey) {
      setRoutineCompleteInfo({ steps: session.todaysSteps?.length ? session.todaysSteps : ['study'], day: dateKey() })
      goToTab('routineComplete')
      return
    }
    if (nextKey === 'reading') { goToReadingStep(); return }
    if (nextKey === 'study') { openActiveStudy(); return }
    goToTab(guidedTabFor(nextKey))
  }

  // "Terminar o dia" na Reflexão (37c) — bug real (2026-09-14, reportado
  // por ela): fora do modo guiado, advanceGuided('reflection') sozinho
  // dava `return` na primeira linha (guidedFlowRef vazio) e o botão não
  // fazia NADA visível — markRoutineStep já tinha marcado o passo, mas
  // ninguém navegava pra lugar nenhum. Mesma ideia de
  // continueStudyDayToNextStep (guiado delega pro encadeamento de sempre;
  // sem modo guiado, acha o próximo passo do dia ou fecha o dia), só que
  // aqui markRoutineStep('reflection') acabou de rodar NESTA MESMA função
  // — session.todayRoutine ainda não reflete isso (setState é assíncrono),
  // por isso o filtro exclui 'reflection' explicitamente em vez de
  // reler session.todayRoutine.reflection.
  function finishReflectionStep() {
    markRoutineStep('reflection')
    resetStepScreenLater('reflection')
    const gf = guidedFlowRef.current
    if (gf && gf.steps[gf.idx] === 'reflection') { advanceGuided('reflection'); return }
    goToNextStepAfter(['reflection'])
  }

  // Fora do modo guiado, com os passos `done` acabados de fechar: abre o
  // próximo de hoje ou fecha o dia.
  function goToNextStepAfter(done) {
    const nextKey = nextStepAfter(session.todaysSteps, session.todayRoutine, done)
    if (!nextKey) {
      setRoutineCompleteInfo({ steps: session.todaysSteps?.length ? session.todaysSteps : done, day: dateKey() })
      goToTab('routineComplete')
      return
    }
    if (nextKey === 'reading') { goToReadingStep(); return }
    if (nextKey === 'study') { openActiveStudy(); return }
    goToTab(guidedTabFor(nextKey))
  }

  // "Concluir a reflexão" na página do fim do livro, quando ela é também a
  // reflexão de hoje (ReadingBlockView): fecha o passo de hoje e nenhuma
  // outra se abre. A do livro que ficou esperando não passa por aqui: não
  // fecha nada do dia.
  function finishBookReflection() {
    markRoutineStep('reflection')
    const gf = guidedFlowRef.current
    if (gf && gf.steps[gf.idx] === 'reflection') {
      advanceGuided('reflection', { ...dailyRoutine[dateKey()], reflection: true })
      return
    }
    goToNextStepAfter(['reflection'])
  }

  // O que foi lido hoje no plano, capítulo a capítulo (planRead do dia, ver
  // dayReadingMath.js). `done` false: a pessoa desmarcou.
  function trackPlanRead(keys, done) {
    const day = dateKey()
    const had = planReadOf(dailyRoutine[day])
    if (keys.every(k => had.includes(k) === done)) return
    setDailyRoutine(prev => ({ ...prev, [day]: withPlanReadEntry(prev[day], keys, done) }))
    setPlanRead(keys, done).catch(err => console.error('Failed to persist what was read today', err))
  }
  // Este trecho é (parte d)a leitura de hoje?
  function isTodaysPassage(passage) {
    const { todaySession: ts, activePlan } = sessionRef.current ?? {}
    return closesToday(passage, ts, activePlan?.todayKeys ?? null)
  }

  // Marca (ou desmarca) qualquer sessão como concluída, na hora que o usuário
  // quiser — nenhuma sessão ou bloco fica bloqueado esperando ordem. O
  // progresso é salvo por capítulo (não por id de sessão), então sobrevive a
  // trocas de plano. Atualiza o estado local na hora (UI otimista) e persiste
  // em segundo plano.
  // `keepReading`: a pessoa escolheu "Continuar lendo" depois de concluir
  // — o trecho conta como lido, mas o modo guiado não avança sozinho pro
  // próximo passo (ele avança quando ela concluir de fato, ver
  // goToReflectionFrom).
  // `rereadOnly`: o trecho já estava concluído e a pessoa leu de novo até o
  // fim (ReadingBlockView). Nada muda na marcação, na rotina nem no fluxo
  // guiado — só a releitura conta nos desafios de grupo ativos (C7).
  // `plan`: veio da leitura do plano — entra em "o que você leu hoje".
  // `stop`: "Terminar a leitura por aqui" (pedido dela, 2026-12-29). O
  // trecho é só até onde a pessoa leu, e a leitura de hoje fica feita assim
  // mesmo: o plano segue dali na próxima vez.
  // `openedOn`: o dia em que o trecho foi aberto (quem lê passando da
  // meia-noite, ver closesReadingDay em dayReadingMath.js).
  function toggleSession(session, done, { keepReading = false, rereadOnly = false, plan = false, stop = false, openedOn = null } = {}) {
    if (!authUser) return
    const keys = sessionKeys(session)
    // "Ler de novo" não marca nada — a não ser que o trecho esteja em "o
    // que reler" do plano: aí é a leitura do plano e segue como conclusão.
    if (rereadOnly && !keys.some(k => planRereadRef.current.includes(k))) {
      if (done) recordChallengeProgressForKeys(keys)
      return
    }
    // completedSetRef (e não o `completedSet` do render) — varredura
    // 2026-10-25: chamadas em sequência síncrona (applyReadingStartPosition
    // marca livro por livro; offerUnmarkAlreadyRead desmarca vários textos)
    // partiam todas do mesmo Set antigo e só a última sobrevivia na tela,
    // até recarregar (o servidor gravava cada uma). O ref é atualizado na
    // hora, então a próxima chamada já vê a anterior.
    const base = completedSetRef.current
    const newlyDoneKeys = done ? keys.filter(k => !base.has(k)) : []
    const nextSet = new Set(base)
    keys.forEach(k => done ? nextSet.add(k) : nextSet.delete(k))
    if (done && hasPremium) detectAndLogMilestones(base, nextSet)
    completedSetRef.current = nextSet
    setCompletedSet(nextSet)
    // O que foi lido agora (sem os capítulos de outro dia), antes de marcar.
    const readToday = planReadOf(dailyRoutine[dateKey()])
    const readNow = done ? keysReadNow(keys, planSetOf(base, planRereadRef.current), readToday) : keys
    // O que o plano passa a considerar lido (concluído sai de "o que reler").
    const planNext = planSetOf(nextSet, dropReread(keys))
    const persist = done ? markKeysDone(authUser.email, keys) : markKeysUndone(authUser.email, keys)
    persist.catch(err => console.error('Failed to persist session progress', err))
    // Os capítulos fechados um a um nesta leitura já contaram (toggleChapter).
    if (done) recordChallengeProgressForKeys(plan ? keys.filter(k => !readToday.includes(k)) : keys)
    const inToday = isTodaysPassage(session)
    if (session.type !== 'reflection' && (!done || plan || inToday)) trackPlanRead(readNow, done)
    // Desmarcou a reflexão de um livro num dia antigo feito só dela.
    if (session.type === 'reflection' && !done) {
      const day = dateKey()
      setDailyRoutine(prev => ({ ...prev, [day]: withBookReflection(prev[day], session.book, false) }))
      setBookReflectionDay(session.book, false).catch(err => console.error('Failed to persist the book reflection', err))
    }
    // Traço de auditoria com data (chapters_read, origem 'sessao') — sem
    // isso "capítulos lidos" em 30 dias/este ano (métricas, 30b) não tem
    // como filtrar por período (completed_keys não guarda quando cada
    // capítulo foi lido). Best-effort, não bloqueia a marcação em si.
    if (done && newlyDoneKeys.length) logChaptersRead(newlyDoneKeys, 'sessao')
    if (done && newlyDoneKeys.length) scheduleGamificationCheck()
    // A reflexão de um livro não é leitura: nunca fecha a leitura de hoje.
    if (done && session.type !== 'reflection') {
      // A leitura do dia só fica feita com o trecho de hoje inteiro lido
      // (decisão dela, 2026-12-19): ler outro texto conta no progresso, mas
      // o plano de hoje continua por fazer.
      // O tempo gravado é o do trecho de hoje inteiro — o mesmo de fechar
      // capítulo a capítulo (toggleChapter) —, não só o que faltava ler.
      // Terminou por aqui: o tempo é o do que foi lido.
      const complete = guidedReadingComplete(planNext)
      const closesDay = closesReadingDay({ complete, stop, inToday, openedOn, today: dateKey() })
      if (closesDay) {
        const ts = sessionRef.current?.todaySession
        const parts = sessionRef.current?.todayParts
        const wholeToday = !complete ? keysMinutes(readNow) : parts ? keysMinutes(parts.flatMap(p => p.keys)) : ts && sessionRef.current?.activePlan?.kind !== 'theme' && ts.book === session.book && ts.chStart === session.chStart ? passageMinutes(ts) : null
        markRoutineStep('reading', true, { readingMinutes: wholeToday })
      }
      // Marcar uma sessão como lida também conta como "último texto lido"
      // — o card "Continue sua leitura" volta pra ela (ver
      // findPlanSession).
      setLastReadPosition(session.book, session.chEnd)
      setLastReadPositionState({ book: session.book, chapter: session.chEnd })
      if (closesDay && !keepReading) advanceGuided('reading')
    }
  }

  // Modo mãos-livres terminou de ler a leitura do dia em voz alta — marca
  // essa sessão como concluída, igual a marcar pelo fluxo guiado normal.
  function finishReadingFromHandsFree(passage = null, { openedOn = null } = {}) {
    // A MESMA sessão que o mãos-livres leu em voz alta (session.todaySession,
    // que já resolve plano por tema/cronológico/grupo) — não a do plano fixo
    // (varredura 2026-10-25: com plano alternativo ativo, marcava capítulos
    // que a pessoa nunca ouviu e deixava a sessão de hoje pendente).
    // Plano por tema com vários textos: o mãos-livres avisa cada texto que
    // terminou de ler (`passage`), e é ele que se marca.
    const ts = passage ?? sessionRef.current?.todaySession
    if (!ts || ts.needsThemePick || ts.type === 'reflection' || ts.chStart == null) return
    // keepReading: quem conduz para o próximo passo é o próprio mãos-livres.
    toggleSession({ book: ts.book, chStart: ts.chStart, chEnd: ts.chEnd, type: ts.type }, true, { plan: true, keepReading: true, openedOn })
  }
  // Cada capítulo ouvido até o fim já fica marcado: quem para no meio
  // encontra o plano a partir do próximo.
  function markChapterFromHandsFree(passage, chapter) {
    toggleChapter({ book: passage.book, chStart: passage.chStart, chEnd: passage.chEnd, type: passage.type }, chapter, true, { plan: true, keepReading: true })
  }

  // Marca (ou desmarca) um único capítulo dentro de uma sessão — permite
  // acompanhar a leitura capítulo por capítulo, sem precisar concluir a
  // sessão inteira de uma vez. `plan` e `keepReading`: iguais aos de
  // toggleSession ("Ir para Êxodo 38" fecha o capítulo e segue na leitura).
  function toggleChapter(session, chapter, done, { plan = false, keepReading = false } = {}) {
    if (!authUser) return
    const key = `${session.book}:${chapter}`
    const base = completedSetRef.current
    const newlyDoneKeys = done && !base.has(key) ? [key] : []
    const nextSet = new Set(base)
    if (done) nextSet.add(key)
    else nextSet.delete(key)
    if (done && hasPremium) detectAndLogMilestones(base, nextSet)
    completedSetRef.current = nextSet
    setCompletedSet(nextSet)
    const planNext = planSetOf(nextSet, dropReread([key]))
    const persist = done ? markKeysDone(authUser.email, [key]) : markKeysUndone(authUser.email, [key])
    persist.catch(err => console.error('Failed to persist chapter progress', err))
    if (done) recordChallengeProgressForKeys([key])
    if (!done || plan || isTodaysPassage({ book: session.book, chStart: chapter, chEnd: chapter })) trackPlanRead([key], done)
    if (done && newlyDoneKeys.length) logChaptersRead(newlyDoneKeys, 'sessao')
    if (done && newlyDoneKeys.length) scheduleGamificationCheck()
    if (done) {
      // Um capítulo avulso não fecha a leitura do dia: só o trecho de hoje
      // inteiro lido (decisão dela, 2026-12-19). Fechando capítulo a
      // capítulo, o tempo gravado é o do trecho todo, não o do último.
      const complete = guidedReadingComplete(planNext)
      if (complete) {
        const ts = sessionRef.current?.todaySession
        const parts = sessionRef.current?.todayParts
        markRoutineStep('reading', true, { readingMinutes: parts ? keysMinutes(parts.flatMap(p => p.keys)) : ts && key.startsWith(`${ts.book}:`) ? passageMinutes(ts) : null })
      }
      setLastReadPosition(session.book, chapter)
      setLastReadPositionState({ book: session.book, chapter })
      if (complete && !keepReading) advanceGuided('reading')
    }
  }

  // Marcação livre de capítulo (28c, "Marcar lidos") — quem já leu antes
  // do app marca capítulos à mão. Conta pro progresso (%) e pode disparar
  // conquista de livro concluído, mas NUNCA marca a rotina do dia, o
  // "último texto lido" nem avança o fluxo guiado — é dado de mapa, não de
  // hábito (mesma distinção do quadro: "progresso e hábito continuam
  // separados"). done=true marca todos os `chapters`; done=false desmarca.
  function markChaptersManuallyFor(book, chapters, done) {
    if (!authUser || chapters.length === 0) return
    const keys = chapters.map(ch => `${book}:${ch}`)
    const base = completedSetRef.current
    const newlyDoneKeys = done ? keys.filter(k => !base.has(k)) : []
    const nextSet = new Set(base)
    keys.forEach(k => done ? nextSet.add(k) : nextSet.delete(k))
    if (done && hasPremium) detectAndLogMilestones(base, nextSet)
    completedSetRef.current = nextSet
    setCompletedSet(nextSet)
    dropReread(keys)
    const persist = done ? markChaptersManually(book, chapters) : unmarkChaptersManually(book, chapters)
    persist.catch(err => console.error('Failed to persist manual chapter marks', err))
    if (done) recordChallengeProgressForKeys(keys, { readNow: false })
    if (done && newlyDoneKeys.length) scheduleGamificationCheck()
  }

  // "Escolher" em 35i (Onde começar): o plano passa a seguir do capítulo
  // escolhido. NADA é marcado como lido — o que ficou para trás continua
  // por ler e vai para o fim da fila (ver bibleOrderMath.js). Na ordem
  // livre, o que muda é onde a pessoa está (`free`); nas outras, o ponto
  // de partida (`start`).
  function applyReadingStartPosition(book, chapter) {
    if (groupJoined) return
    savePlanPosition(bibleOrderMode === 'free' ? { ...planPosition, free: { book, chapter } } : { ...planPosition, start: { book, chapter } })
  }

  // Ordem livre: a pessoa abriu outro texto DENTRO da leitura do plano — o
  // plano passa a seguir dali, sem marcar nada. (Abrir um capítulo pela aba
  // Bíblia não chega aqui: a leitura livre não mexe no plano.) Se o texto
  // é de outro bloco, a leitura reabre nele.
  function movePlanTo(book, chapter, fromBlockId) {
    savePlanPosition({ ...planPosition, free: { book, chapter } })
    const target = sessionAt(deriveProgress(planCompletedSet, planId, readingOrder, stepMinutes.reading, splitPointsFor({ book, chapter }), planBase), book, chapter)
    if (!target || target.block.id === fromBlockId) return
    setActiveBlockId(target.block.id)
    setJourneyPassage(target.session)
  }

  // Plano por tema com tempo de leitura: os textos de hoje saem sozinhos
  // ("os próximos por ler que cabem no tempo"). Sem gravar, a lista andava
  // a cada texto lido e sempre sobrava um por ler — a leitura do dia nunca
  // fechava. Na primeira vez no dia, a escolha fica gravada como se a
  // pessoa a tivesse feito (vale até o fim do dia).
  useEffect(() => {
    const active = sessionRef.current?.activePlan
    if (!authUser || readingAltPlan?.type !== 'theme' || active?.kind !== 'theme' || !active.pickedByGoal) return
    const keys = active.todayKeys
    if (!keys?.length || dailyRoutine[dateKey()]?.themePicks) return
    chooseThemeTexts(readingAltPlan.planId, keys)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authUser?.id, readingAltPlan, dailyRoutine, themePlans, stepMinutes, todayKey])

  if (inviteLanding) {
    return (
      <>
        <FriendInvitePage username={inviteLanding} onStayWeb={() => setInviteLanding(null)} />
        <Analytics />
      </>
    )
  }

  if (!bootstrapped) {
    return (
      <>
        <SplashScreen />
        <Analytics />
      </>
    )
  }

  if (offlineAtStart) {
    return <OfflineScreen onRetry={() => window.location.reload()} />
  }

  if (!authUser) {
    // Primeira tela do app: escolher o idioma (uma vez por dispositivo) antes
    // de mostrar login/criar conta, que já nascem no idioma escolhido.
    if (!appLanguage) {
      return (
        <>
          <LanguageSelectScreen onSelect={setAppLanguageState} />
          <Analytics />
        </>
      )
    }
    // Redesign 1g/etapa 7, encerrado em 2026-09-07 — ninguém lê sem conta
    // mais. Quem já autenticou neste dispositivo alguma vez (ou pediu "Já
    // tenho conta") vai direto pro login de sempre. Quem nunca autenticou
    // aqui vê Boas-vindas → Onboarding (recolhe as preferências) → Cadastro
    // (obrigatório, ver pendingSignupAnswers/finishOnboarding) — sem opção
    // de pular pra dentro do app sem criar conta em nenhum dos dois casos.
    if (authScreenForced || (!loginDismissed && typeof localStorage !== 'undefined' && localStorage.getItem(HAS_AUTH_KEY))) {
      // authScreenForced sempre quer dizer "já tenho conta" — força login
      // mesmo se este dispositivo específico nunca autenticou aqui (nesse
      // caso, sem o initialMode, AuthScreen cairia no onboarding antigo por
      // padrão).
      return (
        <>
          <EntradaMoldura>
            <AuthScreen
              onAuthenticated={handleAuthenticated}
              initialMode={authScreenForced ? 'login' : undefined}
              planId={planId}
              loginNotice={sessionEndedNotice ? t('account.sessionEndedNotice') : null}
              onBack={() => { setAuthScreenForced(false); setLoginDismissed(true); setSessionEndedNotice(false) }}
            />
          </EntradaMoldura>
          <Analytics />
        </>
      )
    }
    if (!welcomeDone) {
      return (
        <>
          <EntradaMoldura capa>
            <WelcomeScreen onStart={() => setWelcomeDone(true)} onGoLogin={() => setAuthScreenForced(true)} />
          </EntradaMoldura>
          <Analytics />
        </>
      )
    }
    if (pendingSignupAnswers) {
      return (
        <>
          <EntradaMoldura>
            <SignupScreen
              planId={pendingSignupAnswers.planId}
              readingMinutes={pendingSignupAnswers.readingMinutes ?? 0}
              days={pendingSignupAnswers.days ?? 0}
              onAuthenticated={handleAuthenticated}
              onBack={() => { setOnboardingDraft(pendingSignupAnswers); setPendingSignupAnswers(null) }}
              onGoLogin={() => { setAuthScreenForced(true); setPendingSignupAnswers(null) }}
            />
          </EntradaMoldura>
          <Analytics />
        </>
      )
    }
    return (
      <>
        <EntradaMoldura>
          <OnboardingFlow
            initialAnswers={onboardingDraft}
            onFinish={finishOnboarding}
            onBack={() => { setOnboardingDraft(null); setWelcomeDone(false) }}
          />
        </EntradaMoldura>
        <Analytics />
      </>
    )
  }

  // Sessão ativa de uma conta que ainda precisa trocar a senha — a mesma
  // tela do login, antes de qualquer outra coisa. Ao terminar, a AuthScreen
  // já conferiu também o consentimento.
  if (passwordChangeNeeded) {
    return (
      <>
        <EntradaMoldura>
          <AuthScreen
            initialMode="forcePasswordChange"
            initialPendingUser={authUser}
            planId={planId}
            onAuthenticated={() => { setPasswordChangeNeeded(false); setConsentRefreshNeeded(false) }}
            onBack={handleLogout}
          />
        </EntradaMoldura>
        <Analytics />
      </>
    )
  }

  // Sessão ativa mas consentimento desatualizado (a política mudou de
  // versão desde o último "aceito") — bloqueia tudo até reconsentir ou sair.
  if (consentRefreshNeeded) {
    return (
      <>
        <EntradaMoldura>
          <ConsentRefreshScreen
            onAccepted={() => setConsentRefreshNeeded(false)}
            onDeclined={handleLogout}
          />
        </EntradaMoldura>
        <Analytics />
      </>
    )
  }

  const session = buildSession(authUser, blocks, sessionsByBlock, dailyRoutine, planId, planCompletedSet, prayerStats, readingOrder, readingAltPlan, themePlans, routineModules, activeStudyId, lastReadPosition, groupPlans, stepMinutes, planOrder, completedSet, trueProgress)
  // O que o plano considera lido — para as contas de ritmo e previsão.
  session.planCompletedSet = planCompletedSet
  // Modo guiado disponível pros componentes (banner + auto-avanço). idx/step
  // derivados aqui pra não repetir a conta em cada tela.
  // Muda quando a troca de "tempo de hoje" é gravada (saveTodayReadingTime):
  // as telas que mostram a meta leem de novo. (Fica aqui, e não dentro de
  // buildSession, que é uma função de fora do componente.)
  session.readingGoalVersion = readingGoalVersion
  // Lendo com o grupo: onde a pessoa está no cronograma da meta do grupo
  // (groupGoalMath.js) — o aviso de atraso no Hoje e em Ajustar meu plano.
  // Só para quem tem Premium (a Comunidade é do Premium) e um plano de
  // leitura; os dias são os de leitura da pessoa.
  const groupReadingOn = hasPremium && (planId !== 'none' || groupReading?.waiting) ? groupReading : null
  session.groupReading = groupReadingOn
  // Mudou o ritmo: as telas que guardam contas do plano refazem.
  session.readingWpm = planWpm
  session.groupGoalProgress = groupGoalProgress
  session.groupPrefsVersion = groupPrefsVersion
  session.groupSchedule = groupGoalProgress && groupReadingOn && groupReadingGoal && groupReadingGoal.groupId === groupReadingOn.groupId
    ? groupSchedule({ goal: groupReadingGoal, completedSet: groupGoalProgress?.[groupReadingOn.groupId] ?? NO_KEYS, chapterCounts: bookChapterCounts, weeklyDays: stepDays?.reading ?? weeklyDays, joinedKey: joinedDateKey(myGroups.find(g => g.groupId === groupReadingOn.groupId)?.joinedAt) })
    : null
  // A parte de hoje da leitura do grupo, em capítulos — a mesma do plano
  // abaixo e do card "O que ler em cada dia" —, para o Hoje falar a língua
  // do Desafio.
  session.groupToday = groupPlan?.daily ?? null
  // A meta do grupo, quando é ela que marca a data do plano: as telas mostram
  // a data do grupo e o tempo por dia calculado.
  session.groupPlanGoal = groupPlan ? groupPlanGoal : null
  session.groupChallengeName = groupPlan ? (myGroups.find(g => g.groupId === groupPlanGoal.groupId)?.name ?? '') : ''
  // O convite do Hoje para o desafio de um grupo da pessoa que ela ainda não
  // respondeu (groupChallengeMath.js). Espera saber os grupos e a escolha.
  const inviteGoal = hasPremium && groupGoalProgress && !lockedTabs.includes('groups') && !disabledTabs.includes('groups')
    ? challengeInvite({ goals: myGroupGoals, readingGroupId: groupReading?.groupId ?? null, isSeparate: keptGroupReadingSeparate, isDone: g => goalAllRead(g, groupGoalProgress[g.groupId], bookChapterCounts), dismissed: dismissedChallengeInvites(), todayKey })
    : null
  const homeChallengeInvite = inviteGoal ? {
    label: t('groupGoal.homeInviteLabel', { group: inviteGoal.groupName }),
    title: groupGoalScopeText(inviteGoal, session.lang),
    text: t('groupGoal.homeInviteText', { date: formatGoalDate(parseGoalDateKey(inviteGoal.endKey), session.lang) }),
    onOpen: () => { setGroupsEntryTarget({ type: 'group', groupId: inviteGoal.groupId }); goToTab('groups') },
    onLater: () => { dismissChallengeInvite(inviteGoal.groupId, groupGoalStamp(inviteGoal)); setInviteDismissals(n => n + 1) },
  } : null
  // "Mudar só hoje" (trechos da Bíblia) não se aplica a plano por tema ou
  // de grupo; no cronológico vale.
  session.readingAltPlanActive = session.activePlan?.kind === 'theme' || session.activePlan?.kind === 'group'
  session.planExtraSplit = planOrder.extraSplit
  session.planReadingMinutes = stepMinutes.reading ?? null
  session.planBase = planBase
  // Os tempos de leitura que TODA tela mostra (src/plan/readingTimes.js): o
  // trecho de hoje (ou o que foi lido hoje) e o da próxima leitura. Num
  // plano alternativo (tema, cronológico, grupo) a fila de sempre não vale,
  // então a próxima cai no tamanho da sessão.
  // A parte de hoje do grupo que passa de um livro para outro: um trecho por
  // livro, na ordem ({ blockId, passage, keys }); null com um trecho só.
  session.todayParts = null
  if (groupPlan && session.activePlan.kind === 'fixed') {
    const mine = new Set(rangesChapters(groupPlan.ranges))
    const parts = orderedPlanSessions({ blocks, sessionsByBlock, ...fixedQueue })
      .filter(e => e.session.type !== 'reflection')
      .map(e => ({ blockId: e.block.id, passage: e.session, keys: sessionKeys(e.session).filter(k => mine.has(k)) }))
      .filter(p => p.keys.length > 0)
    if (parts.length > 1) session.todayParts = parts
  }
  {
    const entry = dailyRoutine?.[dateKey()] ?? null
    session.todayReadingMinutes = todayReadingMinutes({ todaySession: session.todaySession, dayEntry: entry, fallback: session.plan?.readingMinutes ?? null, completedSet: planCompletedSet })
    // Plano por tema com mais de um texto hoje (escolhidos à mão ou pela
    // meta): o tempo de hoje é a soma do que falta ler deles.
    if (session.activePlan?.kind === 'theme' && !entry?.reading && (session.activePlan.todayKeys?.length ?? 0) > 1 && session.activePlan.readingMinutes > 0) {
      session.todayReadingMinutes = session.activePlan.readingMinutes
    }
    const partsLeft = !entry?.reading ? session.todayParts?.filter(p => p.keys.some(k => !planCompletedSet.has(k))) : null
    if (partsLeft?.length) session.todayReadingMinutes = keysMinutes(partsLeft.flatMap(p => p.keys).filter(k => !planCompletedSet.has(k)))
    // O fim do plano (planEndMath.js): de quando em diante não há leitura,
    // e o que o cartão do fim diz.
    const readingDay = stepDays?.reading?.[(new Date().getDay() + 6) % 7] !== false
    const endOf = { planKind: session.activePlan.kind, hasNoPlan: session.hasNoPlan, finished: session.planFinished }
    session.readingOver = readingOverFrom({
      ...endOf, readingDoneToday: !!entry?.reading, readingDayToday: readingDay,
      // Lendo com o grupo, um dia pode ter mais de um trecho.
      left: groupPlan ? (groupPlan.next ? null : 1) : upcomingReadingSessions.length,
    })
    session.planEnd = planEndKind({ ...endOf, groupGoal: groupPlanGoal, todayKey })
    session.planEndGroup = session.planEnd === 'groupDone' || session.planEnd === 'groupEnded'
      ? { name: myGroups.find(g => g.groupId === groupPlanGoal.groupId)?.name ?? '', endKey: groupPlanGoal.endKey } : null
    if (session.readingOver === 'today') session.todayReadingMinutes = null
    // O título do trecho de hoje, só com o que falta ler (nada, com o plano
    // terminado).
    session.todayReadingTitle = session.todaySession && !session.planFinished && !session.todaySession.needsThemePick
      ? unreadPassageTitle(session.todaySession, planCompletedSet, session.lang)
      : ''
    if (session.todayParts && session.todayReadingTitle) {
      session.todayReadingTitle = (partsLeft?.length ? partsLeft : session.todayParts).map(p => unreadPassageTitle(p.passage, planCompletedSet, session.lang)).join(' · ')
    }
    // O trecho de hoje como a leitura do dia mostra (só os capítulos que
    // faltam, com os minutos do Meu Plano) — o mãos-livres lê exatamente ele.
    session.todayPassage = session.planFinished ? null : todayPassage(session.todaySession, planCompletedSet)
    // Mãos-livres: com a leitura de hoje já feita, ou num dia sem leitura,
    // a etapa fica de fora (antes lia e marcava o trecho de amanhã).
    session.readingDoneToday = !!entry?.reading
    // O que foi lido hoje no plano ("Êxodo 37–39"), para o passo já feito.
    session.readingDonePassage = doneReadingLabel(entry, session.lang)
    session.readingDayToday = readingDay
    // Plano por tema com vários textos hoje: o mãos-livres lê todos, na
    // ordem, só os capítulos que faltam (antes lia um só e o dia ficava
    // por fazer).
    // (Um trecho com capítulos já lidos no meio também vai em pedaços.)
    session.todayPassages = !entry?.reading && session.todayPassage?.runs
      // Os minutos vão no primeiro: a soma continua a do cartão de hoje.
      ? session.todayPassage.runs.map(([a, b], i) => ({ book: session.todaySession.book, bookEn: session.todaySession.bookEn, chStart: a, chEnd: b, type: 'reading', minutes: i ? 0 : session.todayPassage.minutes }))
      : null
    // (Ou a parte de hoje do grupo, com mais de um livro.)
    const themeKeys = session.activePlan?.todayKeys
    if (!entry?.reading && (themeKeys?.length ?? 0) > 1) {
      const list = themeKeys.map(k => {
        const i = k.lastIndexOf(':')
        const book = k.slice(0, i)
        const [a, b] = k.slice(i + 1).split('-').map(Number)
        if (!book || !Number.isFinite(a)) return null
        const passage = { book, bookEn: bookNameFor(book, 'en'), chStart: a, chEnd: Number.isFinite(b) ? b : a, type: 'reading' }
        let unread = false
        for (let ch = passage.chStart; ch <= passage.chEnd; ch++) if (!planCompletedSet?.has(`${book}:${ch}`)) unread = true
        if (!unread) return null
        const range = todayPassage(passage, planCompletedSet)
        return range ? { ...passage, chStart: range.chStart, chEnd: range.chEnd } : null
      }).filter(Boolean)
      // O tempo de todos vai no primeiro: a soma é a do cartão de hoje. (Sem
      // ele a etapa ficava "sem leitura hoje" e o mãos-livres pulava tudo.)
      session.todayPassages = list.length ? list.map((p, i) => ({ ...p, minutes: i ? 0 : session.todayReadingMinutes })) : null
    }
    session.nextReadingMinutes = nextReadingMinutes({ upcoming: goalIgnoresPlan || planId === 'none' ? null : upcomingReadingSessions, readingDoneToday: !!entry?.reading, readingDayToday: stepDays?.reading?.[(new Date().getDay() + 6) % 7] !== false, fallback: session.plan?.readingMinutes ?? null, completedSet: planCompletedSet })
    // Lendo com o grupo, a próxima leitura é a do dia seguinte de leitura
    // inteiro, mesmo que passe de um livro para outro.
    if (groupPlan && session.activePlan.kind === 'fixed') {
      const next = entry?.reading || !session.readingDayToday ? groupPlan.ranges : groupPlan.next
      session.nextReadingMinutes = keysMinutes(rangesChapters(next)) ?? session.nextReadingMinutes
    }
    // O título dessa próxima leitura, para o Hoje ("Próxima leitura: Gênesis
    // 43"). Vazio sem fila conhecida: sem plano, plano por tema ou terminado.
    const nextAt = entry?.reading || !session.readingDayToday ? 0 : 1
    const nextRanges = groupPlan ? (nextAt === 0 ? groupPlan.ranges : groupPlan.next) : null
    session.nextReadingTitle = session.planFinished || planId === 'none' ? ''
      : groupPlan ? (nextRanges?.length ? groupDayRangesText(nextRanges, session.lang) : '')
      : goalIgnoresPlan || !upcomingReadingSessions[nextAt] ? '' : unreadPassageTitle(upcomingReadingSessions[nextAt], planCompletedSet, session.lang)
  }
  session.guided = guidedFlow
    ? { steps: guidedFlow.steps, idx: guidedFlow.idx, total: guidedFlow.steps.length, step: guidedFlow.steps[guidedFlow.idx] }
    : null
  // Passos de hoje, na ordem (mesma conta de startGuidedRoutine acima) —
  // pras telas de execução (Oração 36b/36c, Reflexão 37a/37b) mostrarem
  // "passo N de M" certo mesmo fora do modo guiado (ex: Oração é o único
  // passo restante hoje, então nunca entra em guidedFlow — ver
  // startGuidedRoutine). Independe de session.guided de propósito.
  session.todaysSteps = todaysGuidedSteps()
  session.stepDaysReady = !!stepDays
  session.accountVersion = accountVersion
  // Fim de livro com a Reflexão de hoje por fazer: as duas viram uma só, na
  // página do fim do livro (ver goToTab e finishBookReflection).
  const planBooksOrdered = orderedPlanSessions({ blocks, sessionsByBlock, ...fixedQueue })
  session.bookReflection = mergedBookReflection({
    finished: bookFinishedToday(planBooksOrdered, planReadOf(session.todayRoutine)),
    planKind: session.activePlan.kind, hasNoPlan: session.hasNoPlan,
    todaysSteps: scheduledStepsToday(), todayRoutine: session.todayRoutine,
  })
  // A do último livro terminado que ficou por fazer: uma linha no Meu Plano,
  // sem cobrar (enquanto se junta com a de hoje, o caminho é o passo de hoje).
  session.pendingBookReflection = session.bookReflection ? null : pendingBookReflection({
    dailyRoutine, completedSet: planCompletedSet, start: session.planQueue?.start ?? null,
    planKind: session.activePlan.kind, hasNoPlan: session.hasNoPlan,
    reflectionOf: book => planBooksOrdered.find(e => e.session.type === 'reflection' && e.session.book === book) ?? null,
  })
  // MeuPlanoScreen.jsx/HomeScreen.jsx recomputam "passos de hoje" cada uma
  // com o próprio fetch de stepDays (não leem session.todaysSteps direto),
  // mas chamam a mesma stepsScheduledForWeekday pura — sem 4º argumento,
  // Leitura e Estudo são independentes (ver stepDaysMath.js).
  // Tier de acesso disponível pra toda tela (ver src/billing/entitlement.js).
  // hasPremium: rotina guiada, voz natural, mãos-livres, XP/conquistas,
  // cronológico, notas, comunidade. hasAI: recursos de IA.
  session.tier = entitlement.tier
  session.hasPremium = entitlement.hasPremium
  session.myGroups = myGroups
  session.hasAI = entitlement.hasAI
  // Teste grátis de 3 dias (trialStore.js): a faixa "faltam N dias" no Hoje
  // e o estado da tela de assinatura. null fora do teste.
  session.trial = entitlement.onTrial ? { daysLeft: entitlement.trialDaysLeft, endsAt: entitlement.trialEndsAt } : null
  // Constância semanal (redesign, etapa 4) — ver src/routine/routineStreak.js.
  // weekGoalDaysMet: dias já lidos esta semana. weeksInGoal: contador
  // histórico de semanas que bateram a meta (nunca reseta).
  session.weeklyGoalDays = weeklyGoalDays
  // Os 7 dias escolhidos (weekly_days) — o cartão SUAS SEMANAS do Hoje
  // (gamificação) desenha a semana atual com eles.
  session.weeklyDays = weeklyDays
  session.weekGoalDaysMet = computeWeekGoalProgress(dailyRoutine)
  // Cada semana pela meta que VALIA nela (o histórico), como o quadrado do
  // Hoje e as Conquistas — sem ele, mudar a meta mudava as semanas passadas
  // só na Comunidade e na imagem de compartilhar.
  session.weeksInGoal = goalHistory ? computeWeeksInGoalWithHistory(dailyRoutine, goalHistory, weeklyGoalDays) : computeWeeksInGoal(dailyRoutine, weeklyGoalDays)
  sessionRef.current = session

  // Trava o ref de visita assim que a aba vira ativa — feito aqui (não num
  // useEffect) pra já valer NESTE mesmo render, sem esperar o próximo ciclo
  // (senão a tela pisca em branco 1 frame na primeira visita, antes do ref
  // atualizar). Ver declaração de prayerVisitedRef/reflectionVisitedRef.
  if (activeTab === 'prayer') prayerVisitedRef.current = true
  if (activeTab === 'reflection') reflectionVisitedRef.current = true
  if (activeTab === 'notes') notesVisitedRef.current = true
  if (activeTab === 'studies') studiesVisitedRef.current = true

  // Livro/capítulo real que a Reflexão com perguntas geradas (10d, reskin
  // Bento) precisa pra ancorar as perguntas — diferente de
  // session.todaySession, que já pode ter avançado pro PRÓXIMO capítulo
  // assim que este foi marcado como lido (ver findPlanSession).
  // Vem direto no descriptor (ver onGoToReflectionFrom em JourneyScreen.jsx
  // e nos outros 4 lugares que montam o mesmo formato — pacote 36-37,
  // 37e, precisou de book/chStart/chEnd em TODOS eles, não só 'journey')
  // em vez de resolvido aqui por blockId+sessionId — sessionId sozinho é
  // AMBÍGUO (sessionsByBlock do plano fixo e browseSessionsByBlock da
  // navegação livre numeram sessões independentemente dentro do mesmo
  // bloco, então o mesmo id pode existir com book/chapter diferentes nos
  // dois; só quem monta o descriptor sabe de qual dos dois veio).
  // Só a leitura de hoje (ou a das últimas horas, para quem lê perto da
  // meia-noite): com o app aberto de um dia para o outro, a Reflexão falava
  // do capítulo de ontem. Sem ela, o que o dia registrou como lido no plano.
  const readJustNow = lastReadSession?.day === todayKey || Date.now() - (lastReadSession?.at ?? 0) < 3 * 3600 * 1000 ? lastReadSession : null
  const lastReadChapterInfo = (readJustNow?.type !== 'reflection' && readJustNow?.book)
    ? { book: readJustNow.book, bookEn: readJustNow.bookEn, chStart: readJustNow.chStart, chEnd: readJustNow.chEnd, words: readJustNow.words }
    : dayReading(dailyRoutine[todayKey], session.lang)

  // Próximo livro depois do atual, na ordem do plano — "Próximo: Êxodo, a
  // partir de quarta." (17b: o quadro sempre inclui quando a leitura
  // contínua volta a cair, mesmo cálculo de nextScheduledWeekday já usado
  // no tile "Volta {dia}" do Hoje). O "a partir de {dia}" já vem pronto
  // dentro do nome — os dois lugares que interpolam {book} (o cartão e a
  // imagem compartilhável) não precisam saber desse detalhe.
  const orderedSessions = blocks.flatMap(b => sessionsByBlock[b.id] ?? [])
  const bookEnFor = book => orderedSessions.find(x => x.book === book)?.bookEn ?? null
  const nextBookLabel = (() => {
    // Pela fila do plano (minha ordem, cronológico, AT/NT primeiro): a
    // ordem dos blocos é sempre a da Bíblia e dizia "Próximo: Marcos" a
    // quem lê Mateus → Salmos. Plano por tema ou de grupo não tem "próximo
    // livro" da leitura contínua.
    const bookOrder = session.planQueue?.bookOrder
    const cur = session.currentBlock?.book
    const idx = bookOrder ? bookOrder.indexOf(cur) : -1
    const nextBook = idx >= 0 ? bookOrder.slice(idx + 1).find(b => b !== cur) : null
    if (!nextBook) return null
    const name = bookNameFor(nextBook, session.lang)
    const todayIdx = (new Date().getDay() + 6) % 7
    const readingDays = stepDays?.reading
    const weekdayIdx = readingDays ? nextScheduledWeekday(readingDays, todayIdx) : null
    if (weekdayIdx == null) return name
    const weekday = (WEEKDAY_FULL[session.lang] ?? WEEKDAY_FULL.pt)[weekdayIdx]
    return t('recap.nextBookFromWeekday', { book: name, weekday }, session.lang)
  })()
  function closeRecap() {
    if (monthRecap) markRecapShown(monthRecap.month).catch(() => {})
    setMonthRecap(null)
    goBack()
  }
  async function saveRecapToLibrary() {
    if (!monthRecap) return
    const label = book => (session.lang === 'en' ? (bookEnFor(book) || book) : book)
    const { title, parts } = recapSummary(monthRecap, session.lang, label)
    const text = [title, parts.join(' · ')].filter(Boolean).join('\n')
    await saveNote(authUser.email, `recap:${monthRecap.month}`, text, { sessionTitle: t('recap.libraryTitle', { month: monthLabel(monthRecap.month, session.lang) }, session.lang) })
  }
  async function shareRecap({ verseText, title }) {
    if (!monthRecap) return
    const lang = session.lang
    const L = (k, vars) => t(`recap.${k}`, vars, lang)
    // Os mesmos números da tela; na imagem os minutos de "9h05" vão na unidade.
    const tiles = recapTiles(monthRecap, lang).map(x => ({ num: x.num, unit: x.unit ? `${x.unit}${x.rest ?? ''}` : undefined, label: x.label, accent: x.accent }))
    const tv = monthRecap.topVerse
    const verse = tv && verseText ? { label: L('topVerse'), text: verseText, ref: `${lang === 'en' ? (tv.bookEn || tv.book) : tv.book} ${tv.chapter}:${tv.verse}` } : null
    const month = monthLabel(monthRecap.month, lang)
    const blob = await renderRecapImage({ month, title, tiles, verse, next: nextBookLabel ? L('next', { book: nextBookLabel }) : null }).catch(() => null)
    const summary = [title, ...recapSummary(monthRecap, lang, book => book).parts].join(' · ')
    await shareRecapImage(blob, { title: month, text: L('shareText', { month, summary }) })
  }

  // Turno 41, Bloco 3 — resolvidos aqui (não em estado à parte) pra nunca
  // dessincronizar com aiStudies: 41d sempre mostra o dia atual de
  // verdade; 41e mostra o dia que acabou de ser concluído (ver
  // justCompletedStudyDay, limpo ao sair de 41e).
  const activeStudyForDay = aiStudies.find(s => s.id === activeStudyId)
  const currentDay = activeStudyForDay ? currentDayOf(activeStudyForDay) : null
  const justCompletedStudy = justCompletedStudyDay ? aiStudies.find(s => s.id === justCompletedStudyDay.studyId) : null
  const reviewStudy = reviewStudyId ? aiStudies.find(s => s.id === reviewStudyId) : null
  const readDayStudy = readStudyDay ? aiStudies.find(s => s.id === readStudyDay.studyId) : null
  const justCompletedDayIndex = justCompletedStudy?.sessions?.findIndex(s => s.id === justCompletedStudyDay?.dayId) ?? -1
  const justCompletedDay = justCompletedDayIndex >= 0 ? justCompletedStudy.sessions[justCompletedDayIndex] : null
  // Próximo passo de hoje ainda não feito (pro rodapé "Continuar meu
  // plano" de 41e) — mesma conta de stepMinutesAll em HomeScreen.jsx.
  const nextRoutineStepKey = (session.todaysSteps ?? []).find(k => !session.todayRoutine?.[k])
  const nextStepMinutesByKey = { prayer: session.plan?.prayerMinutes, reading: session.todayReadingMinutes ?? session.plan?.readingMinutes, study: stepMinutes?.study ?? 15, reflection: session.plan?.reflectionMinutes }
  const nextRoutineStepInfo = nextRoutineStepKey
    ? { label: t(`home.routine${nextRoutineStepKey[0].toUpperCase()}${nextRoutineStepKey.slice(1)}`, undefined, session.lang), minutes: nextStepMinutesByKey[nextRoutineStepKey] }
    : null

  // Grupo que a pessoa modera — mesma derivação de GroupAdminScreen.jsx
  // (42i), reaproveitada aqui pras telas de Bloco 3 (42m/42n/42o), que só
  // são alcançáveis a partir do painel daquele mesmo grupo.
  // Com mais de um grupo moderado, vale o escolhido no painel (adminGroupId).
  const moderatedGroups = myGroups.filter(g => g.myRole === 'moderator')
  const myModeratorGroup = moderatedGroups.find(g => g.groupId === adminGroupId) ?? moderatedGroups[0] ?? myGroups[0]

  // "Organizar a leitura" aberta de dentro do Ajustar plano: os dias e os
  // minutos da leitura são os do RASCUNHO do Ajustar (ainda não salvo), e
  // mudar os dias lá mexe no mesmo rascunho — as duas telas mostram sempre
  // os mesmos dias, minutos e previsão de término (pedido dela, 2026-12-20).
  const organizeFromAdjust = tabHistory[tabHistory.length - 1] === 'adjustPlan' && !!adjustDraft?.draft?.enabled?.reading
  const organizeDraftReading = organizeFromAdjust
    ? { days: adjustDraft.draft.stepDays.reading, minutes: adjustDraft.draft.minutes.reading }
    : null
  function setDraftReadingDays(days) {
    setAdjustDraft(prev => (prev?.draft ? { ...prev, draft: { ...prev.draft, stepDays: { ...prev.draft.stepDays, reading: days } } } : prev))
  }

  const screens = {
    // Rodada 34 (2026-09-07, handoff-hoje-34/HANDOFF-34a-hoje.md) — Hoje
    // reescrita de novo: plano de hoje → versículo → aplicação de ontem →
    // esta semana (com tempo por passo) → mensagens/métricas → resumo da
    // semana. Substitui de vez a 3c (decisão anterior, mesmo dia) — a 3c
    // era mais simples que este quadro, não o contrário, então não houve
    // conflito entre as duas decisões, só uma sequência.
    home: <HomeScreen
      waitingStudy={waitingStudy} onOpenWaiting={openWaitingStudy}
      challengeInvite={homeChallengeInvite}
      onOpenGroupActivities={groupId => { setGroupsEntryTarget({ type: 'group', groupId, view: 'activities' }); goToTab('groups') }}
      onOpenGroupReading={groupReadingOn ? () => { setGroupsEntryTarget({ type: 'group', groupId: groupReadingOn.groupId }); goToTab('groups') } : undefined}
      session={session} authUser={authUser} completedSet={completedSet} stepMinutes={stepMinutes} onReadToday={continueToday} onLeaveGroupReading={() => chooseGroupReading(null)} todayKey={todayKey}
      weeklySummaries={weeklySummaries} onNavigate={navigateTo}
      onOpenProfile={() => setProfileOpen(true)}
      onOpenWeeklySummary={() => openWeeklySummary()}
      onOpenBiblePassage={openBiblePassage} onOpenSermonNote={openSermonNoteFromHome}
      onOpenNote={openNoteFromHome} onOpenStudy={() => openLibraryStudy(activeStudyId)} canJoinGroups={!disabledTabs.includes('groups')}
      applicationRefreshKey={applicationRefreshVersion}
      active={activeTab === 'home'}
      onOpenSuaBiblia={() => goToTab('suaBiblia')}
      onOpenEstante={() => openEstante()}
      onOpenTrilha={() => goToTab('trilha')}
      gamification={gamification}
      bell={isDesktop ? null : <NotificationBell variant="header" pendingCount={pendingSocialCount} onNavigate={navigateTo} onOpenNotice={openNotice} refreshKey={noticesVersion} lang={session.lang} />}
      primeirosPassos={checklistVisible(tutorial)
        ? <PrimeirosPassos tutorial={tutorial} lang={session.lang} onItem={handleChecklistItem} onHide={() => updateTutorial(st => ({ ...st, checklistHidden: true }))} />
        : null}
    />,
    // Gamificação (handoff-gamificacao-43-46) — Sua Bíblia (G2), aberta
    // pelo cartão SUA BÍBLIA do Hoje. Tela empilhada sem barra de abas,
    // mesmo padrão de metrics.
    suaBiblia: <SuaBibliaScreen session={session} completedSet={completedSet} onBack={goBack} onOpenBook={openBibleBook} onOpenSelo={openSelo} onOpenEstante={id => openEstante(id)} onRestartReading={handleResetProgress} />,
    // Minhas conquistas (G5), uma família (G6) e o parabéns (G4).
    conquistas: <ConquistasScreen session={session} completedSet={completedSet} gamification={gamification} onBack={goBack} onOpenFamilia={id => { setFamiliaId(id); goToTab('familia') }} onOpenEstante={() => openEstante()} onSeen={markGamificationSeen} />,
    familia: familiaId ? <FamiliaScreen familyId={familiaId} session={session} completedSet={completedSet} gamification={gamification} onBack={goBack} /> : null,
    novaConquista: pendingCelebration && pendingCelebration.kind !== 'livro' && pendingCelebration.kind !== 'trilha'
      ? <NovaConquistaScreen celebration={pendingCelebration} data={pendingCelebration.data} userName={session.userName} onContinue={() => finishCelebration('home')} onOpenConquistas={() => finishCelebration('conquistas')} />
      : null,
    // Trilha na montanha: Sua trilha, o mapa e o parabéns de parada nova.
    // Só Premium (pedido dela, 2026-12-09). A conta da trilha continua
    // correndo pra todo mundo desde a entrada (ensureJourneyStarted), então
    // quem assina já encontra os passos que deu — só a tela fica travada.
    trilha: hasPremium
      ? <TrilhaScreen session={session} completedSet={completedSet} gamification={gamification} onBack={goBack} onOpenMap={() => goToTab('mapaTrilha')} />
      : <PremiumRequired feature="trilha" lang={session.lang} onNavigate={navigateTo} />,
    mapaTrilha: hasPremium
      ? <MapaTrilhaScreen session={session} completedSet={completedSet} gamification={gamification} onBack={goBack} />
      : <PremiumRequired feature="trilha" lang={session.lang} onNavigate={navigateTo} />,
    novaParada: pendingCelebration && pendingCelebration.kind === 'trilha'
      ? <NovaParadaScreen celebration={pendingCelebration} data={pendingCelebration.data} onContinue={() => finishCelebration('home')} onOpenTrilha={() => finishCelebration('trilha')} />
      : null,
    // Selos: Livro completo (G8), Minha estante (G9) e Um selo (G10).
    livroCompleto: pendingCelebration && pendingCelebration.kind === 'livro'
      ? <LivroCompletoScreen nome={pendingCelebration.nome} data={pendingCelebration.data} onVerEstante={() => { setPendingCelebration(null); pendingCelebrationRef.current = null; openEstante() }} onContinuar={() => finishCelebration('home')} />
      : null,
    estante: <EstanteScreen session={session} completedSet={completedSet} gamification={gamification} scrollToBlock={estanteScroll} onBack={goBack} onOpenSelo={openSelo} onOpenBook={openBibleBook} onOpenBookAt={openBookAt} />,
    selo: seloBook ? <SeloScreen nome={seloBook} session={session} gamification={gamification} onBack={goBack} onReadAgain={readBookAgain} onOpenNotes={book => openLibraryAt({ type: 'nota', book })} onOpenReflection={noteKey => openLibraryAt({ itemKey: `reflexao:${noteKey}` })} /> : null,
    // Turno 35, Bloco 2 (handoff-meu-plano-35/) — 35a/35b substituem a 4b
    // por inteiro: rotina do dia consumindo o modelo novo (step_days,
    // estudo com dias/minutos próprios, ordem de leitura) nascido no Bloco 1.
    routine: hasPremium
      ? <MeuPlanoScreen session={session} waitingStudy={waitingStudy} onOpenWaiting={openWaitingStudy} completedSet={planCompletedSet} stepMinutes={stepMinutes} onNavigate={navigateTo} onStartGuided={startGuidedRoutine} onEndStudy={() => selectActiveStudy(null)} onOpenSeuPlano={() => goToTab('seuPlano')} onOpenBookReflection={openPendingBookReflection} onLeaveGroupReading={() => chooseGroupReading(null)} />
      // No grátis a aba é o plano de leitura que sai da meta (sem trava).
      : <MeuPlanoGratisScreen session={session} completedSet={planCompletedSet} stepMinutes={stepMinutes} upcomingSessions={upcomingReadingSessions} onNavigate={navigateTo} onReadToday={continueToday} onOpenBookReflection={openPendingBookReflection} />,
    // "Seu plano" (handoff-meu-plano-47, P6) — push a partir da linha
    // "Seu plano" do Meu Plano; sem barra de abas.
    // Minha meta de leitura — grátis e Premium (sem trava).
    readingGoal: <TempoLeituraScreen session={session} completedSet={planCompletedSet} stepMinutes={stepMinutes} stepDays={stepDays} onSave={saveReadingTime} onBack={goBack} />,
    seuPlano: <SeuPlanoScreen session={session} onOpenProfile={() => setProfileOpen(true)} completedSet={planCompletedSet} stepMinutes={stepMinutes} onBack={goBack} onNavigate={navigateTo} onChangeDays={() => { setAdjustOpenStep('reading'); navigateTo('adjustPlan') }} />,
    // Turno 35, Bloco 1 (handoff-meu-plano-35/) — 35c substitui a 5a por
    // inteiro: passos com dias próprios em vez de um "ritmo da semana" só;
    // "onde começar/ordem/ritmo" e "estudo atual/banco/dias" saíram pras
    // telas próprias readingOrganize (35i) e studyOrganize (35j) abaixo.
    adjustPlan: hasPremium
      ? <AjustarPlanoScreen session={session} onOpenProfile={() => setProfileOpen(true)} completedSet={planCompletedSet} stepMinutes={stepMinutes} draftState={adjustDraft} onDraftChange={setAdjustDraft} onClearDraft={() => setAdjustDraft(null)} onSave={saveAdjustedPlan} onChooseGroupReading={chooseGroupReading} onNavigate={navigateTo} onBack={goBack} initialOpenStep={adjustOpenStep} scrollToDays={!!adjustOpenStep} key={adjustOpenStep ?? 'fechado'} />
      : <PremiumRequired feature="routine" lang={session.lang} onNavigate={navigateTo} />,
    readingOrganize: hasPremium
      ? <ReadingOrganizeScreen session={session} learnedPace={learnedPace} onLearnedPace={on => setLearnedPace(p => ({ samples: [], ...p, on }))} completedSet={planCompletedSet} blocks={blocks} bookChapterCounts={bookChapterCounts} stepMinutes={stepMinutes} bibleOrderMode={bibleOrderMode} customBookOrder={customBookOrder} planPosition={planPosition} readingOrder={readingOrder} onSaveBibleOrderMode={saveBibleOrderModeByHand} onSaveCustomBookOrder={saveCustomBookOrderByHand} onReadingDaysChanged={recalcGoalForReadingDays} onSetStartPosition={applyReadingStartPosition} onBack={goBack} draftReading={organizeDraftReading} onDraftReadingDays={setDraftReadingDays} onChooseGroupReading={chooseGroupReading} />
      : <PremiumRequired feature="routine" lang={session.lang} onNavigate={navigateTo} />,
    studyOrganize: hasPremium
      ? <StudyOrganizeScreen session={session} onEndStudy={() => selectActiveStudy(null)} onStepDaysChanged={next => setStepDaysState(prev => (prev ? { ...prev, study: next.study } : prev))} onNavigate={navigateTo} onBack={goBack} onOpenStudyDetail={() => goToTab('studyDetail')} />
      : <PremiumRequired feature="routine" lang={session.lang} onNavigate={navigateTo} />,
    aiSettings: !session.hasAI
      ? <PremiumRequired feature="ai" lang={session.lang} onNavigate={navigateTo} />
      : <AiSettingsScreen session={session} onBack={goBack} />,
    contact: <ContactScreen session={session} authUser={authUser} onBack={goBack} />,
    blockedPeople: <PessoasBloqueadasScreen lang={session.lang} onBack={goBack} />,
    applicationPhrases: <ApplicationPhrasesScreen session={session} authUser={authUser} onBack={goBack} onApplicationChanged={bumpApplicationRefresh} />,
    // "Esta semana" por dentro (pedido dela, 2026-09-15) — aberta pelo
    // cartão ESTA SEMANA da Home (Bloco 5, HomeScreen.jsx).
    themePlan: !session.hasAI
      ? <PremiumRequired feature="ai" lang={session.lang} onNavigate={navigateTo} />
      : <ThemePlanScreen onTextOpenChange={setPlanTextOpen} stepMinutes={stepMinutes} onApplicationChanged={bumpApplicationRefresh} onOpenGroupRoom={openChapterRoom} onExitReading={leaveReader} session={session} authUser={authUser} quota={isAdmin ? { ...studyQuota([]), exhausted: false } : studyQuota([...aiStudies, ...themePlans], studyGenerations)} completedSet={completedSet} plans={themePlans} isAdmin={isAdmin} onPlansChanged={setThemePlans} autoOpenPlanId={themeAutoOpenId} autoOpenKeys={themeAutoOpenKeys} onToggleSession={toggleSession} onToggleChapter={toggleChapter} onNavigate={navigateTo} onCreateStudy={() => navigateTo('addStudy')} onGoToReflectionFrom={goToReflectionFrom} onBack={goBack} />,
    // 26e — entrada real de "Adicionar estudo" (pelo botão "Criar" em Meu
    // Plano/MeuPlanoScreen.jsx): prontos + banco da comunidade não pedem IA
    // nenhuma, só o cartão "Criar com a IA" lá dentro pede session.hasAI —
    // por isso esta aba só trava por hasPremium (a rotina inteira já é
    // hasPremium), não por hasAI.
    // Turno 35, Bloco 4 — 35h substitui por inteiro o addStudy antigo.
    addStudy: !hasPremium
      ? <PremiumRequired feature="routine" lang={session.lang} onNavigate={navigateTo} />
      : <AddStudyScreen
          session={session}
          waitingStudy={waitingStudy} onOpenWaiting={openWaitingStudy}
          onBack={goBack}
          // Vindo do cartão "Estudos" da Biblioteca, o cabeçalho traz a lupa
          // da aba (handoff-biblioteca-55 §5).
          onOpenSearch={tabHistory[tabHistory.length - 1] === 'notes' ? () => { setLibrarySearchRequest({ type: 'estudo' }); goBack() } : null}
          onCreateStudy={() => navigateTo('createAiStudy')}
          onChangeStudyDays={() => navigateTo('studyOrganize')}
          onOpenPreview={handleOpenStudyPreview}
          onOpenMyStudy={openLibraryStudy}
          onOpenPublicBank={() => navigateTo('publicStudies')}
          onOpenStudyDetail={() => goToTab('studyDetail')}
          // Um estudo do catálogo já começado (em Salvos) abre na tela dele.
          onOpenCatalogStudy={id => { setLibraryOpenStudyId(id); navigateTo('studies') }}
        />,
    // Turno 41, 41i — "Banco público" (busca por situação, chips de tema).
    // Mesma trava de addStudy (rotina inteira é hasPremium).
    publicStudies: !hasPremium
      ? <PremiumRequired feature="routine" lang={session.lang} onNavigate={navigateTo} />
      : <PublicStudiesScreen
          session={session}
          onBack={goBack}
          onOpenPreview={handleOpenStudyPreview}
          onGoToSaved={() => navigateTo('addStudy')}
        />,
    // Etapa 10 (22a/22b) — fluxo ANTIGO (theme_plans/activeAltPlan.theme),
    // mantido pra quem ainda chega por ThemePlanScreen.jsx. Turno 35,
    // Bloco 4 não navega mais pra cá — ver createAiStudy/studyProposalNew.
    createStudy: !session.hasAI
      ? <PremiumRequired feature="ai" lang={session.lang} onNavigate={navigateTo} />
      : <CreateStudyScreen session={session} onBack={goBack} onGenerated={reviewGeneratedStudy} />,
    studyProposal: generatedStudyPlan
      ? <StudyProposalScreen session={session} plan={generatedStudyPlan} onBack={goBack} onRefazer={refazerGeneratedStudy} onSaveForLater={saveStudyForLater} onStart={startGeneratedStudy} />
      : null,
    // Turno 35, Bloco 4 — 35d/35e (fluxo novo: ai_studies/selectActiveStudy).
    // `quota` (turno 41, 41b "cartão do limite") soma ai_studies + theme_plans
    // — mesma conta de api/generate-theme-plan.js (a cota é por CONTA, não
    // por mecanismo). Conta admin nunca esgota (mesma isenção do servidor).
    createAiStudy: !session.hasAI
      ? <PremiumRequired feature="ai" lang={session.lang} onNavigate={navigateTo} />
      : <CreateAiStudyScreen session={session} quota={isAdmin ? { ...studyQuota([]), exhausted: false } : studyQuota([...aiStudies, ...themePlans], studyGenerations)} waitingStudy={waitingStudy} onOpenWaiting={openWaitingStudy} onBack={goBack} onGeneratePersonal={handleGeneratePersonalStudy} />,
    studyProposalNew: !aiStudyDraft
      ? null
      : <StudyProposalNewScreen
          session={session} plan={aiStudyDraft} mode={aiStudyDraft.mode}
          hasPremium={hasPremium} onUpgrade={() => navigateTo('upgrade')}
          onBack={goBack} quota={isAdmin ? null : studyQuota([...aiStudies, ...themePlans], studyGenerations)} onDiscard={aiStudyDraft.draftId ? handleDiscardAiStudyDraft : null}
          onRefazer={handleRefazeAiStudyDraft} onSwapDay={handleSwapAiStudyDay}
          onSaveForLater={handleSaveAiStudyForLater}
          onStart={aiStudyDraft.mode === 'preview' ? handleStartPreviewStudy : handleStartAiStudy}
        />,
    // Turno 41, Bloco 3 — 41d "O dia do estudo, aberto". `activeStudyForDay`/
    // `currentDay` resolvidos aqui (não guardados à parte) porque o dia
    // "atual" É sempre o mais recente incompleto — nunca dessincroniza.
    studyDay: !hasPremium
      ? <PremiumRequired feature="routine" lang={session.lang} onNavigate={navigateTo} />
      : !activeStudyForDay || !currentDay?.day
      ? null
      : <StudyDayScreen
          session={session} authUser={authUser} study={activeStudyForDay}
          day={currentDay.day} dayIndex={currentDay.index} totalDays={currentDay.total}
          onBack={() => { if (guidedFlowRef.current?.steps[guidedFlowRef.current.idx] === 'study') exitGuidedRoutine(); goBack() }}
          onOpenBiblePassage={openBiblePassage}
          onStudyUpdated={setAiStudies}
          onStudyTime={addStudyTime}
          onCompleted={handleStudyDayCompleted}
          onSavedForLater={() => { exitGuidedRoutine(); goToTab('routine') }}
        />,
    // 41e "Fim do dia do estudo" — `justCompletedDay` é o dia que ACABOU
    // de ser concluído (guardado em justCompletedStudyDay na hora, ver
    // handleStudyDayCompleted), não o "atual" (que já é o seguinte).
    studyDayComplete: !hasPremium
      ? <PremiumRequired feature="routine" lang={session.lang} onNavigate={navigateTo} />
      : !justCompletedDay
      ? null
      : <StudyDayCompleteScreen
          session={session} authUser={authUser} study={justCompletedStudy}
          day={justCompletedDay} dayIndex={justCompletedDayIndex} totalDays={justCompletedStudy?.sessions?.length ?? 0}
          stepDays={stepDays} nextStep={nextRoutineStepInfo}
          onStudyUpdated={setAiStudies}
          onContinuePlan={() => { setJustCompletedStudyDay(null); continueStudyDayToNextStep() }}
          onFinishHere={() => { setJustCompletedStudyDay(null); exitGuidedRoutine(); goToTab('routine') }}
        />,
    // 41g "Estudo concluído" — substitui 41e no último dia (M de M, ver
    // handleStudyDayCompleted). Reusa justCompletedStudy/justCompletedDay
    // já resolvidos acima pra 41e (mesmo studyId/dayId, a diferença é só
    // qual tela renderiza).
    studyComplete: !hasPremium
      ? <PremiumRequired feature="routine" lang={session.lang} onNavigate={navigateTo} />
      : !justCompletedDay
      ? null
      : <StudyCompleteScreen
          session={session} authUser={authUser} study={justCompletedStudy} returnedDays={returnedStudyDays}
          day={justCompletedDay} dayIndex={justCompletedDayIndex} onStudyUpdated={setAiStudies}
          onChooseAnother={() => { setJustCompletedStudyDay(null); setReturnedStudyDays(null); exitGuidedRoutine(); goToTab('addStudy') }}
          onOnlyReadingForNow={() => { setJustCompletedStudyDay(null); setReturnedStudyDays(null); exitGuidedRoutine(); goToTab('routine') }}
          onBackToPlan={() => { setJustCompletedStudyDay(null); setReturnedStudyDays(null); exitGuidedRoutine(); goToTab('routine') }}
          // Ainda há passos hoje (ex.: a reflexão): "Continuar meu dia"
          // segue para eles, no modo guiado ou não — antes a tela só
          // levava ao plano e desfazia o modo guiado.
          nextStep={nextRoutineStepInfo}
          onContinueDay={() => { setJustCompletedStudyDay(null); setReturnedStudyDays(null); continueStudyDayToNextStep() }}
        />,
    // 41f "O estudo por dentro" — só o Estudo do formato novo chega aqui
    // (o antigo continua no "Ver os 7 dias" inline de StudyOrganizeScreen
    // .jsx). `activeStudyForDay` já é o mesmo resolvido pra 41d.
    studyDetail: !hasPremium
      ? <PremiumRequired feature="routine" lang={session.lang} onNavigate={navigateTo} />
      : !activeStudyForDay
      ? null
      : <StudyDetailScreen
          session={session} study={activeStudyForDay} stepDays={stepDays}
          onBack={goBack} onOpenDay={() => goToTab('studyDay')} onOpenDoneDay={openStudyDayRead}
          onChangeStudyDays={() => navigateTo('studyOrganize')}
          onPause={() => { selectActiveStudy(null); goBack() }}
          onSwitchStudy={() => goToTab('addStudy')}
        />,
    // O mesmo "por dentro" para um estudo concluído ou parado, em leitura:
    // cada dia feito abre, e o rodapé tem "Fazer de novo" ou "Continuar".
    // Se ele voltou a ser o estudo em andamento, é o 41f de sempre.
    studyReview: !hasPremium
      ? <PremiumRequired feature="routine" lang={session.lang} onNavigate={navigateTo} />
      : !reviewStudy
      ? null
      : <StudyDetailScreen
          session={session} study={reviewStudy} stepDays={stepDays}
          review={reviewStudy.id !== activeStudyId || studyFinished(reviewStudy)}
          onBack={goBack} onOpenDay={() => goToTab('studyDay')} onOpenDoneDay={openStudyDayRead}
          onStart={() => startStudyFrom(savedStudyPreview(reviewStudy))}
          onChangeStudyDays={() => navigateTo('studyOrganize')}
          onPause={() => { selectActiveStudy(null); goBack() }}
          onSwitchStudy={() => goToTab('addStudy')}
        />,
    // Um dia já feito, em leitura: o que a pessoa escreveu e o ensino.
    studyDayRead: !hasPremium
      ? <PremiumRequired feature="routine" lang={session.lang} onNavigate={navigateTo} />
      : !readDayStudy?.sessions?.[readStudyDay.dayIndex]
      ? null
      : <StudyDayReadScreen
          session={session} study={readDayStudy} dayIndex={readStudyDay.dayIndex}
          onBack={goBack} onOpenBiblePassage={openBiblePassage}
        />,
    // Leitor do plano de grupo já aceito (aberto por "Continuar sessão",
    // ver continueToday). Plano de grupo novo não se envia mais: ler junto
    // é a meta de leitura do grupo (groupGoalMath.js).
    // null quando não há plano (ex: o moderador trocou o próprio plano):
    // o goBack pula a entrada em vez de voltar pra uma tela vazia.
    groupPlanReader: (() => {
      const plan = readerGroupPlan ?? groupPlans.find(p => p.id === activeAltPlan?.planId)
      return plan
        ? <GroupPlanReaderScreen session={session} authUser={authUser} stepMinutes={stepMinutes} onApplicationChanged={bumpApplicationRefresh} onOpenGroupRoom={openChapterRoom} completedSet={completedSet} plan={plan} onToggleSession={toggleSession} onToggleChapter={toggleChapter} onNavigate={navigateTo} onBack={leaveReader} onGoToReflectionFrom={goToReflectionFrom} />
        : null
    })(),
    chronologicalPlan: !hasPremium
      ? <PremiumRequired feature="generic" lang={session.lang} onNavigate={navigateTo} />
      : <ChronologicalPlanScreen onTextOpenChange={setPlanTextOpen} stepMinutes={stepMinutes} onApplicationChanged={bumpApplicationRefresh} onOpenGroupRoom={openChapterRoom} onExitReading={leaveReader} onFinishBookReflection={finishBookReflection} session={session} authUser={authUser} completedSet={planCompletedSet} paceId={session.activePlan.paceId ?? 'standard'} autoOpenMovementId={chronoAutoOpenMovementId} autoOpenPassage={chronoPassage} onToggleSession={toggleSession} onToggleChapter={toggleChapter} onNavigate={navigateTo} onGoToReflectionFrom={goToReflectionFrom} onBack={goBack} />,
    journey: <JourneyScreen onOpenSuaBiblia={() => goToTab('suaBiblia')} onOpenSelo={openSelo} onCelebrateNow={celebrateGamificationNow} session={session} authUser={authUser} stepMinutes={stepMinutes} blocks={blocks} sessionsByBlock={sessionsByBlock} browseSessionsByBlock={browseSessionsByBlock} completedSet={completedSet} onToggleSession={toggleSession} onToggleChapter={toggleChapter} onMarkChaptersManually={markChaptersManuallyFor} initialBlockId={activeBlockId} entryMode={journeyEntryMode} resumePassage={journeyPassage} forceChapterContext={forceChapterContextNext} browseJumpTarget={browseJumpTarget} onBrowseJumpConsumed={() => setBrowseJumpTarget(null)} onLeaveToOrigin={goBack} originRef={bibleOriginRef} onNavigate={navigateTo} onContinueSession={continueToday} onMovePlan={movePlanTo} onOpenTodayPart={openTodayPart} onGoToReflectionFrom={goToReflectionFrom} onFinishBookReflection={finishBookReflection} onApplicationChanged={bumpApplicationRefresh} onExitReading={() => { exitGuidedRoutine(); setJourneyEntryMode('overview'); goBack() }} onOpenGroupRoom={target => { setChapterRoom(target); goToTab('chapterRoom') }} onPastRootChange={setJourneyPastRoot} onViewChange={setJourneyView} onBuildThemeStudy={buildThemeStudy} onOpenSermonNote={resumeSermonNote} />,
    // A anotação longa (handoff-biblioteca-55 §7A): a página de escrever
    // (N2) — uma nova ou o rascunho em andamento — e a anotação guardada
    // (N5), ao finalizar e ao tocar numa já finalizada na Biblioteca.
    sermonNote: <PaginaDeAnotacao lang={session.lang} groups={myGroups} target={noteTarget} canSummarize={!!session.hasAI} onClose={closeSermonNote} onOpenBiblePassage={openBiblePassage} onNoteTargetChange={setNoteTarget} />,
    // A nota em um versículo (N4), fora da leitura da Bíblia.
    verseNote: <NotaDeVersiculoScreen lang={session.lang} groups={myGroups} highlightId={verseNoteTarget.highlightId ?? null} onClose={goBack} />,
    groups:  !meetsMinAge ? <MinAgeRestricted lang={session.lang} />
      : !hasPremium ? <PremiumRequired feature="groups" lang={session.lang} onNavigate={navigateTo} />
      : <GroupsScreen session={session} authUser={authUser} avatarUrl={myAvatarUrl} onAvatarChange={setMyAvatarUrl} pendingGroupPlanInvites={pendingGroupPlanInvites} onRespondGroupPlanInvite={respondToGroupPlanInvite} onSocialChange={refreshSocialState} onOpenGroupRoom={target => { setChapterRoom(target); goToTab('chapterRoom') }} onOpenBiblePassage={openBiblePassage} onOpenMessages={() => goToTab('groupMessages')} onOpenProfile={() => setProfileOpen(true)} onOpenGroupAdmin={openGroupAdmin} onOpenGroupStudy={openGroupStudy} onReadPlan={continueToday} onOpenAdjustPlan={() => navigateTo('adjustPlan')} onGroupGoalChanged={() => setGroupGoalVersion(n => n + 1)} onChooseGroupReading={chooseGroupReading} groupGoalProgress={groupGoalProgress} onMarkGroupReading={markGroupDayRead} onUnmarkGroupReading={unmarkGroupDayRead} readingDays={stepDays?.reading ?? weeklyDays} entryTarget={groupsEntryTarget} onEntryTargetConsumed={() => setGroupsEntryTarget(null)} />,
    // Caixa de mensagens (33b) — página própria, aberta pelo sino de 33a;
    // "Ver" num grupo/pedido de amizade volta pra Comunidade (groups) já
    // no lugar certo, via groupsEntryTarget acima.
    groupMessages: !meetsMinAge ? <MinAgeRestricted lang={session.lang} />
      : !hasPremium ? <PremiumRequired feature="groups" lang={session.lang} onNavigate={navigateTo} />
      : <MessagesScreen session={session} onBack={goBack} onOpenGroupRoom={target => { setChapterRoom(target); goToTab('chapterRoom') }} onOpenGroup={groupId => { setGroupsEntryTarget({ type: 'group', groupId }); goToTab('groups') }} onOpenFriends={() => { setGroupsEntryTarget({ type: 'friends' }); goToTab('groups') }} onOpenBiblePassage={openBiblePassage} />,
    // "Minhas métricas" (30b/30c, Bloco 7) — quadrado "Minhas métricas" da
    // Home (34a) e Perfil (19a). Não tem gate de hasPremium: é a mesma
    // info de "progresso básico". "Sua caminhada" (ProgressScreen.jsx, aba
    // `stats`) saiu de vez em 2026-09-07 (rodada 34) — já estava
    // supersedida por esta tela, e o handoff pede pra apagar qualquer
    // "Progresso"/"Sua caminhada" que ainda existisse.
    metrics: <MetricsScreen session={session} completedSet={completedSet} onOpenSuaBiblia={() => navigateTo('suaBiblia')} stepMinutes={stepMinutes} hasWeeklySummary={weeklySummaries.length > 0} onNavigate={navigateTo} onBack={goBack} />,
    // Progresso por bloco e o PDF fazem parte das métricas completas (Premium).
    metricsBlocks: hasPremium
      ? <MetricsBlocksScreen session={session} completedSet={completedSet} onBack={goBack} />
      : <PremiumRequired feature="metrics" lang={session.lang} onNavigate={navigateTo} />,
    // Sala do capítulo (17a) — aberta pelo botão "Grupo" da leitura (17c).
    chapterRoom: chapterRoom
      ? <ChapterRoomScreen
          group={chapterRoom.group} book={chapterRoom.book} bookEn={chapterRoom.bookEn} chapter={chapterRoom.chapter}
          // Leu na Bíblia ou na leitura deste grupo (o mesmo critério do
          // banco, has_read_chapter — migration 0125).
          completed={completedSet.has(`${chapterRoom.book}:${chapterRoom.chapter}`) || !!groupGoalProgress?.[chapterRoom.group.groupId ?? chapterRoom.group.id]?.has(`${chapterRoom.book}:${chapterRoom.chapter}`)}
          // O papel vem dos grupos da pessoa: nem toda entrada (a tela do
          // grupo, as Mensagens) manda myRole junto com o grupo.
          isModerator={chapterRoom.group.myRole === 'moderator' || myGroups.some(g => g.groupId === chapterRoom.group.groupId && g.myRole === 'moderator')}
          lang={session.lang} authUser={authUser} onBack={goBack}
        />
      : null,
    // Retrospectiva do mês (17b) — aparece uma vez no mês seguinte.
    monthRecap: monthRecap
      ? <MonthRecapScreen
          recap={monthRecap} lang={session.lang}
          nextBook={nextBookLabel}
          bookLabel={(book, bookEn) => (session.lang === 'en' ? (bookEn || bookEnFor(book) || book) : book)}
          onClose={closeRecap}
          onSave={saveRecapToLibrary}
          onShare={shareRecap}
        />
      : null,
    // Resumo semanal (31a/31b/31c, Bloco 13) — 3 telas em sequência, dado
    // já pronto (weeklySummaries, gravado pelo cron de domingo à noite).
    weeklySummaryNumbers: <WeeklySummaryNumbersScreen
      session={session} weeklyDays={weeklyDays} summaries={weeklySummaries} selectedIndex={weekSummaryIndex}
      onSelectWeek={setWeekSummaryIndex} onBack={goBack} onOpenText={() => goToTab('weeklySummaryText')}
    />,
    weeklySummaryText: <WeeklySummaryTextScreen
      session={session} summaries={weeklySummaries} selectedIndex={weekSummaryIndex}
      onSelectWeek={setWeekSummaryIndex} onBack={goBack} onOpenPrayerGroup={() => goToTab('weeklySummaryPrayerGroup')}
      onOpenLibrary={() => navigateTo('notes')}
    />,
    weeklySummaryPrayerGroup: <WeeklySummaryPrayerGroupScreen
      session={session} weeklyDays={weeklyDays} summaries={weeklySummaries} selectedIndex={weekSummaryIndex} onBack={goBack}
    />,
    // Rotina concluída (21c) — fecha o ciclo diário guiado (ver
    // advanceGuided). routineCompleteInfo só existe entre o fim da rotina e
    // "Voltar para Hoje".
    routineComplete: routineCompleteInfo
      ? <DayCompleteScreen
          session={session}
          authUser={authUser}
          completedSet={completedSet}
          steps={routineCompleteInfo.steps}
          readingSession={dayReading(dailyRoutine[routineCompleteInfo.day], session.lang)}
          readingDone={doneReadingLabel(dailyRoutine[routineCompleteInfo.day], session.lang)}
          onBack={() => { setRoutineCompleteInfo(null); goToTab('home') }}
        />
      : null,
    // Pacote 36-37, 36f — fim da Oração, sempre passa por aqui antes de
    // seguir (ver finishPrayerStep acima). Sem timer/estado que precise
    // sobreviver a troca de aba (ao contrário de prayer/reflection), entra
    // no mapa normal de telas.
    blessing: <BlessingScreen
      session={session} stepMinutes={stepMinutes} prayerSeconds={lastPrayerSeconds}
      onContinueSession={continueSessionFromBlessing} onNavigate={navigateTo}
      onFinishDay={finishDayFromBlessing} onBackToPlan={backToPlanFromBlessing}
      onOpenActiveStudy={openActiveStudy}
    />,
    // "Onde você vai ler hoje?" + Bíblia física (ver goToReadingStep).
    // "Voltar ao meu plano" sai do modo guiado igual à Bênção.
    readingChoice: <ReadingChoiceScreen
      session={session}
      onReadInApp={continueToday} onReadPhysical={chooseReadPhysical}
      onBackToPlan={backToPlanFromBlessing}
    />,
    physicalReading: <PhysicalReadingScreen
      session={session} done={guidedReadingComplete(planCompletedSet)}
      onMarkDone={finishPhysicalReading} onReadInApp={continueToday} onBack={goBack} onOpenPlan={() => goToTab('routine')}
    />,
    // "Pedidos de oração" (O1, handoff-passos-pedidos-53-54) — aberta pelo
    // rótulo do cartão de pedidos da Súplica e pela linha da oração livre.
    // Push dentro de Meu Plano: fica fora de navHidden de propósito (barra
    // de abas continua fixa no rodapé).
    // Divisão de planos (2026): pedidos de oração é parte da Comunidade,
    // portanto Premium — mesmo gate de groups/groupMessages acima, também
    // para quem chega pela oração, sem passar pela aba Comunidade.
    prayerRequests: !hasPremium
      ? <PremiumRequired feature="prayerRequests" lang={session.lang} onNavigate={navigateTo} />
      : <PrayerRequestsScreen
          session={session} authUser={authUser} onBack={goBack}
          onOpenRequest={request => { setPrayerRequestDetail(request); goToTab('prayerRequestDetail') }}
          onOpenFamilia={id => { setFamiliaId(id); goToTab('familia') }}
        />,
    // Detalhe de um pedido (comentários, 2026-09-19) — aberto a partir de
    // um card de PrayerRequestsScreen (acima); mesmo gate de Premium,
    // é a mesma feature.
    prayerRequestDetail: !hasPremium
      ? <PremiumRequired feature="prayerRequests" lang={session.lang} onNavigate={navigateTo} />
      : prayerRequestDetail
        ? <PrayerRequestDetailScreen session={session} request={prayerRequestDetail} onBack={goBack} />
        : null,
    // Pacote 36-37, 37e — fecho da leitura, sempre entre "Concluir"/
    // "Finalizar por aqui" (ReadingBlockView.jsx) e a Reflexão (ver
    // goToReflectionFrom/leaveReadingSummary acima).
    // Sem leitura para resumir (a Reflexão já fechou), a tela não existe e o
    // Voltar passa por cima dela.
    readingSummary: lastReadSession
      ? <ReadingSummaryScreen session={session} authUser={authUser} descriptor={lastReadSession} path={afterReadingPath({ steps: session.todaysSteps, todayRoutine: dailyRoutine[todayKey], hasPremium })} onGo={leaveReadingSummary} onBackToReading={backToLastReadSession} />
      : null,
    handsFree: hasPremium
      ? <HandsFreeScreen session={session} stepMinutes={stepMinutes} onExit={goBack} onNavigate={navigateTo} onMarkRoutineStep={markRoutineStep} onFinishReading={finishReadingFromHandsFree} onChapterRead={markChapterFromHandsFree} onDayComplete={openDayComplete} />
      : <PremiumRequired feature="handsFree" lang={session.lang} onNavigate={navigateTo} />,
    upgrade: <UpgradeScreen session={session} subscription={subscription} onSubscriptionRefreshed={refreshSubscription} onBack={goBack} direct={upgradeDirect} />,
    // Só alcançada pelo Sidebar (telas ≥768px) — no app (<768px) o avatar
    // abre a folha ProfileSheet (renderizada fora deste mapa, ver abaixo).
    profile: <ProfileScreen  session={session} authUser={authUser} subscription={subscription} isAdmin={isAdmin} isCampaignViewer={isCampaignViewer} onNavigate={navigateTo} onLogout={requestLogout} onDeleted={handleLogout} onResetProgress={handleResetProgress} onChangeLanguage={changeLanguage} onChangeReadingOrder={selectReadingOrder} onProfileUpdated={handleProfileUpdated} completedSet={completedSet} gamification={gamification} onToggleTrailVisibility={toggleTrailVisibility} />,
    // Bento 19b — Idioma e versão da Bíblia, alcançada pela folha do Perfil.
    language: <LanguageSettingsScreen session={session} authUser={authUser} onBack={goBack} onChangeLanguage={changeLanguage} />,
    // 19a, "Aparência e texto" — só o tamanho do texto é um seletor de
    // verdade (5 passos); "Claro" é informativo (ver comentário no
    // próprio arquivo, mesma "Regra Zero" de LanguageSettingsScreen.jsx
    // pra versão da Bíblia: o app não tem modo escuro pra escolher).
    appearance: <AppearanceScreen session={session} fontSizePt={fontSizePt} onChangeFontSizePt={changeFontSizePt} onBack={goBack} />,
    // 42i "Painel do grupo" (handoff-admin-42, Bloco 2) — substitui a 19c
    // antiga por inteiro (README do pacote). Alcançada pela folha do
    // Perfil ou pelo cabeçalho do grupo em Comunidade.
    groupAdmin: <GroupAdminScreen session={session} authUser={authUser} myGroup={myModeratorGroup} moderatedGroups={moderatedGroups} onSwitchGroup={setAdminGroupId} onBack={goBack} onNavigate={navigateTo} onOpenGroupRoom={target => { setChapterRoom(target); goToTab('chapterRoom') }} onOpenReportedMessages={groupId => { setReportedMessageGroupId(groupId); goToTab('reportedMessage') }} onOpenMembers={groupId => { setGroupMembersGroupId(groupId); goToTab('groupMembers') }} onOpenReadingActivity={groupId => { setGroupReadingActivityGroupId(groupId); goToTab('groupReadingActivity') }} onOpenGroupPlan={plan => { setReaderGroupPlan(plan); goToTab('groupPlanReader') }} onGoalChanged={() => setGroupGoalVersion(n => n + 1)} />,
    // Mensagem denunciada (handoff-admin-42, 42l) — fila do admin do grupo.
    reportedMessage: reportedMessageGroupId
      ? <ReportedMessageScreen session={session} groupId={reportedMessageGroupId} onBack={goBack} />
      : null,
    // 42j "Membros" (handoff-admin-42, Bloco 2).
    groupMembers: groupMembersGroupId
      ? <GroupMembersScreen session={session} authUser={authUser} groupId={groupMembersGroupId} onBack={goBack} />
      : null,
    // 42k "Quem está lendo" (handoff-admin-42, Bloco 2).
    groupReadingActivity: groupReadingActivityGroupId
      ? <GroupReadingActivityScreen session={session} groupId={groupReadingActivityGroupId} onBack={goBack} />
      : null,
    // Sem entrada desde 2026-12: o desafio do grupo passou a ser só a leitura
    // que a moderação define. A tela fica para um desafio de tema já criado.
    // 42m "Criar desafio" (handoff-admin-42, Bloco 3). O desafio é gerado:
    // só no Premium — um moderador que deixou de assinar vê o cadeado.
    createChallenge: !session.hasAI
      ? <PremiumRequired feature="ai" lang={session.lang} onNavigate={navigateTo} />
      : myModeratorGroup
      ? <CreateGroupChallengeScreen session={session} groupId={myModeratorGroup.groupId} onBack={goBack} onProposalReady={proposal => { setChallengeProposal(proposal); goToTab('groupChallengeProposal') }} />
      : null,
    // 42n "A proposta" (handoff-admin-42, Bloco 3).
    groupChallengeProposal: !session.hasAI
      ? <PremiumRequired feature="ai" lang={session.lang} onNavigate={navigateTo} />
      : (myModeratorGroup && challengeProposal)
      ? <GroupChallengeProposalScreen session={session} groupId={myModeratorGroup.groupId} proposal={challengeProposal} onBack={goBack} onPublished={() => { setChallengeProposal(null); navigateTo('groupAdmin') }} />
      : null,
    // 42o "Reportar problema" (handoff-admin-42, Bloco 3).
    reportProblem: myModeratorGroup
      ? <ReportProblemScreen session={session} groupId={myModeratorGroup.groupId} onBack={goBack} onSent={() => navigateTo('groupAdmin')} />
      : null,
    // Chave só existe pra quem é admin — evita montar (e disparar as
    // buscas de) AdminScreen pra qualquer conta comum.
    ...(isAdmin ? { admin: <AdminMfaGate lang={session.lang} onExit={exitAdmin}><Suspense fallback={null}><AdminScreen session={session} onExitAdmin={exitAdmin} onSwitchPanel={setActiveTab} /></Suspense></AdminMfaGate> } : {}),
    // O painel de Marketing é da superadmin e da agência. A troca entre os
    // dois não entra no histórico: "Voltar ao app" sai do painel de vez.
    ...(isAdmin || isCampaignViewer ? { marketing: <AdminMfaGate lang={session.lang} onExit={exitAdmin} variant="campaigns"><Suspense fallback={null}><CampaignsPanelScreen session={session} onOpenApp={exitAdmin} onLogout={requestLogout} onSwitchPanel={isAdmin ? setActiveTab : undefined} /></Suspense></AdminMfaGate> } : {}),
    // Notas e Estudos são Premium — pra assinante ficam montadas persistentes
    // (display:contents, mais abaixo); pra grátis caem aqui.
    ...(hasPremium ? {} : {
      notes:   <PremiumRequired feature="generic" lang={session.lang} onNavigate={navigateTo} />,
      studies: <PremiumRequired feature="generic" lang={session.lang} onNavigate={navigateTo} />,
    }),
  }
  screensRef.current = screens
  if (activeTab !== 'prayer' && !prayerTimerRunning) prayerDayRef.current = dateKey()
  if (activeTab !== 'reflection' && !reflectionTimerRunning) reflectionDayRef.current = dateKey()
  persistentTabsRef.current = new Set(['prayer', 'reflection', ...(hasPremium ? ['notes', 'studies'] : [])])

  // Leitura imersiva (redesign 1b) — a leitura guiada de hoje ocupa a tela
  // inteira, sem barra de navegação nem sidebar: só a Palavra e os
  // controles de leitura. Sai pela seta do próprio cabeçalho da tela.
  const planReaderOn = activeTab === 'groupPlanReader' || (planTextOpen && (activeTab === 'themePlan' || activeTab === 'chronologicalPlan'))
  const immersiveReading = planReaderOn || (activeTab === 'journey' && (journeyEntryMode === 'reading' || journeyPastRoot))
  // No laptop a Sidebar some só com o TEXTO aberto (a leitura do plano ou um
  // capítulo): a página do livro e a busca são telas de navegar, e perder o
  // menu ali fazia a janela inteira "pular".
  const sidebarHidden = planReaderOn || activeTab === 'journey' && (journeyEntryMode === 'reading' || journeyView === 'text')
  // Coluna larga (duas colunas no laptop): as abas de WIDE_TABS e, na
  // Bíblia, a raiz e a página do livro — o texto fica na coluna de leitura.
  const wideContent = WIDE_TABS.has(activeTab) || (activeTab === 'journey' && journeyEntryMode !== 'reading' && (journeyView === 'root' || journeyView === 'book'))
    || (activeTab === 'notes' && !libraryPastRoot)
  // Sub-telas Bento cujo quadro não tem barra inferior (5a: o rodapé é o
  // botão "Salvar plano"; 10f: o rodapé é o aviso de offline; 10d: o
  // rodapé é "Próxima pergunta"); saem pela própria seta de voltar / ao
  // concluir. 'admin' e 'marketing' (23a-d, Bloco 14) têm sidebar e cabeçalho PRÓPRIOS —
  // rodam fora do chrome do app inteiro (ver .admin-active em index.css).
  // 'contact'/'applicationPhrases' também saem sozinhas (tela de
  // utilidade cheia, sem rodapé de rotina).
  // 35h (addStudy) fica DE FORA desta lista de propósito — HANDOFF-35 pede
  // barra de abas fixa nessa tela ("é um push dentro da aba Meu Plano"),
  // diferente de 35d/35e (createAiStudy/studyProposalNew), que têm botão
  // primário fixo no rodapé no lugar da barra, como o antigo createStudy/
  // studyProposal já tinham.
  // 'publicStudies' (41i) entrou aqui 2026-09-09: HANDOFF-41 é explícito
  // ("barra de abas só em 41a") — só o hub (addStudy) mostra a barra;
  // todas as outras telas de Estudos (41b em diante) ficam empilhadas com
  // voltar, sem barra.
  // Tutorial: o que aparece agora (um de cada vez).
  const T = (k, vars) => t(`tutorialTx.${k}`, vars, session.lang)
  const tutorialFree = !!authUser && tutorial.active && !profileOpen && !pendingCelebration && !studyBuilding && !reminderSheetOpen
  const homeTourOn = tutorialFree && tutorial.tour === 'pending' && activeTab === 'home'
  const readerTourOn = tutorialFree && tutorial.tour === 'done' && tutorial.reader === 'pending' && activeTab === 'journey' && journeyEntryMode === 'reading'
  const screenTipId = tutorialFree && !homeTourOn && !readerTourOn && !(activeTab === 'journey' && journeyEntryMode === 'reading') ? tipFor(tutorial, activeTab) : null
  const tourLabels = { count: T('tourCount'), skip: T('tourSkip'), back: T('tourBack'), next: T('tourNext'), done: T('tourDone') }
  const homeTourSteps = (homeTourOn ? [
    { title: T('homeWelcomeTitle'), body: T('homeWelcomeBody') },
    { target: '[data-tour="today"] > *', title: T('homeTodayTitle'), body: T(hasPremium ? 'homeTodayBodyPremium' : 'homeTodayBody') },
    { target: '[data-tour="progress"] > *', title: T('homeProgressTitle'), body: T('homeProgressBody') },
    { target: '[data-tour="nav-routine"]', title: T('homePlanTitle'), body: T('homePlanBody') },
    { target: '[data-tour="nav-journey"]', title: T('homeBibleTitle'), body: T('homeBibleBody') },
    { target: '[data-tour="nav-notes"]', title: T('homeLibraryTitle'), body: T(hasPremium ? 'homeLibraryBodyPremium' : 'homeLibraryBody') },
    { target: '[data-tour="nav-groups"]', title: T('homeCommunityTitle'), body: T(hasPremium ? 'homeCommunityBodyPremium' : 'homeCommunityBody') },
    { title: T('homeEndTitle'), body: T('homeEndBody'), cta: T('homeEndCta'), later: T('homeEndLater') },
  ] : [])
  const readerTourSteps = (readerTourOn ? [
    { title: T('readerStartTitle'), body: T('readerStartBody') },
    { target: '[data-tour="reader-clock"]', title: T('readerClockTitle'), body: T('readerClockBody') },
    { target: '[data-tour="reader-tools"]', title: T('readerToolsTitle'), body: T('readerToolsBody') },
    { target: '[data-tour="reader-conclude"]', title: T('readerConcludeTitle'), body: T('readerConcludeBody') },
  ] : [])
  const navHidden = immersiveReading || (activeTab === 'notes' && libraryPastRoot) || ['adjustPlan', 'readingOrganize', 'studyOrganize', 'metrics', 'metricsBlocks', 'aiSettings', 'contact', 'blockedPeople', 'applicationPhrases', 'suaBiblia', 'conquistas', 'familia', 'novaConquista', 'livroCompleto', 'trilha', 'mapaTrilha', 'novaParada', 'estante', 'selo', 'seuPlano', 'readingGoal', 'chapterRoom', 'sermonNote', 'verseNote', 'monthRecap', 'prayer', 'prayerRequestDetail', 'blessing', 'readingChoice', 'physicalReading', 'readingSummary', 'reflection', 'routineComplete', 'language', 'appearance', 'groupAdmin', 'createStudy', 'studyProposal', 'createAiStudy', 'studyProposalNew', 'weeklySummaryNumbers', 'weeklySummaryText', 'weeklySummaryPrayerGroup', 'admin', 'marketing', 'groupMessages', 'publicStudies', 'studyDay', 'studyDayComplete', 'studyDetail', 'studyReview', 'studyDayRead', 'studyComplete', 'handsFree'].includes(activeTab)
  const isAdminScreen = activeTab === 'admin' || activeTab === 'marketing'

  // Pill flutuante global (pedido dela, 2026-10-22) — qual relógio (se
  // algum) mostrar fora da própria tela de Oração/Reflexão. Os dois
  // rodando ao mesmo tempo é borda rara (teria que deixar um ligado,
  // sair, abrir o outro e também ligar); Oração ganha a prioridade nesse
  // caso só pra sempre mostrar só um.
  // Dentro do plano guiado quem flutua é o relógio do plano (PlanClockBar).
  // Pausado também aparece (floatingTimerMath.js).
  const clockState = (step, controlsRef, isRunning) => ({ running: isRunning, elapsed: controlsRef.current?.computeElapsed?.() ?? 0, done: !!dailyRoutine[dateKey()]?.[step], dismissed: dismissedTimers[step] })
  const floatingTimer = floatingTimerFor({
    inPlan, activeTab,
    prayer: clockState('prayer', prayerTimerControlsRef, prayerTimerRunning),
    reflection: clockState('reflection', reflectionTimerControlsRef, reflectionTimerRunning),
  })

  // Tocar no relógio do plano, de uma tela do caminho (pedidos, bênção),
  // volta para o passo de agora.
  function openCurrentPlanStep() {
    const step = guidedFlow?.steps[guidedFlow.idx]
    if (!step) return
    const tab = guidedTabFor(step)
    if (step === 'reading') { if (!['journey', 'themePlan', 'chronologicalPlan', 'readingChoice', 'physicalReading'].includes(activeTab)) goToReadingStep(); return }
    // A reflexão do livro fica na aba da leitura.
    if (step === 'reflection' && session.bookReflection && activeTab === 'journey') return
    if (activeTab !== tab) goToTab(tab)
  }

  return (
    <PlanClockContext.Provider value={planLink}>
    <PassageNavContext.Provider value={passageNav}>
    {/* Bíblia em áudio: um player só pro app inteiro (BibleListenProvider.jsx). */}
    <BibleListenProvider lang={session.lang} hasPremium={hasPremium}>
    <div className="app-shell">
      {/* Navegação lateral — só visível em telas ≥768px (ver index.css) */}
      {isDesktop && !sidebarHidden && !isAdminScreen && (
        <Sidebar activeTab={activeTab} onNavigate={navigateTo} onBack={goBack} canGoBack={tabHistory.length > 0} avatarInitials={session.avatarInitials} avatarUrl={myAvatarUrl} userName={session.userName} groupsHasPending={pendingSocialCount > 0} disabledTabs={disabledTabs} pendingCount={pendingSocialCount} onOpenNotice={openNotice} noticesVersion={noticesVersion} lang={session.lang} largeText={largeText} onToggleLargeText={toggleLargeText} />
      )}

      <div className="app-main">

        {inPlan && (
          <PlanClockBar lang={session.lang} running={planClock.running} computeSeconds={planClock.computeSeconds} onToggle={planClock.toggle} onOpen={openCurrentPlanStep} />
        )}
        {floatingTimer && (
          <FloatingTimerPill
            lang={session.lang}
            key={floatingTimer.tab}
            running={floatingTimer.running}
            controlsRef={floatingTimer.tab === 'prayer' ? prayerTimerControlsRef : reflectionTimerControlsRef}
            onOpen={() => goToTab(floatingTimer.tab)}
            onDismiss={() => setDismissedTimers(prev => ({ ...prev, [floatingTimer.tab]: true }))}
          />
        )}

        {/* Conteúdo da tela ativa */}
        <div className="app-content">
          <div className="app-content-inner" data-wide={wideContent ? '' : undefined}>
            {activeTab !== 'prayer' && activeTab !== 'reflection' && !(hasPremium && (activeTab === 'notes' || activeTab === 'studies')) && screens[activeTab]}

            {/* Oração, Reflexão, Notas e Estudos ficam sempre montadas
                depois da 1a visita (ver prayerVisitedRef/reflectionVisitedRef/
                notesVisitedRef/studiesVisitedRef) — display:'contents' faz o
                wrapper "sumir" do layout quando oculto, sem atrapalhar o
                height:100% que a tela em si já assume. */}
            {/* key por sessão (varredura 2026-10-25): as telas ficam
                montadas pra sempre, então o relógio/etapa do ACTS/notas
                do dia nunca zeravam — a 2ª oração do dia (ou a de amanhã)
                começava com os minutos da anterior e gravava a soma. O
                key troca ao concluir o passo e na virada do dia. */}
            {prayerVisitedRef.current && (
              <div style={{ display: activeTab === 'prayer' ? 'contents' : 'none' }}>
                <PrayerScreen key={`${prayerDayRef.current}-${prayerRunKey}`} session={session} authUser={authUser} stepMinutes={stepMinutes} active={activeTab === 'prayer'} onPrayerCompleted={finishPrayerStep} onNavigate={navigateTo} onExitGuided={exitGuidedRoutine} onBack={goBack} timerControlsRef={prayerTimerControlsRef} onTimerRunningChange={setPrayerTimerRunning} onStageWhilePaused={() => persistStepElapsed('prayer', prayerTimerControlsRef, prayerDayRef)} onOpenRequest={request => { setPrayerRequestDetail(request); goToTab('prayerRequestDetail') }} />
              </div>
            )}
            {reflectionVisitedRef.current && (
              <div style={{ display: activeTab === 'reflection' ? 'contents' : 'none' }}>
                <ReflectionScreen key={`${reflectionDayRef.current}-${reflectionRunKey}`} session={session} authUser={authUser} stepMinutes={stepMinutes} active={activeTab === 'reflection'} lastReadChapterInfo={lastReadChapterInfo} onReflectionCompleted={finishReflectionStep} onExitGuided={exitGuidedRoutine} onBack={goBack} onApplicationChanged={bumpApplicationRefresh} timerControlsRef={reflectionTimerControlsRef} onTimerRunningChange={setReflectionTimerRunning} />
              </div>
            )}
            {hasPremium && notesVisitedRef.current && (
              <div style={{ display: activeTab === 'notes' ? 'contents' : 'none' }}>
                <BibliotecaScreen
                  session={session} refreshKey={notesRefreshKey} onPastRootChange={setLibraryPastRoot} searchRequest={librarySearchRequest}
                  // Só o selo abre a Biblioteca já num pedido com volta (openLibraryAt).
                  onLeaveToOrigin={() => { if (tabHistory[tabHistory.length - 1] === 'selo') goBack() }}
                  onNewNote={openNewNote} onNewVerseNote={() => openVerseNote()} onOpenVerseNote={openVerseNote}
                  onOpenStudies={() => navigateTo('addStudy')} onOpenStudy={openLibraryStudy} onCreateStudy={() => navigateTo('createAiStudy')}
                  onOpenSermonNote={editSermonNoteFromLibrary} onOpenBible={openBiblePassage}
                  onEditApplication={() => navigateTo('applicationPhrases')} onApplicationChanged={bumpApplicationRefresh}
                />
              </div>
            )}
            {hasPremium && studiesVisitedRef.current && (
              <div style={{ display: activeTab === 'studies' ? 'contents' : 'none' }}>
                <StudiesScreen session={session} authUser={authUser} onNavigate={navigateTo} onContinueSession={continueToday} onMarkRoutineStep={markRoutineStep} onSelectActiveStudy={selectActiveStudy} autoOpenStudyId={libraryOpenStudyId} onAutoOpenStudyConsumed={() => setLibraryOpenStudyId(null)} />
              </div>
            )}
          </div>
        </div>

        {/* Navegação inferior — só em telas <768px; some na leitura imersiva */}
        {!navHidden && (
          <BottomNav activeTab={activeTab} onNavigate={navigateTo} groupsHasPending={pendingSocialCount > 0} groupsUnread={unreadMessages} disabledTabs={disabledTabs} lang={session.lang} />
        )}
        {/* Bíblia em áudio: mini-player acima da barra de abas e o player
            de tela cheia ("Ver texto" abre a leitura no capítulo). */}
        <EscutaGlobal lang={session.lang} navHidden={navHidden} onOpenText={openBiblePassage} />
      </div>

      {logoutSheet}
      {groupReadingEndedNotice && (
        <FolhaDeAviso
          lang={session.lang}
          title={t('groupGoal.endedTitle', undefined, session.lang)}
          text={t('groupGoal.endedText', undefined, session.lang)}
          onClose={() => setGroupReadingEndedNotice(false)}
        />
      )}
      {readingTimeCappedNotice && (
        <FolhaDeAviso
          lang={session.lang}
          title={t('textosDoPlano.cappedTitle', undefined, session.lang)}
          text={t('textosDoPlano.cappedText', { n: DAILY_MINUTES_MAX }, session.lang)}
          onClose={() => setReadingTimeCappedNotice(false)}
        />
      )}
      {alreadyReadAsk && (
        <FolhaTrechosJaLidos
          lang={session.lang}
          count={alreadyReadAsk.count}
          options={alreadyReadAsk.options}
          onChoose={choice => alreadyReadAsk.resolve(choice)}
          onClose={() => alreadyReadAsk.resolve(null)}
        />
      )}
      {unmarkOffer && (
        <FolhaDeConfirmacao
          lang={session.lang}
          title={t(unmarkOffer.length === 1 ? 'confirmations.unmarkTextsTitleOne' : 'confirmations.unmarkTextsTitleMany', { count: unmarkOffer.length }, session.lang)}
          text={t('confirmations.unmarkTextsText', undefined, session.lang)}
          confirmLabel={t('confirmations.unmarkBtn', undefined, session.lang)}
          cancelLabel={t('confirmations.keepMarkedBtn', undefined, session.lang)}
          onConfirm={async () => { unmarkOffer.forEach(txt => toggleSession(txt, false)); setUnmarkOffer(null) }}
          onClose={() => setUnmarkOffer(null)}
        />
      )}
      <ProfileSheet
        open={profileOpen}
        session={session}
        authUser={authUser}
        subscription={subscription}
        isAdmin={isAdmin}
        isCampaignViewer={isCampaignViewer}
        fontSizePt={fontSizePt}
        onNavigate={navigateTo}
        onClose={() => setProfileOpen(false)}
        onLogout={requestLogout}
        onDeleted={handleLogout}
        onResetProgress={handleResetProgress}
        onChangeReadingOrder={selectReadingOrder}
        onProfileUpdated={handleProfileUpdated}
        completedSet={completedSet}
        gamification={gamification}
        onToggleTrailVisibility={toggleTrailVisibility}
      />
      <AiConsentSheet />
      {/* Fim do teste grátis (TrialEndedScreen): uma vez, para quem não
          assinou. As duas escolhas marcam como vista. */}
      {authUser && entitlement.trialOver && !trialEndDismissed && !trialEndSeen(authUser.id) && (
        <TrialEndedScreen
          lang={session.lang}
          recap={trialRecap(dailyRoutine, trial)}
          onSubscribe={() => { markTrialEndSeen(authUser.id); setTrialEndDismissed(true); setUpgradeDirect(true); navigateTo('upgrade') }}
          onStayFree={() => { markTrialEndSeen(authUser.id); setTrialEndDismissed(true) }}
        />
      )}
      {studyBuilding && authUser && (
        <MontandoEstudo lang={session.lang} onCancel={studyBuilding.cancel} />
      )}
      {homeTourOn && (
        <TourGuiado
          key="tour-home" steps={homeTourSteps} labels={tourLabels}
          onFinish={() => { updateTutorial(st => ({ ...st, tour: 'done' })); continueToday() }}
          onSkip={() => updateTutorial(st => ({ ...st, tour: 'done' }))}
        />
      )}
      {readerTourOn && (
        <TourGuiado
          key="tour-reader" steps={readerTourSteps} labels={tourLabels}
          onFinish={() => updateTutorial(st => ({ ...st, reader: 'done' }))}
          onSkip={() => updateTutorial(st => ({ ...st, reader: 'done' }))}
        />
      )}
      {screenTipId && (
        <DicaDeTela tipId={screenTipId} lang={session.lang} aboveNav={!navHidden && !isDesktop} onClose={() => updateTutorial(st => withTipSeen(st, screenTipId))} />
      )}
      {reminderSheetOpen && authUser && (
        <LembreteSheet lang={session.lang} onChoose={chooseTutorialReminder} onClose={() => setReminderSheetOpen(false)} />
      )}
      {friendLink && authUser && (
        <FriendLinkSheet
          lang={session.lang}
          link={friendLink}
          onSend={() => sendFriendRequestByUserId(friendLink.userId)}
          onClose={() => setFriendLink(null)}
        />
      )}
      <Analytics />
    </div>
    </BibleListenProvider>
    </PassageNavContext.Provider>
    </PlanClockContext.Provider>
  )
}

// Mostrada no lugar da aba Grupos pra contas de menores de 18 anos — segunda
// linha de defesa (a Sidebar/BottomNav já impedem o clique), pro caso de
// activeTab ficar em 'groups' por algum outro caminho (ex: sessão antiga).
function MinAgeRestricted({ lang }) {
  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 24, textAlign: 'center' }}>
      <AppIcon name="Lock" size={30} color="var(--bento-t4)" />
      <p style={{ fontFamily: 'var(--font-bento)', fontSize: 13, fontWeight: 700, color: 'var(--bento-t3)' }}>{t('groups.minAgeRestrictedTitle', undefined, lang)}</p>
      <p style={{ fontFamily: 'var(--font-bento)', fontSize: 11.5, fontWeight: 500, color: 'var(--bento-t4)', maxWidth: 260 }}>{t('groups.minAgeRestrictedSub', undefined, lang)}</p>
    </div>
  )
}

// Mostrada no lugar de uma aba inteira que exige Premium (Meu Plano,
// Comunidade, mãos-livres) — segunda linha de defesa (mesmo espírito de
// MinAgeRestricted acima): a Sidebar/BottomNav já levam o clique pra
// 'upgrade', isto cobre o caso de activeTab cair aqui por outro caminho.
// `feature` escolhe o texto ('routine' | 'groups' | 'handsFree'), com
// fallback genérico.
function PremiumRequired({ feature, lang, onNavigate }) {
  const key = ['routine', 'groups', 'prayerRequests', 'handsFree', 'ai', 'trilha', 'metrics'].includes(feature) ? feature : 'generic'
  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 24, textAlign: 'center' }}>
      <AppIcon name={key === 'ai' ? 'Sparkles' : 'Crown'} size={30} color="var(--bento-accent)" />
      <p style={{ fontFamily: 'var(--font-bento)', fontSize: 13, fontWeight: 800, color: 'var(--bento-ink)' }}>{t(`billing.premiumRequired.${key}.title`, undefined, lang)}</p>
      <p style={{ fontFamily: 'var(--font-bento)', fontSize: 11.5, fontWeight: 500, color: 'var(--bento-t3)', maxWidth: 280, lineHeight: 1.5 }}>{t(`billing.premiumRequired.${key}.sub`, undefined, lang)}</p>
      <button
        onClick={() => onNavigate?.('upgrade')}
        style={{ marginTop: 4, border: 'none', background: 'var(--bento-accent)', color: 'var(--bento-ink)', borderRadius: 12, padding: '10px 20px', fontFamily: 'var(--font-bento)', fontSize: 12.5, fontWeight: 800, cursor: 'pointer' }}
      >
        {t('billing.premiumRequired.cta', undefined, lang)}
      </button>
    </div>
  )
}

// Exibida enquanto verificamos se já existe uma sessão do Supabase e, se
// houver, carregamos o progresso salvo — evita um flash da tela de login ou
// de dados vazios antes do carregamento terminar.
function SplashScreen() {
  return (
    // Marca nova (quadros 16a/13a): sobre fundo escuro, o símbolo na placa
    // clara e o logotipo com "Corner" laranja.
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', background: 'var(--bento-ink)', gap: 14 }}>
      <BrandMark size={66} variant="plate" />
      <BrandLogo size={19} onDark letterSpacing="-.8px" />
    </div>
  )
}
