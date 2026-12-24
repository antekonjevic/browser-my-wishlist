import { MAX_ITEMS, restoreItems } from './items.js'

/* The backup file: every item as JSON, the only copy of the list outside this browser. */

export const BACKUP_APP = 'my-wishlist'
export const BACKUP_VERSION = 1
export const MAX_BACKUP_BYTES = 5 * 1024 * 1024

const pad = (number) => String(number).padStart(2, '0')

/** The file to download: its name, dated today, and its text. */
export function buildBackup(items, now = new Date()) {
  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  const data = {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    items,
  }
  return { filename: `my-wishlist-${date}.json`, text: `${JSON.stringify(data, null, 2)}\n` }
}

/** A file's bytes as text. Anything but UTF-8 is refused, not imported with garbled letters. */
export function decodeBackup(bytes) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    throw new Error("This file isn't a My Wishlist backup.")
  }
}

/**
 * The items in a backup file's text. Checks the whole file and changes nothing: one item that
 * breaks a rule rejects the file, so an import is never half of what the file holds.
 */
export function parseBackup(text) {
  let data
  try {
    data = JSON.parse(text)
  } catch {
    data = null
  }
  if (data === null || typeof data !== 'object' || data.app !== BACKUP_APP) {
    throw new Error("This file isn't a My Wishlist backup.")
  }
  if (data.version !== BACKUP_VERSION) {
    throw new Error("This backup comes from a version of My Wishlist that this one can't read.")
  }
  if (!Array.isArray(data.items)) {
    throw new Error('This backup has no list of items.')
  }
  if (data.items.length > MAX_ITEMS) {
    throw new Error(`This backup has ${data.items.length} items; a list holds up to ${MAX_ITEMS}.`)
  }

  const { items, errors } = restoreItems(data.items)
  if (errors.length > 0) {
    const [{ index, message }] = errors
    throw new Error(`Item ${index + 1} in this backup can't be read: ${message}`)
  }
  return items
}
