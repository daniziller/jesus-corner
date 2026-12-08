// Player de áudio da Bíblia — lê em voz alta o capítulo aberto na leitura
// imersiva (ReadingBlockView, item "Ouvir" da folha de Ferramentas). Toca
// só o capítulo atual e para no fim.
//
// Voz: premiumSpeech — assinante ouve a voz de audiolivro (OpenAI TTS via
// /api/tts, cacheada por trecho); usuário grátis cai na voz do aparelho
// automaticamente (ver src/audio/premiumSpeech.js). O modo "contínuo"
// (emendar no próximo capítulo) saiu: nenhuma tela o usava desde que o
// player foi pra folha de Ferramentas, e o código ficava inalcançável.
import { useState, useEffect, useRef, useCallback } from 'react'
import AppIcon from '../icons/AppIcon'
import { t } from '../i18n'
import { fetchBookText } from '../bible-text/bibleTextStore'
import { getSelectedVersionId } from '../bible-text/bibleVersionSelection'
import {
  speakSequence, stopSpeaking, primeSpeech, splitIntoChunks,
  pauseSpeech, resumeSpeech,
} from '../audio/premiumSpeech'

export default function BibleAudioPlayer({ session, lang, allowPremiumVoice = true }) {
  const L = (k, vars) => t(`bibleAudio.${k}`, vars, lang)

  // idle | loading | playing | paused | done | error
  const [status, setStatus] = useState('idle')
  const [progress, setProgress] = useState(0)

  const ctlRef = useRef(null)
  const statusRef = useRef('idle')
  // Pedido de reprodução em curso: parar ou desmontar incrementa, e um
  // playCurrent que voltou do fetchBookText com o número velho desiste —
  // senão a fala começava depois de o player sumir e ninguém conseguia
  // pará-la.
  const reqIdRef = useRef(0)
  statusRef.current = status

  const bookName = lang === 'en' ? (session.bookEn || session.book) : session.book
  const chapterRef = session.chStart === session.chEnd
    ? `${bookName} ${session.chStart}`
    : `${bookName} ${session.chStart}–${session.chEnd}`

  const stopPlayback = useCallback(() => {
    reqIdRef.current++
    ctlRef.current?.stop?.()
    ctlRef.current = null
    stopSpeaking()
    setStatus('idle')
    setProgress(0)
  }, [])

  // Limpa o áudio ao desmontar a tela.
  useEffect(() => () => {
    reqIdRef.current++
    ctlRef.current?.stop?.()
    stopSpeaking()
  }, [])

  const playCurrent = useCallback(async () => {
    const reqId = ++reqIdRef.current
    setStatus('loading')
    setProgress(0)
    let chunks = []
    try {
      const versionId = getSelectedVersionId(lang)
      const bookKey = lang === 'en' ? (session.bookEn || session.book) : session.book
      const chapters = await fetchBookText(versionId, bookKey)
      if (reqId !== reqIdRef.current) return
      for (let ch = session.chStart; ch <= session.chEnd; ch++) {
        const verses = chapters?.[String(ch)]?.verses ?? {}
        chunks.push(L('chapterLabel', { book: bookName, n: ch }))
        for (const vn of Object.keys(verses).map(Number).sort((a, b) => a - b)) {
          for (const c of splitIntoChunks(verses[String(vn)])) chunks.push(c)
        }
      }
    } catch {
      if (reqId !== reqIdRef.current) return
      setStatus('error')
      return
    }
    if (chunks.length === 0) { setStatus('error'); return }

    const total = chunks.length
    // Para a sequência anterior antes de começar outra — trocar de capítulo
    // com o player tocando/carregando deixava duas rodando ao mesmo tempo
    // (varredura 2026-10-25).
    ctlRef.current?.stop?.()
    setStatus('playing')
    const ctl = speakSequence(chunks, {
      lang,
      deviceOnly: !allowPremiumVoice,
      onChunk: i => setProgress((i + 1) / total),
      onDone: () => {
        if (statusRef.current !== 'playing') return
        setProgress(1)
        setStatus('done')
      },
    })
    ctlRef.current = ctl
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.id, lang, bookName, allowPremiumVoice])

  // Troca de capítulo (session.id): se estava tocando/carregando, recomeça
  // no capítulo novo. Só age se já estava tocando — não dispara no primeiro
  // render.
  useEffect(() => {
    if (statusRef.current === 'playing' || statusRef.current === 'loading') {
      playCurrent()
    } else if (statusRef.current !== 'idle') {
      // Bug real (varredura geral, 2026-09-19): session.id também muda
      // numa navegação MANUAL (trocar de capítulo direto pelo seletor) —
      // sem este ramo, um player
      // pausado/parado/com erro no capítulo ANTERIOR continuava
      // mostrando esse estado (barra de progresso, "retomar") como se
      // fosse do capítulo NOVO. Tocar "retomar" nesse caso resumia o
      // áudio ERRADO — ainda carregado no elemento <audio> compartilhado
      // do capítulo anterior — sob o cabeçalho do capítulo certo. Volta
      // pro estado neutro; a pessoa toca Play de novo, do zero, no
      // capítulo certo.
      stopPlayback()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.id])

  function handlePlayPause() {
    if (status === 'playing') {
      pauseSpeech()
      setStatus('paused')
      return
    }
    if (status === 'paused') {
      resumeSpeech()
      setStatus('playing')
      return
    }
    // Bug real (varredura geral, 2026-09-19): sem este `return`, tocar
    // duas vezes rápido (ou trocar de capítulo durante a janela de
    // carregamento) caía direto no `playCurrent()` de baixo mesmo com
    // 'loading' já em andamento — dois `speakSequence` concorrentes
    // contra o mesmo elemento de áudio, um dos dois ficava preso e
    // Pausar/Parar não silenciava tudo.
    if (status === 'loading') return
    // idle | done | error
    primeSpeech() // destrava o áudio no iOS (precisa ser dentro do gesto)
    playCurrent()
  }

  const isBusy = status === 'playing' || status === 'paused' || status === 'loading'
  const playIcon = status === 'playing' ? 'Pause' : status === 'loading' ? 'Hourglass' : 'Play'

  // Quadro 4a: parado, diz só "Ouvir o capítulo" — o capítulo já está no
  // cabeçalho da tela.
  const titleText = status === 'error' ? L('error')
    : status === 'loading' ? L('loading')
    : status === 'done' ? L('done')
    : isBusy ? L('nowPlaying', { ref: chapterRef })
    : L('listenChapter')

  // Barra escura fina (leitura imersiva 1b), um clique só.
  return (
    <div style={styles.compactWrap}>
      <button style={styles.compactPlayBtn} onClick={handlePlayPause} aria-label={L('play')}>
        {/* Triângulo preenchido como no quadro (o Lucide é só contorno). */}
        <AppIcon name={playIcon} size={15} color="var(--bento-ink)" fill={playIcon === 'Play' ? 'var(--bento-ink)' : 'none'} />
      </button>
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={styles.compactTitle}>{titleText}</p>
        <div style={styles.compactTrack}>
          <div style={{ ...styles.compactFill, width: `${Math.round(progress * 100)}%` }} />
        </div>
      </div>
      {isBusy && (
        <button style={styles.compactStopBtn} onClick={stopPlayback} aria-label={L('stop')}>
          <AppIcon name="X" size={13} color="rgba(255,255,255,.7)" />
        </button>
      )}
    </div>
  )
}

const styles = {
  // Bloco de áudio da leitura imersiva (reskin Bento, tela 4a). Botão de
  // play em ink sobre laranja sólido (não branco sobre gradiente); sem
  // gradiente em lugar nenhum, como pede o adendo de identidade.
  compactWrap: { display: 'flex', alignItems: 'center', gap: 12, background: 'var(--bento-ink)', borderRadius: 22, padding: '14px 16px' },
  compactPlayBtn: { width: 44, height: 44, flexShrink: 0, borderRadius: 14, border: 'none', background: 'var(--bento-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
  compactTitle: { fontFamily: 'var(--font-bento)', fontSize: 12.5, fontWeight: 700, lineHeight: 1.2, color: 'white', margin: '0 0 6px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
  compactTrack: { height: 4, borderRadius: 99, background: 'rgba(255,255,255,.2)', overflow: 'hidden' },
  compactFill: { height: '100%', borderRadius: 99, background: 'var(--bento-accent)', transition: 'width .4s ease' },
  compactStopBtn: { width: 26, height: 26, flexShrink: 0, borderRadius: '50%', border: 'none', background: 'rgba(255,255,255,.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
}
