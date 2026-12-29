// O estudo que está sendo montado (ou que ficou pronto e espera a decisão
// da pessoa), guardado no servidor em study_drafts (migração 0132). Regras
// puras; quem fala com o banco é studyDraftsStore.js.

// O servidor tem 240 s para montar. Uma linha "montando" mais velha que
// isto parou no caminho.
export const BUILD_LIMIT_MS = 270_000
// Uma falha antiga não interessa mais.
const FAILED_VISIBLE_MS = 24 * 60 * 60 * 1000

// 'building' | 'ready' | 'failed' | 'gone' (cancelado, ou a linha sumiu).
export function draftState(row, nowMs) {
  if (!row || row.status === 'cancelled') return 'gone'
  if (row.status === 'ready') return row.plan?.passages?.length ? 'ready' : 'failed'
  if (row.status === 'failed') return 'failed'
  return nowMs - Date.parse(row.created_at) > BUILD_LIMIT_MS ? 'failed' : 'building'
}

// O que avisar: primeiro o que está sendo montado agora, depois a proposta
// mais recente que espera decisão, depois uma falha recente. `openId` é a
// proposta que já está aberta na tela.
export function waitingStudy(rows, nowMs, openId = null) {
  const all = (rows ?? [])
    .filter(r => r.id !== openId)
    .map(row => ({ id: row.id, state: draftState(row, nowMs), title: row.plan?.title ?? row.scope, row }))
    .sort((a, b) => Date.parse(b.row.created_at) - Date.parse(a.row.created_at))
  return all.find(d => d.state === 'building')
    ?? all.find(d => d.state === 'ready')
    ?? all.find(d => d.state === 'failed' && nowMs - Date.parse(d.row.created_at) < FAILED_VISIBLE_MS)
    ?? null
}

// A linha pronta no formato que a tela da proposta usa.
export function proposalFromDraft(row) {
  return { ...row.plan, format: row.format, publicToBank: row.public_to_bank === true, mode: 'generate', draftId: row.id }
}

// O plano como ele é guardado (sem os campos que só a tela usa).
export function planForDraft(proposal) {
  const { draftId, mode, publicToBank, format, ...plan } = proposal
  return plan
}

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

// Espera o estudo que o servidor continua montando depois que a conexão
// caiu, lendo a linha com `read`. Devolve o plano, ou lança: o código da falha do servidor,
// 'network_error' (a linha nem chegou a existir) ou 'study_still_building'
// (sem internet até o fim; o estudo pode estar pronto lá).
export async function waitForDraft(read, startedAtMs, { signal, now = Date.now, everyMs = 4000 } = {}) {
  let offlineAfterLimit = 0
  let missing = 0
  while (!signal?.aborted) {
    try {
      const row = await read()
      const state = draftState(row, now())
      if (state === 'ready') return row.plan
      if (state === 'failed') throw Object.assign(new Error(row.error || 'ai_generation_failed'), { final: true })
      // A linha pode demorar um instante para nascer.
      if (state === 'gone' && ++missing >= 3) throw Object.assign(new Error('network_error'), { final: true })
    } catch (err) {
      if (err.final) throw err
      // Sem internet: insiste. Passado o prazo (o celular pode ter dormido
      // por muito tempo), dá mais algumas chances à conexão que voltou.
      if (now() - startedAtMs > BUILD_LIMIT_MS && ++offlineAfterLimit >= 5) throw new Error('study_still_building')
    }
    await wait(everyMs)
  }
  throw new Error('cancelled')
}
