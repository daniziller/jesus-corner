// Sem dependências (testável com node puro: scripts/test-erro-de-conexao.mjs).
// A falha parece de conexão (sem rede, servidor fora do ar)? Erros do
// Supabase chegam como objetos com `message` ("TypeError: Failed to fetch")
// ou com `status`; o fetch do navegador lança TypeError com esses textos
// (um TypeError de código, tipo "Cannot read properties", não conta).
export function isConnectionError(err) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true
  const status = Number(err?.status ?? err?.code)
  if (status >= 500 && status < 600) return true
  const text = `${err?.message ?? ''} ${err?.details ?? ''}`
  return /failed to fetch|load failed|networkerror|network request failed|fetch failed/i.test(text)
}
