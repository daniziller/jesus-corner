// "Salvar imagem" do dia e PDF das Métricas no iPhone (T-x3 da varredura):
// lá o link com download é ignorado, então o arquivo vai pela folha de
// compartilhar do sistema ("Salvar imagem", "Salvar em Arquivos").
// node scripts/test-salvar-no-iphone.mjs
import { readFileSync } from 'node:fs'
import { isIosLike, chooseSaveMethod } from '../src/utils/saveMethod.js'

import { STRINGS } from '../src/i18n/translations.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : `\n    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`}`)
}
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15'
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36'
check('reconhece o app do iPhone, o Safari do iPhone e o iPad', [
  isIosLike({ capacitorPlatform: 'ios', userAgent: MAC }),
  isIosLike({ capacitorPlatform: 'web', userAgent: IPHONE }),
  isIosLike({ capacitorPlatform: 'web', userAgent: MAC, platform: 'MacIntel', maxTouchPoints: 5 }),
], [true, true, true])
check('Mac de verdade e Android não são iPhone', [
  isIosLike({ capacitorPlatform: 'web', userAgent: MAC, platform: 'MacIntel', maxTouchPoints: 0 }),
  isIosLike({ capacitorPlatform: 'android', userAgent: ANDROID }),
], [false, false])
check('iPhone com folha de compartilhar: compartilhar; senão, download', [
  chooseSaveMethod({ ios: true, canShareFiles: true }),
  chooseSaveMethod({ ios: true, canShareFiles: false }),
  chooseSaveMethod({ ios: false, canShareFiles: true }),
], ['share', 'download', 'download'])

const save = ler('src/utils/saveFile.js')
check('fechar a folha não vira download', /if \(err\?\.name === 'AbortError'\) return 'cancelled'/.test(save), true)
check('no iPhone sem folha, abre o arquivo em vez do download ignorado', /if \(ios\) \{\n\s*const url = URL\.createObjectURL\(blob\)\n\s*window\.open\(url, '_blank', 'noopener'\)/.test(save), true)
check('"Salvar imagem" do dia usa o salvar comum', /return saveBlobAsFile\(blob, 'meu-dia\.png', \{ title \}\)/.test(ler('src/routine/dayCompleteImage.js')), true)
const pdf = ler('src/metrics/exportMetricsPdf.js')
check('o PDF usa o salvar comum, não doc.save()', [/^\s*doc\.save\(/m.test(pdf), /return saveBlobAsFile\(doc\.output\('blob'\), fileName, \{ title \}\)/.test(pdf)], [false, true])
check('a tela de Métricas já carrega o gerador de PDF ao abrir', /useEffect\(\(\) => \{ import\('jspdf'\)\.catch\(\(\) => \{\}\) \}, \[\]\)/.test(ler('src/screens/MetricsBlocksScreen.jsx')), true)

// ── O app de iPhone não abre outra janela ───────────────────────────────
// Lá window.open não mostra arquivo nenhum: a falha tem que aparecer.
const share = ler('src/utils/shareImage.js')
check('app de iPhone: falha avisa, antes de tentar abrir janela', [save, share].map(src => {
  const aviso = src.search(/if \(Capacitor\.getPlatform\(\) === 'ios'\) return .*saveFailed\(\)/)
  return aviso > -1 && aviso < src.indexOf('window.open(')
}), [true, true])
check('o aviso existe nos dois idiomas', ['pt', 'en'].map(l => !!STRINGS[l].saveFile.failed), [true, true])

// ── "Baixar meus dados" ─────────────────────────────────────────────────
const exportar = ler('src/privacy/useDataExport.js')
check('meus dados: usa o salvar comum, não um link de download', [/saveBlobAsFile\(blob, fileName, \{ quiet: true \}\)/.test(exportar), /\.download = /.test(ler('src/privacy/privacyStore.js'))], [true, false])
check('meus dados no iPhone: o arquivo fica pronto e a pessoa toca em salvar', /if \(savesByShareSheet\(\)\) setExportState\('ready'\)/.test(exportar), true)
check('fechar a folha deixa o botão; falha não vira "salvo"', [/if \(result === 'cancelled'\) return/.test(exportar), /result === 'failed' \? 'saveError' : 'saved'/.test(exportar)], [true, true])
for (const tela of ['ProfileSheet', 'ProfileScreen']) check(`${tela}: mostra o andamento e o botão de salvar`, /<ExportStatus state=\{exportState\} onSave=\{saveExport\}/.test(ler(`src/screens/${tela}.jsx`)), true)

if (failures) { console.log(`\n${failures} teste(s) falharam.`); process.exit(1) }
console.log('\nTodos os testes de salvar no iPhone passaram.')
