// A linha "Ordem de leitura" do Perfil diz a ordem de verdade: antes dizia
// "Ordem tradicional" para quem lia na ordem cronológica, na própria ordem
// ou com o grupo (src/screens/profileReadingOrderMath.js).
// node scripts/test-ordem-leitura-perfil.mjs
import { readFileSync } from 'node:fs'
import { profileReadingOrder } from '../src/screens/profileReadingOrderMath.js'
import { tr } from '../src/i18n/tr.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : `\n    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`}`)
}
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')

const linha = estado => { const r = profileReadingOrder(estado); return [r.labelKey.split('.')[1], r.picker] }
check('ordem da Bíblia: escolhe entre os testamentos', [linha({}), linha({ readingOrder: 'nt_first' }), linha({ hasPremium: true })], [['readingOrderSubOt', true], ['readingOrderSubNt', true], ['readingOrderSubOt', true]])
check('Premium em outra ordem: diz qual é e leva para onde se troca', ['chronological', 'custom', 'free'].map(orderMode => linha({ hasPremium: true, orderMode, readingOrder: 'nt_first' })), [['readingOrderSubChronological', false], ['readingOrderSubCustom', false], ['readingOrderSubFree', false]])
check('lendo com o grupo, a ordem é a da meta', linha({ hasPremium: true, groupReading: { groupId: 'g' }, orderMode: 'custom' }), ['readingOrderSubGroup', false])
check('sem Premium, a escolha guardada não vale: volta a ordem da Bíblia', [linha({ orderMode: 'chronological' }), linha({ orderMode: 'custom', groupReading: { groupId: 'g' } })], [['readingOrderSubOt', true], ['readingOrderSubOt', true]])

const estados = [{}, { readingOrder: 'nt_first' }, { hasPremium: true, orderMode: 'chronological' }, { hasPremium: true, orderMode: 'custom' }, { hasPremium: true, orderMode: 'free' }, { hasPremium: true, groupReading: {} }]
check('todo texto existe nos dois idiomas', estados.flatMap(e => ['pt', 'en'].map(l => tr(l, profileReadingOrder(e).labelKey))).filter(x => x.startsWith('profile.')), [])
for (const tela of ['ProfileSheet', 'ProfileScreen']) {
  const src = ler(`src/screens/${tela}.jsx`)
  check(`${tela}: usa a regra e mostra a versão da Bíblia em uso`, [/sub=\{t\(readingOrderNow\.labelKey/.test(src), /sub=\{bibleVersionName\(lang\)\}/.test(src), /readingOrderMoreBtn/.test(src)], [true, true, true])
}
const app = ler('src/App.jsx')
check('sem Premium, escolher no Perfil tira o plano da ordem antiga', /function selectReadingOrder\(order\) \{[\s\S]{0,260}if \(!hasPremium && \(bibleOrderMode === 'custom' \|\| bibleOrderMode === 'free'\)\) saveBibleOrderMode\('canonical'\)/.test(app), true)

// ── Idioma e versão da Bíblia ───────────────────────────────────────────
const idioma = ler('src/screens/LanguageSettingsScreen.jsx')
check('a versão é uma escolha, gravada só ao aplicar', [/role="radio" aria-checked=\{on\}/.test(idioma), /function apply\(\) \{\n\s*setSelectedVersionId\(selected, versionId\)/.test(idioma)], [true, true])
check('o aviso antigo ("uma única versão") saiu', ['pt', 'en'].map(l => /única versão|single licensed/.test(tr(l, 'languageSettings.versionNote'))), [false, false])

console.log(failures ? `\n${failures} falha(s).` : '\nTudo certo.')
process.exit(failures ? 1 : 0)
