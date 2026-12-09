// NovaParadaScreen.jsx — o parabéns da Trilha na montanha: a pessoa chegou
// a uma parada nova. Tela cheia preta, no mesmo lugar e no mesmo momento
// dos outros parabéns (App.jsx decide quando): o anel cheio com a
// montanha, o nome da parada e o que ela fez desde a partida.
import MontanhaTrilha from '../components/gamificacao/MontanhaTrilha'
import { arrivedTitle, chaptersText, minutesText } from '../gamification/trilhaText'
import { TRILHA_LEVELS } from '../data/trilha'
import { monthName } from '../gamification/format'
import { t, currentLanguage } from '../i18n'

const FONT = 'var(--font-bento)'

// `celebration` = { kind: 'trilha', level }; `data.trilha` = computeTrilha.
export default function NovaParadaScreen({ celebration, data, onContinue, onOpenTrilha }) {
  const lang = currentLanguage()
  const T = (k, vars) => t(`trilhaTx.${k}`, vars, lang)
  const level = celebration.level
  const trilha = data?.trilha ?? null
  const totals = trilha?.totals ?? { chapters: 0, minutes: 0 }
  const month = trilha?.startedAt ? monthName(new Date(trilha.startedAt), lang) : ''
  const phrase = T(level >= TRILHA_LEVELS ? 'arrivedPhraseEnd' : 'arrivedPhrase', {
    month, chapters: chaptersText(totals.chapters, lang), minutes: minutesText(totals.minutes, lang),
  })

  return (
    <div style={s.screen}>
      <div style={s.content}>
        <div style={s.ringWrap}>
          <div style={s.glow} aria-hidden="true" />
          <MontanhaTrilha size={260} theme="dark" ringProgress={1} position={level - 1} arrive />
        </div>
        <p style={s.kicker}>{T('newStop', { n: level })}</p>
        <p style={s.name}>{arrivedTitle(level, lang)}</p>
        <p style={s.phrase}>{phrase}</p>
      </div>
      <div style={s.footer}>
        <button type="button" style={s.primary} onClick={onContinue}>{T('continueWalk')}</button>
        <button type="button" style={s.secondary} onClick={onOpenTrilha}>{T('seeChallenges')}</button>
      </div>
    </div>
  )
}

const s = {
  screen: { height: '100%', display: 'flex', flexDirection: 'column', background: 'var(--bento-ink)', padding: '56px 26px 26px', boxSizing: 'border-box', overflowY: 'auto' },
  content: { flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' },
  ringWrap: { position: 'relative', display: 'flex', justifyContent: 'center', margin: '12px 0 22px' },
  glow: { position: 'absolute', top: -60, left: '50%', width: 380, height: 380, marginLeft: -190, borderRadius: '50%', background: 'radial-gradient(circle, rgba(240,102,43,.38), transparent 68%)', pointerEvents: 'none' },
  kicker: { fontFamily: FONT, fontSize: 10, fontWeight: 800, letterSpacing: '.16em', textTransform: 'uppercase', color: 'var(--bento-accent)', margin: '0 0 10px' },
  name: { fontFamily: FONT, fontSize: 30, fontWeight: 800, letterSpacing: '-1.1px', lineHeight: 1.1, color: '#fff', margin: '0 0 12px' },
  phrase: { fontFamily: FONT, fontSize: 14, fontWeight: 500, lineHeight: 1.55, color: 'rgba(255,255,255,.65)', margin: 0, maxWidth: 310 },
  footer: { flex: 'none', display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 24 },
  primary: { height: 52, borderRadius: 17, border: 'none', background: 'var(--bento-accent)', fontFamily: FONT, fontSize: 15, fontWeight: 800, color: 'var(--bento-ink)', cursor: 'pointer' },
  secondary: { height: 48, borderRadius: 16, border: 'none', background: 'rgba(255,255,255,.08)', fontFamily: FONT, fontSize: 14, fontWeight: 700, color: '#fff', cursor: 'pointer' },
}
