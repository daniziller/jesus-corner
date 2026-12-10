// FolhaBloquear.jsx — a confirmação antes de bloquear alguém (do mural do
// grupo, da lista de pessoas do grupo e do perfil de um amigo). Explica o
// que muda e que dá para desfazer; a pessoa bloqueada não é avisada.
// `api` é trocável na pré-visualização.
import FolhaDeConfirmacao from './FolhaDeConfirmacao'
import { t } from '../i18n'
import { blockUser } from '../friends/blocksStore'

const realApi = { block: blockUser }

export default function FolhaBloquear({ lang, userId, name, onClose, onBlocked, api = realApi }) {
  const L = (k, vars) => t(`blocking.${k}`, vars, lang)
  return (
    <FolhaDeConfirmacao
      lang={lang}
      title={L('confirmTitle', { name })}
      text={L('confirmText', { name })}
      keeps={L('confirmKeeps')}
      confirmLabel={L('confirmBtn')}
      onClose={onClose}
      onConfirm={async () => { await api.block(userId); onBlocked?.(userId) }}
    />
  )
}
