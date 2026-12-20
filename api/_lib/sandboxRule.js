// Compras de teste da Apple (Sandbox: TestFlight e a revisão da Apple)
// liberam o Premium como uma compra de verdade — é assim que a Apple testa
// o app, então por padrão valem para qualquer conta.
//
// APPLE_SANDBOX_ALLOWED_EMAILS (opcional, e-mails separados por vírgula)
// restringe: preenchida, só essas contas ganham Premium com compra de
// teste. ATENÇÃO: o revisor da Apple compra em Sandbox; ao preencher,
// inclua a conta de demonstração informada na App Store Connect, senão a
// revisão reprova a compra. Vazia = como sempre foi.
export function sandboxAllowedEmails(env = process.env) {
  return String(env.APPLE_SANDBOX_ALLOWED_EMAILS ?? '')
    .split(',')
    .map(e => e.trim().toLowerCase())
    .filter(Boolean)
}

// A compra desta conta pode valer? Compra de produção sempre pode.
export function sandboxPurchaseAllowed({ isSandbox, email, env = process.env }) {
  if (!isSandbox) return true
  const list = sandboxAllowedEmails(env)
  return list.length === 0 || list.includes(String(email ?? '').trim().toLowerCase())
}
