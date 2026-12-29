// AplicacoesScreen.jsx — a tela do tipo Aplicações (handoff-biblioteca-55
// §5): as frases do dia, cada uma num cartão preto, em grupos por mês. Tocar numa frase abre a
// reflexão daquele dia. Só lista e abre; as contas moram em
// src/biblioteca/tiposMath.js.
import { useMemo } from 'react'
import { applicationsSummary, applicationList, applicationCard, groupByMonth, pageOf, emptyApplications } from '../biblioteca/tiposMath'
import { bibliotecaText } from '../biblioteca/bibliotecaMath'
import { usePaginas } from '../biblioteca/usePaginas'
import { useSegurar } from '../biblioteca/useSegurar'
import CabecalhoDoPasso from '../components/passos/CabecalhoDoPasso'
import RotuloDeGrupo from '../components/biblioteca/RotuloDeGrupo'
import CartaoDeAplicacao from '../components/biblioteca/CartaoDeAplicacao'
import { BotaoDaLupa, ListaDoTipo, EstadoDoTipo, tipoStyles as t } from '../components/biblioteca/TelaDeTipo'

export default function AplicacoesScreen({ lang, status, items, onBack, onOpenSearch, onOpenItem, onMenu }) {
  const list = useMemo(() => applicationList(items), [items])
  const [pages, sentinelRef] = usePaginas()
  const { visible, hasMore } = pageOf(list, pages)
  const { holdProps, wasHeld } = useSegurar(onMenu)

  return (
    <div style={t.screen}>
      <CabecalhoDoPasso title={bibliotecaText(lang, 'type_aplicacao')} subtitle={status === 'ready' ? applicationsSummary(items, lang) : ''} onBack={onBack} clock={<BotaoDaLupa onClick={onOpenSearch} />} />
      <ListaDoTipo>
        {status !== 'ready' ? <EstadoDoTipo status={status} /> : (
          <>
            {list.length === 0 && <div style={t.empty}><p style={t.emptyText}>{emptyApplications(lang)}</p></div>}
            {groupByMonth(visible, lang).map(group => (
              <section key={group.key} style={t.group} aria-label={group.label}>
                <RotuloDeGrupo>{group.label}</RotuloDeGrupo>
                {group.items.map(item => (
                  <CartaoDeAplicacao key={item.key} card={applicationCard(item, { lang })} hold={holdProps(item)} onOpen={() => { if (!wasHeld()) onOpenItem(item) }} />
                ))}
              </section>
            ))}
            {hasMore && <div ref={sentinelRef} style={t.sentinel} aria-hidden="true" />}
          </>
        )}
      </ListaDoTipo>
    </div>
  )
}
