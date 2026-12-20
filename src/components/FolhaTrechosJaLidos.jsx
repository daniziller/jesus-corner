// FolhaTrechosJaLidos.jsx — a pergunta ao começar um plano de leitura que
// passa por capítulos já marcados como lidos (src/plan/planRereadMath.js):
// pular o que já está marcado, ler mesmo assim ou desmarcar. Fechar a
// folha é desistir: o plano não muda.
import FolhaInferior from './FolhaInferior'
import { t } from '../i18n'

const FONT = 'var(--font-bento)'

export default function FolhaTrechosJaLidos({ lang, count, options, onChoose, onClose }) {
  return (
    <FolhaInferior onClose={onClose} labelledBy="trechos-ja-lidos-titulo" fixed over>
      <div data-folha="trechos-ja-lidos">
        <h2 style={s.title} id="trechos-ja-lidos-titulo">
          {t(count === 1 ? 'alreadyRead.titleOne' : 'alreadyRead.titleMany', { count }, lang)}
        </h2>
        <p style={s.text}>{t('alreadyRead.text', undefined, lang)}</p>
        {options.map(option => (
          <button key={option} type="button" style={s.option} data-escolha={option} onClick={() => onChoose(option)}>
            <span style={s.optionTitle}>{t(`alreadyRead.${option}`, undefined, lang)}</span>
            <span style={s.optionHint}>{t(`alreadyRead.${option}Hint`, undefined, lang)}</span>
          </button>
        ))}
        <button type="button" style={s.cancel} onClick={onClose}>{t('confirmSheet.cancel', undefined, lang)}</button>
      </div>
    </FolhaInferior>
  )
}

const s = {
  title: { fontFamily: FONT, fontSize: 22, fontWeight: 800, lineHeight: 1.1, letterSpacing: '-.8px', color: 'var(--bento-ink)', margin: '2px 0 8px' },
  text: { fontFamily: FONT, fontSize: 13.5, fontWeight: 500, lineHeight: 1.5, color: 'var(--bento-quote-ink)', margin: '0 0 14px' },
  option: { width: '100%', display: 'flex', flexDirection: 'column', gap: 3, textAlign: 'left', border: 'none', borderRadius: 20, background: 'var(--bento-sand)', padding: '14px 16px', marginBottom: 8, cursor: 'pointer' },
  optionTitle: { fontFamily: FONT, fontSize: 15, fontWeight: 800, color: 'var(--bento-ink)' },
  optionHint: { fontFamily: FONT, fontSize: 12.5, fontWeight: 500, lineHeight: 1.4, color: 'var(--bento-sand-ink-strong)' },
  cancel: { width: '100%', height: 48, marginTop: 4, border: 'none', background: 'none', fontFamily: FONT, fontSize: 14, fontWeight: 700, color: 'var(--bento-quote-ink)', cursor: 'pointer' },
}
