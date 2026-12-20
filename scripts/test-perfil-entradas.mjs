// Perfil em cinco entradas (src/screens/profileMenu.js): a folha do celular
// e a tela do computador com a mesma organização, sem "Mais opções" e sem
// o "Ritmo de leitura".
// node scripts/test-perfil-entradas.mjs
import { readFileSync } from 'node:fs'
import { PROFILE_GROUPS, HELP_GROUP, PROFILE_PAGES } from '../src/screens/profileMenu.js'
import { STRINGS } from '../src/i18n/translations.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : `\n    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`}`)
}
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')

check('as cinco entradas, na ordem', PROFILE_GROUPS.map(g => g.id), ['progress', 'subscription', 'reading', 'prefs', 'account'])
check('assinatura abre direto, sem página', PROFILE_GROUPS.filter(g => g.action).map(g => g.id), ['subscription'])
check('páginas: as entradas sem a assinatura, mais a ajuda', PROFILE_PAGES, ['progress', 'reading', 'prefs', 'account', HELP_GROUP.id])

const icones = ler('src/icons/AppIcon.jsx')
for (const g of [...PROFILE_GROUPS, HELP_GROUP]) check(`ícone de "${g.id}" existe`, new RegExp(`\\b${g.icon}\\b`).test(icones), true)

for (const lang of ['pt', 'en']) {
  const tx = STRINGS[lang].profile
  check(`${lang}: nome de cada entrada`, [...PROFILE_GROUPS, HELP_GROUP].every(g => tx[`group_${g.id}`]), true)
  check(`${lang}: resumo de cada página`, PROFILE_PAGES.every(id => tx[`groupSub_${id}`]), true)
}

// O que cada página precisa conter, nas duas telas — nada pode sumir.
const conteudo = {
  progress: ["'metrics'", "'conquistas'"],
  reading: ["onChangeReadingOrder?.('nt_first')", "'applicationPhrases'", 'setShowApplicationCard(next)', 'setRestartOpen(true)', "'language'"],
  prefs: ['handleToggleReminders', "'appearance'", "'aiSettings'"],
  account: ['startEdit()', '<PrivacyChoices lang={lang} />', "'blockedPeople'", 'handleExport', 'setDeleteOpen(true)'],
  help: ["'howToUse'", "'contact'", 'instagram.com/jesuscorner.app', "L('aboutNameBody')", 'termsUrl('],
}
for (const arquivo of ['src/screens/ProfileSheet.jsx', 'src/screens/ProfileScreen.jsx']) {
  const src = ler(arquivo)
  const nome = arquivo.split('/').pop()
  check(`${nome}: usa as entradas compartilhadas`, /import \{[^}]*PROFILE_GROUPS[^}]*\} from '\.\/profileMenu'/.test(src), true)
  check(`${nome}: sem "Mais opções" e sem ritmo de leitura`, [/moreSectionLabel|moreOpen/.test(src), /readingPlanLabel|pacePickerOpen|onSelectPace|PLANS/.test(src)], [false, false])
  for (const [pagina, trechos] of Object.entries(conteudo)) {
    check(`${nome}: página "${pagina}" completa`, trechos.filter(tr => !src.includes(tr)), [])
  }
  check(`${nome}: admin e sair continuam alcançáveis`, [src.includes("'admin'"), src.includes('onLogout')], [true, true])
}
const folha = ler('src/screens/ProfileSheet.jsx')
check('folha: voltar do aparelho numa página volta para a entrada', /useBackHandler\(\(\) => setPage\(null\), !!open && !!page\)/.test(folha), true)
check('folha: cada abertura começa na entrada', /if \(!open\) \{ setPage\(null\)/.test(folha), true)
check('App não passa mais o ritmo para o Perfil', /onSelectPace/.test(ler('src/App.jsx')), false)

// Textos que mandam a pessoa a um lugar do Perfil apontam para onde ele está.
const pt = JSON.stringify(STRINGS.pt), en = JSON.stringify(STRINGS.en)
check('caminhos antigos não aparecem mais', [/Perfil → Privacidade|Perfil → Como usar|Perfil → Pessoas bloqueadas/.test(pt), /Profile → Privacy|Profile → How to use|Profile → Blocked people/.test(en), /Perfil → Privacidade|Profile → Privacy/.test(ler('api/unsubscribe.js'))], [false, false, false])

console.log(failures ? `\n${failures} falha(s).` : '\nTudo certo.')
process.exit(failures ? 1 : 0)
