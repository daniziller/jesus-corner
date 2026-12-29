// Avisos do sino, moderação e resumo da semana aberto por qualquer caminho.
// node scripts/test-avisos-destino.mjs
import { readFileSync } from 'node:fs'
import { noticeTarget, summaryIndexFor, moderationPending, moderationCount, targetFromUrl, withoutTarget, WEEK_SUMMARY_PATH } from '../src/notifications/noticesMath.js'
import { waitingItems } from '../src/comunidade/comunidadeMath.js'

const src = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK' : 'FALHOU'} — ${label}`)
  if (!ok) console.log('   esperado:', JSON.stringify(expected), '\n   veio:    ', JSON.stringify(actual))
}

// ── Cada aviso leva a uma tela, ou não tem seta ──
const resumos = [{ weekKey: '2026-12-21', computedAt: '2026-12-28T00:00:00Z' }, { weekKey: '2026-12-14', computedAt: '2026-12-21T00:00:00Z' }]
check('resumo da semana', noticeTarget({ type: 'weekly_summary', created_at: '2026-12-28T00:00:05Z' }, resumos), { kind: 'summary', index: 0 })
check('aviso antigo abre o resumo daquela semana', noticeTarget({ type: 'weekly_summary', created_at: '2026-12-21T00:00:05Z' }, resumos), { kind: 'summary', index: 1 })
check('sem lista nem data: o mais recente', [summaryIndexFor({}, resumos), summaryIndexFor({ created_at: '2026-01-01T00:00:00Z' }, resumos)], [0, 0])
check('mensagem do moderador e entrada aceita abrem o grupo', ['group_encouragement', 'group_joined'].map(type => noticeTarget({ type, group_id: 'g1' })), [{ kind: 'group', groupId: 'g1' }, { kind: 'group', groupId: 'g1' }])
check('banco sem a 0128: abre a Comunidade', noticeTarget({ type: 'group_encouragement' }), { kind: 'group', groupId: null })
check('acesso e contribuição abrem o Premium', ['access_granted', 'contribution_reminder'].map(type => noticeTarget({ type }).kind), ['upgrade', 'upgrade'])
check('sem tela: sem destino', ['moderation_decision', 'admin_broadcast', 'qualquer'].map(type => noticeTarget({ type })), [null, null, null])
const sino = src('src/components/NotificationBell.jsx')
check('a seta só aparece com destino', /\{noticeTarget\(n\) && <AppIcon name="ChevronRight"/.test(sino), true)
check('os ícones do sino existem', [...sino.matchAll(/icon: '(\w+)'/g)].every(m => new RegExp(`\\b${m[1]}\\b`).test(src('src/icons/AppIcon.jsx'))), true)

// ── Quem modera fica sabendo do que espera por ele ──
const grupos = [{ groupId: 'g1', name: 'Semente', myRole: 'moderator' }, { groupId: 'g2', name: 'Outro', myRole: 'member' }, { groupId: 'g3', name: 'Quieto', myRole: 'moderator' }]
const pendente = moderationPending(grupos, [{ group_id: 'g1' }, { group_id: 'g1' }, { group_id: 'g2' }], [{ group_id: 'g1' }])
check('só os grupos que a pessoa modera, com algo por responder', pendente, [{ groupId: 'g1', groupName: 'Semente', joinRequests: 2, reports: 1 }])
check('entra no número do sino e da aba', [moderationCount(pendente), moderationCount(undefined)], [3, 0])
check('aparece em "Esperando você"', waitingItems({ moderation: pendente }).filter(i => i.open).map(i => [i.kind, i.ref]), [['joinRequests', 'g1'], ['reports', 'g1']])
check('as linhas abrem os pedidos e as denúncias', [noticeTarget({ type: 'join_requests', group_id: 'g1' }), noticeTarget({ type: 'group_reports', group_id: 'g1' })], [{ kind: 'group', groupId: 'g1', view: 'people' }, { kind: 'groupAdmin', groupId: 'g1' }])

// ── O endereço do push e do e-mail ──
check('o endereço do resumo abre o resumo', [targetFromUrl(WEEK_SUMMARY_PATH), targetFromUrl(`https://exemplo.com${WEEK_SUMMARY_PATH}#x`), targetFromUrl('/'), targetFromUrl(undefined)], ['summary', 'summary', null, null])
check('sai do endereço sem levar os outros parâmetros', [withoutTarget('?abrir=resumo-da-semana'), withoutTarget('?gclid=1&abrir=resumo-da-semana')], ['', '?gclid=1'])
const digest = src('api/send-weekly-digest.js')
check('push e e-mail levam ao resumo', [/url: WEEK_SUMMARY_PATH/.test(digest), digest.includes('${APP_URL}${WEEK_SUMMARY_PATH}')], [true, true])
check('app aberto: o service worker avisa a tela', /postMessage\(\{ type: 'abrir-endereco', url \}\)/.test(src('src/sw.js')), true)
const app = src('src/App.jsx')
check('o App escuta e abre', /event\.data\?\.type !== 'abrir-endereco'/.test(app), true)

// ── Um caminho só para o resumo ──
check('sino, Hoje e navegação passam por openWeeklySummary', [/onOpenWeeklySummary=\{\(\) => openWeeklySummary\(\)\}/.test(app), /if \(tab === 'weeklySummaryNumbers'\) \{ openWeeklySummary\(\); return \}/.test(app), /kind === 'summary'\) openWeeklySummary\(target\.index\)/.test(app)], [true, true, true])
const abrir = app.slice(app.indexOf('function openWeeklySummary('), app.indexOf('function openLatestWeeklySummary'))
check('marca como visto e lê o aviso', [abrir.includes('markWeeklySummarySeen('), abrir.includes("markNotificationsReadOfType('weekly_summary')")], [true, true])
check('a lista se atualiza com o app aberto', /useAtualizarSozinho\(\(\) => refreshWeeklySummaries\(\)/.test(app), true)

// ── Banco: 0128 ──
const sql = src('supabase/migrations/0128_avisos_que_levam_ao_grupo.sql')
check('coluna nova, sem apagar o aviso junto com o grupo', /add column if not exists group_id uuid references public\.reading_groups\(id\) on delete set null/.test(sql), true)
check('só moderador responde e escreve', (sql.match(/if not public\.is_group_moderator\(target_group_id\)/g) ?? []).length, 2)
check('avisa só quando o pedido foi mesmo aceito', /and status = 'requested';\s+if found then[\s\S]*?insert into public\.notifications/.test(sql), true)
check('no idioma da conta', [sql.includes("'You joined '"), sql.includes("'Você entrou em '")], [true, true])
check('fechada para quem não entrou', ['send_group_encouragement(uuid, uuid[], text)', 'respond_to_group_join_request(uuid, uuid, boolean)'].map(f => sql.includes(`revoke all on function public.${f} from public, anon;`)), [true, true])
check('sem a coluna o sino busca de novo', /error\?\.code === '42703'/.test(src('src/notifications/notificationsStore.js')), true)

console.log(failures === 0 ? '\nTudo certo.' : `\n${failures} falha(s).`)
if (failures) process.exit(1)
