// useDesafiosDoGrupo.js — carrega os desafios variados de um grupo e faz as
// ações da pessoa (participar, marcar, sair), para a tela do grupo e a tela
// Desafios. Marcar aparece na hora e volta atrás se a gravação falhar.
import { useEffect, useState } from 'react'
import { dateKey } from '../../utils/dateKey'
import { withMark } from '../../groups/groupActivitiesMath'
import { getGroupActivities, joinGroupActivity, markGroupActivity, publishGroupActivity, removeGroupActivity, suggestGroupActivity, getActivityVerseText } from '../../groups/groupActivitiesStore'

export const activitiesApi = {
  list: getGroupActivities, join: joinGroupActivity, mark: markGroupActivity, publish: publishGroupActivity,
  remove: removeGroupActivity, suggest: suggestGroupActivity, verseText: getActivityVerseText,
}

export function useDesafiosDoGrupo(groupId, api = activitiesApi) {
  // null: carregando, ou o banco ainda não tem a 0131.
  const [activities, setActivities] = useState(null)
  const [failed, setFailed] = useState(false)
  const [busyId, setBusyId] = useState(null)
  const [actionFailed, setActionFailed] = useState(false)
  const todayKey = dateKey()

  async function reload() {
    try { setActivities(await api.list(groupId)); setFailed(false) } catch (err) { console.error('[grupo] desafios', err); setFailed(true) }
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { reload() }, [groupId])

  // Roda uma ação e recarrega; false quando falhou.
  async function run(id, action) {
    setBusyId(id); setActionFailed(false)
    try { await action(); await reload(); return true } catch (err) { console.error('[grupo] desafio', err); setActionFailed(true); return false } finally { setBusyId(null) }
  }
  async function mark(activity, done) {
    setBusyId(activity.id); setActionFailed(false)
    setActivities(list => withMark(list, activity.id, todayKey, done))
    try { await api.mark(activity.id, done, todayKey) } catch (err) {
      console.error('[grupo] marcar desafio', err)
      setActivities(list => withMark(list, activity.id, todayKey, !done))
      setActionFailed(true)
    }
    setBusyId(null)
  }
  return { activities, failed, busyId, actionFailed, todayKey, reload, run, mark, join: a => run(a.id, () => api.join(a.id, true)) }
}
