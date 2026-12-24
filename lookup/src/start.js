import http from 'node:http'
import { createApp, createRateLimit } from './app.js'
import { fetchPage } from './fetchPage.js'

const DEV_ORIGINS = 'http://localhost:5173,http://localhost:4173'

/*
 * The service's settings, read from the environment:
 *
 *   ALLOWED_ORIGINS  Sites whose pages may use the service, comma-separated.
 *                    Default: the dev and preview servers on this machine.
 *   PORT             Default 8787.
 *   HOST             Default 127.0.0.1. Use 0.0.0.0 in a container.
 *   TRUST_PROXY      Set to 1 behind a reverse proxy, so the rate limit counts the visitor's
 *                    address from X-Forwarded-For and not the proxy's.
 *   RATE_LIMIT       Lookups per visitor in 10 minutes. Default 30.
 *   USER_AGENT       What the service calls itself to the sites it reads.
 */
export function readSettings(env) {
  return {
    allowedOrigins: (env.ALLOWED_ORIGINS ?? DEV_ORIGINS)
      .split(',')
      .map((origin) => origin.trim().replace(/\/$/, ''))
      .filter(Boolean),
    port: Number(env.PORT ?? 8787),
    host: env.HOST ?? '127.0.0.1',
    trustProxy: env.TRUST_PROXY === '1',
    rateLimit: Number(env.RATE_LIMIT ?? 30),
    userAgent: env.USER_AGENT || undefined,
  }
}

/** Starts the service with the settings in `env` and returns its server. */
export function start(env) {
  const { allowedOrigins, port, host, trustProxy, rateLimit, userAgent } = readSettings(env)

  const app = createApp({
    allowedOrigins,
    trustProxy,
    rateLimit: createRateLimit({ max: rateLimit, windowMs: 10 * 60 * 1000 }),
    fetchPage: (address) => fetchPage(address, { userAgent }),
  })

  const server = http.createServer(app)
  // A lookup takes 8 seconds at most; nothing a client sends needs longer than this.
  server.requestTimeout = 15_000
  server.headersTimeout = 10_000

  server.listen(port, host, () => {
    const { address, port: listening } = server.address()
    console.log(`Lookup service on http://${address}:${listening}, for ${allowedOrigins.join(', ')}`)
  })
  return server
}
