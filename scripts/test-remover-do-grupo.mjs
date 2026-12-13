// Remover e bloquear do grupo (2026-12-13): o moderador tira alguém do
// grupo pelo "…" de um recado ou da lista de pessoas; a pessoa não volta
// pelo código nem por convite de membro comum — só um moderador a traz de
// volta. E as telas da Comunidade se atualizam sozinhas, para um recado
// apagado pelo moderador sumir também para quem escreveu.
// node scripts/test-remover-do-grupo.mjs
import { readFileSync } from 'node:fs'

let failures = 0
function check(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK    ' : 'FALHOU'} ${name}${ok ? '' : ` — esperado ${JSON.stringify(expected)}, veio ${JSON.stringify(actual)}`}`)
}
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')

// ── Banco ───────────────────────────────────────────────────────────────
const sql = ler('supabase/migrations/0101_remover_e_bloquear_do_grupo.sql')
const fn = nome => sql.slice(sql.indexOf(`create or replace function public.${nome}(`), sql.indexOf('$$;', sql.indexOf(`create or replace function public.${nome}(`)))
check('tabela do bloqueio por grupo, uma linha por pessoa e grupo', [/create table if not exists public\.group_bans/.test(sql), /primary key \(group_id, user_id\)/.test(sql)], [true, true])
check('só moderador do grupo lê; ninguém grava direto', [/for select using \(public\.is_group_moderator\(group_id\)\)/.test(sql), /on public\.group_bans\s+for (insert|update|delete|all)/.test(sql)], [true, false])
check('a checagem não fica aberta a ninguém', /revoke all on function public\.is_banned_from_group\(uuid, uuid\) from public, anon, authenticated;/.test(sql), true)
check('quem já tinha sido removido e não voltou continua bloqueado', /insert into public\.group_bans[\s\S]*from public\.moderation_actions a[\s\S]*a\.action = 'removed_member'/.test(sql), true)
const remover = fn('remove_group_member')
check('remover: só moderador, com motivo, nunca outro moderador', [/is_group_moderator\(target_group_id\)/.test(remover), /Motivo é obrigatório/.test(remover), /role = 'member'/.test(remover)], [true, true, true])
check('remover: grava o bloqueio do grupo, o histórico e avisa a pessoa', [/insert into public\.group_bans/.test(remover), /'removed_member'/.test(remover), /insert into public\.notifications/.test(remover)], [true, true, true])
const codigo = fn('redeem_group_invite_code')
check('código de convite: quem foi removido não pede para entrar de novo', /is_banned_from_group\(target\.id, auth\.uid\(\)\)[\s\S]*raise exception 'removed_from_group'/.test(codigo), true)
const convite = fn('invite_friend_to_group')
check('convite de membro comum é recusado; o do moderador desfaz o bloqueio', [/if not public\.is_group_moderator\(target_group_id\) then\s+raise exception 'removed_from_group'/.test(convite), /delete from public\.group_bans/.test(convite)], [true, true])
check('convite: continua só para amigos', /Só dá pra convidar quem já é seu amigo/.test(convite), true)
const pedido = fn('respond_to_group_join_request')
check('aceitar um pedido antigo é decisão do moderador e desfaz o bloqueio', [/is_group_moderator/.test(pedido), /if found then\s+delete from public\.group_bans/.test(pedido)], [true, true])

const exportacao = ler('api/export-my-data.js')
check('a pessoa vê, na exportação, de quais grupos foi removida', /'group_bans', 'group_id, reason, created_at', 'user_id'/.test(exportacao), true)

// ── Regras do app ───────────────────────────────────────────────────────
const { commentActions, removableMemberIds } = await import('../src/comunidade/comunidadeMath.js')
const members = [{ userId: 'mod', role: 'moderator' }, { userId: 'm1', role: 'member' }, { userId: 'mod2', role: 'moderator' }]
const removableIds = removableMemberIds(members, 'mod')
check('removíveis: só membros comuns, nunca a própria pessoa', [...removableIds], ['m1'])
const opcoes = (comment, isModerator) => commentActions(comment, { myUserId: 'mod', isModerator, pinnedCount: 0, removableIds })
check('mural: moderador remove quem escreveu (membro comum)', opcoes({ userId: 'm1', pinned: false }, true).includes('removeFromGroup'), true)
check('mural: membro comum não vê "remover"', opcoes({ userId: 'm1', pinned: false }, false).includes('removeFromGroup'), false)
check('mural: não remove outro moderador', opcoes({ userId: 'mod2', pinned: false }, true).includes('removeFromGroup'), false)
check('mural: não remove a partir de recado anônimo', opcoes({ userId: null, anonymous: true, pinned: false }, true).includes('removeFromGroup'), false)
check('mural: não remove a si mesmo', opcoes({ userId: 'mod', pinned: false }, true).includes('removeFromGroup'), false)
check('mural: sem a lista de membros, a opção não aparece', commentActions({ userId: 'm1', pinned: false }, { myUserId: 'mod', isModerator: true, pinnedCount: 0 }).includes('removeFromGroup'), false)

// ── Telas ───────────────────────────────────────────────────────────────
const conversa = ler('src/components/comunidade/GrupoConversa.jsx')
const pessoas = ler('src/components/comunidade/GrupoPessoas.jsx')
check('mural e lista de pessoas abrem a folha de remover', [/<FolhaRemoverDoGrupo/.test(conversa), /<FolhaRemoverDoGrupo/.test(pessoas)], [true, true])
check('lista de pessoas: "remover" só para o moderador', /isModerator && removable\.has\(menuFor\.userId\) && \(/.test(pessoas), true)
const folha = ler('src/components/FolhaRemoverDoGrupo.jsx')
check('folha: motivo obrigatório antes de confirmar', [/reason\.trim\(\)\.length > 0/.test(folha), /disabled=\{!ready\}/.test(folha)], [true, true])
check('entrar pelo código depois de removido: aviso próprio', /'removed_from_group' \? 'joinRemoved'/.test(ler('src/components/comunidade/ComunidadeRaiz.jsx')), true)

const telas = {
  mural: conversa,
  oracao: ler('src/components/comunidade/GrupoOracao.jsx'),
  salaDoCapitulo: ler('src/screens/ChapterRoomScreen.jsx'),
  mensagens: ler('src/screens/MessagesScreen.jsx'),
  pedidoDeOracao: ler('src/screens/PrayerRequestDetailScreen.jsx'),
  grupo: ler('src/screens/GroupsScreen.jsx'),
}
check('as telas da Comunidade se atualizam sozinhas', Object.fromEntries(Object.entries(telas).map(([k, v]) => [k, /useAtualizarSozinho\(/.test(v)])), Object.fromEntries(Object.keys(telas).map(k => [k, true])))
check('mensagens: a volta automática não pisca o "carregando"', /useAtualizarSozinho\(\(\) => load\(true\)\)/.test(telas.mensagens), true)

const hook = ler('src/comunidade/useAtualizarSozinho.js')
check('atualiza ao voltar para o app e de tempos em tempos, só com o app na frente', [/visibilitychange/.test(hook), /setInterval/.test(hook), /visibilityState !== 'visible'/.test(hook), /clearInterval/.test(hook)], [true, true, true, true])

const apagar = ['src/groups/commentsStore.js', 'src/groups/chapterRoomStore.js', 'src/groups/prayerRequestsStore.js'].map(ler).join('\n')
check('apagar sem efeito (a RLS recusou em silêncio) vira erro na tela', (apagar.match(/throw new Error\('not_deleted'\)/g) ?? []).length, 4)

// ── Textos ──────────────────────────────────────────────────────────────
const { STRINGS } = await import('../src/i18n/translations.js')
const chaves = o => Object.keys(o).sort()
check('textos de remover em pt e en, com as mesmas chaves', chaves(STRINGS.pt.groupRemoval), chaves(STRINGS.en.groupRemoval))
check('aviso ao tentar entrar pelo código, em pt e en', [!!STRINGS.pt.community.joinRemoved, !!STRINGS.en.community.joinRemoved], [true, true])

if (failures) { console.log(`\n${failures} falha(s).`); process.exit(1) }
console.log('\nTudo certo.')
