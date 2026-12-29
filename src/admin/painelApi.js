// O que as áreas e a gaveta do painel pedem ao servidor, num lugar só: a
// pré-visualização em dev/painel.jsx troca isto por dados de exemplo.
import {
  getAdminToday, getAdminPeople, getAdminInbox, getAdminReturning, getAdminMetrics,
  replyToContactMessage, deleteContactMessage, updateAnswerReport, sendBroadcast,
} from './adminStore'
import {
  getPersonDetail, enterAsPerson, blockPersonAccount, deletePersonAccount, grantAccess, decideMasterAlert,
  getModerationCase, exportModerationLog,
} from './masterModerationStore'

export const painelApi = {
  getAdminToday, getAdminPeople, getAdminInbox, getAdminReturning, getAdminMetrics,
  replyToContactMessage, deleteContactMessage, updateAnswerReport, sendBroadcast,
  getPersonDetail, enterAsPerson, blockPersonAccount, deletePersonAccount, grantAccess, decideMasterAlert,
  getModerationCase, exportModerationLog,
}
