import { MAX_NAME, MAX_PRICE } from './items.js'

/*
 * "Fill in from link": asks the lookup service (lookup/ in this repository) to read a shop's
 * page and say what the product is called and what it costs. A page in the browser can't read
 * another site's pages itself, so this is the one thing the app sends anywhere: the link, and
 * only when the button is pressed.
 *
 * The service's address is set when the app is built. Without one, the button isn't shown.
 */
export const LOOKUP_URL = import.meta.env.VITE_LOOKUP_URL || ''
export const lookupEnabled = LOOKUP_URL !== ''

const BY_HAND = 'Fill in the details yourself.'
const MESSAGES = {
  'bad-url': "That link can't be read. Check that it is a full web address.",
  'blocked-host': "That link can't be read. Check that it is a full web address.",
  'not-a-page': `That link isn't a web page. ${BY_HAND}`,
  'fetch-failed': `The shop's page couldn't be read. ${BY_HAND}`,
  'not-found': `The shop says that page doesn't exist. Check the link, or fill in the details yourself.`,
  refused: `This shop doesn't let other programs read its pages. ${BY_HAND}`,
  timeout: `The shop took too long to answer. ${BY_HAND}`,
  'rate-limited': "That's a lot of lookups. Try again in a few minutes.",
  busy: 'The lookup is busy. Try again in a moment.',
}

/**
 * What the page at `url` says about the product: { name, price, currency }. `name` is '' and
 * `price` and `currency` are null when the page doesn't say. Throws an Error with a message
 * for the form when nothing could be found, or an AbortError when `signal` aborts.
 */
export async function lookupProduct(
  url,
  { endpoint = LOOKUP_URL, fetch = globalThis.fetch, signal } = {},
) {
  let response
  try {
    // The link goes in the body: a query string would end up in the access logs of whatever
    // sits in front of the service. A plain-text POST needs no preflight request.
    response = await fetch(endpoint, {
      method: 'POST',
      body: url,
      signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    })
  } catch (error) {
    if (error.name === 'AbortError') throw error
    throw new Error(`The lookup service couldn't be reached. ${BY_HAND}`, { cause: error })
  }

  let data = null
  try {
    data = await response.json()
  } catch {
    // Not JSON: handled below as an answer that says nothing.
  }
  if (!response.ok) {
    throw new Error(MESSAGES[data?.error] ?? `The link couldn't be looked up. ${BY_HAND}`)
  }

  // The answer comes from another server: take only what has the right shape.
  const name = typeof data?.name === 'string' ? data.name.trim().slice(0, MAX_NAME) : ''
  const hasPrice = Number.isFinite(data?.price) && data.price >= 0 && data.price <= MAX_PRICE
  const price = hasPrice ? data.price : null
  const currency = hasPrice && /^[A-Z]{3}$/.test(data.currency) ? data.currency : null

  if (name === '' && price === null) {
    throw new Error(`That page doesn't say what the product is. ${BY_HAND}`)
  }
  return { name, price, currency }
}
