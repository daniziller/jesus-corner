// GrupoPanel.jsx — a ficha de um grupo na gaveta, aberta da área Grupos, da
// ficha de uma pessoa ou de um aviso: os números, quem lidera, as pessoas, o
// mural e o que dá para fazer (falar com a liderança, trocar a liderança,
// gerar um código novo, encerrar). Dados e ações de /api/admin/groups.
import { useCallback, useEffect, useState } from 'react'
import { usePainel } from './Painel'
import { dateLabel, plural, whenLabel } from './hojeMath'
import { T as makeT, e, Confirmar, Fatos, Tag } from './painelEstilo'
import { A as makeA, LinhaLink } from './Topo'
import { G } from './GruposSection'

// O formulário de "Mais ações" abre no pé da ficha: rola até aparecer.
const mostrar = el => el?.scrollIntoView({ block: 'nearest' })

export default function GrupoPanel({ lang, id }) {
  const { api, back, changed, open, openPerson } = usePainel()
  const T = makeT(lang), A = makeA(lang), g = G(lang)
  const [group, setGroup] = useState(null)
  const [failed, setFailed] = useState(false)
  // Uma ação aberta por vez: 'message' | 'leader' | 'code' | 'end'.
  const [form, setForm] = useState(null)
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const reload = useCallback(() => {
    setFailed(false)
    return api.getAdminGroupDetail(id).then(setGroup).catch(() => setFailed(true))
  }, [api, id])
  useEffect(() => { reload() }, [reload])

  if (!group) {
    return failed
      ? <div role="alert"><p style={e.empty}>{g('loadFailed')}</p><button type="button" style={e.btn} onClick={reload}>{T('retry')}</button></div>
      : <p style={e.empty}>{T('loading')}</p>
  }

  const now = new Date()
  const toggle = next => { setForm(f => (f === next ? null : next)); setValue(''); setError(''); setNotice('') }

  async function run(action, extra, done) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await api.adminGroupAction({ groupId: id, action, ...extra })
      changed()
      // O grupo encerrado não existe mais: volta para de onde se veio.
      if (action === 'end_group') { back(); return }
      setForm(null)
      setValue('')
      setNotice(g(done))
      await reload()
    } catch {
      setError(T('actionFailed'))
    } finally { setBusy(false) }
  }

  const others = group.otherMembers ?? []
  const confirmar = (label, onClick, disabled, danger) => (
    <Confirmar lang={lang} label={label} onClick={onClick} disabled={disabled} danger={danger} busy={busy} error={error} onCancel={() => toggle(form)} />
  )
  const acao = (formId, label, danger) => (
    <button type="button" aria-expanded={form === formId} style={{ ...e.link, ...(danger ? { color: 'var(--bento-destructive)' } : null) }} onClick={() => toggle(formId)}>{label}</button>
  )

  return (
    <>
      <h2 style={e.title}>{group.name}</h2>
      {(group.flagged || group.stopped) && (
        <div style={{ ...e.tags, marginTop: 8 }}>
          {group.flagged && <Tag tone="warn">{g('tagFlagged')}</Tag>}
          {group.stopped && <Tag>{g('tagStopped')}</Tag>}
        </div>
      )}
      {(group.flagged || group.stopped) && (
        <div style={e.quote}>
          {group.flagged && <p style={{ margin: 0 }}><b>{g('whyFlagged')}: </b>{group.whyFlagged}</p>}
          {group.stopped && <p style={{ margin: 0 }}>{g('whyStopped')}</p>}
        </div>
      )}

      <div style={e.btnRow}>
        {group.adminUserId && <button type="button" aria-expanded={form === 'message'} style={e.btn} onClick={() => toggle('message')}>{g('messageBtn')}</button>}
      </div>
      {notice && <p role="status" style={e.notice}>{notice}</p>}
      {form === 'message' && (
        <div style={e.form}>
          <label style={{ ...e.label, marginTop: 0 }} htmlFor="painel-grupo-mensagem">{g('messageLabel', { name: group.adminName })}</label>
          <textarea id="painel-grupo-mensagem" rows={5} style={e.field} value={value} onChange={ev => setValue(ev.target.value)} />
          <p style={e.note}>{g('messageNote')}</p>
          {confirmar(g('messageSend'), () => run('message_admin', { message: value.trim() }, 'messageSent'), !value.trim())}
        </div>
      )}

      <Fatos items={[
        [g('fLeader'), group.adminName || g('noLeader'), group.adminUserId ? () => openPerson(group.adminUserId) : null],
        [g('fPeople'), group.memberCount],
        [g('fRecent'), group.recentJoins],
        [g('fReading'), group.readingPct == null ? '—' : `${group.readingPct}%`],
        group.openReportsCount != null && [g('fReports'), group.openReportsCount],
        [g('fCreated'), dateLabel(group.createdAt, now, lang)],
        [g('fCode'), group.inviteCode || '—'],
      ]} />

      <div style={{ ...e.card, marginTop: 14 }}><ul style={e.list}>
        <LinhaLink first title={A('membersBtn', { n: group.memberCount })} onClick={() => open({ type: 'members', group })} />
        <LinhaLink title={g('wallBtn')} onClick={() => open({ type: 'wall', group })} />
      </ul></div>

      <h3 style={e.h3}>{T('moreTitle')}</h3>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
        {others.length > 0 && acao('leader', g('leaderBtn'))}
        {acao('code', g('codeBtn'))}
        {acao('end', g('endBtn'), true)}
      </div>
      {form === 'leader' && (
        <div ref={mostrar} style={e.form}>
          <label style={{ ...e.label, marginTop: 0 }} htmlFor="painel-grupo-lider">{g('leaderLabel')}</label>
          <select id="painel-grupo-lider" style={e.field} value={value} onChange={ev => setValue(ev.target.value)}>
            <option value="">{g('leaderPick')}</option>
            {others.map(m => <option key={m.userId} value={m.userId}>{m.name || '—'}</option>)}
          </select>
          <p style={e.note}>{g('leaderNote')}</p>
          {confirmar(g('leaderConfirm'), () => run('change_admin', { newAdminUserId: value }, 'leaderDone'), !value)}
        </div>
      )}
      {form === 'code' && (
        <div ref={mostrar} style={e.form}>
          <p style={{ ...e.note, marginTop: 0 }}>{g('codeNote', { code: group.inviteCode })}</p>
          {confirmar(g('codeConfirm'), () => run('invalidate_code', null, 'codeDone'))}
        </div>
      )}
      {form === 'end' && (
        <div ref={mostrar} style={e.form}>
          <label style={{ ...e.label, marginTop: 0, fontWeight: 500 }} htmlFor="painel-grupo-fim">{g(plural(group.memberCount, 'endNote'), { n: group.memberCount, name: group.name })}</label>
          <input id="painel-grupo-fim" autoComplete="off" placeholder={group.name} style={e.field} value={value} onChange={ev => setValue(ev.target.value)} />
          {confirmar(g('endConfirm'), () => run('end_group'), value.trim() !== group.name.trim(), true)}
        </div>
      )}
    </>
  )
}

export function MuralPanel({ lang, group }) {
  const { api } = usePainel()
  const T = makeT(lang), g = G(lang)
  const [comments, setComments] = useState(null)
  const [failed, setFailed] = useState(false)
  const load = useCallback(() => {
    setFailed(false)
    return api.getGroupWall(group.id).then(setComments).catch(() => setFailed(true))
  }, [api, group.id])
  useEffect(() => { load() }, [load])
  const now = new Date()
  return (
    <>
      <h2 style={e.title}>{g('wallTitle', { name: group.name })}</h2>
      <p style={e.why}>{g('wallWhy')}</p>
      {failed && <div role="alert"><p style={e.empty}>{T('loadFailed')}</p><button type="button" style={e.btn} onClick={load}>{T('retry')}</button></div>}
      {!comments && !failed && <p style={e.empty}>{T('loading')}</p>}
      {comments?.length === 0 && <p style={e.empty}>{g('wallEmpty')}</p>}
      {comments?.length > 0 && (
        <div style={e.card}><ul style={e.list}>
          {comments.map((c, i) => (
            <li key={c.id} style={{ ...e.row, display: 'block', minHeight: 0, ...(i === 0 ? { borderTop: 'none' } : null) }}>
              <p style={{ ...e.rowText, margin: 0 }}><b style={{ color: 'var(--bento-ink)' }}>{c.name || '—'}</b> · {whenLabel(c.createdAt, now, lang, T)}</p>
              <p style={{ font: '500 15px/1.5 var(--font-bento)', margin: '4px 0 0', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{c.body}</p>
            </li>
          ))}
        </ul></div>
      )}
    </>
  )
}
