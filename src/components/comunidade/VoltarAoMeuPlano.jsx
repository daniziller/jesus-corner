// VoltarAoMeuPlano.jsx — o desafio de leitura acabou, ou a pessoa já leu
// tudo: o botão que devolve o plano de antes dele e, depois do toque, a
// confirmação do que mudou. Sem isso o plano ficava parado nos livros do
// desafio, e a saída estava escondida em Ajustar meu plano.
//
// `reading`: este desafio ainda é a leitura do plano dela.
import { useState } from 'react'
import { t } from '../../i18n'

export default function VoltarAoMeuPlano({ lang, reading, onLeave, buttonStyle, textStyle }) {
  const G = k => t(`groupGoal.${k}`, undefined, lang)
  const [state, setState] = useState('idle') // 'idle' | 'busy' | 'done' | 'failed'

  async function leave() {
    setState('busy')
    try { await onLeave(); setState('done') } catch (err) { console.error('[grupo] voltar ao meu plano', err); setState('failed') }
  }

  if (state === 'done' && !reading) return <p style={textStyle} role="status" data-voltou-ao-plano>{G('backToPlanDone')}</p>
  if (!reading || !onLeave) return null
  return (
    <>
      <p style={textStyle}>{G('backToPlanText')}</p>
      <button type="button" style={{ ...buttonStyle, ...(state === 'busy' ? { opacity: .6 } : null) }} disabled={state === 'busy'} onClick={leave} data-acao="voltar-ao-meu-plano">{G('backToPlan')}</button>
      {state === 'failed' && <p style={textStyle} role="alert">{G('chooseError')}</p>}
    </>
  )
}
