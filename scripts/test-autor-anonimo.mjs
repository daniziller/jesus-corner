// Autor de post anônimo não sai do banco (C2): o app lê mural, sala do
// capítulo e "meus pedidos" por funções (migration 0093), e a coluna
// user_id dessas tabelas deixa de ser legível direto (migration 0094).
// Conferido também no banco de produção, numa transação desfeita, em
// 9/12/2026: anônimo sem autor, leitura direta negada, "orei", postar e
// apagar funcionando.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

let failures = 0
function check(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK    ' : 'FALHOU'} ${name}${ok ? '' : ` — esperado ${JSON.stringify(expected)}, veio ${JSON.stringify(actual)}`}`)
}
const ler = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')

const comments = ler('src/groups/commentsStore.js')
const room = ler('src/groups/chapterRoomStore.js')
const prayers = ler('src/groups/prayerRequestsStore.js')
const reports = ler('src/groups/reportsStore.js')
check('mural lido pela função', /rpc\('get_group_comments'/.test(comments), true)
check('sala lida pela função', /rpc\('get_chapter_room_posts'/.test(room), true)
check('meus pedidos pela função', /rpc\('get_my_prayer_request_ids'\)/.test(prayers), true)
check('contagem da denúncia pela função', /rpc\('count_member_comments'/.test(reports), true)
check('publicar na sala não pede a linha de volta', /randomUUID\(\)[\s\S]*from\('group_chapter_posts'\)\.insert\(\{\s*id,/.test(room) && !/group_chapter_posts'\)\.insert\([\s\S]*?\)\.select\(/.test(room), true)

// Nenhum arquivo do app lê essas tabelas direto com select (só insert/delete).
function walk(dir) {
  return readdirSync(dir).flatMap(n => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? walk(p) : /\.(js|jsx)$/.test(n) ? [p] : []
  })
}
const root = new URL('..', import.meta.url).pathname
const leituras = walk(join(root, 'src')).filter(f =>
  /from\('(group_comments|group_chapter_posts|group_prayer_requests)'\)\s*\.select\(/.test(readFileSync(f, 'utf8')))
check('app não faz select direto nas três tabelas', leituras.map(f => f.slice(root.length)), [])

const m93 = ler('supabase/migrations/0093_autor_anonimo_por_funcao.sql')
const m94 = ler('supabase/migrations/0094_fecha_coluna_autor.sql')
check('anônimo de outra pessoa sai sem autor e sem nome (mural e sala)', (m93.match(/when c\.anonymous and c\.user_id is distinct from auth\.uid\(\) then null/g) ?? []).length + (m93.match(/when cp\.anonymous and cp\.user_id is distinct from auth\.uid\(\) then null/g) ?? []).length, 4)
check('denúncia de anônimo aceita autor nulo', /p_reported_user_id is not null and real_author <> p_reported_user_id/.test(m93), true)
check('"orei" não lê mais user_id na subconsulta', /create policy "marcar e so meu"[\s\S]*can_see_prayer_request\(prayer_request_id\)[\s\S]*r\.status = 'open'/.test(m93), true)
const grants = [...m94.matchAll(/grant select \(([^)]*)\)/g)].map(m => m[1])
check('0094 devolve colunas das três tabelas', grants.length, 3)
check('0094 não devolve user_id', grants.some(g => /\buser_id\b/.test(g)), false)

if (failures) { console.log(`\n${failures} falha(s)`); process.exit(1) }
