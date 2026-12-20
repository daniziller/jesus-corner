// Tela de assinatura — duas versões (pedido dela, 2026-11-18): a grátis,
// com recursos limitados, e o Premium, pago por mês (R$29,90 no Brasil,
// US$7,99 no resto do mundo) ou por ano (R$299,90 / US$79,99) —
// PAID_PLANS em ../billing/storeTiers, os mesmos valores das lojas nativas
// e do Stripe/web. O comparativo vem de
// ../billing/planFeatures, a mesma lista que o onboarding mostra.
//
// Aparece tanto pra quem está no grátis e quer assinar (via aba
// "Assinatura" ou por um cadeado de recurso Premium) quanto pelo link
// "Minha assinatura" no Perfil (pra quem já assina, ver e gerenciar).
// Quem assinou um plano que não se vende mais (o antigo "Premium + IA")
// continua nele, no preço que paga — a tela só mostra o que é e o caminho
// pra gerenciar.
//
// Contribuição única (acesso vitalício) e o acesso grátis concedido pelo
// admin (`access_type: 'free'`) não são mais formas de compra — só o
// tratamento de quem já tem (blocos `isLifetime` / `alreadyFree*`), pra
// essas contas seguirem funcionando.
import { useState, useEffect, useRef } from 'react'
import { t } from '../i18n'
import AppIcon from '../icons/AppIcon'
import {
  startCheckout, isPremiumActive, isCancelScheduled, getManageSubscriptionUrl,
  getDigitalGoodsService, getPlaySkuDetails, startPlayBillingPurchase, restorePlayPurchases, restoreIOSPurchases, recoverIOSPurchases,
  isIOSApp, getIOSProducts, startIOSPurchase,
} from '../billing/subscriptionStore'
import { PAID_PLANS, GOOGLE_PLAY_PRODUCT_IDS, paidPlanCents, annualFreeMonths, currencyForCountry } from '../billing/storeTiers'
import { FREE_FEATURES, PREMIUM_FEATURES } from '../billing/planFeatures'
import { formatAmount } from '../billing/formatAmount'
import { isPlayApp, PLAY_STORE_URL } from '../billing/playApp'
import { redeemInviteCode } from '../invites/inviteStore'
import { termsUrl, privacyUrl } from '../utils/legalLinks'
import { trackOnboardingEvent } from '../analytics/onboardingEvents'
import Cabecalho from '../components/comunidade/Cabecalho'
import { apiUrl } from '../lib/apiUrl'

// Erro da compra → texto na tela (o resto cai em billing.checkoutError).
const CHECKOUT_ERRORS = {
  other_provider_active: 'billing.otherProviderActiveError',
  play_payment_failed: 'billing.playPaymentError',
  play_verify_pending: 'billing.playVerifyPending',
  apple_verify_pending: 'billing.appleVerifyPending',
  account_mismatch: 'billing.playAccountMismatch',
  sandbox_not_allowed: 'billing.sandboxNotAllowed',
}

export default function UpgradeScreen({ session, subscription, onSubscriptionRefreshed, onBack }) {
  const { lang } = session
  const [currency, setCurrency] = useState(() => currencyForCountry(null, lang))
  const currencyTouchedRef = useRef(false)
  const [interval, setBillingInterval] = useState('month') // 'month' | 'year'
  // "Não encontramos uma cobrança ativa vinculada" (portal do Stripe sem
  // assinatura): mostra o botão de assinar de novo mesmo com o status ativo.
  const [resubscribing, setResubscribing] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [showRedeem, setShowRedeem] = useState(false)
  const [redeemCode, setRedeemCode] = useState('')
  const [redeeming, setRedeeming] = useState(false)
  const [redeemError, setRedeemError] = useState('')
  const [redeemResult, setRedeemResult] = useState(null)
  const [restoring, setRestoring] = useState(false)
  const [restoreMsg, setRestoreMsg] = useState(null) // { key, ok }
  // 'stripe' (web) | 'google_play' (TWA via Play) | 'apple' (app iOS) |
  // 'google_play_update' (app da Play antigo, sem a cobrança do Google: nada
  // de Stripe, só o pedido de atualizar — ver ../billing/playApp.js). No app
  // da Play começa assim, e o botão fica desligado até a detecção terminar,
  // pra ninguém cair no Stripe com um toque rápido.
  const [storeContext, setStoreContext] = useState(() => (isPlayApp() ? 'google_play_update' : 'stripe'))
  const [storeDetected, setStoreDetected] = useState(false)
  const [storePrices, setStorePrices] = useState({}) // productId -> preço real da loja

  // A assinatura do Stripe só aparece no banco quando o webhook chega, e a
  // checagem do retorno do checkout (App.jsx) desiste depois de poucos
  // segundos — webhook atrasado deixava o Premium "sumido" até recarregar a
  // página. Quem ainda não tem Premium busca de novo ao abrir esta tela e ao
  // voltar pro app (aba/janela visível de novo), no máximo a cada 10s.
  const premiumNow = isPremiumActive(subscription)
  const lastRefreshRef = useRef(0)
  // O App recria a função a cada render — guardada em ref pra não refazer o
  // efeito (e a busca) a cada render dele.
  const refreshFnRef = useRef(onSubscriptionRefreshed)
  refreshFnRef.current = onSubscriptionRefreshed
  useEffect(() => {
    if (premiumNow) return
    function refresh() {
      if (!refreshFnRef.current || Date.now() - lastRefreshRef.current < 10000) return
      lastRefreshRef.current = Date.now()
      Promise.resolve(refreshFnRef.current()).catch(() => {})
    }
    function onVisible() { if (document.visibilityState === 'visible') refresh() }
    refresh()
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [premiumNow])

  // Brasil paga em reais; o resto do mundo, em dólar.
  useEffect(() => {
    let cancelled = false
    fetch(apiUrl('/api/geo')).then(res => res.json()).then(({ country }) => {
      if (!cancelled && !currencyTouchedRef.current && country) setCurrency(currencyForCountry(country, lang))
    }).catch(() => {})
    return () => { cancelled = true }
  }, [lang])

  useEffect(() => {
    let cancelled = false
    async function detectStoreContext() {
      if (isIOSApp()) { if (!cancelled) { setStoreContext('apple'); setStoreDetected(true) } return }
      const service = await getDigitalGoodsService()
      if (cancelled) return
      if (service) setStoreContext('google_play')
      setStoreDetected(true)
    }
    detectStoreContext()
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    if (storeContext !== 'google_play' && storeContext !== 'apple') return
    let cancelled = false
    async function loadStorePrices() {
      if (storeContext === 'google_play') {
        // Um produto por plano; o Digital Goods API devolve um item por produto.
        const details = await getPlaySkuDetails(GOOGLE_PLAY_PRODUCT_IDS)
        if (!cancelled) setStorePrices(details)
      } else {
        const details = await getIOSProducts(Object.values(PAID_PLANS).map(pl => pl.appleProductId))
        if (!cancelled) setStorePrices(details)
      }
    }
    loadStorePrices()
    return () => { cancelled = true }
  }, [storeContext])

  // Compra do Play que não chegou a ser confirmada (o app fechou no meio,
  // caiu a rede): ao abrir esta tela sem Premium, o Play lista o que esta
  // conta Google já assina e o servidor confere e libera.
  useEffect(() => {
    if ((storeContext !== 'google_play' && storeContext !== 'apple') || premiumNow) return
    let cancelled = false
    const recover = storeContext === 'apple' ? recoverIOSPurchases : restorePlayPurchases
    recover().then(restored => {
      if (!cancelled && restored) Promise.resolve(refreshFnRef.current?.()).catch(() => {})
    })
    return () => { cancelled = true }
  }, [storeContext, premiumNow])

  const isLifetime = subscription?.access_type === 'lifetime' && subscription?.status === 'active'
  const isRecurringActive = subscription?.access_type === 'recurring' && isPremiumActive(subscription)
  // Cancelada, valendo até o fim do período (2026-11-19): o cartão mostra
  // até quando vai o Premium e o botão vira "Reativar".
  const cancelScheduled = isRecurringActive && isCancelScheduled(subscription)
  const premiumUntil = subscription?.current_period_end
    ? new Date(subscription.current_period_end).toLocaleDateString(lang === 'en' ? 'en-US' : 'pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })
    : null
  const billedBy = subscription?.billing_provider === 'google_play' ? 'google_play' : subscription?.billing_provider === 'apple' ? 'apple' : 'stripe'
  const isFreeGrant = subscription?.access_type === 'free' && subscription?.status === 'active'
  const isStoreContext = storeContext === 'google_play' || storeContext === 'apple'
  const needsPlayUpdate = storeContext === 'google_play_update'

  // Na loja, o preço que aparece é o que a loja vai cobrar; fora dela, o
  // de PAID_PLANS na moeda escolhida.
  function priceOf(iv) {
    const option = PAID_PLANS[iv]
    const storeKey = storeContext === 'google_play' ? option.googlePlayProductId : option.appleProductId
    const storePrice = isStoreContext ? storePrices[storeKey] : null
    const cur = storePrice?.currency ? storePrice.currency.toLowerCase() : currency
    const cents = storePrice ? Math.round(parseFloat(storePrice.value) * 100) : paidPlanCents(currency, iv)
    return formatAmount(cents, cur)
  }
  const plan = PAID_PLANS[interval]
  const priceLabel = priceOf(interval)
  const freeMonths = annualFreeMonths(currency)

  function switchCurrency(next) {
    currencyTouchedRef.current = true
    setCurrency(next)
    setError('')
  }

  async function handleSubmit() {
    if (submitting || needsPlayUpdate) return
    setSubmitting(true)
    setError('')
    // Funil do admin (23a) — "Iniciou trial"/checkout, mesmo passo que o
    // onboarding usa (ver OnboardingFlow.jsx), best-effort.
    trackOnboardingEvent('checkout_started')
    try {
      if (storeContext === 'google_play') {
        await startPlayBillingPurchase({ sku: plan.googlePlayProductId, basePlanId: plan.googlePlayBasePlan })
        window.location.href = '/?checkout=success'
      } else if (storeContext === 'apple') {
        await startIOSPurchase({ productId: plan.appleProductId })
        window.location.href = '/?checkout=success'
      } else {
        const url = await startCheckout({ currency, interval })
        window.location.href = url
      }
    } catch (err) {
      if (err.message === 'user_cancelled') { setSubmitting(false); return }
      setError(t(CHECKOUT_ERRORS[err.message] ?? 'billing.checkoutError', undefined, lang))
      setSubmitting(false)
    }
  }

  async function handleManagePayment() {
    setError('')
    try {
      const url = await getManageSubscriptionUrl(subscription)
      // null: a tela de assinaturas da Apple já abriu por cima do app.
      if (url) window.location.href = url
    } catch {
      setError(t('billing.managePortalFallbackError', undefined, lang))
      setResubscribing(true)
    }
  }

  // "Restaurar compras" (Apple 3.1.1): quem já assina pela conta Apple —
  // outro iPhone, app reinstalado — recupera o Premium sem pagar de novo.
  async function handleRestore() {
    if (restoring) return
    setRestoring(true)
    setRestoreMsg(null)
    try {
      const result = await restoreIOSPurchases()
      if (result === 'restored') {
        await Promise.resolve(onSubscriptionRefreshed?.()).catch(() => {})
        setRestoreMsg({ key: 'billing.restoreDone', ok: true })
      } else {
        setRestoreMsg({ key: 'billing.restoreNone', ok: false })
      }
    } catch (err) {
      setRestoreMsg({ key: err?.message === 'account_mismatch' ? 'billing.restoreMismatch' : err?.message === 'sandbox_not_allowed' ? 'billing.sandboxNotAllowed' : 'billing.restoreError', ok: false })
    } finally {
      setRestoring(false)
    }
  }

  function openLegal(url) {
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  async function handleRedeem() {
    if (redeeming || !redeemCode.trim()) return
    setRedeeming(true)
    setRedeemError('')
    setRedeemResult(null)
    try {
      const { applied } = await redeemInviteCode(redeemCode.trim())
      setRedeemResult(applied)
      setRedeemCode('')
      if (applied === 'free') await onSubscriptionRefreshed?.()
    } catch (err) {
      setRedeemError(t(err?.message === 'store_subscription_active' ? 'billing.redeemStoreActiveError' : 'billing.redeemCodeError', undefined, lang))
    } finally {
      setRedeeming(false)
    }
  }

  const showPicker = !isLifetime && (!isRecurringActive || resubscribing)
  const perMonth = t('billing.perMonth', undefined, lang)
  const unit = t(interval === 'year' ? 'billing.perYear' : 'billing.perMonth', undefined, lang)
  const submitLabel = submitting
    ? t('billing.redirecting', undefined, lang)
    : t('billing.subscribeBtn', { amount: priceLabel, unit }, lang)

  return (
    <div style={s.screen}>
      {/* Cabeçalho próprio (voltar + título), como as outras telas novas —
          antes era a única tela que ainda recebia o cabeçalho antigo do
          app (logo, sino, avatar) por cima. */}
      <Cabecalho lang={lang} title={t('billing.pageTitle', undefined, lang)} onBack={onBack} />
      <div style={s.body}>

        {/* Teste grátis de 3 dias (trialStore.js): até quando vale e o
            convite pra assinar antes de acabar. Fica no alto: é a primeira
            coisa que a pessoa precisa saber aqui. */}
        {session.trial && !isLifetime && !isRecurringActive && !isFreeGrant && (
          <div style={s.statusCard}>
            <p style={s.statusLabel}>{t('trial.upgradeLabel', undefined, lang)}</p>
            <p style={s.statusTitle}>{t('trial.upgradeTitle', undefined, lang)}</p>
            <p style={s.statusSub}>{t('trial.upgradeSub', { date: new Date(session.trial.endsAt).toLocaleDateString(lang === 'en' ? 'en-US' : 'pt-BR', { day: 'numeric', month: 'long' }) }, lang)}</p>
          </div>
        )}

        <div style={s.hero}>
          <span style={s.heroIcon}><AppIcon name="Crown" size={22} color="var(--bento-ink)" /></span>
          <p style={s.heroTitle}>{t('billing.heroTitle', undefined, lang)}</p>
          <p style={s.heroPrice}>{priceOf('month')}<span style={s.heroPriceUnit}>{perMonth}</span></p>
          <p style={s.heroOr}>{t('billing.orAnnual', { amount: priceOf('year') }, lang)}</p>
          <p style={s.heroSub}>{t('billing.heroSub', undefined, lang)}</p>
        </div>

        {/* O plano em cada versão: o grátis tem o plano de leitura com meta;
            o Premium, o plano guiado. É a diferença que mais confunde. */}
        <div style={s.card}>
          <p style={s.planLabel}>{t('billing.planCompareLabel', undefined, lang)}</p>
          {[
            { tier: 'free', title: 'planFreeTitle', body: 'planFreeBody' },
            { tier: 'premium', title: 'planPremiumTitle', body: 'planPremiumBody' },
          ].map((row, i) => (
            <div key={row.tier} style={{ ...s.planRow, ...(i === 0 ? null : s.planRowNext) }}>
              <div style={s.planHead}>
                <p style={s.planTitle}>{t(`billing.${row.title}`, undefined, lang)}</p>
                <span style={row.tier === 'premium' ? s.planTagPremium : s.planTagFree}>{t(`billing.tiers.${row.tier}`, undefined, lang)}</span>
              </div>
              <p style={s.planBody}>{t(`billing.${row.body}`, undefined, lang)}</p>
            </div>
          ))}
        </div>

        {/* Comparativo das duas versões: o que o grátis tem (as duas colunas
            marcadas) e o que só o Premium tem. */}
        <div style={s.card}>
          <div style={{ ...s.compareRow, ...s.compareHeadRow }}>
            <span style={s.compareLabel} />
            <span style={s.compareCellHead}>{t('billing.tiers.free', undefined, lang)}</span>
            <span style={{ ...s.compareCellHead, color: 'var(--bento-accent)' }}>{t('billing.tiers.premium', undefined, lang)}</span>
          </div>
          {[...FREE_FEATURES.map(key => ({ key, free: true })), ...PREMIUM_FEATURES.map(key => ({ key, free: false }))].map((row, i, all) => (
            <div key={row.key} style={{ ...s.compareRow, ...(i === all.length - 1 ? { borderBottom: 'none' } : null) }}>
              <span style={s.compareLabel}>{t(`billing.features.${row.key}`, undefined, lang)}</span>
              <span style={s.compareCell}>{row.free ? <AppIcon name="Check" size={13} color="var(--bento-t4)" /> : <span style={s.compareDash}>–</span>}</span>
              <span style={s.compareCell}><AppIcon name="Check" size={13} color="var(--bento-accent)" /></span>
            </div>
          ))}
        </div>

        {isLifetime && (
          <div style={s.statusCard}>
            <AppIcon name="Crown" size={20} color="var(--bento-accent)" />
            <p style={s.statusTitle}>{t('billing.alreadyLifetimeTitle', undefined, lang)}</p>
            <p style={s.statusSub}>{t('billing.alreadyLifetimeSub', undefined, lang)}</p>
          </div>
        )}

        {isRecurringActive && !resubscribing && cancelScheduled && (
          <div style={s.statusCard}>
            <p style={s.statusLabel}>{t('billing.currentContributionTitle', undefined, lang)}</p>
            <p style={s.statusTitle}>{t('billing.canceledTitle', undefined, lang)}</p>
            <p style={s.statusAmount}>{premiumUntil ? t('billing.premiumUntil', { date: premiumUntil }, lang) : t('billing.premiumUntilEnd', undefined, lang)}</p>
            <p style={s.statusSub}>{t('billing.canceledSub', undefined, lang)}</p>
            <div style={s.statusActions}>
              <button style={s.secondaryBtn} onClick={handleManagePayment}>
                {t('billing.reactivateBtn', undefined, lang)}
              </button>
            </div>
            <p style={s.statusSub}>{t(`billing.reactivateWhere.${billedBy}`, undefined, lang)}</p>
          </div>
        )}

        {isRecurringActive && !resubscribing && !cancelScheduled && (
          <div style={s.statusCard}>
            <p style={s.statusLabel}>{t('billing.currentContributionTitle', undefined, lang)}</p>
            <p style={s.statusTitle}>{t('billing.tiers.premium', undefined, lang)}</p>
            <p style={s.statusAmount}>
              {subscription.amount_cents != null && subscription.currency
                ? `${formatAmount(subscription.amount_cents, subscription.currency)}${t(subscription.plan === 'annual' ? 'billing.perYear' : 'billing.perMonth', undefined, lang)}`
                : '—'}
            </p>
            <p style={s.statusSub}>{premiumUntil ? t('billing.renewsOn', { date: premiumUntil }, lang) : t('billing.allIncludedSub', undefined, lang)}</p>
            <div style={s.statusActions}>
              <button style={s.secondaryBtn} onClick={handleManagePayment}>
                {t('billing.managePaymentBtn', undefined, lang)}
              </button>
            </div>
            {/* Antes de cancelar, o que acontece (2026-11-19): o Premium vai
                até o fim do período e nada do que a pessoa escreveu some. */}
            <p style={s.statusSub}>{t(`billing.cancelHow.${billedBy}`, undefined, lang)}</p>
          </div>
        )}

        {isFreeGrant && (
          <div style={s.statusCard}>
            <p style={s.statusTitle}>{t('billing.alreadyFreeTitle', undefined, lang)}</p>
            <p style={s.statusSub}>{t('billing.alreadyFreeSub', undefined, lang)}</p>
          </div>
        )}

        {showPicker && !isFreeGrant && (
          <>
            {/* Mensal ou anual: cada opção com o próprio preço; o anual diz
                quantos meses sai de graça. */}
            <div style={s.intervalRow} role="radiogroup" aria-label={t('billing.intervalLabel', undefined, lang)}>
              {['month', 'year'].map(iv => {
                const on = interval === iv
                return (
                  <button
                    key={iv} type="button" role="radio" aria-checked={on}
                    style={{ ...s.intervalCard, ...(on ? s.intervalCardOn : null) }}
                    onClick={() => { setBillingInterval(iv); setError('') }}
                  >
                    {iv === 'year' && freeMonths > 0 && (
                      <span style={s.intervalBadge}>{t(freeMonths === 1 ? 'billing.freeMonthsOne' : 'billing.freeMonthsMany', { n: freeMonths }, lang)}</span>
                    )}
                    <span style={{ ...s.intervalName, color: on ? 'rgba(255,255,255,.6)' : 'var(--bento-t3)' }}>{t(iv === 'year' ? 'billing.modeAnnual' : 'billing.modeMonthly', undefined, lang)}</span>
                    <span style={{ ...s.intervalPrice, color: on ? '#fff' : 'var(--bento-ink)' }}>
                      {priceOf(iv)}
                      <span style={{ ...s.intervalUnit, color: on ? 'rgba(255,255,255,.5)' : 'var(--bento-t3)' }}>{t(iv === 'year' ? 'billing.perYear' : 'billing.perMonth', undefined, lang)}</span>
                    </span>
                  </button>
                )
              })}
            </div>

            {!isStoreContext && !needsPlayUpdate && (
              <>
                <div style={s.currencyRow}>
                  <p style={s.currencyLabel}>{t('billing.currencyLabel', undefined, lang)}</p>
                  <div style={s.segmentToggle}>
                    <button style={{ ...s.segmentBtn, ...(currency === 'brl' ? s.segmentBtnActive : {}) }} onClick={() => switchCurrency('brl')}>R$</button>
                    <button style={{ ...s.segmentBtn, ...(currency === 'usd' ? s.segmentBtnActive : {}) }} onClick={() => switchCurrency('usd')}>US$</button>
                  </div>
                </div>
                <p style={s.modeNote}>{t('billing.currencyHint', undefined, lang)}</p>
              </>
            )}

            {needsPlayUpdate && storeDetected ? (
              <div style={s.statusCard}>
                <span style={s.updateIcon}><AppIcon name="Download" size={18} color="var(--bento-ink)" /></span>
                <p style={s.statusTitle}>{t('billing.playUpdateTitle', undefined, lang)}</p>
                <p style={s.statusSub}>{t('billing.playUpdateBody', undefined, lang)}</p>
                <button style={{ ...s.primaryBtn, marginTop: 8 }} onClick={() => { window.location.href = PLAY_STORE_URL }}>
                  {t('billing.playUpdateBtn', undefined, lang)}
                </button>
              </div>
            ) : (
              <button style={{ ...s.primaryBtn, opacity: submitting || needsPlayUpdate ? .6 : 1 }} disabled={submitting || needsPlayUpdate} onClick={handleSubmit}>
                {submitLabel}
              </button>
            )}
            <p style={s.cancelNote}>{t('billing.cancelAnytime', undefined, lang)}</p>
            {isStoreContext && <p style={s.autoRenewNote}>{t(`billing.autoRenewNote.${storeContext}`, undefined, lang)}</p>}
          </>
        )}

        {error && <p style={s.errorMsg}>{error}</p>}

        <div style={s.card}>
          <p style={s.missionTitle}>{t('billing.missionTitle', undefined, lang)}</p>
          <p style={s.missionBody}>{t('billing.missionBody', undefined, lang)}</p>
        </div>

        {/* Código de convite fica fora do app de iPhone: a Apple não aceita
            liberar recursos por código próprio dentro do app (3.1.1). Quem
            resgata no site leva o acesso para o iPhone pela conta. */}
        {storeContext === 'apple' ? null : !showRedeem ? (
          <button style={s.redeemLink} onClick={() => setShowRedeem(true)}>
            {t('billing.redeemCodeLink', undefined, lang)}
          </button>
        ) : (
          <div style={s.redeemBox}>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                style={s.redeemInput}
                type="text"
                value={redeemCode}
                onChange={e => setRedeemCode(e.target.value)}
                placeholder={t('billing.redeemCodePlaceholder', undefined, lang)}
              />
              <button style={{ ...s.secondaryBtn, flex: 'none', padding: '0 16px' }} disabled={redeeming} onClick={handleRedeem}>
                {redeeming ? t('billing.redeemCodeRedeeming', undefined, lang) : t('billing.redeemCodeBtn', undefined, lang)}
              </button>
            </div>
            {redeemError && <p style={s.errorMsg}>{redeemError}</p>}
            {redeemResult === 'free' && <p style={s.redeemSuccess}>{t('billing.redeemCodeFreeSuccess', undefined, lang)}</p>}
            {redeemResult === 'discount_pending' && <p style={s.redeemSuccess}>{t('billing.redeemCodeDiscountSuccess', undefined, lang)}</p>}
          </div>
        )}

        {storeContext === 'apple' && (
          <>
            <button style={s.redeemLink} disabled={restoring} onClick={handleRestore}>
              {t(restoring ? 'billing.restoring' : 'billing.restoreBtn', undefined, lang)}
            </button>
            {restoreMsg && <p style={restoreMsg.ok ? s.redeemSuccess : s.errorMsg}>{t(restoreMsg.key, undefined, lang)}</p>}
          </>
        )}

        <p style={s.disclaimer}>{t(needsPlayUpdate ? 'billing.storePaymentBy.google_play' : isStoreContext ? `billing.storePaymentBy.${storeContext}` : 'billing.securePaymentDisclaimer', undefined, lang)}</p>
        {/* Termos e privacidade na própria tela de assinatura (Apple 3.1.2). */}
        <p style={s.legalRow}>
          <button style={s.legalLink} onClick={() => openLegal(termsUrl(lang))}>{t('billing.termsLink', undefined, lang)}</button>
          <span aria-hidden="true">·</span>
          <button style={s.legalLink} onClick={() => openLegal(privacyUrl(lang))}>{t('billing.privacyLink', undefined, lang)}</button>
        </p>
      </div>
    </div>
  )
}

const FONT = 'var(--font-bento)'

const s = {
  screen:      { overflowY: 'auto', WebkitOverflowScrolling: 'touch', paddingBottom: 83, height: '100%', background: 'var(--bento-bg)' },
  body:        { padding: '20px 20px 20px', display: 'flex', flexDirection: 'column', gap: 10 },
  hero:        { borderRadius: 24, padding: '22px 20px', background: 'var(--bento-ink)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, textAlign: 'center' },
  heroIcon:    { width: 40, height: 40, borderRadius: 13, background: 'var(--bento-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  heroTitle:   { fontFamily: FONT, fontSize: 15, fontWeight: 800, color: '#fff', marginTop: 4, letterSpacing: '-0.2px' },
  heroPrice:   { fontFamily: FONT, fontSize: 30, fontWeight: 900, color: 'var(--bento-accent)', letterSpacing: '-0.6px', display: 'flex', alignItems: 'baseline', gap: 3, margin: '2px 0 4px' },
  heroPriceUnit: { fontSize: 13, fontWeight: 700, color: 'rgba(255,255,255,.5)' },
  heroOr:      { fontFamily: FONT, fontSize: 12, fontWeight: 700, color: 'rgba(255,255,255,.7)', margin: '-2px 0 6px' },
  heroSub:     { fontFamily: FONT, fontSize: 12.5, fontWeight: 500, color: 'rgba(255,255,255,.55)', lineHeight: 1.5, maxWidth: 290, margin: 0 },

  card:        { borderRadius: 24, background: 'var(--bento-card)', padding: '16px 18px' },
  missionTitle:{ fontFamily: FONT, fontSize: 12, fontWeight: 800, color: 'var(--bento-ink)', marginBottom: 6 },
  missionBody: { fontFamily: FONT, fontSize: 12.5, fontWeight: 500, color: 'var(--bento-t3)', lineHeight: 1.55, margin: 0 },

  compareRow:  { display: 'grid', gridTemplateColumns: '1fr 48px 60px', alignItems: 'center', gap: 4, padding: '8px 0', borderBottom: '1px solid var(--bento-line)' },
  planLabel:   { margin: '0 0 10px', fontFamily: FONT, fontSize: 10, fontWeight: 800, letterSpacing: 1.6, textTransform: 'uppercase', color: 'var(--bento-t4)' },
  planRow:     { display: 'flex', flexDirection: 'column', gap: 4 },
  planRowNext: { marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--bento-line)' },
  planHead:    { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  planTitle:   { margin: 0, fontFamily: FONT, fontSize: 15, fontWeight: 800, letterSpacing: -0.2, color: 'var(--bento-ink)' },
  planTagFree: { flexShrink: 0, padding: '3px 9px', borderRadius: 999, background: 'var(--bento-bg)', fontFamily: FONT, fontSize: 9.5, fontWeight: 800, letterSpacing: 0.8, textTransform: 'uppercase', color: 'var(--bento-t3)' },
  planTagPremium: { flexShrink: 0, padding: '3px 9px', borderRadius: 999, background: 'var(--bento-accent)', fontFamily: FONT, fontSize: 9.5, fontWeight: 800, letterSpacing: 0.8, textTransform: 'uppercase', color: 'var(--bento-ink)' },
  planBody:    { margin: 0, fontFamily: FONT, fontSize: 12.5, fontWeight: 500, lineHeight: 1.45, color: 'var(--bento-t3)' },
  compareHeadRow: { borderBottom: '1px solid var(--bento-divider)', paddingTop: 0 },
  compareLabel:{ fontFamily: FONT, fontSize: 12, fontWeight: 600, lineHeight: 1.35, color: 'var(--bento-ink)' },
  compareCell: { display: 'flex', justifyContent: 'center', alignItems: 'center' },
  compareCellHead: { fontFamily: FONT, fontSize: 9.5, fontWeight: 800, color: 'var(--bento-t4)', textAlign: 'center', textTransform: 'uppercase', letterSpacing: 0.2, lineHeight: 1.15 },
  compareDash: { fontFamily: FONT, fontSize: 12, fontWeight: 700, color: 'var(--bento-t5)' },

  statusCard:  { borderRadius: 24, background: 'var(--bento-card)', padding: 18, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, textAlign: 'center' },
  statusLabel: { fontFamily: FONT, fontSize: 11, fontWeight: 700, color: 'var(--bento-t3)', textTransform: 'uppercase', letterSpacing: 0.3 },
  statusAmount:{ fontFamily: FONT, fontSize: 20, fontWeight: 800, color: 'var(--bento-ink)', letterSpacing: '-0.3px' },
  updateIcon:  { width: 36, height: 36, borderRadius: 12, background: 'var(--bento-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  statusTitle: { fontFamily: FONT, fontSize: 13.5, fontWeight: 800, color: 'var(--bento-ink)' },
  statusSub:   { fontFamily: FONT, fontSize: 12, fontWeight: 500, color: 'var(--bento-t3)', lineHeight: 1.5, maxWidth: 280 },
  statusActions:{ display: 'flex', gap: 8, width: '100%', marginTop: 8 },


  intervalRow: { display: 'flex', gap: 10, paddingTop: 8 },
  intervalCard:{ position: 'relative', flex: 1, minWidth: 0, border: 'none', borderRadius: 20, background: 'var(--bento-card)', padding: '16px 14px 14px', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 6, cursor: 'pointer', fontFamily: FONT, textAlign: 'left' },
  intervalCardOn: { background: 'var(--bento-ink)' },
  intervalBadge: { position: 'absolute', top: -9, right: 10, background: 'var(--bento-accent)', color: 'var(--bento-ink)', fontFamily: FONT, fontSize: 9, fontWeight: 800, textTransform: 'uppercase', letterSpacing: 0.4, padding: '3px 8px', borderRadius: 7 },
  intervalName:{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.1em' },
  intervalPrice:{ fontSize: 20, fontWeight: 900, letterSpacing: '-0.5px', display: 'flex', alignItems: 'baseline', gap: 3 },
  intervalUnit:{ fontSize: 11, fontWeight: 700 },
  currencyRow: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  currencyLabel:{ fontFamily: FONT, fontSize: 12, fontWeight: 700, color: 'var(--bento-ink)' },
  segmentToggle:{ display: 'flex', gap: 4, background: 'var(--bento-line)', borderRadius: 12, padding: 3 },
  segmentBtn:  { padding: '7px 14px', fontFamily: FONT, fontSize: 12, fontWeight: 700, color: 'var(--bento-t3)', cursor: 'pointer', borderRadius: 9, border: 'none', background: 'transparent' },
  segmentBtnActive:{ color: '#fff', background: 'var(--bento-ink)' },
  cancelNote:  { fontFamily: FONT, fontSize: 11.5, fontWeight: 600, color: 'var(--bento-t3)', textAlign: 'center', margin: '-2px 0 0' },
  modeNote:    { fontFamily: FONT, fontSize: 11.5, fontWeight: 500, color: 'var(--bento-t3)', textAlign: 'center', marginTop: -6 },

  primaryBtn:  { width: '100%', height: 56, borderRadius: 18, border: 'none', background: 'var(--bento-accent)', fontFamily: FONT, fontSize: 15, fontWeight: 800, color: 'var(--bento-ink)', cursor: 'pointer' },
  secondaryBtn:{ flex: 1, height: 44, borderRadius: 14, border: 'none', background: 'var(--bento-line)', fontFamily: FONT, fontSize: 12.5, fontWeight: 700, color: 'var(--bento-ink)', cursor: 'pointer' },

  errorMsg:    { fontFamily: FONT, fontSize: 12.5, fontWeight: 600, color: 'var(--bento-accent)', margin: 0, textAlign: 'center' },
  disclaimer:  { fontFamily: FONT, fontSize: 10, fontWeight: 500, color: 'var(--bento-t4)', textAlign: 'center', lineHeight: 1.5 },
  autoRenewNote: { fontFamily: FONT, fontSize: 10.5, fontWeight: 500, color: 'var(--bento-t4)', textAlign: 'center', lineHeight: 1.5, margin: '0 8px' },
  legalRow:    { display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 8, margin: '-4px 0 0', fontFamily: FONT, fontSize: 11, color: 'var(--bento-t4)' },
  legalLink:   { border: 'none', background: 'none', padding: 4, fontFamily: FONT, fontSize: 11, fontWeight: 700, color: 'var(--bento-t3)', textDecoration: 'underline', cursor: 'pointer' },
  redeemLink:  { alignSelf: 'center', border: 'none', background: 'none', fontFamily: FONT, fontSize: 12, fontWeight: 700, color: 'var(--bento-t3)', textDecoration: 'underline', cursor: 'pointer', padding: 4 },
  redeemBox:   { display: 'flex', flexDirection: 'column', gap: 8 },
  redeemInput: { flex: 1, border: 'none', borderRadius: 12, padding: '11px 14px', fontFamily: FONT, fontSize: 12.5, fontWeight: 700, letterSpacing: 2, textTransform: 'uppercase', color: 'var(--bento-ink)', outline: 'none', background: 'var(--bento-line)', boxSizing: 'border-box' },
  redeemSuccess:{ fontFamily: FONT, fontSize: 12.5, fontWeight: 600, color: 'var(--bento-accent)', margin: 0, textAlign: 'center' },
}
