// TrilhaPerfil.jsx — as duas linhas da Trilha no cartão de métricas do
// Perfil (folha do celular e página do desktop): "Sua trilha" (abre a
// tela) e "Mostrar meu nível aos amigos" (grava profiles.trail_level).
// Row e Switch vêm de quem usa, para seguir o mesmo desenho de cada Perfil.
import { useEffect, useState } from 'react'
import { t } from '../../i18n'
import { useTrilha } from '../../gamification/useTrilha'
import { stopLabel } from '../../gamification/trilhaText'
import { formatInt } from '../../gamification/format'

export default function TrilhaPerfil({ session, completedSet, gamification, onOpen, onToggleVisibility, Row, Switch }) {
  const lang = session.lang
  const T = (k, vars) => t(`trilhaTx.${k}`, vars, lang)
  const { trilha, journey } = useTrilha({ session, completedSet, gamification })
  const [show, setShow] = useState(!!journey?.showToFriends)
  const [busy, setBusy] = useState(false)
  useEffect(() => { setShow(!!journey?.showToFriends) }, [journey?.showToFriends])

  const sub = trilha
    ? T('profileSub', { n: trilha.level, stop: stopLabel(trilha.level, lang), pts: formatInt(trilha.points, lang) })
    : '…'

  async function toggle() {
    if (busy || !trilha) return
    const next = !show
    setShow(next)
    setBusy(true)
    try {
      await onToggleVisibility(next, trilha.level)
    } catch (err) {
      console.error('[trilha] visibilidade', err)
      setShow(!next)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Row icon="Mountain" label={T('yourTrail')} sub={sub} onPress={onOpen} />
      <Row
        icon="Users"
        label={T('showToFriends')}
        sub={T('showToFriendsSub')}
        right={<Switch value={show} onChange={toggle} disabled={busy || !trilha} />}
      />
    </>
  )
}
