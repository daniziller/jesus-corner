// Ficha da App Store (fastlane/metadata): a descrição de cada idioma termina
// com os três links de termos — sem eles a Apple devolve o envio (regra
// 3.1.2, app com assinatura; docs/paineis-das-lojas.md 3.3) — e cabe no
// limite de 4.000 caracteres. A nota da versão cabe em 4.000 também.
import { readFileSync } from 'node:fs'

let falhas = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) falhas++
  console.log(`${ok ? 'OK' : 'FALHOU'} ${label}${ok ? '' : ` — veio ${JSON.stringify(actual)}, esperado ${JSON.stringify(expected)}`}`)
}
const ler = p => readFileSync(new URL(`../fastlane/metadata/${p}`, import.meta.url), 'utf8')
const LINKS = [
  'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/',
  'https://jesuscorner.app/termos',
  'https://jesuscorner.app/privacidade',
]
for (const loc of ['pt-BR', 'en-US']) {
  const d = ler(`${loc}/description.txt`)
  const fim = d.trim().split('\n').slice(-3).join('\n')
  check(`${loc}: a descrição termina com os três links de termos`, LINKS.map(l => fim.includes(l)), [true, true, true])
  check(`${loc}: descrição até 4.000 caracteres`, d.length <= 4000, true)
  check(`${loc}: nota da versão até 4.000 caracteres`, ler(`${loc}/release_notes.txt`).length <= 4000, true)
}
if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1) }
console.log('\nTudo certo.')
