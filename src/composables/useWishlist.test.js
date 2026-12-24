import { describe, expect, it } from 'vitest'
import { fakeStorage } from '../lib/fakeStorage.js'
import { MAX_ITEMS } from '../lib/items.js'
import { STORAGE_KEY } from '../lib/storage.js'
import { createWishlist } from './useWishlist.js'

const stored = (storage) => JSON.parse(storage.data.get(STORAGE_KEY))
const names = (items) => items.map((item) => item.name)

describe('createWishlist', () => {
  it('adds new items at the top and saves them', () => {
    const storage = fakeStorage()
    const wishlist = createWishlist(storage)
    wishlist.add({ name: 'Kettle' })
    wishlist.add({ name: 'Lamp', price: '80' })

    expect(names(wishlist.items.value)).toEqual(['Lamp', 'Kettle'])
    expect(stored(storage)).toEqual(wishlist.items.value)
    expect(wishlist.problem.value).toBeNull()
  })

  it('loads what an earlier visit saved', () => {
    const storage = fakeStorage()
    createWishlist(storage).add({ name: 'Kettle' })
    expect(names(createWishlist(storage).items.value)).toEqual(['Kettle'])
  })

  it('updates the fields and keeps the rest of the item', () => {
    const wishlist = createWishlist(fakeStorage())
    wishlist.add({ name: 'Kettle' })
    const [before] = wishlist.items.value
    wishlist.setGot(before.id, true)
    wishlist.update(before.id, { name: 'Red kettle', price: '25,5' })

    expect(wishlist.items.value).toEqual([
      { ...before, name: 'Red kettle', price: 25.5, got: true },
    ])
  })

  it('refuses a change that breaks a rule and leaves the list alone', () => {
    const storage = fakeStorage()
    const wishlist = createWishlist(storage)
    wishlist.add({ name: 'Kettle' })
    const [item] = wishlist.items.value

    expect(() => wishlist.add({ name: '' })).toThrow('Name is required.')
    expect(() => wishlist.update(item.id, { name: 'Kettle', price: 'cheap' })).toThrow('Price')
    expect(wishlist.items.value).toEqual([item])
    expect(stored(storage)).toEqual([item])
  })

  it('removes an item and replaces the whole list', () => {
    const storage = fakeStorage()
    const wishlist = createWishlist(storage)
    wishlist.add({ name: 'Kettle' })
    wishlist.add({ name: 'Lamp' })
    wishlist.remove(wishlist.items.value[0].id)
    expect(names(stored(storage))).toEqual(['Kettle'])

    wishlist.replaceAll([])
    expect(stored(storage)).toEqual([])
  })

  it('refuses to grow past the limit', () => {
    const full = Array.from({ length: MAX_ITEMS }, (_, index) => ({ name: `Item ${index}` }))
    const wishlist = createWishlist(fakeStorage({ [STORAGE_KEY]: JSON.stringify(full) }))
    expect(() => wishlist.add({ name: 'One more' })).toThrow('holds up to 1000')
  })

  it('keeps working in memory when storage is blocked', () => {
    const wishlist = createWishlist(fakeStorage({}, { broken: true }))
    expect(wishlist.problem.value).toBe('unavailable')
    wishlist.add({ name: 'Kettle' })
    expect(names(wishlist.items.value)).toEqual(['Kettle'])
    expect(wishlist.problem.value).toBe('unavailable')
  })

  it('says when a change could not be saved, until one can', () => {
    const storage = fakeStorage()
    const wishlist = createWishlist(storage)
    const setItem = storage.setItem
    storage.setItem = () => {
      throw new Error('Quota exceeded.')
    }
    wishlist.add({ name: 'Kettle' })
    expect(wishlist.problem.value).toBe('save-failed')

    storage.setItem = setItem
    wishlist.add({ name: 'Lamp' })
    expect(wishlist.problem.value).toBeNull()
    expect(names(stored(storage))).toEqual(['Lamp', 'Kettle'])
  })

  it('reloads when another tab clears the storage, and ignores other storage areas', () => {
    const storage = fakeStorage()
    const wishlist = createWishlist(storage)
    wishlist.add({ name: 'Kettle' })

    storage.data.clear()
    wishlist.onStorageEvent({ storageArea: fakeStorage(), key: null })
    expect(names(wishlist.items.value)).toEqual(['Kettle'])
    wishlist.onStorageEvent({ storageArea: storage, key: null })
    expect(wishlist.items.value).toEqual([])
  })

  it('shows what another tab left unreadable, until the notice is dismissed', () => {
    const storage = fakeStorage()
    const wishlist = createWishlist(storage)
    storage.data.set(STORAGE_KEY, 'not json')
    wishlist.onStorageEvent({ storageArea: storage, key: STORAGE_KEY })
    expect(wishlist.problem.value).toBe('unreadable')

    wishlist.dismissProblem()
    expect(wishlist.problem.value).toBeNull()
  })

  it('picks up a change made in another tab', () => {
    const storage = fakeStorage()
    const here = createWishlist(storage)
    const otherTab = createWishlist(storage)
    otherTab.add({ name: 'Kettle' })

    here.onStorageEvent({ storageArea: storage, key: 'some-other-app' })
    expect(here.items.value).toEqual([])
    here.onStorageEvent({ storageArea: storage, key: STORAGE_KEY })
    expect(names(here.items.value)).toEqual(['Kettle'])
  })
})
