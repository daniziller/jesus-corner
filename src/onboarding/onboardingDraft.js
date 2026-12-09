// Respostas do questionário inicial devolvidas a ele quando a pessoa volta
// do cadastro (A-x4 da varredura). Antes, Voltar no cadastro recomeçava o
// questionário do zero e todas as respostas se perdiam. Arquivo sem
// imports, para poder ser testado em Node: quem chama passa os padrões.
//
// `answers`: o objeto que o OnboardingFlow entrega em onFinish.
// `defaults`: { prayerMinutes, readingMinutes, reflectionMinutes, reminderKey, weeklyDays }.
// `reminders`: o mapa REMINDERS ({ morning: { hour, minute }, ... }).
// Devolve o estado inicial de cada pergunta.
export function restoreOnboardingState(answers, defaults, reminders) {
  if (!answers || typeof answers !== 'object') {
    return { ...defaults, history: null, pains: [], startChoice: null, trial: null, restored: false }
  }
  const num = (v, d) => (Number.isFinite(v) ? v : d)
  // O lembrete vai nas respostas como { hour, minute }; a pergunta guarda a
  // chave (morning/midday/night). null = a pessoa pulou o lembrete.
  let reminderKey = defaults.reminderKey
  if (answers.reminder === null) reminderKey = null
  else if (answers.reminder) {
    const found = Object.entries(reminders).find(([, r]) => r.hour === answers.reminder.hour && r.minute === answers.reminder.minute)
    if (found) reminderKey = found[0]
  }
  const order = answers.startOrder ?? 'biblical'
  const startChoice = answers.startBook || order !== 'biblical'
    ? { book: answers.startBook ?? null, order }
    : null
  return {
    history: answers.history ?? null,
    pains: Array.isArray(answers.pains) ? answers.pains : [],
    prayerMinutes: num(answers.prayerMinutes, defaults.prayerMinutes),
    readingMinutes: num(answers.readingMinutes, defaults.readingMinutes),
    reflectionMinutes: num(answers.reflectionMinutes, defaults.reflectionMinutes),
    reminderKey,
    weeklyDays: answers.weeklyDays && typeof answers.weeklyDays === 'object' ? answers.weeklyDays : defaults.weeklyDays,
    startChoice,
    // Teste grátis escolhido no fim (true/false; null = ainda não passou lá).
    trial: typeof answers.trial === 'boolean' ? answers.trial : null,
    restored: true,
  }
}
