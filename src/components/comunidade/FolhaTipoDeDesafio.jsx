// FolhaTipoDeDesafio.jsx — a escolha ao propor um desafio no grupo, quando
// há mais de um jeito (comunidadeMath.challengeEntryOptions): escolher os
// livros ou criar com IA (só o moderador, com o Premium).
import FolhaInferior from '../FolhaInferior'
import { t } from '../../i18n'

const FONT = 'var(--font-bento)'

export default function FolhaTipoDeDesafio({ lang, options, onChoose, onClose }) {
  const L = (k, vars) => t(`community.${k}`, vars, lang)
  return (
    <FolhaInferior onClose={onClose} labelledBy="tipo-de-desafio" fixed>
      <div data-folha="tipo-de-desafio">
        <h2 style={s.title} id="tipo-de-desafio">{L('proposeFirst')}</h2>
        {options.map(option => (
          <button key={option} type="button" style={s.option} data-tipo={option} onClick={() => onChoose(option)}>
            <span style={s.optionTitle}>{L(option === 'ai' ? 'challengeKindAi' : 'challengeKindBooks')}</span>
            <span style={s.optionHint}>{L(option === 'ai' ? 'challengeKindAiHint' : 'challengeKindBooksHint')}</span>
          </button>
        ))}
        <button type="button" style={s.cancel} onClick={onClose}>{t('confirmSheet.cancel', undefined, lang)}</button>
      </div>
    </FolhaInferior>
  )
}

const s = {
  title: { fontFamily: FONT, fontSize: 22, fontWeight: 800, lineHeight: 1.1, letterSpacing: '-.8px', color: 'var(--bento-ink)', margin: '2px 0 14px' },
  option: { width: '100%', display: 'flex', flexDirection: 'column', gap: 3, textAlign: 'left', border: 'none', borderRadius: 20, background: 'var(--bento-sand)', padding: '14px 16px', marginBottom: 8, cursor: 'pointer' },
  optionTitle: { fontFamily: FONT, fontSize: 15, fontWeight: 800, color: 'var(--bento-ink)' },
  optionHint: { fontFamily: FONT, fontSize: 12.5, fontWeight: 500, lineHeight: 1.4, color: 'var(--bento-sand-ink-strong)' },
  cancel: { width: '100%', height: 48, marginTop: 4, border: 'none', background: 'none', fontFamily: FONT, fontSize: 14, fontWeight: 700, color: 'var(--bento-quote-ink)', cursor: 'pointer' },
}
