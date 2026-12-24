import { restoreItems } from './items.js'

/*
 * The list is one JSON array under one localStorage key. Pages at the same address share
 * localStorage, whatever their folder: the prefix keeps this app's keys apart from theirs, for
 * copies that are hosted next to something else.
 */
export const STORAGE_KEY = 'my-wishlist.v1'
// Where the stored text is copied when part of it can't be read, before anything overwrites it.
export const UNREADABLE_KEY = 'my-wishlist.v1.unreadable'

/** The browser's localStorage, or null where the browser blocks it (some private modes). */
export function browserStorage() {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

/**
 * Reads the list. `problem` is null, 'unavailable' (storage is blocked) or 'unreadable' (the
 * stored text is damaged: the items that can be read are returned and the text is kept aside).
 */
export function loadItems(storage) {
  let text
  try {
    text = storage.getItem(STORAGE_KEY)
  } catch {
    return { items: [], problem: 'unavailable' }
  }
  if (text === null) return { items: [], problem: null }

  let list
  try {
    list = JSON.parse(text)
  } catch {
    list = null
  }
  const { items, errors } = restoreItems(Array.isArray(list) ? list : [])
  if (Array.isArray(list) && errors.length === 0) return { items, problem: null }

  try {
    storage.setItem(UNREADABLE_KEY, text)
  } catch {
    // Nothing more to do: the list still loads with what could be read.
  }
  return { items, problem: 'unreadable' }
}

/** Writes the list. False when the browser refuses: storage is blocked or full. */
export function saveItems(storage, items) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(items))
    return true
  } catch {
    return false
  }
}
