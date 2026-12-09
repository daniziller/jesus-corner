// Cache de IA compartilhado entre as pessoas (S1 da varredura; tabela
// ai_shared_cache, migração 0096). Para o que é igual para todo mundo que
// abre o mesmo trecho no mesmo idioma — o resumo da leitura, as sugestões
// de pergunta e a pergunta da semana: só entra o texto bíblico, nada da
// pessoa. A primeira pessoa paga a geração; as próximas recebem daqui sem
// gastar o próprio limite de IA.
//
// Falha no banco nunca derruba o pedido: sem conseguir ler, gera como
// antes; sem conseguir gravar, só avisa no log.
import { createClient } from '@supabase/supabase-js'

export const SHARED_CACHE_KINDS = ['reading-summary', 'passage-questions', 'weekly-question']

// Pedidos com login não podem ficar na borda da Vercel (e o conteúdo é do
// Premium): o cache de verdade é a tabela.
export const PRIVATE_CACHE_CONTROL = 'private'

let admin = null
function supabaseAdmin() {
  if (!admin) admin = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
  return admin
}

function assertKind(kind) {
  if (!SHARED_CACHE_KINDS.includes(kind)) throw new Error(`sharedCache: tipo desconhecido ${kind}`)
}

export async function readSharedCache(kind, key, lang, { db = supabaseAdmin() } = {}) {
  assertKind(kind)
  try {
    const { data, error } = await db.from('ai_shared_cache')
      .select('payload')
      .eq('kind', kind).eq('key', key).eq('lang', lang)
      .maybeSingle()
    if (error) throw error
    return data?.payload ?? null
  } catch (err) {
    console.error(`[sharedCache] leitura falhou (${kind} ${key} ${lang}):`, err.message)
    return null
  }
}

// Com await, como em generate-chapter-context.js: solta, a escrita podia
// ser cortada quando a instância congela depois da resposta. Se outro
// pedido gravou o mesmo trecho primeiro, fica o que já estava.
export async function writeSharedCache(kind, key, lang, payload, { db = supabaseAdmin() } = {}) {
  assertKind(kind)
  try {
    const { error } = await db.from('ai_shared_cache')
      .upsert({ kind, key, lang, payload }, { onConflict: 'kind,key,lang', ignoreDuplicates: true })
    if (error) throw error
    return true
  } catch (err) {
    console.error(`[sharedCache] gravação falhou (${kind} ${key} ${lang}):`, err.message)
    return false
  }
}
