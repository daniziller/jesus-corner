// PrimeirosPassos.jsx — a lista "Primeiros passos" do Hoje: cinco tarefas
// curtas com barra de progresso. Cada linha leva à tela onde a tarefa se
// faz; a lista some quando a pessoa fecha ou termina tudo.
import AppIcon from '../../icons/AppIcon'
import { t } from '../../i18n'
import { CHECKLIST_ITEMS, checklistDoneCount, checklistComplete } from '../../tutorial/tutorialMath'

const FONT = 'var(--font-bento)'

export default function PrimeirosPassos({ tutorial, lang, onItem, onHide }) {
  const L = (k, vars) => t(`tutorialTx.${k}`, vars, lang)
  const done = checklistDoneCount(tutorial)
  const total = CHECKLIST_ITEMS.length
  const complete = checklistComplete(tutorial)
  return (
    <section style={s.card} data-tour="first-steps" aria-label={L('stepsTitle')}>
      <div style={s.head}>
        <p style={s.label}>{L('stepsTitle')}</p>
        <p style={s.count}>{L('stepsCount', { done, total })}</p>
        <button type="button" style={s.close} onClick={onHide} aria-label={L('stepsHide')}>
          <AppIcon name="X" size={15} strokeWidth={2.2} color="var(--bento-t3)" />
        </button>
      </div>
      <div style={s.track}><div style={{ ...s.fill, width: `${(done / total) * 100}%` }} /></div>
      {complete ? (
        <div style={s.doneBox}>
          <p style={s.doneTitle}>{L('stepsAllDone')}</p>
          <p style={s.doneSub}>{L('stepsAllDoneSub')}</p>
          <button type="button" style={s.doneBtn} onClick={onHide}>{L('stepsClose')}</button>
        </div>
      ) : (
        <ul style={s.list}>
          {CHECKLIST_ITEMS.map(id => {
            const ok = !!tutorial.checklist[id]
            return (
              <li key={id}>
                <button type="button" style={s.row} onClick={() => onItem(id)} aria-label={`${L(`item_${id}`)}${ok ? ` — ${L('stepsDone')}` : ''}`}>
                  <span style={{ ...s.check, ...(ok ? s.checkOn : s.checkOff) }} aria-hidden="true">
                    {ok && <AppIcon name="Check" size={12} strokeWidth={3.2} color="#fff" />}
                  </span>
                  <span style={s.text}>
                    <span style={{ ...s.title, ...(ok ? s.titleDone : null) }}>{L(`item_${id}`)}</span>
                    {!ok && <span style={s.sub}>{L(`item_${id}_sub`)}</span>}
                  </span>
                  {!ok && <AppIcon name="ChevronRight" size={16} strokeWidth={2} color="var(--bento-t4)" />}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

const s = {
  card: { borderRadius: 26, background: 'var(--bento-card)', padding: '18px 18px 10px', fontFamily: FONT },
  head: { display: 'flex', alignItems: 'center', gap: 10, margin: '0 0 12px' },
  label: { flex: 1, fontSize: 10.5, fontWeight: 800, lineHeight: 1, letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--bento-accent)', margin: 0 },
  count: { fontSize: 12, fontWeight: 700, color: 'var(--bento-t3)', margin: 0 },
  close: { width: 44, height: 44, margin: '-12px -12px -12px -4px', border: 'none', background: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
  track: { height: 6, borderRadius: 99, background: 'var(--bento-line)', overflow: 'hidden', margin: '0 0 6px' },
  fill: { height: '100%', borderRadius: 99, background: 'var(--bento-accent)', transition: 'width .3s' },
  list: { listStyle: 'none', margin: 0, padding: 0 },
  row: { width: '100%', minHeight: 52, display: 'flex', alignItems: 'center', gap: 12, border: 'none', background: 'none', padding: '8px 0', cursor: 'pointer', textAlign: 'left', fontFamily: FONT },
  check: { width: 22, height: 22, borderRadius: 99, flex: 'none', boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  checkOff: { border: '2px solid var(--bento-divider)' },
  checkOn: { background: 'var(--bento-accent)' },
  text: { flex: 1, minWidth: 0 },
  title: { display: 'block', fontSize: 14.5, fontWeight: 700, lineHeight: 1.25, color: 'var(--bento-ink)' },
  titleDone: { color: 'var(--bento-t3)', textDecoration: 'line-through', fontWeight: 600 },
  sub: { display: 'block', fontSize: 12, fontWeight: 500, lineHeight: 1.35, color: 'var(--bento-t3)', marginTop: 2 },
  doneBox: { padding: '8px 0 10px' },
  doneTitle: { fontSize: 17, fontWeight: 800, lineHeight: 1.2, letterSpacing: '-.4px', color: 'var(--bento-ink)', margin: '0 0 4px' },
  doneSub: { fontSize: 13, fontWeight: 500, lineHeight: 1.45, color: 'var(--bento-t3)', margin: '0 0 12px' },
  doneBtn: { border: 'none', background: 'var(--bento-ink)', borderRadius: 14, padding: '0 18px', minHeight: 44, cursor: 'pointer', fontFamily: FONT, fontSize: 14, fontWeight: 800, color: '#fff' },
}
