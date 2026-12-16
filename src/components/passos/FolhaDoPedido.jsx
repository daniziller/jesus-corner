// FolhaDoPedido.jsx — um pedido aberto por cima da Súplica (pedido dela,
// 2026-12-16: os pedidos dentro do plano não eram clicáveis). O toque no
// texto de um pedido — no cartão ou na folha de pedidos — abre esta folha,
// e o relógio da etapa segue contando (ele aparece no alto, como na folha
// de pedidos).
//
// De cima para baixo: de quem é o pedido e o tema; o pedido inteiro; a
// linha de apoio; o botão "Orei por este pedido" — o mesmo "orei" do
// check: marca e, só nesta oração, desmarca (um pedido orado antes, hoje,
// fica como está). Num pedido MEU e ativo: os blocos de "Tema" (trocar o
// tema) e a linha "Como Deus respondeu?". A linha "Comentários" leva à
// tela do pedido e avisa que isso pausa a oração. Por fim, "Voltar à
// oração". Quem decide o que aparece é pedidoDetail (pedidos/
// pedidosMath.js).
//
// `over`: abre por cima da folha de pedidos e fica na frente dela.
//
// Privacidade: do pedido só aparecem o texto, a origem e QUANTAS pessoas
// oraram — nunca quem.
import { useState } from 'react'
import AppIcon from '../../icons/AppIcon'
import FolhaInferior from '../FolhaInferior'
import Check from './Check'
import { pedidoDetail, categoryOptions, categoryOf, suplicaToggle } from '../../pedidos/pedidosMath.js'
import { t, currentLanguage } from '../../i18n'

const FONT = 'var(--font-bento)'

export default function FolhaDoPedido({ pedido: p, sessionMarks, clock, over = false, onOrar, onDesfazer, onChangeTheme, onAnswer, onOpenComments, onClose }) {
  const lang = currentLanguage()
  const view = pedidoDetail(p, { sessionMarks, lang })
  const themes = categoryOptions(lang)
  const current = categoryOf(p)
  const [themeError, setThemeError] = useState(false)

  function toggle() {
    const action = suplicaToggle(p, sessionMarks)
    if (action === 'orar') onOrar(p)
    else if (action === 'desfazer') onDesfazer(p)
  }

  function pickTheme(key) {
    if (key === current) return
    setThemeError(false)
    Promise.resolve(onChangeTheme?.(p, key)).catch(() => setThemeError(true))
  }

  return (
    <FolhaInferior onClose={onClose} labelledBy="pedido-aberto-titulo" fixed form over={over}>
      <div style={s.top}>
        <h2 style={s.label} id="pedido-aberto-titulo" aria-label={`${t('passosTx.requestSheetTitle')}: ${view.origin.text}, ${view.meta}`}>
          <span style={{ color: view.origin.kind === 'mine' ? 'var(--bento-accent)' : 'var(--bento-sand-icon)' }}>{view.origin.text}</span>
          <span style={s.meta}> · {view.meta}</span>
        </h2>
        {clock && (
          <span style={s.clock} role="img" aria-label={t('passosTx.sheetClockAria', { aria: clock.aria })}>
            <span style={{ ...s.clockTime, ...(clock.overtime ? s.overtime : null), opacity: clock.running === false ? 0.6 : 1 }} aria-hidden="true">{clock.text}</span>
          </span>
        )}
      </div>

      <p style={s.body}>{view.body}</p>
      <p style={s.support}>{view.support}</p>

      <button
        type="button" style={{ ...s.pray, ...(view.prayed ? s.prayOn : null), ...(view.locked ? s.prayLocked : null) }}
        aria-pressed={view.prayed} disabled={view.locked} onClick={toggle}
      >
        <Check size={16} color={view.prayed ? '#fff' : 'var(--bento-ink)'} />
        <span>{view.button}</span>
      </button>

      {view.canEditTheme && (
        <>
          <p style={s.section} id="pedido-tema">{t('pedidosTx.theme')}</p>
          <div style={s.chips} role="radiogroup" aria-labelledby="pedido-tema">
            {themes.map(opt => {
              const on = opt.key === current
              return (
                <button key={opt.key} type="button" role="radio" aria-checked={on} style={{ ...s.chip, ...(on ? s.chipOn : null) }} onClick={() => pickTheme(opt.key)}>
                  {opt.title}
                </button>
              )
            })}
          </div>
          {themeError && <p style={s.error} role="status">{t('pedidosTx.themeError')}</p>}
        </>
      )}

      <div style={s.card}>
        {view.canAnswer && (
          <button type="button" style={s.line} onClick={() => onAnswer?.(p)}>
            <span style={s.lineTitle}>{t('pedidosTx.howAnswered')}</span>
            <AppIcon name="ChevronRight" size={14} strokeWidth={2.6} color="var(--bento-t5)" style={{ flexShrink: 0 }} />
          </button>
        )}
        {onOpenComments && (
          <button type="button" style={{ ...s.line, ...(view.canAnswer ? s.lineNext : null), height: 60 }} onClick={() => onOpenComments(p)}>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={s.lineTitle}>{view.comments}</span>
              <span style={s.lineSub}>{t('pedidosTx.commentsPause')}</span>
            </span>
            <AppIcon name="ChevronRight" size={14} strokeWidth={2.6} color="var(--bento-t5)" style={{ flexShrink: 0 }} />
          </button>
        )}
      </div>

      <button type="button" style={s.back} onClick={onClose}>
        <span>{t('passosTx.backToPrayer')}</span>
        <AppIcon name="ArrowRight" size={16} strokeWidth={2.6} color="var(--bento-ink)" style={{ flexShrink: 0 }} />
      </button>
    </FolhaInferior>
  )
}

const s = {
  top: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, margin: '0 0 14px', minHeight: 32 },
  label: { flex: 1, minWidth: 0, fontFamily: FONT, fontSize: 10, fontWeight: 800, lineHeight: 1.3, letterSpacing: '.12em', textTransform: 'uppercase', margin: 0 },
  meta: { color: 'var(--bento-t4)' },
  clock: { flexShrink: 0, height: 32, padding: '0 12px', borderRadius: 11, background: 'var(--bento-ink)', display: 'flex', alignItems: 'center' },
  clockTime: { fontFamily: FONT, fontSize: 14, fontWeight: 800, lineHeight: 1, letterSpacing: '-.2px', color: '#fff', fontVariantNumeric: 'tabular-nums', transition: 'opacity .2s' },
  overtime: { color: 'rgba(255,255,255,.45)' },

  body: { fontFamily: FONT, fontSize: 20, fontWeight: 800, lineHeight: 1.25, letterSpacing: '-.5px', color: 'var(--bento-ink)', margin: '0 0 8px', overflowWrap: 'anywhere' },
  support: { fontFamily: FONT, fontSize: 12.5, fontWeight: 500, lineHeight: 1.4, color: 'var(--bento-t3)', margin: '0 0 16px' },

  // O "orei" do pedido: contorno enquanto não orei; cheio (areia) depois.
  pray: { width: '100%', height: 54, border: 'none', borderRadius: 18, background: 'var(--bento-card)', boxShadow: 'inset 0 0 0 2px var(--bento-ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9, fontFamily: FONT, fontSize: 14.5, fontWeight: 800, lineHeight: 1, color: 'var(--bento-ink)', cursor: 'pointer', margin: '0 0 6px' },
  prayOn: { background: 'var(--bento-sand-icon)', boxShadow: 'none', color: '#fff' },
  prayLocked: { cursor: 'default' },

  section: { fontFamily: FONT, fontSize: 9.5, fontWeight: 800, lineHeight: 1, letterSpacing: '.13em', textTransform: 'uppercase', color: 'var(--bento-t4)', margin: '16px 2px 9px' },
  chips: { display: 'flex', flexWrap: 'wrap', gap: 6 },
  chip: { height: 38, border: 'none', borderRadius: 13, background: 'var(--bento-card)', padding: '0 13px', fontFamily: FONT, fontSize: 12.5, fontWeight: 700, lineHeight: 1, color: 'var(--bento-ink)', cursor: 'pointer', whiteSpace: 'nowrap' },
  chipOn: { background: 'var(--bento-ink)', color: '#fff', fontWeight: 800 },
  error: { fontFamily: FONT, fontSize: 11.5, fontWeight: 600, lineHeight: 1.4, color: 'var(--bento-sand-icon)', margin: '8px 2px 0' },

  card: { borderRadius: 20, background: 'var(--bento-card)', padding: '0 16px', margin: '14px 0' },
  line: { width: '100%', height: 52, border: 'none', background: 'none', padding: 0, display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', textAlign: 'left' },
  lineNext: { borderTop: '1px solid var(--bento-line)' },
  lineTitle: { display: 'block', flex: 1, minWidth: 0, fontFamily: FONT, fontSize: 13.5, fontWeight: 700, lineHeight: 1.2, color: 'var(--bento-ink)' },
  lineSub: { display: 'block', fontFamily: FONT, fontSize: 11, fontWeight: 500, lineHeight: 1.3, color: 'var(--bento-t4)', margin: '3px 0 0' },

  back: { width: '100%', height: 54, border: 'none', borderRadius: 18, background: 'var(--bento-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9, fontFamily: FONT, fontSize: 14.5, fontWeight: 800, lineHeight: 1, color: 'var(--bento-ink)', cursor: 'pointer' },
}
