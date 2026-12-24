import { start } from './src/start.js'

// Starts the lookup service. The settings are described in src/start.js and in the README.
const server = start(process.env)

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => process.exit(0)))
}
