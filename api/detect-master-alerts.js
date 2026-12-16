// Detector de alertas do Master (handoff-admin-42, Bloco 5: 42b) — cron.
// Regra 6.4: só 4 tipos, cada um com gatilho específico. Três têm fonte de
// dado real hoje e ganham detector; "técnico" fica com o TIPO pronto no
// schema (migration 0069) mas SEM detector — disclosed: este app não tem
// infraestrutura de rastreio de falha técnica (crash/sync reporting),
// então criar esse alerta de verdade exigiria construir essa infra
// primeiro, fora do escopo desta leva. O exemplo do quadro 42b
// ("Sincronização... 214 sessões") é ilustrativo, não um dado real.
//
// - denúncia escalada: espelha 1:1 group_message_reports.status='escalated'
//   (mesma fonte de 42f) — um alerta por denúncia, sem duplicar se já
//   existe (confere antes de inserir; o índice único em master_alerts é
//   só a rede de segurança).
// - crescimento: mesmo spikeFlag que 42g já calcula pra sinalizar o
//   grupo (computeGroupStats, api/admin/groups.js) — um alerta por grupo
//   sinalizado; enquanto aberto não duplica, e depois de fechado reabre a
//   mesma linha num pico novo.
// - cancelamentos: subscriptions.status='canceled' com updated_at nas
//   últimas 24h, comparado à média diária dos 7 dias anteriores (total/7) — só
//   dispara se hoje for >=3x a média E >=3 cancelamentos (evita alerta por
//   ruído de base pequena).
import { createClient } from '@supabase/supabase-js'
import { computeGroupStats } from './admin/groups.js'
import { fetchAllPaged } from './_lib/paged.js'

const supabaseAdmin = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
const DAY_MS = 86400000
// Mesma janela de "entradas recentes" de computeGroupStats (api/admin/groups.js).
const SPIKE_WINDOW_MS = 2 * DAY_MS

async function detectDenuncia() {
  const { data: reports } = await supabaseAdmin
    .from('group_message_reports')
    .select('id, reason, group:reading_groups!group_message_reports_group_id_fkey(name)')
    .eq('status', 'escalated')
  if (!reports?.length) return
  // Só insere o que ainda não tem alerta. Antes inseria TODA denúncia
  // escalada a cada execução do cron e contava com o 23505 do índice único
  // pra descartar a repetida: cada rodada gerava um erro de chave duplicada
  // no log do Postgres por denúncia ainda aberta (centenas por dia, e
  // escondia erro de verdade). (insert e não upsert com onConflict: o
  // índice único de master_alerts é parcial — where source_id is not
  // null — e o Postgres recusa índice parcial como alvo de ON CONFLICT.)
  const ids = reports.map(r => r.id)
  const { data: existing, error: existingErr } = await supabaseAdmin.from('master_alerts')
    .select('source_id').eq('kind', 'denuncia').eq('source', 'group_message_reports').in('source_id', ids)
  if (existingErr) {
    console.error('[detect-master-alerts] denúncia', existingErr.message)
    return
  }
  const known = new Set((existing ?? []).map(a => a.source_id))
  const nowIso = new Date().toISOString()
  const rows = reports.filter(r => !known.has(r.id)).map(r => ({
    kind: 'denuncia', source: 'group_message_reports', source_id: r.id,
    title: 'Denúncia escalada',
    detail: `${r.group?.name ?? 'Grupo'} · motivo: ${r.reason}`,
    primary_action: 'moderation_case',
    status: 'open', updated_at: nowIso,
  }))
  if (!rows.length) return
  const { error } = await supabaseAdmin.from('master_alerts').insert(rows)
  // 23505 só numa corrida rara (duas execuções ao mesmo tempo): o lote
  // inteiro volta atrás, e a próxima rodada insere o que faltou.
  if (error && error.code !== '23505') console.error('[detect-master-alerts] denúncia', error.message)
}

async function detectCrescimento() {
  const { data: groups } = await supabaseAdmin.from('reading_groups').select('id, name, created_at')
  // Paginado e só 'joined' (computeGroupStats já descarta o resto): a
  // tabela inteira passa de 1.000 linhas cedo, e o corte silencioso deixava
  // grupos com lista de membros pela metade — pico perdido ou inventado.
  const { data: allMembers, error: membersErr } = await fetchAllPaged(supabaseAdmin, 'reading_group_members', 'group_id, user_id, status, joined_at, role', {
    apply: q => q.eq('status', 'joined'),
    order: ['group_id', 'user_id'],
  })
  if (membersErr) {
    console.error('[detect-master-alerts] membros', membersErr.message)
    return
  }
  const membersByGroup = new Map()
  for (const m of allMembers ?? []) {
    if (!membersByGroup.has(m.group_id)) membersByGroup.set(m.group_id, [])
    membersByGroup.get(m.group_id).push(m)
  }
  for (const g of groups ?? []) {
    const stats = await computeGroupStats(g, membersByGroup.get(g.id) ?? [])
    if (!stats.spikeFlag) continue
    // Uma linha por grupo (índice único kind+source+source_id vale pra
    // QUALQUER status): procurar só a aberta fazia o insert bater no 23505
    // em silêncio depois que o Master arquivava/resolvia, e o grupo nunca
    // mais alertava até a retenção apagar a linha (180 dias). Agora: aberta
    // = não mexe; fechada há mais que a janela do pico (2 dias) = é um pico
    // novo, reabre a mesma linha; fechada há menos = é o mesmo pico que o
    // Master já tratou, não insiste.
    const { data: existing } = await supabaseAdmin.from('master_alerts')
      .select('id, status, updated_at').eq('kind', 'crescimento').eq('source', 'reading_groups').eq('source_id', g.id).maybeSingle()
    if (existing?.status === 'open') continue
    if (existing && Date.now() - new Date(existing.updated_at).getTime() < SPIKE_WINDOW_MS) continue
    const nowIso = new Date().toISOString()
    const fields = {
      title: 'Entradas muito acima da média',
      detail: `${g.name} · ${stats.recentJoins} entradas nos últimos 2 dias`,
      primary_action: 'group_detail',
      status: 'open', seen_at: null, created_at: nowIso, updated_at: nowIso,
    }
    const { error } = existing
      ? await supabaseAdmin.from('master_alerts').update(fields).eq('id', existing.id)
      : await supabaseAdmin.from('master_alerts').insert({ kind: 'crescimento', source: 'reading_groups', source_id: g.id, ...fields })
    if (error && error.code !== '23505') console.error('[detect-master-alerts] crescimento', error.message)
  }
}

async function detectCancelamentos() {
  // Janelas corridas: "hoje" = últimas 24h (o que o cabeçalho promete) e a
  // base = os 7 dias inteiros antes disso, sempre dividida por 7. Antes a
  // média só contava os dias que TIVERAM cancelamento (3 num dia só davam
  // média 3, não 0,43) e "hoje" era o dia UTC — o alerta quase nunca saía.
  const now = Date.now()
  const since24h = now - DAY_MS
  const since8d = now - 8 * DAY_MS
  const { data: recent, error } = await supabaseAdmin
    .from('subscriptions')
    .select('updated_at')
    .eq('status', 'canceled')
    .gte('updated_at', new Date(since8d).toISOString())
  if (error) {
    console.error('[detect-master-alerts] cancelamentos', error.message)
    return
  }
  let todayCount = 0
  let priorTotal = 0
  for (const r of recent ?? []) {
    if (new Date(r.updated_at).getTime() >= since24h) todayCount++
    else priorTotal++
  }
  const avgDaily = priorTotal / 7

  if (todayCount >= 3 && todayCount >= avgDaily * 3) {
    const { data: existing } = await supabaseAdmin.from('master_alerts')
      .select('id').eq('kind', 'cancelamentos').eq('source', 'subscriptions').is('source_id', null).eq('status', 'open')
      .gte('created_at', new Date(Date.now() - DAY_MS).toISOString()).maybeSingle()
    if (!existing) {
      const { error: insertErr } = await supabaseAdmin.from('master_alerts').insert({
        kind: 'cancelamentos', source: 'subscriptions', source_id: null,
        title: 'Cancelamentos acima da média',
        detail: `${todayCount} cancelamentos nas últimas 24h · média diária dos 7 dias anteriores: ${avgDaily.toFixed(1)}`,
        primary_action: null,
        status: 'open',
      })
      if (insertErr) console.error('[detect-master-alerts] cancelamentos', insertErr.message)
    }
  }
}

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET
  if (!secret) {
    console.error('detect-master-alerts: CRON_SECRET não configurado')
    return res.status(500).json({ error: 'server misconfigured' })
  }
  if (req.headers.authorization !== `Bearer ${secret}`) {
    return res.status(401).json({ error: 'unauthorized' })
  }

  await Promise.all([detectDenuncia(), detectCrescimento(), detectCancelamentos()])
  return res.status(200).json({ ok: true })
}
