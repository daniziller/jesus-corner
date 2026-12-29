// StudyDayScreen.jsx — "O dia do estudo, aberto" (41d, turno 41,
// handoff-estudos-41/). A tela mais importante da área: trecho → ensino →
// versículo-âncora → pergunta + resposta, tela única com rolagem.
//
// `day` é sempre o dia ATUAL do estudo (o primeiro sem completedAt — ver
// currentDayOf em estudosStore.js), resolvido por quem chama (App.jsx) a
// partir de `study.sessions`. Ensino/versículo-âncora/pergunta são
// gerados por IA na primeira vez que o dia é aberto (api/generate-study-
// day.js) e guardados no próprio dia (`day.teaching` já vindo preenchido
// pula a geração — nunca regenera num reabrir).
//
// Segurar um versículo do trecho abre uma folha de ações — versão mais
// enxuta da de ReadingBlockView.jsx/VerseActionsSheet (marcar com cor,
// copiar, compartilhar), sem seleção de múltiplos versículos por arrasto
// nem "Perguntar à IA": aqui é só o texto de apoio do estudo, a leitura
// funda com IA já mora na Bíblia de verdade (39e) — decisão de escopo pra
// não duplicar ~200 linhas de mecanismo por uma tela secundária.
import { passageReadTarget } from '../original/passageMath'
import { useState, useEffect, useRef } from 'react'
import { t } from '../i18n'
import AppIcon from '../icons/AppIcon'
import { fetchBookText, groupIntoParagraphs } from '../bible-text/bibleTextStore'
import { getSelectedVersionId } from '../bible-text/bibleVersionSelection'
import { verseLabel } from '../bible-text/versionChoice'
import { generateStudyDayContent, updateStudyDay, saveStudyDayDraft, completeStudyDay } from '../studies/studyDayStore'
import { getHighlights, markVerse } from '../highlights/highlightsStore'
import { highlightOfVerse } from '../highlights/highlightsMath'
import { DEFAULT_HIGHLIGHT_COLOR, HIGHLIGHT_COLORS, highlightColorBg } from '../data/highlightColors'
import { renderVerseShareImage, shareVerseImage } from '../home/verseShareImage'
import { dateKey } from '../utils/dateKey'
import { studyBookName } from '../studies/studyBookName'
import { fetchChapterStudy, fetchLexicon } from '../original/originalStore'
import { bookIndexFor, languagePrefix, glossLabel, formatCount } from '../original/originalMath'
import { studyFor, chaptersWithStudy } from '../original/chapterStudyMath'
import { keyWordView, studyDayUnderstanding } from '../studies/studyDayMath'
import OriginalWordsSheet from './OriginalWordsSheet'
import ChapterStudySheet from './ChapterStudySheet'

const FONT = 'var(--font-bento)'
const READING_FONT = 'var(--font-bento)'
const HOLD_MS = 450

// "6:20" mm:ss sem zero à esquerda no minuto — mesmo formato de
// ReadingBlockView.jsx (formatClock local lá também, não exportado).
function formatClock(totalSeconds) {
  const m = Math.floor(totalSeconds / 60)
  const sec = Math.floor(totalSeconds % 60)
  return `${m}:${String(sec).padStart(2, '0')}`
}

function getSpeechRecognition() {
  return typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null
}

export default function StudyDayScreen({ session, authUser, study, day, dayIndex, totalDays, onBack, onOpenBiblePassage, onStudyUpdated, onStudyTime, onCompleted, onSavedForLater }) {
  const { lang } = session
  const L = (k, vars) => t(`studyDay.${k}`, vars, lang)

  const [chapters, setChapters] = useState(null)
  const [generating, setGenerating] = useState(!day.teaching)
  const [genError, setGenError] = useState('')
  const [answer, setAnswer] = useState(day.answer ?? day.draft ?? '')
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [completing, setCompleting] = useState(false)
  const [savingForLater, setSavingForLater] = useState(false)
  const [confirmSkip, setConfirmSkip] = useState(false)
  const [listening, setListening] = useState(false)
  const [heldVerse, setHeldVerse] = useState(null) // { chapter, verse, text } | null
  // As marcações da pessoa: pintam o trecho e dizem se o versículo de
  // "Guarde esta" já está na Biblioteca. `markError`: onde a última
  // tentativa de marcar falhou ('verse' na folha, 'anchor' no cartão).
  const [highlights, setHighlights] = useState([])
  const [marking, setMarking] = useState(false)
  const [markError, setMarkError] = useState(null)
  const [sharingAnchor, setSharingAnchor] = useState(false)
  const [copiedVerse, setCopiedVerse] = useState(false)
  // Erro de "Concluir"/"Salvar e voltar depois" — antes só ia pro console
  // e o botão voltava como se nada tivesse acontecido.
  const [actionError, setActionError] = useState('')
  // Conteúdo gerado que ainda não conseguiu ser guardado no dia: mostra
  // assim mesmo (a geração já foi paga) e o "Tentar de novo" só regrava,
  // sem gerar outra vez.
  const [generated, setGenerated] = useState(null)
  const [genAttempt, setGenAttempt] = useState(0)

  const holdTimerRef = useRef(null)
  const recognitionRef = useRef(null)
  const answerAtMountRef = useRef(day.answer ?? day.draft ?? '')
  // Espelhos do estado pro flush ao sair (unmount/aba escondida), que roda
  // fora do ciclo de render: o que já foi gravado e quantos segundos desta
  // visita já foram somados ao dia — pra nunca somar o mesmo tempo duas
  // vezes. closedRef: "Concluir"/"Salvar" já cuidam da gravação, o flush
  // não pode regravar um rascunho num dia concluído.
  const answerRef = useRef(answer)
  const elapsedRef = useRef(0)
  const lastSavedAnswerRef = useRef(answerAtMountRef.current)
  const flushedSecondsRef = useRef(0)
  const closedRef = useRef(false)
  answerRef.current = answer
  elapsedRef.current = elapsedSeconds

  const teaching = day.teaching ?? generated?.teaching
  const anchorVerse = day.anchorVerse ?? generated?.anchorVerse
  const question = day.question ?? generated?.question
  const keyWord = day.keyWord ?? generated?.keyWord ?? null
  const bookName = studyBookName(day, lang)

  // Apoio fixo, sem custo (conteúdo de public/): o estudo do capítulo
  // ("Entender o trecho") e o verbete da palavra do dia no nosso
  // dicionário. As folhas "No original" e "Estudo do capítulo" são as
  // mesmas da leitura.
  const bookIndex = bookIndexFor(day.book)
  const [chapterStudy, setChapterStudy] = useState(null)
  const [lexicon, setLexicon] = useState(null)
  const [originalVerse, setOriginalVerse] = useState(null) // { chapter, verse } | null
  const [chapterStudyOpen, setChapterStudyOpen] = useState(false)
  useEffect(() => {
    if (bookIndex < 0) return undefined
    let alive = true
    fetchChapterStudy(bookIndex).then(data => { if (alive) setChapterStudy(data) }).catch(() => {})
    return () => { alive = false }
  }, [bookIndex])
  useEffect(() => {
    if (bookIndex < 0 || !keyWord) return undefined
    let alive = true
    fetchLexicon(bookIndex, lang).then(data => { if (alive) setLexicon(data) }).catch(() => {})
    return () => { alive = false }
  }, [bookIndex, lang, !!keyWord])
  const understanding = studyDayUnderstanding(chapterStudy, day.chStart, day.chEnd, lang, { studyFor, chaptersWithStudy })
  const wordView = keyWordView(keyWord, lexicon)
  const isHebrew = bookIndex >= 0 && languagePrefix(bookIndex) === 'H'

  // Relógio da SESSÃO (visita atual) — só conta pra cima, nunca expira,
  // sem barra de progresso (regra 4 §4). Pausa quando a aba não está
  // visível (mesmo padrão de ReadingBlockView.jsx) pra não somar tempo
  // parado. Acumulado é somado ao total do dia só ao sair (Salvar/
  // Concluir, ou o flush ao esconder/desmontar), nunca aqui — ver
  // saveStudyDayDraft/completeStudyDay.
  useEffect(() => {
    const interval = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') setElapsedSeconds(s => s + 1)
    }, 1000)
    return () => clearInterval(interval)
  }, [])

  useEffect(() => {
    const versionId = getSelectedVersionId(lang)
    const bookKey = lang === 'en' ? day.bookEn : day.book
    fetchBookText(versionId, bookKey).then(setChapters).catch(err => console.error('Failed to load Bible text for study day', err))
  }, [day.book, day.bookEn, lang])

  useEffect(() => {
    let alive = true
    getHighlights(authUser?.email).then(list => { if (alive) setHighlights(list) }).catch(err => console.error('Failed to load highlights for study day', err))
    return () => { alive = false }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Ensino/versículo-âncora/pergunta — gerado uma vez, guardado com o dia.
  // genAttempt: o "Tentar de novo" roda isto outra vez sem sair da tela.
  // Se a geração deu certo e só a gravação falhou, a nova tentativa só
  // regrava o que já veio (`generated`) — nunca paga outra geração.
  useEffect(() => {
    if (day.teaching) { setGenerating(false); return }
    let cancelled = false
    setGenerating(true)
    setGenError('')
    // slice(0, 200) = MAX_SCOPE_LENGTH do servidor — estudos adotados do
    // banco só têm `overview` (2 a 4 frases, passa fácil de 200) e o dia
    // nunca gerava (400 invalid_scope, varredura 2026-10-25).
    const content = generated
      ? Promise.resolve(generated)
      : generateStudyDayContent({ book: day.book, bookEn: day.bookEn, chStart: day.chStart, chEnd: day.chEnd, scope: (study.scope || study.overview || study.title || '').slice(0, 200), lang })
    content
      .then(async result => {
        if (cancelled) return
        setGenerated(result)
        try {
          const updated = await updateStudyDay(authUser.email, study.id, day.id, result)
          onStudyUpdated?.(updated)
        } catch (err) {
          console.error('Failed to save generated study day content', err)
          if (!cancelled) setGenError(L('actionError'))
        }
      })
      .catch(err => { if (!cancelled) { console.error('Failed to generate study day content', err); setGenError(L('genError')) } })
      .finally(() => { if (!cancelled) setGenerating(false) })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day.id, genAttempt])

  // Rascunho salvo automaticamente (regra 4 §4) — não soma tempo aqui
  // (só ao sair), evita gravar a cada tecla.
  // draftTimerRef: handleComplete cancela o autosave pendente — senão um
  // rascunho disparado 1 s depois de "Concluir" podia regravar o dia como
  // não concluído (varredura 2026-10-25).
  const draftTimerRef = useRef(null)
  useEffect(() => {
    if (answer === answerAtMountRef.current) return
    draftTimerRef.current = setTimeout(() => {
      draftTimerRef.current = null
      if (closedRef.current) return
      lastSavedAnswerRef.current = answer
      saveStudyDayDraft(authUser.email, study.id, day.id, answer, 0)
        .then(updated => onStudyUpdated?.(updated))
        .catch(err => console.error('Failed to autosave study day draft', err))
    }, 1200)
    return () => clearTimeout(draftTimerRef.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answer])

  // Sair pela seta, por "Abrir na Bíblia", trocar de app ou fechar o app
  // perdia o tempo da visita (só "Salvar"/"Concluir" somavam) e o que foi
  // digitado no último 1,2 s (o autosave pendente era cancelado no
  // unmount). Mesmo padrão de anotar/useAnotacao.js: grava ao esconder a
  // aba, no pagehide e ao desmontar — só o que ainda não foi gravado.
  useEffect(() => {
    function flush() {
      if (closedRef.current) return
      const text = answerRef.current
      const seconds = elapsedRef.current - flushedSecondsRef.current
      if (text === lastSavedAnswerRef.current && seconds <= 0) return
      clearTimeout(draftTimerRef.current); draftTimerRef.current = null
      lastSavedAnswerRef.current = text
      flushedSecondsRef.current = elapsedRef.current
      onStudyTime?.(seconds)
      saveStudyDayDraft(authUser.email, study.id, day.id, text, seconds)
        .then(updated => onStudyUpdated?.(updated))
        .catch(err => console.error('Failed to flush study day draft', err))
    }
    const onVisibility = () => { if (document.hidden) flush() }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', flush)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', flush)
      flush()
      // Ditado ainda ouvindo ao sair não pode escrever numa tela que já foi.
      recognitionRef.current?.stop?.()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const chapterList = Array.from({ length: day.chEnd - day.chStart + 1 }, (_, i) => day.chStart + i)
  const canDictate = !!getSpeechRecognition()

  function toggleDictation() {
    const Recognition = getSpeechRecognition()
    if (!Recognition) return
    // Tocar de novo PARA o reconhecimento de verdade — antes só apagava o
    // botão e um resultado que chegasse depois ainda entrava na resposta.
    if (listening) { recognitionRef.current?.stop?.(); recognitionRef.current = null; setListening(false); return }
    const recognition = new Recognition()
    recognitionRef.current = recognition
    recognition.lang = lang === 'en' ? 'en-US' : 'pt-BR'
    recognition.interimResults = false
    recognition.onresult = e => {
      if (recognitionRef.current !== recognition) return
      const heard = e.results?.[0]?.[0]?.transcript ?? ''
      if (heard) setAnswer(prev => (prev ? `${prev} ${heard}` : heard))
    }
    // Só o reconhecimento atual mexe no botão (um antigo, já parado, pode
    // terminar depois que outro começou).
    const finish = () => { if (recognitionRef.current === recognition) { recognitionRef.current = null; setListening(false) } }
    recognition.onend = finish
    recognition.onerror = finish
    recognition.start()
    setListening(true)
  }

  // closedRef sobe ANTES da gravação (o flush não pode somar os mesmos
  // segundos enquanto esta espera a rede) e desce de novo se falhar —
  // a pessoa continua na tela e o flush volta a valer.
  async function handleSaveForLater() {
    if (savingForLater) return
    setSavingForLater(true)
    setActionError('')
    closedRef.current = true
    clearTimeout(draftTimerRef.current); draftTimerRef.current = null
    try {
      const updated = await saveStudyDayDraft(authUser.email, study.id, day.id, answer, elapsedSeconds - flushedSecondsRef.current)
      onStudyTime?.(elapsedSeconds - flushedSecondsRef.current)
      onStudyUpdated?.(updated)
      onSavedForLater?.()
    } catch (err) {
      console.error('Failed to save study day for later', err)
      closedRef.current = false
      setActionError(L('actionError'))
    } finally {
      setSavingForLater(false)
    }
  }

  async function handleComplete() {
    if (completing) return
    if (!answer.trim() && !confirmSkip) { setConfirmSkip(true); return }
    setCompleting(true)
    setActionError('')
    closedRef.current = true
    clearTimeout(draftTimerRef.current); draftTimerRef.current = null
    try {
      const updated = await completeStudyDay(authUser.email, study.id, day.id, { answer, skippedQuestion: !answer.trim(), elapsedSeconds: elapsedSeconds - flushedSecondsRef.current })
      onStudyTime?.(elapsedSeconds - flushedSecondsRef.current)
      onStudyUpdated?.(updated)
      // `isLastDay` calculado aqui (não relido de `aiStudies` em App.jsx)
      // — mesmo motivo do bug de "página errada" achado antes: o estado
      // ainda não assentou neste mesmo instante.
      onCompleted?.(study.id, day.id, dayIndex === totalDays - 1)
    } catch (err) {
      console.error('Failed to complete study day', err)
      closedRef.current = false
      setActionError(L('actionError'))
    } finally {
      setCompleting(false)
    }
  }

  function startHold(chapterNum, verseNum, verseText) {
    holdTimerRef.current = setTimeout(() => { setMarkError(null); setHeldVerse({ chapter: chapterNum, verse: verseNum, text: verseText }) }, HOLD_MS)
  }
  function cancelHold() {
    clearTimeout(holdTimerRef.current)
  }

  const highlightAt = (chapter, verse) => highlightOfVerse(highlights, { book: day.book, chapter, verse })

  // Marca um versículo (sem duplicar o que já está marcado) e pinta na
  // hora. Devolve se deu certo; se não deu, `where` diz onde avisar.
  async function mark(where, { chapter, verse }, color, options) {
    if (marking) return false
    setMarking(true)
    setMarkError(null)
    try {
      setHighlights(await markVerse(authUser.email, {
        id: `hl-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        book: day.book, bookEn: day.bookEn, chapter, verses: [verse],
        text: '', color, createdAt: new Date().toISOString(), date: dateKey(), sessionMode: 'browse',
      }, options))
      return true
    } catch (err) {
      console.error('Failed to mark verse from study day', err)
      setMarkError(where)
      return false
    } finally {
      setMarking(false)
    }
  }

  async function handleMarkHeldVerse(colorId) {
    if (heldVerse && await mark('verse', heldVerse, colorId)) setHeldVerse(null)
  }

  async function handleCopyHeldVerse() {
    if (!heldVerse) return
    try {
      await navigator.clipboard?.writeText(`"${heldVerse.text}" — ${bookName} ${heldVerse.chapter}:${heldVerse.verse}`)
      setCopiedVerse(true)
      setTimeout(() => setCopiedVerse(false), 1600)
    } catch (err) {
      console.error('Failed to copy verse', err)
    }
  }

  async function handleShareHeldVerse() {
    if (!heldVerse) return
    try {
      const blob = await renderVerseShareImage({ text: heldVerse.text, ref: `${bookName} ${heldVerse.chapter}:${heldVerse.verse}` })
      await shareVerseImage(blob, { title: L('verseTitle'), text: `"${heldVerse.text}"` })
    } catch (err) {
      console.error('Failed to share verse from study day', err)
    } finally {
      setHeldVerse(null)
    }
  }

  const savedAnchor = !!anchorVerse && !!highlightAt(anchorVerse.chapter, anchorVerse.verse)
  async function handleSaveAnchor() {
    if (savedAnchor || !anchorVerse) return
    await mark('anchor', anchorVerse, DEFAULT_HIGHLIGHT_COLOR, { keepColor: true })
  }

  async function handleShareAnchor() {
    if (sharingAnchor || !anchorVerse) return
    setSharingAnchor(true)
    try {
      const blob = await renderVerseShareImage({ text: anchorVerse.text, ref: `${bookName} ${anchorVerse.chapter}:${anchorVerse.verse}` }).catch(() => null)
      await shareVerseImage(blob, { title: L('verseTitle'), text: `"${anchorVerse.text}"` })
    } finally {
      setSharingAnchor(false)
    }
  }

  const passageLabel = day.chStart === day.chEnd ? `${bookName} ${day.chStart}` : `${bookName} ${day.chStart}–${day.chEnd}`

  return (
    <div style={s.screen}>
      <div style={s.header}>
        <button style={s.backBtn} onClick={onBack} aria-label={t('a11y.goBack', undefined, lang)} data-voltar="">
          <AppIcon name="ChevronLeft" size={16} strokeWidth={2} color="var(--bento-ink)" />
        </button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={s.headerTitle}>{L('headerTitle', { theme: study.title, n: dayIndex + 1, total: totalDays })}</p>
          <p style={s.headerSub}>{L('headerSub')}</p>
        </div>
        <span style={s.timeChip}>
          <span style={s.timeDot} />
          {formatClock(elapsedSeconds)}
        </span>
      </div>

      <div style={s.trackRow}>
        {Array.from({ length: totalDays }, (_, i) => (
          <span key={i} style={{ ...s.trackBar, background: i < dayIndex ? 'var(--bento-ink)' : i === dayIndex ? 'var(--bento-accent)' : 'rgba(0,0,0,.12)' }} />
        ))}
      </div>

      <div style={s.body}>
        {/* O trecho de hoje (branco). */}
        <div style={s.card}>
          <div style={s.cardHeadRow}>
            <p style={s.cardLabel}>{L('passageLabel')}</p>
            <button style={s.openBibleLink} onClick={() => onOpenBiblePassage?.(day.book, chapterList[0])}>{L('openBibleLink')}</button>
          </div>
          <p style={s.passageTitle}>{passageLabel}</p>
          {!chapters ? (
            <p style={s.loadingText}>{L('loadingPassage')}</p>
          ) : (
            // Mesma divisão em parágrafos da versão (NVT/NLT) e o mesmo
            // estilo de número de versículo (laranja) do texto livre da
            // Bíblia — groupIntoParagraphs/tokens de ReadingBlockView.jsx
            // (pedido dela, 2026-09-09: "assim como no texto da bíblia
            // quando abrimos livremente").
            chapterList.map(ch => {
              const chapter = chapters[String(ch)] ?? { verses: {}, breaks: {} }
              const paragraphs = groupIntoParagraphs(chapter)
              return (
                <div key={ch}>
                  {paragraphs.map((verseNums, pIdx) => (
                    <p key={pIdx} style={s.passageText}>
                      {verseNums.map((v, vIdx) => (
                        <span
                          key={v}
                          style={{ ...s.verseSpan, ...verseMark(highlightAt(ch, v)), ...(heldVerse?.chapter === ch && heldVerse?.verse === v ? s.verseSpanHeld : {}) }}
                          onTouchStart={() => startHold(ch, v, chapter.verses[String(v)])}
                          onTouchEnd={cancelHold}
                          onTouchMove={cancelHold}
                          onMouseDown={() => startHold(ch, v, chapter.verses[String(v)])}
                          onMouseUp={cancelHold}
                          onMouseLeave={cancelHold}
                        >
                          {vIdx > 0 && chapter.breaks?.[String(v)] === 'L' && <br />}
                          <sup style={s.verseNum}>{verseLabel(v, chapter)}</sup>
                          {chapter.verses[String(v)]}{' '}
                        </span>
                      ))}
                    </p>
                  ))}
                </div>
              )
            })
          )}
        </div>

        {/* A palavra do dia no original (branco) — escolhida ao gerar o
            dia, conferida no servidor; o sentido vem do dicionário. */}
        {wordView && (
          <div style={s.card}>
            <p style={s.cardLabel}>{L(isHebrew ? 'keyWordLabelHebrew' : 'keyWordLabelGreek')}</p>
            <div style={s.wordHead}>
              <span style={s.wordLemma} dir={isHebrew ? 'rtl' : 'ltr'} lang={isHebrew ? 'he' : 'grc'}>{wordView.lemma}</span>
              <span style={s.wordTranslit}>{wordView.translit}</span>
            </div>
            {wordView.gloss && <p style={s.wordGloss}>{glossLabel(wordView.gloss)}</p>}
            {wordView.explanation && <p style={s.wordText}>{wordView.explanation}</p>}
            {wordView.why && <p style={s.wordWhy}>{wordView.why}</p>}
            <div style={s.wordFoot}>
              <span style={s.wordMeta}>{L('keyWordWhere', { ref: `${bookName} ${keyWord.chapter}:${keyWord.verse}` })}{wordView.count > 1 ? ` · ${L('keyWordCount', { n: formatCount(wordView.count, lang) })}` : ''}</span>
              <button type="button" style={s.linkBtn} onClick={() => setOriginalVerse({ chapter: keyWord.chapter, verse: keyWord.verse })}>{L('seeOriginal')}</button>
            </div>
          </div>
        )}

        {/* O que este trecho diz (preto). */}
        <div style={s.darkCard}>
          <div style={s.darkLabelRow}>
            <span style={s.diamond} />
            <p style={s.darkLabel}>{L('teachingLabel')}</p>
          </div>
          {generating ? (
            <p style={s.teachingLoading}>{L('generatingTeaching')}</p>
          ) : (
            <>
              {teaching?.body?.split('\n\n').map((p, i) => <p key={i} style={s.teachingPara}>{p}</p>)}
              {teaching?.sources?.length > 0 && <p style={s.sourcesLine}>{L('teachingSources', { list: teaching.sources.join(', ') })}</p>}
              {genError && (
                <div role="alert">
                  <p style={s.teachingLoading}>{genError}</p>
                  <button type="button" style={s.retryBtn} onClick={() => setGenAttempt(n => n + 1)}>{L('retryBtn')}</button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Entender o trecho (branco) — o estudo do capítulo: contexto e,
            quando houver, o ponto em que cristãos entendem de formas
            diferentes. A folha completa traz o resto (o que observar,
            ligações, as tradições e as fontes). */}
        {understanding && (
          <div style={s.card}>
            <p style={s.cardLabel}>{L('understandLabel')}</p>
            {understanding.context && <p style={s.understandText}>{understanding.context}</p>}
            {understanding.readingsQuestion && (
              <div style={s.readingsBox}>
                <p style={s.readingsLabel}>{L('understandReadings', { n: understanding.readingsCount })}</p>
                <p style={s.readingsQ}>{understanding.readingsQuestion}</p>
              </div>
            )}
            {understanding.sources.length > 0 && <p style={s.understandSources}>{L('understandSources', { list: understanding.sources.join(', ') })}</p>}
            <button type="button" style={s.understandBtn} onClick={() => setChapterStudyOpen(true)}>
              <span>{L('understandOpen')}</span>
              <AppIcon name="ChevronRight" size={15} strokeWidth={2.4} color="var(--bento-accent)" />
            </button>
          </div>
        )}

        {/* Guarde esta (areia). */}
        {anchorVerse && (
          <div style={s.sandCard}>
            <p style={s.sandLabel}>{L('anchorLabel')}</p>
            <p style={s.anchorText}>&ldquo;{anchorVerse.text}&rdquo;</p>
            <div style={{ display: 'flex', gap: 8 }}>
              <button style={s.sandBtn} onClick={handleSaveAnchor} disabled={marking || savedAnchor}>{L(savedAnchor ? 'savedToLibrary' : 'saveToLibrary')}</button>
              <button style={s.sandBtn} onClick={handleShareAnchor} disabled={sharingAnchor}>{L('shareAction')}</button>
            </div>
            {markError === 'anchor' && <p role="alert" style={s.markError}>{L('actionError')}</p>}
          </div>
        )}

        {/* A pergunta do dia N (branco). */}
        <div style={s.card}>
          <p style={s.questionLabel}>{L('questionLabel', { n: dayIndex + 1 })}</p>
          <p style={s.questionText}>{generating ? '' : question}</p>
          <div style={{ position: 'relative' }}>
            <textarea
              style={s.answerInput}
              value={answer}
              onChange={e => { setAnswer(e.target.value); setConfirmSkip(false) }}
              placeholder={L('answerPlaceholder')}
              rows={4}
            />
            {canDictate && (
              <button type="button" style={{ ...s.dictateBtn, ...(listening ? s.dictateBtnOn : {}) }} onClick={toggleDictation} aria-label={L('dictateAction')}>
                <AppIcon name="AudioLines" size={15} color={listening ? 'var(--bento-ink)' : 'var(--bento-t3)'} />
              </button>
            )}
          </div>
          <p style={s.privacyNote}>{L('privacyNote')}</p>
        </div>

        {confirmSkip && <p style={s.skipHint}>{L('skipHint')}</p>}
        {actionError && <p role="alert" style={s.skipHint}>{actionError}</p>}
      </div>

      <div style={s.footer}>
        <button style={{ ...s.completeBtn, opacity: completing ? .6 : 1 }} onClick={handleComplete} disabled={completing}>
          {L(confirmSkip ? 'completeSkipBtn' : 'completeBtn', { n: dayIndex + 1 })}
        </button>
        <button style={s.laterBtn} onClick={handleSaveForLater} disabled={savingForLater}>{L('saveForLaterBtn')}</button>
      </div>

      {heldVerse && (
        <div className="folha-veu" style={s.verseSheetBackdrop} onClick={() => setHeldVerse(null)}>
          <div className="folha-painel" style={s.verseSheet} onClick={e => e.stopPropagation()}>
            <div style={s.verseSheetHandleWrap}><div className="folha-alca" style={s.verseSheetHandle} /></div>
            <p style={s.verseSheetTitle}>{bookName} {heldVerse.chapter}:{heldVerse.verse}</p>
            <div style={s.verseSheetColorRow}>
              {HIGHLIGHT_COLORS.map((c, i) => (
                <button key={c.id} type="button" style={{ ...s.verseSheetColorSwatch, background: c.swatch, ...(highlightAt(heldVerse.chapter, heldVerse.verse)?.color === c.id ? s.verseSheetColorOn : null) }} disabled={marking} aria-pressed={highlightAt(heldVerse.chapter, heldVerse.verse)?.color === c.id} onClick={() => handleMarkHeldVerse(c.id)} aria-label={t('reading.verseColorPosition', { n: i + 1 }, lang)} />
              ))}
            </div>
            {markError === 'verse' && <p role="alert" style={s.markError}>{L('actionError')}</p>}
            <div style={{ display: 'flex', gap: 8 }}>
              <button style={s.verseSheetActionBtn} onClick={handleCopyHeldVerse}>{copiedVerse ? L('copied') : L('copyAction')}</button>
              <button style={s.verseSheetActionBtn} onClick={handleShareHeldVerse}>{L('shareAction')}</button>
            </div>
            {bookIndex >= 0 && (
              <button style={{ ...s.verseSheetActionBtn, width: '100%', flex: 'none', marginTop: 8 }} onClick={() => { setOriginalVerse({ chapter: heldVerse.chapter, verse: heldVerse.verse }); setHeldVerse(null) }}>
                {L(isHebrew ? 'seeOriginalHebrew' : 'seeOriginalGreek')}
              </button>
            )}
          </div>
        </div>
      )}

      {originalVerse && (
        <OriginalWordsSheet
          lang={lang} book={day.book} chapter={originalVerse.chapter} verses={[originalVerse.verse]}
          versionId={getSelectedVersionId(lang)}
          onClose={() => setOriginalVerse(null)}
          onReadChapter={ref => { const t = passageReadTarget(ref); if (!t) return; setOriginalVerse(null); onOpenBiblePassage?.(t.book, t.chapter, t.verse) }}
        />
      )}
      {chapterStudyOpen && (
        <ChapterStudySheet countsAsStudied
          lang={lang} book={day.book} chStart={day.chStart} chEnd={day.chEnd}
          versionId={getSelectedVersionId(lang)}
          onClose={() => setChapterStudyOpen(false)}
          onReadChapter={ref => { const t = passageReadTarget(ref); if (!t) return; setChapterStudyOpen(false); onOpenBiblePassage?.(t.book, t.chapter, t.verse) }}
        />
      )}
    </div>
  )
}

// A marca do versículo: o fundo na cor escolhida e, com nota, o mesmo
// sublinhado da leitura (verseAnnotatedUnderline em ReadingBlockView.jsx).
function verseMark(highlight) {
  if (!highlight) return null
  return { background: highlightColorBg(highlight.color), ...(highlight.text ? s.verseWithNote : null) }
}

const s = {
  screen: { height: '100%', display: 'flex', flexDirection: 'column', background: 'var(--bento-bg)' },
  header: { flexShrink: 0, display: 'flex', alignItems: 'center', gap: 12, padding: '20px 20px 0' },
  backBtn: { width: 44, height: 44, flexShrink: 0, borderRadius: 14, border: 'none', background: 'var(--bento-card)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
  headerTitle: { fontFamily: FONT, fontSize: 15, fontWeight: 800, letterSpacing: '-.4px', color: 'var(--bento-ink)', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  headerSub: { fontFamily: FONT, fontSize: 11, fontWeight: 500, color: 'var(--bento-t3)', margin: '3px 0 0' },
  timeChip: { flexShrink: 0, display: 'flex', alignItems: 'center', gap: 6, height: 30, padding: '0 12px', borderRadius: 99, background: 'var(--bento-card)', fontFamily: FONT, fontSize: 12, fontWeight: 800, color: 'var(--bento-ink)' },
  timeDot: { width: 6, height: 6, borderRadius: '50%', background: 'var(--bento-accent)' },

  trackRow: { flexShrink: 0, display: 'flex', gap: 4, padding: '12px 20px 0' },
  trackBar: { flex: 1, height: 5, borderRadius: 3 },

  body: { flex: 1, overflowY: 'auto', WebkitOverflowScrolling: 'touch', padding: '14px 20px', display: 'flex', flexDirection: 'column', gap: 12 },

  card: { borderRadius: 24, background: 'var(--bento-card)', padding: '18px 20px' },
  cardHeadRow: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  cardLabel: { fontFamily: FONT, fontSize: 10.5, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--bento-t4)', margin: 0 },
  openBibleLink: { fontFamily: FONT, fontSize: 12, fontWeight: 800, color: 'var(--bento-accent)', background: 'none', border: 'none', cursor: 'pointer', padding: 0 },
  passageTitle: { fontFamily: FONT, fontSize: 18, fontWeight: 800, letterSpacing: '-.4px', color: 'var(--bento-ink)', margin: '0 0 12px' },
  loadingText: { fontFamily: FONT, fontSize: 12.5, fontWeight: 500, color: 'var(--bento-t4)', margin: 0 },
  // Mesmo estilo do texto livre da Bíblia (bibleTextBody, ReadingBlockView
  // .jsx) — pedido dela, 2026-09-09.
  passageText: { fontFamily: FONT, fontWeight: 500, fontSize: 16.5, lineHeight: 1.72, color: 'var(--bento-ink)', margin: '0 0 12px', textWrap: 'pretty' },
  verseSpan: { borderRadius: 4 },
  verseWithNote: { textDecorationLine: 'underline', textDecorationColor: 'rgba(0,0,0,.38)', textDecorationThickness: 1.5, textUnderlineOffset: 3 },
  markError: { fontFamily: FONT, fontSize: 12, fontWeight: 600, lineHeight: 1.4, color: 'var(--bento-accent)', margin: '10px 0' },
  verseSpanHeld: { background: 'rgba(240,102,43,.16)' },
  // Mesmo estilo de bibleTextVerseNum (ReadingBlockView.jsx) — laranja,
  // não mais cinza (pedido dela, 2026-09-09).
  verseNum: { fontFamily: FONT, fontSize: 10.5, fontWeight: 800, color: 'var(--bento-accent)', verticalAlign: 'super', marginRight: 2 },

  darkCard: { borderRadius: 24, background: 'var(--bento-ink)', padding: '18px 20px' },
  darkLabelRow: { display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 },
  diamond: { width: 10, height: 10, background: 'var(--bento-accent)', transform: 'rotate(45deg)', borderRadius: 2, flexShrink: 0 },
  darkLabel: { fontFamily: FONT, fontSize: 10.5, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--bento-accent)', margin: 0 },
  teachingLoading: { fontFamily: FONT, fontSize: 12.5, fontWeight: 500, color: 'rgba(255,255,255,.5)', margin: 0 },
  retryBtn: { marginTop: 12, height: 36, padding: '0 16px', borderRadius: 12, border: 'none', background: 'var(--bento-accent)', fontFamily: FONT, fontSize: 12.5, fontWeight: 800, color: 'var(--bento-ink)', cursor: 'pointer' },
  teachingPara: { fontFamily: READING_FONT, fontWeight: 400, fontSize: 14.5, lineHeight: 1.65, color: 'rgba(255,255,255,.82)', margin: '0 0 12px' },

  wordHead: { display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap', margin: '10px 0 4px' },
  wordLemma: { fontFamily: "'Times New Roman', Georgia, serif", fontSize: 30, fontWeight: 500, color: 'var(--bento-ink)' },
  wordTranslit: { fontFamily: FONT, fontSize: 15, fontWeight: 700, fontStyle: 'italic', color: 'var(--bento-accent)' },
  wordGloss: { fontFamily: FONT, fontSize: 15, fontWeight: 800, color: 'var(--bento-ink)', margin: '0 0 6px' },
  wordText: { fontFamily: FONT, fontSize: 14, fontWeight: 500, lineHeight: 1.55, color: 'var(--bento-t2)', margin: '0 0 8px' },
  wordWhy: { fontFamily: FONT, fontSize: 14, fontWeight: 500, lineHeight: 1.55, color: 'var(--bento-ink)', margin: '0 0 10px', paddingLeft: 12, borderLeft: '3px solid var(--bento-accent)' },
  wordFoot: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' },
  wordMeta: { fontFamily: FONT, fontSize: 12, fontWeight: 600, color: 'var(--bento-t4)' },
  linkBtn: { border: 'none', background: 'none', padding: 0, fontFamily: FONT, fontSize: 13, fontWeight: 800, color: 'var(--bento-accent)', cursor: 'pointer' },
  sourcesLine: { fontFamily: FONT, fontSize: 11.5, fontWeight: 600, lineHeight: 1.5, color: 'rgba(255,255,255,.5)', margin: '4px 0 0' },
  understandText: { fontFamily: FONT, fontSize: 14, fontWeight: 500, lineHeight: 1.6, color: 'var(--bento-ink)', margin: '10px 0 12px' },
  readingsBox: { borderRadius: 16, background: 'var(--bento-bg)', padding: '12px 14px', margin: '0 0 12px' },
  readingsLabel: { fontFamily: FONT, fontSize: 10, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--bento-accent)', margin: '0 0 4px' },
  readingsQ: { fontFamily: FONT, fontSize: 14, fontWeight: 700, lineHeight: 1.45, color: 'var(--bento-ink)', margin: 0 },
  understandSources: { fontFamily: FONT, fontSize: 11.5, fontWeight: 600, lineHeight: 1.5, color: 'var(--bento-t4)', margin: '0 0 10px' },
  understandBtn: { display: 'flex', alignItems: 'center', gap: 4, border: 'none', background: 'none', padding: 0, fontFamily: FONT, fontSize: 13.5, fontWeight: 800, color: 'var(--bento-accent)', cursor: 'pointer' },
  sandCard: { borderRadius: 24, background: 'var(--bento-sand)', padding: '18px 20px' },
  sandLabel: { fontFamily: FONT, fontSize: 10.5, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--bento-sand-label)', margin: '0 0 10px' },
  anchorText: { fontFamily: READING_FONT, fontStyle: 'italic', fontSize: 15.5, lineHeight: 1.5, color: 'var(--bento-sand-ink-strong)', margin: '0 0 16px' },
  sandBtn: { flex: 1, height: 42, borderRadius: 14, border: 'none', background: 'var(--bento-sand-icon)', fontFamily: FONT, fontSize: 12.5, fontWeight: 800, color: '#fff', cursor: 'pointer' },

  questionLabel: { fontFamily: FONT, fontSize: 11, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--bento-accent)', margin: '0 0 8px' },
  questionText: { fontFamily: FONT, fontSize: 17, fontWeight: 700, lineHeight: 1.3, color: 'var(--bento-ink)', margin: '0 0 14px', minHeight: 22 },
  // #F5F1EC — token "campo claro" do HANDOFF-41 (§Tokens), literal (não
  // existe como --bento-* nomeado; mesmo valor exato pedido pro campo de
  // resposta de 41d).
  answerInput: { width: '100%', border: 'none', outline: 'none', background: '#F5F1EC', borderRadius: 16, padding: '14px 50px 14px 16px', fontFamily: FONT, fontSize: 14.5, fontWeight: 500, lineHeight: 1.5, color: 'var(--bento-ink)', resize: 'none', minHeight: 100, boxSizing: 'border-box' },
  dictateBtn: { position: 'absolute', right: 10, bottom: 10, width: 34, height: 34, borderRadius: 12, border: 'none', background: 'rgba(0,0,0,.06)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
  dictateBtnOn: { background: 'var(--bento-accent)' },
  privacyNote: { fontFamily: FONT, fontSize: 11, fontWeight: 500, color: 'var(--bento-t4)', margin: '10px 0 0' },

  skipHint: { fontFamily: FONT, fontSize: 12, fontWeight: 600, color: 'var(--bento-accent)', textAlign: 'center', margin: 0 },

  footer: { flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 8, padding: '10px 20px calc(20px + var(--safe-bottom))' },
  completeBtn: { height: 54, borderRadius: 18, border: 'none', background: 'var(--bento-accent)', fontFamily: FONT, fontSize: 15, fontWeight: 800, color: 'var(--bento-ink)', cursor: 'pointer' },
  laterBtn: { height: 48, borderRadius: 16, border: 'none', background: 'rgba(255,255,255,.6)', fontFamily: FONT, fontSize: 13, fontWeight: 700, color: 'var(--bento-t3)', cursor: 'pointer' },

  verseSheetBackdrop: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,.4)', zIndex: 50, display: 'flex', alignItems: 'flex-end' },
  verseSheet: { width: '100%', background: 'var(--bento-bg)', borderRadius: '24px 24px 0 0', padding: '10px 20px calc(20px + var(--safe-bottom))', display: 'flex', flexDirection: 'column', gap: 14 },
  verseSheetHandleWrap: { display: 'flex', justifyContent: 'center', padding: '4px 0' },
  verseSheetHandle: { width: 36, height: 4, borderRadius: 2, background: 'var(--bento-line)' },
  verseSheetTitle: { fontFamily: FONT, fontSize: 14, fontWeight: 800, color: 'var(--bento-ink)', margin: 0, textAlign: 'center' },
  verseSheetColorRow: { display: 'flex', justifyContent: 'center', gap: 12 },
  verseSheetColorSwatch: { width: 34, height: 34, borderRadius: '50%', border: '2px solid rgba(0,0,0,.06)', cursor: 'pointer' },
  verseSheetColorOn: { border: '2px solid var(--bento-ink)' },
  verseSheetActionBtn: { flex: 1, height: 44, borderRadius: 14, border: 'none', background: 'var(--bento-card)', fontFamily: FONT, fontSize: 12.5, fontWeight: 700, color: 'var(--bento-ink)', cursor: 'pointer' },
}
