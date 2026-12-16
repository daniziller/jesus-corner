// PedidosDaSuplica.jsx — o cartão "Pedidos de oração" dentro da Súplica
// (handoff-passos-pedidos-53-54 §3).
//
// Pedido dela (2026-12-16): os pedidos viravam "uma lista enorme" e não
// eram clicáveis. O cartão agora mostra os pedidos por TEMA (Saúde,
// Família…), em seções que abrem e fecham — uma aberta de cada vez — e, à
// parte, os pedidos feitos em GRUPO, um bloco por grupo. Cada pedido é uma
// LinhaDoPedido: o toque no texto abre o pedido por cima da oração
// (`onOpenPedido`); o check de 44px é o mesmo "orei" da lista de pedidos.
// A última linha é "Fazer um pedido". Quem decide o que aparece é
// suplicaView (pedidos/pedidosMath.js).
//
// Pedido dela (2026-11-18): o rótulo do cartão e, numa seção com mais de
// cinco pedidos, "Ver os {n} pedidos" abrem a folha de pedidos da Súplica
// (FolhaPedidosDaSuplica) por cima da oração — não a lista de pedidos,
// que pausava o relógio e saía da tela.
//
// Privacidade: de cada pedido só aparecem o texto, a origem e QUANTAS
// pessoas oraram — nunca quem.
import { useState } from 'react'
import AppIcon from '../../icons/AppIcon'
import LinhaDoPedido from './LinhaDoPedido'
import { suplicaView, pedidoTag } from '../../pedidos/pedidosMath.js'
import { t, currentLanguage } from '../../i18n'

const FONT = 'var(--font-bento)'

export default function PedidosDaSuplica({ list, loading, error, sessionMarks, onOrar, onDesfazer, onAdd, onOpenAll, onOpenPedido }) {
  const lang = currentLanguage()
  // A seção aberta: indefinido deixa o cartão escolher (a primeira com
  // pedido ainda sem "orei"); nulo, a pessoa fechou todas.
  const [open, setOpen] = useState(undefined)
  const view = suplicaView(list, { lang, open })

  const row = (p, kind, first) => (
    <LinhaDoPedido
      key={p.id} pedido={p} tag={pedidoTag(p, kind, lang)} first={first}
      sessionMarks={sessionMarks} onOrar={onOrar} onDesfazer={onDesfazer} onOpen={onOpenPedido}
    />
  )

  const section = sec => (
    <div key={sec.key} style={s.section}>
      <button
        type="button" style={s.head} aria-expanded={sec.open}
        aria-label={t('passosTx.sectionAria', { title: sec.title, counter: sec.counter })}
        onClick={() => setOpen(sec.open ? null : sec.key)}
      >
        <span style={{ ...s.dot, ...(sec.done ? s.dotDone : null) }} aria-hidden="true" />
        <span style={s.headTitle}>{sec.title}</span>
        <span style={s.headCounter}>{sec.counter}</span>
        <AppIcon name={sec.open ? 'ChevronUp' : 'ChevronDown'} size={14} strokeWidth={2.6} color="var(--bento-t5)" style={{ flexShrink: 0 }} />
      </button>
      {sec.open && (
        <div style={s.rows}>
          {sec.rows.map((p, i) => row(p, sec.kind, i === 0))}
          {sec.more && (
            <button type="button" style={s.more} onClick={() => onOpenAll(sec.key)}>
              <span style={s.moreText}>{sec.more}</span>
              <AppIcon name="ChevronRight" size={14} strokeWidth={2.6} color="var(--bento-t5)" style={{ flexShrink: 0 }} />
            </button>
          )}
        </div>
      )}
    </div>
  )

  const flatSection = view.flat ? view.themes[0] : null

  return (
    <section style={s.card} aria-labelledby="suplica-pedidos">
      <div style={s.top}>
        {/* O rótulo abre a folha com todos os pedidos, sem sair da oração. */}
        <h3 style={s.label} id="suplica-pedidos">
          <button type="button" className="passo-rotulo" style={s.labelButton} onClick={() => onOpenAll()} aria-label={t('passosTx.requestsAria')}>{t('passosTx.requestsTitle')}</button>
        </h3>
        {view.counter && <span style={s.counter} role="status">{view.counter}</span>}
      </div>

      {loading ? (
        <p style={s.note}>{t('passosTx.loadingRequests')}</p>
      ) : error ? (
        <p style={s.note}>{t('passosTx.requestsError')}</p>
      ) : view.empty ? (
        <p style={s.note}>{t('passosTx.noRequests')}</p>
      ) : flatSection ? (
        <>
          {flatSection.rows.map(p => row(p, 'theme', false))}
          {flatSection.more && (
            <button type="button" style={s.line} onClick={() => onOpenAll()}>
              <span style={s.lineText}>{flatSection.more}</span>
              <AppIcon name="ChevronRight" size={14} strokeWidth={2.6} color="var(--bento-t5)" style={{ flexShrink: 0 }} />
            </button>
          )}
        </>
      ) : (
        <>
          {view.themes.map(section)}
          {view.groups.length > 0 && (
            <>
              <p style={s.groupsLabel}>{t('pedidosTx.fromGroups')}</p>
              {view.groups.map(section)}
            </>
          )}
        </>
      )}

      <button type="button" style={s.line} onClick={onAdd}>
        <span style={s.diamond} aria-hidden="true" />
        <span style={s.lineText}>{t('passosTx.makeRequest')}</span>
        <AppIcon name="ChevronRight" size={14} strokeWidth={2.6} color="var(--bento-t5)" style={{ flexShrink: 0 }} />
      </button>
    </section>
  )
}

const s = {
  card: { flexShrink: 0, borderRadius: 24, background: 'var(--bento-card)', padding: '16px 16px 4px' },
  top: { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, margin: '0 0 12px' },
  label: { fontFamily: FONT, fontSize: 9.5, fontWeight: 800, lineHeight: 1, letterSpacing: '.13em', textTransform: 'uppercase', color: 'var(--bento-t4)', margin: 0 },
  labelButton: { border: 'none', background: 'none', padding: 0, font: 'inherit', letterSpacing: 'inherit', textTransform: 'inherit', color: 'inherit', cursor: 'pointer' },
  counter: { fontFamily: FONT, fontSize: 11, fontWeight: 700, lineHeight: 1, color: 'var(--bento-t3)', whiteSpace: 'nowrap' },
  note: { fontFamily: FONT, fontSize: 13, fontWeight: 500, lineHeight: 1.4, color: 'var(--bento-t3)', margin: 0, padding: '13px 0', borderTop: '1px solid var(--bento-line)' },

  // Uma seção (um tema ou um grupo): o cabeçalho de 48px e, aberta, os
  // pedidos dela.
  section: { borderTop: '1px solid var(--bento-line)' },
  head: { width: '100%', height: 48, border: 'none', background: 'none', padding: 0, display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', textAlign: 'left' },
  dot: { width: 8, height: 8, flexShrink: 0, borderRadius: 99, boxSizing: 'border-box', border: '1.5px solid var(--bento-t5)' },
  dotDone: { border: 'none', background: 'var(--bento-sand-icon)' },
  headTitle: { flex: 1, minWidth: 0, fontFamily: FONT, fontSize: 14, fontWeight: 800, lineHeight: 1.15, letterSpacing: '-.2px', color: 'var(--bento-ink)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
  headCounter: { flexShrink: 0, fontFamily: FONT, fontSize: 11.5, fontWeight: 700, lineHeight: 1, color: 'var(--bento-t3)', fontVariantNumeric: 'tabular-nums' },
  rows: { padding: '0 0 2px 18px' },
  more: { width: '100%', height: 46, boxSizing: 'content-box', border: 'none', borderTop: '1px solid var(--bento-line)', background: 'none', padding: 0, display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', textAlign: 'left' },
  moreText: { flex: 1, fontFamily: FONT, fontSize: 12.5, fontWeight: 700, lineHeight: 1, color: 'var(--bento-sand-icon)' },
  // "DOS GRUPOS": onde os temas acabam e começam os pedidos feitos em grupo.
  groupsLabel: { fontFamily: FONT, fontSize: 9.5, fontWeight: 800, lineHeight: 1, letterSpacing: '.13em', textTransform: 'uppercase', color: 'var(--bento-t4)', margin: 0, padding: '18px 0 10px', borderTop: '1px solid var(--bento-line)' },

  line: { width: '100%', height: 50, boxSizing: 'content-box', border: 'none', borderTop: '1px solid var(--bento-line)', background: 'none', padding: 0, display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', textAlign: 'left' },
  lineText: { flex: 1, fontFamily: FONT, fontSize: 13.5, fontWeight: 700, lineHeight: 1, color: 'var(--bento-ink)' },
  diamond: { width: 7, height: 7, flexShrink: 0, background: 'var(--bento-accent)', transform: 'rotate(45deg)', borderRadius: 1.5 },
}
