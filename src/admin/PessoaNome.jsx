// O nome (ou e-mail) de alguém numa lista do painel: tocar abre a ficha da
// pessoa. Conta apagada, ou lista fora do painel (dev/), fica só o texto.
import { usePainel } from './Painel'

export default function PessoaNome({ userId, style, children }) {
  const { openPerson } = usePainel()
  if (!userId || !openPerson) return <p style={style}>{children}</p>
  return <button type="button" className="painel-nome" style={style} onClick={() => openPerson(userId)}>{children}</button>
}
