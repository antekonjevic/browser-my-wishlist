// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import ListToolbar from './ListToolbar.vue'

const toolbar = (props = {}) =>
  mount(ListToolbar, {
    props: { counts: { wanted: 3, got: 1, all: 4 }, filter: 'wanted', sort: 'newest', ...props },
  })

describe('ListToolbar', () => {
  it('shows each filter with its count, and which one is on', () => {
    const filters = toolbar().findAll('.filter')

    expect(filters.map((filter) => filter.text())).toEqual(['Wanted 3', 'Got 1', 'All 4'])
    expect(filters.map((filter) => filter.attributes('aria-pressed'))).toEqual(['true', 'false', 'false'])
  })

  it('follows the filter it is given', () => {
    const filters = toolbar({ filter: 'all' }).findAll('.filter')
    expect(filters.map((filter) => filter.attributes('aria-pressed'))).toEqual(['false', 'false', 'true'])
  })

  it('asks for another filter when one is pressed', async () => {
    const wrapper = toolbar()
    await wrapper.findAll('.filter')[1].trigger('click')
    expect(wrapper.emitted('update:filter')).toEqual([['got']])
  })

  it('offers every sort order, with the current one chosen', () => {
    const select = toolbar({ sort: 'price-high' }).find('select')

    expect(select.findAll('option').map((option) => option.text())).toEqual([
      'Newest first',
      'Priority',
      'Price, low to high',
      'Price, high to low',
      'Name',
    ])
    expect(select.element.value).toBe('price-high')
  })

  it('asks for another sort order when one is chosen', async () => {
    const wrapper = toolbar()
    await wrapper.find('select').setValue('name')
    expect(wrapper.emitted('update:sort')).toEqual([['name']])
  })

  it('labels the sort order', () => {
    const wrapper = toolbar()
    expect(wrapper.find('label').text()).toBe('Sort by')
    expect(wrapper.find('label').attributes('for')).toBe(wrapper.find('select').attributes('id'))
  })
})
