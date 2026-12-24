/* What the list shows: which items, in what order, and what they add up to. */

export const FILTERS = ['wanted', 'got', 'all']
export const DEFAULT_FILTER = 'wanted'
export const SORTS = ['newest', 'priority', 'price-low', 'price-high', 'name']
export const DEFAULT_SORT = 'newest'

const PRIORITY_RANK = { high: 0, medium: 1, low: 2 }

// ISO timestamps in UTC sort as text.
const newestFirst = (a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0)

// Items without a price go last, whichever way the prices run.
function byPrice(direction) {
  return (a, b) => {
    if (a.price === null || b.price === null) return (a.price === null) - (b.price === null)
    return (a.price - b.price) * direction
  }
}

const COMPARATORS = {
  newest: newestFirst,
  priority: (a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority],
  'price-low': byPrice(1),
  'price-high': byPrice(-1),
  name: (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }),
}

/** The items the chosen filter lets through, in the chosen order. Ties go newest first. */
export function visibleItems(items, { filter = DEFAULT_FILTER, sort = DEFAULT_SORT } = {}) {
  const compare = COMPARATORS[sort] ?? newestFirst
  return items
    .filter((item) => filter === 'all' || item.got === (filter === 'got'))
    .sort((a, b) => compare(a, b) || newestFirst(a, b))
}

export function countItems(items) {
  const got = items.filter((item) => item.got).length
  return { wanted: items.length - got, got, all: items.length }
}

/** What the items you still want cost together, and how many of them have no price. */
export function wantedTotal(items) {
  let cents = 0
  let unpriced = 0
  for (const item of items) {
    if (item.got) continue
    if (item.price === null) unpriced += 1
    // Summed in cents: adding 0.1 and 0.2 as they are gives 0.30000000000000004.
    else cents += Math.round(item.price * 100)
  }
  return { total: cents / 100, unpriced }
}
