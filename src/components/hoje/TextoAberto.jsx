// TextoAberto.jsx — a frase da pessoa e o versículo do dia no Hoje. A frase
// fica aberta no meio da página, sem cartão em volta; quem não tem frase (ou
// a desligou no Perfil) vê o versículo do dia nesse lugar. Com frase, o
// versículo vai num cartão de areia. Os textos vêm de homePhrase/homeVerse
// (hojeMath.js); tocar na frase abre as frases da pessoa, e no versículo,
// a folha com salvar, compartilhar e abrir na Bíblia.
import AppIcon from '../../icons/AppIcon'
import { t } from '../../i18n'

const FONT = 'var(--font-bento)'

export function FraseAberta({ phrase, onOpen, wide = false }) {
  return (
    <button type="button" style={{ ...s.open, ...(wide ? s.openWide : null) }} onClick={onOpen} aria-label={t('hojeTx.phraseAria', { label: phrase.label, text: phrase.text })} data-frase-do-dia="">
      <span style={s.label}>{phrase.label}</span>
      <span style={{ ...s.phrase, maxWidth: wide ? 520 : 320, fontSize: wide ? phrase.sizeWide : phrase.size }}>{phrase.text}</span>
    </button>
  )
}

const verseAria = verse => t('hojeTx.verseOpen', { text: verse.text, ref: verse.ref })

export function VersiculoAberto({ verse, onOpen, onShare, wide = false }) {
  return (
    <section style={{ ...s.openVerse, ...(wide ? s.openWide : null) }} data-versiculo="aberto">
      <button type="button" style={s.plain} onClick={onOpen} aria-label={verseAria(verse)}>
        <span style={s.label}>{t('hojeTx.verseTitle')}</span>
        <span style={{ ...s.phrase, letterSpacing: '-.5px', lineHeight: 1.34, maxWidth: wide ? 540 : 330, fontSize: wide ? verse.sizeWide : verse.size }}>{verse.text}</span>
      </button>
      <span style={s.openRef}>
        <span style={s.ref}>{verse.ref}</span>
        <button type="button" style={s.shareOpen} onClick={onShare} aria-label={t('hojeTx.shareAria')}><AppIcon name="Share2" size={17} strokeWidth={2} color="var(--bento-t2)" /></button>
      </span>
    </section>
  )
}

// `tone` 'white': num dia de descanso o cartão do plano já é de areia, e o
// versículo fica branco. `grow`: no computador, completa a coluna.
export function CartaoVersiculo({ verse, onOpen, onShare, tone = 'sand', grow = false }) {
  const sand = tone === 'sand'
  const soft = sand ? 'var(--bento-sand-ink)' : 'var(--bento-t2)'
  const ink = sand ? 'var(--bento-sand-ink-strong)' : 'var(--bento-ink)'
  return (
    <section style={{ ...s.card, background: sand ? 'var(--bento-sand)' : 'var(--bento-card)', ...(grow ? { flexGrow: 1 } : null) }} data-versiculo="cartao">
      <button type="button" style={{ ...s.plain, textAlign: 'left' }} onClick={onOpen} aria-label={verseAria(verse)}>
        <span style={{ ...s.cardLabel, color: soft }}>{t('hojeTx.verseTitle')}</span>
        <span style={{ ...s.verse, color: ink }}>{verse.text}</span>
      </button>
      <span style={s.cardFoot}>
        <span style={{ ...s.ref, color: soft }}>{verse.ref}</span>
        <button type="button" style={{ ...s.share, background: sand ? 'rgba(58,42,24,.1)' : 'var(--bento-bg)' }} onClick={onShare} aria-label={t('hojeTx.shareAria')}><AppIcon name="Share2" size={18} strokeWidth={2} color={ink} /></button>
      </span>
    </section>
  )
}

const s = {
  open: { flexShrink: 0, display: 'block', width: '100%', border: 'none', background: 'none', padding: '20px 8px 18px', textAlign: 'center', cursor: 'pointer', fontFamily: FONT },
  openVerse: { flexShrink: 0, padding: '20px 8px 12px', textAlign: 'center' },
  openWide: { padding: '22px 8px' },
  plain: { display: 'block', width: '100%', border: 'none', background: 'none', padding: 0, textAlign: 'center', cursor: 'pointer', fontFamily: FONT },
  label: { display: 'block', fontFamily: FONT, fontSize: 13, fontWeight: 700, lineHeight: 1.3, color: 'var(--bento-t2)' },
  // Frase muito comprida: oito linhas aqui, inteira ao tocar.
  phrase: { display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: 8, overflow: 'hidden', fontFamily: FONT, fontWeight: 800, letterSpacing: '-.03em', lineHeight: 1.24, color: 'var(--bento-ink)', margin: '8px auto 0', textWrap: 'balance', overflowWrap: 'anywhere' },
  openRef: { display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4, marginTop: 6, paddingLeft: 44 },
  ref: { fontFamily: FONT, fontSize: 13, fontWeight: 700, lineHeight: 1.3, color: 'var(--bento-t2)' },
  shareOpen: { width: 44, height: 44, border: 'none', background: 'none', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
  card: { flexShrink: 0, borderRadius: 26, padding: 20, boxSizing: 'border-box', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 },
  cardLabel: { display: 'block', fontFamily: FONT, fontSize: 12.5, fontWeight: 700, lineHeight: 1.3 },
  verse: { display: 'block', fontFamily: FONT, fontSize: 17, fontWeight: 700, lineHeight: 1.42, letterSpacing: '-.2px', marginTop: 8 },
  cardFoot: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  share: { width: 44, height: 44, flexShrink: 0, borderRadius: 14, border: 'none', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
}
