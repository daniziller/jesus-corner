// O áudio do capítulo na tela de leitura (item R9): quando o mini-player
// aparece, o que a linha das Ferramentas faz e o que acontece ao trocar
// de capítulo — e, no código, que o áudio não mora mais dentro da folha.
// node scripts/test-audio-capitulo.mjs
import { readFileSync } from 'node:fs'
import { miniPlayerVisible, audioShortcutStarts, chapterChangeAction } from '../src/audio/bibleAudioMath.js'
import { STRINGS } from '../src/i18n/translations.js'

let failures = 0
function check(label, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}`)
  if (!ok) console.log(`    esperado: ${JSON.stringify(want)}\n    recebido: ${JSON.stringify(got)}`)
}

const estados = ['idle', 'loading', 'playing', 'paused', 'done', 'error']
check('o mini-player aparece carregando, tocando, pausado ou com erro; parado e no fim, some',
  estados.filter(miniPlayerVisible), ['loading', 'playing', 'paused', 'error'])
check('a linha das Ferramentas começa a tocar só se o áudio está parado, no fim ou com erro',
  estados.filter(audioShortcutStarts), ['idle', 'done', 'error'])
check('trocar de capítulo: tocando segue no novo; pausado/fim/erro para; parado, nada',
  estados.map(chapterChangeAction), ['none', 'restart', 'restart', 'stop', 'stop', 'stop'])

const ler = f => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8')
const leitura = ler('screens/ReadingBlockView.jsx')
const player = ler('components/BibleAudioPlayer.jsx')
const rodape = ler('components/biblia/LeituraRodape.jsx')
check('o player não é mais o painel (node) da folha de Ferramentas — a linha é um atalho (onPress)',
  [/node: <BibleAudioPlayer/.test(leitura), /key: 'audio'[^\n]*onPress: openChapterAudio/.test(leitura)], [false, true])
check('o estado do áudio mora na tela de leitura (useBibleAudio) e o mini-player vai no rodapé, nas duas leituras',
  [/useBibleAudio\(/.test(leitura), (leitura.match(/above=\{audioMiniPlayer\}/g) ?? []).length], [true, 2])
check('o rodapé tem o espaço do mini-player acima da barra (e a altura medida conta com ele)', /above && <div style=\{s\.above\}>/.test(rodape), true)
check('o mini-player tem tocar/pausar, progresso e fechar (que para o áudio)',
  [/onClick=\{playPause\}/.test(player), /compactFill/.test(player), /onClick=\{stop\}/.test(player)], [true, true, true])
check('sair da leitura (desmontar) para o áudio', /useEffect\(\(\) => \(\) => \{[\s\S]{0,120}stopSpeaking\(\)/.test(player), true)

const chaves = ['listenChapter', 'nowPlaying', 'paused', 'pause', 'play', 'stop', 'toolsSub', 'loading', 'error', 'done']
check('os textos do mini-player existem em português e em inglês', chaves.filter(k => !STRINGS.pt.bibleAudio[k] || !STRINGS.en.bibleAudio[k]), [])

console.log(failures === 0 ? '\nTudo certo.' : `\n${failures} falha(s).`)
if (failures) process.exit(1)
