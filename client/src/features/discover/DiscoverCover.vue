<script setup lang="ts">
import { ref, watch } from 'vue'
import type { Entry } from './composables/useDiscovery'
const props = defineProps<{ book: Entry }>()
const broken = ref(false)
const useRemote = ref(false)
watch(
  () => props.book.coverUrl,
  () => {
    broken.value = false
    useRemote.value = false
  },
)
function failed() {
  if (props.book.thumbnail && !useRemote.value) useRemote.value = true
  else broken.value = true
}
</script>
<template>
  <div class="relative flex aspect-2/3 w-full items-center justify-center overflow-hidden rounded-sm bg-muted shadow-md ring-1 ring-foreground/10">
    <img
      v-if="!broken"
      :src="useRemote || !book.thumbnail ? book.coverUrl : book.thumbnail"
      loading="lazy"
      decoding="async"
      referrerpolicy="no-referrer"
      alt=""
      class="h-full w-full"
      :class="book.provider === 'apple-audio' ? 'object-contain' : 'object-cover'"
      @error="failed"
    />
    <div v-else class="flex h-full w-full flex-col justify-between border-l-4 border-primary/30 bg-primary/10 p-4 text-center text-primary">
      <span class="text-xs tracking-widest">FOLIO</span><span class="line-clamp-5 font-serif text-lg">{{ book.title }}</span
      ><span class="line-clamp-2 text-xs">{{ book.authors[0] }}</span>
    </div>
    <div class="pointer-events-none absolute inset-y-0 left-1 w-px bg-background/25"></div>
  </div>
</template>
