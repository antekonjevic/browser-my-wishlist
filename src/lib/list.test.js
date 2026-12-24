import { describe, expect, it } from 'vitest'
import { countItems, visibleItems, wantedTotal } from './list.js'

function item(name, fields = {}) {
  return {
    id: name,
    name,
    url: '',
    price: null,
    note: '',
    priority: 'medium',
    got: false,
    createdAt: '2026-12-01T00:00:00.000Z',
    ...fields,
  }
}

const ITEMS = [
  item('Kettle', { price: 25, priority: 'low', createdAt: '2026-12-03T00:00:00.000Z' }),
  item('lamp', { price: 80, priority: 'high', createdAt: '2026-12-02T00:00:00.000Z' }),
  item('Bike', { priority: 'high', createdAt: '2026-12-01T00:00:00.000Z' }),
  item('Socks', { price: 5, got: true, createdAt: '2026-12-04T00:00:00.000Z' }),
]

const names = (items) => items.map((entry) => entry.name)

describe('visibleItems', () => {
  it('shows what is still wanted, newest first, by default', () => {
    expect(names(visibleItems(ITEMS))).toEqual(['Kettle', 'lamp', 'Bike'])
  })

  it('filters by got and by all', () => {
    expect(names(visibleItems(ITEMS, { filter: 'got' }))).toEqual(['Socks'])
    expect(names(visibleItems(ITEMS, { filter: 'all' }))).toEqual([
      'Socks',
      'Kettle',
      'lamp',
      'Bike',
    ])
  })

  it('sorts by priority, newest first within one priority', () => {
    expect(names(visibleItems(ITEMS, { sort: 'priority' }))).toEqual(['lamp', 'Bike', 'Kettle'])
  })

  it('sorts by price both ways, with unpriced items last', () => {
    expect(names(visibleItems(ITEMS, { sort: 'price-low' }))).toEqual(['Kettle', 'lamp', 'Bike'])
    expect(names(visibleItems(ITEMS, { sort: 'price-high' }))).toEqual(['lamp', 'Kettle', 'Bike'])
  })

  it('sorts by name without regard to case', () => {
    expect(names(visibleItems(ITEMS, { sort: 'name' }))).toEqual(['Bike', 'Kettle', 'lamp'])
  })

  it('falls back to newest first for a sort order it does not know', () => {
    expect(names(visibleItems(ITEMS, { sort: 'colour' }))).toEqual(['Kettle', 'lamp', 'Bike'])
  })

  it('keeps items added at the same moment in the order they are stored', () => {
    const twins = [item('First'), item('Second'), item('Older', { createdAt: '2026-11-01T00:00:00.000Z' })]
    expect(names(visibleItems(twins))).toEqual(['First', 'Second', 'Older'])
    expect(names(visibleItems([...twins].reverse()))).toEqual(['Second', 'First', 'Older'])
  })

  it('leaves the list it was given untouched', () => {
    const before = names(ITEMS)
    visibleItems(ITEMS, { filter: 'all', sort: 'name' })
    expect(names(ITEMS)).toEqual(before)
  })
})

describe('countItems', () => {
  it('counts each filter', () => {
    expect(countItems(ITEMS)).toEqual({ wanted: 3, got: 1, all: 4 })
    expect(countItems([])).toEqual({ wanted: 0, got: 0, all: 0 })
  })
})

describe('wantedTotal', () => {
  it('adds up the wanted items and counts the ones without a price', () => {
    expect(wantedTotal(ITEMS)).toEqual({ total: 105, unpriced: 1 })
  })

  it('adds cents exactly', () => {
    expect(wantedTotal([item('a', { price: 0.1 }), item('b', { price: 0.2 })]).total).toBe(0.3)
  })
})
