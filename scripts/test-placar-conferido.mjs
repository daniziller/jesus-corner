// test-placar-conferido.mjs — migration 0120: o banco confere o progresso
// do desafio de livros (só capítulo do desafio e que existe; desafio
// encerrado não muda). Aqui: a contagem de capítulos do SQL é a do app, e a
// estrutura do gatilho. O comportamento foi testado num Postgres local.
import { readFileSync } from 'node:fs'
import { computeBookChapterCounts } from '../src/utils/progress.js'
import { SESSIONS_BY_PLAN } from '../src/data/bibleBlocks.js'

let falhas = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  console.log(`${ok ? 'OK' : 'FALHOU'} — ${label}`)
  if (!ok) { falhas++; console.log('  esperado:', JSON.stringify(expected), '\n  recebido:', JSON.stringify(actual)) }
}
const sql = readFileSync(new URL('../supabase/migrations/0120_placar_conferido_pelo_banco.sql', import.meta.url), 'utf8')

const doSql = Object.fromEntries([...sql.matchAll(/^\s+\('((?:[^']|'')+)', (\d+)\),?$/gm)].map(m => [m[1].replace(/''/g, "'"), Number(m[2])]))
const doApp = computeBookChapterCounts(SESSIONS_BY_PLAN.standard)
check('66 livros no SQL', Object.keys(doSql).length, 66)
check('capítulos por livro: SQL igual ao app', doSql, doApp)
check('1.189 capítulos no total', Object.values(doSql).reduce((a, n) => a + n, 0), 1189)

check('gatilho antes de inserir e de atualizar', /create trigger check_challenge_progress\s+before insert or update on public\.reading_challenge_progress/.test(sql), true)
check('só livro do desafio e capítulo que existe', [/= any \(v_books\)/.test(sql), /<= coalesce\(public\.bible_chapter_count\(/.test(sql), /select distinct k/.test(sql)], [true, true, true])
check('desafio encerrado não muda', /if not coalesce\(v_active, false\) then\s+new\.completed_keys := case when tg_op = 'UPDATE' then old\.completed_keys/.test(sql), true)
check('a linha não troca de dono nem de desafio', [/new\.challenge_id := old\.challenge_id/.test(sql), /new\.user_id := old\.user_id/.test(sql)], [true, true])
check('função de gatilho fechada e com search_path', [/revoke all on function public\.check_challenge_progress\(\) from public, anon, authenticated/.test(sql), /function public\.check_challenge_progress\(\)[\s\S]*?security definer\s+set search_path = public/.test(sql)], [true, true])
check('contagem de capítulos: visitante não chama', /revoke all on function public\.bible_chapter_count\(text\) from public, anon/.test(sql), true)
check('idempotente', /drop trigger if exists check_challenge_progress/.test(sql) && !/create function/.test(sql.replace(/create or replace function/g, '')), true)

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1) }
console.log('\nTudo certo.')
