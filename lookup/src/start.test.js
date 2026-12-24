import { once } from 'node:events'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { readSettings, start } from './start.js'

describe('readSettings', () => {
  it('has defaults for a developer machine', () => {
    expect(readSettings({})).toEqual({
      allowedOrigins: ['http://localhost:5173', 'http://localhost:4173'],
      port: 8787,
      host: '127.0.0.1',
      trustProxy: false,
      rateLimit: 30,
      userAgent: undefined,
    })
  })

  it('reads every setting from the environment', () => {
    const settings = readSettings({
      ALLOWED_ORIGINS: ' https://wishlist.example/ , https://other.example,, ',
      PORT: '9000',
      HOST: '0.0.0.0',
      TRUST_PROXY: '1',
      RATE_LIMIT: '5',
      USER_AGENT: 'TestAgent/1.0',
    })
    expect(settings).toEqual({
      allowedOrigins: ['https://wishlist.example', 'https://other.example'],
      port: 9000,
      host: '0.0.0.0',
      trustProxy: true,
      rateLimit: 5,
      userAgent: 'TestAgent/1.0',
    })
  })

  it('trusts a proxy only when told to with a 1', () => {
    expect(readSettings({ TRUST_PROXY: 'true' }).trustProxy).toBe(false)
    expect(readSettings({ TRUST_PROXY: '0' }).trustProxy).toBe(false)
  })
})

describe('start', () => {
  let server

  afterEach(() => {
    vi.restoreAllMocks()
    server.closeAllConnections()
    server.close()
  })

  it('serves with the settings it is given', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    server = start({ PORT: '0', ALLOWED_ORIGINS: 'https://wishlist.example', RATE_LIMIT: '1' })
    await once(server, 'listening')
    const { port } = server.address()
    const base = `http://127.0.0.1:${port}`

    expect(log).toHaveBeenCalledWith(`Lookup service on http://127.0.0.1:${port}, for https://wishlist.example`)
    expect(server.requestTimeout).toBe(15_000)
    expect(server.headersTimeout).toBe(10_000)

    const health = await fetch(`${base}/health`)
    expect(await health.text()).toBe('ok')

    // A real lookup, stopped by the real address check before it reaches the network.
    const ask = () =>
      fetch(`${base}/lookup`, {
        method: 'POST',
        headers: { Origin: 'https://wishlist.example' },
        body: 'http://169.254.169.254/latest/meta-data/',
      })
    const first = await ask()
    expect(first.status).toBe(400)
    expect(await first.json()).toEqual({ error: 'blocked-host' })
    // RATE_LIMIT is 1.
    expect((await ask()).status).toBe(429)
  })
})
