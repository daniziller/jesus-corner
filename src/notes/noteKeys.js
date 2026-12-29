// noteKeys.js — o formato das chaves e das entradas do mapa de notas
// (user_data.notes), sem I/O: notesStore.js reexporta tudo daqui; a
// Biblioteca e os testes leem direto.

// Desmonta uma chave de volta no que ela representa — usado pela
// Biblioteca (bibliotecaMath.js) pra saber de que tipo é cada anotação,
// sem duplicar o conhecimento do formato da chave.
// application:pinned nunca deve aparecer no histórico — não é uma entrada
// por dia, é só o valor "fixado" no card da Home (ver
// reflection/applicationPhraseStore.js); por isso o type 'unknown', o
// mesmo que a Biblioteca já deixa de fora da lista.
export function parseNoteKey(key) {
  if (key === 'application:pinned') return { type: 'unknown' }
  const dailyApplication = key.match(/^application:(\d{4}-\d{2}-\d{2})$/)
  if (dailyApplication) return { type: 'application-phrase', date: dailyApplication[1] }
  const daily = key.match(/^reflection:(\d{4}-\d{2}-\d{2})$/)
  if (daily) return { type: 'daily-reflection', date: daily[1] }
  // Retrospectiva do mês guardada na Biblioteca (quadro 17b).
  const recap = key.match(/^recap:(\d{4}-\d{2})$/)
  if (recap) return { type: 'recap', month: recap[1] }
  const bookReflection = key.match(/^(.+):reflection$/)
  if (bookReflection) return { type: 'book-reflection', book: bookReflection[1] }
  const reading = key.match(/^(.+):(\d+)-(\d+)$/)
  if (reading) return { type: 'reading', book: reading[1], chStart: Number(reading[2]), chEnd: Number(reading[3]) }
  return { type: 'unknown' }
}

// Entradas guardadas antes desta versão eram string pura (só o texto); a
// partir de agora viram { text, updatedAt } pra dar pra ordenar o histórico
// por data (ver bibliotecaMath.js). Essas duas funções aceitam os dois
// formatos na leitura, então notas antigas continuam funcionando.
export function noteTextOf(entry) {
  if (entry == null) return ''
  return typeof entry === 'string' ? entry : entry.text ?? ''
}
export function noteUpdatedAtOf(entry) {
  return (typeof entry === 'object' && entry?.updatedAt) || null
}
// Só a frase de aplicação usa isso — o título da sessão de leitura do dia
// em que ela foi escrita, gravado junto na hora (ver ReflectionScreen.jsx),
// pra ApplicationPhrasesScreen.jsx conseguir mostrar "escrita lendo X" sem
// precisar tentar reconstruir isso depois a partir só da data.
export function noteSessionTitleOf(entry) {
  return (typeof entry === 'object' && entry?.sessionTitle) || null
}
// "Me lembrar às 18h" (quadro antigo 29b, só a frase de aplicação) —
// intenção gravada junto da frase num campo que ainda existe no dado,
// mas não tem mais controle de UI pra ligar (saiu do pacote 36-37/37a,
// que não mostra esse toggle) nem entrega de aviso implementada.
export function noteReminderRequestedOf(entry) {
  return (typeof entry === 'object' && !!entry?.reminderRequested) || false
}

// As anotações que falam de um texto: a dele mesmo e as de trechos maiores
// ou menores que passam por ele — até dez/2026 a leitura do plano guardava
// uma nota só para o trecho inteiro ("Gênesis:1-3"), e ela precisa aparecer
// em cada capítulo coberto. Cada uma continua na chave em que nasceu.
// `own` é a do texto aberto: vem sempre, mesmo vazia (é onde se escreve uma
// nova). As que têm texto primeiro, em ordem; `firstKey` passa na frente.
export function notesForPassage(notes, { book, chStart, chEnd }, firstKey = null) {
  const ownKey = `${book}:${chStart}-${chEnd}`
  const rows = Object.entries(notes ?? {}).flatMap(([key, entry]) => {
    const parsed = parseNoteKey(key)
    const text = noteTextOf(entry)
    if (key === ownKey || parsed.type !== 'reading' || parsed.book !== book || !text.trim()) return []
    return parsed.chStart <= chEnd && parsed.chEnd >= chStart ? [{ key, chStart: parsed.chStart, chEnd: parsed.chEnd, text, own: false }] : []
  })
  rows.push({ key: ownKey, chStart, chEnd, text: noteTextOf(notes?.[ownKey]), own: true })
  const rank = row => (row.key === firstKey ? 0 : row.text.trim() ? 1 : 2)
  return rows.sort((a, b) => rank(a) - rank(b) || a.chStart - b.chStart || a.chEnd - b.chEnd)
}
