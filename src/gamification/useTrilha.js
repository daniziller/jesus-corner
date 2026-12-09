// useTrilha.js — carrega as fontes da gamificação (depois da primeira
// pintura) e calcula a Trilha a partir de journey.startedAt. Usado pelas
// telas Sua trilha e Mapa da trilha.
import { useEffect, useMemo, useState } from 'react'
import { loadGamificationStats } from './evaluate'
import { computeTrilha } from './trilhaMath'

export function useTrilha({ session, completedSet, gamification }) {
  const { dailyRoutine, weeklyGoalDays } = session
  const [data, setData] = useState(null)
  useEffect(() => {
    let alive = true
    loadGamificationStats({ completedSet, dailyRoutine, weeklyGoalDays })
      .then(d => { if (alive) setData(d) })
      .catch(err => console.error('[trilha] carregar', err))
    return () => { alive = false }
  }, [completedSet, dailyRoutine, weeklyGoalDays])
  const journey = gamification?.journey ?? data?.row?.journey ?? null
  const startedAt = journey?.startedAt ?? null
  const trilha = useMemo(() => (data && startedAt ? computeTrilha({ startedAt, stats: data.stats }) : null), [data, startedAt])
  return { trilha, journey, loading: !data }
}
