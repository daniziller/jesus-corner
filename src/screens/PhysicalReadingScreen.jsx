// PhysicalReadingScreen.jsx — Leitura na Bíblia física (pedido dela,
// 2026-10-25, par de ReadingChoiceScreen.jsx). De propósito mostra SÓ o
// que ler hoje (livro + capítulos, título da sessão) e o botão de marcar
// — nada de texto, marcações ou IA: a leitura acontece fora do app.
// Marcar passa por finishPhysicalReading (App.jsx), que marca os
// capítulos da sessão como lidos igual ao "Concluir" do leitor (conta no
// progresso, no passo do dia e no encadeamento guiado).
import { useState } from 'react'
import { t } from '../i18n'
import AppIcon from '../icons/AppIcon'
import { chapterRunsLabel } from '../data/dynamicSessions'
import { keysToRanges } from '../groups/groupGoalMath'
import { bookNameFor } from '../utils/progress'

export default function PhysicalReadingScreen({ session, done: doneProp, onMarkDone, onReadInApp, onBack, onOpenPlan }) {
  const { lang, guided } = session
  const L = (k, vars) => t(`physicalReading.${k}`, vars, lang)

  // Foto da sessão de hoje tirada na montagem (varredura 2026-10-25): assim
  // que "Marcar como lida" grava, session.todaySession já avança pra
  // PRÓXIMA sessão no mesmo render — a tela trocava a referência
  // ("Salmos 25") embaixo da pessoa, `done` voltava a false e o botão
  // reabria: um 2º toque nos 2,6 s do modo guiado marcava a sessão
  // seguinte também. `marked` local segura o estado até sair da tela.
  // Só o que falta ler do trecho, como no cartão do Hoje.
  const [todaySession] = useState(() => ({ ...session.todaySession, ...(session.todayPassage ?? null) }))
  const [marked, setMarked] = useState(false)
  const done = doneProp || marked

  // Lendo com o grupo, a parte de hoje pode passar de um livro para outro:
  // cada capítulo por ler, com o livro dele ({ id: 'Jonas:1', … }).
  const [parts] = useState(() => {
    const left = (session.todayParts ?? []).flatMap(p => p.keys).filter(k => !session.planCompletedSet?.has(k))
    return left.length > 0 ? keysToRanges(left) : null
  })
  const book = lang === 'en' ? (todaySession?.bookEn || todaySession?.book) : todaySession?.book
  const chStart = todaySession?.chStart
  const chEnd = todaySession?.chEnd ?? chStart
  // (Capítulos já lidos no meio do trecho ficam de fora: `runs`.)
  const runs = chStart == null ? [] : todaySession.runs ?? [[chStart, chEnd]]
  const chapters = parts
    ? parts.flatMap(r => Array.from({ length: r.chEnd - r.chStart + 1 }, (_, i) => ({ id: `${r.book}:${r.chStart + i}`, label: `${bookNameFor(r.book, lang)} ${r.chStart + i}` })))
    : runs.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => ({ id: a + i, label: a + i, ref: `${book} ${a + i}` })))
  const reference = parts ? parts.map(r => `${bookNameFor(r.book, lang)} ${chapterRunsLabel([[r.chStart, r.chEnd]])}`).join(' · ')
    : chStart == null ? book : `${book} ${chapterRunsLabel(runs)}`
  const chapterCount = chapters.length
  // Até onde leu: o trecho inteiro, a não ser que a pessoa diga que parou
  // antes — o plano segue do capítulo seguinte.
  const lastId = chapters.length ? chapters[chapters.length - 1].id : chEnd
  const [upTo, setUpTo] = useState(lastId)
  const nextChapter = chapters[chapters.findIndex(c => c.id === upTo) + 1] ?? null

  function handleMark() {
    if (done) return
    setMarked(true)
    onMarkDone?.(upTo)
  }

  // Em modo guiado, marcar dispara o avanço automático pro próximo passo
  // (advanceGuided via toggleSession) — a tela só mostra o "marcada" até
  // lá. Fora do modo guiado, finishPhysicalReading já volta pra Meu Plano.
  const waitingNext = done && guided?.step === 'reading'
  // Aberta com o plano já terminado: não há capítulo a marcar.
  const [ended] = useState(() => session.readingOver === 'today')

  return (
    <div style={styles.screen}>
      <div style={styles.header}>
        <button style={styles.backBtn} onClick={onBack} aria-label={t('a11y.goBack', undefined, lang)} data-voltar="">
          <AppIcon name="ChevronLeft" size={16} strokeWidth={2} color="var(--bento-ink)" />
        </button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={styles.headerTitle}>{L('pageTitle')}</p>
          <p style={styles.headerSub}>{L('eyebrow')}</p>
        </div>
      </div>

      {ended ? (
        <div style={styles.body}>
          <div style={styles.card}>
            <p style={styles.reference}>{t(session.planBooks ? 'planEnd.planTitle' : 'planEnd.bibleTitle', undefined, lang)}</p>
          </div>
          <p style={styles.hint}>{t('planEnd.physicalText', undefined, lang)}</p>
          <button style={styles.markBtn} onClick={onOpenPlan}>{t('planEnd.physicalButton', undefined, lang)}</button>
        </div>
      ) : <>
      <div style={styles.body}>
        <div style={styles.card}>
          <p style={styles.cardLabel}>{L('readLabel')}</p>
          <p style={styles.reference}>{reference}</p>
          {chapterCount > 0 && (
            <p style={styles.chapters}>{L(chapterCount === 1 ? 'chaptersOne' : 'chaptersMany', { n: chapterCount })}</p>
          )}
        </div>

        {!done && chapterCount > 1 && (
          <div role="group" aria-label={L('upToLabel')}>
            <p style={styles.upToLabel}>{L('upToLabel')}</p>
            <div style={styles.chips}>
              {chapters.map(ch => (
                <button key={ch.id} type="button" aria-pressed={upTo === ch.id} style={{ ...styles.chip, ...(upTo === ch.id ? styles.chipOn : null) }} onClick={() => setUpTo(ch.id)}>{ch.label}</button>
              ))}
            </div>
            {nextChapter && <p style={styles.upToSub}>{L('upToSub', { next: nextChapter.ref ?? nextChapter.label })}</p>}
          </div>
        )}

        <p style={styles.hint}>{done ? L('doneLine') : L('hint')}</p>
        {waitingNext && <p style={styles.nextLine}>{L('nextLine')}</p>}
      </div>

      <div style={styles.footer}>
        <button style={{ ...styles.markBtn, ...(done ? styles.markBtnDone : {}) }} onClick={handleMark} disabled={done}>
          <AppIcon name="Check" size={16} strokeWidth={2.6} color="var(--bento-ink)" />
          <span>{done ? L('markedBtn') : L('markBtn')}</span>
        </button>
        {!done && <button style={styles.readInAppLink} onClick={onReadInApp}>{L('readInAppLink')}</button>}
      </div>
      </>}
    </div>
  )
}

const FONT = 'var(--font-bento)'
const styles = {
  screen: { height: '100%', display: 'flex', flexDirection: 'column', background: 'var(--bento-bg)' },
  header: { flexShrink: 0, display: 'flex', alignItems: 'center', gap: 12, padding: '20px 20px 14px' },
  backBtn: { width: 44, height: 44, flexShrink: 0, borderRadius: 14, border: 'none', background: 'var(--bento-card)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
  headerTitle: { fontFamily: FONT, fontSize: 17, fontWeight: 800, color: 'var(--bento-ink)', letterSpacing: '-.3px', margin: 0 },
  headerSub: { fontFamily: FONT, fontSize: 12, fontWeight: 500, color: 'var(--bento-t3)', margin: '2px 0 0' },

  body: { flex: 1, overflowY: 'auto', WebkitOverflowScrolling: 'touch', padding: '4px 20px', display: 'flex', flexDirection: 'column', gap: 12 },

  card: { borderRadius: 24, background: 'var(--bento-ink)', padding: '22px 22px 24px' },
  cardLabel: { fontFamily: FONT, fontSize: 10.5, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--bento-accent)', margin: '0 0 12px' },
  reference: { fontFamily: FONT, fontSize: 30, fontWeight: 800, lineHeight: 1.15, letterSpacing: '-.8px', color: '#fff', margin: '0 0 8px' },
  chapters: { fontFamily: FONT, fontSize: 12.5, fontWeight: 500, color: 'rgba(255,255,255,.5)', margin: 0 },

  upToLabel: { fontFamily: FONT, fontSize: 13.5, fontWeight: 700, color: 'var(--bento-ink)', margin: '4px 2px 10px' },
  chips: { display: 'flex', flexWrap: 'wrap', gap: 8 },
  chip: { minWidth: 48, height: 44, padding: '0 14px', borderRadius: 14, border: 'none', background: 'var(--bento-card)', cursor: 'pointer', fontFamily: FONT, fontSize: 15, fontWeight: 800, color: 'var(--bento-ink)' },
  chipOn: { background: 'var(--bento-ink)', color: '#fff' },
  upToSub: { fontFamily: FONT, fontSize: 12.5, fontWeight: 500, lineHeight: 1.4, color: 'var(--bento-t3)', margin: '10px 2px 0' },

  hint: { fontFamily: FONT, fontSize: 13.5, fontWeight: 500, lineHeight: 1.5, color: 'var(--bento-t3)', margin: '2px 2px 0' },
  nextLine: { fontFamily: FONT, fontSize: 12.5, fontWeight: 600, color: 'var(--bento-accent)', margin: '0 2px' },

  footer: { flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 10, padding: '12px 20px calc(20px + var(--safe-bottom))' },
  markBtn: { height: 54, borderRadius: 18, border: 'none', background: 'var(--bento-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9, cursor: 'pointer', fontFamily: FONT, fontSize: 15, fontWeight: 800, color: 'var(--bento-ink)' },
  markBtnDone: { background: 'var(--bento-card)', cursor: 'default' },
  readInAppLink: { border: 'none', background: 'none', padding: '4px 0', cursor: 'pointer', fontFamily: FONT, fontSize: 13, fontWeight: 600, color: 'var(--bento-t3)', textAlign: 'center' },
}
