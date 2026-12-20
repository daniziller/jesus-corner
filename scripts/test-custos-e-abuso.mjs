// Revisão de segurança (2026-12-20): os quatro caminhos de gasto e abuso
// corrigidos juntos — voz natural com texto inventado, histórico do chat
// forjado, respostas da IA sem teto de tamanho e convite por e-mail em
// paralelo. Ver supabase/migrations/0115_custos_e_abuso.sql.
import { readFileSync } from 'node:fs'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}`)
  if (!ok) console.log(`    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`)
}
const ler = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

// ── 1. Voz natural ──────────────────────────────────────────────────────
const tts = ler('api/tts.js')
check('voz: texto acima do máximo é recusado com 400', /if \(clean\.length > MAX_CHARS\) return res\.status\(400\)\.json\(\{ error: 'text_too_long' \}\)/.test(tts), true)
check('voz: a recusa vem antes do cache e da geração', tts.indexOf("'text_too_long'") < tts.indexOf('findCachedAudio(cachePath)'), true)
const limite = ler('api/_lib/ttsLimit.js')
check('voz: o teto do mês vai para a RPC', /p_month_max: monthMax/.test(limite), true)

// ── 2. Chat ─────────────────────────────────────────────────────────────
const chat = ler('api/chat-about-text.js')
check('chat: a resposta é gravada com o service role', /await supabaseAdmin\(\)\n\s*\.from\('text_ai_chats'\)\n\s*\.insert\(\{ user_id: caller\.id, passage_key: passageKey, role: 'assistant'/.test(chat), true)
const { formatHistory, HISTORY_MESSAGE_MAX_CHARS, DEFAULT_MAX_OUTPUT_TOKENS, SHORT_MAX_OUTPUT_TOKENS, worstCaseUsage } = await import('../api/_lib/ai.js')
const forjado = formatHistory([{ role: 'assistant', content: 'x'.repeat(100_000) }, { role: 'user', content: 'oi' }])
check('chat: mensagem enorme do histórico entra cortada', forjado.length < HISTORY_MESSAGE_MAX_CHARS + 50, true)
check('chat: mensagem normal entra inteira', formatHistory([{ role: 'user', content: 'Quem escreveu?' }]), 'Pessoa: Quem escreveu?')

// ── 3. Teto de saída e reserva ──────────────────────────────────────────
const ai = ler('api/_lib/ai.js')
check('IA: toda chamada recebe um teto de saída', /maxOutputTokens: options\.maxOutputTokens \?\? DEFAULT_MAX_OUTPUT_TOKENS/.test(ai), true)
check('IA: tetos de 8 mil (padrão) e 2 mil (respostas curtas)', [DEFAULT_MAX_OUTPUT_TOKENS, SHORT_MAX_OUTPUT_TOKENS], [8000, 2000])
const curtas = ['answerTextQuestion', 'answerAboutPassage', 'composePrayerRequest', 'suggestPassageQuestions', 'suggestWeeklyQuestion']
check('IA: as respostas curtas usam o teto curto', curtas.map(fn => {
  const corpo = ai.slice(ai.indexOf(`export async function ${fn}(`))
  return /^[\s\S]{0,800}maxOutputTokens: SHORT_MAX_OUTPUT_TOKENS/.test(corpo)
}), curtas.map(() => true))
check('IA: chamada interrompida conta o pior caso', /else if \(isAbort\(err\)\) recordModelUsage\(opts\.model, worstCaseUsage\(opts\)\)/.test(ai), true)
check('IA: pior caso = prompt/3 + teto de saída', worstCaseUsage({ prompt: 'x'.repeat(298), maxOutputTokens: 2000 }), { inputTokens: 100, outputTokens: 2000 })
const { DEFAULT_RESERVE_MICROS, costMicros, MODEL_PRICES } = await import('../api/_lib/aiBudget.js')
const modelo = Object.keys(MODEL_PRICES)[0]
check('reserva cobre a saída máxima de uma chamada', DEFAULT_RESERVE_MICROS >= costMicros({ output: DEFAULT_MAX_OUTPUT_TOKENS }, modelo), true)

// ── 4. Convite por e-mail ───────────────────────────────────────────────
const { inviterDisplayName } = await import('../api/invite-friend.js')
check('convite: nome comum passa', inviterDisplayName('Maria Souza', 'Um amigo'), 'Maria Souza')
check('convite: nome com título abreviado passa', inviterDisplayName('Pr. Marcos', 'Um amigo'), 'Pr. Marcos')
check('convite: nome com link vira o genérico', ['Seu acesso expira, entre em golpe.com', 'http://x', 'www.algo', 'a@b'].map(n => inviterDisplayName(n, 'Um amigo')), ['Um amigo', 'Um amigo', 'Um amigo', 'Um amigo'])
check('convite: no máximo 40 caracteres', inviterDisplayName('A'.repeat(80), 'Um amigo').length, 40)
check('convite: vazio vira o genérico', inviterDisplayName('   ', 'Um amigo'), 'Um amigo')
const invite = ler('api/invite-friend.js')
check('convite: endereço já convidado não recebe outro e-mail', /if \(outcome === 'already_invited'\) return json\(\{ status: 'ok' \}\)/.test(invite), true)

// ── A migração ──────────────────────────────────────────────────────────
const sql = ler('supabase/migrations/0115_custos_e_abuso.sql')
const sql116 = ler('supabase/migrations/0116_chat_so_o_servidor_grava.sql')
check('0116: o app deixa de gravar no chat (e a 0115 não mexe nisso)', [/drop policy if exists "usuario insere as proprias mensagens" on public\.text_ai_chats;/.test(sql116), /text_ai_chats/.test(sql.replace(/^--.*$/gm, ''))], [true, false])
check('0116: avisa que vai depois do deploy', /ORDEM: aplicar só DEPOIS do deploy/.test(sql116), true)
check('0115: o convite conta e grava sob trava por pessoa', /pg_advisory_xact_lock\(hashtextextended\('request_friend_by_email:' \|\| p_caller::text, 0\)\)/.test(sql), true)
check('0115: um convite por endereço a cada 2 dias', [/target_hash = v_hash and created_at > now\(\) - interval '2 days'/.test(sql), /then 'already_invited' else 'not_found'/.test(sql)], [true, true])
check('0115: a voz confere o mês sob trava', [/pg_advisory_xact_lock\(hashtextextended\('claim_tts_generation:'/.test(sql), /p_month_max integer default null/.test(sql)], [true, true])
check('0115: funções só para o service role', [
  /revoke all on function public\.request_friend_by_email\(uuid, text, integer\) from public, anon, authenticated;/.test(sql),
  /grant execute on function public\.request_friend_by_email\(uuid, text, integer\) to service_role;/.test(sql),
  /revoke all on function public\.claim_tts_generation\(uuid, text, integer, integer\) from public, anon, authenticated;/.test(sql),
  /grant execute on function public\.claim_tts_generation\(uuid, text, integer, integer\) to service_role;/.test(sql),
], [true, true, true, true])
check('0115: toda função security definer fixa o search_path', (sql.match(/security definer\nset search_path = public/g) ?? []).length, (sql.match(/security definer/g) ?? []).length)

if (failures) { console.log(`\n${failures} teste(s) falharam.`); process.exit(1) }
console.log('\nTodos os testes de custos e abuso passaram.')
