// StudyDayReadScreen.jsx — um dia já feito de um estudo, em leitura: a
// pergunta e o que a pessoa escreveu, as respostas de outras vezes que fez
// o mesmo estudo, o versículo guardado e o ensino do dia. Aberta ao tocar
// num dia feito em "O estudo por dentro" (StudyDetailScreen.jsx), do
// estudo em andamento ou de um já concluído. Não grava nada: quem edita a
// resposta é o fim do dia (StudyDayCompleteScreen.jsx).
import { t } from '../i18n'
import AppIcon from '../icons/AppIcon'
import { previousAnswersOf } from '../studies/meusEstudosMath'
import { studyBookName } from '../studies/studyBookName'
import { dayMonthYearShort } from '../gamification/format'

const FONT = 'var(--font-bento)'

export default function StudyDayReadScreen({ session, study, dayIndex, onBack, onOpenBiblePassage }) {
  const { lang } = session
  const L = (k, vars) => t(`studyDetail.${k}`, vars, lang)
  const day = study.sessions[dayIndex]
  const bookName = studyBookName(day, lang)
  const passageLabel = `${bookName} ${day.chStart}${day.chEnd && day.chEnd !== day.chStart ? `–${day.chEnd}` : ''}`
  const previous = previousAnswersOf(day)
  const meta = [L('dayOf', { n: dayIndex + 1, total: study.sessions.length }), day.completedAt ? dayMonthYearShort(day.completedAt, lang) : null].filter(Boolean).join(' · ')

  return (
    <div style={s.screen}>
      <div style={s.header}>
        <button style={s.backBtn} onClick={onBack} aria-label={t('a11y.goBack', undefined, lang)} data-voltar="">
          <AppIcon name="ChevronLeft" size={16} strokeWidth={2} color="var(--bento-ink)" />
        </button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={s.headerTitle}>{study.title}</p>
          <p style={s.headerSub}>{meta}</p>
        </div>
      </div>

      <div style={s.body}>
        <div style={s.card}>
          <div style={s.passageRow}>
            <p style={s.passageTitle}>{passageLabel}</p>
            <button type="button" style={s.openBibleBtn} onClick={() => onOpenBiblePassage?.(day.book, day.chStart)}>{t('studyDay.openBibleLink', undefined, lang)}</button>
          </div>
        </div>

        <div style={s.card}>
          <p style={s.label}>{t('studyDay.questionLabel', { n: dayIndex + 1 }, lang)}</p>
          {day.question && <p style={s.question}>{day.question}</p>}
          <p style={s.label}>{t('studyDayComplete.writtenLabel', undefined, lang)}</p>
          <p style={day.answer ? s.answer : s.muted}>{day.answer || L(day.completedAt ? 'skippedNote' : 'notDoneYet')}</p>
        </div>

        {previous.length > 0 && (
          <div style={s.card}>
            <p style={s.label}>{L('previousLabel')}</p>
            {previous.map((p, i) => (
              <div key={i} style={i > 0 ? s.previousNext : undefined}>
                <p style={s.answer}>{p.answer}</p>
                {p.at && <p style={s.previousAt}>{dayMonthYearShort(p.at, lang)}</p>}
              </div>
            ))}
          </div>
        )}

        {day.anchorVerse?.text && (
          <div style={s.sandCard}>
            <p style={s.sandLabel}>{L('anchorOfDay')}</p>
            <p style={s.anchorText}>&ldquo;{day.anchorVerse.text}&rdquo;</p>
            <p style={s.anchorRef}>{bookName} {day.anchorVerse.chapter}:{day.anchorVerse.verse}</p>
          </div>
        )}

        {day.teaching?.body && (
          <div style={s.card}>
            <p style={s.label}>{t('studyDay.teachingLabel', undefined, lang)}</p>
            {day.teaching.body.split('\n\n').map((p, i) => <p key={i} style={s.teachingPara}>{p}</p>)}
            {day.teaching.sources?.length > 0 && <p style={s.previousAt}>{t('studyDay.teachingSources', { list: day.teaching.sources.join(', ') }, lang)}</p>}
          </div>
        )}
      </div>
    </div>
  )
}

const s = {
  screen: { height: '100%', display: 'flex', flexDirection: 'column', background: 'var(--bento-bg)' },
  header: { flexShrink: 0, display: 'flex', alignItems: 'center', gap: 12, padding: '20px 20px 0' },
  backBtn: { width: 44, height: 44, flexShrink: 0, borderRadius: 14, border: 'none', background: 'var(--bento-card)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
  headerTitle: { fontFamily: FONT, fontSize: 17, fontWeight: 800, letterSpacing: '-.5px', lineHeight: 1.2, color: 'var(--bento-ink)', margin: 0, overflowWrap: 'anywhere' },
  headerSub: { fontFamily: FONT, fontSize: 12, fontWeight: 500, color: 'var(--bento-t3)', margin: '3px 0 0' },

  body: { flex: 1, overflowY: 'auto', WebkitOverflowScrolling: 'touch', padding: '14px 20px calc(24px + var(--safe-bottom))', display: 'flex', flexDirection: 'column', gap: 10 },
  card: { borderRadius: 24, background: 'var(--bento-card)', padding: '18px 20px', flexShrink: 0 },
  passageRow: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  passageTitle: { fontFamily: FONT, fontSize: 19, fontWeight: 800, letterSpacing: '-.5px', color: 'var(--bento-ink)', margin: 0 },
  openBibleBtn: { flexShrink: 0, minHeight: 44, border: 'none', background: 'none', padding: 0, fontFamily: FONT, fontSize: 12.5, fontWeight: 800, color: 'var(--bento-accent)', cursor: 'pointer' },
  label: { fontFamily: FONT, fontSize: 10.5, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--bento-t4)', margin: '0 0 8px' },
  question: { fontFamily: FONT, fontSize: 15, fontWeight: 700, lineHeight: 1.4, color: 'var(--bento-ink)', margin: '0 0 18px' },
  answer: { fontFamily: FONT, fontSize: 14.5, fontWeight: 500, lineHeight: 1.55, color: 'var(--bento-ink)', margin: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' },
  muted: { fontFamily: FONT, fontSize: 13.5, fontWeight: 500, lineHeight: 1.45, color: 'var(--bento-t3)', margin: 0 },
  previousNext: { borderTop: '1px solid var(--bento-line)', marginTop: 14, paddingTop: 14 },
  previousAt: { fontFamily: FONT, fontSize: 11.5, fontWeight: 600, lineHeight: 1.45, color: 'var(--bento-t3)', margin: '6px 0 0' },
  sandCard: { borderRadius: 24, background: 'var(--bento-sand)', padding: '18px 20px', flexShrink: 0 },
  sandLabel: { fontFamily: FONT, fontSize: 10.5, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--bento-sand-label)', margin: '0 0 8px' },
  anchorText: { fontFamily: FONT, fontSize: 15, fontWeight: 500, fontStyle: 'italic', lineHeight: 1.5, color: 'var(--bento-sand-ink-strong)', margin: '0 0 8px' },
  anchorRef: { fontFamily: FONT, fontSize: 12, fontWeight: 700, color: 'var(--bento-sand-icon)', margin: 0 },
  teachingPara: { fontFamily: FONT, fontSize: 14, fontWeight: 500, lineHeight: 1.6, color: 'var(--bento-ink)', margin: '0 0 12px' },
}
