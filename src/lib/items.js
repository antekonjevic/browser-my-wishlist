/*
 * The rules for a wishlist item. Every item that enters the app passes through here: from the
 * form, from localStorage and from an imported backup.
 *
 *   id         string   random, unique in the list
 *   name       string   1 to 120 characters
 *   url        string   '' or an http(s) address
 *   price      number   0 or more, 2 decimals; null when unknown
 *   note       string   up to 500 characters
 *   priority   string   'high', 'medium' or 'low'
 *   got        boolean  true once you have it
 *   createdAt  string   ISO 8601 date and time
 */

export const PRIORITIES = ['high', 'medium', 'low']
export const DEFAULT_PRIORITY = 'medium'
export const MAX_NAME = 120
export const MAX_NOTE = 500
export const MAX_URL = 2000
export const MAX_PRICE = 1_000_000_000
export const MAX_ITEMS = 1000

const MAX_ID = 64
// Digits with an optional decimal part. A comma works as the decimal mark too.
const PRICE_RE = /^\d+(?:[.,]\d{1,2})?$/
const SCHEME_RE = /^[a-z][a-z0-9+.-]*:/i

const PRICE_MESSAGE = 'Price must be a plain number, like 1299.50.'
const URL_MESSAGE = 'Link must be a web address, like https://example.com.'

function normalizeName(value) {
  const name = typeof value === 'string' ? value.trim() : ''
  if (name === '') throw new Error('Name is required.')
  if (name.length > MAX_NAME) throw new Error(`Name must be at most ${MAX_NAME} characters.`)
  return name
}

/** A link as a full http(s) address, or '' for none. Throws when it is anything else. */
export function normalizeUrl(value) {
  if (value === null || value === undefined) return ''
  if (typeof value !== 'string') throw new Error(URL_MESSAGE)
  let text = value.trim()
  if (text === '') return ''
  // "example.com/shoes" is what people paste; only http(s) addresses get past the check below.
  if (!SCHEME_RE.test(text)) text = `https://${text}`

  let url
  try {
    url = new URL(text)
  } catch {
    throw new Error(URL_MESSAGE)
  }
  // Anything else (javascript:, data:, file:) must never become a link on the page.
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error(URL_MESSAGE)
  if (url.href.length > MAX_URL) throw new Error(`Link must be at most ${MAX_URL} characters.`)
  return url.href
}

function normalizePrice(value) {
  if (value === null || value === undefined) return null
  let amount
  if (typeof value === 'number') {
    amount = value
  } else if (typeof value === 'string') {
    const text = value.trim()
    if (text === '') return null
    if (!PRICE_RE.test(text)) throw new Error(PRICE_MESSAGE)
    amount = Number(text.replace(',', '.'))
  } else {
    throw new Error(PRICE_MESSAGE)
  }
  if (!Number.isFinite(amount) || amount < 0) throw new Error(PRICE_MESSAGE)
  if (amount > MAX_PRICE) throw new Error('Price must be at most 1,000,000,000.')
  return Math.round(amount * 100) / 100
}

function normalizeNote(value) {
  if (value === null || value === undefined) return ''
  if (typeof value !== 'string') throw new Error('Note must be text.')
  const note = value.trim()
  if (note.length > MAX_NOTE) throw new Error(`Note must be at most ${MAX_NOTE} characters.`)
  return note
}

function normalizePriority(value) {
  if (value === null || value === undefined) return DEFAULT_PRIORITY
  if (!PRIORITIES.includes(value)) throw new Error('Priority must be high, medium or low.')
  return value
}

const FIELDS = {
  name: normalizeName,
  url: normalizeUrl,
  price: normalizePrice,
  note: normalizeNote,
  priority: normalizePriority,
}

function checkFields(input) {
  const values = {}
  const errors = {}
  for (const [field, normalize] of Object.entries(FIELDS)) {
    try {
      values[field] = normalize(input?.[field])
    } catch (error) {
      errors[field] = error.message
    }
  }
  return { values, errors }
}

/** The message for each field that breaks a rule, keyed by field name. Empty when all is well. */
export function fieldErrors(input) {
  return checkFields(input).errors
}

/** The editable fields, cleaned up. Throws the first rule that is broken. */
export function normalizeFields(input) {
  const { values, errors } = checkFields(input)
  const [message] = Object.values(errors)
  if (message) throw new Error(message)
  return values
}

export function newId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

/** A new item from the form's fields. */
export function createItem(input, now = new Date()) {
  return { id: newId(), ...normalizeFields(input), got: false, createdAt: now.toISOString() }
}

/**
 * An item read back from storage or a backup. The fields you typed must follow the rules; the
 * bookkeeping (id, got, createdAt) is filled in when missing, so a hand-written file works.
 */
export function restoreItem(raw, now = new Date()) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Not an item.')
  }
  const hasId = typeof raw.id === 'string' && raw.id.length > 0 && raw.id.length <= MAX_ID
  const created = typeof raw.createdAt === 'string' ? Date.parse(raw.createdAt) : NaN
  return {
    id: hasId ? raw.id : newId(),
    ...normalizeFields(raw),
    got: raw.got === true,
    createdAt: new Date(Number.isNaN(created) ? now : created).toISOString(),
  }
}

/**
 * Restores a whole list. Returns the items that follow the rules and, for the rest, their
 * position and what is wrong with them. An id used twice is replaced on its second use.
 */
export function restoreItems(list, now = new Date()) {
  const items = []
  const errors = []
  const ids = new Set()
  list.forEach((raw, index) => {
    try {
      const item = restoreItem(raw, now)
      if (ids.has(item.id)) item.id = newId()
      ids.add(item.id)
      items.push(item)
    } catch (error) {
      errors.push({ index, message: error.message })
    }
  })
  return { items, errors }
}
