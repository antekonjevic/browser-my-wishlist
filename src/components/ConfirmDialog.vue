<script setup>
import { onMounted, ref } from 'vue'

defineProps({
  title: { type: String, required: true },
  message: { type: String, required: true },
  confirmLabel: { type: String, required: true },
})

const emit = defineEmits(['confirm', 'close'])

const dialog = ref(null)

// A modal <dialog> keeps focus inside, closes on Esc and returns focus to where it came from.
onMounted(() => dialog.value.showModal())

function confirm() {
  emit('confirm')
  dialog.value.close()
}
</script>

<template>
  <dialog
    ref="dialog"
    class="dialog"
    aria-labelledby="confirm-title"
    aria-describedby="confirm-message"
    @close="emit('close')"
  >
    <h2 id="confirm-title">
      {{ title }}
    </h2>
    <p
      id="confirm-message"
      class="message"
    >
      {{ message }}
    </p>
    <div class="dialog-actions">
      <button
        type="button"
        class="button"
        autofocus
        @click="dialog.close()"
      >
        Cancel
      </button>
      <button
        type="button"
        class="button button--primary"
        @click="confirm"
      >
        {{ confirmLabel }}
      </button>
    </div>
  </dialog>
</template>

<style scoped>
.message {
  margin-top: 8px;
  color: var(--muted);
}
</style>
