// PrayerRequestsScreen.jsx — Pedidos de oração, a lista (O1, handoff-
// passos-pedidos-53-54 §7). Com a barra de abas do app no rodapé.
//
// De cima para baixo: o cabeçalho com "Novo"; o cartão "orações pelos
// outros" (a família "Oração pelos outros"); as abas Ativos · Respondidos
// · Do grupo (e Amigos, quando há pedido de amigo); um cartão por pedido
// ativo, com UM botão — o "orei", o mesmo da Súplica (pedidos/orei.js),
// uma vez por pedido por dia, sem desmarcar; e o bloco areia dos
// respondidos.
//
// Pedido dela (2026-12-16): é por aqui que se chega aos pedidos fora do
// plano (o botão "Pedidos de oração" do Hoje). Na aba Ativos, a fileira de
// TAGS da pessoa filtra a lista (Todas · cada tag · Sem tag), e a pílula
// "Editar tags" fica sempre à vista.
//
// "Novo" abre "Fazer um pedido" (O2). Tocar num pedido ativo — meu ou de
// outra pessoa — abre a folha do pedido (FolhaDoPedido): tag, "orei",
// "Como Deus respondeu?" (O3), apagar e a entrada para os comentários. Um
// pedido já respondido abre o detalhe. As folhas são as mesmas da Súplica
// (FolhasDePedidos).
//
// Privacidade: de um pedido aparecem o texto, a origem e QUANTAS pessoas
// oraram — nunca quem.
import { useEffect, useState } from 'react'
import { t } from '../i18n'
import AppIcon from '../icons/AppIcon'
import CabecalhoDoPasso from '../components/passos/CabecalhoDoPasso'
import CartaoOracoesPelosOutros from '../components/pedidos/CartaoOracoesPelosOutros'
import AbasDePedidos from '../components/pedidos/AbasDePedidos'
import CartaoDoPedido from '../components/pedidos/CartaoDoPedido'
import BlocoRespondidos from '../components/pedidos/BlocoRespondidos'
import FolhasDePedidos, { useFolhasDePedidos } from '../components/pedidos/FolhasDePedidos'
import { usePedidos } from '../pedidos/usePedidos'
import { markPrayersSeen } from '../hoje/novidadesStore'
import { pedidosTabs, pedidosOfTab, ativosByTag, pedidoLabel, answeredBlock, answeredRow, cardTap, othersCard } from '../pedidos/pedidosMath'

const FONT = 'var(--font-bento)'

// `pedidosApi`, `formApi` e `initialTab` só existem para a pré-visualização
// de desenvolvimento.
export default function PrayerRequestsScreen({ session, authUser, onBack, onOpenRequest, onOpenFamilia, pedidosApi, formApi, initialTab = 'ativos' }) {
  const { lang } = session
  const Q = (k, vars) => t(`pedidosTx.${k}`, vars, lang)
  const pedidos = usePedidos({ api: pedidosApi })
  // Aberta a lista, as orações novas deixam de ser novidade no Hoje.
  useEffect(() => { if (pedidos.list) markPrayersSeen(pedidos.list) }, [pedidos.list])
  const [tab, setTab] = useState(initialTab)
  const [tagFilter, setTagFilter] = useState('todas')
  const folhas = useFolhasDePedidos()

  const list = pedidos.list ?? []
  const tabs = pedidosTabs(list, lang)
  // A aba dos amigos some quando o último pedido de amigo sai: volta a Ativos.
  const current = tabs.some(x => x.key === tab) ? tab : 'ativos'
  // Na aba Ativos, as tags da pessoa filtram a lista.
  const byTag = current === 'ativos' ? ativosByTag(list, pedidos.tags, tagFilter, lang) : null
  const rows = byTag ? byTag.rows : pedidosOfTab(list, current)
  const answered = current === 'ativos' && byTag.current === 'todas' ? answeredBlock(list, lang) : null

  function openPedido(p) {
    if (cardTap(p) === 'folha') folhas.openPedido(p)
    else onOpenRequest?.(p)
  }
  function openById(id) {
    const p = list.find(r => r.id === id)
    if (p) onOpenRequest?.(p)
  }

  return (
    <div style={s.screen}>
      <CabecalhoDoPasso
        title={Q('title')} onBack={onBack} backLabel={t('a11y.goBack', undefined, lang)}
        clock={(
          <button type="button" className="passo-alvo" style={s.newBtn} onClick={folhas.openAdd}>
            <AppIcon name="Plus" size={13} strokeWidth={2.6} absoluteStrokeWidth color="var(--bento-accent)" />
            <span>{Q('new')}</span>
          </button>
        )}
      />

      <div style={s.body}>
        {pedidos.othersPrayed != null && (
          <CartaoOracoesPelosOutros card={othersCard(pedidos.othersPrayed, lang)} onOpen={() => onOpenFamilia?.('oracao')} />
        )}

        <AbasDePedidos tabs={tabs} current={current} onChange={setTab} label={Q('title')} />

        {/* As tags da pessoa: filtram os ativos; a pílula "Editar tags" fica
            sempre à vista (são dela, e editáveis). */}
        {byTag && !pedidos.loading && !pedidos.error && (
          <>
            <div style={s.tagsHead}>
              <span style={s.tagsHint}>{t(pedidos.tags.tags.length ? 'passosTx.tagsHint' : 'passosTx.tagsHintNone', undefined, lang)}</span>
              <button type="button" style={s.tagsEdit} onClick={folhas.openTags}>
                <AppIcon name="Pencil" size={12} strokeWidth={2.4} color="var(--bento-sand-icon)" />
                <span>{Q(pedidos.tags.tags.length ? 'editTags' : 'createTags')}</span>
              </button>
            </div>
            {pedidos.tags.tags.length > 0 && (
              <div style={s.tags}>
                <div style={s.tagChips} role="group" aria-label={Q('tagLabel')}>
                  {byTag.options.map(opt => {
                    const on = opt.key === byTag.current
                    return (
                      <button key={opt.key} type="button" aria-pressed={on} style={{ ...s.tagChip, ...(on ? s.tagChipOn : null) }} onClick={() => setTagFilter(opt.key)}>
                        {opt.label}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </>
        )}

        <div style={s.list} role="tabpanel">
          {pedidos.loading ? (
            <p style={s.note}>{Q('loading')}</p>
          ) : pedidos.error ? (
            <p style={s.note}>{Q('loadError')}</p>
          ) : current === 'respondidos' ? (
            rows.length > 0
              ? <BlocoRespondidos rows={rows.map(p => answeredRow(p, lang))} onOpen={openById} />
              : <div style={s.empty}><p style={s.emptyText}>{Q('empty_respondidos')}</p></div>
          ) : (
            <>
              {rows.map(p => <CartaoDoPedido key={p.id} pedido={p} label={pedidoLabel(p, pedidos.tags, lang)} onOpen={openPedido} onOrar={pedidos.orar} />)}
              {rows.length === 0 && (
                <div style={s.empty}>
                  <p style={s.emptyText}>{Q(`empty_${current}`)}</p>
                  {current === 'ativos' && (
                    <button type="button" style={s.emptyAction} onClick={folhas.openAdd}>
                      <span style={s.diamond} aria-hidden="true" />
                      <span style={s.emptyActionText}>{Q('makeRequest')}</span>
                      <AppIcon name="ChevronRight" size={14} strokeWidth={2.6} color="var(--bento-t5)" style={{ flexShrink: 0 }} />
                    </button>
                  )}
                </div>
              )}
              {answered && (
                <BlocoRespondidos rows={answered.rows} more={answered.more} onMore={() => setTab('respondidos')} onOpen={openById} style={s.answeredGap} />
              )}
            </>
          )}
        </div>
      </div>

      <FolhasDePedidos
        ui={folhas} pedidos={pedidos} lang={lang} authUser={authUser} hasAI={session.hasAI} formApi={formApi}
        onOpenComments={onOpenRequest}
      />
    </div>
  )
}

const s = {
  screen: { height: '100%', display: 'flex', flexDirection: 'column', background: 'var(--bento-bg)' },
  newBtn: { height: 38, flexShrink: 0, padding: '0 13px', borderRadius: 13, border: 'none', background: 'var(--bento-ink)', display: 'flex', alignItems: 'center', gap: 7, fontFamily: FONT, fontSize: 12.5, fontWeight: 800, lineHeight: 1, color: '#fff', cursor: 'pointer' },
  body: { flex: 1, minHeight: 0, overflowY: 'auto', WebkitOverflowScrolling: 'touch', padding: '14px 20px calc(20px + var(--safe-bottom))', display: 'flex', flexDirection: 'column', gap: 10 },
  list: { display: 'flex', flexDirection: 'column', gap: 10 },
  tags: { flexShrink: 0, margin: '0 -20px', padding: '0 20px', overflowX: 'auto', WebkitOverflowScrolling: 'touch' },
  tagsHead: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, margin: '2px 2px 0' },
  tagsHint: { minWidth: 0, fontFamily: FONT, fontSize: 12.5, fontWeight: 500, lineHeight: 1.3, color: 'var(--bento-t3)' },
  tagChips: { display: 'flex', alignItems: 'center', gap: 6, width: 'max-content', minWidth: '100%' },
  tagChip: { height: 34, flexShrink: 0, border: 'none', borderRadius: 12, background: 'var(--bento-card)', padding: '0 12px', fontFamily: FONT, fontSize: 12, fontWeight: 700, lineHeight: 1, color: 'var(--bento-t2)', cursor: 'pointer', whiteSpace: 'nowrap' },
  tagChipOn: { background: 'var(--bento-ink)', color: '#fff', fontWeight: 800 },
  tagsEdit: { height: 34, flexShrink: 0, border: 'none', borderRadius: 99, background: 'var(--bento-sand)', padding: '0 13px', display: 'flex', alignItems: 'center', gap: 6, fontFamily: FONT, fontSize: 11.5, fontWeight: 800, lineHeight: 1, color: 'var(--bento-sand-icon)', cursor: 'pointer', whiteSpace: 'nowrap' },
  // 6px de respiro a mais acima do bloco areia.
  answeredGap: { marginTop: 6 },
  note: { fontFamily: FONT, fontSize: 13, fontWeight: 500, lineHeight: 1.4, color: 'var(--bento-t3)', margin: '4px 2px 0' },
  empty: { borderRadius: 24, background: 'var(--bento-card)', padding: '16px 16px 4px' },
  emptyText: { fontFamily: FONT, fontSize: 13, fontWeight: 500, lineHeight: 1.4, color: 'var(--bento-t3)', margin: '0 0 12px' },
  emptyAction: { width: '100%', height: 50, boxSizing: 'content-box', border: 'none', borderTop: '1px solid var(--bento-line)', background: 'none', padding: 0, display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', textAlign: 'left' },
  emptyActionText: { flex: 1, fontFamily: FONT, fontSize: 13.5, fontWeight: 700, lineHeight: 1, color: 'var(--bento-ink)' },
  diamond: { width: 7, height: 7, flexShrink: 0, background: 'var(--bento-accent)', transform: 'rotate(45deg)', borderRadius: 1.5 },
}
