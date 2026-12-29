// Testes da varredura de 26/12 (estudos, cartões de compartilhar, painel,
// medição, mãos-livres e entrada no app): regras puras e, lendo o código
// como texto, o que é estrutural.
import { readFileSync } from 'node:fs'
import { stepBarWidths } from '../src/recap/stepBarMath.js'
import { isAutomatedUserAgent, isPrefetchRequest, freshDeviceId } from '../api/_lib/onboardingTracking.js'
import { familyCelebrationPhrase, blockCelebrationPhrase } from '../src/gamification/celebrationText.js'
import { PREMIUM_FEATURES } from '../src/billing/planFeatures.js'

let falhas = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) falhas++
  console.log(`${ok ? 'OK    ' : 'FALHOU'} ${label}${ok ? '' : `\n   esperado: ${JSON.stringify(expected)}\n   veio:     ${JSON.stringify(actual)}`}`)
}
const src = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const app = src('src/App.jsx')
const tr = src('src/i18n/translations.js')
const bothLangs = key => (tr.match(new RegExp(`\\b${key}:`, 'g')) || []).length

// ── Estudos ──
const dia = src('src/screens/StudyDayScreen.jsx')
check('"Ler este capítulo" no dia do estudo abre o livro da referência (não o do dia)', [(dia.match(/passageReadTarget\(ref\)/g) || []).length, /onOpenBiblePassage\?\.\(day\.book, ref/.test(dia)], [2, false])
check('modo guiado: depois da leitura segue para o estudo (37e oferece "Começar o estudo")', [/gf\.steps\[nextIdx\] === 'study' && !studyStepChains\(\)/.test(app), /onGo=\{leaveReadingSummary\}/.test(app) && /study: 'beginStudyBtn'/.test(src('src/screens/ReadingSummaryScreen.jsx')), bothLangs('beginStudyBtn')], [true, true, 2])
check('modo guiado pula passos já feitos hoje (advanceGuided, Oração e leitura)', (app.match(/nextUndoneGuidedIdx\(gf, dailyRoutine\[dateKey\(\)\]\)/g) || []).length, 3)
check('cache do "No original" com versão nova (dados refeitos)', /const BIBLE_STUDY_CACHE = 'bible-study-cache-v2'/.test(src('src/sw.js')), true)
const proposta = src('src/screens/StudyProposalNewScreen.jsx')
check('proposta: sem Premium, os toques levam à assinatura', [/onOpenWord=\{hasPremium \? setOriginalOpen : \(\) => onUpgrade\?\.\(\)\}/.test(proposta), /hasPremium=\{hasPremium\} onUpgrade=\{\(\) => navigateTo\('upgrade'\)\}/.test(app)], [true, true])
check('estudo concluído: "Continuar meu dia" quando ainda há passos hoje', [/onContinueDay=\{\(\) => \{ setJustCompletedStudyDay\(null\); setReturnedStudyDays\(null\); continueStudyDayToNextStep\(\) \}\}/.test(app), bothLangs('continueDayBtn')], [true, 2])
const folha = src('src/screens/ChapterStudySheet.jsx')
check('estudo do capítulo só conta como estudado na leitura e no dia do estudo', [/hasStudy && countsAsStudied/.test(folha), /<ChapterStudySheet countsAsStudied/.test(src('src/screens/ReadingBlockView.jsx')), /<ChapterStudySheet countsAsStudied/.test(dia), /countsAsStudied/.test(proposta), /countsAsStudied/.test(src('src/screens/StudyCompleteScreen.jsx'))], [true, true, true, false, false])
check('servidor: cache dos arquivos de apoio com limite', /APP_JSON_CACHE_MAX = 12/.test(src('api/_lib/bibleText.js')), true)

// ── Cartões de compartilhar ──
check('barra dos passos: segmento curto ganha o espaço do nome', stepBarWidths([1, 20], [120, 120], 900, 8).map(Math.round), [120, 772])
check('barra dos passos: proporcional quando todos cabem', stepBarWidths([5, 5], [120, 120], 900, 8).map(Math.round), [446, 446])
check('barra dos passos: sem espaço nem para os mínimos, divide pelos mínimos', stepBarWidths([1, 1], [600, 600], 900, 8).map(Math.round), [446, 446])
check('barra dos passos usada no "meu dia" e na semana', [/stepBarWidths\(/.test(src('src/routine/dayCompleteImage.js')), /stepBarWidths\(/.test(src('src/recap/recapImage.js'))], [true, true])
const cartaoLeitura = src('src/bible/verseCardImage.js')
check('"Salvar imagem" do cartão da leitura funciona no iPhone (saveBlobAsFile)', /return saveBlobAsFile\(blob, 'versiculo\.png'\)/.test(cartaoLeitura), true)
check('trecho longo: a letra desce até um mínimo e o fim sai com "…"', [/const MIN_SIZE = 26/.test(cartaoLeitura), /\\u2026\\u201D/.test(cartaoLeitura)], [true, true])
check('selo em inglês: o nome do bloco cabe antes da posição', /const kickerRoom = w - 92 - posW - 24/.test(src('src/gamification/achievementImage.js')), true)
const share = src('src/utils/shareImage.js')
check('compartilhar: só o cancelamento é desistência; outro erro salva o arquivo', [/err\?\.name === 'AbortError'\) return 'cancelled'/.test(share), /return saveBlobAsFile\(blob, fileName, \{ title \}\)/.test(share)], [true, true])
check('os cinco cartões usam o mesmo compartilhar', ['src/home/verseShareImage.js', 'src/routine/dayCompleteImage.js', 'src/recap/recapImage.js', 'src/bible/verseCardImage.js', 'src/gamification/achievementImage.js'].map(f => /shareImageBlob\(blob/.test(src(f))), [true, true, true, true, true])
const semana = src('src/screens/WeeklySummaryPrayerGroupScreen.jsx')
check('semana: trava contra toque duplo (antes do return) e copia o texto quando não compartilha', [semana.indexOf('const sharingRef = useRef(false)') < semana.indexOf('if (!current) return null'), /navigator\.clipboard\?\.writeText\(text\)/.test(semana)], [true, true])
check('conquista sem nome no cartão (família)', familyCelebrationPhrase('leitura', { nome: null, value: 10, sinceMonth: null }), 'Você marcou 10 capítulos como lidos.')
check('conquista com nome na tela continua igual', familyCelebrationPhrase('leitura', { nome: 'Ana', value: 10, sinceMonth: null }), 'Parabéns, Ana. Você marcou 10 capítulos como lidos.')
check('bloco completo sem nome no cartão', blockCelebrationPhrase('lei', { nome: null, ultimoLivro: null }), 'Você completou todos os 5 livros de Lei.')
check('o cartão da conquista usa a frase sem nome', /phrase: view\.sharePhrase \?\? view\.phrase/.test(src('src/screens/NovaConquistaScreen.jsx')), true)

// ── Painel e medição ──
check('celular Cubot não é robô', isAutomatedUserAgent('Mozilla/5.0 (Linux; Android 11; CUBOT P50) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36'), false)
check('robôs continuam fora', ['Googlebot/2.1', 'Mozilla/5.0 (compatible; bingbot/2.0)', 'facebookexternalhit/1.1'].map(isAutomatedUserAgent), [true, true, true])
check('pré-carregamento e prévia são reconhecidos', [isPrefetchRequest({ 'sec-purpose': 'prefetch;prerender' }), isPrefetchRequest({ purpose: 'preview' }), isPrefetchRequest({})], [true, true, false])
const agora = Date.UTC(2026, 11, 26)
check('id do aparelho no funil: formato antigo vale a partir de agora', freshDeviceId('3f2a9c1e-1111-2222-3333-444455556666', agora), { id: '3f2a9c1e-1111-2222-3333-444455556666', at: agora })
check('id do aparelho: com menos de 90 dias continua', freshDeviceId(JSON.stringify({ id: 'abc', at: agora - 10 * 86400000 }), agora)?.id, 'abc')
check('id do aparelho: com 90 dias ou mais, troca', freshDeviceId(JSON.stringify({ id: 'abc', at: agora - 90 * 86400000 }), agora), null)
check('o funil usa o id com validade', /freshDeviceId\(localStorage\.getItem\(DEVICE_KEY\), now\)/.test(src('src/analytics/onboardingEvents.js')), true)
check('entrada no app: "Passo N de 3" nas três telas', [/<OnboardingStepBar n=\{n\}/.test(src('src/screens/OnboardingFlow.jsx')), /stepBar && <OnboardingStepBar/.test(src('src/screens/ChooseStartScreen.jsx')), (src('src/screens/OnboardingPlans.jsx').match(/stepBar && <OnboardingStepBar/g) || []).length], [true, true, 2])

// ── Plano e "No original" ──
check('"No original" listado como Premium na assinatura', [PREMIUM_FEATURES.includes('original'), (tr.match(/        original: '/g) || []).length], [true, 2])
check('tempo de leitura: a média de verdade e o máximo', [/average: leituraPace\?\.average \?\? null/.test(src('src/screens/MeuPlanoScreen.jsx')), /average: leituraPace\?\.average \?\? null/.test(src('src/screens/MeuPlanoGratisScreen.jsx')), bothLangs('mlTimeValueMax')], [true, true, 2])
check('mãos-livres: textos de "leitura já feita" e "dia sem leitura" nos dois idiomas', [bothLangs('readingOffDone'), bothLangs('readingOffRest')], [2, 2])

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1) }
console.log('\nTudo certo.')
