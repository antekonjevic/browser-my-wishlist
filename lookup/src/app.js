import { extractProduct } from './extract.js'
import { LookupError, fetchPage as fetchPublicPage } from './fetchPage.js'

/*
 * The HTTP side of the lookup service.
 *
 *   POST /lookup, the address as the body   → { "name": …, "price": …, "currency": … },
 *                                             each null if unknown
 *   GET /health                             → "ok"
 *
 * The address travels in the body, not in the query string, so that a reverse proxy's access
 * log doesn't record which links people look up. Only the product's name and price ever come
 * back, never the page itself, so the service is of no use for reading other sites through it.
 * Nothing about a request is logged or kept.
 */

const MAX_BODY = 4096

const STATUS = {
  'bad-url': 400,
  'blocked-host': 400,
  'not-a-page': 422,
  'fetch-failed': 502,
  'not-found': 502,
  refused: 502,
  timeout: 504,
}

/** The request's body as text, or null when it is longer than an address has any need to be. */
async function readBody(request) {
  const chunks = []
  let size = 0
  for await (const chunk of request) {
    size += chunk.length
    if (size > MAX_BODY) return null
    chunks.push(chunk)
  }
  return Buffer.concat(chunks).toString('utf8').trim()
}

/**
 * Counts requests per client in fixed windows. `allow` is false once a window is used up.
 * A client is forgotten the moment its window ends: PRIVACY.md promises it.
 */
export function createRateLimit({ max, windowMs }) {
  const windows = new Map()
  return {
    /** How many clients are remembered right now. */
    size: () => windows.size,
    allow(client) {
      let window = windows.get(client)
      if (!window) {
        window = { count: 0, resetAt: Date.now() + windowMs }
        windows.set(client, window)
        // unref: a waiting timer must not keep the service from stopping.
        setTimeout(() => windows.delete(client), windowMs).unref()
      }
      window.count += 1
      return {
        allowed: window.count <= max,
        retryAfter: Math.ceil((window.resetAt - Date.now()) / 1000),
      }
    },
  }
}

export function createApp({
  allowedOrigins,
  fetchPage = fetchPublicPage,
  rateLimit = createRateLimit({ max: 30, windowMs: 10 * 60 * 1000 }),
  maxConcurrent = 8,
  // Behind a reverse proxy the client's address is the last one in X-Forwarded-For.
  trustProxy = false,
}) {
  let running = 0

  function send(response, status, body, headers = {}) {
    const text = typeof body === 'string' ? body : JSON.stringify(body)
    response.writeHead(status, {
      'Content-Type': typeof body === 'string' ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...headers,
    })
    response.end(text)
  }

  function clientOf(request) {
    const forwarded = trustProxy ? request.headers['x-forwarded-for'] : undefined
    return forwarded?.split(',').pop().trim() || request.socket.remoteAddress
  }

  // Never rejects: every way out sends an answer, so it can be handed to http.createServer.
  return async function handle(request, response) {
    let pathname
    try {
      pathname = new URL(request.url, 'http://service').pathname
    } catch {
      send(response, 400, { error: 'bad-request' })
      return
    }

    if (pathname === '/health' && request.method === 'GET') {
      send(response, 200, 'ok')
      return
    }
    if (pathname !== '/lookup') {
      send(response, 404, { error: 'not-found' })
      return
    }

    // Browsers send Origin with every request to another site, so only the wishlist's own
    // pages get an answer they are allowed to read. Other programs can fake the header; the
    // rate limit and the name-and-price-only answer are what hold against those.
    const origin = request.headers.origin
    if (!allowedOrigins.includes(origin)) {
      send(response, 403, { error: 'forbidden-origin' })
      return
    }
    const cors = { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' }

    if (request.method === 'OPTIONS') {
      send(response, 204, '', { ...cors, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Max-Age': '86400' })
      return
    }
    if (request.method !== 'POST') {
      send(response, 405, { error: 'method-not-allowed' }, { ...cors, Allow: 'POST' })
      return
    }

    const { allowed, retryAfter } = rateLimit.allow(clientOf(request))
    if (!allowed) {
      send(response, 429, { error: 'rate-limited' }, { ...cors, 'Retry-After': String(retryAfter) })
      return
    }
    if (running >= maxConcurrent) {
      send(response, 503, { error: 'busy' }, { ...cors, 'Retry-After': '5' })
      return
    }

    running += 1
    try {
      const address = await readBody(request)
      if (address === null) throw new LookupError('bad-url', 'The address is too long.')
      const html = await fetchPage(address)
      send(response, 200, extractProduct(html), cors)
    } catch (error) {
      if (error instanceof LookupError) {
        send(response, STATUS[error.code] ?? 502, { error: error.code }, cors)
      } else {
        send(response, 500, { error: 'internal' }, cors)
      }
    } finally {
      running -= 1
    }
  }
}
