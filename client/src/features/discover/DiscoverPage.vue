<script setup lang="ts">
import { ref } from 'vue'
import { BookOpen, BookPlus, ChevronLeft, ChevronRight, Compass, ExternalLink, Headphones, Search, X } from '@lucide/vue'
import { DialogContent, DialogDescription, DialogOverlay, DialogPortal, DialogRoot, DialogTitle } from 'reka-ui'
import PageTitleRow from '@/components/page-header/PageTitleRow.vue'
import { useDiscovery, keyOf, archiveUrl } from './composables/useDiscovery'
import DiscoverCover from './DiscoverCover.vue'
import DiscoverAction from './DiscoverAction.vue'
const {
  shelves,
  shelf,
  loading,
  failed,
  query,
  medium,
  page,
  pages,
  selected,
  results,
  visible,
  choose,
  load,
  check,
  checkError,
  status,
  request,
  submitting,
  destination,
  canManage,
} = useDiscovery()
const top = ref<HTMLElement>()
function next() {
  page.value++
  top.value?.scrollIntoView()
}
function previous() {
  page.value--
  top.value?.scrollIntoView()
}
function close() {
  selected.value = null
}
function clear() {
  query.value = ''
}
function books() {
  medium.value = 'ebook'
}
function audio() {
  medium.value = 'audiobook'
}
function fromMenu(e: Event) {
  choose((e.target as HTMLSelectElement).value)
}
const control =
  'inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring'
</script>
<template>
  <div class="mx-auto w-full max-w-420 pt-2 pb-10">
    <PageTitleRow :icon="Compass" title="Discover" class="mb-5">
      <template #actions
        ><RouterLink to="/requests?tab=mine" :class="[control, 'border border-border']"><BookPlus :size="16" />My requests</RouterLink></template
      >
    </PageTitleRow>
    <div v-if="failed" role="alert" class="rounded-xl border border-border p-8 text-center">
      Could not load the catalog. <button class="text-primary underline" @click="load">Try again</button>
    </div>
    <p v-else-if="loading || !shelf" role="status">Loading shelves…</p>
    <template v-else>
      <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
        <label
          class="flex min-w-0 grow items-center gap-2 rounded-xl border border-border bg-card px-3 py-2.5 focus-within:ring-2 focus-within:ring-ring sm:max-w-lg"
        >
          <Search :size="17" class="shrink-0 text-muted-foreground" />
          <input
            v-model="query"
            type="search"
            aria-label="Search all shelves"
            placeholder="Search all shelves by title or author"
            class="w-full min-w-0 bg-transparent text-base outline-none sm:text-sm"
          />
        </label>
        <div class="flex gap-1 rounded-xl border border-border bg-muted/50 p-1 max-sm:w-full" aria-label="Request format" role="group">
          <button
            :aria-pressed="medium === 'ebook'"
            :class="[control, 'grow aria-pressed:bg-card aria-pressed:text-primary aria-pressed:shadow-sm']"
            @click="books"
          >
            <BookOpen :size="16" />E-book
          </button>
          <button
            :aria-pressed="medium === 'audiobook'"
            :class="[control, 'grow aria-pressed:bg-card aria-pressed:text-primary aria-pressed:shadow-sm']"
            @click="audio"
          >
            <Headphones :size="16" />Audiobook
          </button>
        </div>
      </div>
      <div v-if="query.trim()" class="mb-3">
        <a
          :href="archiveUrl(query)"
          target="_blank"
          rel="noopener noreferrer"
          class="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
          >Search Anna’s Archive <ExternalLink :size="14"
        /></a>
      </div>
      <nav class="hidden flex-wrap gap-1.5 border-b border-border pb-4 md:flex" aria-label="Shelves">
        <button
          v-for="s in shelves"
          :key="s.key"
          :aria-pressed="!query.trim() && shelf.key === s.key"
          class="rounded-full border border-border px-2.5 py-1.5 text-xs font-medium transition-colors hover:border-primary aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
          @click="choose(s.key)"
        >
          {{ s.label }}
        </button>
      </nav>
      <select aria-label="Shelf" class="w-full rounded-lg border border-border bg-card p-2.5 md:hidden" :value="shelf.key" @change="fromMenu">
        <option v-for="s in shelves" :key="s.key" :value="s.key">{{ s.label }}</option>
      </select>
      <div ref="top" class="mt-5 mb-4 flex scroll-mt-5 items-center justify-between gap-3">
        <div>
          <h2 class="font-serif text-2xl font-semibold tracking-tight sm:text-3xl">{{ query.trim() ? 'Search results' : shelf.label }}</h2>
          <p class="mt-1 text-xs text-muted-foreground">
            {{ results.length }} titles · {{ query.trim() ? 'All shelves' : shelf.source + ' · ' + new Date(shelf.updated).toLocaleDateString() }}
          </p>
        </div>
        <button v-if="query.trim()" :class="control" @click="clear"><X :size="15" />Clear</button>
        <span v-else-if="destination" class="hidden text-xs text-muted-foreground sm:block">Requests go to {{ destination }}</span>
      </div>
      <p class="mb-4 text-[13px] text-muted-foreground">
        Only releases matching the library’s sources and minimum score can download automatically.
        {{
          canManage
            ? 'If a request needs a match, select Choose release to check other sources.'
            : 'Other editions may need approval or manual selection.'
        }}
      </p>
      <p v-if="checkError" class="mb-4 text-sm" role="alert">
        Couldn’t check your library. <button class="text-primary underline" @click="check">Retry</button>
      </p>
      <div v-if="!visible.length" class="my-10 text-center">
        <p class="mb-4 text-muted-foreground">No matches on these shelves.</p>
        <RouterLink to="/requests?tab=search" :class="[control, 'border border-border']">Search in Requests</RouterLink>
      </div>
      <div class="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
        <article v-for="b in visible" :key="keyOf(b)" class="flex min-w-0 flex-col gap-2">
          <button
            class="group flex grow flex-col text-left focus-visible:ring-2 focus-visible:ring-ring"
            :aria-label="'Details for ' + b.title"
            @click="selected = b"
          >
            <DiscoverCover :book="b" class="transition-transform group-hover:-translate-y-1 motion-reduce:transition-none" />
            <span class="mt-3 line-clamp-2 text-sm leading-5 font-semibold group-hover:text-primary">{{ b.title }}</span>
            <span class="mt-0.5 line-clamp-1 text-[13px] text-muted-foreground">{{ b.authors.join(', ') }}</span>
          </button>
          <DiscoverAction :can-manage="canManage" :book="b" :busy="submitting" :state="status(b)" :error="checkError" @request="request" />
        </article>
      </div>
      <div v-if="pages > 1" class="my-7 flex items-center justify-center gap-5">
        <button :class="[control, 'border border-border disabled:opacity-40']" :disabled="page === 1" @click="previous">
          <ChevronLeft :size="16" />Back
        </button>
        <span class="text-sm tabular-nums">{{ page }} / {{ pages }}</span>
        <button :class="[control, 'border border-border disabled:opacity-40']" :disabled="page === pages" @click="next">
          Next<ChevronRight :size="16" />
        </button>
      </div>
      <div class="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-sm text-muted-foreground">
        <span>Catalog listings don’t guarantee a download. Select a cover for details.</span>
      </div>
    </template>
    <DialogRoot :open="!!selected" @update:open="close">
      <DialogPortal>
        <DialogOverlay class="fixed inset-0 z-50 bg-scrim" />
        <DialogContent
          v-if="selected"
          class="fixed top-1/2 left-1/2 z-50 max-h-[90svh] w-[min(94vw,42rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-xl"
        >
          <button class="absolute top-3 right-3 rounded-full p-2 hover:bg-muted" aria-label="Close" @click="close"><X :size="18" /></button>
          <div class="flex flex-col gap-6 sm:flex-row">
            <DiscoverCover :book="selected" class="mx-auto max-w-30 shrink-0 self-start sm:max-w-44" />
            <div class="min-w-0 grow">
              <p class="mb-2 pe-8 text-xs font-medium text-primary">{{ selected.genre || (medium === 'ebook' ? 'E-book' : 'Audiobook') }}</p>
              <DialogTitle class="pe-5 font-serif text-2xl font-semibold">{{ selected.title }}</DialogTitle>
              <DialogDescription class="mt-1 text-sm text-muted-foreground">{{ selected.authors.join(', ') }}</DialogDescription>
              <p v-if="selected.description" class="mt-4 max-h-52 overflow-y-auto text-sm leading-6">{{ selected.description }}</p>
              <p class="mt-5 mb-2 text-xs text-muted-foreground">
                {{ medium === 'ebook' ? 'E-book' : 'Audiobook' }}{{ destination ? ' · ' + destination : '' }}
              </p>
              <DiscoverAction
                :can-manage="canManage"
                :book="selected"
                :busy="submitting"
                :state="status(selected)"
                :error="checkError"
                @request="request"
              />
              <div class="mt-4 flex flex-wrap gap-4 text-[13px] font-medium text-primary">
                <a :href="selected.sourceUrl" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 hover:underline"
                  >View source <ExternalLink :size="14"
                /></a>
                <a
                  :href="archiveUrl(selected.title + ' ' + selected.authors[0])"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="inline-flex items-center gap-1 hover:underline"
                  >Anna’s Archive <ExternalLink :size="14"
                /></a>
              </div>
            </div>
          </div>
        </DialogContent>
      </DialogPortal>
    </DialogRoot>
  </div>
</template>
