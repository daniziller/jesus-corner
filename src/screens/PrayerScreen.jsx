// PrayerScreen.jsx — Oração. Dois jeitos, decididos em Meu Plano/Ajustar e
// só LIDOS aqui:
//
//   · ACTS (S1/S2, handoff-passos-pedidos-53-54 §2–§3): cada etapa numa
//     tela — cabeçalho com o relógio da oração inteira e a barra do dia, a
//     trilha das quatro etapas, o cartão preto com a orientação e, embaixo,
//     o cartão de escrita (Adoração, Confissão, Gratidão) ou a lista de
//     pedidos (Súplica). O botão laranja leva à etapa seguinte e, na
//     última, termina a oração. Na Súplica, o rótulo do cartão e "Ver os
//     {n} pedidos" abrem TODOS os pedidos numa folha por cima da tela,
//     com o relógio da etapa dentro dela — a oração não pausa nem sai da
//     tela (pedido dela, 2026-11-18); a lista de pedidos (O1) fica como
//     saída secundária da folha, e essa sim pausa.
//   · livre (36c, handoff-passos-36-37): sem etapas — não mudou.
//
// O motor é o mesmo dos dois: o relógio (useStepTimer), o aviso quando uma
// etapa zera, o tempo que sobra (ou falta) de uma etapa indo para as
// seguintes, e o que acontece ao terminar (finishPrayer).
//
// Privacidade: o que a pessoa escreve nas etapas vive só no estado desta
// tela (stageNotes) — não é gravado nem enviado a lugar nenhum, e some
// quando a oração termina.
import { useState, useEffect, useRef, useMemo } from 'react'
import { PRAYER_STAGES } from '../prayer/prayerStages'
import { getPrayerMethod } from '../prayer/prayerMethodStore'
import { getMyPrayerRequests } from '../groups/prayerRequestsStore'
import { incrementPrayerStat } from '../prayer/prayerStatsStore'
import { logSessionSeconds } from '../metrics/sessionDurationStore'
import { playStageChime } from '../utils/chime'
import { useStepTimer } from '../timer/useStepTimer'
import { usePlanTotalToday } from '../timer/usePlanTotalToday'
import { useStepClockInPlan } from '../timer/useStepClockInPlan'
import { resolveMinutes } from '../meuPlano/meuPlanoMath'
import { dayBarSegments, dayBarAria, stepSubtitle, actsTrail, actsTrailAria, stageCardLabel, actsFooter, stageClock, stageClockToggleAria, stageShare, resumeStep } from '../passos/passosMath'
import { useKeyboardInset } from '../passos/useKeyboardInset'
import { usePedidos } from '../pedidos/usePedidos'
import { t } from '../i18n'
import AppIcon from '../icons/AppIcon'
import PremiumLockCard from '../components/PremiumLockCard'
import StepTimerCard from '../components/timer/StepTimerCard'
import CabecalhoDoPasso from '../components/passos/CabecalhoDoPasso'
import RelogioDoPasso from '../components/passos/RelogioDoPasso'
import TrilhaActs from '../components/passos/TrilhaActs'
import CartaoAgora from '../components/passos/CartaoAgora'
import CartaoDeEscrita from '../components/passos/CartaoDeEscrita'
import PedidosDaSuplica from '../components/passos/PedidosDaSuplica'
import FolhaPedidosDaSuplica from '../components/passos/FolhaPedidosDaSuplica'
import FolhasDePedidos, { useFolhasDePedidos } from '../components/pedidos/FolhasDePedidos'
import RodapeDoPasso from '../components/passos/RodapeDoPasso'
import { stepName } from '../meuPlano/meuPlanoMath'

// `active`: a tela está na frente (ela fica montada, escondida, depois da
// primeira visita — ver prayerVisitedRef em App.jsx). `pedidosApi`,
// `formApi` e `initialStage` só existem para a pré-visualização de
// desenvolvimento.
export default function PrayerScreen({ session, authUser, stepMinutes, active = true, onPrayerCompleted, onNavigate, onExitGuided, onBack, timerControlsRef, onTimerRunningChange, onStageWhilePaused, onOpenRequest, pedidosApi, formApi, initialStage = 0 }) {
  const { lang } = session
  const guided = session.guided?.step === 'prayer'
  const L = (k, vars) => t(`prayer.${k}`, vars, lang)
  const email = authUser?.email
  const method = useMemo(getPrayerMethod, [])
  const acts = method === 'acts'
  const totalMinutes = stepMinutes?.prayer ?? session.plan.prayerMinutes
  const TOTAL_SECONDS = totalMinutes * 60

  // ACTS: um relógio só (o da oração inteira, no cabeçalho). A etapa
  // atual recebe, ao começar, uma parte igual do que SOBRA da oração
  // (passosMath.js/stageShare) — então o relógio da etapa e o do cabeçalho
  // contam a mesma coisa, e a última etapa termina junto com a oração.
  // currentStageIdx só avança por toque (etapa que zera não avança
  // sozinha — o relógio só segue contando).
  // Reaberta no mesmo dia, a oração continua do tempo e da etapa em que
  // parou (resumeStep), como o cartão do Meu Plano diz.
  const [resumed] = useState(() => resumeStep(session.todayRoutine, 'prayer', { totalSeconds: TOTAL_SECONDS, stages: PRAYER_STAGES.length }))
  const [currentStageIdx, setCurrentStageIdx] = useState(resumed.stage || initialStage)
  const [stageElapsedBefore, setStageElapsedBefore] = useState(resumed.stageStart)
  const stagesLeft = PRAYER_STAGES.length - currentStageIdx
  const currentStageSeconds = stageShare(TOTAL_SECONDS, stageElapsedBefore, stagesLeft)
  const [stageNotes, setStageNotes] = useState({})
  const [freeNote, setFreeNote] = useState('')
  const [justZeroed, setJustZeroed] = useState(false)

  // ACTS — os pedidos da Súplica (S2): os meus, os dos meus grupos e os dos
  // meus amigos, com o mesmo "orei" da lista de pedidos. Pedidos de oração
  // são da Comunidade, então Premium: quem não assina não carrega a lista.
  const pedidos = usePedidos({ api: pedidosApi, enabled: acts && !!session.hasPremium, active })

  // Oração livre — a linha-resumo "Pedidos de oração" (36c, sem mudança).
  // Falha de leitura não é "nenhum pedido": o store lança, e a linha avisa.
  const [requests, setRequests] = useState([])
  const [requestsLoadError, setRequestsLoadError] = useState(false)
  useEffect(() => {
    if (acts) return
    getMyPrayerRequests().then(setRequests).catch(err => { console.error('Failed to load prayer requests', err); setRequestsLoadError(true) })
  }, [acts])
  const activeRequests = requests.filter(r => r.status !== 'closed')
  const requestCounts = { active: activeRequests.length, group: activeRequests.filter(r => !r.isMine).length }

  // A folha com todos os pedidos da Súplica, por cima da oração.
  const [requestsSheetOpen, setRequestsSheetOpen] = useState(false)
  // A seção (tag ou grupo) em que a folha abre: "Ver os {n} pedidos".
  const [requestsSheetTab, setRequestsSheetTab] = useState('todos')
  // As outras folhas dos pedidos (o pedido aberto, "Como Deus respondeu?",
  // "Fazer um pedido", "Suas tags") — as mesmas da lista de pedidos.
  const folhas = useFolhasDePedidos()

  // A etapa retomada que já tinha zerado não toca o aviso de novo.
  const [zeroedAtStart] = useState(() => (resumed.elapsed > 0 && resumed.elapsed - stageElapsedBefore >= currentStageSeconds ? [currentStageIdx] : []))
  const zeroedStagesRef = useRef(new Set(zeroedAtStart))

  // Detecta quando a etapa ACTS atual zera, pra tocar o chime — a lógica
  // de motor (running/elapsed/pausa por aba oculta/wake lock) é do hook
  // compartilhado (src/timer/useStepTimer.js).
  function handleTick(now) {
    if (!acts) return
    const stageLocal = now - stageElapsedBefore
    const remaining = currentStageSeconds - stageLocal
    if (remaining <= 0 && !zeroedStagesRef.current.has(currentStageIdx)) {
      zeroedStagesRef.current.add(currentStageIdx)
      navigator.vibrate?.(200)
      playStageChime()
      setJustZeroed(true)
      setTimeout(() => setJustZeroed(false), 700)
    }
  }
  const { running, elapsedSeconds: elapsed, start, toggle: toggleRunning, pause, computeElapsed } = useStepTimer({ onTick: handleTick, initialSeconds: resumed.elapsed })
  const planPriorSeconds = usePlanTotalToday()
  const planSeconds = planPriorSeconds + elapsed
  // Dentro do plano guiado, o relógio da Oração anda junto com o do plano:
  // pausar um pausa os dois (ver timer/useStepClockInPlan.js).
  const doneRef = useRef(false)
  const plan = useStepClockInPlan({ active, start, pause, doneRef })
  const toggleClock = plan.inPlan ? plan.toggle : toggleRunning

  // ACTS: o relógio começa a contar quando a tela aparece — o cabeçalho
  // novo não tem botão de iniciar, só a pílula, que pausa e retoma. Uma
  // vez só: quem pausa (ou sai do app, que pausa) retoma pelo toque.
  const autoStartedRef = useRef(false)
  useEffect(() => {
    if (plan.inPlan || !acts || !active || autoStartedRef.current) return
    autoStartedRef.current = true
    start()
  }, [acts, active, start, plan.inPlan])

  // Abrir a lista de pedidos ou os comentários de um pedido pausa a oração;
  // na volta ela continua, se era isso que a tinha pausado.
  const pausedToLeaveRef = useRef(false)
  function pauseToLeave() {
    pausedToLeaveRef.current = running
    pause()
  }
  useEffect(() => { if (running) pausedToLeaveRef.current = false }, [running])
  useEffect(() => {
    if (!active || !pausedToLeaveRef.current) return
    pausedToLeaveRef.current = false
    if (!plan.inPlan && !doneRef.current) start()
  }, [active]) // eslint-disable-line react-hooks/exhaustive-deps

  // Avança pra próxima etapa ("Pular" ou o botão laranja com o nome dela):
  // marca onde a etapa nova começou; o tempo dela sai de stageShare — o
  // que sobrou (ou faltou) da etapa atual se divide pelas seguintes.
  function advanceStage() {
    setStageElapsedBefore(computeElapsed())
    setCurrentStageIdx(idx => idx + 1)
  }

  // Ao trocar de etapa, a tela volta ao topo.
  const bodyRef = useRef(null)
  useEffect(() => { bodyRef.current?.scrollTo?.(0, 0) }, [currentStageIdx])

  function setStageNote(text) {
    const stage = PRAYER_STAGES[currentStageIdx]
    setStageNotes(prev => ({ ...prev, [stage.id]: text }))
  }

  // Seta de voltar em modo guiado (varredura 2026-10-25): onExitGuided só
  // zera o fluxo, não navega — parecia morta no 1º toque. Sai do modo
  // guiado E volta.
  function handleBack() {
    if (guided) onExitGuided?.()
    onBack?.()
  }

  function finishPrayer() {
    doneRef.current = true
    pause()
    logSessionSeconds('prayer', elapsed).catch(err => console.error('Failed to log prayer session seconds', err))
    incrementPrayerStat(email, 'timerCompletions').catch(() => {})
    onPrayerCompleted?.(elapsed)
  }

  // Pedido dela (2026-10-22): o relógio da Oração já continua contando
  // em segundo plano ao trocar de aba (a tela fica sempre montada, ver
  // prayerVisitedRef em App.jsx) — faltava só um jeito de VER isso de
  // outra aba. `timerControlsRef` (dono é o App, ver lá) guarda os
  // controles pro pill flutuante global ler/chamar de fora; reescrever
  // a cada render é de graça (mesma técnica de prayerVisitedRef — sem
  // efeito, sem re-render extra). O efeito só avisa o App quando
  // `running` muda de VERDADE (liga/pausa), não a cada tick de 250ms.
  if (timerControlsRef) {
    timerControlsRef.current = { toggle: toggleClock, finish: finishPrayer, computeElapsed, stage: acts ? { stage: currentStageIdx, stageStart: Math.round(stageElapsedBefore) } : null, totalSeconds: TOTAL_SECONDS, label: L('pageTitle') }
  }
  useEffect(() => { onTimerRunningChange?.(running) }, [running]) // eslint-disable-line react-hooks/exhaustive-deps
  // Trocar de etapa com o relógio pausado: a pausa já guardou a etapa antiga.
  const savedStageRef = useRef(currentStageIdx)
  useEffect(() => {
    if (savedStageRef.current === currentStageIdx) return
    savedStageRef.current = currentStageIdx
    if (!running) onStageWhilePaused?.()
  }, [currentStageIdx]) // eslint-disable-line react-hooks/exhaustive-deps

  // O teclado passa por cima da página: o fundo da tela sobe com ele, e o
  // rodapé e o campo ficam à vista.
  const keyboardInset = useKeyboardInset()

  if (acts) {
    const stage = PRAYER_STAGES[currentStageIdx]
    const isSuplica = stage.id === 'suplica'
    const footer = actsFooter(PRAYER_STAGES, currentStageIdx, lang)
    // O relógio da etapa: o tempo dela que já passou é o total corrido menos
    // o que as etapas anteriores levaram.
    const stageSeconds = currentStageSeconds
    const stageElapsed = Math.max(0, elapsed - stageElapsedBefore)
    // Tocar no relógio da etapa (no cartão, na folha dos pedidos ou no
    // pedido aberto) pausa e retoma a oração inteira, como o do cabeçalho.
    const stageTimer = { ...stageClock(stageSeconds, stageElapsed), aria: stageClockToggleAria(stageSeconds, stageElapsed, running, lang), running, onToggle: toggleClock }
    return (
      <div style={{ ...styles.screen, paddingBottom: keyboardInset, boxSizing: 'border-box' }}>
        <CabecalhoDoPasso
          title={stepName('prayer', lang)} subtitle={stepSubtitle(session.todaysSteps, 'prayer', 'ACTS', lang)}
          onBack={handleBack} backLabel={t('a11y.goBack', undefined, lang)}
          clock={<RelogioDoPasso totalSeconds={TOTAL_SECONDS} elapsedSeconds={elapsed} running={running} onToggle={toggleClock} flash={justZeroed} lang={lang} />}
          segments={dayBarSegments({ todaysSteps: session.todaysSteps, minutes: resolveMinutes(stepMinutes, session.plan), dayEntry: session.todayRoutine, current: 'prayer' })}
          barLabel={dayBarAria(session.todaysSteps, 'prayer', lang)}
        />

        <div ref={bodyRef} style={styles.actsBody}>
          <TrilhaActs trail={actsTrail(PRAYER_STAGES, currentStageIdx, lang)} ariaLabel={actsTrailAria(PRAYER_STAGES, currentStageIdx, lang)} />
          <CartaoAgora
            label={stageCardLabel(currentStageIdx, PRAYER_STAGES.length, stageSeconds, lang)}
            clock={stageTimer}
            title={stage.title[lang] ?? stage.title.pt}
            text={stage.explanation[lang] ?? stage.explanation.pt}
          />
          {!isSuplica ? (
            <CartaoDeEscrita
              key={stage.id}
              starters={stage.starters[lang] ?? stage.starters.pt}
              value={stageNotes[stage.id] ?? ''} onChange={setStageNote}
            />
          ) : !session.hasPremium ? (
            <PremiumLockCard lang={lang} onNavigate={onNavigate} title={L('suplicaLockTitle')} sub={L('suplicaLockSub')} />
          ) : (
            <PedidosDaSuplica
              list={pedidos.list} tags={pedidos.tags} loading={pedidos.loading} error={pedidos.error} sessionMarks={pedidos.sessionMarks}
              onOrar={pedidos.orar} onDesfazer={pedidos.desfazer} onAdd={folhas.openAdd}
              onOpenAll={key => { setRequestsSheetTab(key ?? 'todos'); setRequestsSheetOpen(true) }}
              onOpenPedido={folhas.openPedido} onEditTags={folhas.openTags}
            />
          )}
        </div>

        <RodapeDoPasso
          secondary={{ label: footer.skip, onClick: footer.last ? finishPrayer : advanceStage }}
          primary={{ label: footer.primary, onClick: footer.last ? finishPrayer : advanceStage }}
        />

        {requestsSheetOpen && isSuplica && (
          <FolhaPedidosDaSuplica
            list={pedidos.list} tags={pedidos.tags} loading={pedidos.loading} error={pedidos.error} sessionMarks={pedidos.sessionMarks}
            clock={stageTimer} initialTab={requestsSheetTab}
            onOrar={pedidos.orar} onDesfazer={pedidos.desfazer} onAdd={folhas.openAdd}
            onOpenPedido={folhas.openPedido} onEditTags={folhas.openTags}
            onOpenFullList={() => { setRequestsSheetOpen(false); pauseToLeave(); onNavigate?.('prayerRequests') }}
            onClose={() => setRequestsSheetOpen(false)}
          />
        )}
        {isSuplica && session.hasPremium && (
          <FolhasDePedidos
            ui={folhas} pedidos={pedidos} lang={lang} authUser={authUser} hasAI={session.hasAI} formApi={formApi}
            clock={stageTimer} inPrayer over={requestsSheetOpen}
            onOpenComments={onOpenRequest ? p => { setRequestsSheetOpen(false); pauseToLeave(); onOpenRequest(p) } : undefined}
          />
        )}
      </div>
    )
  }

  // ── Oração livre (36c) — sem mudança ──────────────────────────────────
  // "passo N de M" do cabeçalho — sempre os passos de HOJE (session.
  // todaysSteps, App.jsx), não só dentro do modo guiado: Oração pode ser o
  // único passo restante hoje e nunca entrar em guidedFlow (ver
  // startGuidedRoutine em App.jsx), mas o cabeçalho sempre mostra a
  // posição mesmo assim.
  const todaysSteps = session.todaysSteps ?? ['prayer']
  const stepIdx = Math.max(0, todaysSteps.indexOf('prayer'))
  return (
    <div style={styles.screen}>
      <div style={styles.header}>
        <button style={styles.backBtn} onClick={handleBack} aria-label={t('a11y.goBack', undefined, lang)} data-voltar="">
          <AppIcon name="ChevronLeft" size={16} strokeWidth={2} color="var(--bento-ink)" />
        </button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={styles.title}>{L('pageTitle')}</p>
          <p style={styles.subtitle}>{L('stepOf', { n: stepIdx + 1, total: todaysSteps.length })} · {L('methodSuffixFree')}</p>
        </div>
      </div>

      <div style={styles.body}>
        <div style={styles.fixedCard}>
          <p style={styles.fixedText}>{L('fixedVerse')}</p>
        </div>

        {/* Sem etapas: o cronômetro compartilhado conta o passo inteiro,
            em contagem regressiva contra o total configurado. */}
        <StepTimerCard
          lang={lang}
          planSeconds={planSeconds} etapaSeconds={elapsed}
          etapaDurationSeconds={TOTAL_SECONDS}
          running={running} onToggle={toggleClock} onStop={finishPrayer}
          playLabel={L('playBtn')} pauseLabel={L('pauseBtn')}
        />

        <div style={styles.helpCard}>
          <p style={styles.helpLabel}>{L('freeNoteLabel')}</p>
          <textarea
            style={styles.textarea}
            placeholder={L('freeWritePlaceholder')}
            value={freeNote}
            onChange={e => setFreeNote(e.target.value)}
          />
        </div>

        {/* Pedidos de oração — linha navegável → PrayerRequestsScreen. */}
        <button type="button" style={styles.requestsRow} onClick={() => onNavigate?.('prayerRequests')}>
          <span style={styles.requestsIcon}><AppIcon name="Heart" size={16} color="var(--bento-sand-icon)" /></span>
          <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
            <p style={styles.requestsTitle}>{L('requestsRowTitle')}</p>
            <p style={styles.requestsSub}>
              {requestsLoadError ? L('suplicaLoadError') : (
                <>
                  {L(requestCounts.active === 1 ? 'requestsCountActiveOne' : 'requestsCountActiveMany', { n: requestCounts.active })}
                  {requestCounts.group > 0 ? ` · ${L(requestCounts.group === 1 ? 'requestsCountGroupOne' : 'requestsCountGroupMany', { n: requestCounts.group })}` : ''}
                </>
              )}
            </p>
          </div>
          <AppIcon name="ChevronRight" size={15} color="var(--bento-t5)" />
        </button>
      </div>

      <div style={styles.footer}>
        <button style={{ ...styles.nextBtn, flex: 1 }} onClick={finishPrayer}>
          <span>{L('finishPrayingBtn')}</span>
          <span><AppIcon name="ArrowRight" size={16} strokeWidth={2.4} style={{ verticalAlign: '-3px' }} /></span>
        </button>
      </div>
    </div>
  )
}

const FONT = 'var(--font-bento)'
const styles = {
  screen: { height: '100%', display: 'flex', flexDirection: 'column', background: 'var(--bento-bg)' },

  // ACTS (S1/S2): o corpo rola entre o cabeçalho e o rodapé presos.
  actsBody: { flex: 1, minHeight: 0, overflowY: 'auto', WebkitOverflowScrolling: 'touch', padding: '14px 20px 0', display: 'flex', flexDirection: 'column', gap: 10 },

  // Oração livre (36c).
  header: { flexShrink: 0, display: 'flex', alignItems: 'center', gap: 12, padding: '20px 20px 14px' },
  backBtn: { width: 44, height: 44, flexShrink: 0, borderRadius: 14, border: 'none', background: 'var(--bento-card)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
  title: { fontFamily: FONT, fontSize: 17, fontWeight: 800, color: 'var(--bento-ink)', letterSpacing: '-.3px', margin: 0 },
  subtitle: { fontFamily: FONT, fontSize: 12, fontWeight: 500, color: 'var(--bento-t3)', margin: '2px 0 0' },

  body: { flex: 1, overflowY: 'auto', WebkitOverflowScrolling: 'touch', padding: '14px 20px 4px', display: 'flex', flexDirection: 'column', gap: 10 },

  fixedCard: { borderRadius: 20, background: 'var(--bento-sand)', padding: '16px 18px', borderLeft: '3px solid var(--bento-sand-icon)' },
  fixedText: { fontFamily: FONT, fontSize: 14.5, fontWeight: 500, fontStyle: 'italic', lineHeight: 1.4, color: 'var(--bento-sand-ink-strong)', margin: 0 },

  helpCard: { borderRadius: 22, background: 'var(--bento-card)', padding: '16px 18px' },
  helpLabel: { fontFamily: FONT, fontSize: 10, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--bento-t4)', margin: '0 0 10px' },
  textarea: { width: '100%', minHeight: 84, boxSizing: 'border-box', border: 'none', borderRadius: 14, background: 'var(--bento-line)', padding: '12px 14px', fontFamily: FONT, fontSize: 13.5, fontWeight: 500, color: 'var(--bento-ink)', resize: 'vertical', margin: '4px 0 10px' },

  requestsRow: { width: '100%', boxSizing: 'border-box', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 14, background: 'var(--bento-card)', borderRadius: 22, padding: '16px 18px' },
  requestsIcon: { width: 36, height: 36, flexShrink: 0, borderRadius: 12, background: 'var(--bento-mark)', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  requestsTitle: { fontFamily: FONT, fontSize: 14.5, fontWeight: 800, color: 'var(--bento-ink)', margin: '0 0 2px' },
  requestsSub: { fontFamily: FONT, fontSize: 11.5, fontWeight: 500, color: 'var(--bento-t3)', margin: 0 },

  footer: { flexShrink: 0, display: 'flex', gap: 10, padding: '12px 20px calc(20px + var(--safe-bottom))' },
  nextBtn: { flex: 1, height: 54, borderRadius: 18, border: 'none', background: 'var(--bento-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, cursor: 'pointer', fontFamily: FONT, fontSize: 15, fontWeight: 800, color: 'var(--bento-ink)' },
}
