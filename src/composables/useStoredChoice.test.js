// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { useStoredChoice } from './useStoredChoice.js'

const KEY = 'my-wishlist.sort'
const CHOICES = ['newest', 'priority', 'name']

beforeEach(() => localStorage.clear())
afterEach(() => vi.unstubAllGlobals())

describe('useStoredChoice', () => {
  it('starts from the fallback when nothing is stored', () => {
    expect(useStoredChoice(KEY, CHOICES, 'newest').value).toBe('newest')
  })

  it('starts from the stored choice', () => {
    localStorage.setItem(KEY, 'priority')
    expect(useStoredChoice(KEY, CHOICES, 'newest').value).toBe('priority')
  })

  it('ignores a stored value that is not one of the choices', () => {
    localStorage.setItem(KEY, 'colour')
    expect(useStoredChoice(KEY, CHOICES, 'newest').value).toBe('newest')
  })

  it('remembers a new choice', async () => {
    const choice = useStoredChoice(KEY, CHOICES, 'newest')
    choice.value = 'name'
    await nextTick()
    expect(localStorage.getItem(KEY)).toBe('name')
  })

  it('works for the visit when storage is blocked', async () => {
    const blocked = vi.fn(() => {
      throw new DOMException('Access is denied for this document.', 'SecurityError')
    })
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked })

    const choice = useStoredChoice(KEY, CHOICES, 'newest')
    expect(choice.value).toBe('newest')
    choice.value = 'name'
    await nextTick()
    expect(choice.value).toBe('name')
    // Both the read and the write were tried, and both were refused.
    expect(blocked).toHaveBeenCalledTimes(2)
  })
})
