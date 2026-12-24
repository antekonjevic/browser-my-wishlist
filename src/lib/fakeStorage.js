/** A stand-in for localStorage in tests. `broken` makes every call throw, like a blocked store. */
export function fakeStorage(initial = {}, { broken = false } = {}) {
  const data = new Map(Object.entries(initial))
  const guard = () => {
    if (broken) throw new Error('Storage is blocked.')
  }
  return {
    data,
    getItem(key) {
      guard()
      return data.has(key) ? data.get(key) : null
    },
    setItem(key, value) {
      guard()
      data.set(key, String(value))
    },
  }
}
