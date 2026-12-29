// Painel admin (S5, S6, S15, varredura de dez/2026).
import { existsSync, readFileSync } from 'node:fs'
import { STRINGS } from '../src/i18n/translations.js'

let failures = 0
function check(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK    ' : 'FALHOU'} ${name}${ok ? '' : ` — esperado ${JSON.stringify(expected)}, veio ${JSON.stringify(actual)}`}`)
}
const ler = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')

const tela = ler('src/screens/AdminScreen.jsx')
check('S5: o painel avisa quando parte dos aparelhos falhou', /result\?\.pushError && \([\s\S]{0,120}pushPartialWarning/.test(ler('src/admin/AvisoSection.jsx')), true)
check('S5: o celular usa a mesma tela de aviso', /messages: AvisoSection/.test(ler('src/admin/AreaDetalhe.jsx')) && !/sendBroadcast/.test(tela), true)
check('S5: aviso traduzido nas duas línguas', [!!STRINGS.pt.admin.broadcast.pushPartialWarning, !!STRINGS.en.admin.broadcast.pushPartialWarning], [true, true])

const mod = ler('api/admin/moderation.js')
const exportFn = mod.slice(mod.indexOf('async function exportLog'), mod.indexOf('export default async function handler'))
check('S6: exportação lê tudo em páginas', /fetchAllPaged\(supabaseAdmin, 'moderation_actions'/.test(exportFn) && !/\.limit\(1000\)/.test(exportFn), true)
check('S6: mais recente primeiro', /\(data \?\? \[\]\)\.reverse\(\)/.test(exportFn), true)

check('S15: uma casca só para o computador e o celular', [existsSync(new URL('../src/screens/AdminMobileShell.jsx', import.meta.url)), /hide-on-(desktop|mobile)/.test(tela), (tela.match(/<main /g) ?? []).length, (tela.match(/<PainelProvider /g) ?? []).length], [false, false, 1, 1])

if (failures) { console.log(`\n${failures} falha(s)`); process.exit(1) }
