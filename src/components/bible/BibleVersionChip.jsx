// BibleVersionChip.jsx — o seletor de versão do cabeçalho da aba Bíblia
// (pacote 39, regra 3: "vale para toda a aba, por isso mora no
// cabeçalho"). A pílula tem a cara de handoff-biblia-52 (B1/B2/B3: 38px,
// raio 13, só a sigla; com comparação, as duas siglas: "NVT · NLT").
//
// A folha separa as versões por idioma do texto — o do app primeiro, mas
// qualquer uma pode ser escolhida. Embaixo, "Comparar com": uma segunda
// versão, de qualquer idioma, que aparece embaixo de cada parágrafo da
// primeira (ver BibleTextPanel em ReadingBlockView.jsx).
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { BIBLE_VERSIONS, BIBLE_LANGUAGE_NAMES, findBibleVersion, defaultBibleVersion, bibleLanguagesFor } from '../../data/bibleVersions'
import { setSelectedVersionId, setCompareVersionId } from '../../bible-text/bibleVersionSelection'
import { versionChipLabel } from '../../bible-text/versionChoice'
import AppIcon from '../../icons/AppIcon'
import { t } from '../../i18n'

export default function BibleVersionChip({ lang, versionId, compareId = null, onChange, onChangeCompare }) {
  const [open, setOpen] = useState(false)
  const L = key => t(`bibleVersionsTx.${key}`, undefined, lang)
  const current = findBibleVersion(versionId) ?? defaultBibleVersion(lang)
  const compare = compareId && compareId !== current?.id ? findBibleVersion(compareId) : null

  function choose(id) {
    setSelectedVersionId(lang, id)
    onChange?.(id)
    if (compare && compare.id === id) onChangeCompare?.(null)
  }
  function chooseCompare(id) {
    setCompareVersionId(lang, id)
    onChangeCompare?.(id)
  }

  const row = (v, selected, onPick, sub = null) => (
    <button key={v.id} type="button" role="radio" aria-checked={selected} style={s.row} onClick={onPick}>
      <span style={s.rowText}>
        <span style={s.rowLabel}>{v.label}</span>
        {sub && <span style={s.rowSub}>{sub}</span>}
      </span>
      {selected && <AppIcon name="Check" size={16} strokeWidth={2.6} color="var(--bento-accent)" />}
    </button>
  )

  return (
    <>
      <button
        type="button" className="biblia-alvo" style={s.chip} onClick={() => setOpen(true)}
        aria-label={t('bibleVersionsTx.chipAria', { label: versionChipLabel(current, compare) }, lang)}
      >
        {versionChipLabel(current, compare)}
      </button>
      {open && createPortal(
        <div className="folha-veu" style={s.backdrop} onClick={() => setOpen(false)}>
          <div className="folha-painel" style={s.sheet} role="dialog" aria-label={L('title')} onClick={e => e.stopPropagation()}>
            <div style={s.handleWrap}><div className="folha-alca" style={s.handle} /></div>
            <p style={s.title}>{L('title')}</p>
            {bibleLanguagesFor(lang).map(code => (
              <div key={code} role="radiogroup" aria-label={BIBLE_LANGUAGE_NAMES[code]}>
                <p style={s.section}>{BIBLE_LANGUAGE_NAMES[code]}</p>
                {BIBLE_VERSIONS[code].map(v => row(v, v.id === current?.id, () => choose(v.id)))}
              </div>
            ))}
            <div role="radiogroup" aria-label={L('compareTitle')}>
              <p style={s.section}>{L('compareTitle')}</p>
              <p style={s.hint}>{L('compareHint')}</p>
              <button type="button" role="radio" aria-checked={!compare} style={s.row} onClick={() => chooseCompare(null)}>
                <span style={s.rowLabel}>{L('compareNone')}</span>
                {!compare && <AppIcon name="Check" size={16} strokeWidth={2.6} color="var(--bento-accent)" />}
              </button>
              {bibleLanguagesFor(lang).flatMap(code => BIBLE_VERSIONS[code]).filter(v => v.id !== current?.id).map(v => row(v, v.id === compare?.id, () => chooseCompare(v.id), BIBLE_LANGUAGE_NAMES[v.lang]))}
            </div>
            <button type="button" style={s.done} onClick={() => setOpen(false)}>{L('done')}</button>
          </div>
        </div>,
        document.body,
      )}
    </>
  )
}

const FONT = 'var(--font-bento)'
const s = {
  chip: { flexShrink: 0, height: 38, display: 'flex', alignItems: 'center', border: 'none', background: 'var(--bento-card)', borderRadius: 13, padding: '0 13px', cursor: 'pointer', fontFamily: FONT, fontSize: 12, fontWeight: 800, lineHeight: 1, color: 'var(--bento-ink)', whiteSpace: 'nowrap' },
  backdrop: { position: 'fixed', inset: 0, zIndex: 160, background: 'rgba(26,23,20,.45)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' },
  sheet: { width: '100%', maxWidth: 'var(--max-width)', maxHeight: '88vh', overflowY: 'auto', background: 'var(--bento-bg)', borderRadius: '28px 28px 0 0', padding: '0 18px calc(18px + var(--safe-bottom))', boxSizing: 'border-box' },
  handleWrap: { display: 'flex', justifyContent: 'center', padding: '14px 0' },
  handle: { width: 44, height: 5, borderRadius: 99, background: 'var(--bento-t6)' },
  title: { margin: '0 4px 6px', fontFamily: FONT, fontSize: 17, fontWeight: 800, color: 'var(--bento-ink)' },
  section: { margin: '16px 4px 2px', fontFamily: FONT, fontSize: 11, fontWeight: 800, letterSpacing: '.06em', textTransform: 'uppercase', color: 'var(--bento-t3)' },
  hint: { margin: '0 4px 4px', fontFamily: FONT, fontSize: 12, fontWeight: 600, lineHeight: 1.4, color: 'var(--bento-t3)' },
  row: { width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 52, border: 'none', background: 'none', padding: '6px 4px', cursor: 'pointer', textAlign: 'left' },
  rowText: { display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 },
  rowLabel: { fontFamily: FONT, fontSize: 14, fontWeight: 700, color: 'var(--bento-ink)' },
  rowSub: { fontFamily: FONT, fontSize: 12, fontWeight: 600, color: 'var(--bento-t3)' },
  done: { width: '100%', height: 48, marginTop: 14, border: 'none', borderRadius: 14, background: 'var(--bento-ink)', color: 'var(--bento-bg)', fontFamily: FONT, fontSize: 14, fontWeight: 800, cursor: 'pointer' },
}
