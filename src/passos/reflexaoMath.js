// reflexaoMath.js — a parte pura da reflexão com perguntas (handoff-
// passos-pedidos-53-54 §5, S4): uma pergunta por vez. As perguntas são as
// de sempre — duas geradas do trecho, opcionais, e a terceira, fixa, que
// vira a frase do dia. Sem as geradas (não há trecho, ou a geração falhou)
// fica só a fixa.
import { tr } from '../i18n/tr.js'

const tx = (lang, key, vars) => tr(lang, `passosTx.${key}`, vars)

// A lista de perguntas do dia: as geradas (nenhuma ou duas) e, por último,
// a fixa.
// `fromStudyIndex`: a posição (entre as geradas) que veio do estudo do
// capítulo que a pessoa abriu hoje — ganha a marca "do estudo do capítulo".
export function reflectionQuestions(generated, fixed, fromStudyIndex = -1) {
  return [
    ...(generated ?? []).filter(Boolean).map((text, i) => ({ text, fixed: false, ...(i === fromStudyIndex ? { fromStudy: true } : null) })),
    { text: fixed, fixed: true },
  ]
}

// As duas perguntas do trecho, com a segunda trocada pela pergunta do
// estudo do capítulo (aberto hoje), quando há uma. Devolve as perguntas e
// em que posição está a do estudo (-1 sem ela).
export function withStudyQuestion(pair, studyQuestion) {
  const q = String(studyQuestion ?? '').trim()
  if (!q || !Array.isArray(pair) || !pair.length) return { questions: pair, fromStudyIndex: -1 }
  return { questions: [pair[0], q], fromStudyIndex: 1 }
}

// O começo do que foi escrito, pra linha de uma pergunta já respondida: a
// primeira linha com texto; sem nada, "Sem resposta".
export function answerPreview(text, lang = 'pt') {
  const line = String(text ?? '').split('\n').map(l => l.trim()).find(Boolean)
  return line || tx(lang, 'noAnswer')
}

// O botão laranja na última pergunta: "Terminar o dia" — ou "Terminar a
// reflexão" quando ainda falta outro passo de hoje (a reflexão foi feita
// fora de ordem).
export function reflectionFinishLabel(todaysSteps, dayEntry, lang = 'pt') {
  const pending = (todaysSteps ?? []).some(k => k !== 'reflection' && !dayEntry?.[k])
  return tx(lang, pending ? 'finishReflection' : 'finishDay')
}

// Tudo o que a tela mostra para a pergunta `current` (índice). `answers`:
// o que foi escrito em cada uma, na mesma ordem.
export function reflectionView({ questions, current, answers = [], todaysSteps, dayEntry, lang = 'pt' }) {
  const total = questions.length
  const idx = Math.min(Math.max(0, current), total - 1)
  const q = questions[idx]
  const last = idx === total - 1
  const row = i => ({ index: i, n: i + 1, text: questions[i].text })
  // Na última, as anteriores com o começo da resposta — tocar volta a ela.
  // Antes disso, as que ainda faltam, só para ler.
  const rows = last
    ? questions.slice(0, idx).map((_, i) => ({ ...row(i), sub: answerPreview(answers[i], lang), tappable: true }))
    : questions.slice(idx + 1).map((item, j) => ({ ...row(idx + 1 + j), sub: tx(lang, item.fixed ? 'becomesPhrase' : item.fromStudy ? 'fromStudy' : 'optional'), tappable: false }))
  return {
    index: idx,
    last,
    // Vira maiúscula por CSS.
    label: `${tx(lang, 'questionOf', { n: idx + 1, total })}${q.fixed ? tx(lang, 'yourPhraseSuffix') : q.fromStudy ? tx(lang, 'fromStudySuffix') : ''}`,
    markers: questions.map((_, i) => i === idx),
    question: q.text,
    placeholder: tx(lang, q.fixed ? 'phrasePh' : 'answerPh'),
    // "Trocar" troca só a pergunta atual; a fixa não se troca.
    secondary: q.fixed ? null : tx(lang, 'swap'),
    // Avançar com o campo vazio é permitido em todas.
    primary: last ? reflectionFinishLabel(todaysSteps, dayEntry, lang) : tx(lang, 'nextQuestion'),
    list: rows.length ? { title: tx(lang, last ? 'answered' : 'later'), rows } : null,
  }
}

// O cartão areia do trecho: o que a pessoa marcou na leitura de hoje ou,
// sem marcação, o primeiro versículo do que acabou de ler (num dia de
// estudo, o trecho do estudo). Sem texto, o cartão não aparece.
export function passageCard({ reference, text, marked }, lang = 'pt') {
  const clean = String(text ?? '').trim()
  if (!reference || !clean) return null
  return {
    // Vira maiúscula por CSS.
    label: tx(lang, marked ? 'passageMarked' : 'passageRead', { ref: reference }),
    text: `"${clean}"`,
  }
}

// As duas perguntas geradas e as respostas num texto corrido só — é a nota
// do dia na Biblioteca (a mesma chave da reflexão livre). Pergunta sem
// resposta não entra.
export function combineQaText(questions, answers) {
  return (questions ?? [])
    .map((q, i) => (q && String(answers?.[i] ?? '').trim() ? `${q}\n${answers[i].trim()}` : null))
    .filter(Boolean)
    .join('\n\n')
}

// A nota do dia quando a Reflexão grava: soma ao que já estava guardado, em
// vez de trocar tudo — quem reflete duas vezes no mesmo dia (outro capítulo,
// outras perguntas) fica com as duas.
//   saved   — o texto guardado agora;
//   written — { pergunta: resposta } do que ESTA visita à tela já gravou;
//   entries — [{ question, answer }] a gravar agora.
// Só o bloco que esta visita escreveu é trocado (a resposta continuou) ou
// tirado (a pessoa a apagou); o de antes nunca muda. Devolve { text, written }.
export function mergeDayNote(saved, written, entries) {
  let text = String(saved ?? '')
  const next = { ...(written ?? {}) }
  for (const { question, answer } of entries ?? []) {
    if (!question) continue
    const clean = String(answer ?? '').trim()
    const before = next[question] ?? ''
    if (clean === before) continue
    const block = clean ? `${question}\n${clean}` : ''
    const at = before ? blockIndex(text, `${question}\n${before}`) : -1
    if (at >= 0) {
      const head = text.slice(0, at)
      const tail = text.slice(at + question.length + 1 + before.length)
      text = block ? `${head}${block}${tail}` : [head.trimEnd(), tail.trimStart()].filter(Boolean).join('\n\n')
    } else if (block && blockIndex(text, block) < 0) {
      text = [text.trimEnd(), block].filter(Boolean).join('\n\n')
    }
    if (clean) next[question] = clean
    else delete next[question]
  }
  return { text, written: next }
}

// Onde um bloco inteiro ("pergunta\nresposta") está no texto; o último, se
// houver mais de um. Um pedaço no meio de outra resposta não conta.
function blockIndex(text, block) {
  let at = text.lastIndexOf(block)
  while (at >= 0) {
    const end = at + block.length
    const starts = at === 0 || text.slice(0, at).endsWith('\n\n')
    const ends = end === text.length || /^\s*(\n\s*\n|$)/.test(text.slice(end))
    if (starts && ends) return at
    at = at > 0 ? text.lastIndexOf(block, at - 1) : -1
  }
  return -1
}

// A folha livre do dia ao gravar. `known`: o que estava guardado quando a
// folha abriu (null = ainda não chegou). Se a nota guardada é outra — chegou
// depois, ou mudou em outro lugar —, o texto novo vai embaixo dela.
export function mergeFreeNote(saved, known, text) {
  const current = String(saved ?? '')
  const written = String(text ?? '')
  if (written === known) return current
  if (known === current || !current.trim() || written.includes(current)) return written
  return written.trim() ? `${current.trimEnd()}\n\n${written}` : current
}
