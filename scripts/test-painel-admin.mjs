// Painel admin (S5, S6, S15, varredura de dez/2026).
import { readFileSync } from 'node:fs'
import { STRINGS } from '../src/i18n/translations.js'

let failures = 0
function check(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK    ' : 'FALHOU'} ${name}${ok ? '' : ` — esperado ${JSON.stringify(expected)}, veio ${JSON.stringify(actual)}`}`)
}
const ler = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')

const desk = ler('src/screens/AdminScreen.jsx')
const mob = ler('src/screens/AdminMobileShell.jsx')
check('S5: computador avisa quando parte dos aparelhos falhou', /result\?\.pushError && \([\s\S]{0,120}pushPartialWarning/.test(desk), true)
check('S5: celular guarda o retorno e avisa', /const res = await sendBroadcast\([\s\S]*setPushPartial\(!!res\?\.pushError\)/.test(mob) && /done && pushPartial &&/.test(mob), true)
check('S5: aviso traduzido nas duas línguas', [!!STRINGS.pt.admin.broadcast.pushPartialWarning, !!STRINGS.en.admin.broadcast.pushPartialWarning], [true, true])

const mod = ler('api/admin/moderation.js')
const exportFn = mod.slice(mod.indexOf('async function exportLog'), mod.indexOf('export default async function handler'))
check('S6: exportação lê tudo em páginas', /fetchAllPaged\(supabaseAdmin, 'moderation_actions'/.test(exportFn) && !/\.limit\(1000\)/.test(exportFn), true)
check('S6: mais recente primeiro', /\(data \?\? \[\]\)\.reverse\(\)/.test(exportFn), true)

check('S15: celular monta só a versão do celular', /if \(!isDesktop\) return <AdminMobileShell /.test(desk), true)
check('S15: computador não monta a do celular junto', (desk.match(/<AdminMobileShell /g) ?? []).length, 1)

if (failures) { console.log(`\n${failures} falha(s)`); process.exit(1) }
