// Ficha das lojas (fastlane/metadata) em dia com o app (2026-12-09): até
// quatro passos, limites de cada loja, o teste grátis só no Android e nada
// no iPhone que cite outra loja. E as capturas: nove por idioma no iPhone e oito no Android.
// node scripts/test-ficha-das-lojas.mjs
import { readFileSync, readdirSync } from 'node:fs'

let failures = 0
function check(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK    ' : 'FALHOU'} ${name}${ok ? '' : ` — esperado ${JSON.stringify(expected)}, veio ${JSON.stringify(actual)}`}`)
}
const ler = caminho => readFileSync(new URL(`../fastlane/${caminho}`, import.meta.url), 'utf8').replace(/\n+$/, '')
const LOCALES = ['pt-BR', 'en-US']

const limites = { 'description.txt': 4000, 'promotional_text.txt': 170, 'keywords.txt': 100, 'subtitle.txt': 30, 'name.txt': 30 }
const androidLimites = { 'full_description.txt': 4000, 'short_description.txt': 80, 'title.txt': 30 }
for (const l of LOCALES) {
  check(`${l}: textos do iPhone dentro do limite`, Object.entries(limites).every(([f, n]) => [...ler(`metadata/${l}/${f}`)].length <= n), true)
  check(`${l}: textos do Android dentro do limite`, Object.entries(androidLimites).every(([f, n]) => [...ler(`metadata/android/${l}/${f}`)].length <= n), true)
  const ios = ler(`metadata/${l}/description.txt`)
  const android = ler(`metadata/android/${l}/full_description.txt`)
  check(`${l}: nada de "três passos"`, /três passos|three steps/i.test(ios + android), false)
  check(`${l}: quatro passos, métricas, trilha e áudio`, [/quatro passos|four steps/i, /SEUS NÚMEROS|YOUR NUMBERS/, /TRILHA|TRAIL/, /mãos-livres|hands-free/i].map(re => re.test(ios) && re.test(android)), [true, true, true, true])
  check(`${l}: teste grátis só no Android`, [/3 dias grátis|free for 3 days/.test(ios), /3 dias grátis|free for 3 days/.test(android)], [false, true])
  check(`${l}: iPhone não cita outra loja`, /Google Play|Android|Play Store/.test(ios + ler(`metadata/${l}/promotional_text.txt`)), false)
  check(`${l}: palavras-chave sem repetir o nome`, /jesus|corner/i.test(ler(`metadata/${l}/keywords.txt`)), false)
}
check('áudio da NAA na ficha em português', /Nova Almeida Atualizada/.test(ler('metadata/pt-BR/description.txt')), true)

// iPhone: as capturas de 6,9" (1290×2796) e, com o sufixo _6.3, as mesmas
// telas em 1206×2622 para a tela média — o fastlane separa pelo tamanho.
const iosAll = l => readdirSync(new URL(`../fastlane/screenshots/${l}`, import.meta.url)).filter(f => f.endsWith('.png')).sort()
const ios = l => iosAll(l).filter(f => !f.endsWith('_6.3.png'))
const play = l => readdirSync(new URL(`../fastlane/metadata/android/${l}/images/phoneScreenshots`, import.meta.url)).filter(f => f.endsWith('.png')).sort()
// A App Store aceita dez; o Google Play, oito: a do estudo do capítulo só vai no iPhone.
const semNumero = fs => fs.map(f => f.replace(/^\d\d-/, ''))
const SO_NO_IPHONE = ['entenda.png', 'understand.png']
check('nove capturas por idioma no iPhone e oito no Android', LOCALES.map(l => [ios(l).length, play(l).length]), [[9, 8], [9, 8]])
check('mesma ordem no iPhone e no Android, fora a que é só do iPhone', LOCALES.map(l => JSON.stringify(semNumero(ios(l)).filter(f => !SO_NO_IPHONE.includes(f))) === JSON.stringify(semNumero(play(l)))), [true, true])
check('numeradas em sequência', LOCALES.flatMap(l => [ios(l), play(l)]).every(fs => fs.every((f, i) => f.startsWith(String(i + 1).padStart(2, '0')))), true)
check('iPhone: as mesmas telas também em 6,3"', LOCALES.map(l => JSON.stringify(iosAll(l).filter(f => f.endsWith('_6.3.png')).map(f => f.replace('_6.3', ''))) === JSON.stringify(ios(l))), [true, true])

// Métricas com vírgula e ponto de milhar (a captura 04 mostrou "4.2%").
const met = readFileSync(new URL('../src/screens/MetricsScreen.jsx', import.meta.url), 'utf8')
check('Métricas: porcentagem e números no idioma', [/formatPct\(progress\.percent, lang\)/.test(met), /n: formatInt\(chaptersRemaining, lang\)/.test(met)], [true, true])

console.log(failures ? `\n${failures} falha(s).` : '\nTudo certo.')
if (failures) process.exit(1)
