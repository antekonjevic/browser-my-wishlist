/*
 * Finds a product's name and price in a page's HTML. Shops publish them for search engines and
 * link previews in three places, tried in this order:
 *
 *   1. JSON-LD: <script type="application/ld+json"> with a schema.org Product
 *   2. Meta tags: Open Graph (og:title, product:price:amount) and schema.org itemprop
 *   3. The page's <title>, for the name only
 *
 * The HTML is read with regular expressions, not a DOM: the service has no dependencies, and
 * these few tags are regular enough.
 */

const MAX_NAME = 300
const MAX_PRICE = 1_000_000_000
const MAX_NODES = 5000

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

function decodeEntities(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code) => {
    if (code[0] !== '#') return ENTITIES[code.toLowerCase()] ?? match
    const point = code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : Number(code.slice(1))
    return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : match
  })
}

function cleanName(value) {
  if (typeof value !== 'string') return null
  const name = decodeEntities(value).replace(/\s+/g, ' ').trim()
  return name === '' ? null : name.slice(0, MAX_NAME)
}

/**
 * A price as a number. Structured data should use "1299.50", but shops also write "1.299,50",
 * "1,299.50" and "1 299,50 kn".
 */
export function parsePrice(value) {
  let amount
  if (typeof value === 'number') {
    amount = value
  } else if (typeof value === 'string') {
    let text = value.replace(/[^0-9.,]/g, '')
    const dot = text.lastIndexOf('.')
    const comma = text.lastIndexOf(',')
    if (dot !== -1 && comma !== -1) {
      // Both marks: the last one is the decimal mark, the other groups thousands.
      text = dot > comma ? text.replaceAll(',', '') : text.replaceAll('.', '').replace(',', '.')
    } else if (comma !== -1) {
      // Only commas: one comma with 1 or 2 digits after it is a decimal mark.
      text = /^\d+,\d{1,2}$/.test(text) ? text.replace(',', '.') : text.replaceAll(',', '')
    } else if (text.indexOf('.') !== dot) {
      // Several dots can only be thousands.
      text = text.replaceAll('.', '')
    }
    if (text === '') return null
    amount = Number(text)
  } else {
    return null
  }
  if (!Number.isFinite(amount) || amount < 0 || amount > MAX_PRICE) return null
  return Math.round(amount * 100) / 100
}

function parseCurrency(value) {
  if (typeof value !== 'string') return null
  const code = value.trim().toUpperCase()
  return /^[A-Z]{3}$/.test(code) ? code : null
}

const asList = (value) => (Array.isArray(value) ? value : value == null ? [] : [value])

function isProduct(node) {
  return asList(node['@type']).some((type) => typeof type === 'string' && /(^|[/#:])Product$/.test(type))
}

/** Every Product in a JSON-LD document, however deep it is nested (@graph, mainEntity, lists). */
function findProducts(root) {
  const products = []
  const queue = [root]
  for (let visited = 0; queue.length > 0 && visited < MAX_NODES; visited += 1) {
    const node = queue.shift()
    if (node === null || typeof node !== 'object') continue
    if (!Array.isArray(node) && isProduct(node)) products.push(node)
    queue.push(...Object.values(node))
  }
  return products
}

function offerPrice(product) {
  for (const offer of asList(product.offers)) {
    if (offer === null || typeof offer !== 'object') continue
    const specs = asList(offer.priceSpecification).filter((spec) => spec && typeof spec === 'object')
    for (const source of [offer, ...specs]) {
      const price = parsePrice(source.price ?? source.lowPrice)
      if (price !== null) return { price, currency: parseCurrency(source.priceCurrency ?? offer.priceCurrency) }
    }
  }
  return null
}

function fromJsonLd(html) {
  const found = { name: null, price: null, currency: null }
  const scripts = html.matchAll(
    /<script\b[^>]*\btype\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi,
  )
  for (const [, text] of scripts) {
    let data
    try {
      data = JSON.parse(text)
    } catch {
      continue
    }
    for (const product of findProducts(data)) {
      found.name ??= cleanName(product.name)
      if (found.price === null) Object.assign(found, offerPrice(product))
      if (found.name !== null && found.price !== null) return found
    }
  }
  return found
}

/** The page's <meta> tags: their content, keyed by property, name or itemprop. First one wins. */
function metaTags(html) {
  const tags = new Map()
  for (const [, body] of html.matchAll(/<meta\b([^>]*)>/gi)) {
    const attributes = {}
    const pattern = /([^\s"'<>/=]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g
    for (const [, name, double, single, bare] of body.matchAll(pattern)) {
      attributes[name.toLowerCase()] ??= double ?? single ?? bare
    }
    const key = attributes.property ?? attributes.name ?? attributes.itemprop
    if (key && attributes.content !== undefined && !tags.has(key.toLowerCase())) {
      tags.set(key.toLowerCase(), attributes.content)
    }
  }
  return tags
}

function first(tags, keys, parse) {
  for (const key of keys) {
    const value = tags.has(key) ? parse(tags.get(key)) : null
    if (value !== null) return value
  }
  return null
}

/** What the page says about the product: { name, price, currency }, each null when not found. */
export function extractProduct(html) {
  const found = fromJsonLd(html)
  const tags = metaTags(html)

  found.name ??= first(tags, ['og:title', 'twitter:title'], cleanName)
  found.name ??= cleanName(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1])

  if (found.price === null) {
    const amount = (text) => parsePrice(decodeEntities(text))
    found.price = first(tags, ['product:price:amount', 'og:price:amount', 'price'], amount)
    found.currency = first(tags, ['product:price:currency', 'og:price:currency', 'pricecurrency'], parseCurrency)
  }
  if (found.price === null) found.currency = null
  return found
}
