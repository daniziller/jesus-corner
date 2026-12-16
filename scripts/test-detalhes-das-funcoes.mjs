// Revisão das funções (2026-12-16), migração 0110: as validações que
// faltavam no dia do desafio, na denúncia repetida, nos anexos do
// relatório ao Master e no teto de get_group_messages.
// node scripts/test-detalhes-das-funcoes.mjs
import { readFileSync } from 'node:fs'

let failures = 0
function check(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK    ' : 'FALHOU'} ${name}${ok ? '' : ` — esperado ${JSON.stringify(expected)}, veio ${JSON.stringify(actual)}`}`)
}
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')
const sql = ler('supabase/migrations/0110_detalhes_das_funcoes.sql')
const fn = nome => {
  const start = sql.indexOf(`create or replace function public.${nome}(`)
  return start < 0 ? '' : sql.slice(start, sql.indexOf('$function$;', start))
}

for (const nome of ['mark_group_challenge_day_done', 'report_group_message', 'create_admin_report', 'get_group_messages']) {
  const corpo = fn(nome)
  check(`${nome}: security definer com search_path fixo`, [!!corpo, /security definer/.test(corpo), /set search_path to 'public'/.test(corpo)], [true, true, true])
}

const dia = fn('mark_group_challenge_day_done')
check('desafio: continua só para quem é do grupo', /not public\.is_group_member\(ch\.group_id\)/.test(dia), true)
check('desafio: o dia tem de existir (0 até o último)', /day_index < 0 or day_index >= ch\.total/.test(dia), true)
check('desafio: o dia tem de ter chegado (um dia de folga de fuso)', /day_index > \(current_date - ch\.starts_at\) \+ 1/.test(dia), true)
check('desafio: valida antes de gravar', dia.indexOf("'day_not_reached'") < dia.indexOf('insert into public.group_challenge_members'), true)
// O app conta do mesmo jeito: dia 0 = starts_at, nunca além de totalDays - 1.
const home = ler('src/screens/HomeScreen.jsx')
check('app: dia 0 = starts_at e fora da janela não marca', [/dayIndex 0-based: dia 0 = starts_at/.test(home), /if \(dayIndex < 0 \|\| dayIndex >= active\.totalDays\)/.test(home)], [true, true])

const denuncia = fn('report_group_message')
check('denúncia: índice único por pessoa e mensagem', /create unique index if not exists group_message_reports_reporter_message_unique\s+on public\.group_message_reports \(reporter_id, message_id\)/.test(sql), true)
check('denúncia: repetir devolve a que existe, antes de inserir',
  denuncia.indexOf('where r.reporter_id = auth.uid() and r.message_id = p_message_id') < denuncia.indexOf('insert into public.group_message_reports'), true)
check('denúncia: corrida entre duas chamadas não dá erro', [/on conflict \(reporter_id, message_id\) do nothing/.test(denuncia), /if new_id is null then/.test(denuncia)], [true, true])
check('denúncia: as checagens de antes continuam', [/is_group_member\(target_group_id\)/.test(denuncia), /Não dá pra denunciar a própria mensagem/.test(denuncia), /Mensagem não encontrada neste grupo/.test(denuncia)], [true, true, true])

const relatorio = fn('create_admin_report')
check('relatório: só moderador', /if not public\.is_group_moderator\(target_group_id\)/.test(relatorio), true)
check('relatório: pessoa anexada precisa ter ligação com o grupo', [/from public\.reading_group_members m where m\.group_id = target_group_id and m\.user_id = p_attached_user_id/.test(relatorio), /from public\.group_bans b/.test(relatorio), /'attached_user_not_in_group'/.test(relatorio)], [true, true, true])
check('relatório: só ficam mensagens do grupo', [/group_comments c where c\.id = x\.id and c\.group_id = target_group_id/.test(relatorio), /group_chapter_posts cp where cp\.id = x\.id and cp\.group_id = target_group_id/.test(relatorio), /values \(target_group_id, auth\.uid\(\), p_category, p_body, p_attached_user_id, valid_message_ids\)/.test(relatorio)], [true, true, true])

const msgs = fn('get_group_messages')
check('mensagens: teto entre 1 e 200', /limit least\(greatest\(coalesce\(max_n, 100\), 1\), 200\);/.test(msgs), true)
check('mensagens: mantém o filtro de bloqueio e a idade mínima', [/not public\.is_blocked_between\(auth\.uid\(\), u\.author_id\)/.test(msgs), /public\.meets_min_age\(\)/.test(msgs)], [true, true])
const pedidos = [...ler('src/screens/MessagesScreen.jsx').matchAll(/getGroupMessages\((\d+)\)/g), ...ler('src/screens/GroupsScreen.jsx').matchAll(/getGroupMessages\((\d+)\)/g)].map(m => Number(m[1]))
check('app: nenhum pedido passa do teto', pedidos.length > 0 && pedidos.every(n => n >= 1 && n <= 200), true)

if (failures) { console.log(`\n${failures} teste(s) falharam.`); process.exit(1) }
console.log('\nTodos os testes dos detalhes das funções passaram.')
