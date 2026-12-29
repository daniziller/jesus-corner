// A linha "Ordem de leitura" do Perfil — regra pura
// (scripts/test-ordem-leitura-perfil.mjs). A escolha entre Antigo e Novo
// Testamento primeiro só vale na ordem da Bíblia. Antes o Perfil mostrava
// "Ordem tradicional" também para quem lia na ordem cronológica, na própria
// ordem ou com o grupo, e trocar ali não mudava nada na leitura.
//
// Devolve { labelKey, picker }:
//   labelKey — a chave do texto que diz a ordem de agora;
//   picker   — true: a linha abre a escolha entre os testamentos; false: ela
//              leva para "Organizar a leitura", onde a ordem é escolhida.
const MODE_LABEL = {
  chronological: 'profile.readingOrderSubChronological',
  custom: 'profile.readingOrderSubCustom',
  free: 'profile.readingOrderSubFree',
}

export function profileReadingOrder({ hasPremium = false, groupReading = null, orderMode = 'canonical', readingOrder = 'ot_first' } = {}) {
  // "Organizar a leitura" é do Premium; sem ele, o plano é sempre a ordem da
  // Bíblia, mesmo com outra escolha guardada de antes.
  if (hasPremium && groupReading && !groupReading.waiting) return { labelKey: 'profile.readingOrderSubGroup', picker: false }
  if (hasPremium && MODE_LABEL[orderMode]) return { labelKey: MODE_LABEL[orderMode], picker: false }
  return { labelKey: readingOrder === 'nt_first' ? 'profile.readingOrderSubNt' : 'profile.readingOrderSubOt', picker: true }
}
