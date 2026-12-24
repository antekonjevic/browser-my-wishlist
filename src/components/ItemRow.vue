<script setup>
import { formatPrice, siteName } from '../lib/format.js'

defineProps({
  item: { type: Object, required: true },
  currency: { type: String, required: true },
})

const emit = defineEmits(['toggle', 'edit', 'remove'])

// Medium is the default, so only the items that stand out get a label.
const PRIORITY_LABELS = { high: 'High priority', low: 'Low priority' }
</script>

<template>
  <li
    class="item"
    :class="{ 'item--got': item.got }"
  >
    <input
      class="check"
      type="checkbox"
      :checked="item.got"
      :aria-label="`Got it: ${item.name}`"
      @change="emit('toggle', $event.target.checked)"
    >

    <div class="body">
      <p class="name">
        {{ item.name }}
      </p>
      <p
        v-if="item.url || PRIORITY_LABELS[item.priority]"
        class="meta"
      >
        <span
          v-if="PRIORITY_LABELS[item.priority]"
          class="priority"
          :class="`priority--${item.priority}`"
        >
          {{ PRIORITY_LABELS[item.priority] }}
        </span>
        <!-- item.url is always http(s): lib/items.js refuses anything else. -->
        <a
          v-if="item.url"
          :href="item.url"
          target="_blank"
          rel="noopener noreferrer"
        >
          {{ siteName(item.url) }}
        </a>
      </p>
      <p
        v-if="item.note"
        class="note"
      >
        {{ item.note }}
      </p>
    </div>

    <p
      v-if="item.price !== null"
      class="price"
    >
      {{ formatPrice(item.price, currency) }}
    </p>

    <div class="actions">
      <button
        type="button"
        class="button button--quiet"
        @click="emit('edit')"
      >
        Edit <span class="visually-hidden">{{ item.name }}</span>
      </button>
      <button
        type="button"
        class="button button--quiet"
        @click="emit('remove')"
      >
        Delete <span class="visually-hidden">{{ item.name }}</span>
      </button>
    </div>
  </li>
</template>

<style scoped>
.item {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  grid-template-areas:
    'check body price'
    'check actions actions';
  column-gap: 12px;
  padding: 14px 16px 8px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
}

.check {
  grid-area: check;
  position: relative;
  appearance: none;
  width: 24px;
  height: 24px;
  margin: 1px 0 0;
  border: 2px solid var(--muted);
  border-radius: 50%;
  background: var(--surface);
  cursor: pointer;
}

.check:hover {
  border-color: var(--got);
}

.check:checked {
  border-color: var(--got);
  background: var(--got);
}

/* The tick, drawn as two borders of a rotated box. */
.check:checked::before {
  content: '';
  position: absolute;
  left: 6px;
  top: 2px;
  width: 6px;
  height: 11px;
  border: solid var(--surface);
  border-width: 0 2px 2px 0;
  transform: rotate(45deg);
}

.body {
  grid-area: body;
  min-width: 0;
}

.name {
  font-size: 1.0625rem;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.item--got .name {
  font-weight: 500;
  color: var(--muted);
  text-decoration: line-through;
}

.item--got .price {
  color: var(--muted);
}

.meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 10px;
  margin-top: 2px;
  font-size: 0.875rem;
  color: var(--muted);
}

.meta a {
  overflow-wrap: anywhere;
}

.priority {
  padding: 1px 8px;
  border: 1px solid var(--line);
  border-radius: 999px;
  font-size: 0.8125rem;
  font-weight: 600;
}

.priority--high {
  border-color: transparent;
  background: var(--accent-soft);
  color: var(--accent);
}

.note {
  margin-top: 6px;
  font-size: 0.9375rem;
  color: var(--muted);
  white-space: pre-line;
  overflow-wrap: anywhere;
}

.price {
  grid-area: price;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.actions {
  grid-area: actions;
  display: flex;
  justify-content: flex-end;
  gap: 4px;
  margin: 2px -8px 0 0;
}
</style>
