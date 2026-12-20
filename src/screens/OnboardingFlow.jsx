// OnboardingFlow.jsx — o onboarding enxuto (2026-12-20): uma pergunta
// sobre o que faz a pessoa parar, a demonstração que responde a ela, o
// tempo e os dias de leitura numa tela só (com a previsão de término ao
// vivo, a mesma de "Meu tempo de leitura"), onde começar e os planos.
// Dali vai direto para o cadastro: a tela de "resultado" saiu, e o resumo
// do que foi escolhido aparece no próprio cadastro.
//
// O que saiu e por quê:
//  - "Você já tentou ler a Bíblia?": só mudava uma linha de texto.
//  - Tempo de oração e de reflexão: são passos do Premium; o total que a
//    tela somava não era o que o grátis via no Hoje. Ficam no padrão e
//    mudam em Meu Plano → Ajustar plano.
//  - Horário do lembrete: agora é oferecido depois da primeira leitura
//    (LembreteSheet.jsx), quando a pessoa já viu para que serve.
//
// As respostas vão para App.finishOnboarding, que grava tudo e abre o
// cadastro (ninguém lê sem conta, decisão de 2026-09-07).
import { useState, useMemo, useEffect, useRef } from 'react'
import { t } from '../i18n'
import { getAppLanguage } from '../i18n/appLanguageStore'
import AppIcon from '../icons/AppIcon'
import OnboardingDemo from './OnboardingDemo'
import ChooseStartScreen from './ChooseStartScreen'
import OnboardingPlans from './OnboardingPlans'
import { trialOffered } from '../billing/trialStore'
import WeeklyDaysPicker from '../components/WeeklyDaysPicker'
import { deriveProgress, computeBookChapterCounts } from '../utils/progress'
import { computeProjection, formatYearsMonths } from '../plan/readingProjection'
import { perWeekLabel } from '../meuPlano/ajustarMath'
import { countTrue, WEEKLY_DAYS_PRESETS } from '../routine/weeklyDaysStore'
import { trackOnboardingEvent } from '../analytics/onboardingEvents'
import { restoreOnboardingState } from '../onboarding/onboardingDraft'
import {
  PAINS, REMINDERS, demoFor, planIdFor,
  STEP_MINUTES_DEFAULT, STEP_MINUTES_STEP, STEP_MINUTES_MIN, STEP_MINUTES_MAX,
} from '../onboarding/onboardingAnswers'

const FONT = 'var(--font-bento)'
// Duas perguntas numeradas (o que faz parar · tempo e dias), com a
// demonstração entre elas; depois "onde começar" e os planos, que têm a
// própria tela. O último passo chama finish() e abre o cadastro.
const STEPS = ['pains', 'demo', 'time', 'chooseStart', 'plans']
const TOTAL_QUESTIONS = 2
const EMPTY_SET = new Set()

// `initialAnswers`: as respostas de antes, quando a pessoa volta do
// cadastro (A-x4) — cada pergunta começa com o que ela já tinha escolhido e
// o fluxo abre direto no resultado; Voltar dali refaz o caminho com as
// respostas preservadas.
export default function OnboardingFlow({ onFinish, onBack, initialAnswers = null }) {
  const lang = getAppLanguage() ?? 'pt'
  const L = (k, vars) => t(`onb.${k}`, vars, lang)
  const [initial] = useState(() => restoreOnboardingState(initialAnswers, {
    prayerMinutes: STEP_MINUTES_DEFAULT.prayer,
    readingMinutes: STEP_MINUTES_DEFAULT.reading,
    reflectionMinutes: STEP_MINUTES_DEFAULT.reflection,
    reminderKey: 'morning',
    weeklyDays: WEEKLY_DAYS_PRESETS.weekdays,
  }, REMINDERS))
  const [stepIdx, setStepIdx] = useState(initial.restored ? STEPS.indexOf('plans') : 0)
  const [pains, setPains] = useState(initial.pains)
  // Só o tempo de leitura é perguntado. Oração e reflexão ficam no padrão
  // (ou no que a pessoa já tinha, voltando do cadastro).
  const prayerMinutes = initial.prayerMinutes
  const reflectionMinutes = initial.reflectionMinutes
  const [readingMinutes, setReadingMinutes] = useState(initial.readingMinutes)
  // 27a — dias específicos da semana, não só uma quantidade (substitui o
  // antigo 15d/"quantos dias", fundido aqui por decisão já tomada). Padrão
  // "dias úteis" — o mesmo default de weekly_days no banco (migration 0049),
  // pra a pré-visualização do onboarding já nascer igual ao que uma conta
  // nova teria de qualquer jeito.
  const [weeklyDays, setWeeklyDays] = useState(initial.weeklyDays)
  // 28d, pergunta extra no fim — onde começar (Gênesis/Mateus/outro
  // livro/sem plano) e em que ordem. null até a pessoa passar por lá.
  const [startChoice, setStartChoice] = useState(initial.startChoice)
  // "Começar 3 dias grátis" (OnboardingPlans, 2026-12-09): true/false depois
  // da tela de planos. O teste em si começa quando a conta nasce.
  const [offerTrial] = useState(() => trialOffered())
  const [starting, setStarting] = useState(false)

  const step = STEPS[stepIdx]
  const next = () => setStepIdx(i => Math.min(i + 1, STEPS.length - 1))
  const back = () => (stepIdx === 0 ? onBack() : setStepIdx(i => i - 1))

  // Funil de onboarding do admin (23a) — reinstrumentado aqui porque o
  // funil antigo (api/admin/metrics.js) apontava pros passos do wizard de
  // 6 perguntas que este arquivo substituiu (ver Nota obrigatória do
  // handoff acima); nada mais gravava evento nenhum desde então, então o
  // funil ficava mostrando zero pra quase tudo. Um evento por passo visto
  // (nome do passo = chave do evento, ver STEPS acima e o whitelist em
  // api/track-onboarding-event.js) — sessão anônima, best-effort, nunca
  // trava o onboarding.
  // Voltando do cadastro, o resultado já foi contado da primeira vez.
  const skipFirstTrack = useRef(initial.restored)
  useEffect(() => {
    if (skipFirstTrack.current) { skipFirstTrack.current = false; return }
    trackOnboardingEvent(step)
  }, [step])

  // Estrutura da Bíblia (blocos/livros/capítulos) — dado estrutural, não
  // progresso; completedSet vazio e planId 'standard' aqui não mudam essa
  // estrutura, só serviriam pra tamanho de sessão (que 28d/ChooseStartScreen
  // não usa). Mesma fonte que App.jsx usa pra tudo isso, sem duplicar nada.
  const { blocks, sessionsByBlock } = useMemo(() => deriveProgress(EMPTY_SET, 'standard', 'ot_first', null), [])
  const bookChapterCounts = useMemo(() => computeBookChapterCounts(sessionsByBlock), [sessionsByBlock])

  // Projeção real (mesma conta de 26d/30b, ver readingProjection.js) — usa
  // os dias marcados em `weeklyDays`, que já existe com um padrão sensato
  // antes mesmo de a pessoa responder a pergunta 4: a pré-visualização em
  // "minutes" (15f) e o cartão de "days" (27a) mostram sempre o número
  // certo pro estado atual, recalculado a cada toque.
  const projection = useMemo(
    () => computeProjection({ completedSet: EMPTY_SET, readingMinutesPerDay: readingMinutes, weeklyDays, lang }),
    [readingMinutes, weeklyDays, lang]
  )

  function buildAnswers(wantsTrial) {
    return {
      history: null, pains, prayerMinutes, readingMinutes, reflectionMinutes,
      // `minutes`: o tempo que a pessoa escolheu (só a leitura).
      minutes: readingMinutes,
      readOnly: false,
      planId: planIdFor(readingMinutes),
      weeklyDays,
      days: countTrue(weeklyDays),
      startBook: startChoice?.book ?? null,
      startOrder: startChoice?.order ?? 'biblical',
      trial: offerTrial && wantsTrial === true,
    }
  }

  async function finish(wantsTrial) {
    if (starting) return
    setStarting(true)
    // 'result' = terminou o onboarding (o funil do admin conta por ele,
    // desde quando existia a tela de resultado). Voltando do cadastro, já
    // foi contado.
    if (!initial.restored) trackOnboardingEvent('result')
    try {
      await onFinish(buildAnswers(wantsTrial))
    } catch (err) {
      console.error('Failed to start reading', err)
      setStarting(false)
    }
  }

  if (step === 'demo') {
    return <OnboardingDemo kind={demoFor(pains)} onContinue={next} onSkip={next} />
  }

  // 28d — "onde começar", pergunta extra no fim do onboarding (não conta
  // nas 5 numeradas). completedSet vazio de propósito: um convidado
  // recém-chegado nunca tem progresso ainda, então a tela nem mostra o
  // cartão bege de "você já tem capítulos marcados" — só as opções.
  if (step === 'chooseStart') {
    return (
      <ChooseStartScreen
        session={{ lang, hasNoPlan: false, readingOrder: 'ot_first', activeAltPlan: null }}
        completedSet={EMPTY_SET}
        bookChapterCounts={bookChapterCounts}
        blocks={blocks}
        initialChoice={startChoice}
        onContinue={(book, order) => { setStartChoice({ book, order }); next() }}
        onBack={back}
      />
    )
  }

  if (step === 'plans') {
    return <OnboardingPlans lang={lang} trial={offerTrial} busy={starting} onContinue={wantsTrial => finish(!!wantsTrial)} onBack={back} />
  }

  if (step === 'pains') {
    const toggle = id => setPains(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id]))
    return (
      <QuestionShell L={L} n={1} onBack={back} onSkip={() => { setPains([]); next() }}
        title={L('painsTitle')} sub={L('painsSub')} subMargin={24}
        why={L('painsWhy')} btnLabel={L('painsBtn')} onContinue={next}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
          {PAINS.map(id => {
            const on = pains.includes(id)
            const key = `pain${id[0].toUpperCase()}${id.slice(1)}`
            return (
              <button key={id} type="button" role="checkbox" aria-checked={on} onClick={() => toggle(id)}
                style={{ ...s.checkCard, background: on ? 'var(--bento-accent)' : 'var(--bento-card)' }}>
                <span style={{ ...s.checkBox, ...(on ? s.checkBoxOn : s.checkBoxOff) }}>
                  {on && <AppIcon name="Check" size={11} strokeWidth={3.4} color="var(--bento-accent)" />}
                </span>
                <span style={{ ...s.checkText, fontWeight: on ? 800 : 700 }}>{L(key)}</span>
              </button>
            )
          })}
        </div>
      </QuestionShell>
    )
  }

  // Tempo e dias numa tela só, com a previsão recalculada a cada toque
  // (a mesma conta de "Meu tempo de leitura", readingProjection.js).
  if (step === 'time') {
    const daysCount = countTrue(weeklyDays)
    return (
      <QuestionShell L={L} n={2} onBack={back} onSkip={next}
        title={L('timeTitle')} sub={L('timeSub')} subMargin={18}
        why={L('timeWhy')} btnLabel={L('continueBtn')} onContinue={next}>
        <StepMinutesRow
          dark label={L('timeReadingLabel')} sub={L('timeReadingSub')} value={readingMinutes} unit={L('min')}
          decLabel={L('timeLess')} incLabel={L('timeMore')}
          onDecrease={() => setReadingMinutes(v => Math.max(STEP_MINUTES_MIN.reading, v - STEP_MINUTES_STEP))}
          onIncrease={() => setReadingMinutes(v => Math.min(STEP_MINUTES_MAX.reading, v + STEP_MINUTES_STEP))}
        />
        <p style={s.fieldLabel}>{L('timeDaysLabel')} · {perWeekLabel(weeklyDays, lang)}</p>
        <WeeklyDaysPicker days={weeklyDays} onChange={setWeeklyDays} lang={lang} />
        {projection.monthsRemaining != null && (
          <div style={s.totalCard} aria-live="polite">
            <p style={s.forecastLabel}>{L('timeForecastLabel')}</p>
            <p style={s.forecastValue}>{formatYearsMonths(projection.monthsRemaining, lang)}</p>
            {projection.finishDateLabel && <p style={s.forecastSub}>{L('timeForecastDate', { date: projection.finishDateLabel })}</p>}
            <p style={s.forecastSub}>{L('timeForecastNote', { days: daysCount })}</p>
          </div>
        )}
      </QuestionShell>
    )
  }

  // Nunca deveria chegar aqui (todo valor de STEPS tem um bloco acima) —
  // guarda de segurança, não uma tela de verdade.
  return null
}

/* ── Casca comum das cinco perguntas ── */
function QuestionShell({ L, n, onBack, onSkip, title, sub, subMargin, why, btnLabel, onContinue, children }) {
  return (
    <div style={s.screen}>
      <div style={s.header}>
        <button type="button" style={s.backBtn} onClick={onBack} aria-label={L('back')} data-voltar="">
          <AppIcon name="ChevronLeft" size={16} strokeWidth={2} color="var(--bento-ink)" />
        </button>
        <button type="button" style={s.skip} onClick={onSkip}>{L('skip')}</button>
      </div>
      <div style={s.body}>
        <div style={s.progress}>
          {Array.from({ length: TOTAL_QUESTIONS }, (_, i) => (
            <div key={i} style={{ ...s.segment, background: i < n ? 'var(--bento-accent)' : 'var(--bento-divider)' }} />
          ))}
        </div>
        <p style={s.qLabel}>{L('questionOf', { n, total: TOTAL_QUESTIONS })}</p>
        <p style={s.title}>{title}</p>
        <p style={{ ...s.sub, margin: `0 0 ${subMargin}px` }}>{sub}</p>
        {children}
      </div>
      <div style={s.footer}>
        <p style={s.why}>{L('whyPrefix')}{why}</p>
        <button type="button" style={s.btn} onClick={onContinue}>
          <span style={s.btnText}>{btnLabel}</span>
          <span style={s.btnArrow}><AppIcon name="ArrowRight" size={16} strokeWidth={2.4} style={{ verticalAlign: '-3px' }} /></span>
        </button>
      </div>
    </div>
  )
}

// Linha de passo com -/valor/+ (quadro 15f) — a Leitura vem em destaque
// (fundo escuro), Oração e Reflexão em branco. Os dois botões trocam de
// cor com o fundo, mas o "+" fica sempre laranja — é o convite a ajustar.
function StepMinutesRow({ dark, label, sub, value, unit, onDecrease, onIncrease, decLabel = '-5', incLabel = '+5' }) {
  const minusColor = dark ? 'rgba(255,255,255,.8)' : 'var(--bento-ink)'
  return (
    <div style={{ ...s.stepRow, background: dark ? 'var(--bento-ink)' : 'var(--bento-card)' }}>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ ...s.stepLabel, color: dark ? '#fff' : 'var(--bento-ink)' }}>{label}</span>
        <span style={{ ...s.stepSub, color: dark ? 'rgba(255,255,255,.5)' : 'var(--bento-t3)' }}>{sub}</span>
      </span>
      <button type="button" style={{ ...s.stepBtn, background: dark ? 'rgba(255,255,255,.08)' : 'var(--bento-line)' }} onClick={onDecrease} aria-label={decLabel}>
        <AppIcon name="Minus" size={13} strokeWidth={2.4} color={minusColor} />
      </button>
      <span style={s.stepValueWrap}>
        <span style={{ ...s.stepValue, color: dark ? '#fff' : 'var(--bento-ink)' }}>{value}</span>
        <span style={{ ...s.stepUnit, color: dark ? 'rgba(255,255,255,.45)' : 'var(--bento-t4)' }}>{unit}</span>
      </span>
      <button type="button" style={s.stepBtnAccent} onClick={onIncrease} aria-label={incLabel}>
        <AppIcon name="Plus" size={13} strokeWidth={2.4} color="var(--bento-ink)" />
      </button>
    </div>
  )
}

// Medidas dos quadros 15a–15f.
const s = {
  screen: { height: '100%', minHeight: '100%', background: 'var(--bento-bg)', display: 'flex', flexDirection: 'column', boxSizing: 'border-box', fontFamily: FONT },
  header: { flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '22px 22px 0' },
  backBtn: { width: 44, height: 44, borderRadius: 14, background: 'var(--bento-card)', border: 'none', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
  skip: { border: 'none', background: 'none', padding: 0, cursor: 'pointer', fontFamily: FONT, fontSize: 12.5, fontWeight: 700, lineHeight: 1, color: 'var(--bento-t4)' },
  body: { flex: 1, minHeight: 0, overflowY: 'auto', padding: '30px 22px 0', display: 'flex', flexDirection: 'column', boxSizing: 'border-box' },
  progress: { display: 'flex', gap: 5, margin: '0 0 22px', flex: 'none' },
  segment: { flex: 1, height: 5, borderRadius: 99 },
  qLabel: { fontFamily: FONT, fontSize: 10.5, fontWeight: 800, lineHeight: 1, letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--bento-accent)', margin: '0 0 14px' },
  title: { fontFamily: FONT, fontSize: 30, fontWeight: 800, lineHeight: 1.15, letterSpacing: '-1.3px', color: 'var(--bento-ink)', margin: '0 0 10px', textWrap: 'pretty' },
  sub: { fontFamily: FONT, fontSize: 14, fontWeight: 500, lineHeight: 1.55, color: 'var(--bento-t3)', textWrap: 'pretty' },
  footer: { flex: 'none', padding: '16px 22px calc(30px + var(--safe-bottom))' },
  why: { fontFamily: FONT, fontSize: 11.5, fontWeight: 500, lineHeight: 1.45, color: 'var(--bento-t4)', margin: '0 0 14px' },
  btn: { width: '100%', height: 54, borderRadius: 18, border: 'none', background: 'var(--bento-ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9, cursor: 'pointer', padding: 0 },
  btnText: { fontFamily: FONT, fontSize: 15.5, fontWeight: 800, lineHeight: 1, color: '#fff' },
  btnArrow: { fontFamily: FONT, fontSize: 15, fontWeight: 700, lineHeight: 1, color: 'var(--bento-accent)' },
  // 15a
  radioCard: { borderRadius: 20, padding: '18px 20px', display: 'flex', alignItems: 'center', gap: 14, border: 'none', cursor: 'pointer', width: '100%', textAlign: 'left' },
  radio: { width: 22, height: 22, borderRadius: 99, boxSizing: 'border-box', flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  radioOff: { border: '2px solid var(--bento-divider)' },
  radioOn: { background: 'var(--bento-ink)' },
  radioTitle: { display: 'block', fontFamily: FONT, fontSize: 15, lineHeight: 1.2, color: 'var(--bento-ink)', margin: '0 0 3px' },
  radioSub: { display: 'block', fontFamily: FONT, fontSize: 12, fontWeight: 500, lineHeight: 1.3, color: 'var(--bento-t3)', margin: 0 },
  // 15b
  checkCard: { borderRadius: 18, padding: '16px 18px', display: 'flex', alignItems: 'center', gap: 13, border: 'none', cursor: 'pointer', width: '100%' },
  checkBox: { width: 20, height: 20, borderRadius: 7, boxSizing: 'border-box', flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  checkBoxOff: { border: '2px solid var(--bento-divider)' },
  checkBoxOn: { background: 'var(--bento-ink)' },
  checkText: { flex: 1, fontFamily: FONT, fontSize: 14.5, lineHeight: 1.25, color: 'var(--bento-ink)', margin: 0, textAlign: 'left' },
  // 15f / 27a
  darkCard: { borderRadius: 22, background: 'var(--bento-ink)', padding: 20, margin: '0 0 10px' },
  darkLabel: { fontFamily: FONT, fontSize: 10, fontWeight: 800, lineHeight: 1, letterSpacing: '.12em', textTransform: 'uppercase', color: 'rgba(255,255,255,.42)', margin: '0 0 14px' },
  // Linha de passo (StepMinutesRow, quadro 15f) — nome+apoio à esquerda,
  // -/valor/+ à direita. Reaproveitada em branco (Oração/Reflexão) e em
  // --bento-ink (Leitura, em destaque — é a única que afeta o plano).
  stepRow: { borderRadius: 20, padding: '14px 14px 14px 18px', display: 'flex', alignItems: 'center', gap: 10 },
  stepLabel: { display: 'block', fontFamily: FONT, fontSize: 15, fontWeight: 800, lineHeight: 1.2, marginBottom: 2 },
  stepSub: { display: 'block', fontFamily: FONT, fontSize: 11.5, fontWeight: 500, lineHeight: 1.3 },
  stepBtn: { width: 44, height: 44, flexShrink: 0, borderRadius: 12, border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
  stepBtnAccent: { width: 44, height: 44, flexShrink: 0, borderRadius: 12, border: 'none', background: 'var(--bento-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
  stepValueWrap: { width: 52, flexShrink: 0, textAlign: 'center' },
  // Estudo (4º passo) — só aviso, borda tracejada, sem -/+.
  studyRow: { borderRadius: 20, padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 10, border: '1.5px dashed rgba(26,23,20,.22)' },
  studyLater: { fontFamily: FONT, fontSize: 11, fontWeight: 800, letterSpacing: '.06em', textTransform: 'uppercase', color: 'var(--bento-t3)', flexShrink: 0 },
  stepValue: { fontFamily: FONT, fontSize: 20, fontWeight: 800, lineHeight: 1, letterSpacing: '-.6px' },
  stepUnit: { fontFamily: FONT, fontSize: 10, fontWeight: 600, lineHeight: 1, marginLeft: 2 },
  totalCard: { borderRadius: 20, background: 'var(--bento-sand)', padding: '16px 18px', margin: '12px 0' },
  fieldLabel: { fontFamily: FONT, fontSize: 10.5, fontWeight: 800, lineHeight: 1.3, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--bento-t3)', margin: '18px 0 8px' },
  forecastLabel: { fontFamily: FONT, fontSize: 10.5, fontWeight: 800, lineHeight: 1.3, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--bento-sand-label)', margin: '0 0 6px' },
  forecastValue: { fontFamily: FONT, fontSize: 26, fontWeight: 800, lineHeight: 1.1, letterSpacing: '-1px', color: 'var(--bento-sand-ink-strong)', margin: '0 0 6px' },
  forecastSub: { fontFamily: FONT, fontSize: 12.5, fontWeight: 600, lineHeight: 1.4, color: 'var(--bento-sand-ink)', margin: '2px 0 0' },
  totalLabel: { fontFamily: FONT, fontSize: 13, fontWeight: 600, lineHeight: 1.35, color: 'var(--bento-sand-ink)' },
  totalValue: { fontFamily: FONT, fontSize: 22, fontWeight: 800, lineHeight: 1, letterSpacing: '-.8px', color: 'var(--bento-sand-ink-strong)' },
  totalUnit: { fontFamily: FONT, fontSize: 11, fontWeight: 700, color: 'var(--bento-sand-label)' },
  // Projeção (15f/27a) — cartão tan mais escuro sobre o sand claro do
  // totalCard, e a versão translúcida-laranja sobre o darkCard de 27a.
  projSubCard: { borderRadius: 13, background: 'rgba(90,67,39,.12)', padding: '10px 12px' },
  projText: { fontFamily: FONT, fontSize: 12.5, fontWeight: 700, lineHeight: 1.3, color: 'var(--bento-sand-ink-strong)', margin: '0 0 2px' },
  projSub: { fontFamily: FONT, fontSize: 11, fontWeight: 500, lineHeight: 1.3, color: 'var(--bento-sand-ink-mid)', margin: 0 },
  projSubCardDark: { borderRadius: 14, background: 'rgba(240,102,43,.14)', padding: '12px 14px' },
  projTextDark: { fontFamily: FONT, fontSize: 12.5, fontWeight: 700, lineHeight: 1.35, color: '#fff', margin: '0 0 3px' },
  projSubDark: { fontFamily: FONT, fontSize: 11, fontWeight: 500, lineHeight: 1.3, color: 'rgba(255,255,255,.5)', margin: 0 },
  textLink: { border: 'none', background: 'none', padding: 0, cursor: 'pointer', fontFamily: FONT, fontSize: 13, fontWeight: 700, lineHeight: 1.3, color: 'var(--bento-t3)', margin: 0, textAlign: 'center', width: '100%' },
  estTitle: { fontFamily: FONT, fontSize: 22, fontWeight: 800, lineHeight: 1.2, letterSpacing: '-.8px', color: '#fff', margin: '0 0 8px' },
  estSub: { fontFamily: FONT, fontSize: 12.5, fontWeight: 500, lineHeight: 1.5, color: 'rgba(255,255,255,.5)', margin: 0 },
  // 15c
  timeCard: { borderRadius: 20, padding: '18px 20px', display: 'flex', alignItems: 'center', gap: 14, border: 'none', cursor: 'pointer', width: '100%' },
  timeIcon: { width: 38, height: 38, borderRadius: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box', flex: 'none' },
  timeTitle: { display: 'block', fontFamily: FONT, fontSize: 15.5, lineHeight: 1.2, margin: '0 0 3px' },
  timeSub: { display: 'block', fontFamily: FONT, fontSize: 12, lineHeight: 1.3, margin: 0 },
  timeCheck: { width: 22, height: 22, borderRadius: 99, background: 'var(--bento-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' },
  // 15e
  resultBack: { width: 44, height: 44, borderRadius: 14, background: 'rgba(255,255,255,.12)', border: 'none', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', margin: '-24px 0 18px', flex: 'none' },
  resultCheck: { width: 44, height: 44, borderRadius: 15, background: 'var(--bento-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 0 22px', flex: 'none' },
  resultTitle: { fontFamily: FONT, fontSize: 32, fontWeight: 800, lineHeight: 1.12, letterSpacing: '-1.4px', color: '#fff', margin: '0 0 10px', textWrap: 'pretty' },
  resultSub: { fontFamily: FONT, fontSize: 14, fontWeight: 500, lineHeight: 1.55, color: 'rgba(255,255,255,.5)', margin: '0 0 26px', textWrap: 'pretty' },
  resultRow: { borderRadius: 18, background: 'rgba(255,255,255,.06)', padding: '16px 18px', display: 'flex', alignItems: 'center', gap: 14 },
  resultText: { flex: 1, fontFamily: FONT, fontSize: 13.5, fontWeight: 600, lineHeight: 1.35, color: 'rgba(255,255,255,.62)', margin: 0 },
  strong: { color: '#fff', fontWeight: 800 },
  resultBtn: { width: '100%', height: 56, borderRadius: 18, border: 'none', background: 'var(--bento-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9, margin: '0 0 12px', cursor: 'pointer', padding: 0 },
  resultNote: { fontFamily: FONT, fontSize: 12, fontWeight: 500, lineHeight: 1.5, color: 'rgba(255,255,255,.35)', margin: 0, textAlign: 'center' },
}
