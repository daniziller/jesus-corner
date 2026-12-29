// O "Registro de moderação" da ficha da pessoa em palavras. `action` vem de
// vários lugares (RPCs, decisões do Master, ficha da pessoa) e inclui formas
// dinâmicas (`muted_user_7d`, `muted_user_30d`…), então a frase é montada
// por padrão. Uma ação desconhecida cai no motivo cru, que é legível.
import { t } from '../i18n'

const M = (key, vars, lang) => t(`admin.mobile.modAction.${key}`, vars, lang)

export function describeModerationAction(h, lang) {
  const { action, actorName, groupName, reason } = h
  if (action === 'deleted_message') return M('deletedMessage', { actor: actorName, group: groupName }, lang)
  if (action === 'removed_member') return M('removedMember', { actor: actorName, group: groupName }, lang)
  if (action === 'blocked_account') return M('blockedAccount', { actor: actorName }, lang)
  if (action === 'archived' || action === 'kept_message') return M('archived', { group: groupName }, lang)
  if (action === 'ended_group') return M('endedGroup', undefined, lang)
  if (action === 'promoted_moderator') return M('promotedModerator', { actor: actorName, group: groupName }, lang)
  if (action === 'demoted_moderator') return M('demotedModerator', { actor: actorName, group: groupName }, lang)
  if (action === 'viewed_as_user') return M('viewedAsUser', { actor: actorName }, lang)
  if (action === 'deleted_account_on_request') return M('deletedAccountOnRequest', { actor: actorName }, lang)
  if (action.startsWith('muted_user')) return M('mutedUser', { n: action.match(/(\d+)d$/)?.[1] ?? '7', group: groupName }, lang)
  return reason || action
}
