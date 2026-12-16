// FolhasDePedidos.jsx — as folhas que os pedidos de oração abrem, iguais
// na Súplica (dentro do plano) e na lista de pedidos (fora dele): o pedido
// aberto (FolhaDoPedido), "Como Deus respondeu?", "Fazer um pedido" e
// "Suas tags". `useFolhasDePedidos` guarda o que está aberto; a tela só
// chama `ui.openPedido(p)`, `ui.openAdd()`, `ui.openTags()`.
//
// `pedidos` é o que usePedidos devolve. `inPrayer`: as folhas estão por
// cima da oração — o relógio da etapa (`clock`) aparece no pedido aberto e
// o "orei" pode ser desfeito. `over`: já há uma folha da tela aberta por
// baixo (a de todos os pedidos da Súplica).
import { useState } from 'react'
import FolhaDoPedido from '../passos/FolhaDoPedido'
import FolhaComoDeusRespondeu from './FolhaComoDeusRespondeu'
import FolhaFazerPedido from './FolhaFazerPedido'
import FolhaDeTags from './FolhaDeTags'
import { archivePrayerRequest } from '../../groups/prayerRequestsStore'

export function useFolhasDePedidos() {
  const [openId, setOpenId] = useState(null)
  const [answeringId, setAnsweringId] = useState(null)
  const [addOpen, setAddOpen] = useState(false)
  const [tagsOpen, setTagsOpen] = useState(false)
  return {
    openId, answeringId, addOpen, tagsOpen,
    openPedido: p => setOpenId(p.id), closePedido: () => setOpenId(null),
    openAnswer: p => setAnsweringId(p.id), closeAnswer: () => setAnsweringId(null),
    openAdd: () => setAddOpen(true), closeAdd: () => setAddOpen(false),
    openTags: () => setTagsOpen(true), closeTags: () => setTagsOpen(false),
  }
}

export default function FolhasDePedidos({ ui, pedidos, lang, authUser, hasAI, formApi, clock, inPrayer = false, over = false, onOpenComments }) {
  const list = pedidos.list ?? []
  // O pedido aberto vem sempre da lista: o "orei" e a tag aparecem na folha
  // na hora. Se ele sair da lista (apagado, respondido), a folha fecha.
  const open = ui.openId ? list.find(r => r.id === ui.openId && r.status !== 'closed') : null
  const answering = ui.answeringId ? list.find(r => r.id === ui.answeringId) : null

  // "Espere" não arquiva nada: o pedido continua ativo. As outras respostas
  // guardam o pedido em Respondidos — a folha do pedido fecha junto. Um
  // erro volta para a folha, que avisa.
  async function archive(request, response, note) {
    if (response !== 'espere') {
      await archivePrayerRequest(request.id, response, note)
      ui.closePedido()
      pedidos.reload()
    }
    ui.closeAnswer()
  }

  return (
    <>
      {open && (
        <FolhaDoPedido
          pedido={open} tags={pedidos.tags} sessionMarks={inPrayer ? pedidos.sessionMarks : undefined}
          clock={inPrayer ? clock : undefined} inPrayer={inPrayer} over={over}
          onOrar={pedidos.orar} onDesfazer={pedidos.desfazer}
          onTag={pedidos.marcarTag} onCreateTag={pedidos.criarTag} onEditTags={ui.openTags}
          onAnswer={ui.openAnswer} onDelete={pedidos.apagar}
          onOpenComments={onOpenComments ? p => { ui.closePedido(); onOpenComments(p) } : undefined}
          onClose={ui.closePedido}
        />
      )}
      {answering && (
        <FolhaComoDeusRespondeu request={answering} over onClose={ui.closeAnswer} onArchive={archive} />
      )}
      {ui.addOpen && (
        <FolhaFazerPedido
          lang={lang} authUser={authUser} hasAI={hasAI} api={formApi} over={over}
          tags={pedidos.tags} onCreateTag={pedidos.criarTag} onEditTags={ui.openTags}
          onClose={ui.closeAdd}
          onCreated={({ id, tagId } = {}) => { ui.closeAdd(); if (id && tagId) pedidos.marcarTag(id, tagId); pedidos.reload() }}
        />
      )}
      {ui.tagsOpen && (
        <FolhaDeTags
          tags={pedidos.tags} saveError={pedidos.tagsError} over
          onCreate={pedidos.criarTag} onRename={pedidos.renomearTag} onDelete={pedidos.apagarTag}
          onClose={ui.closeTags}
        />
      )}
    </>
  )
}
