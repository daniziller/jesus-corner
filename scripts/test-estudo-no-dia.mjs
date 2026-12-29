// Estudos ligados ao dia a dia: o convite "Entender este capítulo" no fim
// da leitura, a pergunta do estudo na Reflexão, os capítulos do dia de
// estudo contando como lidos e o estudo no "Continuar meu plano".
import { readFileSync } from 'node:fs'
import { studyDayChapterKeys, nextGuidedIdxAfterStudy } from '../src/studies/studyDayMath.js'
import { studyTeaser, studiedToday, withStudied, studiedChapterIn } from '../src/original/chapterStudyMath.js'
import { reflectionQuestions, withStudyQuestion, reflectionView } from '../src/passos/reflexaoMath.js'

let falhas = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) falhas++
  console.log(`${ok ? 'OK ' : 'FALHOU'}  ${label}${ok ? '' : `\n   esperado: ${JSON.stringify(expected)}\n   veio:     ${JSON.stringify(actual)}`}`)
}
const src = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

// 2. Capítulos do dia do estudo
check('capítulos: um só', studyDayChapterKeys({ book: 'João', chStart: 3, chEnd: 3 }), ['João:3'])
check('capítulos: trecho', studyDayChapterKeys({ book: 'Filipenses', chStart: 3, chEnd: 4 }), ['Filipenses:3', 'Filipenses:4'])
check('capítulos: sem chEnd usa o início', studyDayChapterKeys({ book: 'Rute', chStart: 2 }), ['Rute:2'])
check('capítulos: além do livro, nada', studyDayChapterKeys({ book: 'Rute', chStart: 4, chEnd: 5 }), [])
check('capítulos: livro desconhecido, nada', studyDayChapterKeys({ book: 'Ruth', chStart: 1, chEnd: 1 }), [])
check('capítulos: sem dia, nada', studyDayChapterKeys(null), [])
check('capítulos: ao contrário, nada', studyDayChapterKeys({ book: 'João', chStart: 5, chEnd: 3 }), [])

// 3. Próximo passo depois do estudo, no modo guiado
const steps = ['prayer', 'reading', 'study', 'reflection']
check('guiado: depois do estudo vem a reflexão', nextGuidedIdxAfterStudy(steps, 2, { prayer: true, reading: true, study: true }), 3)
check('guiado: reflexão já feita → fim do dia', nextGuidedIdxAfterStudy(steps, 2, { prayer: true, reading: true, study: true, reflection: true }), -1)
check('guiado: estudo antes da leitura pula o que já foi feito', nextGuidedIdxAfterStudy(['study', 'prayer', 'reading'], 0, { prayer: true }), 2)

// 1. Convite e pergunta do estudo
const estudo = { contexto: 'O capítulo se passa logo depois da Páscoa. Tem duas partes.', leituras: { pergunta: 'O que Jesus quis dizer?' } }
check('convite: primeira frase e pergunta', studyTeaser(estudo), { intro: 'O capítulo se passa logo depois da Páscoa.', question: 'O que Jesus quis dizer?' })
check('convite: "cap." e "v." não cortam a frase', studyTeaser({ contexto: 'Terminada a tenda (cap. 36), Bezalel faz a arca, como no v. 1. Depois, a mesa.' }).intro, 'Terminada a tenda (cap. 36), Bezalel faz a arca, como no v. 1.')
check('convite: sem estudo, nada', studyTeaser(null), null)
check('convite: frase longa é cortada', studyTeaser({ contexto: 'palavra '.repeat(40) }).intro.length <= 180, true)
check('hoje: guarda o capítulo', withStudied(null, '2026-12-26', 'João:3'), { day: '2026-12-26', keys: ['João:3'] })
check('hoje: não repete', withStudied({ day: '2026-12-26', keys: ['João:3'] }, '2026-12-26', 'João:3').keys, ['João:3'])
check('hoje: de ontem não vale', studiedToday({ day: '2026-12-25', keys: ['João:3'] }, '2026-12-26'), [])
check('hoje: capítulo do trecho lido', studiedChapterIn(['João:4'], 'João', 3, 5), 4)
check('hoje: outro livro não conta', studiedChapterIn(['Marcos:4'], 'João', 3, 5), null)
const merged = withStudyQuestion(['P1', 'P2'], 'Do estudo?')
check('reflexão: a pergunta do estudo entra como a segunda', merged, { questions: ['P1', 'Do estudo?'], fromStudyIndex: 1 })
check('reflexão: sem pergunta do estudo, nada muda', withStudyQuestion(['P1', 'P2'], null), { questions: ['P1', 'P2'], fromStudyIndex: -1 })
const lista = reflectionQuestions(merged.questions, 'Fixa', merged.fromStudyIndex)
check('reflexão: marca a pergunta do estudo', lista.map(q => !!q.fromStudy), [false, true, false])
check('reflexão: rótulo diz de onde veio', reflectionView({ questions: lista, current: 1 }).label, 'Pergunta 2 de 3 · do estudo do capítulo')

// Estrutura
const app = src('src/App.jsx')
check('App: concluir o dia do estudo marca os capítulos', /handleStudyDayCompleted[\s\S]{0,300}markStudyChaptersRead\(studyDayChapterKeys/.test(app), true)
check('App: o estudo encadeia no modo guiado', app.includes('studyStepChains()') && app.includes('nextGuidedIdxAfterStudy('), true)
check('Leitura: convite no fim do texto', src('src/screens/ReadingBlockView.jsx').includes("t('reading.teaserLabel'"), true)
check('Folha do estudo: guarda que foi aberto hoje', src('src/screens/ChapterStudySheet.jsx').includes('markChapterStudied('), true)
check('Reflexão: usa a pergunta do estudo', src('src/screens/ReflectionScreen.jsx').includes('withStudyQuestion('), true)
const tr = src('src/i18n/translations.js')
check('textos nos dois idiomas', ['teaserLabel', 'teaserQuestion', 'teaserCta', 'fromStudySuffix'].map(k => (tr.match(new RegExp(`${k}:`, 'g')) || []).length), [2, 2, 2, 2])

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1) }
