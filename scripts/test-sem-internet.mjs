// Abrir o app sem internet: a tela "Sem conexão" oferece ler a Bíblia
// guardada no aparelho, sem marcar progresso, e os textos não prometem o
// que só funciona com conexão.
// node scripts/test-sem-internet.mjs
import { readFileSync, existsSync } from 'node:fs'
import { STRINGS } from '../src/i18n/translations.js'
import { orderedBibleBlocks } from '../src/utils/progress.js'
import { VERSES_PER_CHAPTER } from '../src/data/versiculosPorCapitulo.js'
import { ALL_BIBLE_VERSIONS } from '../src/data/bibleVersions.js'
import { bookKeyForVersion } from '../src/bible-text/versionChoice.js'
import { slugify } from '../src/utils/slugify.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : `\n    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`}`)
}
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')

const livros = orderedBibleBlocks('ot_first').flatMap(b => b.books)
check('os 66 livros, com os capítulos de cada um', [livros.length, livros.filter(b => !VERSES_PER_CHAPTER[b]?.length)], [66, []])
check('o texto de cada livro vai dentro do app', ALL_BIBLE_VERSIONS.flatMap(v => livros.filter(b => !existsSync(new URL(`../public/bible-text/${v.folder}/${slugify(bookKeyForVersion(v.id, b))}.json`, import.meta.url)))), [])

const tela = ler('src/screens/OfflineScreen.jsx')
const leitor = ler('src/screens/OfflineBible.jsx')
check('"Sem conexão" tem tentar de novo e ler a Bíblia', [/onClick=\{\(\) => \{ setRetrying\(true\); onRetry\(\) \}\}/.test(tela), /onClick=\{\(\) => setReading\(true\)\}>\{L\('readBible'\)\}/.test(tela)], [true, true])
check('a internet volta: recarrega sozinho, menos com a pessoa lendo', [/if \(readingRef\.current\) setBackOnline\(true\); else onRetryRef\.current\(\)/.test(tela), /addEventListener\('online'[\s\S]{0,60}location\.reload/.test(ler('src/App.jsx'))], [true, false])
check('a leitura sem internet não grava nada', /markKeys|completedSet|progressStore|supabase|localStorage/.test(leitor), false)
check('mostra o aviso de direitos da versão e avisa quando falta o livro', [/version\.attribution/.test(leitor), /L\('bookUnavailable'\)/.test(leitor)], [true, true])
const usadas = [...(tela + leitor).matchAll(/L\((?:\w+ \? )?'(\w+)'(?: : '(\w+)')?\)/g)].flatMap(m => [m[1], m[2]]).filter(Boolean)
check('textos nos dois idiomas', ['pt', 'en'].map(l => usadas.filter(k => !STRINGS[l].offline[k])), [[], []])
check('Assistente: o aviso não promete áudio baixado nem notas sem internet', ['pt', 'en'].map(l => /baixado|funcionam igual|downloaded|work the same/.test(STRINGS[l].aiSettings.offlineNote)), [false, false])

console.log(failures ? `\n${failures} falha(s).` : '\nTudo certo.')
process.exit(failures ? 1 : 0)
