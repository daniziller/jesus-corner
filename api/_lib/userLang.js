// Idioma da conta ('pt' | 'en') pra escrever avisos do servidor na língua
// de quem recebe — mesmo critério de send-weekly-digest.js. Em qualquer
// falha fica em português, o idioma padrão do app.
export async function userLanguage(supabaseAdmin, userId) {
  if (!userId) return 'pt'
  try {
    const { data } = await supabaseAdmin.auth.admin.getUserById(userId)
    return data?.user?.user_metadata?.language === 'en' ? 'en' : 'pt'
  } catch {
    return 'pt'
  }
}
