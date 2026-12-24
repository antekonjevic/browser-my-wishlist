import { lookup } from 'node:dns/promises'
import http from 'node:http'
import https from 'node:https'
import { isIP } from 'node:net'
import zlib from 'node:zlib'
import { isPublicAddress } from './address.js'

/*
 * Fetches one web page for the lookup, with the limits that make that safe to offer:
 * only http(s) on the default ports, only public addresses, a few redirects each checked
 * again, HTML only, a size cap and one deadline for the whole thing.
 */

const MAX_URL = 2000
const MAX_REDIRECTS = 4
const MAX_BYTES = 3 * 1024 * 1024
const TIMEOUT_MS = 8000
const CONNECT_ATTEMPT_MS = 2000
// How a site says that it doesn't want to be read by a program, and that a page isn't there.
const REFUSED = [401, 403, 429]
const NOT_FOUND = [404, 410]
const DEFAULT_USER_AGENT = 'MyWishlistLookup/1.0 (link preview)'

/** A failure the caller can tell the visitor about. `code` is part of the service's API. */
export class LookupError extends Error {
  constructor(code, message) {
    super(message)
    this.code = code
  }
}

/** The address as a URL, if the service is willing to fetch it. */
export function checkUrl(text) {
  let url
  try {
    url = new URL(text)
  } catch {
    throw new LookupError('bad-url', 'Not a web address.')
  }
  if (text.length > MAX_URL) throw new LookupError('bad-url', 'The address is too long.')
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new LookupError('bad-url', 'Only http and https addresses are read.')
  }
  // Other ports would turn the service into a port scanner; logins have no place in a link.
  if (url.port !== '' || url.username !== '' || url.password !== '') {
    throw new LookupError('bad-url', 'Addresses with a port or a login are not read.')
  }
  return url
}

const resolveAll = (hostname) => lookup(hostname, { all: true })

/** The host's addresses. Refuses the host if even one of them is not on the public internet. */
async function publicAddresses(url, resolve) {
  // URL keeps the brackets around an IPv6 address.
  const host = url.hostname.replace(/^\[|\]$/g, '')
  let addresses
  if (isIP(host)) {
    addresses = [{ address: host, family: isIP(host) }]
  } else {
    try {
      addresses = await resolve(host)
    } catch {
      throw new LookupError('fetch-failed', 'The site could not be found.')
    }
  }
  if (addresses.length === 0 || !addresses.every(({ address }) => isPublicAddress(address))) {
    throw new LookupError('blocked-host', 'That address is not on the public internet.')
  }
  // Resolvers repeat themselves; each address needs trying once.
  const seen = new Set()
  return addresses.filter(({ address }) => !seen.has(address) && seen.add(address))
}

function decompressor(encoding) {
  switch ((encoding ?? '').trim().toLowerCase()) {
    case 'gzip':
    case 'x-gzip':
      return zlib.createGunzip()
    case 'deflate':
      return zlib.createInflate()
    case 'br':
      return zlib.createBrotliDecompress()
    default:
      return null
  }
}

/**
 * A stand-in for the DNS lookup that answers with `addresses` whatever the name: the form
 * Node's connections take as their `lookup` option.
 */
export function pinTo(addresses) {
  return (hostname, options, callback) => {
    if (options.all) callback(null, addresses)
    else callback(null, addresses[0].address, addresses[0].family)
  }
}

/**
 * One GET, connecting only to `addresses`: the name is not resolved a second time, so the
 * site cannot answer the check with a public address and the connection with a private one.
 * Resolves with { status, headers, body }; the body is read for HTML only, up to MAX_BYTES.
 */
export function requestPage(url, addresses, { signal, userAgent = DEFAULT_USER_AGENT } = {}) {
  return new Promise((resolve, reject) => {
    const request = (url.protocol === 'https:' ? https : http).request(url, {
      method: 'GET',
      lookup: pinTo(addresses),
      signal,
      // Node tries a host's addresses in turn and gives each 250 ms by default, which a slow
      // network (or a container without IPv6) doesn't always manage. The deadline still holds.
      autoSelectFamilyAttemptTimeout: CONNECT_ATTEMPT_MS,
      headers: {
        'User-Agent': userAgent,
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'en',
        'Accept-Encoding': 'gzip, br',
      },
    })
    request.on('error', reject)
    request.on('response', (response) => {
      const { statusCode: status, headers } = response
      const type = headers['content-type'] ?? ''
      const isHtml = /^\s*(text\/html|application\/xhtml\+xml)\b/i.test(type)
      if (status !== 200 || !isHtml) {
        response.destroy()
        resolve({ status, headers, body: null })
        return
      }

      const unpack = decompressor(headers['content-encoding'])
      const stream = unpack ? response.pipe(unpack) : response
      const chunks = []
      let size = 0
      const finish = () => resolve({ status, headers, body: Buffer.concat(chunks) })
      stream.on('data', (chunk) => {
        chunks.push(chunk)
        size += chunk.length
        // What matters is near the top of a page; the rest of a huge one is not needed.
        if (size >= MAX_BYTES) {
          response.destroy()
          finish()
        }
      })
      stream.on('end', finish)
      // A page cut off or packed badly still gives what was read before the fault.
      stream.on('error', finish)
      response.on('error', finish)
    })
    request.end()
  })
}

/** The page's text, decoded with the charset the server or the page itself declares. */
export function decodeHtml(body, contentType = '') {
  const declared =
    /charset\s*=\s*["']?([\w-]+)/i.exec(contentType)?.[1] ??
    /<meta\b[^>]*charset\s*=\s*["']?([\w-]+)/i.exec(body.subarray(0, 2048).toString('latin1'))?.[1]
  try {
    return new TextDecoder(declared ?? 'utf-8').decode(body)
  } catch {
    return new TextDecoder('utf-8').decode(body)
  }
}

/**
 * Fetches the page at `address` and returns its HTML. Follows redirects, checking every step
 * as strictly as the first. Throws a LookupError when the page can't or won't be read.
 */
export async function fetchPage(
  address,
  { resolve = resolveAll, request = requestPage, timeoutMs = TIMEOUT_MS, userAgent } = {},
) {
  const signal = AbortSignal.timeout(timeoutMs)
  let url = checkUrl(address)

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const addresses = await publicAddresses(url, resolve)
    let response
    try {
      response = await request(url, addresses, { signal, userAgent })
    } catch {
      if (signal.aborted) throw new LookupError('timeout', 'The site took too long to answer.')
      throw new LookupError('fetch-failed', 'The site could not be reached.')
    }

    const { status, headers, body } = response
    if (status >= 300 && status < 400 && headers.location) {
      let next
      try {
        next = new URL(headers.location, url).href
      } catch {
        throw new LookupError('fetch-failed', 'The site sent a redirect that leads nowhere.')
      }
      url = checkUrl(next)
      continue
    }
    if (REFUSED.includes(status)) throw new LookupError('refused', `The site refused with ${status}.`)
    if (NOT_FOUND.includes(status)) throw new LookupError('not-found', 'The site has no such page.')
    if (status !== 200) throw new LookupError('fetch-failed', `The site answered with ${status}.`)
    if (body === null) throw new LookupError('not-a-page', 'That address is not a web page.')
    return decodeHtml(body, headers['content-type'])
  }
  throw new LookupError('fetch-failed', 'The site redirected too many times.')
}
