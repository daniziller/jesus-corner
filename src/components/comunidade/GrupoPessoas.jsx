// GrupoPessoas.jsx — as pessoas de um grupo: quem está nele (com o selo de
// moderador), tornar alguém moderador (quem modera) ou tirar a moderação
// (quem criou o grupo), bloquear alguém (o "…" de cada pessoa) e convidar
// os amigos que ainda não estão no grupo.
import { useEffect, useRef, useState } from 'react'
import { t } from '../../i18n'
import Cabecalho from './Cabecalho'
import AppIcon from '../../icons/AppIcon'
import FolhaInferior from '../FolhaInferior'
import FolhaBloquear from '../FolhaBloquear'
import FolhaRemoverDoGrupo from '../FolhaRemoverDoGrupo'
import { e, Esqueleto } from './estilos'
import { avatarInitialsOf } from '../../utils/avatarInitials'
import { getFriends } from '../../friends/friendsStore'
import { setMemberRole, inviteFriendToGroup, getPendingJoinRequests, respondToJoinRequest } from '../../groups/groupsStore'
import { plural, invitableFriends, removableMemberIds, canChangeRole, roleErrorKey, visibleMembers, MEMBERS_PAGE, MEMBERS_SEARCH_FROM } from '../../comunidade/comunidadeMath'

const realApi = { friends: getFriends, setRole: setMemberRole, invite: inviteFriendToGroup, requests: getPendingJoinRequests, answerRequest: respondToJoinRequest }

export default function GrupoPessoas({ lang, groupId, groupName, members, isModerator, myUserId, createdBy, focusInvite = false, onBack, onChange, api = realApi, blockApi, removeApi }) {
  const L = (k, vars) => t(`community.${k}`, vars, lang)
  const [friends, setFriends] = useState(null)
  const [invited, setInvited] = useState([])
  const [busy, setBusy] = useState(null)
  // null, ou a chave do texto do erro (community.*).
  const [failed, setFailed] = useState(null)
  const inviteRef = useRef(null)
  // O "…" de uma pessoa (a folha com Bloquear) e a confirmação.
  const [menuFor, setMenuFor] = useState(null)
  const [blocking, setBlocking] = useState(null)
  const [removing, setRemoving] = useState(null)
  const removable = removableMemberIds(members, myUserId)
  // Grupo grande: busca pelo nome e a lista em partes de 50.
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(MEMBERS_PAGE)
  const shown = visibleMembers(members, query, limit)

  useEffect(() => {
    api.friends().then(setFriends).catch(err => { console.error('[grupo] amigos', err); setFriends([]) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // Quem pediu para entrar pelo código do grupo: só o moderador vê e
  // responde. Antes isso só aparecia no painel do grupo (Perfil), e o
  // pedido ficava esperando sem ninguém ver.
  const [requests, setRequests] = useState([])
  useEffect(() => {
    if (!isModerator || !api.requests) return
    api.requests(groupId).then(setRequests).catch(err => console.error('[grupo] pedidos de entrada', err))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupId, isModerator])
  const answerRequest = (r, accept) => act(r.userId, async () => {
    await api.answerRequest(groupId, r.userId, accept)
    setRequests(list => list.filter(x => x.userId !== r.userId))
    if (accept) onChange?.()
  })
  // Vindo do "Convidar" do grupo, a tela já abre na parte de convidar.
  useEffect(() => {
    if (focusInvite && friends) inviteRef.current?.scrollIntoView({ block: 'start' })
  }, [focusInvite, friends])

  async function act(id, action) {
    setBusy(id)
    setFailed(null)
    try {
      await action()
    } catch (err) {
      console.error('[grupo] pessoas', err)
      // Quem foi removido do grupo só volta por um moderador (migração
      // 0090): o convite de um membro comum é recusado com essa mensagem.
      const msg = String(err?.message ?? '')
      setFailed(msg.includes('removed_from_group') ? 'inviteRemovedMember' : roleErrorKey(msg))
    } finally {
      setBusy(null)
    }
  }
  const changeRole = m => act(m.userId, async () => { await api.setRole(groupId, m.userId, m.role === 'moderator' ? 'member' : 'moderator'); onChange() })
  const invite = f => act(f.userId, async () => { await api.invite(groupId, f.userId); setInvited(list => [...list, f.userId]) })

  const canInvite = invitableFriends(friends, members)

  return (
    <div style={e.screen} data-comunidade="pessoas">
      <Cabecalho lang={lang} title={L('peopleTitle')} sub={`${groupName} · ${t(plural('community.people', members.length).key, { n: members.length }, lang)}`} onBack={onBack} />
      <div style={e.body}>
        {requests.length > 0 && (
          <>
            <h2 style={e.label}>{L('joinRequestsLabel')}</h2>
            <section style={e.listCard} aria-label={L('joinRequestsLabel')} data-pedidos-de-entrada>
              {requests.map((r, i) => (
                <div key={r.userId} style={{ ...e.row, ...(i === requests.length - 1 ? e.rowLast : null) }}>
                  <span aria-hidden="true" style={e.avatar}>{avatarInitialsOf(r.name).slice(0, 1)}</span>
                  <span style={e.rowText}><span style={e.rowTitle}>{r.name}</span></span>
                  <button type="button" style={e.textBtn} disabled={busy === r.userId} onClick={() => answerRequest(r, false)}>{L('joinRequestDecline')}</button>
                  <button type="button" style={e.small} disabled={busy === r.userId} onClick={() => answerRequest(r, true)}>{L('joinRequestAccept')}</button>
                </div>
              ))}
            </section>
          </>
        )}
        {members.length > MEMBERS_SEARCH_FROM && (
          <input
            type="search" value={query} onChange={ev => { setQuery(ev.target.value); setLimit(MEMBERS_PAGE) }}
            placeholder={L('peopleSearch')} aria-label={L('peopleSearch')} style={s2.search} data-busca-pessoas
          />
        )}
        {query && shown.matching === 0 && <section style={e.card}><p style={e.empty}>{L('peopleSearchNone')}</p></section>}
        {shown.rows.length > 0 && <section style={e.listCard} aria-label={L('peopleTitle')}>
          {shown.rows.map((m, i) => (
            <div key={m.userId} style={{ ...e.row, ...(i === shown.rows.length - 1 ? e.rowLast : null) }} data-pessoa={m.userId}>
              <span aria-hidden="true" style={e.avatar}>{avatarInitialsOf(m.name).slice(0, 1)}</span>
              <span style={e.rowText}>
                <span style={e.rowTitle}>{m.userId === myUserId ? L('you') : m.name}</span>
                {/* O papel vai embaixo do nome: ao lado, com o botão, o nome era cortado. */}
                {m.role === 'moderator' && <span style={e.rowSub}>{L('moderator')}</span>}
              </span>
              {/* Tirar a moderação de outra pessoa é só de quem criou o grupo (0109). */}
              {canChangeRole(m, { members, myUserId, isModerator, createdBy }) && (
                <button type="button" style={e.textBtn} disabled={busy === m.userId} onClick={() => changeRole(m)}>
                  {L(m.role === 'moderator' ? 'demote' : 'promote')}
                </button>
              )}
              {m.userId !== myUserId && (
                <button type="button" style={s2.more} onClick={() => setMenuFor(m)} aria-label={t('blocking.moreAria', { name: m.name }, lang)} data-mais-pessoa={m.userId}>
                  <AppIcon name="MoreHorizontal" size={18} strokeWidth={2.2} color="var(--bento-t2)" />
                </button>
              )}
            </div>
          ))}
        </section>}
        {shown.hidden > 0 && (
          <button type="button" style={e.textBtn} onClick={() => setLimit(n => n + MEMBERS_PAGE)} data-ver-mais-pessoas>
            {L('peopleMore', { n: shown.hidden })}
          </button>
        )}
        {failed && <p style={e.error} role="alert">{L(failed)}</p>}

        <h2 style={e.label} ref={inviteRef}>{L('inviteFriendsLabel')}</h2>
        {friends === null ? <Esqueleto heights={[124]} /> : canInvite.length === 0 ? (
          <section style={e.card}><p style={e.empty}>{L(friends.length === 0 ? 'inviteNoFriends' : 'inviteAllIn')}</p></section>
        ) : (
          <section style={e.listCard} aria-label={L('inviteFriendsLabel')}>
            {canInvite.map((f, i) => (
              <div key={f.userId} style={{ ...e.row, ...(i === canInvite.length - 1 ? e.rowLast : null) }} data-convidar={f.userId}>
                <span aria-hidden="true" style={{ ...e.avatar, overflow: 'hidden' }}>
                  {f.avatarUrl ? <img src={f.avatarUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : avatarInitialsOf(f.name).slice(0, 1)}
                </span>
                <span style={e.rowText}><span style={e.rowTitle}>{f.name}</span></span>
                {invited.includes(f.userId)
                  ? <p style={{ ...e.rowSub, fontWeight: 700, padding: '0 6px' }}>{L('inviteSent')}</p>
                  : <button type="button" style={e.small} disabled={busy === f.userId} onClick={() => invite(f)}>{L('invite')}</button>}
              </div>
            ))}
          </section>
        )}
      </div>
      {menuFor && (
        <FolhaInferior onClose={() => setMenuFor(null)} labelledBy="opcoes-da-pessoa" fixed>
          <h2 style={e.sheetTitle} id="opcoes-da-pessoa">{menuFor.name}</h2>
          <button type="button" style={{ ...e.sheetRow, ...(isModerator && removable.has(menuFor.userId) ? null : e.rowLast) }} onClick={() => { setBlocking(menuFor); setMenuFor(null) }} data-acao="block">
            <AppIcon name="Ban" size={18} strokeWidth={2.1} color="var(--bento-ink)" />
            {t('blocking.action', { name: menuFor.name }, lang)}
          </button>
          {/* Só o moderador, e só para um membro comum (moderador sai antes da moderação). */}
          {isModerator && removable.has(menuFor.userId) && (
            <button type="button" style={{ ...e.sheetRow, ...e.rowLast, color: 'var(--bento-destructive)' }} onClick={() => { setRemoving(menuFor); setMenuFor(null) }} data-acao="removeFromGroup">
              <AppIcon name="UserMinus" size={18} strokeWidth={2.1} color="var(--bento-destructive)" />
              {t('groupRemoval.action', undefined, lang)}
            </button>
          )}
        </FolhaInferior>
      )}
      {removing && (
        <FolhaRemoverDoGrupo
          lang={lang} groupId={groupId} groupName={groupName} userId={removing.userId} name={removing.name} api={removeApi}
          onClose={() => setRemoving(null)} onRemoved={() => { setRemoving(null); onChange?.() }}
        />
      )}
      {blocking && (
        <FolhaBloquear
          lang={lang} userId={blocking.userId} name={blocking.name} api={blockApi}
          onClose={() => setBlocking(null)} onBlocked={() => { setBlocking(null); onChange?.() }}
        />
      )}
    </div>
  )
}

const s2 = {
  search: { boxSizing: 'border-box', width: '100%', height: 46, flexShrink: 0, border: '1px solid var(--bento-line)', borderRadius: 15, background: 'var(--bento-card)', padding: '0 16px', fontFamily: 'var(--font-bento)', fontSize: 14, fontWeight: 600, color: 'var(--bento-ink)' },
  more: { width: 44, height: 44, flexShrink: 0, border: 'none', background: 'none', padding: 0, marginRight: -10, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
}
