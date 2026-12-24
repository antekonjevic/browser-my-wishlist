<script setup>
import { FILTERS, SORTS } from '../lib/list.js'

defineProps({
  // How many items each filter shows: { wanted, got, all }.
  counts: { type: Object, required: true },
})

const filter = defineModel('filter', { type: String, required: true })
const sort = defineModel('sort', { type: String, required: true })

const FILTER_LABELS = { wanted: 'Wanted', got: 'Got', all: 'All' }
const SORT_LABELS = {
  newest: 'Newest first',
  priority: 'Priority',
  'price-low': 'Price, low to high',
  'price-high': 'Price, high to low',
  name: 'Name',
}
</script>

<template>
  <div class="toolbar">
    <div
      class="filters"
      role="group"
      aria-label="Show"
    >
      <button
        v-for="option in FILTERS"
        :key="option"
        type="button"
        class="filter"
        :aria-pressed="filter === option"
        @click="filter = option"
      >
        {{ FILTER_LABELS[option] }} <span class="count">{{ counts[option] }}</span>
      </button>
    </div>

    <div class="sort">
      <label for="list-sort">Sort by</label>
      <select
        id="list-sort"
        v-model="sort"
        class="input"
      >
        <option
          v-for="option in SORTS"
          :key="option"
          :value="option"
        >
          {{ SORT_LABELS[option] }}
        </option>
      </select>
    </div>
  </div>
</template>

<style scoped>
.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.filters {
  display: flex;
  padding: 3px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--surface);
}

.filter {
  min-height: 34px;
  padding: 0 12px;
  border: 0;
  border-radius: 7px;
  background: none;
  font-weight: 600;
  color: var(--muted);
  cursor: pointer;
}

.filter:hover {
  color: var(--text);
}

.filter[aria-pressed='true'] {
  background: var(--accent-soft);
  color: var(--accent);
}

.count {
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}

.sort {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.9375rem;
  color: var(--muted);
}

.sort .input {
  color: var(--text);
}
</style>
