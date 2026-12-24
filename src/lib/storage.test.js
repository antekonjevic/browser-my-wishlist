import { describe, expect, it } from 'vitest'
import { fakeStorage } from './fakeStorage.js'
import { createItem } from './items.js'
import { STORAGE_KEY, UNREADABLE_KEY, loadItems, saveItems } from './storage.js'

const kettle = createItem({ name: 'Kettle', price: '25' })
const lamp = createItem({ name: 'Lamp', url: 'example.com/lamp' })

describe('saveItems and loadItems', () => {
  it('reads back what was written', () => {
    const storage = fakeStorage()
    expect(saveItems(storage, [kettle, lamp])).toBe(true)
    expect(loadItems(storage)).toEqual({ items: [kettle, lamp], problem: null })
  })

  it('starts empty when nothing is stored', () => {
    expect(loadItems(fakeStorage())).toEqual({ items: [], problem: null })
  })

  it('reports blocked storage', () => {
    const storage = fakeStorage({}, { broken: true })
    expect(loadItems(storage)).toEqual({ items: [], problem: 'unavailable' })
    expect(saveItems(storage, [kettle])).toBe(false)
    expect(loadItems(null)).toEqual({ items: [], problem: 'unavailable' })
    expect(saveItems(null, [kettle])).toBe(false)
  })

  it('keeps damaged text aside and starts empty', () => {
    const storage = fakeStorage({ [STORAGE_KEY]: '[{"name":"Kett' })
    expect(loadItems(storage)).toEqual({ items: [], problem: 'unreadable' })
    expect(storage.data.get(UNREADABLE_KEY)).toBe('[{"name":"Kett')
  })

  it('keeps the readable items when one is damaged', () => {
    const text = JSON.stringify([kettle, { name: '' }, lamp])
    const storage = fakeStorage({ [STORAGE_KEY]: text })
    expect(loadItems(storage)).toEqual({ items: [kettle, lamp], problem: 'unreadable' })
    expect(storage.data.get(UNREADABLE_KEY)).toBe(text)
  })

  it('treats stored text that is not a list as damaged', () => {
    const storage = fakeStorage({ [STORAGE_KEY]: '{"items":[]}' })
    expect(loadItems(storage).problem).toBe('unreadable')
  })

  it('never turns a stored script address into a link', () => {
    const text = JSON.stringify([{ ...kettle, url: 'javascript:alert(1)' }])
    expect(loadItems(fakeStorage({ [STORAGE_KEY]: text })).items).toEqual([])
  })
})
