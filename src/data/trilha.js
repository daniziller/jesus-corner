// trilha.js — a Trilha na montanha: 12 paradas (níveis) e 48 desafios, 4
// por parada. A conta (pontos, quando cada parada foi alcançada, quando
// cada desafio foi cumprido) é pura e vive em gamification/trilhaMath.js.
//
// Decisões da autora (dezembro de 2026):
//   - os pontos começam do zero no dia em que a pessoa entra na trilha
//     (user_data.journey.startedAt) — nada do que veio antes conta;
//   - ~12 meses pra chegar ao Horizonte usando o app todo dia
//     (≈440 pontos por semana);
//   - cada um escolhe se amigos veem o nível (profiles.trail_level).
//
// Tipos de desafio (`kind`, alvo `n`) — ver challengeMetAt em trilhaMath:
//   chapters     capítulos lidos pela primeira vez durante a trilha
//   minutes      minutos de sessão (oração, leitura, reflexão)
//   prayers      pedidos de outras pessoas pelos quais orou
//   prayerDays   dias com a oração do plano feita
//   planDays     dias com a leitura do plano feita
//   readStreak   dias seguidos com a leitura do plano feita
//   weekRead     dias com leitura na mesma semana (segunda a domingo)
//   weekPray     dias com oração na mesma semana
//   goalStreak   semanas seguidas na meta
//   goalWeeks    semanas na meta (no total)
//   books        livros terminados durante a trilha
//   gospel       um Evangelho inteiro
//   pauline      todas as cartas de Paulo
//   nt           o Novo Testamento inteiro
//   bible        a Bíblia inteira

export const TRILHA_STOPS = [
  { id: 'partida', pt: 'Partida', en: 'Trailhead', art: 'a', ao: 'à', de: 'da', min: 0 },
  { id: 'trilha', pt: 'Trilha', en: 'Trail', art: 'a', ao: 'à', de: 'da', min: 400 },
  { id: 'riacho', pt: 'Riacho', en: 'Creek', art: 'o', ao: 'ao', de: 'do', min: 1300 },
  { id: 'bosque', pt: 'Bosque', en: 'Woods', art: 'o', ao: 'ao', de: 'do', min: 2700 },
  { id: 'vale', pt: 'Vale', en: 'Valley', art: 'o', ao: 'ao', de: 'do', min: 4500 },
  { id: 'ponte', pt: 'Ponte', en: 'Bridge', art: 'a', ao: 'à', de: 'da', min: 6800 },
  { id: 'colina', pt: 'Colina', en: 'Hill', art: 'a', ao: 'à', de: 'da', min: 9800 },
  { id: 'planalto', pt: 'Planalto', en: 'Plateau', art: 'o', ao: 'ao', de: 'do', min: 13500 },
  { id: 'serra', pt: 'Serra', en: 'Ridge', art: 'a', ao: 'à', de: 'da', min: 18000 },
  { id: 'montanha', pt: 'Montanha', en: 'Mountain', art: 'a', ao: 'à', de: 'da', min: 23500 },
  { id: 'cume', pt: 'Cume', en: 'Summit', art: 'o', ao: 'ao', de: 'do', min: 30000 },
  { id: 'horizonte', pt: 'Horizonte', en: 'Horizon', art: 'o', ao: 'ao', de: 'do', min: 37500 },
]

export const TRILHA_LEVELS = TRILHA_STOPS.length

// Pontos do dia a dia.
export const TRILHA_POINTS = {
  chapter: 10,          // por capítulo lido pela primeira vez
  minute: 1,            // por minuto de sessão…
  minutesPerDayCap: 60, // …até 60 por dia
  prayer: 5,            // por pedido de outra pessoa
  planDay: 20,          // por dia com a leitura do plano feita
}

const c = (kind, n, pts, pt, en) => ({ kind, n, pts, pt, en })

// Quatro por parada, na ordem das paradas.
export const TRILHA_CHALLENGES = [
  [
    c('chapters', 1, 20, 'Leia seu primeiro capítulo', 'Read your first chapter'),
    c('prayerDays', 1, 20, 'Faça sua primeira oração', 'Say your first prayer'),
    c('minutes', 10, 20, '10 minutos com Deus', '10 minutes with God'),
    c('planDays', 1, 20, 'Complete um dia do plano', 'Complete one plan day'),
  ],
  [
    c('readStreak', 3, 50, '3 dias seguidos de leitura', '3 days of reading in a row'),
    c('chapters', 10, 50, '10 capítulos', '10 chapters'),
    c('prayers', 3, 50, 'Ore por 3 pedidos', 'Pray for 3 requests'),
    c('minutes', 30, 50, '30 minutos com Deus', '30 minutes with God'),
  ],
  [
    c('goalStreak', 1, 80, 'Primeira semana na meta', 'First week on target'),
    c('chapters', 25, 80, '25 capítulos', '25 chapters'),
    c('minutes', 60, 80, '1 hora com Deus', '1 hour with God'),
    c('weekRead', 5, 80, 'Leia 5 dias na mesma semana', 'Read 5 days in one week'),
  ],
  [
    c('prayers', 10, 100, 'Ore por 10 pedidos', 'Pray for 10 requests'),
    c('readStreak', 7, 100, '7 dias seguidos de leitura', '7 days of reading in a row'),
    c('books', 1, 150, 'Termine um livro', 'Finish a book'),
    c('chapters', 50, 100, '50 capítulos', '50 chapters'),
  ],
  [
    c('goalStreak', 2, 150, '2 semanas seguidas na meta', '2 weeks in a row on target'),
    c('minutes', 180, 150, '3 horas com Deus', '3 hours with God'),
    c('chapters', 80, 150, '80 capítulos', '80 chapters'),
    c('weekPray', 5, 150, 'Ore 5 dias na mesma semana', 'Pray 5 days in one week'),
  ],
  [
    c('readStreak', 14, 200, '14 dias seguidos de leitura', '14 days of reading in a row'),
    c('books', 3, 200, 'Termine 3 livros', 'Finish 3 books'),
    c('chapters', 120, 200, '120 capítulos', '120 chapters'),
    c('prayers', 25, 200, 'Ore por 25 pedidos', 'Pray for 25 requests'),
  ],
  [
    c('goalStreak', 4, 250, '4 semanas seguidas na meta', '4 weeks in a row on target'),
    c('minutes', 360, 250, '6 horas com Deus', '6 hours with God'),
    c('gospel', 1, 250, 'Leia um Evangelho inteiro', 'Read a whole Gospel'),
    c('chapters', 180, 250, '180 capítulos', '180 chapters'),
  ],
  [
    c('readStreak', 30, 300, '30 dias seguidos de leitura', '30 days of reading in a row'),
    c('chapters', 250, 300, '250 capítulos', '250 chapters'),
    c('prayers', 50, 300, 'Ore por 50 pedidos', 'Pray for 50 requests'),
    c('minutes', 600, 300, '10 horas com Deus', '10 hours with God'),
  ],
  [
    c('goalStreak', 8, 350, '8 semanas seguidas na meta', '8 weeks in a row on target'),
    c('pauline', 1, 350, 'Leia todas as cartas de Paulo', "Read all of Paul's letters"),
    c('chapters', 350, 350, '350 capítulos', '350 chapters'),
    c('minutes', 900, 350, '15 horas com Deus', '15 hours with God'),
  ],
  [
    c('readStreak', 60, 400, '60 dias seguidos de leitura', '60 days of reading in a row'),
    c('books', 10, 400, 'Termine 10 livros', 'Finish 10 books'),
    c('chapters', 500, 400, '500 capítulos', '500 chapters'),
    c('prayers', 100, 400, 'Ore por 100 pedidos', 'Pray for 100 requests'),
  ],
  [
    c('nt', 1, 500, 'Novo Testamento completo', 'The whole New Testament'),
    c('goalStreak', 12, 500, '12 semanas seguidas na meta', '12 weeks in a row on target'),
    c('minutes', 1500, 500, '25 horas com Deus', '25 hours with God'),
    c('chapters', 750, 500, '750 capítulos', '750 chapters'),
  ],
  [
    c('readStreak', 100, 600, '100 dias seguidos de leitura', '100 days of reading in a row'),
    c('bible', 1, 800, 'A Bíblia inteira', 'The whole Bible'),
    c('minutes', 2400, 600, '40 horas com Deus', '40 hours with God'),
    c('goalWeeks', 40, 600, '40 semanas na meta', '40 weeks on target'),
  ],
].map((list, li) => list.map((ch, ci) => ({ ...ch, id: `${li + 1}.${ci + 1}`, level: li + 1 })))

export const GOSPELS = ['Mateus', 'Marcos', 'Lucas', 'João']
export const PAULINE = ['Romanos', '1 Coríntios', '2 Coríntios', 'Gálatas', 'Efésios', 'Filipenses', 'Colossenses', '1 Tessalonicenses', '2 Tessalonicenses', '1 Timóteo', '2 Timóteo', 'Tito', 'Filemon']

export function stopName(level, lang = 'pt') {
  const s = TRILHA_STOPS[Math.max(1, Math.min(TRILHA_LEVELS, level)) - 1]
  return lang === 'en' ? s.en : s.pt
}

// Artigos em português: "faltam 760 para o Vale", "Você chegou à Ponte",
// "Desafios do Bosque".
export function stopWith(level, form) {
  const s = TRILHA_STOPS[Math.max(1, Math.min(TRILHA_LEVELS, level)) - 1]
  return `${s[form]} ${s.pt}`
}

export function challengeTitle(ch, lang = 'pt') {
  return lang === 'en' ? ch.en : ch.pt
}
