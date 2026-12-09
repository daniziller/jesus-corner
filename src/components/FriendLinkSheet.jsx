// FriendLinkSheet.jsx — o que aparece depois de abrir o link de amizade de
// alguém (/d/usuario, ver src/friends/inviteLinkStore.js). Antes o pedido
// saía sozinho e nada na tela dizia isso (SH7 da varredura). Agora o app
// pergunta "Adicionar fulano?" e mostra o resultado: enviado, já existia,
// ou o link não existe mais. Se o envio falhar, a folha de confirmação
// fica aberta e avisa (FolhaDeConfirmacao).
import { useState } from 'react'
import FolhaInferior from './FolhaInferior'
import FolhaDeConfirmacao from './FolhaDeConfirmacao'
import { t } from '../i18n'

const FONT = 'var(--font-bento)'

// `link`: o que takePendingFriendLink devolveu ({ status: 'found', name, ... }
// ou { status: 'notFound' }). `onSend`: manda o pedido (promessa).
export default function FriendLinkSheet({ lang, link, onSend, onClose }) {
  const [result, setResult] = useState(link.status === 'notFound' ? 'notFound' : null)
  const name = link.name || `@${link.username}`
  const L = (k, vars) => t(`friendLink.${k}`, vars, lang)

  if (result) {
    const title = { sent: L('sentTitle'), exists: L('existsTitle'), notFound: L('notFoundTitle') }[result]
    const text = { sent: L('sentText', { name }), exists: L('existsText'), notFound: L('notFoundText') }[result]
    return (
      <FolhaInferior onClose={onClose} labelledBy="link-amigo-titulo" fixed over>
        <div data-folha="link-amigo" data-resultado={result} role="status">
          <h2 style={s.title} id="link-amigo-titulo">{title}</h2>
          <p style={s.text}>{text}</p>
          <button type="button" style={s.ok} onClick={onClose}>{L('ok')}</button>
        </div>
      </FolhaInferior>
    )
  }

  return (
    <FolhaDeConfirmacao
      lang={lang}
      title={L('confirmTitle', { name })}
      text={L('confirmText', { name })}
      confirmLabel={L('send')}
      cancelLabel={L('notNow')}
      onConfirm={async () => {
        try {
          await onSend()
          setResult('sent')
        } catch (err) {
          // O par já existe (amizade ou pedido pendente): não é falha.
          if (err?.code === 'already_exists') { setResult('exists'); return }
          throw err
        }
      }}
      onClose={onClose}
    />
  )
}

const s = {
  title: { fontFamily: FONT, fontSize: 22, fontWeight: 800, lineHeight: 1.1, letterSpacing: '-.8px', color: 'var(--bento-ink)', margin: '2px 0 8px' },
  text: { fontFamily: FONT, fontSize: 13.5, fontWeight: 500, lineHeight: 1.5, color: 'var(--bento-quote-ink)', margin: '0 0 14px' },
  ok: { width: '100%', height: 54, border: 'none', borderRadius: 18, background: 'var(--bento-ink)', color: '#fff', fontFamily: FONT, fontSize: 15, fontWeight: 800, cursor: 'pointer' },
}
