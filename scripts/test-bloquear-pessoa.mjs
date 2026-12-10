// Bloquear uma pessoa (2026-12-09, regra 1.2 da App Store): o banco
// esconde o conteúdo dos dois lados e desfaz a amizade; o app oferece
// "Bloquear" no mural do grupo, na lista de pessoas do grupo e no perfil do
// amigo, e a lista "Pessoas bloqueadas" no Perfil.
// node scripts/test-bloquear-pessoa.mjs
import { readFileSync } from 'node:fs'

let failures = 0
function check(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK    ' : 'FALHOU'} ${name}${ok ? '' : ` — esperado ${JSON.stringify(expected)}, veio ${JSON.stringify(actual)}`}`)
}
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')

// ── Banco ───────────────────────────────────────────────────────────────
const sql = ler('supabase/migrations/0099_bloquear_pessoa.sql')
check('tabela com quem bloqueou e quem foi bloqueado, sem bloquear a si mesmo', [/create table if not exists public\.user_blocks/.test(sql), /primary key \(blocker_id, blocked_id\)/.test(sql), /check \(blocker_id <> blocked_id\)/.test(sql)], [true, true, true])
check('só quem bloqueou lê a lista', /for select using \(auth\.uid\(\) = blocker_id\)/.test(sql), true)
check('a checagem entre duas pessoas quaisquer fica fechada (não revela quem bloqueou quem)', /revoke all on function public\.is_blocked_between\(uuid, uuid\) from public, anon, authenticated;/.test(sql), true)
check('bloquear desfaz amizade, convites de grupo e de estudo', ['delete from public.friendships', 'delete from public.reading_group_members', 'delete from public.study_invitees'].map(x => /function public\.block_user[\s\S]*?\$\$;/.exec(sql)[0].includes(x)), [true, true, true])
check('pedido de amizade novo entre os dois é descartado em silêncio', /friendships_skip_blocked[\s\S]{0,400}return null;/.test(sql) && /before insert on public\.friendships/.test(sql), true)
check('conta excluída leva os bloqueios junto', /after update of deleted_at on public\.profiles/.test(sql), true)
for (const tabela of ['group_comments', 'group_chapter_posts', 'group_prayer_requests', 'group_prayer_comments']) {
  check(`leitura direta de ${tabela}: policy restritiva`, new RegExp(`on public\\.${tabela}\\s+as restrictive for select using \\(not public\\.blocked_with_me\\(user_id\\)\\)`).test(sql), true)
}
const rpcs = ['get_chapter_room_posts', 'get_group_comments', 'get_group_messages', 'get_group_messages_summary', 'get_prayer_request_comments', 'get_prayer_requests_feed', 'get_friend_friends_list', 'send_group_encouragement']
check('cada leitura do app filtra quem se bloqueou', rpcs.filter(f => !new RegExp(`function public\\.${f}\\([\\s\\S]*?is_blocked_between\\(auth\\.uid\\(\\)[\\s\\S]*?\\$function\\$;`).test(sql)), [])
check('a contagem de não lidas também', (/function public\.get_group_messages_summary[\s\S]*?\$function\$;/.exec(sql)[0].match(/is_blocked_between/g) ?? []).length, 6)

// ── App ─────────────────────────────────────────────────────────────────
const { commentActions } = await import('../src/comunidade/comunidadeMath.js')
check('mural: bloquear quem escreveu o recado de outra pessoa', commentActions({ userId: 'u2', anonymous: false, pinned: false }, { myUserId: 'u1', isModerator: false, pinnedCount: 0 }), ['report', 'block'])
check('mural: o próprio recado não tem bloquear', commentActions({ userId: 'u1', anonymous: false, pinned: false }, { myUserId: 'u1', isModerator: false, pinnedCount: 0 }).includes('block'), false)
check('mural: recado anônimo não tem bloquear', commentActions({ userId: null, anonymous: true, pinned: false }, { myUserId: 'u1', isModerator: false, pinnedCount: 0 }).includes('block'), false)
const conversa = ler('src/components/comunidade/GrupoConversa.jsx')
check('mural: a ação abre a confirmação', /action === 'block'\) \{ setBlocking\(comment\)/.test(conversa) && /<FolhaBloquear/.test(conversa), true)
const pessoas = ler('src/components/comunidade/GrupoPessoas.jsx')
check('pessoas do grupo: "…" de cada um, menos eu, com Bloquear', /m\.userId !== myUserId && \([\s\S]{0,200}setMenuFor\(m\)/.test(pessoas) && /<FolhaBloquear/.test(pessoas), true)
const amigos = ler('src/screens/AddFriendsScreen.jsx')
check('amigos: Bloquear no perfil do amigo e quem foi bloqueado sai das sugestões', [/onBlock=\{\(\) => setBlockingFriend\(f\)\}/.test(amigos), /filter\(sug => !blockedIds\.includes\(sug\.userId\)\)/.test(amigos)], [true, true])
const perfil = ler('src/screens/ProfileScreen.jsx')
check('perfil: linha Pessoas bloqueadas', /onNavigate\('blockedPeople'\)/.test(perfil), true)
const app = ler('src/App.jsx')
check('a tela está registrada e sem a barra de baixo', [/blockedPeople: <PessoasBloqueadasScreen/.test(app), /'contact', 'blockedPeople',/.test(app)], [true, true])

const { STRINGS } = await import('../src/i18n/translations.js')
const chaves = ['action', 'actionShort', 'moreAria', 'confirmTitle', 'confirmText', 'confirmKeeps', 'confirmBtn', 'listTitle', 'listSub', 'listEmpty', 'listNote', 'unblock', 'unblocking', 'loadFailed', 'unblockFailed']
check('textos em português e inglês', ['pt', 'en'].map(l => chaves.filter(k => !STRINGS[l].blocking?.[k])), [[], []])
check('perfil: rótulo nos dois idiomas', ['pt', 'en'].map(l => Boolean(STRINGS[l].profile.blockedPeopleLabel && STRINGS[l].profile.blockedPeopleSub)), [true, true])

// ── Exportação ──────────────────────────────────────────────────────────
const exportacao = ler('api/export-my-data.js')
check('exporta só quem você bloqueou (não quem bloqueou você)', [/'user_blocks', 'blocked_id, created_at', 'blocker_id'/.test(exportacao), /'user_blocks',[^\n]*'blocked_id'\]/.test(exportacao)], [true, false])

console.log(failures ? `\n${failures} falha(s).` : '\nTudo certo.')
if (failures) process.exit(1)
