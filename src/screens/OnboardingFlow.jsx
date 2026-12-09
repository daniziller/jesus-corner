// OnboardingFlow.jsx — o onboarding até o primeiro capítulo (quadros
// 15a → 15b → uma demonstração 14x → 15f → 27a → 15c → 28d → "Grátis e
// Premium" → 15e).
//
// "Grátis e Premium" (OnboardingPlans.jsx, pedido dela, 2026-11-18): antes
// do resultado, a pessoa vê o que é grátis para sempre, o que o Premium
// acrescenta e quanto custa — o onboarding montava um plano com partes
// pagas sem dizer isso em lugar nenhum.
//
// Cinco perguntas numeradas, cada uma com "Pular" no mesmo lugar e a linha
// "Por que eu pergunto"; uma demonstração escolhida pela dor marcada no 15b;
// "onde começar" (28d, Bloco 8 — reaproveita ChooseStartScreen.jsx sem
// duplicar UI, com completedSet vazio porque ninguém chega aqui com
// progresso ainda); e o resultado (15e), que repete as respostas e manda
// pro cadastro — o botão final não abre a leitura direto (decisão de
// 2026-09-07: ninguém lê sem criar conta), ele grava as respostas e chama
// App.finishOnboarding, que empurra pro SignupScreen (ver
// src/onboarding/onboardingAnswers.js). Substitui a pergunta única antiga
// (5c/GuestPaceScreen).
//
// Nota obrigatória do handoff (seção 3.2): o onboarding tinha a opção de
// crescer pra 6 perguntas (27a nova + 15d antiga, cada uma com seu próprio
// número) ou ficar em 5 (27a substitui 15d, já que uma escolha de dias
// específicos cobre uma contagem de dias sozinha). Ficou em 5 — decisão já
// tomada antes deste bloco.
import { useState, useMemo, useEffect, useRef } from 'react'
import { t } from '../i18n'
import { getAppLanguage } from '../i18n/appLanguageStore'
import AppIcon from '../icons/AppIcon'
import OnboardingDemo from './OnboardingDemo'
import ChooseStartScreen from './ChooseStartScreen'
import OnboardingPlans from './OnboardingPlans'
import { trialOffered } from '../billing/trialStore'
import { requestReminderPermission } from '../notifications/pushStore'
import WeeklyDaysPicker from '../components/WeeklyDaysPicker'
import { deriveProgress, computeBookChapterCounts } from '../utils/progress'
import { computeProjection, formatYearsMonths } from '../plan/readingProjection'
import { countTrue, WEEKLY_DAYS_PRESETS } from '../routine/weeklyDaysStore'
import { trackOnboardingEvent } from '../analytics/onboardingEvents'
import { restoreOnboardingState } from '../onboarding/onboardingDraft'
import {
  PAINS, REMINDERS, demoFor, planIdFor, formatClock,
  STEP_MINUTES_DEFAULT, STEP_MINUTES_STEP, STEP_MINUTES_MIN, STEP_MINUTES_MAX,
} from '../onboarding/onboardingAnswers'

const FONT = 'var(--font-bento)'
// Ordem canônica (nota obrigatória do handoff, seção 3.2): 5 perguntas
// numeradas — história(15a)·dor(15b)·tempo(15f)·dias(27a)·hora(15c) — com a
// demonstração (14x) e "onde começar" (28d, chooseStart) como paradas extras
// não numeradas entre elas. 28d "aparece no fim do onboarding" (nota do
// próprio quadro 28d no handoff) — por isso vem depois da última pergunta,
// não entre as outras.
const STEPS = ['history', 'pains', 'demo', 'minutes', 'days', 'reminder', 'chooseStart', 'plans', 'result']
const TOTAL_QUESTIONS = 5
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
  const [stepIdx, setStepIdx] = useState(initial.restored ? STEPS.indexOf('result') : 0)
  const [history, setHistory] = useState(initial.history)
  const [pains, setPains] = useState(initial.pains)
  // 15f — três controles independentes (Oração/Leitura/Reflexão), 5 em 5
  // min. Leitura nunca zera (é a única que define o plano); Oração e
  // Reflexão podem, e zerar equivale a desligar aquele passo.
  const [prayerMinutes, setPrayerMinutes] = useState(initial.prayerMinutes)
  const [readingMinutes, setReadingMinutes] = useState(initial.readingMinutes)
  const [reflectionMinutes, setReflectionMinutes] = useState(initial.reflectionMinutes)
  const [reminder, setReminder] = useState(initial.reminderKey) // 'morning' | 'midday' | 'night' | null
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
  const [trialChoice, setTrialChoice] = useState(initial.trial)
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

  const totalMinutes = prayerMinutes + readingMinutes + reflectionMinutes
  // Projeção real (mesma conta de 26d/30b, ver readingProjection.js) — usa
  // os dias marcados em `weeklyDays`, que já existe com um padrão sensato
  // antes mesmo de a pessoa responder a pergunta 4: a pré-visualização em
  // "minutes" (15f) e o cartão de "days" (27a) mostram sempre o número
  // certo pro estado atual, recalculado a cada toque.
  const projection = useMemo(
    () => computeProjection({ completedSet: EMPTY_SET, readingMinutesPerDay: readingMinutes, weeklyDays, lang }),
    [readingMinutes, weeklyDays, lang]
  )

  const answers = {
    history, pains, prayerMinutes, readingMinutes, reflectionMinutes, minutes: totalMinutes,
    // "Só quero ler" (atalho do 15f) — corrigido aqui: antes esse campo
    // nunca ia pro objeto de respostas (só existia como variável local
    // dentro do passo 'minutes'), então a linha "Só leitura" do resultado
    // (15e) nunca aparecia, mesmo zerando os dois passos.
    readOnly: prayerMinutes === 0 && reflectionMinutes === 0,
    planId: planIdFor(readingMinutes),
    reminder: reminder ? REMINDERS[reminder] : null,
    weeklyDays,
    days: countTrue(weeklyDays),
    startBook: startChoice?.book ?? null,
    startOrder: startChoice?.order ?? 'biblical',
    trial: offerTrial && trialChoice === true,
  }

  async function finish() {
    if (starting) return
    setStarting(true)
    try {
      await onFinish(answers)
    } catch (err) {
      console.error('Failed to start reading', err)
      setStarting(false)
    }
  }

  // Permissão de notificação pedida aqui, com o motivo na mão (a pessoa
  // acabou de escolher o horário) — muito melhor que o alerta do sistema na
  // primeira abertura. Não bloqueia o fluxo: recusar só deixa sem lembrete.
  async function continueFromReminder() {
    // No app de iPhone é a permissão das notificações locais (pushStore.js).
    if (reminder) await requestReminderPermission()
    next()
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
    return <OnboardingPlans lang={lang} trial={offerTrial} onContinue={wantsTrial => { setTrialChoice(!!wantsTrial); next() }} onBack={back} />
  }

  if (step === 'result') {
    return <ResultScreen L={L} lang={lang} answers={answers} blocks={blocks} projection={projection} onStart={finish} starting={starting} onBack={back} />
  }

  if (step === 'history') {
    return (
      <QuestionShell L={L} n={1} onBack={back} onSkip={() => { setHistory(null); next() }}
        title={L('historyTitle')} sub={L('historySub')} subMargin={26}
        why={L('historyWhy')} btnLabel={L('continueBtn')} onContinue={next}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {[['never', 'historyNever', 'historyNeverSub'], ['stopped', 'historyStopped', 'historyStoppedSub'], ['done', 'historyDone', 'historyDoneSub']].map(([id, k, ks]) => {
            const on = history === id
            return (
              <button key={id} type="button" role="radio" aria-checked={on} onClick={() => setHistory(id)}
                style={{ ...s.radioCard, background: on ? 'var(--bento-accent)' : 'var(--bento-card)' }}>
                <span style={{ ...s.radio, ...(on ? s.radioOn : s.radioOff) }}>
                  {on && <AppIcon name="Check" size={12} strokeWidth={3.2} color="var(--bento-accent)" />}
                </span>
                <span style={{ flex: 1, textAlign: 'left' }}>
                  <span style={{ ...s.radioTitle, fontWeight: on ? 800 : 700 }}>{L(k)}</span>
                  <span style={{ ...s.radioSub, ...(on ? { fontWeight: 600, color: 'rgba(26,23,20,.6)' } : {}) }}>{L(ks)}</span>
                </span>
              </button>
            )
          })}
        </div>
      </QuestionShell>
    )
  }

  if (step === 'pains') {
    const toggle = id => setPains(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id]))
    return (
      <QuestionShell L={L} n={2} onBack={back} onSkip={() => { setPains([]); next() }}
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

  if (step === 'minutes') {
    // "Só quero ler" (atalho do quadro 15f) zera Oração e Reflexão juntas;
    // desfazer devolve o padrão de cada uma (mesmo padrão do atalho de
    // lembrete logo abaixo, no step 'reminder').
    const readOnly = prayerMinutes === 0 && reflectionMinutes === 0
    function toggleReadOnly() {
      if (readOnly) {
        setPrayerMinutes(STEP_MINUTES_DEFAULT.prayer)
        setReflectionMinutes(STEP_MINUTES_DEFAULT.reflection)
      } else {
        setPrayerMinutes(0)
        setReflectionMinutes(0)
      }
    }
    const rows = [
      { key: 'prayer', value: prayerMinutes, set: setPrayerMinutes, label: L('splitPrayer'), sub: L('minutesPrayerSub'), dark: false },
      { key: 'reading', value: readingMinutes, set: setReadingMinutes, label: L('splitReading'), sub: L('minutesReadingSub'), dark: true },
      { key: 'reflection', value: reflectionMinutes, set: setReflectionMinutes, label: L('splitReflection'), sub: L('minutesReflectionSub'), dark: false },
    ]
    return (
      <QuestionShell L={L} n={3} onBack={back} onSkip={next}
        title={L('minutesTitle')} sub={L('minutesSub')} subMargin={18}
        why={L('minutesWhy')} btnLabel={L('continueBtn')} onContinue={next}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, margin: '0 0 10px' }}>
          {rows.map(row => (
            <StepMinutesRow
              key={row.key} dark={row.dark} label={row.label} sub={row.sub} value={row.value} unit={L('min')}
              onDecrease={() => row.set(v => Math.max(STEP_MINUTES_MIN[row.key], v - STEP_MINUTES_STEP))}
              onIncrease={() => row.set(v => Math.min(STEP_MINUTES_MAX[row.key], v + STEP_MINUTES_STEP))}
            />
          ))}
          {/* Quarto passo: Estudo. Não tem controle aqui — depende de um
              estudo escolhido, o que acontece em Meu Plano. */}
          <div style={s.studyRow}>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ ...s.stepLabel, color: 'var(--bento-ink)' }}>{L('studyStepLabel')}</span>
              <span style={{ ...s.stepSub, color: 'var(--bento-t3)' }}>{L('studyStepSub')}</span>
            </span>
            <span style={s.studyLater}>{L('studyStepLater')}</span>
          </div>
        </div>
        <div style={s.totalCard}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: readingMinutes > 0 ? '0 0 10px' : 0 }}>
            <p style={{ ...s.totalLabel, flex: 1, margin: 0 }}>{L('minutesTotalLabel')}</p>
            <p style={{ ...s.totalValue, margin: 0 }}>{totalMinutes} <span style={s.totalUnit}>{L('min')}</span></p>
          </div>
          {/* Projeção real (15f, "+ projeção da Bíblia inteira") — usa o
              padrão de dias por semana até a pessoa responder 27a (próxima
              pergunta), e recalcula sozinha se ela voltar e mudar. */}
          {readingMinutes > 0 && projection.monthsRemaining != null && (
            <div style={s.projSubCard}>
              <p style={s.projText}>{L('minutesProjection', { time: formatYearsMonths(projection.monthsRemaining, lang) })}</p>
              <p style={s.projSub}>{L('minutesProjectionSub', { chapters: projection.chaptersRemaining, days: countTrue(weeklyDays) })}</p>
            </div>
          )}
        </div>
        <button type="button" style={s.textLink} onClick={toggleReadOnly}>{readOnly ? L('readOnlyUndo') : L('readOnly')}</button>
      </QuestionShell>
    )
  }

  // 27a — quais dias da semana, não só quantos (substitui o antigo 15d).
  if (step === 'days') {
    const daysCount = countTrue(weeklyDays)
    return (
      <QuestionShell L={L} n={4} onBack={back} onSkip={next}
        title={L('daysTitle')} sub={L('daysSub')} subMargin={16}
        why={L('daysWhy')} btnLabel={L('continueBtn')} onContinue={next}>
        <WeeklyDaysPicker days={weeklyDays} onChange={setWeeklyDays} lang={lang} />
        <div style={{ ...s.darkCard, margin: '10px 0 0' }}>
          <p style={s.darkLabel}>{L('commitmentLabel')}</p>
          <p style={s.estTitle}>{daysCount === 1 ? L('daysPerWeekOne') : L('daysPerWeekMany', { n: daysCount })}</p>
          <p style={{ ...s.estSub, margin: readingMinutes > 0 ? '0 0 14px' : 0 }}>{L('minutesEachDay', { min: readingMinutes })}</p>
          {readingMinutes > 0 && projection.monthsRemaining != null && (
            <div style={s.projSubCardDark}>
              <p style={s.projTextDark}>{L('minutesProjection', { time: formatYearsMonths(projection.monthsRemaining, lang) })}</p>
              <p style={s.projSubDark}>{L('minutesProjectionSub', { chapters: projection.chaptersRemaining, days: daysCount })}</p>
            </div>
          )}
        </div>
      </QuestionShell>
    )
  }

  if (step === 'reminder') {
    const opts = [
      ['morning', 'reminderMorning', 'reminderMorningSub'],
      ['midday', 'reminderMidday', 'reminderMiddaySub'],
      ['night', 'reminderNight', 'reminderNightSub'],
    ]
    return (
      <QuestionShell L={L} n={5} onBack={back} onSkip={() => { setReminder(null); next() }}
        title={L('reminderTitle')} sub={L('reminderSub')} subMargin={24}
        why={L('reminderWhy')} btnLabel={L('continueBtn')} onContinue={continueFromReminder}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, margin: '0 0 16px' }}>
          {opts.map(([id, k, ks]) => {
            const on = reminder === id
            const { hour, minute } = REMINDERS[id]
            return (
              <button key={id} type="button" role="radio" aria-checked={on} onClick={() => setReminder(id)}
                style={{ ...s.timeCard, background: on ? 'var(--bento-ink)' : 'var(--bento-card)' }}>
                <span style={{ ...s.timeIcon, background: on ? 'var(--bento-accent)' : 'var(--bento-line)', ...(id === 'morning' ? { alignItems: 'flex-end', paddingBottom: 9 } : {}) }}>
                  <TimeShape id={id} color={on ? 'var(--bento-ink)' : 'var(--bento-t5)'} />
                </span>
                <span style={{ flex: 1, textAlign: 'left' }}>
                  <span style={{ ...s.timeTitle, fontWeight: on ? 800 : 700, color: on ? '#fff' : 'var(--bento-ink)' }}>{L(k)}</span>
                  <span style={{ ...s.timeSub, fontWeight: on ? 600 : 500, color: on ? 'rgba(255,255,255,.5)' : 'var(--bento-t3)' }}>{L(ks, { time: formatClock(hour, minute) })}</span>
                </span>
                {on && (
                  <span style={s.timeCheck}><AppIcon name="Check" size={12} strokeWidth={3.2} color="var(--bento-ink)" /></span>
                )}
              </button>
            )
          })}
        </div>
        <button type="button" style={{ ...s.textLink, fontSize: 13.5 }} onClick={() => setReminder(r => (r ? null : 'morning'))}>
          {reminder ? L('reminderNone') : L('reminderNoneUndo')}
        </button>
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
function StepMinutesRow({ dark, label, sub, value, unit, onDecrease, onIncrease }) {
  const minusColor = dark ? 'rgba(255,255,255,.8)' : 'var(--bento-ink)'
  return (
    <div style={{ ...s.stepRow, background: dark ? 'var(--bento-ink)' : 'var(--bento-card)' }}>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ ...s.stepLabel, color: dark ? '#fff' : 'var(--bento-ink)' }}>{label}</span>
        <span style={{ ...s.stepSub, color: dark ? 'rgba(255,255,255,.5)' : 'var(--bento-t3)' }}>{sub}</span>
      </span>
      <button type="button" style={{ ...s.stepBtn, background: dark ? 'rgba(255,255,255,.08)' : 'var(--bento-line)' }} onClick={onDecrease} aria-label="-5">
        <AppIcon name="Minus" size={13} strokeWidth={2.4} color={minusColor} />
      </button>
      <span style={s.stepValueWrap}>
        <span style={{ ...s.stepValue, color: dark ? '#fff' : 'var(--bento-ink)' }}>{value}</span>
        <span style={{ ...s.stepUnit, color: dark ? 'rgba(255,255,255,.45)' : 'var(--bento-t4)' }}>{unit}</span>
      </span>
      <button type="button" style={s.stepBtnAccent} onClick={onIncrease} aria-label="+5">
        <AppIcon name="Plus" size={13} strokeWidth={2.4} color="var(--bento-ink)" />
      </button>
    </div>
  )
}

// Formas dos horários (quadro 15c): manhã = meio-sol, meio-dia = círculo,
// noite = quadrado arredondado.
function TimeShape({ id, color }) {
  if (id === 'morning') return <span style={{ width: 20, height: 10, borderRadius: '99px 99px 0 0', background: color, display: 'block' }} />
  if (id === 'midday') return <span style={{ width: 16, height: 16, borderRadius: 99, background: color, display: 'block' }} />
  return <span style={{ width: 16, height: 16, borderRadius: 5, background: color, display: 'block' }} />
}

/* ── 15e — resultado ── */
function bookDisplayName(blocks, book, lang) {
  if (!book) return null
  if (lang !== 'en') return book
  for (const block of blocks) {
    const i = block.books.indexOf(book)
    if (i !== -1) return block.booksEn[i]
  }
  return book
}

function ResultScreen({ L, lang, answers, blocks, projection, onStart, starting, onBack }) {
  const isNoPlan = answers.startOrder === 'none'
  const bookRef = bookDisplayName(blocks, answers.startBook, lang)
  const rest = 7 - answers.days
  const startKey = answers.history === 'never' ? 'resultStartNever' : answers.history === 'done' ? 'resultStartDone' : 'resultStartStopped'
  // Parte o texto em volta de {ref} pra pôr a referência em negrito.
  // Parte no marcador, não em espaços — split(' ') quebrava em TODO espaço
  // e sobravam só as 2 primeiras palavras ("Começo Gênesis 1 em",
  // varredura 2026-10-25).
  const [startA, startB] = isNoPlan ? [null, null] : L(startKey, { ref: '\u0000' }).split('\u0000')
  const perDay = Math.max(1, Math.round(projection.chaptersPerDay ?? 0))

  const rows = [
    // Escolheu o teste na tela anterior: é a primeira coisa que ela lê.
    ...(answers.trial ? [<><strong style={s.strong}>{L('resultTrial')}</strong>{L('resultTrialSuffix')}</>] : []),
    isNoPlan
      ? <>{L('resultNoPlanStart')}</>
      : <>{startA}<strong style={s.strong}>{bookRef} 1</strong>{startB}</>,
    <><strong style={s.strong}>{L('resultDays', { n: answers.days })}</strong>{L(`resultRest${Math.min(rest, 4)}`)}</>,
    answers.reminder
      ? <>{L('resultReminderPrefix')}<strong style={s.strong}>{formatClock(answers.reminder.hour, answers.reminder.minute)}</strong>{L('resultReminderSuffix')}</>
      : <>{L('resultNoReminder')}</>,
    ...(answers.pains.includes('understand') ? [<><strong style={s.strong}>{L('resultAi')}</strong>{L('resultAiSuffix')}</>] : []),
    // Oração e o encadeamento dos passos são do plano guiado, Premium —
    // quem ficou com oração no plano fica sabendo antes de criar a conta.
    // Com o teste escolhido, a linha do teste (no alto) já cobre isso.
    ...(answers.prayerMinutes > 0 && !answers.trial ? [<>{L('resultGuidedPrefix')}<strong style={s.strong}>{L('resultGuided')}</strong>{L('resultGuidedSuffix')}</>] : []),
    ...(answers.readOnly ? [<><strong style={s.strong}>{L('resultReadOnly')}</strong>{L('resultReadOnlySuffix')}</>] : []),
    // Só ritmo, sem data — decisão da autora: uma data de conclusão logo na
    // primeira sessão pode assustar; a data completa só aparece depois, nas
    // métricas (30b), quando a pessoa já tem alguns dias de uso.
    ...(!isNoPlan && projection.chaptersRemaining
      ? [<>{L('resultPacePrefix')}<strong style={s.strong}>{perDay === 1 ? L('resultPaceChapterOne') : L('resultPaceChaptersMany', { n: perDay })}</strong></>]
      : []),
  ]

  return (
    <div style={{ ...s.screen, background: 'var(--bento-ink)' }}>
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '44px 24px 0', display: 'flex', flexDirection: 'column' }}>
        {/* Voltar para rever as respostas (A-x4: quem volta do cadastro cai
            aqui, e precisa conseguir mudar alguma escolha). */}
        <button type="button" style={s.resultBack} onClick={onBack} disabled={starting} aria-label={L('back')} data-voltar="">
          <AppIcon name="ChevronLeft" size={16} strokeWidth={2} color="#fff" />
        </button>
        <div style={s.resultCheck}><AppIcon name="Check" size={22} strokeWidth={2.8} color="var(--bento-ink)" /></div>
        <p style={s.resultTitle}>{L('resultTitle')}</p>
        <p style={s.resultSub}>{L('resultSub')}</p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
          {rows.map((row, i) => (
            <div key={i} style={s.resultRow}>
              <span style={{ width: 8, height: 8, borderRadius: 99, background: 'var(--bento-accent)', flex: 'none' }} />
              <p style={s.resultText}>{row}</p>
            </div>
          ))}
        </div>
      </div>
      <div style={{ flex: 'none', padding: '22px 24px calc(32px + var(--safe-bottom))' }}>
        <button type="button" style={{ ...s.resultBtn, ...(starting ? { opacity: .7 } : {}) }} onClick={onStart} disabled={starting}>
          <span style={{ fontFamily: FONT, fontSize: 16, fontWeight: 800, lineHeight: 1, color: 'var(--bento-ink)' }}>{isNoPlan ? L('resultBtnNoPlan') : L('resultBtn', { ref: `${bookRef} 1` })}</span>
          <span style={{ fontFamily: FONT, fontSize: 15, fontWeight: 700, lineHeight: 1, color: 'var(--bento-ink)' }}><AppIcon name="ArrowRight" size={16} strokeWidth={2.4} style={{ verticalAlign: '-3px' }} /></span>
        </button>
        <p style={s.resultNote}>{L(answers.trial ? 'resultNoteTrial' : 'resultNote')}</p>
      </div>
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
  totalCard: { borderRadius: 20, background: 'var(--bento-sand)', padding: '14px 18px', margin: '0 0 12px' },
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
