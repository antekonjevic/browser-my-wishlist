import { ref, watch } from 'vue'

/**
 * A ref holding one of `choices`, remembered in localStorage. Starts from `fallback` when nothing
 * valid is stored or storage is blocked.
 */
export function useStoredChoice(key, choices, fallback) {
  let initial = fallback
  try {
    const stored = localStorage.getItem(key)
    if (choices.includes(stored)) initial = stored
  } catch {
    // Storage blocked: keep the fallback.
  }

  const choice = ref(initial)
  watch(choice, (value) => {
    try {
      localStorage.setItem(key, value)
    } catch {
      // Keep the choice for this visit.
    }
  })
  return choice
}
