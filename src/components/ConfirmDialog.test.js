// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ConfirmDialog from './ConfirmDialog.vue'

let wrapper

function open() {
  wrapper = mount(ConfirmDialog, {
    props: { title: 'Delete "Kettle"?', message: "This can't be undone.", confirmLabel: 'Delete' },
    attachTo: document.body,
  })
  const [cancel, confirm] = wrapper.findAll('button')
  return { cancel, confirm }
}

afterEach(() => wrapper.unmount())

describe('ConfirmDialog', () => {
  it('opens as a modal dialog that asks the question', () => {
    const { cancel, confirm } = open()
    const dialog = wrapper.find('dialog')

    expect(dialog.element.open).toBe(true)
    expect(dialog.find('h2').text()).toBe('Delete "Kettle"?')
    expect(dialog.find('p').text()).toBe("This can't be undone.")
    expect(cancel.text()).toBe('Cancel')
    expect(confirm.text()).toBe('Delete')
    // The safe answer is the one Enter gives.
    expect(cancel.attributes()).toHaveProperty('autofocus')
  })

  it('confirms, then closes', async () => {
    const { confirm } = open()
    await confirm.trigger('click')

    await vi.waitFor(() => expect(wrapper.emitted('close')).toHaveLength(1))
    expect(wrapper.emitted('confirm')).toHaveLength(1)
    expect(wrapper.find('dialog').element.open).toBe(false)
  })

  it('closes without confirming on Cancel', async () => {
    const { cancel } = open()
    await cancel.trigger('click')

    await vi.waitFor(() => expect(wrapper.emitted('close')).toHaveLength(1))
    expect(wrapper.emitted('confirm')).toBeUndefined()
  })
})
