// "Seus 3 dias de Premium terminaram" (pedido de 2026-12-09) — aparece uma
// vez, na primeira abertura depois que o teste grátis acaba, para quem não
// assinou. Diz o que fica (o grátis, a leitura, o progresso), o que o
// Premium mantém e quanto custa; a pessoa escolhe assinar ou continuar no
// grátis. Nenhuma das duas escolhas apaga nada.
//
// No app de iPhone o preço é o que a App Store informa (useStorePrices), e
// some enquanto ela não responde: a tabela do app não vale em toda moeda.
import { useEffect, useState } from 'react'
import { t } from '../i18n'
import AppIcon from '../icons/AppIcon'
import { PREMIUM_FEATURES } from '../billing/planFeatures'
import { annualFreeMonths, currencyForCountry } from '../billing/storeTiers'
import { planPrice } from '../billing/storePriceMath'
import { useStorePrices } from '../billing/useStorePrices'
import { trialTextKey } from '../billing/trialStore'
import { isIOSApp } from '../billing/subscriptionStore'
import { formatAmount } from '../billing/formatAmount'
import { apiUrl } from '../lib/apiUrl'

const FONT = 'var(--font-bento)'

export default function TrialEndedScreen({ lang, onSubscribe, onStayFree }) {
  const T = (k, vars) => t(`trial.${k}`, vars, lang)
  const B = (k, vars) => t(`billing.${k}`, vars, lang)
  const [currency, setCurrency] = useState(() => currencyForCountry(null, lang))
  const storeContext = isIOSApp() ? 'apple' : 'stripe'
  const { storePrices } = useStorePrices(storeContext)
  useEffect(() => {
    let cancelled = false
    fetch(apiUrl('/api/geo')).then(res => res.json()).then(({ country }) => {
      if (!cancelled && country) setCurrency(currencyForCountry(country, lang))
    }).catch(() => {})
    return () => { cancelled = true }
  }, [lang])
  const [month, year] = ['month', 'year'].map(interval => planPrice({ interval, storeContext, storePrices, currency }))
  const showPrice = storeContext !== 'apple' || (month.fromStore && year.fromStore)
  const price = formatAmount(month.cents, month.currency)
  const annualPrice = formatAmount(year.cents, year.currency)
  const freeMonths = annualFreeMonths(currency)
  const annualLine = t('onb.plansOrAnnual', { amount: annualPrice, free: B(freeMonths === 1 ? 'freeMonthsOne' : 'freeMonthsMany', { n: freeMonths }) }, lang)

  return (
    <div style={s.screen}>
      <div style={s.body}>
        <span style={s.badge} aria-hidden="true"><AppIcon name="Hourglass" size={22} strokeWidth={2.2} color="var(--bento-ink)" /></span>
        <p style={s.kicker}>{t(trialTextKey('endKicker'), undefined, lang)}</p>
        <p style={s.title}>{t(trialTextKey('endTitle'), undefined, lang)}</p>
        <p style={s.sub}>{T('endSub')}</p>

        <section style={s.card} aria-labelledby="mantem-premium">
          <div style={s.cardTop}>
            <p style={s.cardLabel} id="mantem-premium">{T('endKeepLabel')}</p>
            {showPrice && <p style={s.cardPrice}>{price}<span style={s.cardUnit}>{B('perMonth')}</span></p>}
          </div>
          {showPrice && <p style={s.cardOr}>{annualLine}</p>}
          {PREMIUM_FEATURES.map(key => (
            <div key={key} style={s.row}>
              <span style={s.dot} aria-hidden="true"><AppIcon name="Check" size={11} strokeWidth={3} color="var(--bento-ink)" /></span>
              <p style={s.rowText}>{B(`features.${key}`)}</p>
            </div>
          ))}
        </section>
      </div>
      <div style={s.footer}>
        <button type="button" style={s.primary} onClick={onSubscribe}>
          <AppIcon name="Crown" size={17} strokeWidth={2.3} color="var(--bento-ink)" />
          <span style={s.primaryText}>{T('endSubscribe')}</span>
        </button>
        <button type="button" style={s.secondary} onClick={onStayFree}>{T('endStayFree')}</button>
        <p style={s.note}>{T('endNote')}</p>
      </div>
    </div>
  )
}

const s = {
  screen: { position: 'fixed', inset: 0, zIndex: 60, background: 'var(--bento-bg)', display: 'flex', flexDirection: 'column', boxSizing: 'border-box', fontFamily: FONT, paddingTop: 'env(safe-area-inset-top, 0px)' },
  body: { flex: 1, minHeight: 0, overflowY: 'auto', padding: '40px 22px 0', display: 'flex', flexDirection: 'column', gap: 10, boxSizing: 'border-box', maxWidth: 520, width: '100%', margin: '0 auto' },
  badge: { flex: 'none', width: 48, height: 48, borderRadius: 16, background: 'var(--bento-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 0 10px' },
  kicker: { fontFamily: FONT, fontSize: 10.5, fontWeight: 800, lineHeight: 1, letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--bento-accent)', margin: '0 0 4px' },
  title: { fontFamily: FONT, fontSize: 28, fontWeight: 800, lineHeight: 1.15, letterSpacing: '-1.2px', color: 'var(--bento-ink)', margin: 0, textWrap: 'pretty' },
  sub: { fontFamily: FONT, fontSize: 14, fontWeight: 500, lineHeight: 1.55, color: 'var(--bento-t3)', margin: '0 0 8px', textWrap: 'pretty' },
  card: { flex: 'none', borderRadius: 22, background: 'var(--bento-ink)', padding: '16px 18px 10px' },
  cardTop: { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, margin: '0 0 8px' },
  cardLabel: { fontFamily: FONT, fontSize: 10, fontWeight: 800, lineHeight: 1, letterSpacing: '.13em', textTransform: 'uppercase', color: 'var(--bento-accent)', margin: 0 },
  cardPrice: { fontFamily: FONT, fontSize: 22, fontWeight: 900, lineHeight: 1, letterSpacing: '-.6px', color: '#fff', margin: 0, display: 'flex', alignItems: 'baseline', gap: 2 },
  cardUnit: { fontSize: 11.5, fontWeight: 700, color: 'rgba(255,255,255,.5)' },
  cardOr: { fontFamily: FONT, fontSize: 12, fontWeight: 700, lineHeight: 1.3, color: 'var(--bento-accent)', margin: '-2px 0 8px', textAlign: 'right' },
  row: { display: 'flex', alignItems: 'flex-start', gap: 11, padding: '7px 0' },
  dot: { width: 20, height: 20, borderRadius: 7, background: 'var(--bento-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' },
  rowText: { flex: 1, fontFamily: FONT, fontSize: 13.5, fontWeight: 600, lineHeight: 1.35, color: 'rgba(255,255,255,.85)', margin: '1px 0 0' },
  footer: { flex: 'none', padding: '16px 22px calc(24px + var(--safe-bottom))', maxWidth: 520, width: '100%', margin: '0 auto', boxSizing: 'border-box' },
  primary: { width: '100%', height: 56, borderRadius: 18, border: 'none', background: 'var(--bento-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9, cursor: 'pointer', padding: 0 },
  primaryText: { fontFamily: FONT, fontSize: 16, fontWeight: 900, lineHeight: 1, color: 'var(--bento-ink)' },
  secondary: { width: '100%', height: 50, marginTop: 10, borderRadius: 18, border: '1.5px solid rgba(26,23,20,.16)', background: 'transparent', fontFamily: FONT, fontSize: 15, fontWeight: 800, color: 'var(--bento-ink)', cursor: 'pointer' },
  note: { fontFamily: FONT, fontSize: 12, fontWeight: 500, lineHeight: 1.5, color: 'var(--bento-t3)', margin: '10px 0 0', textAlign: 'center' },
}
