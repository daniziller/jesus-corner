// O que a tela Hoje e a gaveta do painel pedem ao servidor, num lugar só: a
// pré-visualização em dev/painel.jsx troca isto por dados de exemplo.
import { getAdminToday, replyToContactMessage, sendBroadcast } from './adminStore'
import { getPersonDetail, enterAsPerson, blockPersonAccount, deletePersonAccount, grantAccess, decideMasterAlert } from './masterModerationStore'

export const painelApi = {
  getAdminToday, replyToContactMessage, sendBroadcast,
  getPersonDetail, enterAsPerson, blockPersonAccount, deletePersonAccount, grantAccess, decideMasterAlert,
}
