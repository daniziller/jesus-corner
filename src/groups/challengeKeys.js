// Junta as chaves lidas agora ('Livro:capítulo') às que o desafio já tinha,
// sem duplicar. Devolve null quando nada muda — aí não há o que gravar
// (uma releitura de capítulo que já conta no desafio, por exemplo).
// Arquivo à parte de challengesStore.js para poder ser testado em Node.
export function mergeChallengeKeys(existing, newKeys) {
  const before = new Set(existing ?? [])
  const merged = new Set([...before, ...(newKeys ?? [])])
  return merged.size === before.size ? null : [...merged]
}

// Das chaves lidas, só as dos livros do escopo do desafio.
export function keysForChallenge(doneKeys, books) {
  return (doneKeys ?? []).filter(k => (books ?? []).includes(k.split(':')[0]))
}
