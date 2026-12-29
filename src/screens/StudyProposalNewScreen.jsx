// StudyProposalNewScreen.jsx — "Proposta" (turno 35, Bloco 4, tela 35e).
// Tela NOVA (não reaproveita StudyProposalScreen.jsx/22b — ver
// CreateAiStudyScreen.jsx pro porquê: aqui o destino é ai_studies/
// selectActiveStudy, não theme_plans/activeAltPlan.theme).
//
// Fiel ao quadro: TODOS os dias sempre visíveis (nunca "ver mais" — o
// próprio handoff pede isso explicitamente), sem seletor de "quantos dias"
// (a duração já foi decidida em 35d) e sem a seção "quem pode ver"/"fazer
// junto com"/tema do 22b antigo — 35e não tem nenhuma dessas no quadro; a
// única decisão de compartilhar é o toggle "Deixar público no banco" de
// 35d, já embutido no plano antes de chegar aqui.
//
// mode: 'generate' (estudo fresco, saído da IA — Refazer + trocar dia por
// dia disponíveis) | 'preview' (cartão de 35h: Jesus Corner/grupo/banco
// público — só "Começar", sem editar nada).
import { useEffect, useRef, useState } from 'react'
import { t } from '../i18n'
import AppIcon from '../icons/AppIcon'
import { useConfirmacao } from '../components/FolhaDeConfirmacao'
import { studyErrorText } from '../studies/studyErrors'
import { fetchChapterStudy, fetchOriginalBook, fetchLexicon } from '../original/originalStore'
import { bookIndexFor, languagePrefix, glossLabel } from '../original/originalMath'
import { passageWord, passageReadings } from '../studies/studySummaryMath'
import { getSelectedVersionId } from '../bible-text/bibleVersionSelection'
import OriginalWordsSheet from './OriginalWordsSheet'
import ChapterStudySheet from './ChapterStudySheet'

const FONT = 'var(--font-bento)'

export default function StudyProposalNewScreen({ session, plan, mode = 'generate', hasPremium = false, quota = null, onUpgrade, onBack, onDiscard = null, onRefazer, onSwapDay, onSaveForLater, onStart }) {
  const lang = session.lang
  const L = (k, vars) => t(`studyProposal.${k}`, vars, lang)
  const [swappingIndex, setSwappingIndex] = useState(null)
  const [refazing, setRefazing] = useState(false)
  const [perguntar, folha] = useConfirmacao(lang)
  const [starting, setStarting] = useState(false)
  const [savingForLater, setSavingForLater] = useState(false)
  const [actionError, setActionError] = useState('')
  const [originalOpen, setOriginalOpen] = useState(null) // { book, chapter, verse }
  const [chapterStudyOpen, setChapterStudyOpen] = useState(null) // { book, chapter }

  const passages = plan.passages ?? plan.sessions ?? []
  const totalMinutes = passages.reduce((sum, p) => sum + (p.minutes ?? 0), 0)
  const kindLabel = plan.format === 'book' ? L('kindBook') : plan.format === 'crossref' ? L('kindCrossref') : L('kindThematic')
  const canRegenerate = mode === 'generate' && !!plan.scope

  const startedToday = session.todaySession?.progress > 0
  // "Enquanto isso" (35e) — achado conferindo Hoje contra Meu Plano
  // (handoff-app-completo, 34b/34c): trilhas independentes, não existe
  // mais "a leitura pausa até o estudo acabar" (o quadro original do
  // pacote ainda mostra esse texto — "Gênesis pausa em 41..." —, mas ele
  // é anterior à decisão "34b/34c vencem — Meu Plano perde a pausa", que
  // tirou pausedAtBook/resumesAt de vez, ver activeStudyStore.js). O
  // aviso agora só tranquiliza que a leitura contínua não muda, sem
  // inventar uma data de retorno que não existe mais.
  const hasReadingPlan = !session.hasNoPlan

  async function handleSwap(index) {
    if (!canRegenerate || swappingIndex != null) return
    setSwappingIndex(index)
    setActionError('')
    try {
      await onSwapDay?.(index)
    } catch (err) {
      console.error('Failed to swap study day', err)
      setActionError(err.message === 'ai_budget_reached' || err.message === 'subscription_required' ? studyErrorText(err, lang) : L('actionError'))
    } finally {
      setSwappingIndex(null)
    }
  }

  async function handleRefazer() {
    if (!canRegenerate || refazing) return
    setActionError('')
    // Outra proposta gasta mais um estudo do mês: diz antes. Conta da
    // equipe (`quota` nulo) não tem limite.
    if (quota?.exhausted) { setActionError(L('refazerNoQuota', { max: quota.max })); return }
    const ok = await perguntar({
      title: L('refazerAskTitle'), confirmLabel: L('refazerBtn'),
      text: quota ? L('refazerAskText', { max: quota.max, left: quota.remaining - 1 }) : L('refazerAskTextFree'),
    })
    if (!ok) return
    setRefazing(true)
    try {
      await onRefazer?.()
    } catch (err) {
      console.error('Failed to redo study proposal', err)
      setActionError(studyErrorText(err, lang))
    } finally {
      setRefazing(false)
    }
  }

  async function handleDiscard() {
    if (!(await perguntar({ title: L('discardAskTitle'), text: L('discardAskText'), confirmLabel: L('discardBtn') }))) return
    try {
      await onDiscard()
    } catch (err) {
      console.error('Failed to discard study proposal', err)
      setActionError(L('actionError'))
    }
  }

  async function handleSaveForLater() {
    if (savingForLater) return
    setSavingForLater(true)
    setActionError('')
    // Sem catch, uma falha ao salvar virava rejeição solta e a tela
    // voltava ao normal sem dizer nada (trocar/refazer já avisavam).
    try {
      await onSaveForLater?.()
    } catch (err) {
      console.error('Failed to save study proposal for later', err)
      setActionError(L('actionError'))
    } finally {
      setSavingForLater(false)
    }
  }

  async function handleStart() {
    if (starting) return
    setStarting(true)
    setActionError('')
    try {
      await onStart?.(startedToday)
    } catch (err) {
      console.error('Failed to start study proposal', err)
      setActionError(L('actionError'))
    } finally {
      setStarting(false)
    }
  }

  return (
    <div style={s.screen}>
      <div style={s.header}>
        <button style={s.backBtn} onClick={onBack} aria-label={t('a11y.goBack', undefined, lang)} data-voltar="">
          <AppIcon name="ChevronLeft" size={16} strokeWidth={2} color="var(--bento-ink)" />
        </button>
        <div style={{ flex: 1 }}>
          <p style={s.headerTitle}>{L('pageTitle')}</p>
          <p style={s.headerSub}>{L('pageSub')}</p>
        </div>
        {canRegenerate && (
          <button style={s.refazerBtn} onClick={handleRefazer} disabled={refazing}>{refazing ? L('refazerBusy') : L('refazerBtn')}</button>
        )}
      </div>

      <div style={s.body}>
        <div style={s.darkCard}>
          <div style={s.darkLabelRow}>
            <span style={s.diamond} />
            <p style={s.darkLabel}>{L(passages.length === 1 ? 'metaLabelOne' : 'metaLabel', { kind: kindLabel, n: passages.length, min: totalMinutes })}</p>
          </div>
          <p style={s.planTitle}>{plan.title}</p>
          {plan.overview && <p style={s.planOverview}>{plan.overview}</p>}
        </div>
        {actionError && <p style={s.errorText} role="alert">{actionError}</p>}

        {passages.map((p, i) => (
          <div key={p.id ?? i} style={s.dayRow}>
            <span style={s.dayNum}>{i + 1}</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={s.dayTitle}>{lang === 'en' ? (p.titleEn ?? p.title) : p.title}</p>
              {p.reason && <p style={s.daySub}>{p.reason}</p>}
              <DayExtras passage={p} themeText={[plan.title, plan.scope, p.reason].filter(Boolean).join(' ')} lang={lang} L={L}
                // "No original" e estudo do capítulo são Premium: sem a
                // assinatura (ex.: um estudo salvo aberto depois que ela
                // venceu), o toque leva à tela de assinatura.
                onOpenWord={hasPremium ? setOriginalOpen : () => onUpgrade?.()}
                onOpenReadings={hasPremium ? setChapterStudyOpen : () => onUpgrade?.()} />
            </div>
            {canRegenerate && (
              <button style={s.swapBtn} onClick={() => handleSwap(i)} disabled={swappingIndex != null} aria-label={L('swapAction')}>
                <AppIcon name="RefreshCw" size={13} strokeWidth={2} color={swappingIndex === i ? 'var(--bento-t5)' : 'var(--bento-t3)'} />
              </button>
            )}
          </div>
        ))}

        {/* "A regra de ouro" ficando visível — nenhuma referência não
            conferida chega até aqui (ver api/generate-theme-plan.js e
            api/regenerate-theme-passage.js: toda passagem é validada
            contra o texto real antes de entrar na proposta). */}
        <div style={s.verifiedRow}>
          <span style={s.verifiedIcon}><AppIcon name="Check" size={13} strokeWidth={2.6} color="var(--bento-t4)" /></span>
          <p style={s.verifiedText}>{passages.length === 1 ? L('verifiedLineOne') : L('verifiedLineMany', { n: passages.length })}</p>
        </div>

        {mode === 'generate' && hasReadingPlan && (
          <div style={s.sandCard}>
            <p style={s.sandLabel}>{L('meanwhileLabel')}</p>
            <p style={s.sandText}>{L('meanwhileTextIndependent')}</p>
          </div>
        )}
        {mode === 'generate' && onDiscard && (
          <>
            <p style={s.waitsHint}>{L('waitsHint')}</p>
            <button type="button" style={s.discardBtn} onClick={handleDiscard}>{L('discardBtn')}</button>
          </>
        )}
      </div>

      <div style={s.footer}>
        {mode === 'preview' ? (
          <button style={s.startBtn} onClick={handleStart} disabled={starting}>{L('previewStartBtn')}</button>
        ) : (
          <>
            <button style={s.saveBtn} onClick={handleSaveForLater} disabled={savingForLater}>{L('saveForLaterBtn')}</button>
            <button style={s.startBtn} onClick={handleStart} disabled={starting}>
              {startedToday ? L('startTomorrowBtn') : L('startTodayBtn')}
            </button>
          </>
        )}
      </div>
      {folha}
      {originalOpen && (
        <OriginalWordsSheet
          lang={lang} book={originalOpen.book} chapter={originalOpen.chapter} verses={[originalOpen.verse]}
          versionId={getSelectedVersionId(lang)}
          onClose={() => setOriginalOpen(null)}
        />
      )}
      {chapterStudyOpen && (
        <ChapterStudySheet
          lang={lang} book={chapterStudyOpen.book} chStart={chapterStudyOpen.chapter} chEnd={chapterStudyOpen.chapter}
          versionId={getSelectedVersionId(lang)}
          onClose={() => setChapterStudyOpen(null)}
        />
      )}
    </div>
  )
}

// A palavra para observar e as leituras diferentes de um dia da proposta
// (conteúdo fixo, sem IA). Cada linha só busca os arquivos do seu livro
// quando aparece na tela — uma proposta de 30 dias pode ter muitos livros,
// e o arquivo do original de um livro pesa centenas de KB.
function DayExtras({ passage, themeText, lang, L, onOpenWord, onOpenReadings }) {
  const ref = useRef(null)
  const [visible, setVisible] = useState(false)
  const [extras, setExtras] = useState(null)
  const idx = bookIndexFor(passage.book)
  useEffect(() => {
    if (visible || !ref.current) return undefined
    if (typeof IntersectionObserver === 'undefined') { setVisible(true); return undefined }
    const io = new IntersectionObserver(entries => { if (entries.some(e => e.isIntersecting)) setVisible(true) }, { rootMargin: '200px' })
    io.observe(ref.current)
    return () => io.disconnect()
  }, [visible])
  useEffect(() => {
    if (!visible || idx < 0) return undefined
    let alive = true
    Promise.all([
      fetchOriginalBook(idx).catch(() => null),
      fetchLexicon(idx, lang).catch(() => null),
      fetchChapterStudy(idx).catch(() => null),
    ]).then(([original, lexicon, context]) => {
      if (!alive) return
      setExtras({
        word: passageWord(original, lexicon, passage.chStart, passage.chEnd, themeText),
        readings: passageReadings(context, passage.chStart, passage.chEnd, lang),
      })
    })
    return () => { alive = false }
  }, [visible, idx, passage.chStart, passage.chEnd, lang, themeText])
  const hebrew = idx >= 0 && languagePrefix(idx) === 'H'
  const w = extras?.word
  const r = extras?.readings
  return (
    <div ref={ref} style={s.extras}>
      {w && (
        <button type="button" style={s.extraBtn} onClick={() => onOpenWord({ book: passage.book, chapter: w.chapter, verse: w.verse })}>
          <span style={s.extraLabel}>{L('wordToWatch')}</span>
          <span style={s.extraLemma} dir={hebrew ? 'rtl' : 'ltr'} lang={hebrew ? 'he' : 'grc'}>{w.lemma}</span>
          <span style={s.extraText}><em style={s.extraTranslit}>{w.translit}</em>{w.gloss ? ` · ${glossLabel(w.gloss)}` : ''}{w.timesHere > 1 ? ` · ${L('wordTimesHere', { n: w.timesHere })}` : ''}</span>
        </button>
      )}
      {r && (
        <button type="button" style={s.extraBtn} onClick={() => onOpenReadings({ book: passage.book, chapter: r.chapter })}>
          <span style={{ ...s.extraLabel, color: 'var(--bento-accent)' }}>{L('readingsToWatch', { n: r.views.length })}</span>
          <span style={s.extraText}>{r.question}</span>
        </button>
      )}
    </div>
  )
}

const s = {
  waitsHint: { fontFamily: FONT, fontSize: 12.5, fontWeight: 500, lineHeight: 1.45, color: 'var(--bento-t3)', textAlign: 'center', margin: '6px 12px 0' },
  discardBtn: { alignSelf: 'center', flexShrink: 0, height: 44, padding: '0 18px', border: 'none', background: 'none', fontFamily: FONT, fontSize: 13, fontWeight: 700, color: 'var(--bento-t2)', cursor: 'pointer' },
  screen: { height: '100%', display: 'flex', flexDirection: 'column', background: 'var(--bento-bg)' },
  header: { flexShrink: 0, display: 'flex', alignItems: 'center', gap: 12, padding: '20px 20px 14px' },
  backBtn: { width: 44, height: 44, flexShrink: 0, borderRadius: 14, border: 'none', background: 'var(--bento-card)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
  headerTitle: { fontFamily: FONT, fontSize: 15, fontWeight: 800, letterSpacing: '-.4px', color: 'var(--bento-ink)', margin: 0 },
  headerSub: { fontFamily: FONT, fontSize: 11, fontWeight: 500, color: 'var(--bento-t3)', margin: '3px 0 0' },
  refazerBtn: { height: 34, flexShrink: 0, padding: '0 12px', borderRadius: 12, border: 'none', background: 'var(--bento-card)', fontFamily: FONT, fontSize: 11.5, fontWeight: 700, color: 'var(--bento-t3)', cursor: 'pointer' },

  body: { flex: 1, overflowY: 'auto', WebkitOverflowScrolling: 'touch', padding: '0 20px', display: 'flex', flexDirection: 'column', gap: 8 },
  darkCard: { borderRadius: 24, background: 'var(--bento-ink)', padding: '20px 22px' },
  darkLabelRow: { display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 },
  diamond: { width: 10, height: 10, background: 'var(--bento-accent)', transform: 'rotate(45deg)', borderRadius: 2, flexShrink: 0 },
  darkLabel: { fontFamily: FONT, fontSize: 10, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: 'rgba(255,255,255,.45)', margin: 0 },
  planTitle: { fontFamily: FONT, fontSize: 24, fontWeight: 800, letterSpacing: '-.9px', color: '#fff', margin: '0 0 8px', lineHeight: 1.15 },
  planOverview: { fontFamily: FONT, fontSize: 12.5, fontWeight: 500, lineHeight: 1.5, color: 'rgba(255,255,255,.5)', margin: 0 },
  errorText: { fontFamily: FONT, fontSize: 12, fontWeight: 600, color: 'var(--bento-accent)', margin: 0, textAlign: 'center' },

  dayRow: { borderRadius: 20, background: 'var(--bento-card)', padding: '14px 16px', display: 'flex', alignItems: 'flex-start', gap: 12 },
  dayNum: { width: 34, height: 34, flexShrink: 0, borderRadius: 12, background: 'var(--bento-ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: FONT, fontSize: 13, fontWeight: 800, color: '#fff' },
  extras: { display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 },
  extraBtn: { display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: '2px 6px', width: '100%', border: 'none', borderRadius: 12, background: 'var(--bento-bg)', padding: '8px 10px', textAlign: 'left', cursor: 'pointer' },
  extraLabel: { flexBasis: '100%', fontFamily: FONT, fontSize: 9.5, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--bento-t4)' },
  extraLemma: { fontFamily: "'Times New Roman', Georgia, serif", fontSize: 17, color: 'var(--bento-ink)' },
  extraText: { fontFamily: FONT, fontSize: 12, fontWeight: 600, lineHeight: 1.4, color: 'var(--bento-t2)' },
  extraTranslit: { fontStyle: 'italic', color: 'var(--bento-accent)' },
  dayTitle: { fontFamily: FONT, fontSize: 14, fontWeight: 700, color: 'var(--bento-ink)', margin: '0 0 2px' },
  daySub: { fontFamily: FONT, fontSize: 11.5, fontWeight: 500, color: 'var(--bento-t3)', margin: 0 },
  swapBtn: { width: 44, height: 44, flexShrink: 0, borderRadius: 11, border: 'none', background: 'var(--bento-line)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },

  verifiedRow: { display: 'flex', alignItems: 'center', gap: 10, borderRadius: 20, background: 'rgba(255,255,255,.6)', padding: '14px 18px' },
  verifiedIcon: { width: 26, height: 26, flexShrink: 0, borderRadius: 9, background: 'var(--bento-line)', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  verifiedText: { flex: 1, fontFamily: FONT, fontSize: 11.5, fontWeight: 500, lineHeight: 1.4, color: 'var(--bento-t3)', margin: 0 },

  sandCard: { borderRadius: 20, background: 'var(--bento-sand)', padding: '14px 18px', marginTop: 4 },
  sandLabel: { fontFamily: FONT, fontSize: 10, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--bento-sand-label)', margin: '0 0 6px' },
  sandText: { fontFamily: FONT, fontSize: 12.5, fontWeight: 500, lineHeight: 1.45, color: 'var(--bento-sand-ink)', margin: 0 },

  footer: { flexShrink: 0, display: 'flex', gap: 10, padding: '12px 20px calc(20px + var(--safe-bottom))' },
  saveBtn: { flexShrink: 0, height: 54, borderRadius: 18, border: 'none', background: 'var(--bento-card)', padding: '0 18px', fontFamily: FONT, fontSize: 13.5, fontWeight: 700, color: 'var(--bento-ink)', cursor: 'pointer' },
  startBtn: { flex: 1, height: 54, borderRadius: 18, border: 'none', background: 'var(--bento-accent)', fontFamily: FONT, fontSize: 15, fontWeight: 800, color: 'var(--bento-ink)', cursor: 'pointer' },
}
