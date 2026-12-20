// Testes da migration 0107 (auditoria do Supabase de 2026-12-16): as funções
// de apoio do RLS só respondem sobre quem pergunta. Parte de texto: confere
// o SQL da migration, sem banco.
// node scripts/test-funcoes-de-apoio.mjs
//
// O comportamento foi conferido num Postgres 16 local, com papéis anon /
// authenticated / service_role, auth.uid() pelo request.jwt.claim.sub e as
// funções copiadas de produção: antes, uma conta logada sabia se outra pessoa
// era menor, quem era amiga de quem e quem estava em qual grupo; depois, só
// sobre si — e as policies, send_group_encouragement (que confere outra
// pessoa de dentro de uma SECURITY DEFINER), os triggers e a service role
// continuaram dando o mesmo resultado. A migration rodou duas vezes sem erro.
import { readFileSync } from 'node:fs'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : `\n    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`}`)
}

const sql = readFileSync(new URL('../supabase/migrations/0107_funcoes_de_apoio_so_sobre_si.sql', import.meta.url), 'utf8')

// Cada função: [nome, parâmetros com padrão, o parâmetro que tem de ser quem pergunta]
const FUNCOES = [
  ['meets_min_age', 'target_user_id uuid default auth.uid()', 'target_user_id'],
  ['is_friend_with', 'target_user_id uuid, viewer_id uuid default auth.uid()', 'viewer_id'],
  ['is_group_member', 'target_group_id uuid, target_user_id uuid default auth.uid()', 'target_user_id'],
  ['is_group_member_or_invited', 'target_group_id uuid, target_user_id uuid default auth.uid()', 'target_user_id'],
  ['is_group_moderator', 'target_group_id uuid, target_user_id uuid default auth.uid()', 'target_user_id'],
  ['is_group_silenced', 'target_group_id uuid, target_user_id uuid default auth.uid()', 'target_user_id'],
  ['is_study_invitee', 'target_study_id uuid, viewer_id uuid default auth.uid()', 'viewer_id'],
  ['can_see_prayer_request', 'target_request_id uuid, viewer_id uuid default auth.uid()', 'viewer_id'],
]

// O corpo de `create or replace function <schema>.<nome>(` até o `$$;` que fecha.
function corpo(schema, nome) {
  const inicio = sql.indexOf(`create or replace function ${schema}.${nome}(`)
  if (inicio < 0) return null
  const abre = sql.indexOf('$$', inicio)
  const fecha = sql.indexOf('$$;', abre + 2)
  return { cabecalho: sql.slice(inicio, abre), corpo: sql.slice(abre + 2, fecha) }
}

for (const [nome, params, quem] of FUNCOES) {
  const pub = corpo('public', nome)
  const priv = corpo('private', nome)
  check(`${nome}: existe em public e em private`, [!!pub, !!priv], [true, true])
  if (!pub || !priv) continue
  // public: mesmos parâmetros e padrões (as policies apontam pelo OID, e o
  // CREATE OR REPLACE só mantém o OID com a mesma assinatura).
  check(`${nome}: public mantém parâmetros e padrões`, pub.cabecalho.includes(`public.${nome}(${params})`), true)
  check(`${nome}: public vira SECURITY INVOKER`, [/security invoker/.test(pub.cabecalho), /security definer/.test(pub.cabecalho)], [true, false])
  check(`${nome}: public responde false quando o id não é o de quem pergunta`,
    pub.corpo.includes(`when current_user in ('anon', 'authenticated') and ${quem} is distinct from auth.uid() then false`), true)
  check(`${nome}: public delega para private`, pub.corpo.includes(`private.${nome}(`), true)
  check(`${nome}: private é SECURITY DEFINER sem padrão no parâmetro`, [/security definer/.test(priv.cabecalho), /default/.test(priv.cabecalho)], [true, false])
  check(`${nome}: private não volta para public (nem para outra função de apoio de public)`,
    FUNCOES.some(([outra]) => priv.corpo.includes(`public.${outra}(`)), false)
}

// is_group_silenced: moderation_actions tem a coluna target_user_id, então o
// corpo usa $1/$2 como o original — pelo nome, viraria coluna = coluna.
const silenciado = corpo('private', 'is_group_silenced')
check('is_group_silenced: compara com $2, não com o nome do parâmetro',
  [silenciado.corpo.includes('a.target_user_id = $2'), /a\.target_user_id = target_user_id/.test(silenciado.corpo)], [true, false])

// Funções novas nascem com EXECUTE para PUBLIC: tem de tirar.
check('private: revoga de public e anon', /revoke all on function[\s\S]*?private\.can_see_prayer_request\(uuid, uuid\)\s*from public, anon;/.test(sql), true)
check('private: schema fechado para PUBLIC', sql.includes('revoke all on schema private from public;'), true)

// Triggers: as oito que a API listava como RPC.
const TRIGGERS = ['handle_new_user', 'handle_group_member_joined', 'handle_group_member_left', 'handle_new_challenge',
  'sync_profile_name', 'bump_study_uses_count', 'bump_study_report_count', 'notify_contact_message']
const blocoTrigger = sql.slice(sql.indexOf('revoke execute on function\n  public.handle_new_user()'))
check('triggers: todas perdem o EXECUTE de anon e authenticated',
  TRIGGERS.filter(t => !blocoTrigger.includes(`public.${t}()`)), [])
check('triggers: revoga de public, anon e authenticated', /from public, anon, authenticated;/.test(blocoTrigger), true)

// As funções de campanha continuam abertas (a página de entrada chama sem login).
check('campanhas: a migration não mexe nelas', /campaign/.test(sql.replace(/^--.*$/gm, '')), false)

check('consents: remove só o índice repetido',
  [sql.includes('drop index if exists public.consents_user_purpose_created_idx;'), sql.includes('drop index if exists public.consents_user_purpose_idx')], [true, false])

console.log(failures ? `\n${failures} falha(s).` : '\nTudo certo.')
if (failures) process.exit(1)
