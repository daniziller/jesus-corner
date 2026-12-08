// useStepClockInPlan.js — liga o relógio regressivo de um passo (Oração,
// Reflexão) ao relógio do plano (ver PlanClockContext.js):
//
// - dentro do plano, o passo começa a contar quando aparece na frente, se o
//   plano está andando;
// - pausar o plano pausa o passo; o play do plano retoma o passo que já
//   tinha começado (mesmo com a pessoa em outra tela do plano);
// - sair do plano pausa o passo;
// - a tela do passo ir para trás não religa o passo: se ele andava, segue
//   andando; se a tela pausou ao sair (lista de pedidos da Oração: "pausa a
//   oração e sai desta tela"), fica pausado até voltar ou tocar o play;
// - passo concluído (`doneRef.current` true) nunca volta a contar sozinho.
//
// Fora do plano não faz nada: cada tela segue com o próprio comportamento.
import { useEffect, useRef } from 'react'
import { usePlanClockLink } from './PlanClockContext'

export function useStepClockInPlan({ active, start, pause, doneRef }) {
  const plan = usePlanClockLink()
  const startedRef = useRef(false)
  const wasInPlanRef = useRef(false)
  const prevActiveRef = useRef(active)

  useEffect(() => {
    const becameHidden = prevActiveRef.current && !active
    prevActiveRef.current = active
    if (!plan.inPlan) {
      if (wasInPlanRef.current) { wasInPlanRef.current = false; pause() }
      return
    }
    wasInPlanRef.current = true
    if (!plan.running) { pause(); return }
    if (doneRef.current) return
    if (active || (startedRef.current && !becameHidden)) { startedRef.current = true; start() }
  }, [plan.inPlan, plan.running, active]) // eslint-disable-line react-hooks/exhaustive-deps

  return plan
}
