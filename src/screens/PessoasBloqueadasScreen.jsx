// PessoasBloqueadasScreen.jsx — Perfil → Pessoas bloqueadas: quem você
// bloqueou, com "Desbloquear" em cada uma. Desbloquear não refaz a amizade
// (ver supabase/migrations/0099_bloquear_pessoa.sql). `api` é trocável na
// pré-visualização.
import { useEffect, useState } from 'react'
import { t } from '../i18n'
import Cabecalho from '../components/comunidade/Cabecalho'
import { e, Esqueleto } from '../components/comunidade/estilos'
import { avatarInitialsOf } from '../utils/avatarInitials'
import { getBlockedUsers, unblockUser } from '../friends/blocksStore'

const realApi = { list: getBlockedUsers, unblock: unblockUser }

export default function PessoasBloqueadasScreen({ lang, onBack, api = realApi }) {
  const L = (k, vars) => t(`blocking.${k}`, vars, lang)
  const [people, setPeople] = useState(null)
  const [busy, setBusy] = useState(null)
  const [failed, setFailed] = useState(null)

  useEffect(() => {
    api.list().then(setPeople).catch(err => { console.error('[bloqueadas]', err); setPeople([]); setFailed('loadFailed') })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function unblock(person) {
    setBusy(person.userId)
    setFailed(null)
    try {
      await api.unblock(person.userId)
      setPeople(list => list.filter(p => p.userId !== person.userId))
    } catch (err) {
      console.error('[bloqueadas] desbloquear', err)
      setFailed('unblockFailed')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div style={e.screen} data-tela="pessoas-bloqueadas">
      <Cabecalho lang={lang} title={L('listTitle')} sub={L('listSub')} onBack={onBack} />
      <div style={e.body}>
        {people === null && <Esqueleto heights={[124]} />}
        {people && people.length === 0 && !failed && (
          <section style={e.card}><p style={e.empty}>{L('listEmpty')}</p></section>
        )}
        {people && people.length > 0 && (
          <section style={e.listCard} aria-label={L('listTitle')}>
            {people.map((p, i) => (
              <div key={p.userId} style={{ ...e.row, ...(i === people.length - 1 ? e.rowLast : null) }} data-bloqueada={p.userId}>
                <span aria-hidden="true" style={{ ...e.avatar, overflow: 'hidden' }}>
                  {p.avatarUrl ? <img src={p.avatarUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : avatarInitialsOf(p.name).slice(0, 1)}
                </span>
                <span style={e.rowText}><span style={e.rowTitle}>{p.name}</span></span>
                <button type="button" style={e.small} disabled={busy === p.userId} onClick={() => unblock(p)}>
                  {busy === p.userId ? L('unblocking') : L('unblock')}
                </button>
              </div>
            ))}
          </section>
        )}
        {failed && <p style={e.error} role="alert">{L(failed)}</p>}
        <p style={{ ...e.empty, fontSize: 12.5, padding: '4px 4px 0' }}>{L('listNote')}</p>
      </div>
    </div>
  )
}
