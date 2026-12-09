// Áudio do capítulo da leitura imersiva (ReadingBlockView) — lê em voz
// alta o capítulo aberto. Toca só o capítulo atual e para no fim.
//
// Duas partes (item R9): useBibleAudio, o estado e os controles, que mora
// na própria tela de leitura — por isso o áudio continua quando a folha de
// Ferramentas fecha (antes o player vivia dentro dela e parava junto) — e
// o mini-player (default), a barra escura fixa logo acima do rodapé, que
// aparece enquanto o áudio toca ou está pausado. A linha "Ouvir o
// capítulo" das Ferramentas virou só um atalho (ver bibleAudioMath.js).
// Sair da leitura desmonta a tela e para o áudio.
//
// Voz: com o app em português, todos ouvem a gravação da Nova Almeida
// Atualizada (src/audio/recordedBible.js). Sem gravação (inglês) ou se ela
// falhar, premiumSpeech — assinante ouve a voz de audiolivro (OpenAI TTS
// via /api/tts, cacheada por trecho); usuário grátis cai na voz do
// aparelho automaticamente (ver src/audio/premiumSpeech.js). O modo "contínuo"
// (emendar no próximo capítulo) saiu: nenhuma tela o usava desde que o
// player foi pra folha de Ferramentas, e o código ficava inalcançável.
import { useState, useEffect, useRef, useCallback } from 'react'
import AppIcon from '../icons/AppIcon'
import { t } from '../i18n'
import { fetchBookText } from '../bible-text/bibleTextStore'
import { getSpeechVersionId } from '../bible-text/bibleVersionSelection'
import {
  speakSequence, stopSpeaking, primeSpeech, splitIntoChunks,
  pauseSpeech, resumeSpeech,
} from '../audio/premiumSpeech'
import { miniPlayerVisible, audioShortcutStarts, chapterChangeAction } from '../audio/bibleAudioMath'
import { recordedAudioFor, chapterIdsFor, playRecordedChapters } from '../audio/recordedBible'

// `enabled`: falso quando a sessão em destaque não tem capítulo pra ler
// (a reflexão de fechamento de livro) — aí o áudio para.
export function useBibleAudio({ session, lang, allowPremiumVoice = true, enabled = true }) {
  const L = (k, vars) => t(`bibleAudio.${k}`, vars, lang)

  // idle | loading | playing | paused | done | error
  const [status, setStatus] = useState('idle')
  const [progress, setProgress] = useState(0)
  // Tocando a gravação (e não a voz sintetizada): mostra o aviso de direitos.
  const [recorded, setRecorded] = useState(false)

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
    setRecorded(false)
  }, [])

  // Limpa o áudio ao desmontar a tela.
  useEffect(() => () => {
    reqIdRef.current++
    ctlRef.current?.stop?.()
    stopSpeaking()
  }, [])

  // A voz sintetizada, do capítulo `fromCh` até o fim da sessão — o caminho
  // em inglês, e o que segue quando a gravação falha no meio.
  const playSpoken = useCallback(async (reqId, fromCh) => {
    let chunks = []
    try {
      // A voz fala no idioma do app: uma versão de outro idioma dá lugar
      // à padrão dele (ver getSpeechVersionId).
      const versionId = getSpeechVersionId(lang)
      const bookKey = lang === 'en' ? (session.bookEn || session.book) : session.book
      const chapters = await fetchBookText(versionId, bookKey)
      if (reqId !== reqIdRef.current) return
      for (let ch = fromCh; ch <= session.chEnd; ch++) {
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

    // O que já foi ouvido da gravação conta na barra.
    const totalChapters = session.chEnd - session.chStart + 1
    const base = (fromCh - session.chStart) / totalChapters
    const total = chunks.length
    // Para a sequência anterior antes de começar outra — trocar de capítulo
    // com o player tocando/carregando deixava duas rodando ao mesmo tempo
    // (varredura 2026-10-25).
    ctlRef.current?.stop?.()
    if (statusRef.current !== 'paused') setStatus('playing')
    const ctl = speakSequence(chunks, {
      lang,
      deviceOnly: !allowPremiumVoice,
      onChunk: i => setProgress(base + (1 - base) * ((i + 1) / total)),
      onDone: () => {
        if (statusRef.current !== 'playing') return
        setProgress(1)
        setStatus('done')
      },
    })
    ctlRef.current = ctl
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.id, lang, bookName, allowPremiumVoice])

  const playCurrent = useCallback(() => {
    const reqId = ++reqIdRef.current
    ctlRef.current?.stop?.()
    ctlRef.current = null
    setStatus('loading')
    setProgress(0)
    setRecorded(false)
    const ids = recordedAudioFor(lang) ? chapterIdsFor(session) : []
    if (ids.length === 0) { playSpoken(reqId, session.chStart); return }
    setRecorded(true)
    ctlRef.current = playRecordedChapters(ids, {
      onChapterStart: () => {
        if (reqId === reqIdRef.current && statusRef.current === 'loading') setStatus('playing')
      },
      onProgress: f => { if (reqId === reqIdRef.current) setProgress(f) },
      onDone: () => {
        if (reqId !== reqIdRef.current) return
        setProgress(1)
        setStatus('done')
      },
      onError: (_err, i) => {
        if (reqId !== reqIdRef.current) return
        setRecorded(false)
        playSpoken(reqId, session.chStart + i)
      },
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.id, lang, playSpoken])

  // Troca de capítulo (session.id): se estava tocando/carregando, recomeça
  // no capítulo novo (chapterChangeAction). Só age se já estava tocando —
  // não dispara no primeiro render.
  useEffect(() => {
    if (!enabled) {
      if (statusRef.current !== 'idle') stopPlayback()
      return
    }
    const action = chapterChangeAction(statusRef.current)
    if (action === 'restart') {
      playCurrent()
    } else if (action === 'stop') {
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
  }, [session.id, enabled])

  function playPause() {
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

  // O atalho da linha "Ouvir o capítulo" das Ferramentas: parado, começa
  // (dentro do toque, por causa do iOS); já ligado, não mexe.
  function startFromShortcut() {
    if (!enabled || !audioShortcutStarts(status)) return
    primeSpeech()
    playCurrent()
  }

  const isBusy = status === 'playing' || status === 'paused' || status === 'loading'
  // Parado, diz só "Ouvir o capítulo" — o capítulo já está no cabeçalho
  // da tela.
  const title = status === 'error' ? L('error')
    : status === 'loading' ? L('loading')
    : status === 'done' ? L('done')
    : status === 'paused' ? L('paused', { ref: chapterRef })
    : isBusy ? L('nowPlaying', { ref: chapterRef })
    : L('listenChapter')

  // Aviso de direitos da gravação, enquanto ela toca.
  const credit = recorded && isBusy ? recordedAudioFor(lang)?.attribution ?? null : null

  return {
    status, progress, title, isBusy, credit,
    visible: enabled && miniPlayerVisible(status),
    playPause, stop: stopPlayback, startFromShortcut,
  }
}

// O mini-player: barra escura fina (leitura imersiva 1b) com tocar/pausar,
// o progresso (por trecho lido) e o X, que para o áudio. Quem posiciona é
// o rodapé da leitura (LeituraRodape, slot `above`), pra nunca cobrir o
// lápis nem o botão de concluir/marcar e pra a rolagem do texto descontar
// a altura dele.
export default function BibleAudioPlayer({ audio, lang }) {
  const L = (k, vars) => t(`bibleAudio.${k}`, vars, lang)
  const { status, progress, title, playPause, stop, credit } = audio
  const playIcon = status === 'playing' ? 'Pause' : status === 'loading' ? 'Hourglass' : 'Play'

  return (
    <div style={styles.compactWrap} role="region" aria-label={L('listenChapter')}>
      <button style={styles.compactPlayBtn} onClick={playPause} aria-label={status === 'playing' ? L('pause') : L('play')}>
        {/* Triângulo preenchido como no quadro (o Lucide é só contorno). */}
        <AppIcon name={playIcon} size={15} color="var(--bento-ink)" fill={playIcon === 'Play' ? 'var(--bento-ink)' : 'none'} />
      </button>
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={styles.compactTitle} aria-live="polite">{title}</p>
        <div style={styles.compactTrack}>
          <div style={{ ...styles.compactFill, width: `${Math.round(progress * 100)}%` }} />
        </div>
        {credit && <p style={styles.compactCredit}>{L('recordedCredit', { credit })}</p>}
      </div>
      <button style={styles.compactStopBtn} onClick={stop} aria-label={L('stop')}>
        <AppIcon name="X" size={13} color="rgba(255,255,255,.7)" />
      </button>
    </div>
  )
}

const styles = {
  // Bloco de áudio da leitura imersiva (reskin Bento, tela 4a). Botão de
  // play em ink sobre laranja sólido (não branco sobre gradiente); sem
  // gradiente em lugar nenhum, como pede o adendo de identidade.
  // Flutua acima do rodapé: a mesma sombra dos botões dele.
  compactWrap: { display: 'flex', alignItems: 'center', gap: 12, background: 'var(--bento-ink)', borderRadius: 22, padding: '12px 14px 12px 12px', boxShadow: '0 6px 18px rgba(0,0,0,.12)' },
  compactPlayBtn: { width: 44, height: 44, flexShrink: 0, borderRadius: 14, border: 'none', background: 'var(--bento-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
  compactTitle: { fontFamily: 'var(--font-bento)', fontSize: 12.5, fontWeight: 700, lineHeight: 1.2, color: 'white', margin: '0 0 6px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
  compactTrack: { height: 4, borderRadius: 99, background: 'rgba(255,255,255,.2)', overflow: 'hidden' },
  compactFill: { height: '100%', borderRadius: 99, background: 'var(--bento-accent)', transition: 'width .4s ease' },
  compactCredit: { fontFamily: 'var(--font-bento)', fontSize: 9.5, fontWeight: 600, lineHeight: 1.2, color: 'rgba(255,255,255,.5)', margin: '5px 0 0', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
  compactStopBtn: { width: 32, height: 32, flexShrink: 0, borderRadius: '50%', border: 'none', background: 'rgba(255,255,255,.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
}
