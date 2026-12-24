import { afterEach, describe, expect, it, vi } from 'vitest'
import { start } from './src/start.js'

vi.mock('./src/start.js', () => ({ start: vi.fn() }))

afterEach(() => vi.restoreAllMocks())

describe('server.js', () => {
  it('starts the service from the environment and shuts it down on a signal', async () => {
    const server = { close: vi.fn((done) => done()) }
    start.mockReturnValue(server)
    const handlers = {}
    vi.spyOn(process, 'on').mockImplementation((signal, handler) => {
      handlers[signal] = handler
      return process
    })
    const exit = vi.spyOn(process, 'exit').mockImplementation(() => {})

    await import('./server.js')

    expect(start).toHaveBeenCalledExactlyOnceWith(process.env)
    expect(Object.keys(handlers)).toEqual(['SIGINT', 'SIGTERM'])

    for (const signal of ['SIGINT', 'SIGTERM']) {
      handlers[signal]()
    }
    // Open connections finish first: the process exits from the server's close callback.
    expect(server.close).toHaveBeenCalledTimes(2)
    expect(exit).toHaveBeenCalledTimes(2)
    expect(exit).toHaveBeenCalledWith(0)
  })
})
