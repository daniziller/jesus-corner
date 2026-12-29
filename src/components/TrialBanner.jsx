// Faixa do teste grátis no topo do Hoje (pedido de 2026-12-09): quantos
// dias faltam do Premium grátis, quando termina e um botão para assinar.
// No último dia o título muda ("último dia") — é o aviso prometido na tela
// do onboarding ("o app avisa que o teste está terminando"). Só aparece
// para quem está no teste (session.trial); quem paga nunca vê.
import { t } from '../i18n'
import AppIcon from '../icons/AppIcon'
import { trialTextKey } from '../billing/trialStore'

const FONT = 'var(--font-bento)'

export default function TrialBanner({ trial, lang, onSubscribe }) {
  if (!trial) return null
  const T = (k, vars) => t(trialTextKey(k), vars, lang)
  const last = trial.daysLeft <= 1
  const date = new Date(trial.endsAt).toLocaleDateString(lang === 'en' ? 'en-US' : 'pt-BR', { day: 'numeric', month: 'long' })
  return (
    <div style={{ ...s.wrap, ...(last ? s.wrapLast : null) }} role="status">
      <span style={s.icon} aria-hidden="true"><AppIcon name="Crown" size={17} strokeWidth={2.2} color="var(--bento-ink)" /></span>
      <div style={s.text}>
        <p style={s.kicker}>{T('bannerKicker')}</p>
        <p style={s.title}>{last ? T('bannerTitleLast') : T('bannerTitle', { n: trial.daysLeft })}</p>
        <p style={s.sub}>{T('bannerSub', { date })}</p>
      </div>
      <button type="button" style={s.btn} onClick={onSubscribe}>{t('trial.bannerBtn', undefined, lang)}</button>
    </div>
  )
}

const s = {
  wrap: { display: 'flex', alignItems: 'center', gap: 12, borderRadius: 20, background: 'var(--bento-ink)', padding: '12px 12px 12px 14px' },
  wrapLast: { boxShadow: '0 0 0 2px var(--bento-accent)' },
  icon: { width: 34, height: 34, borderRadius: 11, background: 'var(--bento-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' },
  text: { flex: 1, minWidth: 0 },
  kicker: { fontFamily: FONT, fontSize: 10, fontWeight: 800, lineHeight: 1, letterSpacing: '.13em', textTransform: 'uppercase', color: 'var(--bento-accent)', margin: '0 0 5px' },
  title: { fontFamily: FONT, fontSize: 15, fontWeight: 800, lineHeight: 1.15, letterSpacing: '-.3px', color: '#fff', margin: '0 0 3px' },
  sub: { fontFamily: FONT, fontSize: 12, fontWeight: 600, lineHeight: 1.35, color: 'rgba(255,255,255,.6)', margin: 0, textWrap: 'pretty' },
  btn: { flex: 'none', height: 36, borderRadius: 12, border: 'none', background: '#fff', padding: '0 14px', fontFamily: FONT, fontSize: 13, fontWeight: 800, color: 'var(--bento-ink)', cursor: 'pointer' },
}
