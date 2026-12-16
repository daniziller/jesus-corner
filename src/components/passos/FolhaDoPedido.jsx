// FolhaDoPedido.jsx — um pedido aberto (pedido dela, 2026-12-16: os
// pedidos dentro do plano não eram clicáveis). O toque no texto de um
// pedido abre esta folha — na Súplica, por cima da oração, com o relógio
// da etapa correndo (`clock`, no alto); na lista de pedidos, por cima da
// lista.
//
// De cima para baixo: de quem é o pedido e a tag; o pedido inteiro; a
// linha de apoio; o botão "Orei por este pedido" — o mesmo "orei" do
// check (na Súplica marca e, só nesta oração, desmarca; fora dela, orado
// hoje fica como está). A linha das TAGS (SeletorDeTag), em todo pedido
// que não é de grupo: escolher, criar e — bem à vista — editar as tags.
// Num pedido MEU: "Como Deus respondeu?" e "Apagar pedido", que pede
// confirmação (apaga para todo mundo — é como ela tira, quando quiser, um
// pedido que publicou num grupo). A linha "Comentários" leva à tela do
// pedido; na Súplica (`inPrayer`) avisa que isso pausa a oração. Quem
// decide o que aparece é pedidoDetail (pedidos/pedidosMath.js).
//
// `over`: abre por cima de outra folha e fica na frente dela.
//
// Privacidade: do pedido só aparecem o texto, a origem e QUANTAS pessoas
// oraram — nunca quem. A tag é só de quem está olhando.
import { useState } from 'react'
import AppIcon from '../../icons/AppIcon'
import FolhaInferior from '../FolhaInferior'
import SeletorDeTag from '../pedidos/SeletorDeTag'
import Check from './Check'
import { pedidoDetail, suplicaToggle } from '../../pedidos/pedidosMath.js'
import { t, currentLanguage } from '../../i18n'

const FONT = 'var(--font-bento)'

export default function FolhaDoPedido({ pedido: p, tags, sessionMarks, clock, inPrayer = false, over = false, onOrar, onDesfazer, onTag, onCreateTag, onEditTags, onAnswer, onDelete, onOpenComments, onClose }) {
  const lang = currentLanguage()
  const view = pedidoDetail(p, { tags, sessionMarks, lang })
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState(false)

  function toggle() {
    const action = suplicaToggle(p, sessionMarks)
    if (action === 'orar') onOrar(p)
    else if (action === 'desfazer') onDesfazer?.(p)
  }

  async function remove() {
    if (deleting) return
    setDeleting(true)
    setDeleteError(false)
    try {
      await onDelete(p)
    } catch {
      setDeleteError(true)
      setDeleting(false)
    }
  }

  return (
    <FolhaInferior onClose={onClose} labelledBy="pedido-aberto-titulo" fixed form over={over}>
      <div style={s.top}>
        <h2 style={s.label} id="pedido-aberto-titulo" aria-label={`${t('passosTx.requestSheetTitle')}: ${[view.origin.text, view.meta].filter(Boolean).join(', ')}`}>
          <span style={{ color: view.origin.kind === 'mine' ? 'var(--bento-accent)' : 'var(--bento-sand-icon)' }}>{view.origin.text}</span>
          {view.meta && <span style={s.meta}> · {view.meta}</span>}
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

      {view.canTag && tags && (
        <SeletorDeTag
          tags={tags} value={view.tagId} label={t('pedidosTx.tagLabel')}
          onChange={tagId => onTag(p.id, tagId)} onCreate={onCreateTag} onEdit={onEditTags}
        />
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
              <span style={s.lineSub}>{t(inPrayer ? 'pedidosTx.commentsPause' : 'pedidosTx.commentsOpen')}</span>
            </span>
            <AppIcon name="ChevronRight" size={14} strokeWidth={2.6} color="var(--bento-t5)" style={{ flexShrink: 0 }} />
          </button>
        )}
      </div>

      {view.canDelete && onDelete && (confirming ? (
        <div style={s.confirm} role="alertdialog" aria-label={t('pedidosTx.deleteRequest')}>
          <p style={s.confirmText}>{t('pedidosTx.deleteConfirm')}</p>
          {deleteError && <p style={s.error} role="alert">{t('pedidosTx.deleteError')}</p>}
          <div style={s.confirmButtons}>
            <button type="button" style={s.confirmNo} onClick={() => { setConfirming(false); setDeleteError(false) }}>{t('pedidosTx.deleteNo')}</button>
            <button type="button" style={s.confirmYes} onClick={remove} disabled={deleting}>{t('pedidosTx.deleteYes')}</button>
          </div>
        </div>
      ) : (
        <button type="button" style={s.delete} onClick={() => setConfirming(true)}>
          <AppIcon name="Trash2" size={14} strokeWidth={2.2} color="var(--bento-destructive)" />
          <span>{t('pedidosTx.deleteRequest')}</span>
        </button>
      ))}

      <button type="button" style={s.back} onClick={onClose}>
        <span>{t(inPrayer ? 'passosTx.backToPrayer' : 'pedidosTx.close')}</span>
        {inPrayer && <AppIcon name="ArrowRight" size={16} strokeWidth={2.6} color="var(--bento-ink)" style={{ flexShrink: 0 }} />}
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
  pray: { width: '100%', height: 54, border: 'none', borderRadius: 18, background: 'var(--bento-card)', boxShadow: 'inset 0 0 0 2px var(--bento-ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9, fontFamily: FONT, fontSize: 14.5, fontWeight: 800, lineHeight: 1, color: 'var(--bento-ink)', cursor: 'pointer', margin: '0 0 2px' },
  prayOn: { background: 'var(--bento-sand-icon)', boxShadow: 'none', color: '#fff' },
  prayLocked: { cursor: 'default' },

  card: { borderRadius: 20, background: 'var(--bento-card)', padding: '0 16px', margin: '14px 0 6px' },
  line: { width: '100%', height: 52, border: 'none', background: 'none', padding: 0, display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', textAlign: 'left' },
  lineNext: { borderTop: '1px solid var(--bento-line)' },
  lineTitle: { display: 'block', flex: 1, minWidth: 0, fontFamily: FONT, fontSize: 13.5, fontWeight: 700, lineHeight: 1.2, color: 'var(--bento-ink)' },
  lineSub: { display: 'block', fontFamily: FONT, fontSize: 11, fontWeight: 500, lineHeight: 1.3, color: 'var(--bento-t4)', margin: '3px 0 0' },

  delete: { width: '100%', height: 46, border: 'none', background: 'none', padding: 0, margin: '0 0 6px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontFamily: FONT, fontSize: 13, fontWeight: 800, lineHeight: 1, color: 'var(--bento-destructive)', cursor: 'pointer' },
  confirm: { borderRadius: 20, background: 'var(--bento-card)', padding: '14px 16px', margin: '4px 0 12px' },
  confirmText: { fontFamily: FONT, fontSize: 13, fontWeight: 600, lineHeight: 1.4, color: 'var(--bento-ink)', margin: '0 0 12px' },
  confirmButtons: { display: 'flex', gap: 8 },
  confirmNo: { flex: 1, height: 44, border: 'none', borderRadius: 14, background: 'var(--bento-bg)', fontFamily: FONT, fontSize: 13.5, fontWeight: 800, lineHeight: 1, color: 'var(--bento-ink)', cursor: 'pointer' },
  confirmYes: { flex: 1, height: 44, border: 'none', borderRadius: 14, background: 'var(--bento-destructive)', fontFamily: FONT, fontSize: 13.5, fontWeight: 800, lineHeight: 1, color: '#fff', cursor: 'pointer' },
  error: { fontFamily: FONT, fontSize: 12, fontWeight: 600, lineHeight: 1.4, color: 'var(--bento-destructive)', margin: '0 0 10px' },

  back: { width: '100%', height: 54, border: 'none', borderRadius: 18, background: 'var(--bento-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9, fontFamily: FONT, fontSize: 14.5, fontWeight: 800, lineHeight: 1, color: 'var(--bento-ink)', cursor: 'pointer' },
}
