// Testa src/prayer/prayerRequestFormat.js — relativeTimeSpan: horas até 24 h,
// depois dias, e a partir de 60 dias meses arredondados.
// Roda com: node scripts/test-prayer-request-format.mjs
import { relativeTimeSpan } from '../src/prayer/prayerRequestFormat.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) {
    console.error(`FALHOU: ${label} — esperado ${JSON.stringify(expected)}, veio ${JSON.stringify(actual)}`)
    failures++
  } else {
    console.log(`OK: ${label} = ${JSON.stringify(actual)}`)
  }
}

const now = Date.UTC(2026, 9, 1, 12)
const hourMs = 3600000
const dayMs = 86400000
const ago = ms => new Date(now - ms).toISOString()

check('agora mesmo mostra 1 h, nunca 0 h', relativeTimeSpan(ago(0), 'pt', now), '1 h')
check('23 h ainda em horas', relativeTimeSpan(ago(23 * hourMs), 'pt', now), '23 h')
check('1 dia (singular, pt)', relativeTimeSpan(ago(dayMs), 'pt', now), '1 dia')
check('24 dias (pt)', relativeTimeSpan(ago(24 * dayMs), 'pt', now), '24 dias')
check('59 dias ainda em dias', relativeTimeSpan(ago(59 * dayMs), 'pt', now), '59 dias')
check('60 dias já vira meses (2 meses)', relativeTimeSpan(ago(60 * dayMs), 'pt', now), '2 meses')
check('~8 meses (pt)', relativeTimeSpan(ago(240 * dayMs), 'pt', now), '8 meses')
check('en: 1 day singular', relativeTimeSpan(ago(dayMs), 'en', now), '1 day')
check('en: 24 days', relativeTimeSpan(ago(24 * dayMs), 'en', now), '24 days')
check('en: 8 months', relativeTimeSpan(ago(240 * dayMs), 'en', now), '8 months')

if (failures > 0) {
  console.error(`\n${failures} teste(s) falharam.`)
  process.exit(1)
}
