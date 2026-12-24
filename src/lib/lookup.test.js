import { afterEach, describe, expect, it, vi } from 'vitest'
import { lookupProduct } from './lookup.js'

const ENDPOINT = 'https://lookup.example/lookup'

function answering(status, body) {
  const calls = []
  const fetch = async (url, options) => {
    calls.push({ url, options })
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => {
        if (typeof body === 'string') throw new SyntaxError('Not JSON.')
        return body
      },
    }
  }
  return { fetch, calls }
}

const lookup = (fetch, url = 'https://shop.example/kettle') => lookupProduct(url, { endpoint: ENDPOINT, fetch })

describe('lookupProduct', () => {
  it('sends the link, and nothing that says who is asking', async () => {
    const { fetch, calls } = answering(200, { name: 'Kettle', price: 25, currency: 'EUR' })
    await lookup(fetch, 'https://shop.example/kettle?colour=red&size=1')

    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe('https://lookup.example/lookup')
    expect(calls[0].options).toMatchObject({
      method: 'POST',
      body: 'https://shop.example/kettle?colour=red&size=1',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    })
  })

  it('returns the name, price and currency', async () => {
    const { fetch } = answering(200, { name: '  Kettle ', price: 25.5, currency: 'EUR' })
    expect(await lookup(fetch)).toEqual({ name: 'Kettle', price: 25.5, currency: 'EUR' })
  })

  it('returns what there is when the page says only part of it', async () => {
    expect(await lookup(answering(200, { name: 'Kettle', price: null, currency: null }).fetch)).toEqual({
      name: 'Kettle',
      price: null,
      currency: null,
    })
    expect(await lookup(answering(200, { name: null, price: 25, currency: null }).fetch)).toEqual({
      name: '',
      price: 25,
      currency: null,
    })
  })

  it('takes only what has the right shape', async () => {
    const odd = { name: 'x'.repeat(500), price: '25', currency: 'euros', extra: '<script>' }
    expect(await lookup(answering(200, odd).fetch)).toEqual({
      name: 'x'.repeat(120),
      price: null,
      currency: null,
    })
    const negative = { name: 'Kettle', price: -1, currency: 'EUR' }
    expect(await lookup(answering(200, negative).fetch)).toEqual({ name: 'Kettle', price: null, currency: null })
  })

  it.each([
    [{ name: null, price: null, currency: null }],
    [{}],
    [null],
    ['<html>not json</html>'],
  ])('says so when the answer %j holds nothing', async (body) => {
    await expect(lookup(answering(200, body).fetch)).rejects.toThrow("doesn't say what the product is")
  })

  it.each([
    [400, 'bad-url', "can't be read"],
    [400, 'blocked-host', "can't be read"],
    [422, 'not-a-page', "isn't a web page"],
    [502, 'fetch-failed', "couldn't be read"],
    [502, 'not-found', "doesn't exist"],
    [502, 'refused', "doesn't let other programs"],
    [504, 'timeout', 'took too long'],
    [429, 'rate-limited', 'a lot of lookups'],
    [503, 'busy', 'busy'],
    [500, 'internal', "couldn't be looked up"],
  ])('explains a %i %s', async (status, error, message) => {
    await expect(lookup(answering(status, { error }).fetch)).rejects.toThrow(message)
  })

  it('explains a failure that is not JSON', async () => {
    await expect(lookup(answering(502, 'Bad Gateway').fetch)).rejects.toThrow("couldn't be looked up")
  })

  it('explains a service that cannot be reached', async () => {
    const fetch = async () => {
      throw new TypeError('Failed to fetch')
    }
    await expect(lookup(fetch)).rejects.toThrow("couldn't be reached")
  })

  it('passes on a cancelled lookup as it is', async () => {
    const fetch = async () => {
      throw new DOMException('Cancelled.', 'AbortError')
    }
    await expect(lookup(fetch)).rejects.toMatchObject({ name: 'AbortError' })
  })
})

describe('the lookup setting', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  async function loadWith(address) {
    vi.resetModules()
    vi.stubEnv('VITE_LOOKUP_URL', address)
    return import('./lookup.js')
  }

  it('is off when the build has no address for the service', async () => {
    expect(await loadWith('')).toMatchObject({ LOOKUP_URL: '', lookupEnabled: false })
    expect(await loadWith(undefined)).toMatchObject({ LOOKUP_URL: '', lookupEnabled: false })
  })

  it('is on when it has one, and asks there', async () => {
    const lookup = await loadWith('https://lookup.example/lookup')
    expect(lookup).toMatchObject({ LOOKUP_URL: 'https://lookup.example/lookup', lookupEnabled: true })

    const asked = []
    vi.stubGlobal('fetch', async (url) => {
      asked.push(url)
      return { ok: true, json: async () => ({ name: 'Kettle', price: null, currency: null }) }
    })
    expect(await lookup.lookupProduct('https://shop.example/kettle')).toMatchObject({ name: 'Kettle' })
    expect(asked).toEqual(['https://lookup.example/lookup'])
  })
})
