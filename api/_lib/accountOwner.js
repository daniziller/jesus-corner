// A compra de loja carrega o id da conta do app que a fez (appAccountToken
// na Apple, obfuscatedAccountId no Play). Quando essa conta foi excluída e
// a assinatura continua viva na loja, a pessoa cria outra conta e a loja
// devolve a mesma compra — que não é de "outra conta": o dono antigo não
// existe mais. Só nesse caso a compra pode passar pra quem está chamando.
//
// true apenas com a certeza de que a conta não existe (404 do Auth). Em
// qualquer dúvida (rede, id malformado) devolve false e a checagem de
// account_mismatch continua valendo.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function purchaseOwnerWasDeleted(supabaseAdmin, ownerId) {
  const id = String(ownerId ?? '').toLowerCase()
  if (!UUID_RE.test(id)) return false
  try {
    const { data, error } = await supabaseAdmin.auth.admin.getUserById(id)
    if (data?.user) return false
    return error?.status === 404
  } catch {
    return false
  }
}
