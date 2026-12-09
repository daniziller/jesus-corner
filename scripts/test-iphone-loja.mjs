// App de iPhone pronto para a revisão da Apple (2026-12-09): "Restaurar
// compras", termos e privacidade na tela de assinatura, aviso de
// renovação, nenhuma menção a outra loja e lembretes como notificação local.
// node scripts/test-iphone-loja.mjs
import { readFileSync } from 'node:fs'

let failures = 0
function check(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK    ' : 'FALHOU'} ${name}${ok ? '' : ` — esperado ${JSON.stringify(expected)}, veio ${JSON.stringify(actual)}`}`)
}
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')

// ── Restaurar compras ───────────────────────────────────────────────────
const swift = ler('ios/App/App/StoreKitPlugin.swift')
check('plugin: restaurar sincroniza e devolve as assinaturas que valem', [/AppStore\.sync\(\)/.test(swift), /Transaction\.currentEntitlements/.test(swift), /"jws": verificationResult\.jwsRepresentation/.test(swift)], [true, true, true])
const store = ler('src/billing/subscriptionStore.js')
check('app: cada assinatura restaurada é conferida no servidor', /restoreIOSPurchases[\s\S]{0,700}authorizedPost\('\/api\/verify-apple-purchase', \{ jws: tx\.jws, productId: tx\.productId \}\)/.test(store), true)
const tela = ler('src/screens/UpgradeScreen.jsx')
check('tela: botão Restaurar compras só no app de iPhone', /storeContext === 'apple' && \([\s\S]{0,200}onClick=\{handleRestore\}/.test(tela), true)
check('tela: resultado da restauração (feito, nada, outra conta, erro)', ['billing.restoreDone', 'billing.restoreNone', 'billing.restoreMismatch', 'billing.restoreError'].map(k => tela.includes(`'${k}'`)), [true, true, true, true])
const apple = ler('api/verify-apple-purchase.js')
check('servidor: vitalício não é trocado; compra vencida não apaga outra assinatura', [/existing\?\.access_type === 'lifetime'/.test(apple), /status !== 'active' && existing && existing\.apple_original_transaction_id !== originalTransactionId/.test(apple)], [true, true])
check('servidor: só cancela o Stripe se a compra da Apple vale', /status === 'active' && existing\?\.stripe_subscription_id/.test(apple), true)
check('servidor: responde se a assinatura ficou ativa', /json\(\{ ok: true, active: status === 'active' \}\)/.test(apple), true)

// ── Termos, privacidade e renovação (Apple 3.1.2) ───────────────────────
check('tela: links de termos e privacidade', [/openLegal\(termsUrl\(lang\)\)/.test(tela), /openLegal\(privacyUrl\(lang\)\)/.test(tela)], [true, true])
check('tela: aviso de renovação na loja, perto do botão', /isStoreContext && <p style=\{s\.autoRenewNote\}>\{t\(`billing\.autoRenewNote\.\$\{storeContext\}`/.test(tela), true)
const tr = ler('src/i18n/translations.js')
check('textos novos em PT e EN', ['restoreBtn', 'restoreDone', 'restoreNone', 'restoreMismatch', 'restoreError', 'termsLink', 'privacyLink', 'storePaymentBy'].map(k => (tr.match(new RegExp(`\\b${k}:`, 'g')) ?? []).length), [2, 2, 2, 2, 2, 2, 2, 2])
check('aviso de renovação da Apple fala das 24 horas', /apple: 'A assinatura renova sozinha[^']*24 horas/.test(tr), true)
check('rodapé cita só a loja em uso (Apple 2.3.10)', [/billing\.storePaymentBy\.\$\{storeContext\}/.test(tela), /storePaymentDisclaimer/.test(tr + tela)], [true, false])
check('código de convite escondido no iPhone (Apple 3.1.1)', /storeContext === 'apple' \? null : !showRedeem/.test(tela), true)

// ── Lembretes no iPhone ─────────────────────────────────────────────────
const pkg = JSON.parse(ler('package.json'))
check('plugin de notificação local instalado e no Package.swift', [!!pkg.dependencies['@capacitor/local-notifications'], /CapacitorLocalNotifications/.test(ler('ios/App/CapApp-SPM/Package.swift'))], [true, true])
const push = ler('src/notifications/pushStore.js')
check('pushStore delega para a notificação local no iPhone', ['scheduleLocalReminder', 'cancelLocalReminder', 'getLocalReminderSchedule'].map(f => new RegExp(`if \\(isIOSApp\\(\\)\\) return ${f}`).test(push)), [true, true, true])
check('onboarding e App usam a permissão do pushStore', [/await requestReminderPermission\(\)/.test(ler('src/screens/OnboardingFlow.jsx')), /await reminderPermissionGranted\(\)/.test(ler('src/App.jsx'))], [true, true])

// buildLocalReminders sem o plugin nativo: lê a função do arquivo.
const local = ler('src/notifications/localReminders.js')
check('mesmo texto do lembrete do servidor', ['Hora de ler a Bíblia 📖', 'Time for your Bible reading 📖'].map(x => local.includes(x) && ler('api/send-reading-reminders.js').includes(x)), [true, true])
const src = local.slice(local.indexOf('const WEEKDAY_NUMBER'), local.indexOf('function readSaved'))
  .replace(/export /g, '')
const mod = new Function(`${src}; return { buildLocalReminders }`)()
const semana = mod.buildLocalReminders({ hour: 7, minute: 30, days: ['Mon', 'Wed', 'Sun', 'xx'], lang: 'en' })
check('uma notificação por dia escolhido, repetindo toda semana', semana.map(n => [n.id, n.schedule.on.weekday, n.schedule.on.hour, n.schedule.on.minute, n.schedule.repeats]), [[7102, 2, 7, 30, true], [7104, 4, 7, 30, true], [7101, 1, 7, 30, true]])
check('texto no idioma', semana[0].title, 'Time for your Bible reading 📖')

console.log(failures ? `\n${failures} falha(s).` : '\nTudo certo.')
if (failures) process.exit(1)
