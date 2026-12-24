<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import ConfirmDialog from './components/ConfirmDialog.vue'
import ItemForm from './components/ItemForm.vue'
import ItemRow from './components/ItemRow.vue'
import ListToolbar from './components/ListToolbar.vue'
import { useStoredChoice } from './composables/useStoredChoice.js'
import { createWishlist } from './composables/useWishlist.js'
import { MAX_BACKUP_BYTES, buildBackup, decodeBackup, parseBackup } from './lib/backup.js'
import { CURRENCIES, DEFAULT_CURRENCY, formatPrice } from './lib/format.js'
import { DEFAULT_FILTER, DEFAULT_SORT, SORTS, countItems, visibleItems, wantedTotal } from './lib/list.js'
import { lookupEnabled } from './lib/lookup.js'
import { UNREADABLE_KEY, browserStorage } from './lib/storage.js'

const SOURCE_URL = 'https://github.com/antekonjevic/browser-my-wishlist'
// With the lookup, one thing can leave the browser: a link, when you ask to fill in from it.
const TAGLINE = lookupEnabled
  ? 'Kept in this browser. No account.'
  : 'Kept in this browser. Nothing is sent anywhere.'

const PROBLEMS = {
  unavailable:
    "This browser is blocking storage for this site, so your list can't be saved. It will be gone when you close this tab.",
  unreadable: `Part of your saved list couldn't be read and was left out. The original is kept in this browser's storage under "${UNREADABLE_KEY}".`,
  'save-failed':
    "Your last change couldn't be saved. The browser's storage for this site may be full. Export a backup so you don't lose it.",
}

const wishlist = createWishlist(browserStorage())
const { items, problem } = wishlist

const filter = ref(DEFAULT_FILTER)
const sort = useStoredChoice('my-wishlist.sort', SORTS, DEFAULT_SORT)
const currency = useStoredChoice('my-wishlist.currency', CURRENCIES, DEFAULT_CURRENCY)

const counts = computed(() => countItems(items.value))
const visible = computed(() => visibleItems(items.value, { filter: filter.value, sort: sort.value }))

const summary = computed(() => {
  const { wanted } = counts.value
  if (wanted === 0) return ''
  const { total, unpriced } = wantedTotal(items.value)
  const parts = [`${wanted} wanted`]
  if (unpriced < wanted) parts.push(`${formatPrice(total, currency.value)} in total`)
  if (unpriced > 0 && unpriced < wanted) parts.push(`${unpriced} without a price`)
  return parts.join(' · ')
})

const emptyMessage = computed(() => {
  if (filter.value === 'got') return 'Nothing marked as got yet.'
  return 'Everything on your list is marked as got.'
})

// One message at a time, for what an import did or why something failed.
const notice = ref(null)

function fail(error) {
  notice.value = { kind: 'error', text: error.message }
}

// The form: closed, open for a new item, or open on the item being edited.
const formOpen = ref(false)
const editing = ref(null)

function openForm(item = null) {
  editing.value = item
  formOpen.value = true
}

function saveItem(input) {
  try {
    if (editing.value) {
      wishlist.update(editing.value.id, input)
    } else {
      wishlist.add(input)
      // A new item is wanted: make sure it is in view.
      if (filter.value === 'got') filter.value = DEFAULT_FILTER
    }
    notice.value = null
  } catch (error) {
    fail(error)
  }
}

// The question on screen, if any: { title, message, confirmLabel, action }.
const question = ref(null)

function askToDelete(item) {
  question.value = {
    title: `Delete "${item.name}"?`,
    message: "This can't be undone.",
    confirmLabel: 'Delete',
    action: () => wishlist.remove(item.id),
  }
}

function plural(count, noun) {
  return `${count} ${noun}${count === 1 ? '' : 's'}`
}

function exportBackup() {
  const { filename, text } = buildBackup(items.value)
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const fileInput = ref(null)

// The file is checked in full first. Only then is the list replaced, after a confirmation when
// there is something to lose.
async function importBackup(event) {
  const [file] = event.target.files
  // Lets the same file be picked again after a failed attempt.
  event.target.value = ''
  if (!file) return

  let imported
  try {
    if (file.size > MAX_BACKUP_BYTES) throw new Error('This file is too big to be a backup.')
    imported = parseBackup(decodeBackup(await file.arrayBuffer()))
  } catch (error) {
    fail(error)
    return
  }

  const replace = () => {
    wishlist.replaceAll(imported)
    filter.value = DEFAULT_FILTER
    notice.value = { kind: 'info', text: `Imported ${plural(imported.length, 'item')}.` }
  }
  if (items.value.length === 0) {
    replace()
    return
  }
  question.value = {
    title: 'Replace your list?',
    message: `The backup has ${plural(imported.length, 'item')}. Importing it removes the ${plural(items.value.length, 'item')} in your list now.`,
    confirmLabel: 'Replace',
    action: replace,
  }
}

onMounted(() => window.addEventListener('storage', wishlist.onStorageEvent))
onBeforeUnmount(() => window.removeEventListener('storage', wishlist.onStorageEvent))
</script>

<template>
  <div class="page">
    <header class="header">
      <div>
        <h1>My Wishlist</h1>
        <p class="tagline">
          {{ TAGLINE }}
        </p>
      </div>
      <button
        type="button"
        class="button button--primary"
        @click="openForm()"
      >
        Add item
      </button>
    </header>

    <div
      v-if="problem"
      class="notice notice--error"
      role="alert"
    >
      <p>{{ PROBLEMS[problem] }}</p>
      <button
        type="button"
        class="button button--quiet"
        @click="wishlist.dismissProblem()"
      >
        Dismiss
      </button>
    </div>
    <div
      v-if="notice"
      class="notice"
      :class="`notice--${notice.kind}`"
      role="status"
    >
      <p>{{ notice.text }}</p>
      <button
        type="button"
        class="button button--quiet"
        @click="notice = null"
      >
        Dismiss
      </button>
    </div>

    <main>
      <div
        v-if="items.length === 0"
        class="empty"
      >
        <h2>Your wishlist is empty</h2>
        <p>Add the first thing you'd like, with a link and a price if you know them.</p>
        <button
          type="button"
          class="button button--primary"
          @click="openForm()"
        >
          Add your first item
        </button>
      </div>

      <template v-else>
        <ListToolbar
          v-model:filter="filter"
          v-model:sort="sort"
          class="controls"
          :counts="counts"
        />
        <p
          v-if="summary"
          class="summary"
        >
          {{ summary }}
        </p>

        <ul
          v-if="visible.length > 0"
          class="items"
        >
          <ItemRow
            v-for="item in visible"
            :key="item.id"
            :item="item"
            :currency="currency"
            @toggle="(got) => wishlist.setGot(item.id, got)"
            @edit="openForm(item)"
            @remove="askToDelete(item)"
          />
        </ul>
        <p
          v-else
          class="empty empty--filter"
        >
          {{ emptyMessage }}
        </p>
      </template>
    </main>

    <footer class="footer">
      <p>
        Your list is saved in this browser only. Export a backup to keep a copy or to move the list
        to another browser.
      </p>
      <div class="footer-actions">
        <button
          type="button"
          class="button"
          :disabled="items.length === 0"
          @click="exportBackup"
        >
          Export backup
        </button>
        <button
          type="button"
          class="button"
          @click="fileInput.click()"
        >
          Import backup
        </button>
        <input
          ref="fileInput"
          type="file"
          accept=".json,application/json"
          hidden
          @change="importBackup"
        >
        <div class="currency">
          <label for="currency">Currency</label>
          <select
            id="currency"
            v-model="currency"
            class="input"
          >
            <option
              v-for="code in CURRENCIES"
              :key="code"
              :value="code"
            >
              {{ code }}
            </option>
          </select>
        </div>
      </div>
      <p class="links">
        <a :href="SOURCE_URL">Source code</a>
        <a :href="`${SOURCE_URL}/blob/main/PRIVACY.md`">Privacy</a>
      </p>
    </footer>

    <ItemForm
      v-if="formOpen"
      :item="editing"
      :currency="currency"
      @save="saveItem"
      @close="formOpen = false"
    />
    <ConfirmDialog
      v-if="question"
      :title="question.title"
      :message="question.message"
      :confirm-label="question.confirmLabel"
      @confirm="question.action()"
      @close="question = null"
    />
  </div>
</template>

<style scoped>
.page {
  max-width: 720px;
  margin: 0 auto;
  padding: 40px 20px 48px;
}

.header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 28px;
}

h1 {
  font-family: var(--font-serif);
  font-size: 2.25rem;
  line-height: 1.15;
  letter-spacing: -0.01em;
}

.tagline {
  margin-top: 4px;
  color: var(--muted);
}

.notice {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
  padding: 10px 8px 10px 14px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
}

.notice p {
  padding-top: 4px;
}

.notice--error {
  border-color: var(--accent);
  background: var(--accent-soft);
}

.controls {
  margin-bottom: 16px;
}

.summary {
  margin: 0 2px 10px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}

.items {
  display: grid;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.empty {
  padding: 48px 24px;
  border: 1px dashed var(--line);
  border-radius: var(--radius);
  text-align: center;
  color: var(--muted);
}

.empty h2 {
  font-family: var(--font-serif);
  font-size: 1.5rem;
  color: var(--text);
}

.empty .button {
  margin-top: 20px;
}

.empty--filter {
  padding: 32px 24px;
}

.footer {
  margin-top: 40px;
  padding-top: 20px;
  border-top: 1px solid var(--line);
  font-size: 0.9375rem;
  color: var(--muted);
}

.footer-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 12px;
}

.footer-actions .button,
.footer-actions .input {
  color: var(--text);
}

.currency {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
}

.links {
  display: flex;
  gap: 16px;
  margin-top: 20px;
}
</style>
