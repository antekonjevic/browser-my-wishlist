import { describe, expect, it } from 'vitest'
import { extractProduct, parsePrice } from './extract.js'

const jsonLd = (data) => `<script type="application/ld+json">${JSON.stringify(data)}</script>`

describe('parsePrice', () => {
  it.each([
    [1299.5, 1299.5],
    ['1299.50', 1299.5],
    ['1299,50', 1299.5],
    ['1,299.50', 1299.5],
    ['1.299,50', 1299.5],
    ['1 299,50 kn', 1299.5],
    ['€ 42', 42],
    ['1,299', 1299],
    ['1.299.000', 1299000],
    ['19.999', 20],
    ['0', 0],
  ])('reads %j as %j', (text, amount) => {
    expect(parsePrice(text)).toBe(amount)
  })

  it.each(['', 'free', null, undefined, -5, NaN, Infinity, '9999999999999', {}])(
    'finds no price in %j',
    (value) => {
      expect(parsePrice(value)).toBeNull()
    },
  )
})

describe('extractProduct', () => {
  it('reads a schema.org Product', () => {
    const html = jsonLd({
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: 'Walking boots',
      offers: { '@type': 'Offer', price: '189.90', priceCurrency: 'EUR' },
    })
    expect(extractProduct(html)).toEqual({ name: 'Walking boots', price: 189.9, currency: 'EUR' })
  })

  it('finds the Product inside @graph, among other things', () => {
    const html = jsonLd({
      '@graph': [
        { '@type': 'WebSite', name: 'The Shop' },
        { '@type': 'BreadcrumbList', itemListElement: [{ name: 'Shoes' }] },
        { '@type': ['Product', 'Thing'], name: 'Boots', offers: [{ price: 99, priceCurrency: 'usd' }] },
      ],
    })
    expect(extractProduct(html)).toEqual({ name: 'Boots', price: 99, currency: 'USD' })
  })

  it('takes the lowest price of a range, and a price given as a specification', () => {
    const range = jsonLd({ '@type': 'Product', name: 'A', offers: { '@type': 'AggregateOffer', lowPrice: '10.00', highPrice: '20.00', priceCurrency: 'GBP' } })
    expect(extractProduct(range)).toEqual({ name: 'A', price: 10, currency: 'GBP' })

    const spec = jsonLd({ '@type': 'Product', name: 'B', offers: { priceSpecification: { price: '7,50', priceCurrency: 'EUR' } } })
    expect(extractProduct(spec)).toEqual({ name: 'B', price: 7.5, currency: 'EUR' })
  })

  it('skips broken JSON-LD and uses the next source', () => {
    const html = `<script type="application/ld+json">{ not json </script>
      <meta property="og:title" content="Moka pot, 6 cups">
      <meta property="product:price:amount" content="42.00">
      <meta property="product:price:currency" content="EUR">`
    expect(extractProduct(html)).toEqual({ name: 'Moka pot, 6 cups', price: 42, currency: 'EUR' })
  })

  it('reads meta tags whatever the order and quoting of their attributes', () => {
    const html = `<META content='Lamp &amp; shade' property='og:title' />
      <meta itemprop=price content=80>
      <meta itemprop="priceCurrency" content="chf">`
    expect(extractProduct(html)).toEqual({ name: 'Lamp & shade', price: 80, currency: 'CHF' })
  })

  it('combines a name from JSON-LD with a price from meta tags', () => {
    const html = `${jsonLd({ '@type': 'Product', name: 'Kettle' })}
      <meta property="og:title" content="Kettle | The Shop">
      <meta property="og:price:amount" content="25">`
    expect(extractProduct(html)).toEqual({ name: 'Kettle', price: 25, currency: null })
  })

  it('falls back to the page title for the name', () => {
    const html = '<html><head><title>\n  A weekend on Vis &#8211; Ferries\n</title></head></html>'
    expect(extractProduct(html)).toEqual({ name: 'A weekend on Vis – Ferries', price: null, currency: null })
  })

  it('reports no currency without a price', () => {
    const html = '<meta property="product:price:currency" content="EUR"><title>Thing</title>'
    expect(extractProduct(html)).toEqual({ name: 'Thing', price: null, currency: null })
  })

  it('finds nothing in a page that says nothing', () => {
    expect(extractProduct('<html><body><p>Hello</p></body></html>')).toEqual({
      name: null,
      price: null,
      currency: null,
    })
    expect(extractProduct('')).toEqual({ name: null, price: null, currency: null })
  })

  it('returns text, never markup: a name is only ever shown as text', () => {
    const html = jsonLd({ '@type': 'Product', name: '<img src=x onerror=alert(1)>' })
    expect(extractProduct(html).name).toBe('<img src=x onerror=alert(1)>')
  })

  it('cuts an endless name short and survives deeply nested data', () => {
    let nested = { '@type': 'Product', name: 'x'.repeat(5000) }
    for (let depth = 0; depth < 200; depth += 1) nested = { child: nested }
    expect(extractProduct(jsonLd(nested)).name).toHaveLength(300)
  })

  it('leaves alone what is not a character it knows', () => {
    const html = '<title>Caf&eacute; &AMP; bar &#x2013; &#X41; &#0; &#x110000; &#99999999;</title>'
    expect(extractProduct(html).name).toBe('Caf&eacute; & bar – A &#0; &#x110000; &#99999999;')
  })

  it('takes a name of nothing but spaces as no name', () => {
    expect(extractProduct(jsonLd({ '@type': 'Product', name: ' \n\t ' })).name).toBeNull()
    expect(extractProduct('<title> &nbsp; </title>').name).toBeNull()
  })

  it('keeps the price when the currency is not a three-letter code', () => {
    const priced = (priceCurrency) => jsonLd({ '@type': 'Product', name: 'Mug', offers: { price: 9, priceCurrency } })
    expect(extractProduct(priced(978))).toEqual({ name: 'Mug', price: 9, currency: null })
    expect(extractProduct(priced('euro'))).toEqual({ name: 'Mug', price: 9, currency: null })
    expect(extractProduct(priced(' eur '))).toEqual({ name: 'Mug', price: 9, currency: 'EUR' })
  })

  it('skips offers that are not objects', () => {
    const html = jsonLd({ '@type': 'Product', name: 'Mug', offers: [null, 'ask in store', 12, { price: '7.50' }] })
    expect(extractProduct(html)).toEqual({ name: 'Mug', price: 7.5, currency: null })
  })

  it('reads a price specification, with the currency from the offer when it has none', () => {
    const html = jsonLd({
      '@type': 'Product',
      name: 'Tent',
      offers: { priceCurrency: 'SEK', priceSpecification: [null, { '@type': 'UnitPriceSpecification', price: 1499 }] },
    })
    expect(extractProduct(html)).toEqual({ name: 'Tent', price: 1499, currency: 'SEK' })
  })

  it('keeps the first price when a later product only adds the name', () => {
    const html = jsonLd([
      { '@type': 'Product', offers: { price: 30, priceCurrency: 'EUR' } },
      { '@type': 'Product', name: 'Scarf', offers: { price: 99, priceCurrency: 'USD' } },
    ])
    expect(extractProduct(html)).toEqual({ name: 'Scarf', price: 30, currency: 'EUR' })
  })

  it('ignores meta tags without content and repeats of one it has', () => {
    const html = `<meta property="og:title">
      <meta content="No key at all">
      <meta property="og:title" content="First">
      <meta property="OG:TITLE" content="Second">`
    expect(extractProduct(html).name).toBe('First')
  })
})
