// Painel.jsx — a gaveta do painel do admin: a lista por trás de um número,
// a ficha de uma pessoa ou de um grupo, uma denúncia, uma mensagem. Abre sempre do mesmo
// jeito (à direita no computador, tela cheia no celular) e empilha: da
// lista para a pessoa, e "Voltar" devolve à lista.
//
// Qualquer parte do painel abre uma ficha com `usePainel().openPerson(id)`.
// Fora do <PainelProvider> (pré-visualizações antigas em dev/) openPerson é
// null e os nomes ficam sem toque.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { t } from '../i18n'
import AppIcon from '../icons/AppIcon'
import { useBackHandler } from '../navigation/systemBack'
import { painelApi } from './painelApi'
import PessoaPanel from './PessoaPanel'
import { ListPanel, EventsPanel, AttentionPanel, ContactPanel, AlertPanel } from './HojePaineis'
import { GrantPanel, ExportPanel, MembersPanel, AnswerPanel } from './AreaPaineis'
import GrupoPanel, { MuralPanel } from './GrupoPanel'
import CasoPanel, { RegrasPanel } from './CasoPanel'
import { useAtualizarSozinho } from '../comunidade/useAtualizarSozinho'

const PainelContext = createContext({ openPerson: null, open: null, go: null, changed: null, inbox: null, version: 0, api: painelApi })
export const usePainel = () => useContext(PainelContext)

export function PainelProvider({ lang, api = painelApi, onGo, children }) {
  const [stack, setStack] = useState([])
  // Sobe quando algo foi resolvido na gaveta: a tela Hoje se recarrega.
  const [version, setVersion] = useState(0)
  const open = useCallback(panel => setStack(s => [...s, panel]), [])
  const close = useCallback(() => setStack([]), [])
  const back = useCallback(() => setStack(s => s.slice(0, -1)), [])
  // `resolved`: o item que acabou de ser resolvido sai também da lista
  // "Precisa de você" que estiver aberta por baixo.
  const changed = useCallback(resolved => {
    setVersion(v => v + 1)
    if (resolved) setStack(st => st.map(x => (x.type === 'attention' ? { ...x, items: x.items.filter(i => i.id !== resolved) } : x)))
  }, [])

  // A Caixa de entrada mora aqui: a lista da área e o número ao lado do
  // nome dela no menu são a mesma busca.
  const [inbox, setInbox] = useState({ data: null, failed: false })
  const inboxRef = useRef(0)
  const loadInbox = useCallback(() => {
    const id = ++inboxRef.current
    return api.getAdminInbox()
      .then(data => { if (inboxRef.current === id) setInbox({ data, failed: false }) })
      .catch(() => { if (inboxRef.current === id) setInbox(old => ({ ...old, failed: true })) })
  }, [api])
  useEffect(() => { loadInbox(); return () => { inboxRef.current++ } }, [loadInbox, version])
  useAtualizarSozinho(loadInbox, { intervalMs: 5 * 60000 })

  const value = useMemo(() => ({
    api, version, open, close, back, changed,
    inbox: { ...inbox, reload: loadInbox },
    // Vai para outra tela do painel (src/admin/areasMath.js).
    go: (section, next) => { close(); onGo?.(section, next) },
    openPerson: userId => open({ type: 'person', userId }),
    openGroup: id => open({ type: 'group', id }),
    openCase: c => open({ type: 'case', kind: c.kind, id: c.id, resolved: c.resolved }),
  }), [api, version, open, close, back, changed, inbox, loadInbox, onGo])

  const top = stack[stack.length - 1]
  return (
    <PainelContext.Provider value={value}>
      {children}
      {top && (
        <Gaveta lang={lang} depth={stack.length} onBack={back} onClose={close}>
          {top.type === 'person' && <PessoaPanel key={top.userId} lang={lang} userId={top.userId} />}
          {top.type === 'list' && <ListPanel lang={lang} id={top.id} list={top.list} days={top.days} amount={top.amount} vars={top.vars} />}
          {top.type === 'events' && <EventsPanel lang={lang} events={top.events} days={top.days} />}
          {top.type === 'attention' && <AttentionPanel lang={lang} items={top.items} />}
          {top.type === 'contact' && <ContactPanel key={top.item.id} lang={lang} item={top.item} />}
          {top.type === 'answer' && <AnswerPanel key={top.item.id} lang={lang} item={top.item} />}
          {top.type === 'group' && <GrupoPanel key={top.id} lang={lang} id={top.id} />}
          {top.type === 'wall' && <MuralPanel lang={lang} group={top.group} />}
          {top.type === 'case' && <CasoPanel key={top.id} lang={lang} kind={top.kind} id={top.id} resolved={!!top.resolved} />}
          {top.type === 'rules' && <RegrasPanel lang={lang} />}
          {top.type === 'members' && <MembersPanel lang={lang} group={top.group} />}
          {top.type === 'grant' && <GrantPanel lang={lang} />}
          {top.type === 'export' && <ExportPanel lang={lang} />}
          {top.type === 'alert' && <AlertPanel key={top.item.id} lang={lang} item={top.item} />}
        </Gaveta>
      )}
    </PainelContext.Provider>
  )
}

const FOCUSABLE = 'button:not([disabled]), a[href], textarea, input, select'

function Gaveta({ lang, depth, onBack, onClose, children }) {
  const ref = useRef(null)
  const scrollRef = useRef(null)
  const backRef = useRef(onBack)
  backRef.current = onBack
  // Voltar do Android: um nível por vez, como o botão da gaveta.
  useBackHandler(() => backRef.current())

  // Ao fechar, o foco volta para o número ou nome que abriu a gaveta.
  useEffect(() => {
    const opener = document.activeElement
    return () => { if (opener?.isConnected) opener.focus?.() }
  }, [])
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0
    ref.current?.focus()
  }, [depth])
  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === 'Escape') { e.preventDefault(); backRef.current(); return }
      if (e.key !== 'Tab') return
      const items = [...(ref.current?.querySelectorAll(FOCUSABLE) ?? [])]
      if (!items.length) return
      const first = items[0], last = items[items.length - 1]
      const active = document.activeElement
      if (!ref.current.contains(active)) { e.preventDefault(); first.focus() }
      else if (e.shiftKey && (active === first || active === ref.current)) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  return createPortal(
    <div style={s.veil} onClick={onClose}>
      <aside ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={t('admin.today.panelLabel', undefined, lang)} style={s.drawer} onClick={e => e.stopPropagation()}>
        <div style={s.bar}>
          {depth > 1
            ? <button type="button" style={s.barBtn} onClick={onBack} data-voltar=""><AppIcon name="ChevronLeft" size={18} color="var(--bento-ink)" />{t('admin.today.back', undefined, lang)}</button>
            : <span />}
          <button type="button" style={s.barBtn} onClick={onClose}>{t('admin.today.close', undefined, lang)}</button>
        </div>
        <div ref={scrollRef} style={s.scroll}>{children}</div>
      </aside>
    </div>,
    document.body,
  )
}

const s = {
  veil: { position: 'fixed', inset: 0, zIndex: 130, background: 'rgba(26,23,20,.45)' },
  drawer: { position: 'absolute', top: 0, right: 0, bottom: 0, width: 'min(480px, 100vw)', background: 'var(--bento-bg)', display: 'flex', flexDirection: 'column', outline: 'none', fontFamily: 'var(--font-bento)', color: 'var(--bento-ink)' },
  bar: { display: 'flex', justifyContent: 'space-between', gap: 8, padding: 'calc(env(safe-area-inset-top, 0px) + 12px) 16px 8px', flexShrink: 0 },
  barBtn: { display: 'inline-flex', alignItems: 'center', gap: 4, minHeight: 44, padding: '0 14px', border: 'none', borderRadius: 12, background: 'var(--bento-card)', cursor: 'pointer', font: '700 14px/1 var(--font-bento)', color: 'var(--bento-ink)' },
  scroll: { flex: 1, minHeight: 0, overflowY: 'auto', padding: '6px 18px calc(env(safe-area-inset-bottom, 0px) + 32px)' },
}
