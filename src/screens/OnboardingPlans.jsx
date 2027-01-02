// OnboardingPlans.jsx — "Grátis e Premium", a parada do onboarding logo
// antes do resultado (pedido dela, 2026-11-18: o onboarding precisa deixar
// claro o que o app oferece). Até aqui a pessoa montou um plano com
// oração, leitura e reflexão e viu uma demonstração — sem saber que parte
// disso é paga. Esta tela diz, antes do cadastro: o que é grátis para
// sempre, o que o Premium acrescenta e quanto custa (R$29,90/mês ou R$299,90/ano
// no Brasil, US$7,99/mês ou US$79,99/ano no resto do mundo). No iPhone e no
// app do Google Play vale só o preço que a loja informa: sem ele, a tela não
// mostra valor e diz que o preço aparece antes de confirmar.
//
// A lista é a mesma da tela de assinatura (billing/planFeatures.js), pra
// as duas nunca prometerem coisas diferentes. Ninguém assina aqui: a conta
// ainda não existe; o botão só segue para o resultado.
//
// Teste grátis (pedido de 2026-12-09): a tela vira o convite para 3 dias de
// Premium sem cartão — uma linha do tempo do que acontece (hoje, dia 3,
// dia 4), o Premium e o grátis. "Começar 3 dias grátis" guarda a escolha
// (o teste começa quando a conta nasce, ver src/billing/trialStore.js);
// "Seguir no grátis" segue sem teste. No app de iPhone (trialOffered falso)
// fica a tela de antes, com um botão só.
import { useEffect, useState } from 'react'
import { t } from '../i18n'
import AppIcon from '../icons/AppIcon'
import { FREE_FEATURES, PREMIUM_FEATURES } from '../billing/planFeatures'
import { currencyForCountry } from '../billing/storeTiers'
import { priceTexts } from '../billing/storePriceMath'
import { useStoreContext } from '../billing/useStoreContext'
import { useStorePrices } from '../billing/useStorePrices'
import { apiUrl } from '../lib/apiUrl'
import { TRIAL_DAYS } from '../billing/trialMath'
import OnboardingStepBar from '../components/OnboardingStepBar'

const FONT = 'var(--font-bento)'

export default function OnboardingPlans({ lang, onContinue, onBack, trial = false, busy = false, stepBar = null }) {
  const L = (k, vars) => t(`onb.${k}`, vars, lang)
  const B = (k, vars) => t(`billing.${k}`, vars, lang)
  // Brasil paga em reais; o resto do mundo, em dólar. Até o país chegar,
  // o idioma decide.
  const [currency, setCurrency] = useState(() => currencyForCountry(null, lang))
  useEffect(() => {
    let cancelled = false
    fetch(apiUrl('/api/geo')).then(res => res.json()).then(({ country }) => {
      if (!cancelled && country) setCurrency(currencyForCountry(country, lang))
    }).catch(() => {})
    return () => { cancelled = true }
  }, [lang])
  const storeContext = useStoreContext()
  const { storePrices } = useStorePrices(storeContext)
  const price = priceTexts({ storeContext, storePrices, currency, lang })

  if (trial) {
    const timeline = [
      { icon: 'Crown', when: L('trialWhenToday'), text: L('trialStepToday') },
      { icon: 'Bell', when: L('trialWhenDay', { n: TRIAL_DAYS }), text: L('trialStepReminder') },
      { icon: 'Check', when: L('trialWhenDay', { n: TRIAL_DAYS + 1 }), text: L('trialStepDecide') },
    ]
    return (
      <div style={s.screen}>
        <div style={s.header}>
          <button type="button" style={s.backBtn} onClick={onBack} aria-label={L('back')} data-voltar="">
            <AppIcon name="ChevronLeft" size={16} strokeWidth={2} color="var(--bento-ink)" />
          </button>
        </div>
        <div style={s.body}>
          {stepBar && <OnboardingStepBar n={stepBar.n} total={stepBar.total} lang={lang} />}
          <p style={s.kicker}>{L('trialKicker')}</p>
          <p style={s.title}>{L('trialTitle', { n: TRIAL_DAYS })}</p>
          <p style={s.sub}>{L('trialSub')}</p>

          {/* O que acontece em cada dia — sem surpresa no fim. */}
          <section style={s.timeline} aria-label={L('trialTimelineLabel')}>
            {timeline.map((item, i) => (
              <div key={i} style={s.tlRow}>
                <div style={s.tlRail}>
                  <span style={i === 0 ? s.tlDotOn : s.tlDot} aria-hidden="true">
                    <AppIcon name={item.icon} size={13} strokeWidth={2.4} color={i === 0 ? 'var(--bento-ink)' : 'var(--bento-t3)'} />
                  </span>
                  {i < timeline.length - 1 && <span style={s.tlLine} aria-hidden="true" />}
                </div>
                <div style={s.tlText}>
                  <p style={s.tlWhen}>{item.when}</p>
                  <p style={s.tlBody}>{item.text}</p>
                </div>
              </div>
            ))}
          </section>

          <section style={s.premiumCard} aria-labelledby="plano-premium">
            <div style={s.cardTop}>
              <p style={s.premiumLabel} id="plano-premium">{L('trialPremiumLabel', { n: TRIAL_DAYS })}</p>
              <p style={s.trialFree}>{L('trialFreeTag')}</p>
            </div>
            <p style={s.premiumLead}>{L('plansPremiumLead')}</p>
            {PREMIUM_FEATURES.map(key => (
              <div key={key} style={s.row}>
                <span style={s.dotPremium} aria-hidden="true"><AppIcon name="Plus" size={11} strokeWidth={3} color="var(--bento-ink)" /></span>
                <p style={s.rowTextDark}>{B(`features.${key}`)}</p>
              </div>
            ))}
            <p style={s.trialAfter}>{price ? `${L('trialAfterPrice', { price: `${price.month}${B('perMonth')}` })} ${price.annualLine}` : L('trialAfterNoPrice')}</p>
          </section>

          <section style={s.freeCard} aria-labelledby="plano-gratis">
            <div style={s.cardTop}>
              <p style={s.freeLabel} id="plano-gratis">{L('trialFreeForever')}</p>
              <p style={s.freePrice}>{L('plansFreePrice')}</p>
            </div>
            {FREE_FEATURES.map(key => (
              <div key={key} style={s.row}>
                <span style={s.dotFree} aria-hidden="true"><AppIcon name="Check" size={11} strokeWidth={3} color="var(--bento-ink)" /></span>
                <p style={s.rowText}>{B(`features.${key}`)}</p>
              </div>
            ))}
          </section>
        </div>
        <div style={s.footer}>
          <button type="button" style={s.trialBtn} disabled={busy} onClick={() => onContinue(true)}>
            <AppIcon name="Gift" size={17} strokeWidth={2.3} color="var(--bento-ink)" />
            <span style={s.trialBtnText}>{L('trialBtn', { n: TRIAL_DAYS })}</span>
          </button>
          <p style={s.trialNote}>{L('trialNote')}</p>
          <button type="button" style={s.skipBtn} disabled={busy} onClick={() => onContinue(false)}>{L('trialSkip')}</button>
        </div>
      </div>
    )
  }

  return (
    <div style={s.screen}>
      <div style={s.header}>
        <button type="button" style={s.backBtn} onClick={onBack} aria-label={L('back')} data-voltar="">
          <AppIcon name="ChevronLeft" size={16} strokeWidth={2} color="var(--bento-ink)" />
        </button>
      </div>
      <div style={s.body}>
        {stepBar && <OnboardingStepBar n={stepBar.n} total={stepBar.total} lang={lang} />}
        <p style={s.kicker}>{L('plansKicker')}</p>
        <p style={s.title}>{L('plansTitle')}</p>
        <p style={s.sub}>{L('plansSub')}</p>

        <section style={s.freeCard} aria-labelledby="plano-gratis">
          <div style={s.cardTop}>
            <p style={s.freeLabel} id="plano-gratis">{L('plansFreeLabel')}</p>
            <p style={s.freePrice}>{L('plansFreePrice')}</p>
          </div>
          {FREE_FEATURES.map(key => (
            <div key={key} style={s.row}>
              <span style={s.dotFree} aria-hidden="true"><AppIcon name="Check" size={11} strokeWidth={3} color="var(--bento-ink)" /></span>
              <p style={s.rowText}>{B(`features.${key}`)}</p>
            </div>
          ))}
        </section>

        <section style={s.premiumCard} aria-labelledby="plano-premium">
          <div style={s.cardTop}>
            <p style={s.premiumLabel} id="plano-premium">{B('tiers.premiumFull')}</p>
            {price && <p style={s.premiumPrice}>{price.month}<span style={s.premiumUnit}>{B('perMonth')}</span></p>}
          </div>
          <p style={price ? s.premiumOr : s.premiumNoPrice}>{price ? price.annualLine : B('priceBeforeConfirm')}</p>
          <p style={s.premiumLead}>{L('plansPremiumLead')}</p>
          {PREMIUM_FEATURES.map(key => (
            <div key={key} style={s.row}>
              <span style={s.dotPremium} aria-hidden="true"><AppIcon name="Plus" size={11} strokeWidth={3} color="var(--bento-ink)" /></span>
              <p style={s.rowTextDark}>{B(`features.${key}`)}</p>
            </div>
          ))}
        </section>
        <p style={s.note}>{L('plansNote')}</p>
      </div>
      <div style={s.footer}>
        <button type="button" style={s.btn} disabled={busy} onClick={() => onContinue(false)}>
          <span style={s.btnText}>{L('plansBtn')}</span>
          <span style={s.btnArrow}><AppIcon name="ArrowRight" size={16} strokeWidth={2.4} style={{ verticalAlign: '-3px' }} /></span>
        </button>
      </div>
    </div>
  )
}

// Mesma casca das perguntas do onboarding (OnboardingFlow.jsx): fundo
// creme, voltar no alto, botão escuro no rodapé.
const s = {
  screen: { height: '100%', minHeight: '100%', background: 'var(--bento-bg)', display: 'flex', flexDirection: 'column', boxSizing: 'border-box', fontFamily: FONT },
  header: { flex: 'none', display: 'flex', alignItems: 'center', padding: '22px 22px 0' },
  backBtn: { width: 44, height: 44, borderRadius: 14, background: 'var(--bento-card)', border: 'none', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
  body: { flex: 1, minHeight: 0, overflowY: 'auto', padding: '24px 22px 0', display: 'flex', flexDirection: 'column', gap: 10, boxSizing: 'border-box' },
  kicker: { fontFamily: FONT, fontSize: 10.5, fontWeight: 800, lineHeight: 1, letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--bento-accent)', margin: '0 0 4px' },
  title: { fontFamily: FONT, fontSize: 28, fontWeight: 800, lineHeight: 1.15, letterSpacing: '-1.2px', color: 'var(--bento-ink)', margin: 0, textWrap: 'pretty' },
  sub: { fontFamily: FONT, fontSize: 14, fontWeight: 500, lineHeight: 1.55, color: 'var(--bento-t3)', margin: '0 0 8px', textWrap: 'pretty' },

  cardTop: { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, margin: '0 0 8px' },
  freeCard: { flex: 'none', borderRadius: 22, background: 'var(--bento-card)', padding: '16px 18px 10px' },
  freeLabel: { fontFamily: FONT, fontSize: 10, fontWeight: 800, lineHeight: 1, letterSpacing: '.13em', textTransform: 'uppercase', color: 'var(--bento-t4)', margin: 0 },
  freePrice: { fontFamily: FONT, fontSize: 15, fontWeight: 800, lineHeight: 1, color: 'var(--bento-ink)', margin: 0 },
  premiumCard: { flex: 'none', borderRadius: 22, background: 'var(--bento-ink)', padding: '16px 18px 10px' },
  premiumLabel: { fontFamily: FONT, fontSize: 10, fontWeight: 800, lineHeight: 1, letterSpacing: '.13em', textTransform: 'uppercase', color: 'var(--bento-accent)', margin: 0 },
  premiumPrice: { fontFamily: FONT, fontSize: 22, fontWeight: 900, lineHeight: 1, letterSpacing: '-.6px', color: '#fff', margin: 0, display: 'flex', alignItems: 'baseline', gap: 2 },
  premiumUnit: { fontSize: 11.5, fontWeight: 700, color: 'rgba(255,255,255,.5)' },
  premiumNoPrice: { fontFamily: FONT, fontSize: 12, fontWeight: 600, lineHeight: 1.4, color: 'rgba(255,255,255,.6)', margin: '0 0 10px' },
  premiumOr: { fontFamily: FONT, fontSize: 12, fontWeight: 700, lineHeight: 1.3, color: 'var(--bento-accent)', margin: '-2px 0 10px', textAlign: 'right' },
  premiumLead: { fontFamily: FONT, fontSize: 12, fontWeight: 600, lineHeight: 1.4, color: 'rgba(255,255,255,.55)', margin: '0 0 4px' },

  row: { display: 'flex', alignItems: 'flex-start', gap: 11, padding: '7px 0' },
  dotFree: { width: 20, height: 20, borderRadius: 7, background: 'var(--bento-line)', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' },
  dotPremium: { width: 20, height: 20, borderRadius: 7, background: 'var(--bento-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' },
  rowText: { flex: 1, fontFamily: FONT, fontSize: 13.5, fontWeight: 600, lineHeight: 1.35, color: 'var(--bento-ink)', margin: '1px 0 0' },
  rowTextDark: { flex: 1, fontFamily: FONT, fontSize: 13.5, fontWeight: 600, lineHeight: 1.35, color: 'rgba(255,255,255,.85)', margin: '1px 0 0' },
  note: { fontFamily: FONT, fontSize: 12, fontWeight: 500, lineHeight: 1.5, color: 'var(--bento-t3)', margin: '2px 2px 0', textAlign: 'center' },

  footer: { flex: 'none', padding: '16px 22px calc(30px + var(--safe-bottom))' },
  btn: { width: '100%', height: 54, borderRadius: 18, border: 'none', background: 'var(--bento-ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9, cursor: 'pointer', padding: 0 },
  btnText: { fontFamily: FONT, fontSize: 15.5, fontWeight: 800, lineHeight: 1, color: '#fff' },
  btnArrow: { fontFamily: FONT, fontSize: 15, fontWeight: 700, lineHeight: 1, color: 'var(--bento-accent)' },

  // Teste grátis
  timeline: { flex: 'none', borderRadius: 22, background: 'var(--bento-card)', padding: '16px 18px 6px', display: 'flex', flexDirection: 'column' },
  tlRow: { display: 'flex', gap: 12, alignItems: 'stretch' },
  tlRail: { display: 'flex', flexDirection: 'column', alignItems: 'center', flex: 'none', width: 26 },
  tlDot: { width: 26, height: 26, borderRadius: 9, background: 'var(--bento-line)', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' },
  tlDotOn: { width: 26, height: 26, borderRadius: 9, background: 'var(--bento-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' },
  tlLine: { flex: 1, width: 2, minHeight: 10, background: 'var(--bento-line)', margin: '3px 0' },
  tlText: { flex: 1, minWidth: 0, padding: '3px 0 14px' },
  tlWhen: { fontFamily: FONT, fontSize: 10.5, fontWeight: 800, lineHeight: 1, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--bento-ink)', margin: '0 0 5px' },
  tlBody: { fontFamily: FONT, fontSize: 13.5, fontWeight: 600, lineHeight: 1.4, color: 'var(--bento-t2, var(--bento-ink))', margin: 0, textWrap: 'pretty' },
  trialFree: { fontFamily: FONT, fontSize: 11, fontWeight: 900, lineHeight: 1, letterSpacing: '.06em', textTransform: 'uppercase', color: 'var(--bento-ink)', background: 'var(--bento-accent)', borderRadius: 8, padding: '6px 8px', margin: 0 },
  trialAfter: { fontFamily: FONT, fontSize: 12, fontWeight: 600, lineHeight: 1.45, color: 'rgba(255,255,255,.55)', margin: '8px 0 6px', paddingTop: 10, borderTop: '1px solid rgba(255,255,255,.12)' },
  trialBtn: { width: '100%', height: 56, borderRadius: 18, border: 'none', background: 'var(--bento-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9, cursor: 'pointer', padding: 0, boxShadow: '0 8px 22px rgba(26,23,20,.16)' },
  trialBtnText: { fontFamily: FONT, fontSize: 16, fontWeight: 900, lineHeight: 1, letterSpacing: '-.2px', color: 'var(--bento-ink)' },
  trialNote: { fontFamily: FONT, fontSize: 12, fontWeight: 600, lineHeight: 1.4, color: 'var(--bento-t3)', margin: '10px 0 2px', textAlign: 'center' },
  skipBtn: { display: 'block', width: '100%', minHeight: 44, border: 'none', background: 'none', fontFamily: FONT, fontSize: 14, fontWeight: 800, color: 'var(--bento-ink)', cursor: 'pointer', textDecoration: 'underline', textUnderlineOffset: 3, padding: 0 },
}
