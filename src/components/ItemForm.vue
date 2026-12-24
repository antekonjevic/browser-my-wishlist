<script setup>
import { onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { siteName } from '../lib/format.js'
import {
  DEFAULT_PRIORITY,
  MAX_NAME,
  MAX_NOTE,
  PRIORITIES,
  fieldErrors,
  normalizeUrl,
} from '../lib/items.js'
import { lookupEnabled, lookupProduct } from '../lib/lookup.js'

const props = defineProps({
  // The item being edited, or null for a new one.
  item: { type: Object, default: null },
  // The currency prices are shown in, to say when a shop's price is in another one.
  currency: { type: String, required: true },
})

const emit = defineEmits(['save', 'close'])

const PRIORITY_LABELS = { high: 'High', medium: 'Medium', low: 'Low' }
// With the lookup, a new item starts from its link: paste it, and the rest fills in.
const FIRST_FIELDS = lookupEnabled ? ['url', 'name'] : ['name', 'url']
const focusField = lookupEnabled && !props.item ? 'url' : 'name'

const dialog = ref(null)
const form = reactive({
  name: props.item?.name ?? '',
  url: props.item?.url ?? '',
  // Shown as typed text, so "12,50" can be entered as well as "12.50".
  price: props.item?.price == null ? '' : String(props.item.price),
  note: props.item?.note ?? '',
  priority: props.item?.priority ?? DEFAULT_PRIORITY,
})
const errors = ref({})

onMounted(() => dialog.value.showModal())

function focus(field) {
  dialog.value.querySelector(`[name="${field}"]`).focus()
}

function submit() {
  errors.value = fieldErrors(form)
  const [firstInvalid] = Object.keys(errors.value)
  if (firstInvalid) {
    focus(firstInvalid)
    return
  }
  emit('save', { ...form })
  dialog.value.close()
}

// The lookup: idle, running, or done with something to say about it.
const looking = ref(false)
const lookupNote = ref('')
let lookupAbort = null

async function fillIn() {
  lookupNote.value = ''
  let url
  try {
    url = normalizeUrl(form.url)
  } catch (error) {
    errors.value = { ...errors.value, url: error.message }
    focus('url')
    return
  }
  if (url === '') {
    errors.value = { ...errors.value, url: 'Paste a link to fill in from.' }
    focus('url')
    return
  }
  form.url = url
  errors.value = { ...errors.value, url: undefined }

  lookupAbort = new AbortController()
  looking.value = true
  try {
    const found = await lookupProduct(url, { signal: lookupAbort.signal })
    // Only what the page says is filled in; what you typed for the rest stays.
    if (found.name) form.name = found.name
    if (found.price !== null) form.price = String(found.price)

    const notes = [`Filled in from ${siteName(url)}. Check it before you save.`]
    if (found.price === null) notes.push('The page gives no price.')
    else if (found.currency && found.currency !== props.currency) {
      notes.push(`The price there is in ${found.currency}.`)
    }
    lookupNote.value = notes.join(' ')
    looking.value = false
    focus('name')
  } catch (error) {
    // Aborted means the form was closed: there is nothing left to tell.
    if (error.name === 'AbortError') return
    looking.value = false
    errors.value = { ...errors.value, url: error.message }
  }
}

onBeforeUnmount(() => lookupAbort?.abort())
</script>

<template>
  <dialog
    ref="dialog"
    class="dialog"
    aria-labelledby="item-form-title"
    @close="emit('close')"
  >
    <form
      novalidate
      @submit.prevent="submit"
    >
      <h2 id="item-form-title">
        {{ item ? 'Edit item' : 'Add an item' }}
      </h2>

      <template
        v-for="field in FIRST_FIELDS"
        :key="field"
      >
        <div
          v-if="field === 'name'"
          class="field"
        >
          <label for="item-name">Name</label>
          <input
            id="item-name"
            v-model="form.name"
            name="name"
            class="input"
            type="text"
            autocomplete="off"
            :autofocus="focusField === 'name'"
            :maxlength="MAX_NAME"
            :aria-invalid="Boolean(errors.name)"
            :aria-describedby="errors.name ? 'item-name-error' : undefined"
          >
          <p
            v-if="errors.name"
            id="item-name-error"
            class="error"
          >
            {{ errors.name }}
          </p>
        </div>

        <div
          v-else
          class="field"
        >
          <label for="item-url">Link <span class="optional">optional</span></label>
          <div class="link">
            <input
              id="item-url"
              v-model="form.url"
              name="url"
              class="input"
              type="text"
              inputmode="url"
              autocomplete="off"
              autocapitalize="off"
              spellcheck="false"
              placeholder="https://"
              :autofocus="focusField === 'url'"
              :aria-invalid="Boolean(errors.url)"
              aria-describedby="item-url-notes"
            >
            <button
              v-if="lookupEnabled"
              type="button"
              class="button"
              :disabled="looking"
              @click="fillIn"
            >
              {{ looking ? 'Reading the page…' : 'Fill in from link' }}
            </button>
          </div>
          <div
            id="item-url-notes"
            aria-live="polite"
          >
            <p
              v-if="errors.url"
              class="error"
            >
              {{ errors.url }}
            </p>
            <p
              v-else-if="lookupNote"
              class="hint"
            >
              {{ lookupNote }}
            </p>
            <p
              v-else-if="lookupEnabled"
              class="hint"
            >
              Fill in from link sends this link to the lookup service, which reads the name and
              price from the shop's page.
            </p>
          </div>
        </div>
      </template>

      <div class="pair">
        <div class="field">
          <label for="item-price">Price <span class="optional">optional</span></label>
          <input
            id="item-price"
            v-model="form.price"
            name="price"
            class="input"
            type="text"
            inputmode="decimal"
            autocomplete="off"
            :aria-invalid="Boolean(errors.price)"
            :aria-describedby="errors.price ? 'item-price-error' : undefined"
          >
          <p
            v-if="errors.price"
            id="item-price-error"
            class="error"
          >
            {{ errors.price }}
          </p>
        </div>

        <div class="field">
          <label for="item-priority">Priority</label>
          <select
            id="item-priority"
            v-model="form.priority"
            name="priority"
            class="input"
          >
            <option
              v-for="priority in PRIORITIES"
              :key="priority"
              :value="priority"
            >
              {{ PRIORITY_LABELS[priority] }}
            </option>
          </select>
        </div>
      </div>

      <div class="field">
        <label for="item-note">Note <span class="optional">optional</span></label>
        <textarea
          id="item-note"
          v-model="form.note"
          name="note"
          class="input"
          rows="3"
          :maxlength="MAX_NOTE"
          :aria-invalid="Boolean(errors.note)"
          :aria-describedby="errors.note ? 'item-note-error' : undefined"
        />
        <p
          v-if="errors.note"
          id="item-note-error"
          class="error"
        >
          {{ errors.note }}
        </p>
      </div>

      <div class="dialog-actions">
        <button
          type="button"
          class="button"
          @click="dialog.close()"
        >
          Cancel
        </button>
        <button
          type="submit"
          class="button button--primary"
        >
          {{ item ? 'Save' : 'Add to list' }}
        </button>
      </div>
    </form>
  </dialog>
</template>

<style scoped>
.field {
  margin-top: 16px;
}

.pair {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

/* The link and its button side by side; the button drops below on a narrow screen. */
.link {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.link .input {
  flex: 1 1 200px;
  width: auto;
}

.link .button {
  flex: 0 0 auto;
  min-height: 42px;
}

label {
  display: block;
  margin-bottom: 4px;
  font-weight: 600;
}

.optional {
  font-weight: 400;
  color: var(--muted);
}

select.input {
  width: 100%;
}

.error,
.hint {
  margin-top: 4px;
  font-size: 0.875rem;
}

.error {
  color: var(--accent);
}

.hint {
  color: var(--muted);
}
</style>
