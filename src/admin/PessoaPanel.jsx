// PessoaPanel.jsx — a ficha de uma pessoa, a mesma no computador e no
// celular, aberta de qualquer nome do painel (src/admin/Painel.jsx): a
// situação da conta, a história dela e o que dá para fazer (mandar um aviso,
// dar acesso, bloquear, excluir a pedido). Dados de api/admin/person.js.
import { useCallback, useEffect, useState } from 'react'
import { t } from '../i18n'
import { usePainel } from './Painel'
import { GRANT_ERRORS } from './masterModerationStore'
import { blockBillingNote, blockBillingIsWarning } from './blockBillingNote'
import { describeModerationAction } from './moderacaoTexto'
import { canGrant, dateLabel, endsLabel, historyOf, initials, platformLabel, plural, priceLabel, whenLabel } from './hojeMath'
import { T as makeT, R as makeR, ctx, e, statusTag, Tag } from './painelEstilo'

const GRANT_KINDS = ['3_months', '6_months', '12_months', 'lifetime']

export default function PessoaPanel({ lang, userId }) {
  const { api, back, changed, openGroup } = usePainel()
  const T = makeT(lang), R = makeR(lang), c = ctx(lang)
  const M = (key, vars) => t(`admin.mobile.${key}`, vars, lang)
  const [person, setPerson] = useState(null)
  const [failed, setFailed] = useState(false)
  // Uma ação aberta por vez: 'message' | 'grant' | 'block' | 'delete'.
  const [form, setForm] = useState(null)
  const [fields, setFields] = useState({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState(null) // { text, warning }

  const reload = useCallback(() => {
    setFailed(false)
    return api.getPersonDetail(userId).then(setPerson).catch(() => setFailed(true))
  }, [api, userId])
  useEffect(() => { reload() }, [reload])

  if (!person) {
    return failed
      ? <div role="alert"><p style={e.empty}>{T('personFailed')}</p><button type="button" style={e.btn} onClick={reload}>{T('retry')}</button></div>
      : <p style={e.empty}>{T('loading')}</p>
  }

  const name = person.name || person.email || R('deletedAccount')
  const sub = person.subscription
  const pastDue = sub?.accessType === 'recurring' && sub.status === 'past_due'
  const set = patch => setFields(f => ({ ...f, ...patch }))
  const toggle = id => { setForm(f => (f === id ? null : id)); setFields(id === 'grant' ? { kind: '3_months' } : {}); setError(''); setNotice(null) }

  // Roda uma ação; `after` recebe a resposta e devolve o aviso a mostrar.
  async function run(action, after, onError) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const result = await action()
      setNotice(after(result) ?? null)
      setForm(null)
      setFields({})
      changed()
      await reload()
    } catch (err) {
      setError(onError?.(String(err?.message ?? '')) ?? T('actionFailed'))
    } finally { setBusy(false) }
  }

  const sendMessage = () => run(
    // Um aviso no app e a notificação do celular, no idioma da conta.
    () => {
      const title = fields.title.trim(), body = fields.body.trim()
      return api.sendBroadcast({ languages: [person.language ?? 'pt'], titlePt: title, titleEn: title, bodyPt: body, bodyEn: body, sendPush: true, sendEmail: false, recipientMode: 'user', recipientUserId: userId, segmentLabel: person.email })
    },
    () => ({ text: T('messageSent') }),
  )
  const grant = () => run(
    () => api.grantAccess({ emailOrName: person.email, kind: fields.kind, reason: fields.reason.trim() }),
    () => ({ text: T('grantDone') }),
    code => t('admin.access.' + (GRANT_ERRORS[code] ?? 'grantFailedError'), undefined, lang),
  )
  const block = () => run(
    () => api.blockPersonAccount({ userId, reason: fields.reason.trim() }),
    // O que houve com a assinatura depois do bloqueio.
    result => {
      const note = blockBillingNote(result)
      return note ? { text: t(note.key, note.vars, lang), warning: blockBillingIsWarning(result) } : { text: T('blockDone') }
    },
    code => M(code.includes('cannot_block_self') ? 'blockSelfError' : 'actionFailed'),
  )
  const enterAs = () => run(() => api.enterAsPerson(userId), () => ({ text: M('enterAsDone') }))
  // Exclusão a pedido (a pessoa escreveu pedindo). Digitar o e-mail da
  // conta confirma — o servidor confere de novo.
  async function remove() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const r = await api.deletePersonAccount({ userId, confirmEmail: fields.email })
      window.alert(M(r?.storeSubscription ? 'deleteDoneStore' : 'deleteDone'))
      changed()
      back()
    } catch (err) {
      setError(M(String(err?.message).includes('confirmation_mismatch') ? 'deleteEmailMismatch' : 'deleteFailed'))
      setBusy(false)
    }
  }

  const facts = [
    [T('fPlan'), sub?.accessType === 'recurring' ? [sub.plan ? R(`plan_${sub.plan}`) : null, priceLabel(sub, T, c.money)].filter(Boolean).join(' · ') || R('plan_unknown') : R(`status_${person.accountStatus}`)],
    sub?.accessType === 'recurring' && sub.store ? [T('fStore'), R(`store_${sub.store}`)] : null,
    ['active', 'trialing', 'past_due'].includes(sub?.status) && sub.currentPeriodEnd ? [T(sub.accessType !== 'recurring' || sub.cancelAtPeriodEnd ? 'fEnds' : 'fRenews'), dateLabel(sub.currentPeriodEnd, c.now, lang)] : null,
    person.accountStatus === 'trial' && person.trial ? [T('fTrial'), endsLabel(person.trial.endsAt, c.now, lang, T)] : null,
    [T('fLastSeen'), person.lastSeenAt ? whenLabel(person.lastSeenAt, c.now, lang, T) : M('never')],
    [T('fRead30d'), T(plural(person.progress.chapters30d ?? 0, 'chapters'), { n: person.progress.chapters30d ?? 0 })],
    [T('fConstancy'), `${person.progress.constancyPct}%`],
    [T('fBible'), `${person.progress.biblePercent}%`],
  ].filter(Boolean)

  const canSend = fields.title?.trim() && fields.body?.trim()
  const actions = (label, onClick, disabled, danger) => (
    <>
      {error && <p role="alert" style={e.error}>{error}</p>}
      <div style={e.btnRow}>
        <button type="button" style={{ ...e.btn, ...(danger ? e.btnDanger : null), opacity: disabled || busy ? .5 : 1 }} disabled={disabled || busy} onClick={onClick}>{label}</button>
        <button type="button" style={{ ...e.btn, ...e.btnSoft }} disabled={busy} onClick={() => toggle(form)}>{T('cancel')}</button>
      </div>
    </>
  )

  return (
    <>
      <div style={p.head}>
        <span style={p.avatar} aria-hidden="true">{initials(name)}</span>
        <div style={{ minWidth: 0 }}>
          <h2 style={e.title}>{name}</h2>
          {person.email && <a href={`mailto:${person.email}`} style={p.email}>{person.email}</a>}
        </div>
      </div>
      <div style={e.tags}>
        {pastDue ? <Tag tone="warn">{R('state_past_due')}</Tag> : [statusTag({ status: person.accountStatus }, lang)].map(([label, tone]) => <Tag key={label} tone={tone}>{label}</Tag>)}
        {sub?.accessType === 'recurring' && sub.status === 'active' && sub.cancelAtPeriodEnd && <Tag tone="warn">{R('state_canceling')}</Tag>}
        {person.blocked && <Tag tone="warn">{T('blocked')}</Tag>}
      </div>

      <div style={e.btnRow}>
        <button type="button" aria-expanded={form === 'message'} style={e.btn} onClick={() => toggle('message')}>{T('messageBtn')}</button>
        {canGrant(person) && person.email && <button type="button" aria-expanded={form === 'grant'} style={{ ...e.btn, ...e.btnSoft }} onClick={() => toggle('grant')}>{M('grantAccessBtn')}</button>}
      </div>
      {notice && <p role={notice.warning ? 'alert' : 'status'} style={notice.warning ? e.error : p.notice}>{notice.text}</p>}
      {!form && error && <p role="alert" style={e.error}>{error}</p>}

      {form === 'message' && (
        <div style={p.form}>
          <p style={{ ...e.note, marginTop: 0 }}>{T(person.language === 'en' ? 'messageNoteEn' : 'messageNote')}</p>
          <label style={e.label} htmlFor="painel-titulo">{T('messageTitleLabel')}</label>
          <input id="painel-titulo" style={e.field} value={fields.title ?? ''} onChange={ev => set({ title: ev.target.value })} />
          <label style={e.label} htmlFor="painel-texto">{T('messageBodyLabel')}</label>
          <textarea id="painel-texto" rows={5} style={e.field} value={fields.body ?? ''} onChange={ev => set({ body: ev.target.value })} />
          {actions(T('messageSend'), sendMessage, !canSend)}
        </div>
      )}
      {form === 'grant' && (
        <div style={p.form}>
          <p style={{ ...e.label, marginTop: 0 }}>{M('grantKindLabel')}</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {GRANT_KINDS.map(k => <button key={k} type="button" aria-pressed={fields.kind === k} style={{ ...p.pill, ...(fields.kind === k ? p.pillOn : null) }} onClick={() => set({ kind: k })}>{t(`admin.access.kind.${k}`, undefined, lang)}</button>)}
          </div>
          <label style={e.label} htmlFor="painel-motivo">{M('grantReasonLabel')}</label>
          <textarea id="painel-motivo" rows={3} style={e.field} placeholder={t('admin.access.reasonPlaceholder', undefined, lang)} value={fields.reason ?? ''} onChange={ev => set({ reason: ev.target.value })} />
          {actions(M('grantConfirmBtn'), grant, !fields.reason?.trim())}
        </div>
      )}

      <div style={e.card}><dl style={p.dl}>
        {facts.map(([label, value], i) => <div key={label} style={{ ...p.fact, ...(i === 0 ? { borderTop: 'none' } : null) }}><dt style={p.dt}>{label}</dt><dd style={p.dd}>{value}</dd></div>)}
        <div style={p.fact}>
          <dt style={p.dt}>{T('fGroups')}</dt>
          <dd style={p.dd}>{person.groups.length === 0 ? T('noGroups') : person.groups.map(g => (
            <button key={g.id} type="button" style={p.group} onClick={() => openGroup(g.id)}>{g.name}{g.role === 'moderator' ? ` · ${T('leader')}` : ''}</button>
          ))}</dd>
        </div>
      </dl></div>

      <h3 style={e.h3}>{T('historyTitle')}</h3>
      <div style={e.card}><dl style={p.dl}>
        {historyOf(person, c.now).map((h, i) => (
          <div key={`${h.kind}-${h.at}`} style={{ ...p.fact, ...(i === 0 ? { borderTop: 'none' } : null) }}>
            <dt style={{ ...p.dt, color: 'var(--bento-ink)' }}>{[T(`h_${h.kind}`), platformLabel(h.platform, T), h.plan ? priceLabel(h, T, c.money) : null].filter(Boolean).join(' · ')}</dt>
            <dd style={{ ...p.dd, fontWeight: 500, color: 'var(--bento-t2)' }}>{whenLabel(h.at, c.now, lang, T)}</dd>
          </div>
        ))}
      </dl></div>

      {person.moderationHistory.length > 0 && (
        <>
          <h3 style={e.h3}>{T('moderationTitle')}</h3>
          <div style={e.card}><dl style={p.dl}>
            {person.moderationHistory.map((h, i) => (
              <div key={i} style={{ ...p.fact, ...(i === 0 ? { borderTop: 'none' } : null) }}>
                <dt style={{ ...p.dt, color: 'var(--bento-ink)' }}>{describeModerationAction(h, lang)}</dt>
                <dd style={{ ...p.dd, fontWeight: 500, color: 'var(--bento-t2)' }}>{dateLabel(h.createdAt, c.now, lang)}</dd>
              </div>
            ))}
          </dl></div>
        </>
      )}

      <h3 style={e.h3}>{T('moreTitle')}</h3>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
        <button type="button" style={e.link} disabled={busy} onClick={enterAs}>{T('viewedBtn')}</button>
        {!person.blocked && <button type="button" aria-expanded={form === 'block'} style={{ ...e.link, color: 'var(--bento-destructive)' }} onClick={() => toggle('block')}>{M('blockAccountConfirmBtn')}</button>}
        {person.email && <button type="button" aria-expanded={form === 'delete'} style={{ ...e.link, color: 'var(--bento-destructive)' }} onClick={() => toggle('delete')}>{M('deleteAccountBtn')}</button>}
      </div>
      {form === 'block' && (
        <div style={p.form}>
          <label style={{ ...e.label, marginTop: 0, fontWeight: 500 }} htmlFor="painel-bloqueio">{M('blockSheetIntro', { name })}</label>
          <textarea id="painel-bloqueio" rows={3} style={e.field} value={fields.reason ?? ''} onChange={ev => set({ reason: ev.target.value })} />
          {actions(M('blockAccountConfirmBtn'), block, !fields.reason?.trim(), true)}
        </div>
      )}
      {form === 'delete' && (
        <div style={p.form}>
          <label style={{ ...e.label, marginTop: 0, fontWeight: 500 }} htmlFor="painel-exclusao">{M('deleteSheetIntro', { name })}</label>
          <input id="painel-exclusao" type="email" autoComplete="off" placeholder={person.email} style={e.field} value={fields.email ?? ''} onChange={ev => set({ email: ev.target.value })} />
          {actions(M('deleteConfirmBtn'), remove, (fields.email ?? '').trim().toLowerCase() !== person.email.toLowerCase(), true)}
        </div>
      )}
    </>
  )
}

const p = {
  head: { display: 'flex', alignItems: 'center', gap: 14, marginBottom: 10 },
  avatar: { width: 58, height: 58, borderRadius: 18, flexShrink: 0, display: 'grid', placeItems: 'center', background: 'var(--bento-sand)', color: 'var(--bento-sand-ink)', font: '800 20px/1 var(--font-bento)' },
  email: { display: 'inline-block', font: '500 14px/1.4 var(--font-bento)', color: 'var(--bento-t2)', overflowWrap: 'anywhere', padding: '4px 0' },
  form: { background: 'var(--bento-card)', borderRadius: 22, padding: '16px 16px 2px', margin: '0 0 14px' },
  notice: { font: '600 14px/1.45 var(--font-bento)', color: '#23602A', margin: '0 0 12px' },
  pill: { minHeight: 44, padding: '0 14px', border: 'none', borderRadius: 99, background: 'var(--bento-line)', cursor: 'pointer', font: '700 14px/1 var(--font-bento)', color: 'var(--bento-t2)' },
  pillOn: { background: 'var(--bento-ink)', color: '#fff' },
  dl: { margin: 0 },
  fact: { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, padding: '11px 0', borderTop: '1px solid var(--bento-line)' },
  dt: { font: '500 14.5px/1.4 var(--font-bento)', color: 'var(--bento-t2)', minWidth: 0, overflowWrap: 'anywhere' },
  dd: { font: '700 14.5px/1.4 var(--font-bento)', margin: 0, textAlign: 'right', flexShrink: 0, maxWidth: '60%' },
  group: { display: 'block', marginLeft: 'auto', border: 'none', background: 'none', padding: '4px 0', cursor: 'pointer', textAlign: 'right', font: '700 14.5px/1.4 var(--font-bento)', color: 'var(--bento-ink)', textDecoration: 'underline', textDecorationColor: 'var(--bento-accent)', textUnderlineOffset: 3 },
}
