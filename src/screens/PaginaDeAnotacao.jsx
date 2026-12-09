// PaginaDeAnotacao.jsx — a anotação longa, de ponta a ponta (handoff-
// biblioteca-55 §7A): a página de escrever (N2), a anotação guardada (N5)
// e a leitura — e os caminhos entre elas. "Finalizar" leva à anotação
// guardada; "Continuar escrevendo" volta à página; "Ler a anotação
// inteira" abre a página só para ler.
//
// É aqui que a anotação vai ao grupo: ao ser finalizada, para os grupos
// escolhidos em "Quem vê"; numa já finalizada, só para os grupos
// escolhidos depois. Sem versículo citado, ou se a publicação falha, o
// grupo sai da escolha — "Quem vê" nunca mostra um grupo que não recebeu.
import { useState } from 'react'
import { anotarApi } from '../anotar/anotarApi'
import { shareNote } from '../anotar/levarAoGrupo'
import { notePayload } from '../anotar/anotarMath'
import { groupsToShare, postsToRemove, nextGroupPosts } from '../anotar/guardadaMath'
import AnotarScreen from './AnotarScreen'
import AnotacaoGuardadaScreen from './AnotacaoGuardadaScreen'

// `target`: o que abrir — { fresh: true, type, details } (uma nova) ·
// { noteId } (um rascunho, na página) · { noteId, saved: true } (uma já
// finalizada, na tela da anotação guardada) · {} (o rascunho em andamento).
// `onNoteTargetChange`: avisa App de qual anotação está aberta ao abrir a
// Bíblia (ver openBibleFrom).
export default function PaginaDeAnotacao({ lang = 'pt', api = anotarApi, target, groups, canSummarize = true, onClose, onOpenBiblePassage, onNoteTargetChange }) {
  const [view, setView] = useState(() => (target.saved
    ? { name: 'saved', noteId: target.noteId, notice: null }
    : { name: 'write', target, details: target.details ?? null, readOnly: !!target.readOnly, from: target.from }))

  // Abrir a Bíblia desmonta esta tela (App mostra só a aba ativa) e voltar
  // a remonta a partir de `target` — que continuava sendo "uma nova" (ou
  // "o rascunho em andamento") mesmo depois de a anotação ganhar id: a
  // pessoa voltava para uma página em branco. Antes de sair, App fica
  // sabendo onde ela estava. O texto nunca se perdia (é gravado antes);
  // era só o lugar. O 4º argumento nunca segue para App: lá ele é o
  // destaque a focar na Bíblia, outra coisa.
  function openBibleFrom(book, chapter, verse, noteRef) {
    if (noteRef) onNoteTargetChange?.(noteRef)
    onOpenBiblePassage(book, chapter, verse)
  }

  // Leva a anotação aos grupos que ainda não a receberam e devolve o que
  // aconteceu (para a linha de confirmação), ou nulo se não havia a quem.
  // Também tira a publicação dos grupos que saíram de "Quem vê" e guarda
  // na anotação onde ela está agora (`groupPosts`, ver guardadaMath.js) —
  // se tirar falha, o grupo continua na escolha.
  async function settle(note, opened, finalizedNow) {
    const chosen = note.sharedGroupIds ?? []
    const wasFinalized = !!opened?.wasFinalized
    const sharedBefore = opened?.sharedGroupIds ?? []
    const ids = groupsToShare({ chosen, wasFinalized, finalizedNow, sharedBefore })
    const removing = postsToRemove({ chosen, wasFinalized, sharedBefore, groupPosts: note.groupPosts })
    if (ids.length === 0 && removing.length === 0) return null
    const [result, unpublished] = await Promise.all([
      shareNote(api, note, ids),
      Promise.allSettled(removing.map(x => api.unpublish(x.postId))),
    ])
    const removed = removing.filter((_, i) => unpublished[i].status === 'fulfilled').map(x => x.groupId)
    const stillThere = removing.filter((_, i) => unpublished[i].status === 'rejected').map(x => x.groupId)
    const kept = [...chosen.filter(id => !result.failed.includes(id)), ...stillThere]
    const groupPosts = nextGroupPosts(note.groupPosts, { added: result.shared, removed })
    await api.save(notePayload({ ...note, sharedGroupIds: kept, groupPosts }, { trim: false })).catch(err => console.error('[anotar] gravar onde a anotação está', err))
    return ids.length ? result : null
  }

  if (view.name === 'saved') {
    return (
      <AnotacaoGuardadaScreen
        lang={lang} api={api} noteId={view.noteId} groups={groups} notice={view.notice} canSummarize={canSummarize}
        onBack={onClose} onDeleted={onClose}
        onOpenBiblePassage={(book, chapter, verse) => openBibleFrom(book, chapter, verse, { noteId: view.noteId, saved: true })}
        onContinue={() => setView({ name: 'write', target: { noteId: view.noteId }, from: 'saved' })}
        onRead={() => setView({ name: 'write', target: { noteId: view.noteId }, readOnly: true, from: 'saved' })}
      />
    )
  }
  return (
    <AnotarScreen
      key={`${view.target.noteId ?? 'nova'}-${view.readOnly ? 'ler' : 'escrever'}`}
      lang={lang} api={api} target={view.target} groups={groups} initialDetails={view.details ?? null} readOnly={!!view.readOnly}
      onOpenBiblePassage={(book, chapter, verse, noteRef) => openBibleFrom(book, chapter, verse, noteRef && { ...noteRef, ...(view.readOnly ? { readOnly: true } : null), ...(view.from ? { from: view.from } : null) })}
      onClose={async (note, opened) => {
        if (view.from !== 'saved') { onClose(); return }
        const notice = view.readOnly || !note ? null : await settle(note, opened, false)
        setView({ name: 'saved', noteId: view.target.noteId, notice })
      }}
      onFinalized={async (saved, opened) => {
        const notice = await settle(saved, opened, true)
        setView({ name: 'saved', noteId: saved.id, notice })
      }}
    />
  )
}
