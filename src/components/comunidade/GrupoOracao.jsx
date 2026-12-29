// GrupoOracao.jsx — os pedidos de oração de um grupo: os abertos (cada um
// com "Orei por isso" e quantas pessoas oraram — nunca quem), o pedido da
// própria pessoa em destaque com "Encerrar pedido", os pedidos dela que já
// foram encerrados e "Fazer um pedido". Moderador pode apagar um pedido.
//
// "Encerrar pedido" pergunta "Como Deus respondeu?", a mesma folha da tela
// Pedidos — quem não quer responder encerra assim mesmo. E cada pedido leva
// aos comentários dele, que antes só apareciam na tela Pedidos.
import { useEffect, useState } from 'react'
import { t } from '../../i18n'
import AppIcon from '../../icons/AppIcon'
import Cabecalho from './Cabecalho'
import FolhaDeConfirmacao from '../FolhaDeConfirmacao'
import FolhaFazerPedido from '../pedidos/FolhaFazerPedido'
import FolhaComoDeusRespondeu from '../pedidos/FolhaComoDeusRespondeu'
import PrayerRequestDetailScreen from '../../screens/PrayerRequestDetailScreen'
import { e, Esqueleto } from './estilos'
import { avatarInitialsOf } from '../../utils/avatarInitials'
import { formatRelativeTime } from '../../utils/time'
import { getPrayerRequestsFeed, getMyPrayerRequests, getMyPrayerIntentions, deletePrayerRequest, closePrayerRequest, archivePrayerRequest } from '../../groups/prayerRequestsStore'
import { prayedTodayIds, commentsLine } from '../../pedidos/pedidosMath'
import { dateKey } from '../../utils/dateKey'
import { orarPor } from '../../pedidos/orei'
import { plural, prayerLists, markPrayed } from '../../comunidade/comunidadeMath'
import { useAtualizarSozinho } from '../../comunidade/useAtualizarSozinho'

// Os abertos do grupo vêm do feed (que só traz abertos); os encerrados são
// os da própria pessoa neste grupo — a folha de encerrar promete que o
// pedido "vai para os encerrados", e antes ele simplesmente sumia.
//
// "Orei hoje": o feed calcula com o dia do SERVIDOR (UTC), mas a marca é
// gravada com o dia do aparelho — no Brasil, das 21h à meia-noite o botão
// voltava ativo e o toque não fazia nada. As próprias marcas, lidas com
// dateKey() (mesmo jeito da tela Pedidos, mergePedidos), resolvem; sem
// elas, fica o que o servidor disse.
async function listGroupRequests(groupId) {
  const [open, mine, intentions] = await Promise.all([
    getPrayerRequestsFeed(groupId),
    getMyPrayerRequests(),
    getMyPrayerIntentions().catch(err => { console.error('[grupo] minhas marcas', err); return null }),
  ])
  const today = intentions ? prayedTodayIds(intentions, dateKey()) : null
  const openFixed = today ? open.map(r => ({ ...r, prayingByMe: today.has(r.id) })) : open
  // A contagem de comentários (e em quantos dias a pessoa orou) só vem na
  // lista dela, que traz também os pedidos abertos dos grupos.
  const details = new Map(mine.map(r => [r.id, r]))
  const openFull = openFixed.map(r => ({ ...r, commentCount: details.get(r.id)?.commentCount ?? 0, diasOrados: details.get(r.id)?.diasOrados ?? 0 }))
  const closed = mine
    .filter(r => r.groupId === groupId && r.status !== 'open')
    .map(r => ({ ...r, anonymous: false, authorName: '', status: 'closed' }))
  return [...openFull, ...closed]
}

const realApi = { list: listGroupRequests, pray: orarPor, close: closePrayerRequest, archive: archivePrayerRequest, remove: deletePrayerRequest }

export default function GrupoOracao({ lang, groupId, groupName, isModerator, authUser, hasAI, startWriting = false, onBack, api = realApi }) {
  const L = (k, vars) => t(`community.${k}`, vars, lang)
  const say = piece => t(piece.key, piece.vars, lang)
  const [requests, setRequests] = useState(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [addOpen, setAddOpen] = useState(startWriting)
  // A confirmação aberta: { kind: 'close' | 'remove', request }.
  const [confirming, setConfirming] = useState(null)
  // O pedido da folha "Como Deus respondeu?" e o que está aberto com os
  // comentários.
  const [answering, setAnswering] = useState(null)
  const [detail, setDetail] = useState(null)

  function reload() {
    setLoadFailed(false)
    api.list(groupId).then(setRequests).catch(err => { console.error('[grupo] pedidos', err); setRequests(list => list ?? []); setLoadFailed(true) })
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(reload, [groupId])
  // Pedido apagado pelo moderador some também para quem pediu.
  useAtualizarSozinho(reload)

  function pray(request) {
    const { requests: next, undo } = markPrayed(requests, request.id)
    if (next === requests) return
    setRequests(next)
    api.pray(request).catch(err => { console.error('[grupo] orei', err); setRequests(undo) })
  }

  async function confirm() {
    await (confirming.kind === 'close' ? api.close : api.remove)(confirming.request.id)
    setConfirming(null)
    reload()
  }

  // "Espere": o pedido continua aberto, nada é gravado.
  async function answer(request, response, note) {
    if (response !== 'espere') { await api.archive(request.id, response, note); reload() }
    setAnswering(null)
  }

  if (detail) {
    return (
      <div style={s.detail} data-comunidade="pedido">
        <PrayerRequestDetailScreen session={{ lang }} request={{ ...detail, groupName, prayedToday: detail.prayedToday ?? detail.prayingByMe }} onBack={() => { setDetail(null); reload() }} />
      </div>
    )
  }

  const comments = r => (
    <button type="button" style={s.comments} onClick={() => setDetail(r)} data-acao="comentarios">
      <AppIcon name="MessageCircle" size={14} strokeWidth={2.2} color="currentColor" />
      {commentsLine(r.commentCount ?? 0, lang) || t('pedidosTx.comments', undefined, lang)}
    </button>
  )

  const lists = prayerLists(requests)
  const nameOf = r => (r.anonymous ? L('anonymous') : r.authorName)
  const count = r => (r.prayCount === 0 ? L('prayedNone') : say(plural('community.prayed', r.prayCount)))

  return (
    <div style={e.screen} data-comunidade="oracao">
      <Cabecalho lang={lang} title={L('prayerTitle')} sub={requests ? `${groupName} · ${say(plural('community.openCount', lists.open.length))}` : groupName} onBack={onBack} />
      <div style={{ ...e.body, ...e.bodyWithFooter }}>
        {requests === null && <Esqueleto heights={[170, 170, 130]} />}
        {loadFailed && <p style={e.error} role="alert">{L('loadFailed')}</p>}
        {requests && lists.open.length === 0 && <section style={e.card}><p style={e.empty}>{L('prayerEmpty')}</p></section>}

        {lists.open.map(r => (r.isMine ? (
          <article key={r.id} style={{ ...e.sandCard, ...s.stack }} data-pedido="meu">
            <p style={e.sandLabel}>{L('yourRequest')} · {formatRelativeTime(r.createdAt, lang)}</p>
            <p style={{ ...s.body, fontWeight: 700, color: 'var(--bento-sand-ink-strong)' }}>{r.body}</p>
            <div style={s.actions}>
              <p style={{ ...s.count, flex: 1, color: 'var(--bento-sand-ink)' }}>{count(r)}</p>
              <button type="button" style={s.sandBtn} onClick={() => setAnswering(r)}>{L('closeRequest')}</button>
            </div>
            {comments(r)}
          </article>
        ) : (
          <article key={r.id} style={{ ...e.card, ...s.stack }} data-pedido="outro">
            <div style={s.head}>
              <span aria-hidden="true" style={{ ...e.avatar, ...(r.anonymous ? { background: 'var(--bento-line)' } : { background: 'var(--bento-mark)' }) }}>
                {r.anonymous ? <AppIcon name="Lock" size={15} strokeWidth={2.2} color="var(--bento-ink)" /> : avatarInitialsOf(r.authorName).slice(0, 1)}
              </span>
              <p style={e.author}>{nameOf(r)} <span style={e.when}>· {formatRelativeTime(r.createdAt, lang)}</span></p>
              {isModerator && <button type="button" style={e.textBtn} onClick={() => setConfirming({ kind: 'remove', request: r })}>{L('delete')}</button>}
            </div>
            <p style={s.body}>{r.body}</p>
            <div style={s.actions}>
              {r.prayingByMe
                ? <p style={{ ...s.prayBtn, ...s.prayDone }}><AppIcon name="Check" size={15} strokeWidth={2.6} color="var(--bento-ink)" />{L('prayedToday')}</p>
                : <button type="button" style={s.prayBtn} onClick={() => pray(r)}><AppIcon name="Heart" size={15} strokeWidth={2.2} color="var(--bento-ink)" />{L('pray')}</button>}
              <p style={s.count}>{count(r)}</p>
            </div>
            {comments(r)}
          </article>
        )))}

        {lists.closed.length > 0 && (
          <>
            <h2 style={e.label}>{L('closedLabel')}</h2>
            <section style={e.listCard} aria-label={L('closedLabel')} data-pedido="encerrados">
              {lists.closed.map((r, i) => (
                <button key={r.id} type="button" style={{ ...e.row, ...s.closedRow, ...(i === lists.closed.length - 1 ? e.rowLast : null) }} onClick={() => setDetail(r)}>
                  <span style={e.rowText}>
                    <span style={{ ...e.rowTitle, fontSize: 13.5, fontWeight: 700 }}>{r.body}</span>
                    <span style={e.rowSub}>{r.isMine ? L('yourRequest') : nameOf(r)} · {formatRelativeTime(r.createdAt, lang)}</span>
                  </span>
                  <AppIcon name="ChevronRight" size={15} strokeWidth={2.4} color="var(--bento-t2)" />
                </button>
              ))}
            </section>
          </>
        )}
      </div>
      <div style={e.footer}>
        <button type="button" style={e.primary} onClick={() => setAddOpen(true)}>
          <AppIcon name="Plus" size={17} strokeWidth={2.4} color="var(--bento-ink)" />
          {L('makeRequest')}
        </button>
      </div>

      {addOpen && <FolhaFazerPedido lang={lang} authUser={authUser} hasAI={hasAI} initialChoice={`group:${groupId}`} onClose={() => setAddOpen(false)} onCreated={reload} />}
      {answering && (
        <FolhaComoDeusRespondeu
          request={answering} onClose={() => setAnswering(null)} onArchive={answer}
          onCloseOnly={() => { setConfirming({ kind: 'close', request: answering }); setAnswering(null) }}
        />
      )}
      {confirming && (
        <FolhaDeConfirmacao
          lang={lang} onClose={() => setConfirming(null)} onConfirm={confirm}
          title={L(confirming.kind === 'close' ? 'closeRequestTitle' : 'deleteRequestTitle')}
          text={L(confirming.kind === 'close' ? 'closeRequestText' : 'deleteRequestText')}
          confirmLabel={L(confirming.kind === 'close' ? 'closeRequest' : 'deleteRequestConfirm')} cancelLabel={L('keep')}
        />
      )}
    </div>
  )
}

const s = {
  stack: { display: 'flex', flexDirection: 'column', gap: 10 },
  head: { display: 'flex', alignItems: 'center', gap: 10 },
  body: { fontFamily: e.font, fontSize: 15, fontWeight: 600, lineHeight: 1.45, color: 'var(--bento-ink)', margin: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' },
  actions: { display: 'flex', alignItems: 'center', gap: 12 },
  prayBtn: { height: 44, border: 'none', borderRadius: 15, background: 'var(--bento-accent)', color: 'var(--bento-ink)', padding: '0 16px', margin: 0, fontFamily: e.font, fontSize: 13, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 7, cursor: 'pointer' },
  prayDone: { background: 'var(--bento-line)', cursor: 'default' },
  sandBtn: { height: 44, border: 'none', borderRadius: 15, background: 'var(--bento-sand-icon)', color: '#fff', padding: '0 16px', fontFamily: e.font, fontSize: 13, fontWeight: 800, cursor: 'pointer' },
  comments: { alignSelf: 'flex-start', minHeight: 44, margin: '-4px 0 -8px', border: 'none', background: 'none', padding: 0, display: 'flex', alignItems: 'center', gap: 7, fontFamily: e.font, fontSize: 12.5, fontWeight: 700, color: 'var(--bento-t2)', cursor: 'pointer' },
  closedRow: { width: '100%', borderTop: 'none', borderLeft: 'none', borderRight: 'none', background: 'none', textAlign: 'left', cursor: 'pointer' },
  // A barra de abas continua embaixo: o campo de comentário fica acima dela.
  detail: { height: '100%', boxSizing: 'border-box', paddingBottom: 'var(--nav-height)', background: 'var(--bento-bg)' },
  count: { fontFamily: e.font, fontSize: 12, fontWeight: 600, color: 'var(--bento-t2)', margin: 0 },
}
