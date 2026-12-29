// O projeto do Xcode (não há Mac na integração: aqui só dá para conferir a
// estrutura dos arquivos). Áudio com a tela bloqueada, motivos das
// permissões nos dois idiomas, plugin da versão e dos links.
// node scripts/test-projeto-ios.mjs
import { readFileSync, existsSync } from 'node:fs'
import { STRINGS } from '../src/i18n/translations.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : `\n    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`}`)
}
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')

const pbx = ler('ios/App/App.xcodeproj/project.pbxproj')
const plist = ler('ios/App/App/Info.plist')

// ── project.pbxproj ─────────────────────────────────────────────────────
const definidos = [...pbx.matchAll(/^\t\t([0-9A-F]{24})(?: \/\*.*?\*\/)? = \{/gm)].map(m => m[1])
const semTextos = pbx.replace(/"(?:[^"\\]|\\.)*"/g, '""')
check('cada id é definido uma vez só', definidos.filter((id, i) => definidos.indexOf(id) !== i), [])
check('todo id usado existe', [...new Set(pbx.match(/\b[0-9A-F]{24}\b/g))].filter(id => !definidos.includes(id)), [])
check('chaves e parênteses fecham', [['{', '}'], ['(', ')']].map(([a, b]) => semTextos.split(a).length - semTextos.split(b).length), [0, 0])
check('seções abrem e fecham na ordem', [...pbx.matchAll(/\/\* Begin (\w+) section \*\//g)].map(m => m[1]), [...pbx.matchAll(/\/\* End (\w+) section \*\//g)].map(m => m[1]))
const secao = nome => pbx.slice(pbx.indexOf(`/* Begin ${nome} section */`), pbx.indexOf(`/* End ${nome} section */`))
check('arquivos novos na seção certa', [
  /AppInfoPlugin\.swift in Sources \*\/,/.test(secao('PBXSourcesBuildPhase')),
  /InfoPlist\.strings in Resources \*\/,/.test(secao('PBXResourcesBuildPhase')),
  /isa = PBXVariantGroup;\n\t\t\tchildren = \(\n\t\t\t\t\w+ \/\* en \*\/,\n\t\t\t\t\w+ \/\* pt-BR \*\/,\n\t\t\t\);\n\t\t\tname = InfoPlist\.strings;/.test(secao('PBXVariantGroup')),
  /App\.entitlements \*\/ = \{isa = PBXFileReference/.test(secao('PBXFileReference')),
], [true, true, true, true])
check('as duas configurações do app assinam com o App.entitlements', (pbx.match(/CODE_SIGN_ENTITLEMENTS = App\/App\.entitlements;/g) ?? []).length, 2)
check('idiomas do projeto e do Info.plist', [/knownRegions = \(\n\t+en,\n\t+Base,\n\t+"pt-BR",\n/.test(pbx), /<key>CFBundleLocalizations<\/key>\s*<array>\s*<string>en<\/string>\s*<string>pt-BR<\/string>/.test(plist)], [true, true])
check('os arquivos existem', ['AppInfoPlugin.swift', 'App.entitlements', 'en.lproj/InfoPlist.strings', 'pt-BR.lproj/InfoPlist.strings'].filter(f => !existsSync(new URL(`../ios/App/App/${f}`, import.meta.url))), [])

// ── Som ─────────────────────────────────────────────────────────────────
const delegate = ler('ios/App/App/AppDelegate.swift')
const codigo = delegate.split('\n').filter(l => !l.trim().startsWith('//')).join('\n')
check('o áudio continua com a tela bloqueada', /<key>UIBackgroundModes<\/key>\s*<array>\s*<string>audio<\/string>\s*<\/array>/.test(plist), true)
check('tipo "playback", sem ativar a sessão ao abrir (não para a música de ninguém)', [/setCategory\(\.playback/.test(codigo), /setActive/.test(codigo)], [true, false])

// ── Motivos das permissões ──────────────────────────────────────────────
const doPlist = Object.fromEntries([...plist.matchAll(/<key>(NS\w+UsageDescription)<\/key>\s*<string>([^<]+)<\/string>/g)].map(m => [m[1], m[2]]))
const strings = lang => Object.fromEntries([...ler(`ios/App/App/${lang}.lproj/InfoPlist.strings`).matchAll(/^"?(\w+)"? = "([^"]+)";$/gm)].map(m => [m[1], m[2]]))
check('português: os mesmos motivos do Info.plist', strings('pt-BR'), doPlist)
check('inglês: todos os motivos, traduzidos', [Object.keys(strings('en')), Object.entries(strings('en')).filter(([k, v]) => v === doPlist[k])], [Object.keys(doPlist), []])

// ── Versão e links ──────────────────────────────────────────────────────
const plugin = ler('ios/App/App/AppInfoPlugin.swift')
const web = ler('src/native/appInfo.js')
check('plugin registrado, com o mesmo nome dos dois lados', [/registerPluginInstance\(AppInfoPlugin\(\)\)/.test(ler('ios/App/App/MainViewController.swift')), /jsName = "AppInfoPlugin"/.test(plugin), /registerPlugin\('AppInfoPlugin'\)/.test(web)], [true, true, true])
check('o link que abre o app espera o site carregar', [/notifyListeners\("linkOpened".*retainUntilConsumed: true\)/.test(plugin), /addListener\('linkOpened'/.test(web)], [true, true])
check('Perfil: nenhum número de versão escrito à mão', ['pt', 'en'].map(l => ['appName', 'versionLabel', 'versionBuildLabel'].filter(k => !STRINGS[l].profile[k] || /\d/.test(STRINGS[l].profile[k]))), [[], []])

console.log(failures ? `\n${failures} falha(s).` : '\nTudo certo.')
process.exit(failures ? 1 : 0)
