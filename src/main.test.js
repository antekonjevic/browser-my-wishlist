// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'

describe('main.js', () => {
  it('starts the app in the page', async () => {
    document.body.innerHTML = '<div id="app"></div>'
    await import('./main.js')

    expect(document.querySelector('#app h1').textContent).toBe('My Wishlist')
    expect(document.querySelector('#app .empty h2').textContent.trim()).toBe('Your wishlist is empty')
  })
})
