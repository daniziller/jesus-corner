// Modo mãos-livres ("on the go", o botão "Modo mãos-livres" de Meu Plano e do Hoje) —
// conduz o plano do dia inteiro só por áudio: Oração → Leitura → Reflexão,
// com os cronômetros rodando. Pensado pra ouvir dirigindo, caminhando ou
// treinando, sem olhar/tocar na tela:
// - antes de cada troca toca um som de aviso (src/audio/chime.js) e a voz
//   diz o que vem a seguir ("A seguir: Leitura, Gênesis 3 a 4");
// - em cada etapa da oração e da reflexão a voz lê a orientação e os
//   passos do cartão, e avisa quando falta um minuto;
// - a leitura em português é a gravação da Nova Almeida Atualizada
//   (src/audio/recordedBible.js); em inglês, ou se a gravação falhar, o
//   texto lido pela voz;
// - os botões do fone e do carro (Media Session) pausam, retomam e pulam
//   a etapa.
// - depois de "Iniciar" nada espera um toque: cada etapa e cada capítulo
//   passa sozinho ao seguinte, e um áudio que falha dá lugar ao próximo
//   recurso (pedido dela, 2026-12-29; ver src/audio/playbackWatch.js).
//
// - Voz dos avisos: premiumSpeech (voz de audiolivro; sem internet, a voz
//   do aparelho, src/audio/speech.js).
// - Na tela de começar a pessoa escolhe as etapas (Oração, Leitura,
//   Reflexão — Estudo guiado/indutivo não entra no fluxo de áudio) e os
//   minutos de Oração e Reflexão, com o tempo total em destaque. A Leitura
//   dura o que a gravação dura (estimativa pelas palavras). Sem escolha
//   salva, vale o plano: as etapas ligadas em "Meu Plano"
//   (session.routineModules) e os minutos das telas dedicadas
//   (jc_prayer_minutes / jc_reflection_minutes). O que a pessoa muda fica
//   salvo neste aparelho (jc_hands_free_prefs) pra próxima vez; o resto
//   segue o plano. O que já foi feito hoje, ou não é de hoje, começa
//   desligado.
// - Os minutos se dividem em etapas pelo mesmo phaseMinutesFor do ACTS /
//   roteiro de Reflexão.
// - Reaproveita o padrão de wake lock do PrayerScreen (mantém a tela ligada
//   enquanto roda).
import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import AppIcon from '../icons/AppIcon'
import { t } from '../i18n'
import { dateKey } from '../utils/dateKey'
import { ACTS_DATA, phaseMinutesFor as actsPhaseMinutes } from '../components/acts/ActsCard'
import { REFLECTION_DATA, phaseMinutesFor as reflPhaseMinutes } from '../data/reflectionGuide'
import { getSavedPrayerMinutes } from '../prayer/prayerDurationStore'
import { getSavedReflectionMinutes } from '../reflection/reflectionDurationStore'
import { fetchBookText } from '../bible-text/bibleTextStore'
import { getSpeechVersionId } from '../bible-text/bibleVersionSelection'
import { ROUTINE_STEP_COLORS } from '../utils/routineColors'
import { playChime, primeChime } from '../audio/chime'
import { useBibleListen } from '../audio/BibleListenProvider'
import { recordedAudioFor, chapterIdsFor, playRecordedChapters, recordedAvailable } from '../audio/recordedBible'
import {
  phaseGuidance, readingRef, minutesLabel, lastMinuteWarns, HANDS_FREE_STEPS, HANDS_FREE_LIMITS,
  clampStepMinutes, readingEstimateMinutes, handsFreeChoices, handsFreePrefs, handsFreeOffToday, handsFreeSteps, handsFreeTotal, totalLabel, handsFreeEnding, createPlayedClock,
} from '../audio/onTheGoMath'
import { keepAwake } from '../audio/playbackWatch'
import { logSessionSeconds } from '../metrics/sessionDurationStore'
import { addReadingSeconds } from '../reading/readingTimeStore'
import {
  isSpeechSupported, speakSequence, say, stopSpeaking, primeSpeech, splitIntoChunks,
  pauseSpeech, resumeSpeech,
} from '../audio/premiumSpeech'

const PREFS_KEY = 'jc_hands_free_prefs'
const STEP_ICON = { prayer: 'HandHeart', reading: 'BookOpen', reflection: 'PenLine' }
// Pausa curta depois de cada aviso, antes de a etapa começar.
const AFTER_ANNOUNCE_MS = 800

// Fronteiras (segundos desde o início) de cada etapa, a partir dos minutos
// por etapa — mesma conta do PrayerScreen/ReflectionScreen.
function phaseBounds(phaseMinutes) {
  let acc = 0
  return phaseMinutes.map(m => {
    const start = acc
    acc += m * 60
    return start
  })
}
function phaseIndexAt(bounds, elapsed) {
  let idx = 0
  for (let i = 0; i < bounds.length; i++) if (elapsed >= bounds[i]) idx = i
  return idx
}

const fmt = s => {
  const m = Math.floor(Math.max(0, s) / 60).toString().padStart(2, '0')
  const sec = (Math.max(0, s) % 60).toString().padStart(2, '0')
  return `${m}:${sec}`
}

// O fim, falado e escrito, conforme o que aconteceu (handsFreeEnding).
const END_TEXT = {
  complete: { spoken: 'allDone', title: 'doneTitle', body: 'doneBody' },
  skipped: { spoken: 'endSkipped', title: 'endSkippedTitle', body: 'endSkippedBody' },
  noReading: { spoken: 'endNoReading', title: 'endNoReadingTitle', body: 'endNoReadingBody' },
}

export default function HandsFreeScreen({ session, stepMinutes = null, onExit, onMarkRoutineStep, onFinishReading, onChapterRead, onNavigate, onDayComplete }) {
  const { lang, routineModules, todaySession, plan } = session
  const L = k => t(`handsFree.${k}`, undefined, lang)
  // A Bíblia em áudio usa o mesmo <audio>: para ao começar o mãos-livres.
  const listen = useBibleListen()

  // As escolhas da tela de começar (etapas ligadas e minutos): o que a
  // pessoa mudou, salvo neste aparelho; no resto, o plano.
  const [prefs, setPrefs] = useState(() => {
    let saved = null
    try { saved = localStorage.getItem(PREFS_KEY) } catch { /* sem storage */ }
    return handsFreePrefs(saved)
  })
  // Oração e Reflexão já feitas hoje, ou que não são de hoje, começam
  // desligadas; ligar de novo vale só para agora (`extraToday`), não vira
  // preferência.
  const [extraToday, setExtraToday] = useState({})
  const stepOff = s => (s === 'reading' ? null : handsFreeOffToday(s, { todayRoutine: session.todayRoutine, routineModules, todaysSteps: session.todaysSteps, ready: session.stepDaysReady }))
  const prayerOff = stepOff('prayer')
  const reflectionOff = stepOff('reflection')
  const planPrayerMinutes = stepMinutes?.prayer ?? getSavedPrayerMinutes() ?? plan.prayerMinutes ?? 10
  const planReflectionMinutes = stepMinutes?.reflection ?? getSavedReflectionMinutes() ?? plan.reflectionMinutes ?? 8
  const choices = useMemo(() => {
    const own = handsFreeChoices(prefs, {
      enabled: Object.fromEntries(HANDS_FREE_STEPS.map(s => [s, (routineModules ?? []).includes(s)])),
      // Os minutos do Meu Plano (os mesmos da Oração e da Reflexão); os
      // valores guardados no aparelho são de antes e só valem sem eles.
      minutes: { prayer: planPrayerMinutes, reflection: planReflectionMinutes },
    })
    const enabled = { ...own.enabled }
    if (prayerOff) enabled.prayer = !!extraToday.prayer
    if (reflectionOff) enabled.reflection = !!extraToday.reflection
    return { ...own, enabled }
  }, [prefs, extraToday, routineModules, planPrayerMinutes, planReflectionMinutes, prayerOff, reflectionOff])
  // A leitura é EXATAMENTE a da leitura do dia (pedido dela, 2026-12-24):
  // só os capítulos que faltam do trecho de hoje e os minutos do Meu Plano
  // (session.todayPassage, montado em App.jsx com readingTimes.js) — não o
  // trecho inteiro nem o tempo pela velocidade da narração. Sem o título
  // do trecho inteiro: a voz diz os capítulos que vai ler (readingRef).
  const todayPassage = session.todayPassage ?? null
  const readingSession = useMemo(
    () => (todayPassage && todaySession ? { ...todaySession, chStart: todayPassage.chStart, chEnd: todayPassage.chEnd, title: null, titleEn: null } : todaySession),
    [todaySession, todayPassage],
  )
  // Leitura de hoje já feita, plano terminado, ou dia sem leitura: a etapa fica de fora
  // (antes lia e marcava o trecho de amanhã sem a pessoa perceber).
  const readingOff = session.readingDoneToday ? 'done' : session.planFinished ? 'end' : session.readingDayToday === false ? 'rest' : null
  // Plano por tema com vários textos hoje: lê todos, na ordem
  // (session.todayPassages, App.jsx); senão, o trecho de hoje.
  const multiPassages = session.todayPassages?.length ? session.todayPassages : null
  // Depois de "Iniciar", valem as etapas e os textos de quando começou: ao
  // fim da leitura ela já consta como feita, e a etapa sumia da lista no
  // meio do caminho (a tela e o "Pular passo" passavam à etapa errada).
  const startedRef = useRef(null)
  const liveQueue = useMemo(
    () => (readingOff ? [] : multiPassages ? multiPassages.map(p => ({ ...p, title: null, titleEn: null })) : readingSession ? [readingSession] : []),
    [readingOff, multiPassages, readingSession],
  )
  const readingMin = useMemo(() => {
    if (readingOff) return null
    if (multiPassages) return multiPassages.reduce((sum, p) => sum + (p.minutes ?? 0), 0) || null
    return todayPassage ? todayPassage.minutes : readingEstimateMinutes(todaySession)
  }, [readingOff, multiPassages, todayPassage, todaySession])
  const readingQueue = startedRef.current?.queue ?? liveQueue
  const playableQueue = readingQueue.filter(rs => rs && !rs.needsThemePick && rs.type !== 'reflection' && rs.chStart != null)
  const queueRef = () => playableQueue.map(rs => readingRef(rs, lang)).join(', ')
  const liveSteps = useMemo(() => handsFreeSteps(choices, readingMin), [choices, readingMin])
  const steps = startedRef.current?.steps ?? liveSteps
  function updatePrefs(next) {
    setPrefs(next)
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(next)) } catch { /* sem storage */ }
  }
  const toggleStep = s => {
    if (stepOff(s)) { setExtraToday(prev => ({ ...prev, [s]: !prev[s] })); return }
    updatePrefs({ ...prefs, enabled: { ...prefs.enabled, [s]: !choices.enabled[s] } })
  }
  const bumpMinutes = (s, delta) => updatePrefs({ ...prefs, minutes: { ...prefs.minutes, [s]: clampStepMinutes(s, choices.minutes[s] + delta) } })

  // 'intro' | 'running' | 'done' | 'unsupported'
  const [screen, setScreen] = useState(isSpeechSupported() ? 'intro' : 'unsupported')
  const [stepIdx, setStepIdx] = useState(0)
  const [running, setRunning] = useState(false)
  const [statusLine, setStatusLine] = useState('')
  const [elapsed, setElapsed] = useState(0)        // p/ prayer e reflection
  const [totalSecs, setTotalSecs] = useState(0)
  const [readProgress, setReadProgress] = useState(0) // 0..1 p/ reading
  // A leitura está tocando a gravação da NAA: mostra o aviso de direitos.
  const [recorded, setRecorded] = useState(false)

  const runningRef = useRef(false)
  const wakeLockRef = useRef(null)
  const speakCtlRef = useRef(null)
  const tickRef = useRef(null)
  const startedAtRef = useRef(null)
  const accumRef = useRef(0)
  const announcedPhaseRef = useRef(-1)
  const advanceGuardRef = useRef(false)
  // Rodada atual do fluxo: Sair, desmontar e cada advance() incrementam.
  // Toda continuação assíncrona (pausa entre etapas, fim do intro, fim da
  // leitura) guarda o número de quando nasceu e desiste se mudou — sem
  // isso, Sair durante o intro da leitura (o stop() resolve o `done`)
  // fazia o capítulo inteiro tocar sem tela e ainda marcava a leitura.
  const runIdRef = useRef(0)
  // Pausas entre etapas pendentes (pra limpar ao sair) e a continuação que
  // caiu durante uma pausa do usuário — roda no "Continuar" em vez de se
  // perder e deixar a tela "rodando" sem nada acontecer.
  const timeoutsRef = useRef(new Set())
  const pendingRef = useRef(null)
  // O que foi concluído e o que não tocou, para o fim dizer a verdade.
  const outcomeRef = useRef({ done: [], failed: [] })
  const [ending, setEnding] = useState('complete')

  // O tempo que tocou em cada etapa, registrado como o da Oração, da leitura
  // e da Reflexão fora daqui: é o que o Dia concluído e as métricas somam.
  // A leitura vai em lotes (é longa); as outras, ao terminar, pular ou sair.
  const [played] = useState(() => createPlayedClock())
  const playedBookRef = useRef(null)
  const logPlayed = useCallback(({ keepGoing = false } = {}) => {
    const { step, seconds } = played.take(Date.now(), { keepGoing })
    if (!step || seconds < 1) return
    if (step === 'reading') addReadingSeconds(seconds).catch(() => {})
    logSessionSeconds(step, seconds, undefined, playedBookRef.current).catch(err => console.error('Failed to log hands-free seconds', err))
  }, [played])
  useEffect(() => {
    const id = setInterval(() => {
      played.tick(Date.now())
      if (played.step === 'reading' && played.seconds >= 60) logPlayed({ keepGoing: true })
    }, 5000)
    return () => { clearInterval(id); logPlayed() }
  }, [played, logPlayed])

  runningRef.current = running
  const currentStep = steps[stepIdx]

  const prayerMinutes = () => choices.minutes.prayer
  const reflectionMinutes = () => choices.minutes.reflection
  // O complemento do aviso de cada passo: quanto tempo, ou o que vai ler.
  function stepDetail(step) {
    if (step === 'prayer') return minutesLabel(prayerMinutes(), lang)
    if (step === 'reflection') return minutesLabel(reflectionMinutes(), lang)
    return queueRef()
  }
  function stepAnnouncement(key, step) {
    const detail = stepDetail(step)
    return L(detail ? `${key}Detail` : key).replace('{step}', L(`step_${step}`)).replace('{detail}', detail)
  }

  // ── wake lock (mantém a tela ligada) ──
  const requestWakeLock = useCallback(async () => {
    try {
      if ('wakeLock' in navigator) wakeLockRef.current = await navigator.wakeLock.request('screen')
    } catch { /* sem wake lock, segue mesmo assim */ }
  }, [])
  const releaseWakeLock = useCallback(() => {
    keepAwake(false)
    wakeLockRef.current?.release?.().catch(() => {})
    wakeLockRef.current = null
  }, [])
  useEffect(() => {
    function onVis() {
      if (document.visibilityState !== 'visible' || !runningRef.current) return
      requestWakeLock()
      keepAwake(true)
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [requestWakeLock])

  const clearPending = useCallback(() => {
    for (const id of timeoutsRef.current) clearTimeout(id)
    timeoutsRef.current.clear()
    pendingRef.current = null
  }, [])

  // Roda fn agora se o fluxo está tocando; pausado, guarda pro "Continuar".
  // Rodada velha (saiu/avançou): descarta.
  const whenRunning = useCallback((runId, fn) => {
    if (runId !== runIdRef.current) return
    if (runningRef.current) fn()
    else pendingRef.current = fn
  }, [])

  // setTimeout das pausas entre etapas, presa à rodada atual.
  const schedule = useCallback((fn, ms) => {
    const runId = runIdRef.current
    const id = setTimeout(() => {
      timeoutsRef.current.delete(id)
      whenRunning(runId, fn)
    }, ms)
    timeoutsRef.current.add(id)
  }, [whenRunning])

  // Aviso: o som e depois a voz. Retorna { stop, done } como o say. Pausado
  // durante o som, a voz espera o "Continuar".
  const announce = useCallback((text) => {
    const runId = runIdRef.current
    let inner = null
    let stopped = false
    let resolveDone
    const done = new Promise(r => { resolveDone = r })
    playChime().then(() => {
      if (stopped) return
      whenRunning(runId, () => {
        if (stopped) return
        inner = say(text, { lang })
        inner.done.then(resolveDone)
      })
    })
    return { stop() { stopped = true; inner?.stop?.(); resolveDone() }, done }
  }, [lang, whenRunning])

  // Depois que o aviso termina (e só na mesma rodada), roda fn.
  const afterAnnounce = useCallback((ctl, fn, ms = AFTER_ANNOUNCE_MS) => {
    const runId = runIdRef.current
    ctl.done.then(() => {
      if (runId !== runIdRef.current) return
      schedule(fn, ms)
    })
  }, [schedule])

  // Limpa tudo ao desmontar (inclusive a fala em curso pelo controlador —
  // o stopSpeaking global sozinho não parava a sequência da voz do aparelho).
  useEffect(() => () => {
    runIdRef.current++
    runningRef.current = false
    clearPending()
    clearInterval(tickRef.current)
    speakCtlRef.current?.stop?.()
    speakCtlRef.current = null
    stopSpeaking()
    releaseWakeLock()
  }, [releaseWakeLock, clearPending])

  const stopSpeakNow = useCallback(() => {
    speakCtlRef.current?.stop?.()
    speakCtlRef.current = null
    stopSpeaking()
  }, [])

  // ── avança pro próximo passo (ou termina) ──
  const advance = useCallback(() => {
    if (advanceGuardRef.current) return
    advanceGuardRef.current = true
    logPlayed()
    runIdRef.current++
    clearPending()
    clearInterval(tickRef.current)
    stopSpeakNow()
    setStepIdx(prev => {
      const next = prev + 1
      if (next >= steps.length) {
        const end = handsFreeEnding(steps, outcomeRef.current.done, outcomeRef.current.failed)
        setEnding(end)
        setScreen('done')
        setRunning(false)
        releaseWakeLock()
        playChime().then(() => say(L(END_TEXT[end].spoken), { lang }))
        return prev
      }
      // Som de aviso + o que vem a seguir, e só então o próximo passo.
      const nextStep = steps[next]
      const line = stepAnnouncement('nextStep', nextStep)
      setStatusLine(line)
      setElapsed(0); setTotalSecs(0); setReadProgress(0); setRecorded(false)
      announcedPhaseRef.current = -1
      const ctl = announce(line)
      speakCtlRef.current = ctl
      afterAnnounce(ctl, () => runStep(next))
      return next
    })
  }, [steps, lang, releaseWakeLock, stopSpeakNow, clearPending, announce, afterAnnounce, logPlayed]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── roda um passo pelo índice ──
  const runStep = useCallback((idx) => {
    const step = steps[idx]
    if (!step) return
    advanceGuardRef.current = false
    if (step === 'prayer') return runTimerStep('prayer')
    if (step === 'reflection') return runTimerStep('reflection')
    if (step === 'reading') return runReadingStep()
  }, [steps]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── passo com cronômetro (Oração / Reflexão) ──
  function runTimerStep(kind) {
    const data = kind === 'prayer' ? ACTS_DATA : REFLECTION_DATA
    const savedMin = kind === 'prayer' ? prayerMinutes() : reflectionMinutes()
    const perPhase = kind === 'prayer' ? actsPhaseMinutes(savedMin) : reflPhaseMinutes(savedMin)
    const bounds = phaseBounds(perPhase)
    const total = perPhase.reduce((a, b) => a + b, 0) * 60

    setTotalSecs(total)
    setElapsed(0)
    accumRef.current = 0
    startedAtRef.current = Date.now()
    announcedPhaseRef.current = -1
    playedBookRef.current = null
    played.start(kind, Date.now(), runningRef.current)

    // A primeira etapa vem logo depois do aviso do passo, sem outro som:
    // a voz lê a orientação dela.
    const firstPhase = data[0].title[lang] ?? data[0].title.pt
    speakCtlRef.current = say(L('phaseFirst').replace('{guidance}', phaseGuidance(data[0], lang)), { lang })
    setStatusLine(`${L(`step_${kind === 'prayer' ? 'prayer' : 'reflection'}`)} · ${firstPhase}`)
    // Falta um minuto: avisa uma vez, só se a última etapa começou bem
    // antes (lastMinuteWarns) — senão o aviso cortaria a orientação dela.
    let warnedLastMinute = !lastMinuteWarns(bounds, total)

    const runId = runIdRef.current
    clearInterval(tickRef.current)
    const tickId = setInterval(() => {
      // Rodada velha (saiu/avançou): este cronômetro não marca mais nada.
      if (runId !== runIdRef.current) { clearInterval(tickId); return }
      if (!runningRef.current) return
      const now = Math.min(accumRef.current + (Date.now() - startedAtRef.current) / 1000, total)
      setElapsed(now)

      const pi = phaseIndexAt(bounds, now)
      if (pi !== announcedPhaseRef.current) {
        const wasAnnounced = announcedPhaseRef.current !== -1
        announcedPhaseRef.current = pi
        const phaseTitle = data[pi].title[lang] ?? data[pi].title.pt
        setStatusLine(`${L(`step_${kind === 'prayer' ? 'prayer' : 'reflection'}`)} · ${phaseTitle}`)
        if (wasAnnounced) speakCtlRef.current = announce(L('phaseNext').replace('{guidance}', phaseGuidance(data[pi], lang)))
      }

      if (!warnedLastMinute && now >= total - 60 && now < total) {
        warnedLastMinute = true
        speakCtlRef.current = announce(L(`lastMinute_${kind}`))
      }

      if (now >= total) {
        clearInterval(tickRef.current)
        logPlayed()
        outcomeRef.current.done.push(kind)
        onMarkRoutineStep?.(kind)
        const ctl = announce(kind === 'prayer' ? L('prayerDone') : L('reflectionDone'))
        speakCtlRef.current = ctl
        afterAnnounce(ctl, advance, 400)
      }
    }, 500)
    tickRef.current = tickId
  }

  // ── passo de leitura ──
  // Em português, a gravação da NAA; em inglês (ou se a gravação falhar),
  // o texto lido pela voz.
  // `qIdx`: qual texto da fila de hoje (plano por tema com vários textos).
  async function runReadingStep(qIdx = 0) {
    const runId = runIdRef.current
    setStatusLine(L('step_reading'))
    setReadProgress(0)
    setRecorded(false)

    const rs = readingQueue[qIdx]
    // Sem sessão de leitura de hoje (plano por tema sem escolha, ou dia de
    // reflexão de livro) — anuncia e segue.
    if (!rs || rs.needsThemePick || rs.type === 'reflection' || rs.chStart == null) {
      outcomeRef.current.failed.push('reading')
      const ctl = say(L('readingSkipped'), { lang })
      speakCtlRef.current = ctl
      afterAnnounce(ctl, advance, 600)
      return
    }

    const ref = readingRef(rs, lang)
    setStatusLine(`${L('step_reading')} · ${ref}`)
    const wanted = recordedAudioFor(lang) ? chapterIdsFor(rs) : []
    const ids = wanted.length && await recordedAvailable(wanted) ? wanted : []
    if (runId !== runIdRef.current) return
    playedBookRef.current = rs.book
    played.start('reading', Date.now(), runningRef.current)

    function finishReading() {
      if (runId !== runIdRef.current) return
      logPlayed()
      // Marca o texto ouvido; a leitura do dia só fica feita quando o trecho
      // de hoje inteiro foi lido (toggleSession → guidedReadingComplete) —
      // no plano por tema, um texto dos vários do dia não fecha o dia.
      // (Quem ouve passando da meia-noite: o último texto fecha o dia novo.)
      onFinishReading?.(rs, { openedOn: qIdx + 1 >= readingQueue.length ? startedRef.current?.day : null })
      // Ainda há texto de hoje na fila: um sinal e o próximo.
      if (qIdx + 1 < readingQueue.length) {
        playChime()
        runReadingStep(qIdx + 1)
        return
      }
      outcomeRef.current.done.push('reading')
      const ctl = announce(L('readingDone'))
      speakCtlRef.current = ctl
      afterAnnounce(ctl, advance, 400)
    }

    if (ids.length > 0) {
      // O aviso do passo já disse o que vai ler: aqui só a versão.
      const intro = say(L('readingIntroRecorded'), { lang })
      speakCtlRef.current = intro
      await intro.done
      whenRunning(runId, () => {
        setRecorded(true)
        speakCtlRef.current = playRecordedChapters(ids, {
          betweenChapters: () => playChime(),
          // Começou o próximo: o anterior foi ouvido até o fim.
          onChapterStart: i => { if (i > 0 && runId === runIdRef.current) onChapterRead?.(rs, rs.chStart + i - 1) },
          onProgress: f => { if (runId === runIdRef.current) setReadProgress(f) },
          onDone: finishReading,
          onError: (_err, i) => {
            if (runId !== runIdRef.current) return
            setRecorded(false)
            readSpoken(runId, rs, rs.chStart + i, i / ids.length, finishReading)
          },
        })
      })
      return
    }

    const intro = say(L('readingIntro').replace('{title}', lang === 'en' ? (rs.titleEn || ref) : (rs.title || ref)), { lang })
    speakCtlRef.current = intro
    // espera o intro terminar, então lê (o `done` também resolve num
    // stop() — Sair/Pular —, por isso confere a rodada)
    await intro.done
    whenRunning(runId, () => readSpoken(runId, rs, rs.chStart, 0, finishReading))
  }

  // O texto da leitura pela voz, do capítulo fromCh até o fim. `base`: a
  // parte da barra que a gravação já cobriu.
  async function readSpoken(runId, rs, fromCh, base, onDone) {
    const bookName = lang === 'en' ? (rs.bookEn || rs.book) : rs.book
    const chunks = []
    // Em qual trecho da fala cada capítulo depois do primeiro começa. (A voz
    // avisa de lote em lote, então vale "já passou daqui", não "é aqui".)
    const starts = []
    try {
      const versionId = getSpeechVersionId(lang)
      const bookKey = lang === 'en' ? rs.bookEn : rs.book
      const chapters = await fetchBookText(versionId, bookKey)
      if (runId !== runIdRef.current) return
      for (let ch = fromCh; ch <= rs.chEnd; ch++) {
        const verses = chapters?.[String(ch)]?.verses ?? {}
        if (ch > fromCh) starts.push({ at: chunks.length, ch })
        chunks.push(L('chapterLabel').replace('{book}', bookName).replace('{n}', ch))
        for (const vn of Object.keys(verses).map(Number).sort((a, b) => a - b)) {
          for (const c of splitIntoChunks(verses[String(vn)])) chunks.push(c)
        }
      }
    } catch {
      if (runId !== runIdRef.current) return
      outcomeRef.current.failed.push('reading')
      const ctl = say(L('readingError'), { lang })
      speakCtlRef.current = ctl
      afterAnnounce(ctl, advance, 600)
      return
    }
    const total = chunks.length || 1
    whenRunning(runId, () => {
      speakCtlRef.current = speakSequence(chunks, {
        lang,
        onChunk: i => {
          setReadProgress(base + (1 - base) * ((i + 1) / total))
          while (starts.length && starts[0].at <= i && runId === runIdRef.current) onChapterRead?.(rs, starts.shift().ch - 1)
        },
        onDone: () => { if (runId === runIdRef.current) onDone() },
      })
    })
  }

  // ── controles ──
  function handleStart() {
    listen.stop()
    startedRef.current = { steps, queue: readingQueue, day: dateKey() }
    outcomeRef.current = { done: [], failed: [] }
    keepAwake(true)
    primeSpeech() // destrava o áudio no iOS (precisa ser dentro do gesto)
    primeChime()
    runIdRef.current++
    runningRef.current = true
    setScreen('running')
    setRunning(true)
    setStepIdx(0)
    requestWakeLock()
    const first = steps[0]
    const ctl = announce(`${L('welcome')} ${stepAnnouncement('firstStep', first)}`)
    speakCtlRef.current = ctl
    // Espera a boas-vindas terminar (antes: 2600 ms fixos, que cortavam a
    // fala no meio — ainda mais com a voz premium, que primeiro busca o
    // áudio). Pausado na boas-vindas, o `done` espera junto.
    const runId = runIdRef.current
    ctl.done.then(() => {
      if (runId !== runIdRef.current) return
      schedule(() => runStep(0), 600)
    })
  }

  function togglePause() {
    // Lê/escreve o ref direto (não dentro do updater do setRunning) pra
    // poder rodar a continuação pendente já com o fluxo "tocando".
    const next = !runningRef.current
    runningRef.current = next
    setRunning(next)
    if (!next) {
      // pausar
      accumRef.current = Math.min(accumRef.current + (Date.now() - (startedAtRef.current ?? Date.now())) / 1000, totalSecs || Infinity)
      startedAtRef.current = null
      played.pause(Date.now())
      pauseSpeech()
      releaseWakeLock()
    } else {
      // retomar
      startedAtRef.current = Date.now()
      played.resume(Date.now())
      resumeSpeech()
      requestWakeLock()
      keepAwake(true)
      // Uma pausa entre etapas que venceu enquanto estava pausado: segue
      // daqui (antes ela se perdia e a tela ficava parada pra sempre).
      const pending = pendingRef.current
      pendingRef.current = null
      if (pending) pending()
    }
  }

  function handleExit() {
    logPlayed()
    runIdRef.current++
    runningRef.current = false
    clearPending()
    clearInterval(tickRef.current)
    stopSpeakNow()
    releaseWakeLock()
    onExit?.()
  }

  function skipStep() {
    if (runningRef.current) { advance(); return }
    // Pausado: pula e retoma. A fala que estava pausada sai (senão voltaria
    // a tocar), e a pausa entre etapas não segura o toque.
    stopSpeakNow()
    resumeSpeech()
    runningRef.current = true
    setRunning(true)
    startedAtRef.current = Date.now()
    if (stepIdx + 1 < steps.length) { requestWakeLock(); keepAwake(true) }
    advanceGuardRef.current = false
    advance()
  }

  // ── botões do fone, do carro e da tela de bloqueio (Media Session) ──
  // Play/pausa e "próxima faixa" (pular a etapa). Sem suporte, nada muda.
  const mediaActionsRef = useRef(null)
  mediaActionsRef.current = { togglePause, skipStep }
  useEffect(() => {
    const ms = typeof navigator !== 'undefined' ? navigator.mediaSession : null
    if (!ms) return undefined
    const set = (action, fn) => { try { ms.setActionHandler(action, fn) } catch { /* ação não suportada */ } }
    set('play', () => { if (!runningRef.current) mediaActionsRef.current?.togglePause() })
    set('pause', () => { if (runningRef.current) mediaActionsRef.current?.togglePause() })
    set('nexttrack', () => mediaActionsRef.current?.skipStep())
    return () => {
      for (const action of ['play', 'pause', 'nexttrack']) set(action, null)
      try { ms.metadata = null } catch { /* noop */ }
    }
  }, [])
  useEffect(() => {
    const ms = typeof navigator !== 'undefined' ? navigator.mediaSession : null
    if (!ms || screen !== 'running' || !currentStep) return
    try {
      const detail = stepDetail(currentStep)
      if (typeof MediaMetadata !== 'undefined') {
        ms.metadata = new MediaMetadata({
          title: detail ? `${L(`step_${currentStep}`)} · ${detail}` : L(`step_${currentStep}`),
          artist: 'Jesus Corner',
          album: L('introTitle'),
        })
      }
      ms.playbackState = running ? 'playing' : 'paused'
    } catch { /* noop */ }
  }, [screen, currentStep, running]) // eslint-disable-line react-hooks/exhaustive-deps

  // ─────────────────────────────── render ───────────────────────────────
  if (screen === 'unsupported') {
    return (
      <div style={styles.wrap}>
        <div style={styles.center}>
          <AppIcon name="HelpCircle" size={34} color="rgba(255,255,255,.7)" />
          <p style={styles.bigLabel}>{L('unsupportedTitle')}</p>
          <p style={styles.sub}>{L('unsupportedBody')}</p>
          <button style={styles.exitBtn} onClick={handleExit}>{L('back')}</button>
        </div>
      </div>
    )
  }

  if (screen === 'intro') {
    const total = handsFreeTotal(choices, readingMin)
    const stepWord = n => (n === 1 ? L('stepsOne') : L('stepsMany').replace('{n}', n))
    const readingRefText = readingMin != null ? queueRef() : ''
    return (
      <div style={styles.wrap}>
        <button style={styles.closeBtn} onClick={handleExit} aria-label={L('back')} data-voltar="">
          <AppIcon name="X" size={20} color="rgba(255,255,255,.75)" />
        </button>
        <div style={{ ...styles.center, justifyContent: 'flex-start', gap: 12 }}>
          <span style={styles.introIcon}><AppIcon name="AudioLines" size={30} color="var(--bento-ink)" /></span>
          <p style={styles.bigLabel}>{L('introTitle')}</p>
          <p style={styles.sub}>{L('introBody')}</p>

          <div style={styles.totalBox} role="status" aria-live="polite">
            <span style={styles.totalLabel}>{L('totalTime')}</span>
            <span style={{ ...styles.totalValue, opacity: steps.length ? 1 : 0.35 }}>{totalLabel(total)}</span>
            <span style={styles.totalSub}>{steps.length ? stepWord(steps.length) : L('pickOne')}</span>
          </div>

          <div style={styles.pickList} role="group" aria-label={L('chooseSteps')}>
            {HANDS_FREE_STEPS.map((s, i) => {
              const available = s !== 'reading' || readingMin != null
              const on = choices.enabled[s] && available
              const name = L(`step_${s}`)
              const timed = s === 'prayer' || s === 'reflection'
              const off = on ? null : s === 'prayer' ? prayerOff : s === 'reflection' ? reflectionOff : null
              const lim = HANDS_FREE_LIMITS[s]
              return (
                <div key={s} style={{ ...styles.pickRow, borderTop: i ? '1px solid rgba(255,255,255,.08)' : 'none' }}>
                  <button
                    type="button" role="switch" aria-checked={on} disabled={!available}
                    onClick={() => toggleStep(s)}
                    style={{ ...styles.pickToggle, cursor: available ? 'pointer' : 'default' }}
                  >
                    <span aria-hidden="true" style={{ ...styles.pickCheck, background: on ? 'var(--bento-accent)' : 'transparent', boxShadow: on ? 'none' : 'inset 0 0 0 2px rgba(255,255,255,.55)' }}>
                      {on && <AppIcon name="Check" size={13} strokeWidth={2.6} color="var(--bento-ink)" />}
                    </span>
                    <span style={styles.pickText}>
                      <span style={styles.pickName}>
                        <AppIcon name={STEP_ICON[s]} size={15} color="white" /> {name}
                      </span>
                      <span style={styles.pickDetail}>
                        {s === 'reading' ? (available ? readingRefText : readingOff === 'done' ? L('readingOffDone') : readingOff === 'rest' ? L('readingOffRest') : readingOff === 'end' ? L('readingPlanEnd') : L(todaySession?.needsThemePick ? 'readingPick' : 'readingNone')) : off === 'done' ? L('stepOffDone') : off === 'rest' ? L('stepOffRest') : null}
                      </span>
                    </span>
                  </button>
                  {timed ? (
                    <div style={styles.stepper}>
                      <button type="button" style={{ ...styles.stepBtn, opacity: choices.minutes[s] <= lim.min ? 0.4 : 1 }} disabled={choices.minutes[s] <= lim.min} onClick={() => bumpMinutes(s, -1)} aria-label={L('lessMinute').replace('{step}', name)}>
                        <AppIcon name="Minus" size={15} strokeWidth={2.4} color="white" />
                      </button>
                      <span style={styles.stepValue}>{choices.minutes[s]} min</span>
                      <button type="button" style={{ ...styles.stepBtn, opacity: choices.minutes[s] >= lim.max ? 0.4 : 1 }} disabled={choices.minutes[s] >= lim.max} onClick={() => bumpMinutes(s, 1)} aria-label={L('moreMinute').replace('{step}', name)}>
                        <AppIcon name="Plus" size={15} strokeWidth={2.4} color="white" />
                      </button>
                    </div>
                  ) : (
                    <span style={{ ...styles.stepValue, minWidth: 0 }}>{available ? t('handsFree.audioTime', { n: readingMin }, lang) : '—'}</span>
                  )}
                </div>
              )
            })}
          </div>

          <button style={{ ...styles.primaryBtn, opacity: steps.length ? 1 : 0.4, cursor: steps.length ? 'pointer' : 'default' }} onClick={handleStart} disabled={!steps.length}>
            <AppIcon name="Play" size={16} color="var(--bento-ink)" /> {L('start')}
          </button>
          <p style={styles.tip}>{L('headphonesTip')}</p>
        </div>
      </div>
    )
  }

  if (screen === 'done') {
    // O dia inteiro feito: o próximo é o Dia concluído, como fora daqui.
    const dayDone = (session.todaysSteps ?? []).length > 0 && session.todaysSteps.every(k => session.todayRoutine?.[k])
    return (
      <div style={styles.wrap}>
        <div style={styles.center}>
          <span style={styles.doneIcon}><AppIcon name={ending === 'complete' ? 'Check' : 'AudioLines'} size={34} color="white" /></span>
          <p style={styles.bigLabel}>{L(END_TEXT[ending].title)}</p>
          <p style={styles.sub}>{L(END_TEXT[ending].body)}</p>
          {dayDone && onDayComplete
            ? <button style={styles.primaryBtn} onClick={onDayComplete}>{L('seeMyDay')}</button>
            : <button style={styles.primaryBtn} onClick={() => onNavigate?.('metrics')}>{L('seeProgress')}</button>}
          <button style={styles.exitBtn} onClick={handleExit}>{L('finish')}</button>
        </div>
      </div>
    )
  }

  // running
  const showTimer = currentStep === 'prayer' || currentStep === 'reflection'
  const pct = currentStep === 'reading' ? Math.round(readProgress * 100)
    : totalSecs ? Math.round((elapsed / totalSecs) * 100) : 0

  return (
    <div style={styles.wrap}>
      <button style={styles.closeBtn} onClick={handleExit} aria-label={L('back')} data-voltar="">
        <AppIcon name="X" size={20} color="rgba(255,255,255,.75)" />
      </button>

      <div style={styles.center}>
        <div style={styles.stepDots}>
          {steps.map((s, i) => (
            <span key={s} style={{
              ...styles.stepDot,
              background: i < stepIdx ? ROUTINE_STEP_COLORS[s]
                : i === stepIdx ? 'white' : 'rgba(255,255,255,.25)',
            }} />
          ))}
        </div>

        <span style={{ ...styles.runIcon, background: ROUTINE_STEP_COLORS[currentStep] }}>
          <AppIcon name={STEP_ICON[currentStep]} size={30} color="white" />
        </span>
        <p style={styles.runStep}>{L(`step_${currentStep}`)}</p>
        <p style={styles.runStatus}>{statusLine}</p>

        {showTimer && (
          <p style={styles.timer}>{fmt(Math.round(totalSecs - elapsed))}</p>
        )}

        <div style={styles.progressTrack}>
          <div style={{ ...styles.progressFill, width: `${pct}%` }} />
        </div>

        <div style={styles.controls}>
          <button style={styles.ctrlBtn} onClick={togglePause}>
            <AppIcon name={running ? 'Timer' : 'BookOpen'} size={18} color="white" />
            {running ? L('pause') : L('resume')}
          </button>
          <button style={styles.ctrlBtnGhost} onClick={skipStep}>
            <AppIcon name="ChevronRight" size={16} color="rgba(255,255,255,.8)" />
            {L('skipStep')}
          </button>
        </div>

        <p style={styles.tip}>{running ? L('runningTip') : L('pausedTip')}</p>
        {recorded && currentStep === 'reading' && (
          <p style={styles.credit}>{L('recordedCredit').replace('{credit}', recordedAudioFor(lang)?.attribution ?? '')}</p>
        )}
      </div>
    </div>
  )
}

const styles = {
  wrap: { position: 'relative', height: '100%', background: 'var(--bento-ink)', color: 'white', overflowY: 'auto', WebkitOverflowScrolling: 'touch' },
  center: { minHeight: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', gap: 14, padding: '52px 24px 110px' },
  closeBtn: { position: 'absolute', top: 14, right: 14, width: 40, height: 40, borderRadius: '50%', border: 'none', background: 'rgba(255,255,255,.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', zIndex: 2 },
  introIcon: { width: 64, height: 64, borderRadius: 20, background: 'var(--bento-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  doneIcon: { width: 64, height: 64, borderRadius: '50%', background: 'var(--bento-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  runIcon: { width: 76, height: 76, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  bigLabel: { fontFamily: 'var(--font-bento)', fontSize: 22, fontWeight: 800, letterSpacing: '-0.3px' },
  sub: { fontSize: 13, fontWeight: 500, color: 'rgba(255,255,255,.72)', lineHeight: 1.5, maxWidth: 320 },
  totalBox: { width: '100%', maxWidth: 340, borderRadius: 22, background: 'rgba(255,255,255,.07)', padding: '16px 16px 14px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, marginTop: 4 },
  totalLabel: { fontFamily: 'var(--font-bento)', fontSize: 10, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: 'rgba(255,255,255,.55)' },
  totalValue: { fontFamily: 'var(--font-bento)', fontSize: 46, fontWeight: 800, letterSpacing: '-1.5px', lineHeight: 1.05, color: 'var(--bento-accent)', fontVariantNumeric: 'tabular-nums' },
  totalSub: { fontSize: 12, fontWeight: 600, color: 'rgba(255,255,255,.6)' },
  pickList: { width: '100%', maxWidth: 340, borderRadius: 22, background: 'rgba(255,255,255,.07)', padding: '4px 14px', textAlign: 'left' },
  pickRow: { display: 'flex', alignItems: 'center', gap: 10, padding: '12px 0', minHeight: 56 },
  pickToggle: { flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 11, border: 'none', background: 'none', padding: 0, textAlign: 'left', color: 'white', fontFamily: 'var(--font-bento)' },
  pickCheck: { width: 24, height: 24, borderRadius: 8, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' },
  pickText: { minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 },
  pickName: { display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 14.5, fontWeight: 800 },
  pickDetail: { fontSize: 11.5, fontWeight: 500, color: 'rgba(255,255,255,.6)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
  stepper: { display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 },
  stepBtn: { width: 34, height: 34, borderRadius: '50%', border: 'none', background: 'rgba(255,255,255,.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
  stepValue: { minWidth: 52, textAlign: 'center', fontFamily: 'var(--font-bento)', fontSize: 14, fontWeight: 800, fontVariantNumeric: 'tabular-nums', flexShrink: 0 },
  credit: { fontSize: 10, fontWeight: 500, color: 'rgba(255,255,255,.45)', lineHeight: 1.4, maxWidth: 300 },
  tip: { fontSize: 11, fontWeight: 500, color: 'rgba(255,255,255,.5)', lineHeight: 1.5, maxWidth: 300, marginTop: 4 },
  stepDots: { display: 'flex', gap: 8, marginBottom: 4 },
  stepDot: { width: 8, height: 8, borderRadius: '50%' },
  runStep: { fontFamily: 'var(--font-bento)', fontSize: 20, fontWeight: 800 },
  runStatus: { fontSize: 13, fontWeight: 600, color: 'rgba(255,255,255,.8)', minHeight: 18 },
  timer: { fontFamily: 'var(--font-bento)', fontSize: 44, fontWeight: 300, letterSpacing: 3, fontVariantNumeric: 'tabular-nums', margin: '2px 0' },
  progressTrack: { width: '100%', maxWidth: 320, height: 5, background: 'rgba(255,255,255,.15)', borderRadius: 99, overflow: 'hidden' },
  progressFill: { height: '100%', background: 'white', borderRadius: 99, transition: 'width .5s ease' },
  controls: { display: 'flex', gap: 10, marginTop: 8, flexWrap: 'wrap', justifyContent: 'center' },
  ctrlBtn: { display: 'inline-flex', alignItems: 'center', gap: 7, border: 'none', borderRadius: 24, padding: '12px 22px', background: 'var(--bento-accent)', color: 'var(--bento-ink)', fontSize: 13, fontWeight: 800, cursor: 'pointer', fontFamily: 'var(--font-bento)' },
  ctrlBtnGhost: { display: 'inline-flex', alignItems: 'center', gap: 6, border: 'none', borderRadius: 24, padding: '12px 18px', background: 'rgba(255,255,255,.1)', color: 'rgba(255,255,255,.8)', fontSize: 12.5, fontWeight: 700, cursor: 'pointer', fontFamily: 'var(--font-bento)' },
  primaryBtn: { display: 'inline-flex', alignItems: 'center', gap: 8, border: 'none', borderRadius: 26, padding: '14px 28px', background: 'var(--bento-accent)', color: 'var(--bento-ink)', fontSize: 14, fontWeight: 800, cursor: 'pointer', fontFamily: 'var(--font-bento)', marginTop: 6 },
  exitBtn: { border: 'none', background: 'none', color: 'rgba(255,255,255,.6)', fontSize: 12.5, fontWeight: 700, cursor: 'pointer', fontFamily: 'var(--font-bento)', padding: 8 },
}
