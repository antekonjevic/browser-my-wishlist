/*
 * The currency is a display choice. Prices are stored and exported as bare numbers, so switching
 * it changes the symbol and never converts an amount.
 */
export const CURRENCIES = [
  'EUR',
  'USD',
  'GBP',
  'CHF',
  'JPY',
  'CAD',
  'AUD',
  'SEK',
  'NOK',
  'DKK',
  'PLN',
  'CZK',
]
export const DEFAULT_CURRENCY = 'EUR'

const locale = navigator.language || 'en-US'
const formatters = new Map()

export function formatPrice(amount, currency) {
  let formatter = formatters.get(currency)
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, { style: 'currency', currency })
    formatters.set(currency, formatter)
  }
  return formatter.format(amount)
}

/** A link's site name, for showing instead of the whole address. */
export function siteName(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}
