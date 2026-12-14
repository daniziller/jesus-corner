// E-mail "Sua conta foi excluída" (2026-12-14).
// node scripts/test-email-conta-excluida.mjs
import { readFileSync } from 'node:fs'
import { buildAccountDeletedEmail, formatDeletedDate } from '../api/_lib/accountDeletedEmail.js'

let failures = 0
function check(name, cond) {
  console.log(`${cond ? 'OK    ' : 'FALHOU'} ${name}`)
  if (!cond) failures++
}

const when = new Date('2026-12-14T02:30:00Z') // 23:30 do dia 13 em Brasília
check('data no horário de Brasília', formatDeletedDate(when, 'pt') === '13 de dezembro de 2026')
check('data em inglês', formatDeletedDate(when, 'en') === 'December 13, 2026')

const pt = buildAccountDeletedEmail({ lang: 'pt', name: 'Ana Souza', deletedAt: when })
check('assunto em português', pt.subject === "Sua conta no Jesus' Corner foi excluída")
check('cumprimenta pelo primeiro nome', pt.html.includes('Olá, Ana.') && !pt.html.includes('Souza'))
check('sem assinatura: sem aviso de loja nem de cobrança', !pt.html.includes('App Store') && !pt.html.includes('Google Play') && !pt.html.includes('Não haverá novas cobranças'))
check('diz como falar com a equipe', pt.html.includes('info@jesuscorner.app'))

const en = buildAccountDeletedEmail({ lang: 'en', name: '', deletedAt: when })
check('assunto em inglês', en.subject === "Your Jesus' Corner account was deleted")
check('sem nome: só "Hi."', en.html.includes('>Hi.<'))

check('Apple: ensina a cancelar na App Store', buildAccountDeletedEmail({ storeProvider: 'apple' }).html.includes('Ajustes → toque no seu nome → Assinaturas'))
check('Google: ensina a cancelar no Play', buildAccountDeletedEmail({ storeProvider: 'google_play' }).html.includes('Pagamentos e assinaturas'))
check('site: avisa que a cobrança parou', buildAccountDeletedEmail({ stripeCanceled: true }).html.includes('Não haverá novas cobranças'))
check('nome é escapado', buildAccountDeletedEmail({ name: '<b>x' }).html.includes('Olá, &lt;b&gt;x.'))

const erase = readFileSync(new URL('../api/_lib/eraseAccount.js', import.meta.url), 'utf8')
check('loja já cancelada não gera aviso', /\['canceled', 'expired'\]\.includes\(sub\.status\)/.test(erase))
for (const f of ['../api/delete-account.js', '../api/admin/person.js']) {
  const src = readFileSync(new URL(f, import.meta.url), 'utf8')
  const read = src.indexOf('readDeletedEmailInfo({')
  const erased = src.indexOf('await eraseAccount(')
  const sent = src.indexOf('sendAccountDeletedEmail({')
  check(`${f.slice(3)}: lê o nome antes de excluir e envia depois`, read > -1 && read < erased && erased < sent)
}

if (failures) { console.log(`\n${failures} falha(s)`); process.exit(1) }
console.log('\nTudo certo.')
