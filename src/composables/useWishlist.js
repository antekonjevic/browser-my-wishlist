import { ref } from 'vue'
import { MAX_ITEMS, createItem, normalizeFields } from '../lib/items.js'
import { STORAGE_KEY, loadItems, saveItems } from '../lib/storage.js'

/**
 * The list and everything that changes it. Each change writes the whole list to storage.
 *
 * `problem` says when the list on screen and the list in storage may differ: 'unavailable'
 * (storage is blocked), 'unreadable' (part of the stored list was damaged) or 'save-failed'
 * (the last change wasn't written). Null when all is well.
 */
export function createWishlist(storage) {
  const loaded = loadItems(storage)
  const items = ref(loaded.items)
  const problem = ref(loaded.problem)

  function commit(next) {
    items.value = next
    if (saveItems(storage, next)) {
      if (problem.value === 'save-failed') problem.value = null
    } else if (problem.value !== 'unavailable') {
      problem.value = 'save-failed'
    }
  }

  function add(input) {
    if (items.value.length >= MAX_ITEMS) {
      throw new Error(`A list holds up to ${MAX_ITEMS} items. Delete some to add more.`)
    }
    commit([createItem(input), ...items.value])
  }

  function update(id, input) {
    const fields = normalizeFields(input)
    commit(items.value.map((item) => (item.id === id ? { ...item, ...fields } : item)))
  }

  function setGot(id, got) {
    commit(items.value.map((item) => (item.id === id ? { ...item, got } : item)))
  }

  function remove(id) {
    commit(items.value.filter((item) => item.id !== id))
  }

  function replaceAll(next) {
    commit(next)
  }

  /** For the window's `storage` event: picks up a change made in another tab. */
  function onStorageEvent(event) {
    // A null key means the whole storage was cleared.
    if (event.storageArea !== storage || (event.key !== null && event.key !== STORAGE_KEY)) return
    const reloaded = loadItems(storage)
    items.value = reloaded.items
    problem.value = reloaded.problem
  }

  function dismissProblem() {
    problem.value = null
  }

  return { items, problem, add, update, setGot, remove, replaceAll, onStorageEvent, dismissProblem }
}
