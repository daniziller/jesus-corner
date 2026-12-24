// Versão do app Android (android-twa): o número de build e a versão estão
// iguais no build.gradle e no twa-manifest.json, o manifest-checksum.txt
// bate com o twa-manifest.json (senão o `bubblewrap build` oferece refazer o
// projeto e apagaria ajustes feitos à mão) e as notas da versão do Play,
// quando existem para esse build, cabem nos 500 caracteres.
import { readFileSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'

let falhas = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) falhas++
  console.log(`${ok ? 'OK' : 'FALHOU'} ${label}${ok ? '' : ` — veio ${JSON.stringify(actual)}, esperado ${JSON.stringify(expected)}`}`)
}
const url = p => new URL(`../${p}`, import.meta.url)
const gradle = readFileSync(url('android-twa/app/build.gradle'), 'utf8')
const manifestTxt = readFileSync(url('android-twa/twa-manifest.json'), 'utf8')
const m = JSON.parse(manifestTxt)
const code = Number(gradle.match(/versionCode (\d+)/)[1])
const name = gradle.match(/versionName "([^"]+)"/)[1]
check('versionCode igual no gradle e no twa-manifest', code, m.appVersionCode)
check('versionName igual no gradle e no twa-manifest', [name, name], [m.appVersionName, m.appVersion])
check('manifest-checksum.txt bate com o twa-manifest.json',
  readFileSync(url('android-twa/manifest-checksum.txt'), 'utf8').trim(),
  createHash('sha1').update(manifestTxt).digest('hex'))
for (const loc of ['pt-BR', 'en-US']) {
  const p = `fastlane/metadata/android/${loc}/changelogs/${code}.txt`
  if (!existsSync(url(p))) continue
  check(`${loc}: notas do build ${code} até 500 caracteres`, readFileSync(url(p), 'utf8').length <= 500, true)
}
if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1) }
console.log('\nTudo certo.')
