// Trocar de versão bíblica e comparar duas: a lista de versões (NVT, NTLH,
// NLT), a escolha guardada por idioma do app, o nome do arquivo de cada
// livro no idioma da versão e o texto da segunda versão por parágrafo.
// node scripts/test-versoes-biblia.mjs
import { readFileSync, existsSync } from 'node:fs'

const store = new Map()
globalThis.localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k),
}

const { BIBLE_VERSIONS, ALL_BIBLE_VERSIONS, findBibleVersion, defaultBibleVersion, bibleLanguagesFor, BIBLE_LANGUAGE_NAMES } = await import('../src/data/bibleVersions.js')
const sel = await import('../src/bible-text/bibleVersionSelection.js')
const { slugify } = await import('../src/utils/slugify.js')
const { versionChipLabel, compareSegments, extraCompareVerses, bookKeyForVersion, verseLabel } = await import('../src/bible-text/versionChoice.js')

let failures = 0
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  if (!ok) failures++
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${ok ? '' : `\n     got:  ${JSON.stringify(got)}\n     want: ${JSON.stringify(want)}`}`)
}
const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

// 1. As versões, cada uma no seu idioma, com pasta gerada e aviso de direitos.
check('versões por idioma', Object.fromEntries(Object.entries(BIBLE_VERSIONS).map(([l, vs]) => [l, vs.map(v => v.id)])), { en: ['en-nlt'], pt: ['pt-nvt', 'pt-ntlh'] })
check('lang de cada versão bate com a lista', ALL_BIBLE_VERSIONS.every(v => BIBLE_VERSIONS[v.lang].includes(v)), true)
check('todas com aviso de direitos', ALL_BIBLE_VERSIONS.every(v => v.attribution && v.short && v.label), true)
check('índice de busca de cada versão', ALL_BIBLE_VERSIONS.map(v => existsSync(new URL(`../public/bible-text/search-index/${v.folder}.json`, import.meta.url))), ALL_BIBLE_VERSIONS.map(() => true))
check('NTLH: aviso da SBB', findBibleVersion('pt-ntlh')?.attribution.includes('Sociedade Bíblica do Brasil'), true)
check('padrão de cada idioma', [defaultBibleVersion('pt').id, defaultBibleVersion('en').id, defaultBibleVersion('xx').id], ['pt-nvt', 'en-nlt', 'pt-nvt'])
check('idioma do app primeiro no seletor', [bibleLanguagesFor('pt'), bibleLanguagesFor('en')], [['pt', 'en'], ['en', 'pt']])
check('nome do idioma nele mesmo', BIBLE_LANGUAGE_NAMES, { pt: 'Português', en: 'English' })

// 2. Escolha guardada por idioma do app — pode ser de outro idioma.
check('sem escolha: padrão', [sel.getSelectedVersionId('pt'), sel.getSelectedVersionId('en'), sel.getCompareVersionId('pt')], ['pt-nvt', 'en-nlt', null])
sel.setSelectedVersionId('pt', 'en-nlt')
check('NLT com o app em português', [sel.getSelectedVersionId('pt'), sel.getSelectedVersionId('en')], ['en-nlt', 'en-nlt'])
check('ouvir e buscar seguem o idioma do app', [sel.getVersionIdInLanguage('pt'), sel.getSpeechVersionId('pt')], ['pt-nvt', 'pt-nvt'])
sel.setSelectedVersionId('pt', 'pt-ntlh')
check('NTLH no idioma do app vale para ouvir', sel.getVersionIdInLanguage('pt'), 'pt-ntlh')
sel.setCompareVersionId('pt', 'en-nlt')
check('comparar com a NLT', sel.getCompareVersionId('pt'), 'en-nlt')
check('a comparação é por idioma do app', sel.getCompareVersionId('en'), null)
sel.setSelectedVersionId('pt', 'en-nlt')
check('escolher a mesma da comparação desliga a comparação', sel.getCompareVersionId('pt'), null)
sel.setCompareVersionId('pt', 'pt-nvt')
sel.setCompareVersionId('pt', null)
check('não comparar', sel.getCompareVersionId('pt'), null)
store.set('jc_bible_version', JSON.stringify({ pt: 'pt-xyz' }))
store.set('jc_bible_compare', JSON.stringify({ pt: 'pt-abc' }))
check('versão que não existe mais: volta à padrão', [sel.getSelectedVersionId('pt'), sel.getCompareVersionId('pt')], ['pt-nvt', null])
store.set('jc_bible_version', '{quebrado')
check('valor salvo quebrado: padrão', sel.getSelectedVersionId('pt'), 'pt-nvt')

// 3. O arquivo de cada livro tem o nome no idioma do texto da versão.
check('livro em português lido na NLT', [bookKeyForVersion('en-nlt', 'Gênesis'), bookKeyForVersion('en-nlt', 'Cântico dos Cânticos')], ['Genesis', 'Song of Songs'])
check('livro em inglês lido na NVT e na NTLH', [bookKeyForVersion('pt-nvt', 'Genesis'), bookKeyForVersion('pt-ntlh', 'Revelation')], ['Gênesis', 'Apocalipse'])
check('mesmo idioma: nome igual', [bookKeyForVersion('pt-ntlh', 'Salmos'), bookKeyForVersion('en-nlt', 'Psalms')], ['Salmos', 'Psalms'])
check('versão ou livro desconhecido: nome igual', [bookKeyForVersion('xx', 'Gênesis'), bookKeyForVersion('en-nlt', 'Livro X')], ['Gênesis', 'Livro X'])
for (const v of ALL_BIBLE_VERSIONS) {
  const missing = ['Gênesis', 'Salmos', 'Cântico dos Cânticos', 'Mateus', 'Apocalipse']
    .map(b => bookKeyForVersion(v.id, b))
    .filter(name => !existsSync(new URL(`../public/bible-text/${v.folder}/${slugify(name)}.json`, import.meta.url)))
  check(`arquivos da ${v.short} com o nome resolvido`, missing, [])
}

// 4. Rótulo do botão e texto da segunda versão.
const nvt = findBibleVersion('pt-nvt'), nlt = findBibleVersion('en-nlt')
check('rótulo do botão', [versionChipLabel(nvt, null), versionChipLabel(nvt, nlt), versionChipLabel(nvt, nvt), versionChipLabel(null, nlt)], ['NVT', 'NVT · NLT', 'NVT', ''])
const compare = { verses: { 1: 'Um.', 2: 'Dois.', 3: '  ', 5: 'Cinco.', 6: 'Seis.', 9: 'Nove.' } }
check('versículos do parágrafo na segunda versão', compareSegments([1, 2, 3, 4], compare), [{ verse: 1, text: 'Um.' }, { verse: 2, text: 'Dois.' }])
check('capítulo que falta na segunda versão', compareSegments([1, 2], undefined), [])
check('versículos só da segunda versão entram no parágrafo anterior', extraCompareVerses([[1, 2, 3, 4], [6, 7, 8]], compare), [[5], [9]])
check('nenhum extra', extraCompareVerses([[1, 2, 3], [5, 6, 9]], compare), [[], []])

// 5. Versículos agrupados pela tradução: "9-10".
check('número do versículo', [verseLabel(9, { spans: { 9: 10 } }), verseLabel(11, { spans: { 9: 10 } }), verseLabel(3, {}), verseLabel(3, undefined), verseLabel(31, { spans: { 31: 39 } })], ['9-10', '11', '3', '3', '31-39'])
const gen = JSON.parse(read('public/bible-text/pt-ntlh/genesis.json'))
check('NTLH Gênesis 6: 9-10 agrupados', [gen['6'].spans, '10' in gen['6'].verses, verseLabel(9, gen['6'])], [{ 9: 10, 19: 20 }, false, '9-10'])
const num = JSON.parse(read('public/bible-text/en-nlt/numbers.json'))
check('NLT Números 1: tabela agrupa 20-21', num['1'].spans?.['20'], 21)
check('capítulo sem agrupados não tem spans', 'spans' in gen['1'], false)

// 6. As telas usam isso.
const block = read('src/screens/ReadingBlockView.jsx')
check('leitura carrega a segunda versão', /fetchBookText\(compareVersion\.id/.test(block), true)
check('leitura passa a comparação ao topo', /compareId=\{compareId\}/.test(block) && /onChangeCompare/.test(block), true)
check('leitura mostra 9-10 nas duas versões', (block.match(/verseLabel\(/g) || []).length >= 2, true)
check('leitura mostra o aviso das duas versões', /compareVersion\.attribution/.test(block), true)
const chip = read('src/components/bible/BibleVersionChip.jsx')
check('seletor separado por idioma', /bibleLanguagesFor\(/.test(chip) && /BIBLE_LANGUAGE_NAMES/.test(chip), true)
check('seletor tem "Não comparar"', /compareNone/.test(chip), true)
for (const f of ['src/components/BibleAudioPlayer.jsx', 'src/screens/HandsFreeScreen.jsx']) {
  check(`${f.split('/').pop()} ouve no idioma do app`, /getSpeechVersionId\(/.test(read(f)), true)
}
check('busca no idioma do app', /getVersionIdInLanguage\(/.test(read('src/bible/bibleSearch.js')) && /getVersionIdInLanguage\(/.test(read('src/screens/BuscaScreen.jsx')), true)
const tr = read('src/i18n/translations.js')
check('textos do seletor nos dois idiomas', (tr.match(/bibleVersionsTx: \{/g) || []).length, 2)
check('gerador baixa a NTLH', /acef2bc597c450a1-01/.test(read('scripts/build-bible-text.mjs')) && /pt-ntlh/.test(read('scripts/build-bible-search-index.mjs')), true)

const sw = read('src/sw.js')
check('service worker troca o cache do texto e apaga o antigo', /bible-text-cache-v4/.test(sw) && /startsWith\('bible-text-cache'\)/.test(sw), true)

console.log(failures ? `\n${failures} falha(s)` : '\nTudo certo')
process.exit(failures ? 1 : 0)
