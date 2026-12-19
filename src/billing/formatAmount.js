const CURRENCY_CODE = { brl: 'BRL', usd: 'USD' }

// As lojas (App Store, Google Play) cobram na moeda do país da pessoa: o
// preço sai na moeda real (antes, tudo que não era real virava "$").
export function formatAmount(cents, currency) {
  const value = cents / 100
  const code = CURRENCY_CODE[currency] ?? (/^[a-zA-Z]{3}$/.test(String(currency ?? '')) ? String(currency).toUpperCase() : 'USD')
  const options = { style: 'currency', currency: code, minimumFractionDigits: Number.isInteger(value) ? 0 : 2 }
  const locale = currency === 'brl' ? 'pt-BR' : 'en-US'
  try {
    return new Intl.NumberFormat(locale, options).format(value)
  } catch {
    // Código de moeda que o aparelho não conhece.
    return new Intl.NumberFormat(locale, { ...options, currency: 'USD' }).format(value)
  }
}
