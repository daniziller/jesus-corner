// O lembrete segue os dias do plano, o idioma e a sessão.
// node scripts/test-lembrete-acompanha-plano.mjs
import { readFileSync } from 'node:fs'
import { reminderDaysAfterPlanChange } from '../src/notifications/reminderMath.js'

const src = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK' : 'FALHOU'} — ${label}`)
  if (!ok) console.log('   esperado:', JSON.stringify(expected), '\n   veio:    ', JSON.stringify(actual))
}

const dias = (...on) => [0, 1, 2, 3, 4, 5, 6].map(i => on.includes(i))
const util = dias(0, 1, 2, 3, 4)
check('lembrete que seguia o plano vai junto', reminderDaysAfterPlanChange(['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], util, dias(0, 2, 5)), ['Mon', 'Wed', 'Sat'])
check('a ordem dos dias não importa', reminderDaysAfterPlanChange(['Fri', 'Mon', 'Wed', 'Tue', 'Thu'], util, dias(6)), ['Sun'])
check('dias personalizados ficam como estão', reminderDaysAfterPlanChange(['Sat'], util, dias(0, 2, 5)), null)
check('nada mudou', reminderDaysAfterPlanChange(['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], util, util), null)
check('sem lembrete ou sem dias', [reminderDaysAfterPlanChange(undefined, util, dias(1)), reminderDaysAfterPlanChange(['Mon'], null, dias(1))], [null, null])
const app = src('src/App.jsx')
check('os três lugares que mudam os dias avisam o lembrete', (app.match(/^\s+(if \(daysPatch\.reading\) )?moveReminder\(/gm) ?? []).length, 3)
const idioma = app.slice(app.indexOf('function changeLanguage('), app.indexOf('function changeLanguage(') + 500)
check('trocar o idioma muda o do aparelho e o lembrete', [idioma.includes('setAppLanguage(language)'), idioma.includes('updateReminderLanguage(language)')], [true, true])
const push = src('src/notifications/pushStore.js')
check('mudar os dias não pede permissão nem liga o lembrete', /if \(!\(await reminderPermissionGranted\(\)\)\) return\s+const saved = await getMyReminderSchedule\(\)/.test(push), true)
check('sessão que caiu: o iPhone cancela o lembrete dele', /export async function unsubscribeThisDeviceOnly[\s\S]{0,120}isIOSApp\(\)[\s\S]{0,120}cancelLocalReminder\(\)/.test(push), true)
const local = src('src/notifications/localReminders.js')
check('o erro sai no idioma da conta', [/lang \?\? currentLanguage\(\)/.test(local), /language === 'en' \? 'Notifications are turned off/.test(local)], [true, true])

console.log(failures === 0 ? '\nTudo certo.' : `\n${failures} falha(s).`)
if (failures) process.exit(1)
