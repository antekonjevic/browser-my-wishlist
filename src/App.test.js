// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App.vue'
import { MAX_BACKUP_BYTES } from './lib/backup.js'
import { formatPrice } from './lib/format.js'
import { MAX_ITEMS } from './lib/items.js'
import { STORAGE_KEY, UNREADABLE_KEY } from './lib/storage.js'

// Whether the build has a lookup service is up to each test.
const lookup = vi.hoisted(() => ({ enabled: false }))
vi.mock('./lib/lookup.js', () => ({
  get lookupEnabled() {
    return lookup.enabled
  },
  lookupProduct: vi.fn(),
}))

const item = (name, fields = {}) => ({ name, ...fields })
const KETTLE = item('Kettle', { price: 25, createdAt: '2026-12-03T00:00:00.000Z' })
const LAMP = item('Lamp', { price: 80.5, priority: 'high', createdAt: '2026-12-02T00:00:00.000Z' })
const BIKE = item('Bike', { createdAt: '2026-12-01T00:00:00.000Z' })
const SOCKS = item('Socks', { price: 5, got: true, createdAt: '2026-12-04T00:00:00.000Z' })

const backupFile = (items) => new File([JSON.stringify({ app: 'my-wishlist', version: 1, items })], 'backup.json')

let wrapper

/** Opens the app on a list that an earlier visit saved, if any. */
function visit(items) {
  if (items) localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
  wrapper = mount(App, { attachTo: document.body })
}

const stored = () => JSON.parse(localStorage.getItem(STORAGE_KEY))
const names = () => wrapper.findAll('li.item .name').map((name) => name.text())
const button = (text, within = wrapper) => within.findAll('button').find((found) => found.text() === text)
const press = (text, within) => button(text, within).trigger('click')
const row = (name) => wrapper.findAll('li.item').find((found) => found.find('.name').text() === name)
const filter = (name) => wrapper.findAll('.filter').find((found) => found.text().startsWith(name))
const field = (name) => wrapper.find(`dialog [name="${name}"]`)
const dialogGone = () => vi.waitFor(() => expect(wrapper.find('dialog').exists()).toBe(false))

async function fillForm(values) {
  for (const [name, value] of Object.entries(values)) await field(name).setValue(value)
  await wrapper.find('dialog form').trigger('submit')
  await dialogGone()
}

async function chooseFile(file) {
  const input = wrapper.find('input[type="file"]')
  Object.defineProperty(input.element, 'files', { value: file ? [file] : [], configurable: true })
  await input.trigger('change')
  await flushPromises()
}

beforeEach(() => {
  localStorage.clear()
  lookup.enabled = false
})

afterEach(() => {
  wrapper.unmount()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('an empty wishlist', () => {
  it('says so and offers to add the first item', () => {
    visit()

    expect(wrapper.find('h1').text()).toBe('My Wishlist')
    expect(wrapper.find('.empty h2').text()).toBe('Your wishlist is empty')
    expect(wrapper.find('.toolbar').exists()).toBe(false)
    expect(wrapper.find('.summary').exists()).toBe(false)
    expect(wrapper.find('.notice').exists()).toBe(false)
    expect(wrapper.find('dialog').exists()).toBe(false)
    expect(button('Export backup').attributes()).toHaveProperty('disabled')
  })

  it('adds the first item from the empty state', async () => {
    visit()
    await press('Add your first item')
    expect(wrapper.find('dialog h2').text()).toBe('Add an item')

    await fillForm({ name: 'Kettle', url: 'example.com/kettle', price: '25,50', note: 'Red', priority: 'high' })

    expect(names()).toEqual(['Kettle'])
    expect(wrapper.find('.empty').exists()).toBe(false)
    expect(stored()).toMatchObject([
      { name: 'Kettle', url: 'https://example.com/kettle', price: 25.5, note: 'Red', priority: 'high', got: false },
    ])
    expect(button('Export backup').attributes('disabled')).toBeUndefined()
  })

  it('leaves the list alone when the form is cancelled', async () => {
    visit()
    await press('Add item')
    await field('name').setValue('Kettle')
    await press('Cancel')
    await dialogGone()

    expect(names()).toEqual([])
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })
})

describe('the tagline', () => {
  it('promises that nothing is sent when there is no lookup service', () => {
    visit()
    expect(wrapper.find('.tagline').text()).toBe('Kept in this browser. Nothing is sent anywhere.')
  })

  it('does not promise that when there is one', () => {
    lookup.enabled = true
    visit()
    expect(wrapper.find('.tagline').text()).toBe('Kept in this browser. No account.')
  })
})

describe('the list', () => {
  it('shows what an earlier visit saved: what is wanted, newest first', () => {
    visit([KETTLE, LAMP, BIKE, SOCKS])

    expect(names()).toEqual(['Kettle', 'Lamp', 'Bike'])
    expect(wrapper.findAll('.filter').map((found) => found.text())).toEqual(['Wanted 3', 'Got 1', 'All 4'])
  })

  it('adds up what is wanted and counts what has no price', () => {
    visit([KETTLE, LAMP, BIKE, SOCKS])
    expect(wrapper.find('.summary').text()).toBe(
      `3 wanted · ${formatPrice(105.5, 'EUR')} in total · 1 without a price`,
    )
  })

  it('leaves out the count of unpriced items when every item has a price', () => {
    visit([KETTLE, LAMP])
    expect(wrapper.find('.summary').text()).toBe(`2 wanted · ${formatPrice(105.5, 'EUR')} in total`)
  })

  it('gives no total when nothing has a price', () => {
    visit([BIKE])
    expect(wrapper.find('.summary').text()).toBe('1 wanted')
  })

  it('has no summary, and says so, when everything is got', () => {
    visit([SOCKS])

    expect(wrapper.find('.summary').exists()).toBe(false)
    expect(names()).toEqual([])
    expect(wrapper.find('.empty--filter').text()).toBe('Everything on your list is marked as got.')
  })

  it('filters by got and by all', async () => {
    visit([KETTLE, SOCKS])

    await filter('Got').trigger('click')
    expect(names()).toEqual(['Socks'])
    await filter('All').trigger('click')
    expect(names()).toEqual(['Socks', 'Kettle'])
  })

  it('says when nothing is got yet', async () => {
    visit([KETTLE])
    await filter('Got').trigger('click')
    expect(wrapper.find('.empty--filter').text()).toBe('Nothing marked as got yet.')
  })

  it('sorts, and remembers the order for the next visit', async () => {
    visit([KETTLE, LAMP, BIKE])
    await wrapper.find('#list-sort').setValue('price-high')

    expect(names()).toEqual(['Lamp', 'Kettle', 'Bike'])
    expect(localStorage.getItem('my-wishlist.sort')).toBe('price-high')

    wrapper.unmount()
    visit()
    expect(wrapper.find('#list-sort').element.value).toBe('price-high')
    expect(names()).toEqual(['Lamp', 'Kettle', 'Bike'])
  })

  it('shows prices in the chosen currency, and remembers it', async () => {
    visit([KETTLE])
    expect(row('Kettle').find('.price').text()).toBe(formatPrice(25, 'EUR'))

    await wrapper.find('#currency').setValue('USD')
    expect(row('Kettle').find('.price').text()).toBe(formatPrice(25, 'USD'))
    expect(wrapper.find('.summary').text()).toBe(`1 wanted · ${formatPrice(25, 'USD')} in total`)
    expect(localStorage.getItem('my-wishlist.currency')).toBe('USD')
    // The amount itself is stored as it was.
    expect(stored()[0].price).toBe(25)
  })

  it('ticks an item off, and back on', async () => {
    visit([KETTLE, LAMP])

    await row('Kettle').find('input').setValue(true)
    expect(names()).toEqual(['Lamp'])
    expect(stored().find((found) => found.name === 'Kettle').got).toBe(true)

    await filter('Got').trigger('click')
    await row('Kettle').find('input').setValue(false)
    expect(wrapper.find('.empty--filter').text()).toBe('Nothing marked as got yet.')
    expect(stored().every((found) => !found.got)).toBe(true)
  })

  it('shows a new item even when the list was showing what is got', async () => {
    visit([SOCKS])
    await filter('Got').trigger('click')
    await press('Add item')
    await fillForm({ name: 'Kettle' })

    expect(filter('Wanted').attributes('aria-pressed')).toBe('true')
    expect(names()).toEqual(['Kettle'])
  })

  it('keeps showing everything after adding to the whole list', async () => {
    visit([SOCKS])
    await filter('All').trigger('click')
    await press('Add item')
    await fillForm({ name: 'Kettle' })

    expect(filter('All').attributes('aria-pressed')).toBe('true')
    expect(names()).toEqual(['Kettle', 'Socks'])
  })
})

describe('editing and deleting', () => {
  it('edits an item in the form it was added with', async () => {
    visit([KETTLE, LAMP])
    await press('Edit Kettle', row('Kettle'))

    expect(wrapper.find('dialog h2').text()).toBe('Edit item')
    expect(field('name').element.value).toBe('Kettle')
    expect(field('price').element.value).toBe('25')

    await fillForm({ name: 'Red kettle', price: '30' })
    expect(names()).toEqual(['Red kettle', 'Lamp'])
    expect(stored()).toHaveLength(2)
    expect(stored()[0]).toMatchObject({ name: 'Red kettle', price: 30, createdAt: KETTLE.createdAt })
  })

  it('opens an empty form again after an edit', async () => {
    visit([KETTLE])
    await press('Edit Kettle', row('Kettle'))
    await press('Cancel')
    await dialogGone()

    await press('Add item')
    expect(wrapper.find('dialog h2').text()).toBe('Add an item')
    expect(field('name').element.value).toBe('')
  })

  it('asks before deleting, and deletes on yes', async () => {
    visit([KETTLE, LAMP])
    await press('Delete Kettle', row('Kettle'))

    const dialog = wrapper.find('dialog')
    expect(dialog.find('h2').text()).toBe('Delete "Kettle"?')
    expect(dialog.find('p').text()).toBe("This can't be undone.")
    expect(names()).toEqual(['Kettle', 'Lamp'])

    await press('Delete', dialog)
    await dialogGone()
    expect(names()).toEqual(['Lamp'])
    expect(stored().map((found) => found.name)).toEqual(['Lamp'])
  })

  it('keeps the item on Cancel', async () => {
    visit([KETTLE])
    await press('Delete Kettle', row('Kettle'))
    await press('Cancel')
    await dialogGone()

    expect(names()).toEqual(['Kettle'])
    expect(stored()).toHaveLength(1)
  })
})

describe('when something goes wrong', () => {
  it('says that a full list takes no more, and can be told to stop saying it', async () => {
    visit(Array.from({ length: MAX_ITEMS }, (_, index) => item(`Item ${index}`)))
    await press('Add item')
    await fillForm({ name: 'One more' })

    const notice = wrapper.find('.notice')
    expect(notice.classes()).toContain('notice--error')
    expect(notice.find('p').text()).toBe('A list holds up to 1000 items. Delete some to add more.')
    expect(stored()).toHaveLength(MAX_ITEMS)

    await press('Dismiss', notice)
    expect(wrapper.find('.notice').exists()).toBe(false)
  })

  it('clears an old message once an item is saved', async () => {
    visit([KETTLE])
    await chooseFile(new File(['not a backup'], 'notes.txt'))
    expect(wrapper.find('.notice').exists()).toBe(true)

    await press('Add item')
    await fillForm({ name: 'Lamp' })
    expect(wrapper.find('.notice').exists()).toBe(false)
  })

  it('says when the browser blocks storage, and still works for the visit', async () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('Access is denied for this document.', 'SecurityError')
    })
    visit()

    const alert = wrapper.find('[role="alert"]')
    expect(alert.find('p').text()).toContain("your list can't be saved")

    await press('Add item')
    await fillForm({ name: 'Kettle' })
    expect(names()).toEqual(['Kettle'])
    expect(wrapper.find('[role="alert"] p').text()).toContain("your list can't be saved")
  })

  it('says when part of the saved list could not be read, and where the original is', async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([KETTLE, { name: '' }]))
    visit()

    expect(names()).toEqual(['Kettle'])
    const alert = wrapper.find('[role="alert"]')
    expect(alert.find('p').text()).toContain(`under "${UNREADABLE_KEY}"`)
    expect(localStorage.getItem(UNREADABLE_KEY)).toContain('Kettle')

    await press('Dismiss', alert)
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })

  it('says when a change could not be saved', async () => {
    // A storage that can be read and has no room left to write.
    const saved = JSON.stringify([KETTLE])
    const setItem = vi.fn(() => {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError')
    })
    vi.spyOn(window, 'localStorage', 'get').mockReturnValue({
      getItem: (key) => (key === STORAGE_KEY ? saved : null),
      setItem,
    })
    visit()
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)

    await row('Kettle').find('input').setValue(true)

    expect(setItem).toHaveBeenCalledTimes(1)
    expect(wrapper.find('[role="alert"] p').text()).toContain("Your last change couldn't be saved")
    // The list on screen has the change, for as long as the tab stays open.
    expect(filter('Got').text()).toBe('Got 1')
  })
})

describe('other tabs', () => {
  const storageEvent = (key) => Object.assign(new Event('storage'), { key, storageArea: localStorage })

  it('shows a change made in another tab', async () => {
    visit([KETTLE])
    localStorage.setItem(STORAGE_KEY, JSON.stringify([KETTLE, LAMP]))
    window.dispatchEvent(storageEvent(STORAGE_KEY))
    await flushPromises()

    expect(names()).toEqual(['Kettle', 'Lamp'])
  })

  it('stops listening once the app is gone', async () => {
    visit([KETTLE])
    const before = names()
    wrapper.unmount()

    localStorage.setItem(STORAGE_KEY, JSON.stringify([LAMP]))
    expect(() => window.dispatchEvent(storageEvent(STORAGE_KEY))).not.toThrow()
    expect(before).toEqual(['Kettle'])
  })
})

describe('the backup', () => {
  it('exports the list as a dated JSON file', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    const blobs = []
    vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
      blobs.push(blob)
      return 'blob:my-wishlist-backup'
    })
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    let downloaded
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function click() {
      downloaded = { name: this.download, from: this.getAttribute('href'), onPage: this.isConnected }
    })

    visit([KETTLE, SOCKS])
    await press('Export backup')

    expect(downloaded.name).toMatch(/^my-wishlist-\d{4}-\d{2}-\d{2}\.json$/)
    expect(downloaded).toMatchObject({ from: 'blob:my-wishlist-backup', onPage: true })
    expect(document.querySelector('a[download]')).toBeNull()

    expect(blobs[0].type).toBe('application/json')
    const backup = JSON.parse(await blobs[0].text())
    expect(backup).toMatchObject({ app: 'my-wishlist', version: 1 })
    expect(backup.items.map((found) => found.name)).toEqual(['Kettle', 'Socks'])

    expect(revoke).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1000)
    expect(revoke).toHaveBeenCalledExactlyOnceWith('blob:my-wishlist-backup')
  })

  it('opens the file picker', async () => {
    const pick = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {})
    visit()
    await press('Import backup')
    expect(pick).toHaveBeenCalledTimes(1)
  })

  it('does nothing when no file is picked', async () => {
    visit([KETTLE])
    await chooseFile(null)

    expect(wrapper.find('.notice').exists()).toBe(false)
    expect(wrapper.find('dialog').exists()).toBe(false)
    expect(names()).toEqual(['Kettle'])
  })

  it('fills an empty list straight away and says how many items came in', async () => {
    visit()
    await chooseFile(backupFile([KETTLE, LAMP, SOCKS]))

    expect(wrapper.find('dialog').exists()).toBe(false)
    expect(names()).toEqual(['Kettle', 'Lamp'])
    const notice = wrapper.find('.notice')
    expect(notice.classes()).toContain('notice--info')
    expect(notice.attributes('role')).toBe('status')
    expect(notice.find('p').text()).toBe('Imported 3 items.')
    expect(stored()).toHaveLength(3)

    await press('Dismiss', notice)
    expect(wrapper.find('.notice').exists()).toBe(false)
  })

  it('counts one item as one item', async () => {
    visit()
    await chooseFile(backupFile([KETTLE]))
    expect(wrapper.find('.notice p').text()).toBe('Imported 1 item.')
  })

  it('asks before replacing a list, with both counts, and replaces it on yes', async () => {
    visit([BIKE])
    await filter('All').trigger('click')
    await chooseFile(backupFile([KETTLE, LAMP]))

    const dialog = wrapper.find('dialog')
    expect(dialog.find('h2').text()).toBe('Replace your list?')
    expect(dialog.find('p').text()).toBe(
      'The backup has 2 items. Importing it removes the 1 item in your list now.',
    )
    expect(names()).toEqual(['Bike'])
    expect(stored()).toHaveLength(1)

    await press('Replace', dialog)
    await dialogGone()
    expect(names()).toEqual(['Kettle', 'Lamp'])
    expect(filter('Wanted').attributes('aria-pressed')).toBe('true')
    expect(wrapper.find('.notice p').text()).toBe('Imported 2 items.')
    expect(stored().map((found) => found.name)).toEqual(['Kettle', 'Lamp'])
  })

  it('keeps the list when the replacement is cancelled', async () => {
    visit([BIKE])
    await chooseFile(backupFile([KETTLE, LAMP]))
    await press('Cancel')
    await dialogGone()

    expect(names()).toEqual(['Bike'])
    expect(wrapper.find('.notice').exists()).toBe(false)
  })

  it('refuses a file that is not a backup and changes nothing', async () => {
    visit([BIKE])
    await chooseFile(new File(['{"hello":"world"}'], 'notes.json'))

    const notice = wrapper.find('.notice')
    expect(notice.classes()).toContain('notice--error')
    expect(notice.find('p').text()).toBe("This file isn't a My Wishlist backup.")
    expect(wrapper.find('dialog').exists()).toBe(false)
    expect(names()).toEqual(['Bike'])
  })

  it('refuses a file too big to be a backup, without reading it', async () => {
    visit()
    const read = vi.fn()
    await chooseFile({ size: MAX_BACKUP_BYTES + 1, arrayBuffer: read })

    expect(wrapper.find('.notice p').text()).toBe('This file is too big to be a backup.')
    expect(read).not.toHaveBeenCalled()
  })

  it('lets the same file be picked again after a failure', async () => {
    visit()
    await chooseFile(new File(['nope'], 'notes.json'))
    expect(wrapper.find('input[type="file"]').element.value).toBe('')
  })
})
