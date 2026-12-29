// StudyDayCompleteScreen.jsx — "Fim do dia do estudo" (41e, turno 41,
// handoff-estudos-41/). Fecho de um dia recém-concluído — `day`/
// `dayIndex` vêm de App.jsx (o dia que ACABOU de ser marcado, não o novo
// "atual" — que já avançou pro dia seguinte no momento em que esta tela
// monta, ver App.jsx/justCompletedStudyDay).
//
// Recap do topo ("Você disse em voz alta o que estava girando." no
// quadro) é texto gerado à mão pelo design pra aquele exemplo específico
// — implementá-lo de verdade exigiria uma frase nova por IA a cada
// conclusão de dia (não está entre os 11 itens da regra 4). Por ora uso
// uma frase curta e honesta, variando só se ela respondeu ou pulou —
// sinalizado no relatório do bloco, ajusto se preferir outra coisa.
//
// "Sem adiantar o dia 3..." do quadro é o dia N+1 (a autora escreveu pro
// exemplo dela, dia 2→3) — tratado aqui como template com o número real
// (regra 3: "quando o número muda, a frase muda junto").
import { t } from '../i18n'
import AppIcon from '../icons/AppIcon'
import { nextScheduledDate } from '../studies/estudosStore'
import { formatWeekdayDate } from '../utils/weekdayDateLabel'
import { dateKey } from '../utils/dateKey'
import { studyBookName } from '../studies/studyBookName'
import RespostaDoDia, { FolhaDeGrupos, useRespostaDoDia } from '../components/estudo/RespostaDoDia'

const FONT = 'var(--font-bento)'

export default function StudyDayCompleteScreen({ session, authUser, study, day, dayIndex, totalDays, stepDays, nextStep, onContinuePlan, onFinishHere, onStudyUpdated }) {
  const { lang } = session
  const L = (k, vars) => t(`studyDayComplete.${k}`, vars, lang)

  const resposta = useRespostaDoDia({ session, authUser, study, day, dayIndex, onStudyUpdated })
  const { finalize, leaving } = resposta

  const bookName = studyBookName(day, lang)
  const passageLabel = day.chStart === day.chEnd ? `${bookName} ${day.chStart}` : `${bookName} ${day.chStart}–${day.chEnd}`
  const minutes = Math.max(1, Math.round((day.durationSeconds ?? 0) / 60))

  const nextDay = totalDays > dayIndex + 1 ? study.sessions[dayIndex + 1] : null
  const nextDayDate = stepDays?.study ? nextScheduledDate(stepDays.study) : null

  async function handleContinuePlan() {
    await finalize()
    onContinuePlan?.()
  }
  async function handleFinishHere() {
    await finalize()
    onFinishHere?.()
  }

  return (
    <div style={s.screen}>
      <div style={s.body}>
        <div style={s.headTextBlock}>
          <p style={s.dayDoneLabel}>{L('dayDoneLabel', { n: dayIndex + 1, total: totalDays })}</p>
          <p style={s.recapLine}>{L(day.skippedQuestion ? 'recapSkipped' : 'recapAnswered')}</p>
          <p style={s.metaLine}>{L('metaLine', { min: minutes, passage: passageLabel })}</p>
        </div>

        <RespostaDoDia resposta={resposta} />

        {/* O dia N+1 fica esperando (branco 60%) — sem botão. */}
        {nextDay && (
          <div style={s.nextDayCard}>
            <p style={s.cardLabel}>{L('nextDayLabel', { n: dayIndex + 2 })}</p>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 10 }}>
              <span style={s.nextDayNum}>{dayIndex + 2}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={s.nextDayTitle}>{studyBookName(nextDay, lang)} {nextDay.chStart === nextDay.chEnd ? nextDay.chStart : `${nextDay.chStart}–${nextDay.chEnd}`}</p>
                <p style={s.nextDaySub}>
                  {nextDay.reason}{nextDayDate ? ` · ${formatWeekdayDate(dateKey(nextDayDate), lang)}` : ''}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Regra 4 §9: no último dia (M de M) quem abre é 41g
            (StudyCompleteScreen.jsx). Se mesmo assim esta tela aparecer
            sem próximo dia, a "linha de respiro" (que só faz sentido
            citando um dia que existe) simplesmente não aparece. */}
        {nextDay && <p style={s.breatheLine}>{L('breatheLine', { n: dayIndex + 2 })}</p>}
      </div>

      <div style={s.footer}>
        <button style={s.continueBtn} onClick={handleContinuePlan} disabled={leaving}>
          <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
            <p style={s.continueBtnTitle}>{L('continuePlanTitle')}</p>
            <p style={s.continueBtnSub}>{nextStep ? L('continuePlanSub', { step: nextStep.label, min: nextStep.minutes }) : L('continuePlanSubDone')}</p>
          </div>
          <AppIcon name="ArrowRight" size={17} color="var(--bento-ink)" />
        </button>
        <button style={s.finishBtn} onClick={handleFinishHere} disabled={leaving}>{L('finishHereBtn')}</button>
      </div>

      <FolhaDeGrupos resposta={resposta} />
    </div>
  )
}

const s = {
  screen: { height: '100%', display: 'flex', flexDirection: 'column', background: 'var(--bento-bg)' },
  body: { flex: 1, overflowY: 'auto', WebkitOverflowScrolling: 'touch', padding: '24px 20px', display: 'flex', flexDirection: 'column', gap: 12 },

  headTextBlock: { marginBottom: 4 },
  dayDoneLabel: { fontFamily: FONT, fontSize: 10.5, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--bento-accent)', margin: '0 0 6px' },
  recapLine: { fontFamily: FONT, fontSize: 24, fontWeight: 800, letterSpacing: '-.7px', lineHeight: 1.2, color: 'var(--bento-ink)', margin: '0 0 6px' },
  metaLine: { fontFamily: FONT, fontSize: 12.5, fontWeight: 500, color: 'var(--bento-t3)', margin: 0 },

  card: { borderRadius: 24, background: 'var(--bento-card)', padding: '18px 20px' },
  cardLabel: { fontFamily: FONT, fontSize: 10.5, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--bento-t4)', margin: '0 0 10px' },

  nextDayCard: { borderRadius: 24, background: 'rgba(255,255,255,.6)', padding: '18px 20px' },
  nextDayNum: { width: 34, height: 34, flexShrink: 0, borderRadius: 12, background: 'var(--bento-line)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: FONT, fontSize: 13, fontWeight: 800, color: 'var(--bento-t4)' },
  nextDayTitle: { fontFamily: FONT, fontSize: 14, fontWeight: 700, color: 'var(--bento-t4)', margin: '0 0 2px' },
  nextDaySub: { fontFamily: FONT, fontSize: 11.5, fontWeight: 500, color: 'var(--bento-t4)', margin: 0 },

  breatheLine: { fontFamily: FONT, fontSize: 12, fontWeight: 500, lineHeight: 1.45, color: 'var(--bento-t3)', margin: '4px 2px' },

  footer: { flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 8, padding: '10px 20px calc(20px + var(--safe-bottom))' },
  continueBtn: { height: 58, borderRadius: 18, border: 'none', background: 'var(--bento-accent)', display: 'flex', alignItems: 'center', gap: 10, padding: '0 20px', cursor: 'pointer' },
  continueBtnTitle: { fontFamily: FONT, fontSize: 14.5, fontWeight: 800, color: 'var(--bento-ink)', margin: 0 },
  continueBtnSub: { fontFamily: FONT, fontSize: 11.5, fontWeight: 600, color: 'rgba(26,23,20,.65)', margin: '2px 0 0' },
  finishBtn: { height: 46, borderRadius: 16, border: 'none', background: 'rgba(255,255,255,.6)', fontFamily: FONT, fontSize: 12.5, fontWeight: 700, color: 'var(--bento-t3)', cursor: 'pointer' },
}
