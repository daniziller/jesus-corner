// planFeatures.js — o que a versão grátis e o plano Premium entregam, numa
// lista só, usada na tela de assinatura (UpgradeScreen.jsx) e no
// onboarding (OnboardingPlans.jsx), pra as duas nunca prometerem coisas
// diferentes. Os textos ficam em billing.features.* (translations.js).
//
// Pedido dela (2026-11-18): só duas versões — grátis, com recursos
// limitados, e o Premium (R$29,90/mês no Brasil, US$7,99/mês no resto do mundo),
// com tudo. A lista espelha as travas de verdade do app: `hasPremium`
// (App.jsx, lockedTabs e telas) e `hasAI` (que agora vem junto com o
// Premium — ver billing/entitlement.js).

// Grátis, para sempre. A oração não está aqui de propósito: hoje ela só
// abre de dentro do plano diário guiado (Meu Plano e o cartão do plano no
// Hoje), que é Premium — a reflexão livre, sim, abre depois de cada
// leitura para qualquer conta.
//
// 'goal': o plano de leitura — a pessoa escolhe o tempo por dia e os dias
// da semana, o app calcula a leitura de cada dia e a previsão de término
// (TempoLeituraScreen, MeuPlanoGratisScreen). O plano GUIADO continua no
// Premium.
//
// Áudio (2026-12-15): saiu daqui. Desde a Bíblia em áudio (2026-12-09) o
// fone da leitura e o modo Ouvir são só Premium (BibleListenProvider,
// `allowed`) e a conta grátis não ouve nada — a lista prometia "ouvir com
// a voz do aparelho" sem o app entregar. Decisão de produto: áudio só no Premium.
export const FREE_FEATURES = ['read', 'goal', 'reflection', 'verse', 'progress']

// Premium: tudo do grátis e mais isto. Desde 2026-12-09 a trilha e as
// métricas completas também (no grátis ficam as métricas básicas).
// 'chapterStudy' (2026-12-26): o estudo de cada capítulo (contexto, o que
// observar, ligações e leituras diferentes) é Premium, decisão dela.
// 'original' (2026-12-26, varredura): o "No original" (palavras em hebraico
// e grego) já só abria pela folha do versículo, que é Premium — agora a
// lista diz isso, como um dos diferenciais.
export const PREMIUM_FEATURES = ['guided', 'ask', 'chapterStudy', 'original', 'reflectionQs', 'studies', 'library', 'community', 'voice', 'chrono', 'metrics', 'trail']

// As mesmas vantagens, agrupadas pelo que ajudam a pessoa a fazer, para a
// tela do fim do teste (TrialEndedScreen). `covers`: os recursos de
// PREMIUM_FEATURES que cada grupo conta; o teste confere que nenhum fica de
// fora nem é inventado. Textos em billing.highlights.*.
export const PREMIUM_HIGHLIGHTS = [
  { key: 'plan', icon: 'ClipboardList', covers: ['guided', 'reflectionQs'] },
  { key: 'understand', icon: 'BookOpen', covers: ['ask', 'chapterStudy', 'original'] },
  { key: 'studies', icon: 'GraduationCap', covers: ['studies'] },
  { key: 'audio', icon: 'Headphones', covers: ['voice'] },
  { key: 'church', icon: 'Users', covers: ['community'] },
  { key: 'library', icon: 'Library', covers: ['library'] },
  { key: 'journey', icon: 'Mountain', covers: ['metrics', 'trail', 'chrono'] },
]
