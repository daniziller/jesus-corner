// Id da conta logada, lido da sessão guardada (sem ir à rede). Para as
// stores que só precisam saber "quem sou eu" antes de uma consulta — a RLS
// confere a identidade de verdade pelo JWT. Nunca lança: sem sessão (ou
// erro ao obtê-la) devolve null, que nessas stores já quer dizer "lista
// vazia" ou "precisa estar logado". As stores de user_data usam a versão
// estrita, getUserId() em src/backend/userDataStore.js.
import { supabase } from './supabaseClient'

export async function getSessionUserId() {
  try {
    const { data } = await supabase.auth.getSession()
    return data?.session?.user?.id ?? null
  } catch {
    return null
  }
}
