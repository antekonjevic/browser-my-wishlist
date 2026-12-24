import http from 'node:http'
import zlib from 'node:zlib'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { LookupError, checkUrl, decodeHtml, fetchPage, pinTo, requestPage } from './fetchPage.js'

const PUBLIC = [{ address: '93.184.215.14', family: 4 }]
const html = (text) => ({ status: 200, headers: { 'content-type': 'text/html' }, body: Buffer.from(text) })
const redirect = (location) => ({ status: 302, headers: { location }, body: null })

async function codeOf(promise) {
  try {
    await promise
  } catch (error) {
    expect(error).toBeInstanceOf(LookupError)
    return error.code
  }
  return 'no error'
}

describe('checkUrl', () => {
  it('accepts plain http and https addresses', () => {
    expect(checkUrl('https://example.com/boots?size=44').href).toBe('https://example.com/boots?size=44')
    expect(checkUrl('http://example.com').protocol).toBe('http:')
  })

  it.each([
    '',
    'example.com',
    'ftp://example.com/',
    'file:///etc/passwd',
    'javascript:alert(1)',
    'https://example.com:8443/',
    'http://example.com:22/',
    'https://user:secret@example.com/',
    `https://example.com/${'a'.repeat(2000)}`,
  ])('refuses %j', (address) => {
    expect(() => checkUrl(address)).toThrow(LookupError)
  })
})

describe('fetchPage', () => {
  it('returns the page', async () => {
    const page = await fetchPage('https://example.com/', {
      resolve: async () => PUBLIC,
      request: async () => html('<title>Hello</title>'),
    })
    expect(page).toBe('<title>Hello</title>')
  })

  it('connects only to the addresses it checked', async () => {
    let used
    await fetchPage('https://example.com/', {
      resolve: async () => PUBLIC,
      request: async (url, addresses) => {
        used = addresses
        return html('')
      },
    })
    expect(used).toEqual(PUBLIC)
  })

  it('tries each address once, however often the resolver repeats it', async () => {
    let used
    await fetchPage('https://example.com/', {
      resolve: async () => [...PUBLIC, ...PUBLIC],
      request: async (url, addresses) => {
        used = addresses
        return html('')
      },
    })
    expect(used).toEqual(PUBLIC)
  })

  it.each([
    ['a loopback address', 'http://127.0.0.1/'],
    ['a private address', 'http://192.168.1.1/admin'],
    ['the cloud metadata address', 'http://169.254.169.254/latest/meta-data/'],
    ['an IPv6 loopback address', 'http://[::1]/'],
    ['a decimal IP address', 'http://2130706433/'],
    ['a hexadecimal IP address', 'http://0x7f.0.0.1/'],
    ['an IPv4 address written as IPv6', 'http://[::ffff:10.0.0.1]/'],
  ])('refuses %s without asking for it', async (_, address) => {
    const request = async () => {
      throw new Error('must not be requested')
    }
    expect(await codeOf(fetchPage(address, { request }))).toBe('blocked-host')
  })

  it('refuses a name that resolves to a private address, even next to a public one', async () => {
    const resolve = async () => [...PUBLIC, { address: '10.0.0.5', family: 4 }]
    const request = async () => {
      throw new Error('must not be requested')
    }
    expect(await codeOf(fetchPage('https://sneaky.example/', { resolve, request }))).toBe('blocked-host')
  })

  it('follows a redirect and checks where it leads', async () => {
    const seen = []
    const request = async (url) => {
      seen.push(url.href)
      return url.pathname === '/old' ? redirect('/new') : html('moved here')
    }
    expect(await fetchPage('https://example.com/old', { resolve: async () => PUBLIC, request })).toBe('moved here')
    expect(seen).toEqual(['https://example.com/old', 'https://example.com/new'])
  })

  it.each([
    ['a private address', 'http://127.0.0.1/secret', 'blocked-host'],
    ['another port', 'https://example.com:6379/', 'bad-url'],
    ['another scheme', 'file:///etc/passwd', 'bad-url'],
  ])('refuses a redirect to %s', async (_, location, code) => {
    let requests = 0
    const request = async () => {
      requests += 1
      return redirect(location)
    }
    expect(await codeOf(fetchPage('https://example.com/', { resolve: async () => PUBLIC, request }))).toBe(code)
    expect(requests).toBe(1)
  })

  it('refuses a host that has no address at all', async () => {
    expect(await codeOf(fetchPage('https://empty.example/', { resolve: async () => [] }))).toBe('blocked-host')
  })

  it('checks with the real resolver and the real limits when given nothing else', async () => {
    // Neither needs the network: one is an address already, the other is in the hosts file.
    expect(await codeOf(fetchPage('http://127.0.0.1/'))).toBe('blocked-host')
    expect(await codeOf(fetchPage('http://localhost/'))).toBe('blocked-host')
  })

  it('reports a redirect that leads nowhere', async () => {
    const resolve = async () => PUBLIC
    expect(await codeOf(fetchPage('https://example.com/', { resolve, request: async () => redirect('http://') }))).toBe('fetch-failed')
    const noLocation = async () => ({ status: 302, headers: {}, body: null })
    expect(await codeOf(fetchPage('https://example.com/', { resolve, request: noLocation }))).toBe('fetch-failed')
  })

  it('gives up on a redirect loop', async () => {
    let requests = 0
    const request = async () => {
      requests += 1
      return redirect('/again')
    }
    expect(await codeOf(fetchPage('https://example.com/', { resolve: async () => PUBLIC, request }))).toBe('fetch-failed')
    expect(requests).toBe(5)
  })

  it('reports an error page, something that is not a page, and a site that is not there', async () => {
    const resolve = async () => PUBLIC
    const options = (request) => ({ resolve, request })
    expect(await codeOf(fetchPage('https://example.com/', options(async () => ({ status: 500, headers: {}, body: null }))))).toBe('fetch-failed')
    for (const [status, code] of [[401, 'refused'], [403, 'refused'], [429, 'refused'], [404, 'not-found'], [410, 'not-found']]) {
      expect(await codeOf(fetchPage('https://example.com/', options(async () => ({ status, headers: {}, body: null }))))).toBe(code)
    }
    expect(await codeOf(fetchPage('https://example.com/a.pdf', options(async () => ({ status: 200, headers: {}, body: null }))))).toBe('not-a-page')
    expect(await codeOf(fetchPage('https://example.com/', options(async () => { throw new Error('ECONNREFUSED') })))).toBe('fetch-failed')
    expect(await codeOf(fetchPage('https://nowhere.example/', { resolve: async () => { throw new Error('ENOTFOUND') } }))).toBe('fetch-failed')
  })

  it('stops waiting at the deadline', async () => {
    const request = (url, addresses, { signal }) =>
      new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason)))
    const slow = fetchPage('https://example.com/', { resolve: async () => PUBLIC, request, timeoutMs: 20 })
    expect(await codeOf(slow)).toBe('timeout')
  })
})

describe('decodeHtml', () => {
  it('uses the charset from the header, then from the page, then UTF-8', () => {
    const latin2 = Buffer.from([0xc8, 0x61, 0x6a]) // "Čaj" in ISO-8859-2
    expect(decodeHtml(latin2, 'text/html; charset=iso-8859-2')).toBe('Čaj')
    const page = Buffer.concat([Buffer.from('<meta charset="iso-8859-2">'), latin2])
    expect(decodeHtml(page, 'text/html')).toBe('<meta charset="iso-8859-2">Čaj')
    expect(decodeHtml(Buffer.from('Čaj'), 'text/html')).toBe('Čaj')
    expect(decodeHtml(Buffer.from('Čaj'), 'text/html; charset=made-up')).toBe('Čaj')
    expect(decodeHtml(Buffer.from('Čaj'))).toBe('Čaj')
  })
})

describe('pinTo', () => {
  const addresses = [
    { address: '93.184.215.14', family: 4 },
    { address: '2606:4700::1111', family: 6 },
  ]

  it('answers with every address when all are asked for', () => {
    let answer
    pinTo(addresses)('anything.example', { all: true }, (...args) => {
      answer = args
    })
    expect(answer).toEqual([null, addresses])
  })

  it('answers with the first address when one is asked for', () => {
    let answer
    pinTo(addresses)('anything.example', {}, (...args) => {
      answer = args
    })
    expect(answer).toEqual([null, '93.184.215.14', 4])
  })
})

// The real request, against a server on this machine. fetchPage would refuse the address, which
// is the point of it, so these call requestPage directly.
describe('requestPage', () => {
  let server
  let base
  const LOCAL = [{ address: '127.0.0.1', family: 4 }]

  beforeAll(async () => {
    server = http.createServer((request, response) => {
      if (request.url === '/plain') {
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
        response.end(`<title>${request.headers['user-agent']}</title>`)
      } else if (request.url === '/gzip') {
        response.writeHead(200, { 'Content-Type': 'text/html', 'Content-Encoding': 'gzip' })
        response.end(zlib.gzipSync('<title>Packed</title>'))
      } else if (request.url === '/x-gzip') {
        response.writeHead(200, { 'Content-Type': 'text/html', 'Content-Encoding': 'x-gzip' })
        response.end(zlib.gzipSync('<title>Packed the old way</title>'))
      } else if (request.url === '/deflate') {
        response.writeHead(200, { 'Content-Type': 'text/html', 'Content-Encoding': 'deflate' })
        response.end(zlib.deflateSync('<title>Deflated</title>'))
      } else if (request.url === '/brotli') {
        response.writeHead(200, { 'Content-Type': 'text/html', 'Content-Encoding': 'br' })
        response.end(zlib.brotliCompressSync('<title>Brotli</title>'))
      } else if (request.url === '/broken') {
        response.writeHead(200, { 'Content-Type': 'text/html', 'Content-Encoding': 'gzip' })
        response.end('this is not gzip')
      } else if (request.url === '/untyped') {
        response.writeHead(200)
        response.end('who knows what')
      } else if (request.url === '/cut-off') {
        // Promises 1000 bytes, sends 12 and hangs up.
        response.writeHead(200, { 'Content-Type': 'text/html', 'Content-Length': '1000' })
        response.write('<title>Half')
        setTimeout(() => response.destroy(), 20)
      } else if (request.url === '/huge') {
        response.writeHead(200, { 'Content-Type': 'text/html' })
        const chunk = 'x'.repeat(64 * 1024)
        const more = () => {
          while (response.write(chunk)) {
            // Keep writing until the reader stops.
          }
        }
        response.on('drain', more)
        more()
      } else if (request.url === '/image') {
        response.writeHead(200, { 'Content-Type': 'image/png' })
        response.end('not html')
      } else {
        response.writeHead(302, { Location: '/plain' })
        response.end()
      }
    })
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    base = `http://localhost:${server.address().port}`
  })

  afterAll(() => {
    server.closeAllConnections()
    server.close()
  })

  it('speaks TLS to an https address', async () => {
    // The server here speaks plain HTTP, so the handshake fails. Without TLS it would answer.
    const port = server.address().port
    await expect(requestPage(new URL(`https://localhost:${port}/plain`), LOCAL)).rejects.toThrow()
  })

  it('reads a page and says who is asking', async () => {
    const { status, body } = await requestPage(new URL(`${base}/plain`), LOCAL)
    expect(status).toBe(200)
    expect(body.toString()).toBe('<title>MyWishlistLookup/1.0 (link preview)</title>')
  })

  it('unpacks a compressed page', async () => {
    const { body } = await requestPage(new URL(`${base}/gzip`), LOCAL)
    expect(body.toString()).toBe('<title>Packed</title>')
  })

  it.each([
    ['/x-gzip', '<title>Packed the old way</title>'],
    ['/deflate', '<title>Deflated</title>'],
    ['/brotli', '<title>Brotli</title>'],
  ])('unpacks %s', async (path, page) => {
    const { body } = await requestPage(new URL(`${base}${path}`), LOCAL)
    expect(body.toString()).toBe(page)
  })

  it('keeps what it read of a page that is packed badly or cut off', async () => {
    expect((await requestPage(new URL(`${base}/broken`), LOCAL)).body.toString()).toBe('')
    expect((await requestPage(new URL(`${base}/cut-off`), LOCAL)).body.toString()).toBe('<title>Half')
  })

  it('does not read a page that does not say what it is', async () => {
    expect((await requestPage(new URL(`${base}/untyped`), LOCAL)).body).toBeNull()
  })

  it('uses the name it is told to go by', async () => {
    const { body } = await requestPage(new URL(`${base}/plain`), LOCAL, { userAgent: 'SomethingElse/2.0' })
    expect(body.toString()).toBe('<title>SomethingElse/2.0</title>')
  })

  it('fails when nothing answers', async () => {
    const closed = http.createServer()
    await new Promise((resolve) => closed.listen(0, '127.0.0.1', resolve))
    const { port } = closed.address()
    await new Promise((resolve) => closed.close(resolve))
    await expect(requestPage(new URL(`http://localhost:${port}/`), LOCAL)).rejects.toThrow()
  })

  it('stops reading an endless page at the size limit', async () => {
    const { body } = await requestPage(new URL(`${base}/huge`), LOCAL)
    expect(body.length).toBeGreaterThanOrEqual(3 * 1024 * 1024)
    expect(body.length).toBeLessThan(4 * 1024 * 1024)
  })

  it('does not read what is not HTML, and does not follow redirects itself', async () => {
    expect((await requestPage(new URL(`${base}/image`), LOCAL)).body).toBeNull()
    const moved = await requestPage(new URL(`${base}/moved`), LOCAL)
    expect(moved.status).toBe(302)
    expect(moved.headers.location).toBe('/plain')
  })

  it('goes to the pinned address, whatever the name would resolve to', async () => {
    const port = new URL(base).port
    const { status } = await requestPage(new URL(`http://shop.example:${port}/plain`), LOCAL)
    expect(status).toBe(200)
  })
})
