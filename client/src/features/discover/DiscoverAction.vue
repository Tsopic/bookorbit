<script setup lang="ts">
import { BookOpen, ListFilter, Plus, LoaderCircle } from '@lucide/vue'
import type { BookRequestAvailability } from '@bookorbit/types'
import type { Entry } from './composables/useDiscovery'
const props = defineProps<{ book: Entry; state?: BookRequestAvailability; busy: string | null; error: boolean; canManage?: boolean }>()
const emit = defineEmits<{ request: [book: Entry] }>()
function ask() {
  emit('request', props.book)
}
const labels = {
  pending: 'Awaiting approval',
  approved: 'Approved',
  searching: 'Searching…',
  grabbed: 'Queued',
  downloading: 'Downloading…',
  importing: 'Importing…',
  needs_review: 'Review needed',
  failed: 'Download failed',
  available: 'Available',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
}
const base =
  'flex min-h-9 w-full items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring'
</script>
<template>
  <RouterLink v-if="state?.ownedBookId" :class="[base, 'bg-primary/10 text-primary hover:bg-primary/20']" :to="'/book/' + state.ownedBookId"
    ><BookOpen :size="15" />In library</RouterLink
  >
  <RouterLink
    v-else-if="state?.existingRequestId && state.alreadySubscribed && canManage && state.existingRequestStatus === 'approved'"
    :class="[base, 'bg-primary/10 text-primary hover:bg-primary/20']"
    :to="'/requests/' + state.existingRequestId + '/releases?tab=mine'"
    ><ListFilter :size="15" />Choose release</RouterLink
  >
  <RouterLink
    v-else-if="state?.existingRequestId && state.alreadySubscribed"
    :class="[base, 'bg-muted text-foreground hover:bg-accent']"
    :to="'/requests/' + state.existingRequestId"
    >{{ state.existingRequestStatus ? labels[state.existingRequestStatus] : 'Requested' }}</RouterLink
  >
  <button
    v-else
    :disabled="!state || !!busy"
    :class="[
      base,
      'border border-primary/30 bg-primary/5 text-primary hover:bg-primary hover:text-primary-foreground disabled:cursor-wait disabled:opacity-65',
    ]"
    @click="ask"
  >
    <LoaderCircle v-if="(!state && !error) || busy === book.provider + ':' + book.providerId" class="animate-spin" :size="14" />
    <Plus v-else-if="state" :size="15" />
    {{ !state ? (error ? 'Unavailable' : 'Checking') : state.existingRequestId ? 'Join request' : 'Request' }}
  </button>
</template>
