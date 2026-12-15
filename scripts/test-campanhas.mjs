// Campanhas: códigos, links e o relatório por código (src/admin/campaignMath.js).
import fs from 'node:fs'
import { normalizeCode, isValidCode, cleanName, validateLink, suggestCode, campaignLink, codeFromSearch, sinceDay, buildReport, reportCsvRows } from '../src/admin/campaignMath.js'

let falhas = 0
function check(nome, obtido, esperado) {
  const ok = JSON.stringify(obtido) === JSON.stringify(esperado)
  if (!ok) falhas++
  console.log(`${ok ? 'OK  ' : 'FALHOU'} ${nome}${ok ? '' : `\n       obtido:   ${JSON.stringify(obtido)}\n       esperado: ${JSON.stringify(esperado)}`}`)
}
const ler = p => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

// ── Código ──────────────────────────────────────────────────────────────
check('código: maiúsculas, sem acento, só letras e números', ['vd 01', 'Vd-01', 'vídeo1', '  bio  '].map(normalizeCode), ['VD01', 'VD01', 'VIDEO1', 'BIO'])
check('código: no máximo 12 caracteres', normalizeCode('ABCDEFGHIJKLMNOP'), 'ABCDEFGHIJKL')
check('código válido tem de 2 a 12 letras ou números', ['VD01', 'A', '', 'vd01', 'VD_01', 'ABCDEFGHIJKL', 'ABCDEFGHIJKLM'].map(isValidCode), [true, false, false, false, false, true, false])
check('nome: espaços a mais saem e o tamanho é limitado', [cleanName('  Vídeo   de  demonstração '), cleanName('x'.repeat(200)).length], ['Vídeo de demonstração', 80])
check('criar link: precisa de nome', validateLink({ name: '  ', code: 'VD01' }), 'name')
check('criar link: código fora do formato', validateLink({ name: 'Vídeo', code: 'vd-01' }), 'code')
check('criar link: código já usado não pode repetir', validateLink({ name: 'Vídeo', code: 'VD01' }, ['VD01']), 'taken')
check('criar link: tudo certo', validateLink({ name: 'Vídeo', code: 'VD02' }, ['VD01']), 'ok')

// ── Sugestão de código ──────────────────────────────────────────────────
check('sugestão: iniciais do nome + 01', suggestCode('Vídeo de demonstração'), 'VD01')
check('sugestão: pula os códigos que já existem', suggestCode('Vídeo de demonstração', ['VD01', 'VD02']), 'VD03')
check('sugestão: nome de uma palavra só', suggestCode('Bio'), 'BX01')
check('sugestão: sem nome ainda', suggestCode(''), 'AD01')
check('a sugestão é sempre um código válido', ['Vídeo de demonstração', 'Bio', '', '123 teste', 'Ação de Natal · Reels'].map(n => isValidCode(suggestCode(n))), [true, true, true, true, true])

// ── Link ────────────────────────────────────────────────────────────────
check('link da página inicial', campaignLink('VD01'), 'https://jesuscorner.app/?c=VD01')
check('link de outra página do site', campaignLink('VD01', '/instalar'), 'https://jesuscorner.app/instalar?c=VD01')
check('ler o código do endereço', [codeFromSearch('?c=VD01'), codeFromSearch('?utm_source=meta&c=vd01'), codeFromSearch('?c='), codeFromSearch(''), codeFromSearch('?c=VD-01'), codeFromSearch('?c=<script>')], ['VD01', 'VD01', '', '', '', ''])

// ── Período ─────────────────────────────────────────────────────────────
check('7 dias contam o dia de hoje', sinceDay(7, '2026-12-15'), '2026-12-09')
check('desde o começo: sem corte', sinceDay(0, '2026-12-15'), null)

// ── Relatório ───────────────────────────────────────────────────────────
const links = [
  { code: 'VD01', name: 'Vídeo de demonstração', created_at: '2026-12-10T10:00:00Z', archived_at: null },
  { code: 'BIO', name: 'Link da bio', created_at: '2026-12-01T10:00:00Z', archived_at: null },
  { code: 'OLD1', name: 'Campanha antiga', created_at: '2026-11-01T10:00:00Z', archived_at: '2026-12-01T00:00:00Z' },
]
const daily = [
  { code: 'VD01', visits: 100, signups: 12 },
  { code: 'VD01', visits: 50, signups: 8 },
  { code: 'BIO', visits: 40, signups: 3 },
  { code: 'XX99', visits: 999, signups: 999 }, // código que não existe: ignorado
]
const accounts = [
  { code: 'VD01', trial: true, paid: true },
  { code: 'VD01', trial: true, paid: false },
  { code: 'VD01', trial: false, paid: false },
  { code: 'BIO', trial: true, paid: false },
]
const rel = buildReport({ links, daily, accounts })
check('uma linha por código cadastrado, arquivados no fim', rel.rows.map(r => r.code), ['VD01', 'BIO', 'OLD1'])
const vd = rel.rows[0]
check('VD01: visitas, cadastros, autorizados, testes e pagantes', [vd.visits, vd.signups, vd.linked, vd.trials, vd.paid], [150, 20, 3, 2, 1])
check('VD01: taxa de cadastro sobre as visitas', vd.signupRate, 13.3)
check('VD01: taxa de assinatura sobre quem autorizou', vd.paidRate, 33.3)
check('o link vem junto de cada linha', vd.link, 'https://jesuscorner.app/?c=VD01')
check('código sem movimento aparece zerado, sem taxa', [rel.rows[2].visits, rel.rows[2].signups, rel.rows[2].signupRate, rel.rows[2].paidRate], [0, 0, null, null])
check('totais somam todas as linhas', rel.totals, { visits: 190, signups: 23, linked: 4, trials: 3, paid: 1, signupRate: 12.1, paidRate: 25 })
check('cadastros nunca ficam abaixo das contas autorizadas', buildReport({ links, daily: [], accounts }).rows.find(r => r.code === 'VD01').signups, 3)
check('sem links: relatório vazio', buildReport({}), { rows: [], totals: { visits: 0, signups: 0, linked: 0, trials: 0, paid: 0, signupRate: null, paidRate: null } })
const semPessoas = JSON.stringify(rel)
check('o relatório não leva id de conta, e-mail nem nome de pessoa', /user_id|email|@/.test(semPessoas), false)

// ── CSV ─────────────────────────────────────────────────────────────────
const csv = reportCsvRows(rel, ['Código', 'Anúncio', 'Link', 'Visitas', 'Cadastros', 'Autorizaram', 'Testes', 'Assinaturas'])
check('CSV: cabeçalho + uma linha por código', [csv.length, csv[1]], [4, ['VD01', 'Vídeo de demonstração', 'https://jesuscorner.app/?c=VD01', 150, 20, 3, 2, 1]])

// ── Banco e servidor ────────────────────────────────────────────────────
const sql = ler('supabase/migrations/0103_campanhas.sql')
check('a migration cria as tabelas fechadas (RLS sem policy)', [/create table if not exists public\.campaign_links/.test(sql), /create table if not exists public\.campaign_daily/.test(sql), (sql.match(/enable row level security/g) ?? []).length, /create policy/.test(sql)], [true, true, 2, false])
check('o formato do código é o mesmo no banco e no app', /check \(code ~ '\^\[A-Z0-9\]\{2,12\}\$'\)/.test(sql), true)
const api = ler('api/admin/campaigns.js')
check('o servidor exige acesso ao painel e usa as mesmas contas', [/requireCampaignAccess\(req, res\)/.test(api), /buildReport\(/.test(api), /validateLink\(/.test(api)], [true, true, true])
check('o servidor nunca devolve conta, e-mail ou nome de pessoa', /user_id\s*:|email\s*:/.test(api.split('return res.status(200)').slice(1).join('')), false)

console.log(falhas ? `\n${falhas} teste(s) falharam.` : '\nTodos os testes de campanhas passaram.')
process.exit(falhas ? 1 : 0)
