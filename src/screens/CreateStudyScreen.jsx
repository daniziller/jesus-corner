// CreateStudyScreen.jsx — "Criar estudo" (quadro 22a), fluxo ANTIGO
// (theme_plans). Hoje só se chega aqui pelo painel do moderador
// (GroupAdminScreen.jsx); o estudo pessoal com IA é a tela nova,
// CreateAiStudyScreen.jsx (35d).
//
// Só dois formatos, os dois montados aqui mesmo, sem IA: Livro (capítulo a
// capítulo, buildBookPlan) e "Para o grupo". Os formatos Temático e
// Referências cruzadas saíram desta tela (item N8): o servidor exige o
// número de dias e esta tela nunca mandou, então os dois sempre davam erro.
// A tela nova já oferece os dois, com a duração. Sem formato com assunto,
// o campo de texto livre e as sugestões também saíram.
//
// "Para o grupo" (22a → 22d) só aparece pra quem modera algum grupo (mesmo
// gate/simplificação de "Administração do grupo" em GroupAdminScreen.jsx:
// trata "o grupo que modero" como singular). Único exemplo do mockup de
// plano de grupo é formato Livro (ver src/groups/groupBookPlan.js) — então
// usa o mesmo seletor de livro do formato Livro.
import { useState } from 'react'
import { t } from '../i18n'
import AppIcon from '../icons/AppIcon'
import { buildBookPlan, allBooksFlat } from '../themePlans/bookPlan'
import { buildGroupPlan } from '../groups/groupBookPlan'

const FONT = 'var(--font-bento)'
const FORMATS = [
  { id: 'book', labelKey: 'formatBookLabel', subKey: 'formatBookSub' },
  { id: 'group', labelKey: 'formatGroupLabel', subKey: 'formatGroupSub' },
]

export default function CreateStudyScreen({ session, onBack, onGenerated }) {
  const lang = session.lang
  const L = (k, vars) => t(`createStudy.${k}`, vars, lang)

  const moderatedGroup = session.myGroups?.find(g => g.myRole === 'moderator')

  const [format, setFormat] = useState('book')
  const [selectedBook, setSelectedBook] = useState(null)
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState('')

  const books = allBooksFlat(lang)
  const canSubmit = !!selectedBook

  async function handleSubmit() {
    if (!canSubmit || generating) return
    setGenerating(true)
    setError('')
    try {
      if (format === 'group') {
        onGenerated?.({ ...buildGroupPlan(selectedBook, lang), format, groupId: moderatedGroup.groupId, groupName: moderatedGroup.name })
      } else {
        onGenerated?.(buildBookPlan(selectedBook, lang))
      }
    } catch (err) {
      console.error('Failed to build study', err)
      setError(L('errorGeneric'))
    } finally {
      setGenerating(false)
    }
  }

  return (
    <div style={s.screen}>
      <div style={s.header}>
        <button style={s.backBtn} onClick={onBack} aria-label={t('a11y.goBack', undefined, lang)} data-voltar="">
          <AppIcon name="ChevronLeft" size={16} strokeWidth={2} color="var(--bento-ink)" />
        </button>
        <div>
          <p style={s.headerTitle}>{L('pageTitle')}</p>
          <p style={s.headerSub}>{L('pageSub')}</p>
        </div>
      </div>

      <div style={s.body}>
        <div style={s.bookPickerCard}>
          <div style={s.darkLabelRowLight}>
            <p style={s.bookPickerLabel}>{L('bookPickerLabel')}</p>
            {selectedBook && <span style={s.bookPickerSelected}>{books.find(b => b.canonicalName === selectedBook)?.displayName}</span>}
          </div>
          <div style={s.bookList}>
            {books.map(b => (
              <button
                key={`${b.block.id}:${b.canonicalName}`}
                style={{ ...s.bookRow, ...(selectedBook === b.canonicalName ? s.bookRowOn : {}) }}
                onClick={() => setSelectedBook(b.canonicalName)}
              >
                {b.displayName}
              </button>
            ))}
          </div>
        </div>

        <div style={s.card}>
          <p style={s.cardLabel}>{L('formatLabel')}</p>
          <div style={s.formatGrid}>
            {FORMATS.map(f => {
              // "Para o grupo" (quadro 22a: "só admin") só aparece pra quem
              // modera algum grupo — quem não modera nenhum não vê nem a
              // opção, em vez de ver e descobrir depois que não pode usar.
              if (f.id === 'group' && !moderatedGroup) return null
              const on = format === f.id
              return (
                <button key={f.id} style={{ ...s.formatCell, ...(on ? s.formatCellOn : {}) }} onClick={() => setFormat(f.id)}>
                  <span style={{ ...s.formatCellLabel, color: on ? '#fff' : 'var(--bento-ink)' }}>{L(f.labelKey)}</span>
                  <span style={{ ...s.formatCellSub, color: on ? 'rgba(255,255,255,.5)' : 'var(--bento-t4)' }}>{L(f.subKey)}</span>
                </button>
              )
            })}
          </div>
        </div>

        <div style={s.sandCard}>
          <p style={s.sandText}>{L('replaceNote')}</p>
        </div>
        {error && <p style={s.errorText}>{error}</p>}
      </div>

      <div style={s.footer}>
        <button style={{ ...s.submitBtn, opacity: canSubmit && !generating ? 1 : .5 }} onClick={handleSubmit} disabled={!canSubmit || generating}>
          <span style={s.submitBtnText}>{generating ? L('generatingBtn') : L('submitBtn')}</span>
          {!generating && <span style={s.submitBtnArrow}><AppIcon name="ArrowRight" size={16} strokeWidth={2.4} style={{ verticalAlign: '-3px' }} /></span>}
        </button>
      </div>
    </div>
  )
}

const s = {
  screen: { height: '100%', display: 'flex', flexDirection: 'column', background: 'var(--bento-bg)' },
  header: { flexShrink: 0, display: 'flex', alignItems: 'center', gap: 12, padding: '20px 20px 14px' },
  backBtn: { width: 44, height: 44, flexShrink: 0, borderRadius: 14, border: 'none', background: 'var(--bento-card)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
  headerTitle: { fontFamily: FONT, fontSize: 15, fontWeight: 800, letterSpacing: '-.4px', color: 'var(--bento-ink)', margin: 0 },
  headerSub: { fontFamily: FONT, fontSize: 11, fontWeight: 500, color: 'var(--bento-t3)', margin: '3px 0 0' },
  body: { flex: 1, overflowY: 'auto', WebkitOverflowScrolling: 'touch', padding: '0 20px', display: 'flex', flexDirection: 'column', gap: 10 },

  bookPickerCard: { borderRadius: 24, background: 'var(--bento-card)', padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 320 },
  darkLabelRowLight: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' },
  bookPickerLabel: { fontFamily: FONT, fontSize: 10.5, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--bento-t4)', margin: 0 },
  bookPickerSelected: { fontFamily: FONT, fontSize: 12, fontWeight: 800, color: 'var(--bento-accent)' },
  bookList: { overflowY: 'auto', display: 'flex', flexDirection: 'column' },
  bookRow: { textAlign: 'left', border: 'none', background: 'none', padding: '10px 4px', fontFamily: FONT, fontSize: 14, fontWeight: 600, color: 'var(--bento-ink)', cursor: 'pointer', borderBottom: '1px solid var(--bento-line)' },
  bookRowOn: { color: 'var(--bento-accent)', fontWeight: 800 },

  card: { borderRadius: 24, background: 'var(--bento-card)', padding: '16px 20px' },
  cardLabel: { fontFamily: FONT, fontSize: 10.5, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--bento-t4)', margin: '0 0 12px' },

  formatGrid: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 7 },
  formatCell: { borderRadius: 16, background: 'var(--bento-line)', border: 'none', padding: '10px 14px', textAlign: 'left', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 3 },
  formatCellOn: { background: 'var(--bento-ink)' },
  formatCellLabel: { fontFamily: FONT, fontSize: 13, fontWeight: 800, lineHeight: 1.2 },
  formatCellSub: { fontFamily: FONT, fontSize: 10.5, fontWeight: 500, lineHeight: 1.3 },

  sandCard: { borderRadius: 20, background: 'var(--bento-sand)', padding: '14px 18px' },
  sandText: { fontFamily: FONT, fontSize: 12.5, fontWeight: 600, lineHeight: 1.4, color: 'var(--bento-sand-ink)', margin: 0 },
  errorText: { fontFamily: FONT, fontSize: 12, fontWeight: 600, color: 'var(--bento-accent)', margin: 0, textAlign: 'center' },

  footer: { flexShrink: 0, padding: '12px 20px calc(20px + var(--safe-bottom))' },
  submitBtn: { width: '100%', height: 54, borderRadius: 18, border: 'none', background: 'var(--bento-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9, cursor: 'pointer' },
  submitBtnText: { fontFamily: FONT, fontSize: 15, fontWeight: 800, color: 'var(--bento-ink)' },
  submitBtnArrow: { fontFamily: FONT, fontSize: 15, fontWeight: 700, color: 'var(--bento-ink)' },
}
