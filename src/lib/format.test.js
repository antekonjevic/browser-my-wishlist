import { afterEach, describe, expect, it, vi } from 'vitest'

// format.js reads the browser's language once, when it loads: each test loads it afresh.
async function loadFormat(language) {
  vi.resetModules()
  vi.stubGlobal('navigator', { language })
  return import('./format.js')
}

afterEach(() => vi.unstubAllGlobals())

describe('formatPrice', () => {
  it("writes a price the way the browser's language does", async () => {
    const british = await loadFormat('en-GB')
    expect(british.formatPrice(1299.5, 'EUR')).toBe('€1,299.50')
    expect(british.formatPrice(0, 'GBP')).toBe('£0.00')

    const croatian = await loadFormat('hr-HR')
    expect(croatian.formatPrice(1299.5, 'EUR').replace(/\s/g, ' ')).toBe('1.299,50 €')
  })

  it('uses the currency it is given, each time', async () => {
    const { formatPrice } = await loadFormat('en-US')
    expect(formatPrice(5, 'USD')).toBe('$5.00')
    expect(formatPrice(5, 'EUR')).toBe('€5.00')
    expect(formatPrice(7, 'USD')).toBe('$7.00')
    expect(formatPrice(1200, 'JPY')).toBe('¥1,200')
  })

  it('falls back to English when the browser names no language', async () => {
    const { formatPrice } = await loadFormat('')
    expect(formatPrice(1299.5, 'USD')).toBe('$1,299.50')
  })
})

describe('siteName', () => {
  it('shows the site without its www', async () => {
    const { siteName } = await loadFormat('en-GB')
    expect(siteName('https://www.example.com/boots?size=44')).toBe('example.com')
    expect(siteName('https://books.example.com/')).toBe('books.example.com')
  })

  it('shows text that is not an address as it is', async () => {
    const { siteName } = await loadFormat('en-GB')
    expect(siteName('not a link')).toBe('not a link')
  })
})

describe('the currency list', () => {
  it('offers the default', async () => {
    const { CURRENCIES, DEFAULT_CURRENCY } = await loadFormat('en-GB')
    expect(CURRENCIES).toContain(DEFAULT_CURRENCY)
  })
})
