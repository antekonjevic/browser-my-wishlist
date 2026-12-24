import { describe, expect, it } from 'vitest'
import { buildBackup, decodeBackup, parseBackup } from './backup.js'
import { MAX_ITEMS, createItem } from './items.js'

const kettle = createItem({ name: 'Kettle', price: '25', note: 'Čajnik, crveni' })
const lamp = { ...createItem({ name: 'Lamp', url: 'example.com/lamp', priority: 'high' }), got: true }

const backupText = (data) => JSON.stringify({ app: 'my-wishlist', version: 1, ...data })

describe('buildBackup', () => {
  it('names the file after the local date', () => {
    expect(buildBackup([], new Date(2026, 11, 5, 9, 30)).filename).toBe(
      'my-wishlist-2026-12-05.json',
    )
  })

  it('round-trips through parseBackup', () => {
    const { text } = buildBackup([kettle, lamp])
    expect(parseBackup(text)).toEqual([kettle, lamp])
  })
})

describe('decodeBackup', () => {
  it('reads UTF-8, with or without a byte-order mark', () => {
    const bytes = new TextEncoder().encode('Čajnik')
    expect(decodeBackup(bytes)).toBe('Čajnik')
    expect(decodeBackup(new Uint8Array([0xef, 0xbb, 0xbf, ...bytes]))).toBe('Čajnik')
  })

  it('refuses other encodings', () => {
    // "Č" in Windows-1250 is the single byte 0xC8, which is not valid UTF-8 on its own.
    expect(() => decodeBackup(new Uint8Array([0xc8, 0x61]))).toThrow("isn't a My Wishlist backup")
  })
})

describe('parseBackup', () => {
  it('accepts a hand-written file with only names', () => {
    const items = parseBackup(backupText({ items: [{ name: 'Kettle' }, { name: 'Lamp' }] }))
    expect(items.map((item) => item.name)).toEqual(['Kettle', 'Lamp'])
    expect(items[0].id).not.toBe(items[1].id)
  })

  it.each(['', 'not json', 'null', '[]', '{"items":[]}', '{"app":"other","version":1,"items":[]}'])(
    'refuses %j as not a backup',
    (text) => {
      expect(() => parseBackup(text)).toThrow("isn't a My Wishlist backup")
    },
  )

  it('refuses another version', () => {
    const text = JSON.stringify({ app: 'my-wishlist', version: 2, items: [] })
    expect(() => parseBackup(text)).toThrow("can't read")
  })

  it('refuses a backup without a list', () => {
    expect(() => parseBackup(backupText({ items: 'Kettle' }))).toThrow('no list of items')
  })

  it('refuses the whole file when one item breaks a rule, and says which', () => {
    const text = backupText({ items: [{ name: 'Kettle' }, { name: 'Lamp', price: 'cheap' }] })
    expect(() => parseBackup(text)).toThrow("Item 2 in this backup can't be read: Price must be")
  })

  it('refuses more items than a list holds', () => {
    const items = Array.from({ length: MAX_ITEMS + 1 }, (_, index) => ({ name: `Item ${index}` }))
    expect(() => parseBackup(backupText({ items }))).toThrow('holds up to 1000')
  })
})
