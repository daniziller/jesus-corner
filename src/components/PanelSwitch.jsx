// PanelSwitch.jsx — a troca entre os dois painéis, Admin e Marketing. Só a
// conta da superadmin tem os dois; quem só tem o de Marketing (a agência)
// não vê a troca. O que cada conta pode abrir quem decide é o servidor
// (api/_lib/adminAuth.js).
import { t } from '../i18n'

const PANELS = ['admin', 'marketing']

export default function PanelSwitch({ current, lang, onChange, style }) {
  const L = k => t(`admin.panels.${k}`, undefined, lang)
  return (
    <div role="group" aria-label={L('label')} style={{ ...s.track, ...style }}>
      {PANELS.map(id => (
        <button key={id} type="button" data-painel-troca={id} aria-pressed={id === current} style={{ ...s.item, ...(id === current ? s.on : null) }} onClick={() => { if (id !== current) onChange(id) }}>
          {L(id)}
        </button>
      ))}
    </div>
  )
}

const s = {
  track: { display: 'flex', gap: 4, padding: 4, borderRadius: 14, background: 'rgba(0,0,0,.05)', boxSizing: 'border-box' },
  item: { flex: 1, minHeight: 40, padding: '0 14px', border: 'none', borderRadius: 11, background: 'none', font: '700 13.5px/1 var(--font-bento)', color: 'var(--bento-t2)', cursor: 'pointer' },
  on: { background: 'var(--bento-card)', color: 'var(--bento-ink)' },
}
