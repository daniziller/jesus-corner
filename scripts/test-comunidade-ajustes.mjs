// Ajustes da Comunidade (migration 0118 e revisão de 2026-12-20): recado
// fixado não some, progresso do desafio somado no banco, função de gatilho
// fechada, e as ligações nas telas.
import { readFileSync } from 'node:fs'
import { STRINGS } from '../src/i18n/translations.js'

let failed = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  console.log(`${ok ? 'OK' : 'FALHOU'} — ${label}`)
  if (!ok) { failed++; console.log('   esperado:', JSON.stringify(expected), '\n   veio:    ', JSON.stringify(actual)) }
}
const ler = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const sql = ler('supabase/migrations/0118_comunidade_ajustes.sql')

check('recados: fixados entram antes do corte de 300', /order by c\.pinned desc, c\.created_at desc\s+limit 300/.test(sql), true)
check('recados: saída continua do mais antigo para o mais novo', /order by recentes\.created_at asc/.test(sql), true)
check('recados: só membro, sem bloqueados, e visitante não chama', /public\.is_group_member\(target_group_id\)/.test(sql) && /is_blocked_between/.test(sql) && /revoke all on function public\.get_group_comments\(uuid\) from public, anon/.test(sql), true)
check('progresso: só a própria linha, pela RLS (security invoker)', /function public\.add_challenge_progress[\s\S]*?security invoker[\s\S]*?pr\.user_id = auth\.uid\(\)/.test(sql), true)
check('progresso: só livro do desafio e desafio em andamento', /= any \(c\.books\)/.test(sql) && /c\.completed_at is null\s+and c\.ends_at > now\(\)/.test(sql), true)
check('progresso: visitante não chama', /revoke all on function public\.add_challenge_progress\(uuid, text\[\]\) from public, anon/.test(sql), true)
check('função de gatilho fechada', /revoke all on function public\.enforce_single_group_challenge\(\) from public, anon, authenticated/.test(sql), true)

const store = ler('src/groups/challengesStore.js')
check('o app soma o progresso pelo banco e só cai no jeito antigo sem a função', /rpc\('add_challenge_progress'[\s\S]{0,120}if \(!rpcError\) return/.test(store), true)
const desafio = ler('src/components/comunidade/GrupoDesafio.jsx')
check('com desafio de IA em andamento a tela não diz "nenhum"', /active\.length === 0 && !current &&[^\n]*challengeNone/.test(desafio) && /data-desafio="no-hoje"/.test(desafio), true)
const pessoas = ler('src/components/comunidade/GrupoPessoas.jsx')
check('moderador responde pedidos de entrada na tela Pessoas', /if \(!isModerator \|\| !api\.requests\) return/.test(pessoas) && /data-pedidos-de-entrada/.test(pessoas), true)
const painel = ler('src/screens/GroupAdminScreen.jsx')
check('painel do grupo sem caixas do navegador', /window\.(confirm|alert)/.test(painel), false)

const chaves = ['challengeInToday', 'challengeAlreadyOne', 'challengePastDate', 'joinRequestsLabel', 'joinRequestAccept', 'joinRequestDecline', 'tileRequestsOne', 'tileRequestsMany']
for (const lang of ['pt', 'en']) check(`textos novos em ${lang}`, chaves.filter(k => !STRINGS[lang].community?.[k]), [])
check('"já leram": o número é de quem leu o capítulo, não de hoje', [/hoje/.test(STRINGS.pt.community.readToday), /today/.test(STRINGS.en.community.readToday)], [false, false])

if (failed) { console.log(`\n${failed} falha(s)`); process.exit(1) }
console.log('\nTudo certo.')
