// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { formatPrice } from '../lib/format.js'
import ItemRow from './ItemRow.vue'

const BOOTS = {
  id: 'boots',
  name: 'Walking boots',
  url: 'https://www.example.com/boots',
  price: 189.9,
  note: 'Size 44.\nThe brown pair.',
  priority: 'high',
  got: false,
  createdAt: '2026-12-05T10:00:00.000Z',
}

const row = (item, currency = 'EUR') => mount(ItemRow, { props: { item: { ...BOOTS, ...item }, currency } })

describe('ItemRow', () => {
  it('shows everything the item has', () => {
    const wrapper = row()

    expect(wrapper.find('.name').text()).toBe('Walking boots')
    expect(wrapper.find('.priority').text()).toBe('High priority')
    expect(wrapper.find('.priority').classes()).toContain('priority--high')
    expect(wrapper.find('.note').text()).toBe('Size 44.\nThe brown pair.')
    expect(wrapper.find('.price').text()).toBe(formatPrice(189.9, 'EUR'))
    expect(wrapper.classes()).not.toContain('item--got')
    expect(wrapper.find('input').element.checked).toBe(false)
  })

  it('links to the shop by its name, in a new tab, without saying where you came from', () => {
    const link = row().find('a')
    expect(link.text()).toBe('example.com')
    expect(link.attributes()).toMatchObject({
      href: 'https://www.example.com/boots',
      target: '_blank',
      rel: 'noopener noreferrer',
    })
  })

  it('shows the price in the chosen currency', () => {
    expect(row({}, 'USD').find('.price').text()).toBe(formatPrice(189.9, 'USD'))
  })

  it('leaves out what the item does not have', () => {
    const wrapper = row({ url: '', price: null, note: '', priority: 'medium' })

    expect(wrapper.find('.name').text()).toBe('Walking boots')
    for (const part of ['.meta', '.priority', 'a', '.note', '.price']) {
      expect(wrapper.find(part).exists()).toBe(false)
    }
  })

  it('labels a low priority, and shows a link on its own', () => {
    const low = row({ url: '', priority: 'low' })
    expect(low.find('.priority').text()).toBe('Low priority')
    expect(low.find('.priority').classes()).toContain('priority--low')
    expect(low.find('a').exists()).toBe(false)

    const medium = row({ priority: 'medium' })
    expect(medium.find('.priority').exists()).toBe(false)
    expect(medium.find('a').exists()).toBe(true)
  })

  it('shows a price of zero', () => {
    expect(row({ price: 0 }).find('.price').text()).toBe(formatPrice(0, 'EUR'))
  })

  it('marks an item you got', () => {
    const wrapper = row({ got: true })
    expect(wrapper.classes()).toContain('item--got')
    expect(wrapper.find('input').element.checked).toBe(true)
  })

  it('names the item in the labels a screen reader hears', () => {
    const wrapper = row()
    expect(wrapper.find('input').attributes('aria-label')).toBe('Got it: Walking boots')
    expect(wrapper.findAll('button').map((button) => button.text())).toEqual([
      'Edit Walking boots',
      'Delete Walking boots',
    ])
  })

  it('says when it is ticked, unticked, edited or deleted', async () => {
    const wrapper = row()
    const [edit, remove] = wrapper.findAll('button')

    await wrapper.find('input').setValue(true)
    await wrapper.find('input').setValue(false)
    await edit.trigger('click')
    await remove.trigger('click')

    expect(wrapper.emitted('toggle')).toEqual([[true], [false]])
    expect(wrapper.emitted('edit')).toHaveLength(1)
    expect(wrapper.emitted('remove')).toHaveLength(1)
  })
})
