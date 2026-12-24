import { describe, expect, it } from 'vitest'
import {
  MAX_NAME,
  MAX_NOTE,
  MAX_URL,
  createItem,
  fieldErrors,
  normalizeFields,
  restoreItem,
  restoreItems,
} from './items.js'

const NOW = new Date('2026-12-20T10:00:00.000Z')

describe('normalizeFields', () => {
  it('trims text and fills in the optional fields', () => {
    expect(normalizeFields({ name: '  Kettle  ' })).toEqual({
      name: 'Kettle',
      url: '',
      price: null,
      note: '',
      priority: 'medium',
    })
  })

  it('requires a name', () => {
    expect(() => normalizeFields({ name: '   ' })).toThrow('Name is required.')
    expect(() => normalizeFields({})).toThrow('Name is required.')
    expect(() => normalizeFields({ name: 42 })).toThrow('Name is required.')
  })

  it('limits the name and the note', () => {
    expect(() => normalizeFields({ name: 'a'.repeat(MAX_NAME + 1) })).toThrow('at most 120')
    expect(() => normalizeFields({ name: 'Kettle', note: 'a'.repeat(MAX_NOTE + 1) })).toThrow(
      'at most 500',
    )
  })

  it('accepts a price typed with a dot or a comma', () => {
    expect(normalizeFields({ name: 'Kettle', price: '12.5' }).price).toBe(12.5)
    expect(normalizeFields({ name: 'Kettle', price: ' 12,50 ' }).price).toBe(12.5)
    expect(normalizeFields({ name: 'Kettle', price: '0' }).price).toBe(0)
    expect(normalizeFields({ name: 'Kettle', price: 19.999 }).price).toBe(20)
  })

  it('treats an empty price as unknown', () => {
    expect(normalizeFields({ name: 'Kettle', price: '' }).price).toBeNull()
    expect(normalizeFields({ name: 'Kettle', price: null }).price).toBeNull()
  })

  it.each(['abc', '1,299.00', '12.345', '-5', '1e3', -1, Infinity, NaN, true])(
    'refuses the price %j',
    (price) => {
      expect(() => normalizeFields({ name: 'Kettle', price })).toThrow('Price must be')
    },
  )

  it('refuses a price over the limit', () => {
    expect(() => normalizeFields({ name: 'Kettle', price: '1000000001' })).toThrow('at most')
  })

  it('adds https:// to a link typed without it', () => {
    expect(normalizeFields({ name: 'Kettle', url: 'example.com/kettle' }).url).toBe(
      'https://example.com/kettle',
    )
    expect(normalizeFields({ name: 'Kettle', url: 'http://example.com' }).url).toBe(
      'http://example.com/',
    )
  })

  it.each(['javascript:alert(1)', 'data:text/html,<p>hi</p>', 'file:///etc/passwd', 'https://'])(
    'refuses the link %j',
    (url) => {
      expect(() => normalizeFields({ name: 'Kettle', url })).toThrow('Link must be')
    },
  )

  it('refuses a link or a note that is not text', () => {
    expect(() => normalizeFields({ name: 'Kettle', url: 42 })).toThrow('Link must be')
    expect(() => normalizeFields({ name: 'Kettle', note: ['Red'] })).toThrow('Note must be text.')
  })

  it('limits the length of a link', () => {
    const url = `https://example.com/${'a'.repeat(MAX_URL)}`
    expect(() => normalizeFields({ name: 'Kettle', url })).toThrow('Link must be at most 2000')
  })

  it('refuses an unknown priority', () => {
    expect(() => normalizeFields({ name: 'Kettle', priority: 'urgent' })).toThrow('Priority')
  })
})

describe('fieldErrors', () => {
  it('reports every field that breaks a rule', () => {
    expect(fieldErrors({ name: '', url: 'javascript:void(0)', price: 'cheap' })).toEqual({
      name: 'Name is required.',
      url: 'Link must be a web address, like https://example.com.',
      price: 'Price must be a plain number, like 1299.50.',
    })
  })

  it('is empty for a valid item', () => {
    expect(fieldErrors({ name: 'Kettle', price: '25' })).toEqual({})
  })
})

describe('createItem', () => {
  it('makes a wanted item with an id and the time it was added', () => {
    const item = createItem({ name: 'Kettle', price: '25', priority: 'high' }, NOW)
    expect(item).toMatchObject({
      name: 'Kettle',
      price: 25,
      priority: 'high',
      got: false,
      createdAt: '2026-12-20T10:00:00.000Z',
    })
    expect(item.id).toMatch(/^[0-9a-f]{32}$/)
  })
})

describe('restoreItem', () => {
  it('keeps a complete item as it is', () => {
    const item = createItem({ name: 'Kettle', url: 'https://example.com/', note: 'Red' }, NOW)
    expect(restoreItem({ ...item, got: true }, new Date())).toEqual({ ...item, got: true })
  })

  it('fills in the bookkeeping a hand-written item leaves out', () => {
    const item = restoreItem({ name: 'Kettle' }, NOW)
    expect(item.id).toMatch(/^[0-9a-f]{32}$/)
    expect(item.got).toBe(false)
    expect(item.createdAt).toBe('2026-12-20T10:00:00.000Z')
  })

  it('drops fields it does not know', () => {
    expect(restoreItem({ name: 'Kettle', onclick: 'alert(1)' }, NOW)).not.toHaveProperty('onclick')
  })

  it.each([null, 'Kettle', 7, ['Kettle']])('refuses %j', (raw) => {
    expect(() => restoreItem(raw)).toThrow('Not an item.')
  })
})

describe('restoreItems', () => {
  it('separates the items it can read from the ones it cannot', () => {
    const { items, errors } = restoreItems([{ name: 'Kettle' }, { name: '' }, { name: 'Lamp' }])
    expect(items.map((item) => item.name)).toEqual(['Kettle', 'Lamp'])
    expect(errors).toEqual([{ index: 1, message: 'Name is required.' }])
  })

  it('gives a repeated id a new one', () => {
    const { items } = restoreItems([
      { id: 'same', name: 'Kettle' },
      { id: 'same', name: 'Lamp' },
    ])
    expect(items[0].id).toBe('same')
    expect(items[1].id).not.toBe('same')
  })
})
