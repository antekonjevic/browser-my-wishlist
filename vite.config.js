import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import { createApp } from './lookup/src/app.js'

const DEV_LOOKUP_URL = '/lookup'

// Everything is locked to 'self', plus the lookup service when the build has one: that is the
// only other address the app ever contacts. Builds only: the dev server injects inline styles
// and scripts for hot reload, which this policy would block.
function contentSecurityPolicy(lookupUrl) {
  const policy = [
    "default-src 'self'",
    lookupUrl && `connect-src 'self' ${new URL(lookupUrl).origin}`,
    "base-uri 'none'",
    "object-src 'none'",
    "form-action 'none'",
  ]
    .filter(Boolean)
    .join('; ')

  return {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: policy },
        injectTo: 'head-prepend',
      },
    ],
  }
}

// The dev server answers lookups itself, so "Fill in from link" works with nothing else running.
function devLookup() {
  return {
    name: 'dev-lookup',
    configureServer(server) {
      let app
      server.middlewares.use((request, response, next) => {
        if (request.url !== DEV_LOOKUP_URL) return next()
        const { local, network } = server.resolvedUrls
        app ??= createApp({ allowedOrigins: [...local, ...network].map((url) => new URL(url).origin) })
        app(request, response)
      })
    },
  }
}

export default defineConfig(({ command, mode, isPreview }) => {
  // VITE_LOOKUP_URL: where the lookup service runs. See .env.example and lookup/README.md.
  const { VITE_LOOKUP_URL: configured } = loadEnv(mode, process.cwd(), 'VITE_')
  // The value set below is still there when the dev server restarts; it is not a service.
  const lookupUrl = configured === DEV_LOOKUP_URL ? '' : configured
  const useDevLookup = command === 'serve' && !isPreview && !lookupUrl
  // Vite hands variables with this prefix on to the app.
  if (useDevLookup) process.env.VITE_LOOKUP_URL = DEV_LOOKUP_URL

  return {
    // Relative asset paths, so the build works from any address or folder.
    base: './',
    plugins: [vue(), contentSecurityPolicy(lookupUrl), useDevLookup && devLookup()],
    test: {
      // Tests decide for themselves whether there is a lookup service, whatever .env.local
      // says on this machine.
      env: { VITE_LOOKUP_URL: '' },
      coverage: {
        provider: 'v8',
        // Everything that ships: the app and the lookup service.
        include: ['src/**/*.{js,vue}', 'lookup/**/*.js'],
        exclude: ['**/*.test.js'],
        reporter: ['text', 'html'],
        // Every line and every branch has a test. `npm run test:coverage` fails below that.
        thresholds: { statements: 100, branches: 100, functions: 100, lines: 100 },
      },
    },
  }
})
