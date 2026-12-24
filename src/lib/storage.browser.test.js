// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { browserStorage } from './storage.js'

afterEach(() => vi.restoreAllMocks())

describe('browserStorage', () => {
  it("is the browser's localStorage", () => {
    expect(browserStorage()).toBe(window.localStorage)
  })

  it('is null where the browser refuses access to storage', () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('Access is denied for this document.', 'SecurityError')
    })
    expect(browserStorage()).toBeNull()
  })
})
