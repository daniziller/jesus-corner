// useDesafiosDoGrupo.js — carrega os desafios variados de um grupo e faz as
// ações da pessoa (participar, marcar, sair), para a tela do grupo e a tela
// Desafios. Marcar aparece na hora e volta atrás se a gravação falhar.
import { useEffect, useRef, useState } from 'react'
import { dateKey } from '../../utils/dateKey'
import { useAtualizarSozinho } from '../../comunidade/useAtualizarSozinho'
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

  // Cada marcação sobe este número: uma lista pedida antes dela não apaga na
  // tela o que a pessoa acabou de marcar.
  const writesRef = useRef(0)

  // `quiet`: a atualização de fundo que falha deixa a lista como está.
  async function reload({ quiet = false } = {}) {
    const writes = writesRef.current
    try {
      const list = await api.list(groupId)
      if (writesRef.current === writes) setActivities(list)
      setFailed(false)
    } catch (err) { console.error('[grupo] desafios', err); if (!quiet) setFailed(true) }
  }
  // De novo na virada do dia (`todayKey`) e de minuto em minuto: "já fizeram
  // hoje" é de hoje, e muda conforme os outros marcam.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { reload() }, [groupId, todayKey])
  useAtualizarSozinho(() => { if (!busyId) return reload({ quiet: true }) }, { intervalMs: 60000 })

  // Roda uma ação e recarrega; false quando falhou.
  async function run(id, action) {
    setBusyId(id); setActionFailed(false)
    try { await action(); await reload(); return true } catch (err) { console.error('[grupo] desafio', err); setActionFailed(true); return false } finally { setBusyId(null) }
  }
  async function mark(activity, done) {
    setBusyId(activity.id); setActionFailed(false)
    writesRef.current++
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
