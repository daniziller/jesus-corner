// "Seus 3 dias de Premium terminaram" (pedido de 2026-12-09) — aparece uma
// vez, na primeira abertura depois que o teste grátis acaba, para quem não
// assinou. Mostra o que a pessoa fez nesses dias (trialRecapMath.js), as
// vantagens do Premium pelo que ajudam a fazer (PREMIUM_HIGHLIGHTS, pedido
// de 2026-12-29), o que continua no grátis e quanto custa. "Assinar" abre a
// tela de assinatura já na escolha do pagamento. Nenhuma das duas escolhas
// apaga nada.
//
// No iPhone e no app do Google Play o preço é o que a loja informa, e some
// enquanto ela não responde: a tabela do app não vale em toda moeda.
import { useEffect, useState } from 'react'
import { t } from '../i18n'
import AppIcon from '../icons/AppIcon'
import { PREMIUM_HIGHLIGHTS } from '../billing/planFeatures'
import { MAX_STUDIES_PER_MONTH } from '../studies/studyGenerationQuota'
import { currencyForCountry } from '../billing/storeTiers'
import { priceTexts } from '../billing/storePriceMath'
import { useStoreContext } from '../billing/useStoreContext'
import { useStorePrices } from '../billing/useStorePrices'
import { trialTextKey } from '../billing/trialStore'
import { apiUrl } from '../lib/apiUrl'

const FONT = 'var(--font-bento)'

export default function TrialEndedScreen({ lang, recap = [], onSubscribe, onStayFree }) {
  const T = (k, vars) => t(`trial.${k}`, vars, lang)
  const B = (k, vars) => t(`billing.${k}`, vars, lang)
  const [currency, setCurrency] = useState(() => currencyForCountry(null, lang))
  const storeContext = useStoreContext()
  const { storePrices } = useStorePrices(storeContext)
  useEffect(() => {
    let cancelled = false
    fetch(apiUrl('/api/geo')).then(res => res.json()).then(({ country }) => {
      if (!cancelled && country) setCurrency(currencyForCountry(country, lang))
    }).catch(() => {})
    return () => { cancelled = true }
  }, [lang])
  const price = priceTexts({ storeContext, storePrices, currency, lang })

  return (
    <div style={s.screen} role="dialog" aria-modal="true" aria-labelledby="fim-do-teste">
      <div style={s.body}>
        <div style={s.head}>
          <span style={s.badge} aria-hidden="true"><AppIcon name="Crown" size={22} strokeWidth={2.2} color="var(--bento-ink)" /></span>
          <p style={s.kicker}>{t(trialTextKey('endKicker'), undefined, lang)}</p>
          <h1 style={s.title} id="fim-do-teste">{t(trialTextKey('endTitle'), undefined, lang)}</h1>
          <p style={s.sub}>{T('endSub')}</p>
        </div>

        {recap.length > 0 && (
          <section style={s.recap} aria-labelledby="fim-do-teste-feito">
            <p style={s.recapLabel} id="fim-do-teste-feito">{T('recapLabel')}</p>
            <div style={s.recapRow}>
              {recap.map(({ key, n }) => (
                <p key={key} style={s.recapItem}><span style={s.recapN}>{n}</span> {T(`recap.${key}${n === 1 ? 'One' : 'Many'}`)}</p>
              ))}
            </div>
          </section>
        )}

        <h2 style={s.label}>{T('endKeepLabel')}</h2>
        <div style={s.grid}>
          {PREMIUM_HIGHLIGHTS.map(({ key, icon }) => (
            <div key={key} style={s.item}>
              <span style={s.itemIcon} aria-hidden="true"><AppIcon name={icon} size={18} strokeWidth={2.2} color="var(--bento-accent)" /></span>
              <div style={s.itemBody}>
                <p style={s.itemTitle}>{B(`highlights.${key}Title`)}</p>
                <p style={s.itemText}>{B(`highlights.${key}Text`, { n: MAX_STUDIES_PER_MONTH })}</p>
              </div>
            </div>
          ))}
        </div>

        <h2 style={s.label}>{T('endFreeLabel')}</h2>
        <p style={s.freeText}>{T('endFreeText')}</p>
      </div>
      <div style={s.footer}>
        <div style={s.footerInner}>
          {price ? (
            <p style={s.price}><span style={s.priceMonth}>{price.month}{B('perMonth')}</span> {price.annualLine}</p>
          ) : <p style={s.price}>{B('priceBeforeConfirm')}</p>}
          <button type="button" style={s.primary} onClick={onSubscribe}>{T('endSubscribe')}</button>
          <button type="button" style={s.secondary} onClick={onStayFree}>{T('endStayFree')}</button>
          <p style={s.note}>{T('endNote')}</p>
        </div>
      </div>
    </div>
  )
}

const s = {
  // Acima do menu de baixo (.bottom-nav, 100): com 60, ele cobria no celular o
  // botão "Continuar no grátis".
  screen: { position: 'fixed', inset: 0, zIndex: 1000, background: 'var(--bento-bg)', display: 'flex', flexDirection: 'column', boxSizing: 'border-box', fontFamily: FONT, paddingTop: 'env(safe-area-inset-top, 0px)' },
  body: { flex: 1, minHeight: 0, overflowY: 'auto', WebkitOverflowScrolling: 'touch', padding: '32px 20px 28px', boxSizing: 'border-box', maxWidth: 860, width: '100%', margin: '0 auto' },
  head: { maxWidth: 520 },
  badge: { width: 48, height: 48, borderRadius: 16, background: 'var(--bento-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 0 18px' },
  kicker: { fontFamily: FONT, fontSize: 11, fontWeight: 800, lineHeight: 1, letterSpacing: '.13em', textTransform: 'uppercase', color: 'var(--bento-t3)', margin: '0 0 10px' },
  title: { fontFamily: FONT, fontSize: 28, fontWeight: 800, lineHeight: 1.15, letterSpacing: '-1.1px', color: 'var(--bento-ink)', margin: 0, textWrap: 'balance' },
  sub: { fontFamily: FONT, fontSize: 15, fontWeight: 500, lineHeight: 1.5, color: 'var(--bento-t3)', margin: '10px 0 0', textWrap: 'pretty' },
  recap: { borderRadius: 22, background: 'var(--bento-ink)', padding: '16px 18px', margin: '20px 0 0' },
  recapLabel: { fontFamily: FONT, fontSize: 12.5, fontWeight: 700, lineHeight: 1.3, color: 'rgba(255,255,255,.62)', margin: '0 0 10px' },
  recapRow: { display: 'flex', flexWrap: 'wrap', gap: '8px 24px' },
  recapItem: { fontFamily: FONT, fontSize: 13.5, fontWeight: 600, lineHeight: 1.2, color: 'rgba(255,255,255,.85)', margin: 0 },
  recapN: { fontSize: 24, fontWeight: 800, letterSpacing: '-.8px', color: '#fff', fontVariantNumeric: 'tabular-nums' },
  label: { fontFamily: FONT, fontSize: 16, fontWeight: 800, lineHeight: 1.25, letterSpacing: '-.3px', color: 'var(--bento-ink)', margin: '26px 0 10px' },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(290px, 100%), 1fr))', gap: 8 },
  item: { display: 'flex', alignItems: 'flex-start', gap: 13, borderRadius: 20, background: '#fff', padding: '15px 16px' },
  itemIcon: { flex: 'none', width: 36, height: 36, borderRadius: 12, background: 'var(--bento-ink)', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  itemBody: { flex: 1, minWidth: 0 },
  itemTitle: { fontFamily: FONT, fontSize: 15, fontWeight: 800, lineHeight: 1.25, letterSpacing: '-.3px', color: 'var(--bento-ink)', margin: '0 0 4px' },
  itemText: { fontFamily: FONT, fontSize: 13.5, fontWeight: 500, lineHeight: 1.45, color: 'var(--bento-t3)', margin: 0, textWrap: 'pretty' },
  freeText: { fontFamily: FONT, fontSize: 13.5, fontWeight: 500, lineHeight: 1.5, color: 'var(--bento-t3)', margin: 0, maxWidth: 520, textWrap: 'pretty' },
  footer: { flex: 'none', background: '#fff', borderRadius: '24px 24px 0 0' },
  footerInner: { padding: '14px 20px calc(14px + var(--safe-bottom))', maxWidth: 520, width: '100%', margin: '0 auto', boxSizing: 'border-box' },
  price: { fontFamily: FONT, fontSize: 13, fontWeight: 600, lineHeight: 1.4, color: 'var(--bento-t3)', textAlign: 'center', margin: '0 0 10px' },
  priceMonth: { fontWeight: 800, color: 'var(--bento-ink)' },
  primary: { width: '100%', minHeight: 54, borderRadius: 18, border: 'none', background: 'var(--bento-accent)', fontFamily: FONT, fontSize: 16, fontWeight: 800, lineHeight: 1.2, color: 'var(--bento-ink)', cursor: 'pointer', padding: '0 16px' },
  secondary: { width: '100%', minHeight: 44, marginTop: 4, border: 'none', background: 'transparent', fontFamily: FONT, fontSize: 14.5, fontWeight: 700, color: 'var(--bento-ink)', cursor: 'pointer' },
  note: { fontFamily: FONT, fontSize: 12, fontWeight: 500, lineHeight: 1.4, color: 'var(--bento-t3)', margin: 0, textAlign: 'center' },
}
