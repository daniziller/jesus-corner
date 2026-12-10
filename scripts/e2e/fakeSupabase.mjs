// Supabase de mentira, em memória, só para o teste de ponta a ponta do teste
// grátis. Serve o navegador (anon key + token do usuário) e o endpoint real
// api/start-trial.js (service role). Cobre auth (signup com confirmação de
// e-mail, login por senha, refresh, user, logout) e o PostgREST o bastante
// para premium_trials (RLS: dono só lê) e subscriptions; o resto devolve vazio.
import http from 'node:http'
import { randomUUID } from 'node:crypto'

export const ANON = 'anon-key'
export const SERVICE = 'service-key'

export function startFakeSupabase(port) {
  const state = {
    users: new Map(),      // id -> { id, email, password, created_at, confirmed, user_metadata }
    tokens: new Map(),     // access/refresh token -> userId
    tables: { premium_trials: [], subscriptions: [], consents: [] },
    log: [],
  }

  const userJson = u => ({
    id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email,
    email_confirmed_at: u.confirmed ? u.created_at : null, created_at: u.created_at,
    user_metadata: u.user_metadata || {}, app_metadata: { provider: 'email' },
    identities: [{ id: u.id, provider: 'email', identity_id: u.id, user_id: u.id }],
  })
  const session = u => {
    const access = 'at-' + randomUUID(), refresh = 'rt-' + randomUUID()
    state.tokens.set(access, u.id); state.tokens.set(refresh, u.id)
    // expires_in longo: o relógio do navegador anda dias no teste.
    return { access_token: access, refresh_token: refresh, token_type: 'bearer', expires_in: 3600 * 24 * 30, expires_at: Math.floor(Date.now() / 1000) + 3600 * 24 * 30, user: userJson(u) }
  }

  // Usado pelo teste para preparar casos (conta antiga, já assinou...).
  state.addUser = ({ email, password, createdAt, confirmed = true }) => {
    const u = { id: randomUUID(), email, password, created_at: createdAt || new Date().toISOString(), confirmed, user_metadata: { name: email.split('@')[0] } }
    state.users.set(u.id, u)
    return u
  }
  state.confirm = email => { for (const u of state.users.values()) if (u.email === email) u.confirmed = true }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://127.0.0.1:${port}`)
    const cors = {
      'Access-Control-Allow-Origin': req.headers.origin || '*',
      'Access-Control-Allow-Headers': req.headers['access-control-request-headers'] || '*',
      'Access-Control-Allow-Methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS,HEAD',
      'Access-Control-Expose-Headers': 'content-range, x-supabase-api-version',
    }
    const send = (status, body, extra = {}) => {
      res.writeHead(status, { 'Content-Type': 'application/json', ...cors, ...extra })
      res.end(body === undefined ? '' : JSON.stringify(body))
    }
    if (req.method === 'OPTIONS') return send(204)
    let raw = ''
    for await (const c of req) raw += c
    const body = raw ? (() => { try { return JSON.parse(raw) } catch { return raw } })() : null

    const bearer = (req.headers.authorization || '').replace(/^Bearer /, '')
    const isService = bearer === SERVICE || req.headers.apikey === SERVICE && !bearer
    const me = state.users.get(state.tokens.get(bearer))
    const p = url.pathname
    state.log.push(`${req.method} ${p}${url.search}${isService ? ' [service]' : me ? ` [${me.email}]` : ''}`)

    // ── auth ──
    if (p === '/auth/v1/signup' && req.method === 'POST') {
      const existing = [...state.users.values()].find(u => u.email === body.email)
      if (existing && existing.confirmed) {
        // Como o Supabase real com confirmação ligada: usuário de mentira sem identidades.
        return send(200, { id: randomUUID(), email: body.email, identities: [], created_at: new Date().toISOString(), user_metadata: {} })
      }
      const u = existing || state.addUser({ email: body.email, password: body.password, confirmed: false })
      u.user_metadata = body.data || {}
      return send(200, userJson(u)) // sem sessão = precisa confirmar o e-mail
    }
    if (p === '/auth/v1/token') {
      const grant = url.searchParams.get('grant_type')
      if (grant === 'password') {
        const u = [...state.users.values()].find(x => x.email === body.email && x.password === body.password)
        if (!u) return send(400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' })
        if (!u.confirmed) return send(400, { code: 400, error_code: 'email_not_confirmed', msg: 'Email not confirmed' })
        return send(200, session(u))
      }
      if (grant === 'refresh_token') {
        const u = state.users.get(state.tokens.get(body.refresh_token))
        if (!u) return send(400, { code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' })
        return send(200, session(u))
      }
    }
    if (p === '/auth/v1/user') {
      if (!me) return send(401, { code: 401, error_code: 'bad_jwt', msg: 'invalid JWT' })
      return send(200, userJson(me))
    }
    if (p === '/auth/v1/logout') return send(204)
    if (p.startsWith('/auth/v1/')) return send(200, {})

    // ── PostgREST ──
    if (p.startsWith('/rest/v1/rpc/')) return send(200, null)
    if (p.startsWith('/rest/v1/')) {
      const table = p.slice('/rest/v1/'.length)
      const rows = state.tables[table]
      const wantsObject = (req.headers.accept || '').includes('vnd.pgrst.object')
      if (!rows) {
        if (req.method === 'GET' || req.method === 'HEAD') {
          if (wantsObject) return send(406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', details: 'The result contains 0 rows', hint: null })
          return send(200, [], { 'content-range': '*/0' })
        }
        return send(201, wantsObject ? {} : [])
      }
      // Filtros simples col=eq.valor.
      const filters = [...url.searchParams].filter(([k, v]) => /^eq\./.test(v)).map(([k, v]) => [k, v.slice(3)])
      const match = r => filters.every(([k, v]) => String(r[k]) === v)
      if (req.method === 'GET') {
        // RLS de premium_trials e subscriptions: o dono só vê a própria linha.
        let visible = rows.filter(match)
        if (!isService) visible = me ? visible.filter(r => r.user_id === me.id) : []
        const cols = (url.searchParams.get('select') || '*').split(',').map(s => s.trim())
        const out = visible.map(r => cols[0] === '*' ? r : Object.fromEntries(cols.map(c => [c, r[c]])))
        if (wantsObject) return out.length === 1 ? send(200, out[0]) : send(406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' })
        return send(200, out, { 'content-range': `0-${out.length - 1}/${out.length}` })
      }
      if (req.method === 'POST') {
        // Sem política de insert para authenticated: só o service role grava.
        if (!isService) return send(403, { code: '42501', message: `new row violates row-level security policy for table "${table}"` })
        const list = Array.isArray(body) ? body : [body]
        for (const r of list) {
          if (table !== 'consents' && rows.some(x => x.user_id === r.user_id)) return send(409, { code: '23505', message: `duplicate key value violates unique constraint "${table}_pkey"` })
        }
        rows.push(...list)
        return send(201, wantsObject ? list[0] : list)
      }
      return send(403, { code: '42501', message: 'permission denied' })
    }
    if (p.startsWith('/storage/v1/')) return send(400, { error: 'not_found' })
    return send(404, { error: 'not_found' })
  })

  return new Promise(resolve => server.listen(port, '127.0.0.1', () => resolve({ state, close: () => server.close() })))
}
