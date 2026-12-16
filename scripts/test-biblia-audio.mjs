// Bíblia em áudio: a parte pura (capítulo seguinte/anterior, velocidade,
// timer, tempo, onde parou) e, no código, as regras dela — só português,
// só Premium, segue até a pessoa parar, ouvir não marca como lido.
// node scripts/test-biblia-audio.mjs
import { readFileSync } from 'node:fs'
import {
  LISTEN_RATES, nextRate, rateLabel, SLEEP_OPTIONS, nextSleep, chaptersOf, nextChapterOf, prevChapterOf,
  chapterAudioId, seekTarget, formatClock, parseLastListen, listenProgress,
} from '../src/audio/escutaMath.js'
import { STRINGS } from '../src/i18n/translations.js'

let failures = 0
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  if (!ok) failures++
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${ok ? '' : `\n     got:  ${JSON.stringify(got)}\n     want: ${JSON.stringify(want)}`}`)
}
const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

// Capítulos: segue no livro, passa pro próximo livro, para no fim da Bíblia.
check('capítulos por livro', [chaptersOf('Gênesis'), chaptersOf('Salmos'), chaptersOf('Judas'), chaptersOf('Livro X')], [50, 150, 1, 0])
check('próximo: no livro, virando o livro, depois do Apocalipse', [nextChapterOf('Gênesis', 42), nextChapterOf('Gênesis', 50), nextChapterOf('Malaquias', 4), nextChapterOf('Apocalipse', 22), nextChapterOf('Livro X', 1)],
  [{ book: 'Gênesis', chapter: 43 }, { book: 'Êxodo', chapter: 1 }, { book: 'Mateus', chapter: 1 }, null, null])
check('anterior: no livro, voltando o livro, antes de Gênesis 1', [prevChapterOf('Êxodo', 2), prevChapterOf('Êxodo', 1), prevChapterOf('Gênesis', 1)],
  [{ book: 'Êxodo', chapter: 1 }, { book: 'Gênesis', chapter: 50 }, null])
check('id da API.Bible', [chapterAudioId('Gênesis', 42), chapterAudioId('1 João', 3), chapterAudioId('Gênesis', 51), chapterAudioId('Livro X', 1)], ['GEN.42', '1JN.3', null, null])

// Controles.
check('velocidade: 1 → 1,25 → 1,5 → 2 → 0,75 → 1', LISTEN_RATES.map(r => nextRate(r)), [1.25, 1.5, 2, 0.75, 1])
check('rótulo da velocidade', [rateLabel(1.25, 'pt'), rateLabel(1.25, 'en'), rateLabel(1)], ['1,25×', '1.25×', '1×'])
check('timer: desligado → 15 → 30 → 60 → fim do capítulo → desligado', SLEEP_OPTIONS.map(nextSleep), [15, 30, 60, 'chapter', 'off'])
check('±15 s sem passar das pontas', [seekTarget(10, -15, 300), seekTarget(290, 15, 300), seekTarget(100, 15, NaN)], [0, 300, 115])
check('tempo', [formatClock(0), formatClock(192), formatClock(725), formatClock(3723), formatClock(NaN)], ['0:00', '3:12', '12:05', '1:02:03', '--:--'])
check('progresso', [listenProgress(30, 120), listenProgress(30, null), listenProgress(500, 120)], [0.25, 0, 1])

// Onde parou.
check('onde parou: válido', parseLastListen(JSON.stringify({ book: 'Gênesis', chapter: 42, time: 192.7, duration: 400 })), { book: 'Gênesis', chapter: 42, time: 192, duration: 400 })
check('onde parou: no finzinho volta pro começo', parseLastListen({ book: 'Gênesis', chapter: 42, time: 398, duration: 400 }).time, 0)
check('onde parou: inválido', [parseLastListen('{x'), parseLastListen({ book: 'Livro X', chapter: 1 }), parseLastListen({ book: 'Gênesis', chapter: 99 }), parseLastListen(null)], [null, null, null, null])

// Regras no código.
const provider = read('src/audio/BibleListenProvider.jsx')
check('só português: disponível só com a gravação do idioma', /const available = !!recordedAudioFor\(lang\)/.test(provider), true)
check('só Premium', /const allowed = available && !!hasPremium/.test(provider) && /if \(!allowed\) return/.test(provider), true)
check('segue para o próximo capítulo ao terminar', /a\.onended = \(\) => \{[\s\S]{0,700}const n = nextChapterOf\(book, chapter\)\s*\n\s*if \(n\) load\(n\.book, n\.chapter\)/.test(provider), true)
check('timer "fim do capítulo" para no fim', /sleepRef\.current === 'chapter'/.test(provider), true)
check('ouvir não marca capítulo como lido', /markChapter|onToggleChapter|logChaptersRead/.test(provider), false)
check('botões do fone e da tela de bloqueio', ["'play'", "'pause'", "'nexttrack'", "'previoustrack'", "'seekbackward'", "'seekforward'"].every(a => provider.includes(a)), true)
check('lembra onde parou', /jc_listen_last/.test(provider), true)

const raiz = read('src/components/biblia/BibliaRaiz.jsx')
check('Bíblia: chave Ler | Ouvir só com o áudio disponível', /listen\.available && \(\s*<div style=\{wide \? s\.modesWide : s\.modes\}/.test(raiz), true)
check('Bíblia: sem Premium, cadeado e a pastilha leva à assinatura', /<PremiumLockCard/.test(raiz) && /if \(!listen\.allowed\) return onNavigate\?\.\('upgrade'\)/.test(raiz), true)
check('Bíblia: a pastilha abre a folha de capítulos no modo Ouvir', /<EscutaCapitulosSheet/.test(raiz), true)

const leitura = read('src/screens/ReadingBlockView.jsx')
check('leitura: fone no topo e linha das Ferramentas no mesmo player', /listen=\{topListen\}/.test(leitura) && /key: 'audio'[^\n]*listenHere\(\)/.test(leitura), true)
check('leitura: o player antigo saiu', /useBibleAudio|BibleAudioPlayer/.test(leitura), false)
check('leitura: mini-player no rodapé, nas duas leituras', (leitura.match(/above=\{audioMiniPlayer\}/g) ?? []).length, 2)
check('topo da leitura desenha o fone', /listen && \(/.test(read('src/components/biblia/LeituraTopo.jsx')), true)
check('mãos-livres para o player ao começar', /function handleStart\(\) \{\s*listen\.stop\(\)/.test(read('src/screens/HandsFreeScreen.jsx')), true)
check('App monta o player uma vez', /<BibleListenProvider lang=\{session\.lang\} hasPremium=\{hasPremium\}>/.test(read('src/App.jsx')) && /<EscutaGlobal /.test(read('src/App.jsx')), true)

const keys = Object.keys(STRINGS.pt.escuta)
check('textos nas duas línguas', keys.filter(k => !(k in STRINGS.en.escuta)), [])

console.log(failures ? `\n${failures} falha(s)` : '\nTudo certo')
process.exit(failures ? 1 : 0)
