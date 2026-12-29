// Para onde cada aviso leva. Puro, sem I/O — testado em
// scripts/test-avisos-destino.mjs.
//
// Um aviso só mostra a seta quando existe uma tela para abrir. Os outros
// (moderação, recado da equipe) são para ler ali mesmo: tocar só marca como
// lido, sem fechar o painel — antes todos tinham seta e a maioria não abria
// nada.

// { kind: 'summary', index } · { kind: 'upgrade' } · { kind: 'group',
// groupId, view? } (sem groupId: a tela inicial da Comunidade) ·
// { kind: 'groupAdmin', groupId } · null.
export function noticeTarget(notice, summaries = []) {
  switch (notice?.type) {
    case 'weekly_summary': return { kind: 'summary', index: summaryIndexFor(notice, summaries) }
    case 'contribution_reminder':
    case 'access_granted': return { kind: 'upgrade' }
    case 'group_encouragement':
    case 'group_joined': return { kind: 'group', groupId: notice.group_id ?? null }
    case 'group_challenge': return { kind: 'group', groupId: notice.group_id ?? null }
    case 'group_study': return { kind: 'group', groupId: notice.group_id ?? null, view: 'studies' }
    case 'group_activity': return { kind: 'group', groupId: notice.group_id ?? null, view: 'activities' }
    // As duas linhas de quem modera (não são avisos gravados).
    case 'join_requests': return { kind: 'group', groupId: notice.group_id, view: 'people' }
    case 'group_reports': return { kind: 'groupAdmin', groupId: notice.group_id }
    default: return null
  }
}

// De qual semana é o aviso "Sua semana está pronta": o resumo mais recente
// que já existia quando o aviso saiu (a lista vem da mais nova para a mais
// antiga). Sem achar, a mais recente.
export function summaryIndexFor(notice, summaries = []) {
  const at = new Date(notice?.created_at ?? NaN).getTime()
  if (Number.isNaN(at)) return 0
  const index = summaries.findIndex(s => s?.computedAt && new Date(s.computedAt).getTime() <= at)
  return index < 0 ? 0 : index
}

// ── O que espera quem modera ────────────────────────────────────────────

// Os grupos que a pessoa modera com alguma coisa por responder: quantos
// pediram para entrar e quantas denúncias estão abertas. `requests` e
// `reports` são as linhas do banco, uma por pedido/denúncia.
export function moderationPending(groups, requests, reports) {
  const count = (rows, id) => (rows ?? []).filter(r => r.group_id === id).length
  return (groups ?? [])
    .filter(g => g.myRole === 'moderator')
    .map(g => ({ groupId: g.groupId, groupName: g.name, joinRequests: count(requests, g.groupId), reports: count(reports, g.groupId) }))
    .filter(g => g.joinRequests > 0 || g.reports > 0)
}

export function moderationCount(pending) {
  return (pending ?? []).reduce((sum, g) => sum + g.joinRequests + g.reports, 0)
}

// ── Endereço que abre uma tela ──────────────────────────────────────────

// O push e o e-mail do resumo da semana abrem o app neste endereço.
export const WEEK_SUMMARY_PATH = '/?abrir=resumo-da-semana'

// 'summary' ou null: o que um endereço (completo ou só o final) pede para
// abrir.
export function targetFromUrl(url) {
  const query = String(url ?? '').split('?')[1]?.split('#')[0] ?? ''
  return new URLSearchParams(query).get('abrir') === 'resumo-da-semana' ? 'summary' : null
}

// O mesmo endereço sem o pedido, para não abrir de novo ao recarregar. Os
// outros parâmetros (origem de um anúncio, volta do pagamento) ficam.
export function withoutTarget(search) {
  const params = new URLSearchParams(String(search ?? ''))
  params.delete('abrir')
  const rest = params.toString()
  return rest ? `?${rest}` : ''
}
