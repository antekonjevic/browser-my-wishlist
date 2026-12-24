// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ItemForm from './ItemForm.vue'

// Whether there is a lookup service, and what it answers, is up to each test.
const lookup = vi.hoisted(() => ({ enabled: false, product: null }))
vi.mock('../lib/lookup.js', () => ({
  get lookupEnabled() {
    return lookup.enabled
  },
  lookupProduct: (...args) => lookup.product(...args),
}))

const BOOTS = {
  id: 'boots',
  name: 'Walking boots',
  url: 'https://example.com/boots',
  price: 189.9,
  note: 'Size 44.',
  priority: 'high',
  got: false,
  createdAt: '2026-12-05T10:00:00.000Z',
}

let wrapper

function open(props = {}) {
  wrapper = mount(ItemForm, { props: { currency: 'EUR', ...props }, attachTo: document.body })
  const field = (name) => wrapper.find(`[name="${name}"]`)
  return {
    field,
    fill: async (values) => {
      for (const [name, value] of Object.entries(values)) await field(name).setValue(value)
    },
    values: () =>
      Object.fromEntries(['name', 'url', 'price', 'note', 'priority'].map((name) => [name, field(name).element.value])),
    submit: () => wrapper.find('form').trigger('submit'),
    button: (text) => wrapper.findAll('button').find((button) => button.text() === text),
    labels: () => wrapper.findAll('label').map((label) => label.text()),
    notes: () => wrapper.find('#item-url-notes').text(),
  }
}

const closed = () => vi.waitFor(() => expect(wrapper.emitted('close')).toHaveLength(1))

beforeEach(() => {
  lookup.enabled = false
  lookup.product = vi.fn()
})

afterEach(() => wrapper.unmount())

describe('ItemForm', () => {
  it('opens empty for a new item, starting at the name', () => {
    const { field, values, labels, button } = open()

    expect(wrapper.find('dialog').element.open).toBe(true)
    expect(wrapper.find('h2').text()).toBe('Add an item')
    expect(labels()).toEqual(['Name', 'Link optional', 'Price optional', 'Priority', 'Note optional'])
    expect(values()).toEqual({ name: '', url: '', price: '', note: '', priority: 'medium' })
    expect(field('name').attributes()).toHaveProperty('autofocus')
    expect(field('url').attributes()).not.toHaveProperty('autofocus')
    expect(button('Add to list').exists()).toBe(true)
  })

  it('opens filled in for an item being edited', () => {
    const { values, button } = open({ item: BOOTS })

    expect(wrapper.find('h2').text()).toBe('Edit item')
    expect(values()).toEqual({
      name: 'Walking boots',
      url: 'https://example.com/boots',
      price: '189.9',
      note: 'Size 44.',
      priority: 'high',
    })
    expect(button('Save').exists()).toBe(true)
  })

  it('shows an unknown price as an empty field', () => {
    const { values } = open({ item: { ...BOOTS, price: null } })
    expect(values().price).toBe('')
  })

  it('offers the three priorities', () => {
    const { field } = open()
    expect(field('priority').findAll('option').map((option) => option.text())).toEqual(['High', 'Medium', 'Low'])
  })

  it('saves what was typed, then closes', async () => {
    const { fill, submit } = open()
    await fill({ name: 'Kettle', url: 'example.com/kettle', price: '25,50', note: 'Red', priority: 'low' })
    await submit()

    expect(wrapper.emitted('save')).toEqual([
      [{ name: 'Kettle', url: 'example.com/kettle', price: '25,50', note: 'Red', priority: 'low' }],
    ])
    await closed()
    expect(wrapper.find('dialog').element.open).toBe(false)
  })

  it('says what is wrong with each field, saves nothing and goes to the first one', async () => {
    const { field, fill, submit } = open()
    await fill({ url: 'javascript:alert(1)', price: 'cheap', note: 'a'.repeat(501) })
    await submit()

    expect(wrapper.findAll('.error').map((error) => error.text())).toEqual([
      'Name is required.',
      'Link must be a web address, like https://example.com.',
      'Price must be a plain number, like 1299.50.',
      'Note must be at most 500 characters.',
    ])
    for (const name of ['name', 'url', 'price', 'note']) {
      expect(field(name).attributes('aria-invalid')).toBe('true')
    }
    expect(field('name').attributes('aria-describedby')).toBe('item-name-error')
    expect(document.activeElement).toBe(field('name').element)
    expect(wrapper.emitted('save')).toBeUndefined()
    expect(wrapper.find('dialog').element.open).toBe(true)
  })

  it('goes to the field that is wrong when the name is fine', async () => {
    const { field, fill, submit } = open()
    await fill({ name: 'Kettle', price: 'cheap' })
    await submit()

    expect(document.activeElement).toBe(field('price').element)
    expect(field('name').attributes('aria-invalid')).toBe('false')
    expect(field('name').attributes('aria-describedby')).toBeUndefined()
  })

  it('clears the messages once the fields are put right', async () => {
    const { fill, submit } = open()
    await submit()
    expect(wrapper.findAll('.error')).toHaveLength(1)

    await fill({ name: 'Kettle' })
    await submit()
    expect(wrapper.emitted('save')).toHaveLength(1)
  })

  it('closes without saving on Cancel', async () => {
    const { fill, button } = open()
    await fill({ name: 'Kettle' })
    await button('Cancel').trigger('click')

    await closed()
    expect(wrapper.emitted('save')).toBeUndefined()
  })

  it('has no lookup button, and says nothing about one, without a lookup service', () => {
    const { button, notes } = open()
    expect(button('Fill in from link')).toBeUndefined()
    expect(notes()).toBe('')
  })
})

describe('ItemForm with a lookup service', () => {
  beforeEach(() => {
    lookup.enabled = true
  })

  it('starts a new item at the link, and says what the button sends', () => {
    const { field, labels, button, notes } = open()

    expect(labels()).toEqual(['Link optional', 'Name', 'Price optional', 'Priority', 'Note optional'])
    expect(field('url').attributes()).toHaveProperty('autofocus')
    expect(field('name').attributes()).not.toHaveProperty('autofocus')
    expect(button('Fill in from link').attributes('disabled')).toBeUndefined()
    expect(notes()).toBe(
      "Fill in from link sends this link to the lookup service, which reads the name and price from the shop's page.",
    )
  })

  it('starts an item being edited at its name', () => {
    const { field } = open({ item: BOOTS })
    expect(field('name').attributes()).toHaveProperty('autofocus')
    expect(field('url').attributes()).not.toHaveProperty('autofocus')
  })

  it('asks for a link before it sends anything', async () => {
    const { field, button, notes } = open()
    await button('Fill in from link').trigger('click')

    expect(notes()).toBe('Paste a link to fill in from.')
    expect(document.activeElement).toBe(field('url').element)
    expect(lookup.product).not.toHaveBeenCalled()
  })

  it('refuses a link that is not a web address, without sending it', async () => {
    const { field, fill, button, notes } = open()
    await fill({ url: 'javascript:alert(1)' })
    await button('Fill in from link').trigger('click')

    expect(notes()).toBe('Link must be a web address, like https://example.com.')
    expect(document.activeElement).toBe(field('url').element)
    expect(lookup.product).not.toHaveBeenCalled()
  })

  it('fills in the name and the price from the page, for you to check', async () => {
    lookup.product.mockResolvedValue({ name: 'Walking boots', price: 189.9, currency: 'EUR' })
    const { field, fill, values, button, notes } = open()
    await fill({ url: 'www.example.com/boots', note: 'Mine', priority: 'high' })
    await button('Fill in from link').trigger('click')
    await flushPromises()

    expect(lookup.product).toHaveBeenCalledExactlyOnceWith('https://www.example.com/boots', {
      signal: expect.any(AbortSignal),
    })
    expect(values()).toEqual({
      name: 'Walking boots',
      url: 'https://www.example.com/boots',
      price: '189.9',
      note: 'Mine',
      priority: 'high',
    })
    expect(notes()).toBe('Filled in from example.com. Check it before you save.')
    expect(document.activeElement).toBe(field('name').element)
    // Nothing is saved until you say so.
    expect(wrapper.emitted('save')).toBeUndefined()
  })

  it('says when the price is in another currency than yours', async () => {
    lookup.product.mockResolvedValue({ name: 'Pencil', price: 129, currency: 'USD' })
    const { fill, button, notes } = open({ currency: 'EUR' })
    await fill({ url: 'https://example.com/pencil' })
    await button('Fill in from link').trigger('click')
    await flushPromises()

    expect(notes()).toBe('Filled in from example.com. Check it before you save. The price there is in USD.')
  })

  it('says nothing about the currency when the page does not name one', async () => {
    lookup.product.mockResolvedValue({ name: 'Kettle', price: 25, currency: null })
    const { fill, button, notes } = open()
    await fill({ url: 'https://example.com/kettle' })
    await button('Fill in from link').trigger('click')
    await flushPromises()

    expect(notes()).toBe('Filled in from example.com. Check it before you save.')
  })

  it('keeps what you typed for anything the page does not say', async () => {
    const { fill, values, button, notes } = open()
    await fill({ url: 'https://example.com/a', name: 'My name for it', price: '12,50' })

    lookup.product.mockResolvedValue({ name: 'Their name for it', price: null, currency: null })
    await button('Fill in from link').trigger('click')
    await flushPromises()
    expect(values()).toMatchObject({ name: 'Their name for it', price: '12,50' })
    expect(notes()).toBe('Filled in from example.com. Check it before you save. The page gives no price.')

    await fill({ name: 'My name for it' })
    lookup.product.mockResolvedValue({ name: '', price: 99, currency: 'EUR' })
    await button('Fill in from link').trigger('click')
    await flushPromises()
    expect(values()).toMatchObject({ name: 'My name for it', price: '99' })
  })

  it('shows that it is working, and cannot be started twice', async () => {
    let answer
    lookup.product.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve
      }),
    )
    const { fill, button } = open()
    await fill({ url: 'https://example.com/kettle' })
    await button('Fill in from link').trigger('click')

    const working = button('Reading the page…')
    expect(working.attributes()).toHaveProperty('disabled')
    expect(button('Fill in from link')).toBeUndefined()

    answer({ name: 'Kettle', price: 25, currency: 'EUR' })
    await flushPromises()
    expect(button('Fill in from link').attributes('disabled')).toBeUndefined()
  })

  it('says why a lookup failed and leaves the form as it was', async () => {
    lookup.product.mockRejectedValue(new Error("The shop's page couldn't be read. Fill in the details yourself."))
    const { fill, values, button, notes } = open()
    await fill({ url: 'https://example.com/kettle', name: 'Kettle', price: '25' })
    await button('Fill in from link').trigger('click')
    await flushPromises()

    expect(notes()).toBe("The shop's page couldn't be read. Fill in the details yourself.")
    expect(values()).toMatchObject({ name: 'Kettle', price: '25' })
    expect(button('Fill in from link').attributes('disabled')).toBeUndefined()
  })

  it('replaces an earlier message with the result of the next lookup', async () => {
    const { fill, button, notes } = open()
    await button('Fill in from link').trigger('click')
    expect(notes()).toBe('Paste a link to fill in from.')

    lookup.product.mockResolvedValue({ name: 'Kettle', price: 25, currency: 'EUR' })
    await fill({ url: 'https://example.com/kettle' })
    await button('Fill in from link').trigger('click')
    await flushPromises()
    expect(notes()).toBe('Filled in from example.com. Check it before you save.')

    lookup.product.mockRejectedValue(new Error('The shop took too long to answer.'))
    await button('Fill in from link').trigger('click')
    await flushPromises()
    expect(notes()).toBe('The shop took too long to answer.')
  })

  it('cancels a lookup that is still running when the form goes away', async () => {
    let signal
    lookup.product.mockImplementation(
      (url, options) =>
        new Promise((resolve, reject) => {
          signal = options.signal
          signal.addEventListener('abort', () => reject(new DOMException('Cancelled.', 'AbortError')))
        }),
    )
    const { fill, values, button } = open()
    await fill({ url: 'https://example.com/kettle' })
    await button('Fill in from link').trigger('click')
    expect(signal.aborted).toBe(false)
    const before = values()

    wrapper.unmount()
    await flushPromises()
    expect(signal.aborted).toBe(true)
    // Nothing is written to a form that is gone: no message, no values.
    expect(before).toMatchObject({ name: '', price: '' })
  })
})
