// FolhaDeAviso.jsx — um aviso simples, com um botão só: conta à pessoa algo
// que o app fez sozinho e que ela precisa saber (ex.: a leitura voltou ao
// plano individual porque a meta do grupo acabou). Não pede decisão — para
// isso existe FolhaDeConfirmacao.
import FolhaInferior from './FolhaInferior'
import { t } from '../i18n'

const FONT = 'var(--font-bento)'

export default function FolhaDeAviso({ lang, title, text, okLabel = t('noticeSheet.ok', undefined, lang), onClose }) {
  return (
    <FolhaInferior onClose={onClose} labelledBy="aviso-titulo" fixed over>
      <div data-folha="aviso">
        <h2 style={s.title} id="aviso-titulo">{title}</h2>
        {text && <p style={s.text}>{text}</p>}
        <button type="button" style={s.ok} onClick={onClose}>{okLabel}</button>
      </div>
    </FolhaInferior>
  )
}

const s = {
  title: { fontFamily: FONT, fontSize: 22, fontWeight: 800, lineHeight: 1.1, letterSpacing: '-.8px', color: 'var(--bento-ink)', margin: '2px 0 8px' },
  text: { fontFamily: FONT, fontSize: 13.5, fontWeight: 500, lineHeight: 1.5, color: 'var(--bento-quote-ink)', margin: '0 0 16px' },
  ok: { width: '100%', height: 50, border: 'none', borderRadius: 16, background: 'var(--bento-ink)', color: '#fff', fontFamily: FONT, fontSize: 14, fontWeight: 800, cursor: 'pointer' },
}
