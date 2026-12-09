// Ajustes de texto da Comunidade (C14, C15, C-x1, varredura de dez/2026).
import { readFileSync } from 'node:fs'
import { STRINGS } from '../src/i18n/translations.js'

// Igual ao t() do app, sem carregar a conta: chave com pontos + {vars}.
function t(key, vars = {}, lang = 'pt') {
  const raw = key.split('.').reduce((o, k) => o?.[k], STRINGS[lang])
  return typeof raw === 'string' ? raw.replace(/\{(\w+)\}/g, (_, k) => vars?.[k] ?? `{${k}}`) : undefined
}

let failures = 0
function check(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK    ' : 'FALHOU'} ${name}${ok ? '' : ` — esperado ${JSON.stringify(expected)}, veio ${JSON.stringify(actual)}`}`)
}
const ler = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')

check('C14: 1 pessoa (pt)', t('addStudy.authorByGroupOne', { author: 'Ana' }, 'pt'), 'Ana · 1 pessoa fazendo')
check('C14: 1 person (en)', t('addStudy.authorByGroupOne', { author: 'Ana' }, 'en'), 'Ana · 1 person doing it')
check('C14: cartão usa a forma de 1', /acceptedCount \?\? 1\) === 1 \? L\('authorByGroupOne'/.test(ler('src/screens/AddStudyScreen.jsx')), true)

check('C15: sala do capítulo (pt)', t('groupReport.roomLabel', { when: 'hoje, 10:00' }, 'pt'), 'na sala do capítulo · hoje, 10:00')
check('C15: hora da denúncia quando a mensagem sumiu (en)', t('groupReport.reportedAtLabel', { when: 'today, 10:00' }, 'en'), 'reported today, 10:00')
const store = ler('src/groups/reportsStore.js')
check('C15: detalhe lança em vez de devolver null', /if \(error\) throw new Error\(`getGroupReportDetail failed/.test(store), true)
check('C15: busca a hora da mensagem', /select\('created_at'\)\.eq\('id', report\.message_id\)/.test(store), true)
check('C15: sem err.message na tela do pedido', /setPostError\(err\.message\)/.test(ler('src/screens/PrayerRequestDetailScreen.jsx')), false)
check('C15: sem err.message no painel do grupo', /set(Save|Notice)Error\(err\.message\)/.test(ler('src/screens/GroupAdminScreen.jsx')), false)
check('C15: silenciado recebe aviso próprio (pt)', t('prayerRequestDetail.postBlocked', undefined, 'pt').startsWith('Você não pode comentar'), true)

const groups = ler('src/screens/GroupsScreen.jsx')
check('C-x1: grupo fora da lista mostra botão de voltar', /<GroupsEmptyState lang=\{lang\} onBack=\{openGroupId \? \(\) => setOpenGroupId\(null\) : null\} \/>/.test(groups), true)
check('C-x1: texto de grupo indisponível (en)', t('groups.groupGoneTitle', undefined, 'en'), 'Group unavailable')

if (failures) { console.log(`\n${failures} falha(s)`); process.exit(1) }
