// Erro da compra → chave do texto na tela (UpgradeScreen.jsx). Regra pura,
// testada em scripts/test-varredura-cobranca-dezembro.mjs.
const CHECKOUT_ERRORS = {
  other_provider_active: 'billing.otherProviderActiveError',
  play_payment_failed: 'billing.playPaymentError',
  play_verify_pending: 'billing.playVerifyPending',
  apple_verify_pending: 'billing.appleVerifyPending',
  sandbox_not_allowed: 'billing.sandboxNotAllowed',
}

// "Assinatura de outra conta" chega das duas lojas com o mesmo código
// (account_mismatch): no iPhone falava em Google Play. O texto depende da
// loja em que a compra foi feita (`store`: 'apple' | 'google_play' | …).
export function checkoutErrorKey(code, store) {
  if (code === 'account_mismatch') return store === 'apple' ? 'billing.appleAccountMismatch' : 'billing.playAccountMismatch'
  return CHECKOUT_ERRORS[code] ?? 'billing.checkoutError'
}
