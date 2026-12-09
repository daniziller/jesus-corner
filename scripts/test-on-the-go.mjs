// Modo "Prefiro só ouvir" e a gravação da NAA: os capítulos no formato da
// API.Bible, o endpoint do áudio (validação e resposta), o progresso, os
// avisos falados e as telas que usam isso. Não chama a API.
// node scripts/test-on-the-go.mjs
import { readFileSync } from 'node:fs'
import { USFM_CODES, usfmForBook } from '../src/data/usfmCodes.js'
import { NAA_AUDIO_BIBLE_ID, parseChapterId, audioPayload } from '../api/_lib/bibleAudio.js'
import {
  chapterIdsFor, isLinkFresh, chapterProgress, fumsBeaconUrl, stripHtml, phaseGuidance, readingRef, minutesLabel, lastMinuteWarns,
  clampStepMinutes, readingEstimateMinutes, handsFreeChoices, handsFreeSteps, handsFreeTotal, totalLabel,
} from '../src/audio/onTheGoMath.js'
import { REFLECTION_DATA } from '../src/data/reflectionGuide.js'
import { BIBLE_AUDIO } from '../src/data/bibleVersions.js'
import { STRINGS } from '../src/i18n/translations.js'

let failures = 0
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  if (!ok) failures++
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${ok ? '' : `\n     got:  ${JSON.stringify(got)}\n     want: ${JSON.stringify(want)}`}`)
}
const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

// 1. Livros → códigos USFM (um lugar só, também para o gerador do texto).
check('66 códigos, sem repetir', [USFM_CODES.length, new Set(USFM_CODES).size], [66, 66])
check('pelo nome em português ou inglês', [usfmForBook('Gênesis'), usfmForBook('Genesis'), usfmForBook('Cântico dos Cânticos'), usfmForBook('1 João'), usfmForBook('Apocalipse'), usfmForBook('Livro X')], ['GEN', 'GEN', 'SNG', '1JN', 'REV', null])
check('gerador usa a mesma tabela', /from '\.\.\/src\/data\/usfmCodes\.js'/.test(read('scripts/build-bible-text.mjs')) && !/const USFM_CODES = \[/.test(read('scripts/build-bible-text.mjs')), true)

// 2. Capítulos de uma sessão.
check('sessão de vários capítulos', chapterIdsFor({ book: 'Gênesis', bookEn: 'Genesis', chStart: 3, chEnd: 5 }), ['GEN.3', 'GEN.4', 'GEN.5'])
check('um capítulo só', chapterIdsFor({ book: 'Salmos', chStart: 23, chEnd: 23 }), ['PSA.23'])
check('sem chEnd vale o chStart', chapterIdsFor({ book: 'Rute', chStart: 2 }), ['RUT.2'])
check('livro só em inglês', chapterIdsFor({ bookEn: 'Jude', chStart: 1, chEnd: 1 }), ['JUD.1'])
check('sessão sem capítulos ou livro desconhecido', [chapterIdsFor({ book: 'Gênesis', chStart: null }), chapterIdsFor({ book: 'X', chStart: 1 }), chapterIdsFor(null), chapterIdsFor({ book: 'Gênesis', chStart: 4, chEnd: 2 })], [[], [], [], []])

// 3. Endpoint: só capítulos válidos chegam à API; a resposta vira { url, ... }.
check('id da NAA em áudio', NAA_AUDIO_BIBLE_ID, 'ebc642c4583c4ea1-01')
check('capítulo válido', [parseChapterId('GEN.1'), parseChapterId(' PSA.150 '), parseChapterId('1JN.5')], [{ book: 'GEN', chapter: 1, id: 'GEN.1' }, { book: 'PSA', chapter: 150, id: 'PSA.150' }, { book: '1JN', chapter: 5, id: '1JN.5' }])
check('capítulo inválido', ['GEN.0', 'GEN.151', 'XXX.1', 'gen.1', 'GEN', 'GEN.1/../x', '', null, undefined, 'GEN.01a'].map(parseChapterId), Array(10).fill(null))
check('resposta da API', audioPayload({ data: { resourceUrl: 'https://s3.example/GEN_001.mp3?sig', expiresAt: '1796823945', copyright: '(p) 2023 SBB' }, meta: { fumsToken: 'tok' } }),
  { url: 'https://s3.example/GEN_001.mp3?sig', expiresAt: 1796823945, copyright: '(p) 2023 SBB', fumsToken: 'tok' })
check('resposta sem link ou com link http', [audioPayload({ data: {} }), audioPayload({ data: { resourceUrl: 'http://x' } }), audioPayload(null)], [null, null, null])
const endpoint = read('api/bible-audio.js')
check('endpoint exige login', /supabase\.auth\.getUser\(\)/.test(endpoint) && /status\(401\)/.test(endpoint), true)
check('endpoint usa a chave só no servidor', /process\.env\.API_BIBLE_KEY/.test(endpoint) && /'api-key': API_KEY/.test(endpoint) && /status\(503\)/.test(endpoint), true)
check('endpoint valida antes de chamar a API', endpoint.indexOf('parseChapterId(') < endpoint.indexOf('fetch('), true)

// 4. Link guardado, progresso e aviso de uso.
check('link ainda serve', [isLinkFresh({ url: 'u', expiresAt: 1000 }, 800), isLinkFresh({ url: 'u', expiresAt: 1000 }, 900), isLinkFresh({ url: 'u', expiresAt: null }, 0), isLinkFresh(null, 0)], [true, false, false, false])
check('progresso da sequência', [chapterProgress(0, 2, 30, 60), chapterProgress(1, 2, 60, 60), chapterProgress(1, 2, 0, NaN), chapterProgress(0, 0, 1, 1)], [0.25, 1, 0.5, 0])
check('aviso de uso (FUMS)', [fumsBeaconUrl('a b', 'd1', 's1'), fumsBeaconUrl(null, 'd', 's')], ['https://fums.api.bible/f3?t=a%20b&dId=d1&sId=s1', null])

// 5. O que a voz fala.
check('sem HTML', stripHtml('Comece focando em <b>quem Deus é</b>,  não  no resto.'), 'Comece focando em quem Deus é, não no resto.')
const g = phaseGuidance(REFLECTION_DATA[0], 'pt')
check('orientação da etapa começa pelo título e lê os passos', [g.startsWith('Reviver. '), g.includes('relembre os fatos.'), /<|>/.test(g)], [true, true, false])
check('orientação em inglês', phaseGuidance(REFLECTION_DATA[0], 'en').startsWith('Recall. '), true)
const apply = phaseGuidance(REFLECTION_DATA[2], 'pt')
check('na voz, sem pedir pra escrever', [apply.includes('Escreva'), apply.includes('Guarde uma frase curta')], [false, true])
check('cartão com texto próprio para a voz', phaseGuidance({ title: { pt: 'Súplicas' }, description: { pt: 'Um toque marca.' }, audioDescription: { pt: 'Leve seus pedidos' }, steps: { pt: [] } }, 'pt'), 'Súplicas. Leve seus pedidos.')
check('Súplicas na voz não fala de toque', /Um toque/.test(read('src/components/acts/ActsCard.jsx').split('audioDescription')[1].slice(0, 200)), false)
check('falta um minuto', [lastMinuteWarns([0, 60, 120, 180], 240), lastMinuteWarns([0, 120, 240], 480), lastMinuteWarns([0, 60, 120], 180), lastMinuteWarns([0, 60], 120), lastMinuteWarns([0, 180, 360], 600)], [false, true, false, false, true])
check('nome da leitura', [readingRef({ book: 'Gênesis', bookEn: 'Genesis', chStart: 3, chEnd: 5 }, 'pt'), readingRef({ book: 'Gênesis', bookEn: 'Genesis', chStart: 3, chEnd: 5 }, 'en'), readingRef({ book: 'Salmos', chStart: 23, chEnd: 23 }, 'pt')], ['Gênesis 3 a 5', 'Genesis 3 to 5', 'Salmos 23'])
check('minutos', [minutesLabel(1, 'pt'), minutesLabel(10, 'pt'), minutesLabel(1, 'en'), minutesLabel(0.2, 'en')], ['1 minuto', '10 minutos', '1 minute', '1 minute'])
const keys = ['firstStepDetail', 'nextStepDetail', 'phaseFirst', 'phaseNext', 'lastMinute_prayer', 'lastMinute_reflection', 'readingIntroRecorded', 'recordedCredit']
check('textos novos nos dois idiomas', ['pt', 'en'].map(l => keys.filter(k => !STRINGS[l].handsFree[k])), [[], []])
check('aviso com detalhe', STRINGS.pt.handsFree.nextStepDetail.replace('{step}', 'Leitura').replace('{detail}', 'Gênesis 3 a 5'), 'A seguir: Leitura, Gênesis 3 a 5.')
check('aviso de direitos da gravação', [BIBLE_AUDIO.pt.short, BIBLE_AUDIO.pt.attribution.includes('Sociedade Bíblica do Brasil'), 'en' in BIBLE_AUDIO], ['NAA', true, false])

// 6. As telas.
const hf = read('src/screens/HandsFreeScreen.jsx')
check('mãos-livres: som antes de cada aviso', /playChime\(\)\.then/.test(hf) && /announce\(line\)/.test(hf), true)
check('mãos-livres: lê a orientação de cada etapa', /phaseGuidance\(data\[pi\], lang\)/.test(hf) && /phaseGuidance\(data\[0\], lang\)/.test(hf), true)
check('mãos-livres: avisa o último minuto', /lastMinute_\$\{kind\}/.test(hf) && /lastMinuteWarns\(bounds, total\)/.test(hf), true)
check('mãos-livres: leitura pela gravação, com a voz de reserva', /playRecordedChapters\(ids/.test(hf) && /onError:[\s\S]{0,200}readSpoken\(/.test(hf), true)
check('mãos-livres: botões do fone e do carro', ["'play'", "'pause'", "'nexttrack'"].every(a => hf.includes(a)) && /mediaSession/.test(hf), true)
check('mãos-livres: sem a pausa fixa de 5 s', /TRANSITION_SECONDS/.test(hf), false)
const player = read('src/components/BibleAudioPlayer.jsx')
check('ouvir o capítulo: gravação para todos em português', /recordedAudioFor\(lang\) \? chapterIdsFor\(session\)/.test(player) && !/hasPremium[\s\S]{0,40}recordedAudioFor/.test(player), true)
check('ouvir o capítulo: segue pela voz se a gravação falhar', /onError:[\s\S]{0,120}playSpoken\(reqId, session\.chStart \+ i\)/.test(player), true)
check('ouvir o capítulo: mostra o aviso de direitos', /recordedCredit/.test(player), true)
check('gravação e voz no mesmo <audio>', /sharedAudioElement/.test(read('src/audio/recordedBible.js')) && /export function sharedAudioElement/.test(read('src/audio/premiumSpeech.js')), true)

// Tela de começar: escolher etapas e minutos, com o total.
check('minutos: limites de oração (4–60) e reflexão (3–60)', [clampStepMinutes('prayer', 2), clampStepMinutes('prayer', 75), clampStepMinutes('reflection', 1), clampStepMinutes('reflection', 12.4), clampStepMinutes('reading', 5)], [4, 60, 3, 12, null])
check('leitura: estimativa pelas palavras (150 por minuto)', [readingEstimateMinutes({ chStart: 42, chEnd: 42, words: 900 }), readingEstimateMinutes({ chStart: 1, chEnd: 2, words: 1249 }), readingEstimateMinutes({ chStart: 3, chEnd: 4 })], [6, 8, 8])
check('leitura: sem leitura hoje → null', [readingEstimateMinutes(null), readingEstimateMinutes({ needsThemePick: true }), readingEstimateMinutes({ type: 'reflection', chStart: 1 }), readingEstimateMinutes({ chStart: null })], [null, null, null, null])
const defaults = { enabled: { prayer: true, reading: true, reflection: false }, minutes: { prayer: 10, reflection: 8 } }
check('escolhas: sem nada salvo, o plano', handsFreeChoices(null, defaults), { enabled: { prayer: true, reading: true, reflection: false }, minutes: { prayer: 10, reflection: 8 } })
check('escolhas: o salvo vence o plano, e é corrigido', handsFreeChoices(JSON.stringify({ enabled: { reflection: true, prayer: false }, minutes: { prayer: 2, reflection: 15 } }), defaults), { enabled: { prayer: false, reading: true, reflection: true }, minutes: { prayer: 4, reflection: 15 } })
check('escolhas: salvo quebrado → o plano', handsFreeChoices('{oops', defaults).minutes, { prayer: 10, reflection: 8 })
const all = { enabled: { prayer: true, reading: true, reflection: true }, minutes: { prayer: 10, reflection: 8 } }
check('etapas na ordem; sem leitura hoje a Leitura sai', [handsFreeSteps(all, 6), handsFreeSteps(all, null)], [['prayer', 'reading', 'reflection'], ['prayer', 'reflection']])
check('total: soma só as etapas ligadas', [handsFreeTotal(all, 6), handsFreeTotal({ ...all, enabled: { ...all.enabled, prayer: false } }, 6), handsFreeTotal({ ...all, enabled: { prayer: false, reading: false, reflection: false } }, 6)], [24, 14, 0])
check('total em destaque: min e h', [totalLabel(24), totalLabel(60), totalLabel(65), totalLabel(130)], ['24 min', '1 h', '1 h 05 min', '2 h 10 min'])
check('mãos-livres: tela de começar com etapas, minutos e total', /role="switch"/.test(hf) && /bumpMinutes\(s, -1\)/.test(hf) && /totalLabel\(total\)/.test(hf) && /jc_hands_free_prefs/.test(hf), true)
check('textos novos nas duas línguas', ['totalTime', 'stepsMany', 'readingAuto', 'readingNone', 'lessMinute', 'moreMinute', 'pickOne'].every(k => STRINGS.pt.handsFree[k] && STRINGS.en.handsFree[k]), true)

console.log(failures ? `\n${failures} falha(s)` : '\nTudo certo')
process.exit(failures ? 1 : 0)
