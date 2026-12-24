import http from 'node:http'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, createRateLimit } from './app.js'
import { LookupError } from './fetchPage.js'

const SITE = 'https://wishlist.example'
const PAGE = '<meta property="og:title" content="Kettle"><meta property="og:price:amount" content="25">'

let server

async function start(options = {}) {
  const app = createApp({ allowedOrigins: [SITE], fetchPage: async () => PAGE, ...options })
  server = http.createServer(app)
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}`
  return (path, { origin = SITE, ...init } = {}) =>
    fetch(`${base}${path}`, { ...init, headers: { ...(origin && { Origin: origin }), ...init.headers } })
}

// A lookup: the address goes in the body of a POST.
const lookup = (address = 'https://shop.example/kettle', init = {}) => [
  '/lookup',
  { method: 'POST', body: address, ...init },
]

afterEach(() => {
  server?.closeAllConnections()
  server?.close()
})

describe('the lookup service', () => {
  it('answers with the name and price, readable by the wishlist only', async () => {
    let asked
    const get = await start({
      fetchPage: async (address) => {
        asked = address
        return PAGE
      },
    })
    const response = await get(...lookup('https://shop.example/kettle?colour=red&size=1'))

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ name: 'Kettle', price: 25, currency: null })
    expect(asked).toBe('https://shop.example/kettle?colour=red&size=1')
    expect(response.headers.get('access-control-allow-origin')).toBe(SITE)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(response.headers.get('content-type')).toBe('application/json; charset=utf-8')
  })

  it('refuses other sites and requests without an origin, before fetching anything', async () => {
    let fetched = false
    const get = await start({
      fetchPage: async () => {
        fetched = true
        return PAGE
      },
    })
    for (const origin of ['https://evil.example', null]) {
      const response = await get(...lookup(undefined, { origin }))
      expect(response.status).toBe(403)
      expect(response.headers.get('access-control-allow-origin')).toBeNull()
    }
    expect(fetched).toBe(false)
  })

  it.each([
    ['bad-url', 400],
    ['blocked-host', 400],
    ['not-a-page', 422],
    ['fetch-failed', 502],
    ['not-found', 502],
    ['refused', 502],
    ['timeout', 504],
  ])('reports %s as %i', async (code, status) => {
    const get = await start({
      fetchPage: async () => {
        throw new LookupError(code, 'Why it failed.')
      },
    })
    const response = await get(...lookup())
    expect(response.status).toBe(status)
    expect(await response.json()).toEqual({ error: code })
    expect(response.headers.get('access-control-allow-origin')).toBe(SITE)
  })

  it('hides the details of an unexpected failure', async () => {
    const get = await start({
      fetchPage: async () => {
        throw new Error('stack trace with secrets')
      },
    })
    const response = await get(...lookup())
    expect(response.status).toBe(500)
    expect(await response.text()).toBe('{"error":"internal"}')
  })

  it('limits how many lookups one visitor gets', async () => {
    const get = await start({ rateLimit: createRateLimit({ max: 2, windowMs: 60_000 }) })
    expect((await get(...lookup())).status).toBe(200)
    expect((await get(...lookup())).status).toBe(200)
    const third = await get(...lookup())
    expect(third.status).toBe(429)
    expect(Number(third.headers.get('retry-after'))).toBeGreaterThan(0)
  })

  it('counts visitors by the proxy-reported address only when told to trust the proxy', async () => {
    const forwarded = (address) => ({ headers: { 'X-Forwarded-For': `1.1.1.1, ${address}` } })

    let get = await start({ trustProxy: true, rateLimit: createRateLimit({ max: 1, windowMs: 60_000 }) })
    expect((await get(...lookup(undefined, forwarded('203.0.113.7')))).status).toBe(200)
    expect((await get(...lookup(undefined, forwarded('203.0.113.8')))).status).toBe(200)
    expect((await get(...lookup(undefined, forwarded('203.0.113.7')))).status).toBe(429)
    server.closeAllConnections()
    server.close()

    get = await start({ rateLimit: createRateLimit({ max: 1, windowMs: 60_000 }) })
    expect((await get(...lookup(undefined, forwarded('203.0.113.7')))).status).toBe(200)
    expect((await get(...lookup(undefined, forwarded('203.0.113.8')))).status).toBe(429)
  })

  it('turns visitors away while too many lookups are running', async () => {
    let release
    const waiting = new Promise((resolve) => {
      release = resolve
    })
    const get = await start({ maxConcurrent: 1, fetchPage: () => waiting.then(() => PAGE) })
    const first = get(...lookup())
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect((await get(...lookup())).status).toBe(503)
    release()
    expect((await first).status).toBe(200)
    expect((await get(...lookup())).status).toBe(200)
  })

  it('refuses a body too long to be an address, without fetching', async () => {
    let fetched = false
    const get = await start({
      fetchPage: async () => {
        fetched = true
        return PAGE
      },
    })
    const response = await get(...lookup(`https://shop.example/${'a'.repeat(5000)}`))
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'bad-url' })
    expect(fetched).toBe(false)
  })

  it('counts by the connection when a trusted proxy sends no address', async () => {
    const get = await start({ trustProxy: true, rateLimit: createRateLimit({ max: 1, windowMs: 60_000 }) })
    expect((await get(...lookup())).status).toBe(200)
    expect((await get(...lookup())).status).toBe(429)
  })

  it('reports a failure it has no status for as a bad gateway', async () => {
    const get = await start({
      fetchPage: async () => {
        throw new LookupError('something-new', 'A code added later.')
      },
    })
    const response = await get(...lookup())
    expect(response.status).toBe(502)
    expect(await response.json()).toEqual({ error: 'something-new' })
  })

  it('fetches for real, within its limits, when no fetcher is given', async () => {
    const get = await start({ fetchPage: undefined })
    const response = await get(...lookup('http://127.0.0.1/'))
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'blocked-host' })
  })

  it('answers a request line it cannot parse, without failing', async () => {
    const sent = {}
    const response = {
      writeHead: (status) => {
        sent.status = status
      },
      end: (body) => {
        sent.body = body
      },
    }
    const app = createApp({ allowedOrigins: [SITE] })
    await app({ url: '//[', method: 'GET', headers: {} }, response)
    expect(sent).toEqual({ status: 400, body: '{"error":"bad-request"}' })
  })

  it('answers the health check and nothing else', async () => {
    const get = await start()
    const health = await get('/health', { origin: null })
    expect(health.status).toBe(200)
    expect(await health.text()).toBe('ok')
    expect((await get('/')).status).toBe(404)
    expect((await get('/lookup?url=https://shop.example/kettle')).status).toBe(405)
    expect((await get('/lookup', { method: 'OPTIONS' })).status).toBe(204)
  })
})

describe('createRateLimit', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('starts a new window when the old one has passed', () => {
    const limit = createRateLimit({ max: 1, windowMs: 1000 })
    expect(limit.allow('a').allowed).toBe(true)
    expect(limit.allow('a')).toEqual({ allowed: false, retryAfter: 1 })
    expect(limit.allow('b').allowed).toBe(true)
    vi.advanceTimersByTime(1000)
    expect(limit.allow('a').allowed).toBe(true)
  })

  it('forgets each visitor when their window ends, with no further requests needed', () => {
    const limit = createRateLimit({ max: 1, windowMs: 1000 })
    limit.allow('first')
    vi.advanceTimersByTime(400)
    limit.allow('second')
    // Asking again does not make the service remember a visitor for longer.
    limit.allow('first')
    expect(limit.size()).toBe(2)

    vi.advanceTimersByTime(600)
    expect(limit.size()).toBe(1)
    vi.advanceTimersByTime(400)
    expect(limit.size()).toBe(0)
  })
})
