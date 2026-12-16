// Testes de duas decisões da comunidade (pedido dela, 2026-12-09, migração
// 0090): o pedido de amizade por e-mail fica escondido de quem pediu até
// ser aceito (não revela se o e-mail tem conta); e quem foi removido de um
// grupo só volta por um moderador, nunca por convite de amigo.
// node scripts/test-decisoes-comunidade.mjs
import { readFileSync } from 'node:fs'
import { STRINGS } from '../src/i18n/translations.js'
process.env.VITE_SUPABASE_URL ||= 'https://teste.invalid'
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'teste'
const { visibleSentFriendships } = await import('../api/export-my-data.js')

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : `\n    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`}`)
}
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')
const sql = ler('supabase/migrations/0090_decisoes_comunidade.sql')
const bloco = (inicio, fim) => sql.slice(sql.indexOf(inicio), fim ? sql.indexOf(fim) : undefined)

// ── 1) Amizade por e-mail ───────────────────────────────────────────────
check('coluna hidden_from_requester', /alter table public\.friendships add column if not exists hidden_from_requester boolean not null default false/.test(sql), true)
const visivel = "auth.uid() = addressee_id\n    or (auth.uid() = requester_id and (status = 'accepted' or not hidden_from_requester))"
const leitura = bloco('create policy "friendships visiveis pros dois lados"', 'drop policy if exists "qualquer lado desfaz"')
const apagar = bloco('create policy "qualquer lado desfaz"', 'create or replace function public.request_friend_by_email')
check('leitura: quem recebeu vê; quem pediu só vê o aceito ou o não escondido', [/for select/.test(leitura), leitura.includes(visivel)], [true, true])
check('apagar: quem pediu não cancela (nem conta) o pedido escondido', [/for delete/.test(apagar), apagar.includes(visivel)], [true, true])
const pedido = bloco('create or replace function public.request_friend_by_email', '-- ── 2)')
const original = readFileSync(new URL('../supabase/migrations/0086_amizade_por_email_sem_enumeracao.sql', import.meta.url), 'utf8')
const corpo86 = original.slice(original.indexOf('create or replace function public.request_friend_by_email'), original.indexOf('revoke all on function public.request_friend_by_email'))
check('request_friend_by_email: o pedido nasce escondido de quem pediu', /insert into public\.friendships \(requester_id, addressee_id, hidden_from_requester\) values \(p_caller, v_target, true\);/.test(pedido), true)
check('request_friend_by_email: o resto igual à 0086', pedido.slice(0, pedido.indexOf('revoke all')).replace('insert into public.friendships (requester_id, addressee_id, hidden_from_requester) values (p_caller, v_target, true);', 'insert into public.friendships (requester_id, addressee_id) values (p_caller, v_target);').trim(), corpo86.trim())
check('request_friend_by_email: continua só do service role', [/revoke all on function public\.request_friend_by_email\(uuid, text, integer\) from public, anon, authenticated;/.test(pedido), /grant execute on function public\.request_friend_by_email\(uuid, text, integer\) to service_role;/.test(pedido)], [true, true])
check('exportação: pedido escondido e pendente fica de fora; aceito entra', visibleSentFriendships([
  { id: 1, status: 'pending', hidden_from_requester: true },
  { id: 2, status: 'accepted', hidden_from_requester: true },
  { id: 3, status: 'pending', hidden_from_requester: false },
  { id: 4, status: 'accepted' },
]).map(r => r.id), [2, 3, 4])
check('exportação: o filtro vale para "amizades que você pediu"', /key === 'amizades_que_voce_pediu' \? visibleSentFriendships\(data\) : data/.test(ler('api/export-my-data.js')), true)
check('texto depois de pedir por e-mail: verdadeiro nos dois casos, sem prometer a lista de enviados', [
  STRINGS.pt.community.requestSentEmail.startsWith('Pronto. Se essa pessoa tiver conta, ela recebe seu pedido'),
  /enviados|lista/i.test(STRINGS.pt.community.requestSentEmail),
  STRINGS.en.community.requestSentEmail.startsWith('Done. If this person has an account, they get your request'),
], [true, false, true])

// ── 2) Removido não volta por convite de amigo ──────────────────────────
const convite = bloco('create or replace function public.invite_friend_to_group', 'delete from public.reading_group_members m')
check('invite_friend_to_group: recusa removido, a menos que quem convida seja moderador', [
  /a\.group_id = target_group_id and a\.target_user_id = friend_user_id\s+and a\.action = 'removed_member'/.test(convite),
  /and not public\.is_group_moderator\(target_group_id\) then\s+raise exception 'removed_from_group';/.test(convite),
  convite.indexOf("raise exception 'removed_from_group'") < convite.indexOf('insert into public.reading_group_members'),
], [true, true, true])
check('invite_friend_to_group: o resto continua (membro, amizade aceita, convite)', [/raise exception 'Você não é membro desse grupo\.'/.test(convite), /raise exception 'Só dá pra convidar quem já é seu amigo\.'/.test(convite), /values \(target_group_id, friend_user_id, 'invited', auth\.uid\(\)\)/.test(convite)], [true, true, true])
const limpeza = bloco('delete from public.reading_group_members m')
check('convites pendentes antigos de não moderador a removido são apagados', [/m\.status = 'invited'/.test(limpeza), /a\.action = 'removed_member'/.test(limpeza), /not public\.is_group_moderator\(m\.group_id, m\.invited_by\)/.test(limpeza)], [true, true, true])
const pessoas = ler('src/components/comunidade/GrupoPessoas.jsx')
check('app: mensagem própria quando o convite é recusado por isso', [/includes\('removed_from_group'\) \? 'inviteRemovedMember' : (?:'actionFailed'|roleErrorKey\(msg\))/.test(pessoas), !!STRINGS.pt.community.inviteRemovedMember, !!STRINGS.en.community.inviteRemovedMember], [true, true, true])

if (failures) { console.log(`\n${failures} teste(s) falharam.`); process.exit(1) }
console.log('\nTodos os testes das decisões da comunidade passaram.')
