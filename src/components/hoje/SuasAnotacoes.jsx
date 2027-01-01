// SuasAnotacoes.jsx — "Suas anotações" no Hoje (Premium, como a Biblioteca):
// a última anotação, que abre ao toque, e os dois caminhos — anotar uma
// pregação e ver a Biblioteca. Sem nada guardado ainda, o cartão diz o que
// vai aparecer ali. `card` vem de notesCard (hojeMath.js); null = carregando.
// `grow`: no computador, completa a coluna (sem nada guardado, o convite fica
// no meio do cartão, para não sobrar um vazio entre ele e os botões).
import AppIcon from '../../icons/AppIcon'
import { t } from '../../i18n'

const FONT = 'var(--font-bento)'

export default function SuasAnotacoes({ card, onOpenNote, onNewSermon, onOpenLibrary, grow = false }) {
  const centered = grow && !!card?.empty
  return (
    <section style={{ ...s.card, ...(grow ? { flexGrow: 1 } : null) }} data-anotacoes="">
      <div style={centered ? s.fill : undefined}>
        <div style={s.head}>
          <h2 style={s.heading}>{t('hojeTx.notesTitle')}</h2>
          {card?.count && <span style={s.count}>{card.count}</span>}
        </div>
        {!card && <span className="rb-context-skeleton" style={s.skeleton} />}
        {card?.empty && (centered ? (
          <div style={s.invite}>
            <span style={s.inviteIcon} aria-hidden="true"><AppIcon name="PenLine" size={22} strokeWidth={2} color="var(--bento-sand-ink)" /></span>
            <p style={{ ...s.empty, margin: 0 }}>{t('hojeTx.notesEmpty')}</p>
          </div>
        ) : <p style={s.empty}>{t('hojeTx.notesEmpty')}</p>)}
        {card?.rows.map(r => (
          <button key={r.key} type="button" style={s.note} onClick={() => onOpenNote?.(r.item)}>
            <span style={s.bar} aria-hidden="true" />
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={s.title}>{r.title}</span>
              <span style={s.sub}>{r.sub}</span>
            </span>
            <AppIcon name="ChevronRight" size={16} strokeWidth={2} color="var(--bento-t2)" style={{ flexShrink: 0 }} />
          </button>
        ))}
      </div>
      <div style={s.actions}>
        <button type="button" style={{ ...s.btn, background: 'var(--bento-ink)', color: '#fff' }} onClick={onNewSermon} data-acao="anotar-pregacao"><AppIcon name="PenLine" size={16} strokeWidth={2} color="#fff" style={{ flexShrink: 0 }} />{t('hojeTx.notesSermon')}</button>
        <button type="button" style={{ ...s.btn, background: 'var(--bento-bg)', color: 'var(--bento-ink)' }} onClick={onOpenLibrary} data-acao="ver-biblioteca"><AppIcon name="GraduationCap" size={17} strokeWidth={2} color="var(--bento-ink)" style={{ flexShrink: 0 }} />{t('hojeTx.notesLibrary')}</button>
      </div>
    </section>
  )
}

const s = {
  card: { flexShrink: 0, borderRadius: 26, background: 'var(--bento-card)', padding: '17px 18px 18px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 },
  head: { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 },
  heading: { fontFamily: FONT, fontSize: 17, fontWeight: 800, lineHeight: 1.25, letterSpacing: '-.4px', color: 'var(--bento-ink)', margin: 0 },
  count: { fontFamily: FONT, fontSize: 13, fontWeight: 600, color: 'var(--bento-t2)', whiteSpace: 'nowrap' },
  empty: { fontFamily: FONT, fontSize: 14, fontWeight: 600, lineHeight: 1.45, color: 'var(--bento-t2)', margin: '6px 0 2px' },
  fill: { flexGrow: 1, display: 'flex', flexDirection: 'column' },
  invite: { flexGrow: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14, padding: '8px 22px', textAlign: 'center' },
  inviteIcon: { width: 52, height: 52, borderRadius: 17, background: 'var(--bento-sand)', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  skeleton: { display: 'block', height: 38, borderRadius: 10, background: 'var(--bento-line)', marginTop: 12 },
  note: { width: '100%', minHeight: 44, display: 'flex', alignItems: 'center', gap: 12, border: 'none', background: 'none', padding: 0, marginTop: 12, textAlign: 'left', cursor: 'pointer', fontFamily: FONT },
  bar: { width: 4, alignSelf: 'stretch', borderRadius: 9, background: 'var(--bento-accent)', flexShrink: 0 },
  title: { display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: 2, overflow: 'hidden', fontFamily: FONT, fontSize: 14.5, fontWeight: 800, lineHeight: 1.3, color: 'var(--bento-ink)', overflowWrap: 'anywhere' },
  sub: { display: 'block', fontFamily: FONT, fontSize: 12.5, fontWeight: 600, lineHeight: 1.35, color: 'var(--bento-t2)', marginTop: 3 },
  actions: { display: 'flex', flexWrap: 'wrap', gap: 8 },
  btn: { flex: '1 1 0', minWidth: 'fit-content', minHeight: 46, borderRadius: 15, border: 'none', padding: '0 8px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontFamily: FONT, fontSize: 13.5, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' },
}
