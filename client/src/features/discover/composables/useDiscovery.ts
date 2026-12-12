import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toast } from 'vue-sonner'
import type { BookRequestMediaKind, MetadataCandidate, BookRequestAvailability } from '@bookorbit/types'
import { Permission } from '@bookorbit/types'
import { usePermissions } from '@/features/auth/composables/usePermissions'
import { useLibraries } from '@/features/library/composables/useLibraries'
import { api } from '@/lib/api'
import { useRequestSubmission } from '@/features/book-requests/composables/useRequestSubmission'
import { useBookRequestProgress } from '@/features/book-requests/composables/useBookRequestProgress'
import { useCoalescedRefresh } from '@/features/book-requests/composables/useCoalescedRefresh'
import { useBookRequestSummary } from '@/features/book-requests/composables/useBookRequestSummary'
import { useRequestLanguageDefault, useRequestDestinationDefault } from '@/features/book-requests/composables/useRequestDestinationDefault'

export type Entry = MetadataCandidate & { title: string; authors: string[]; genre: string; thumbnail?: string; sourceUrl: string; coverUrl: string }
type Shelf = { key: string; label: string; source: string; updated: string; books: Entry[] }
const pageSize = 24
const normalize = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
export const keyOf = (b: Entry) => b.provider + ':' + b.providerId
export function archiveUrl(q: string) {
  return 'https://annas-archive.pk/search?q=' + encodeURIComponent(q)
}
export function useDiscovery() {
  const route = useRoute(),
    router = useRouter()
  const shelves = ref<Shelf[]>([]),
    loading = ref(false),
    failed = ref(false)
  const query = ref(''),
    page = ref(1),
    selected = ref<Entry | null>(null)
  const { submit, submitting, lastFailure } = useRequestSubmission()
  const { refreshSummary } = useBookRequestSummary()
  const languages = useRequestLanguageDefault(),
    defaults = useRequestDestinationDefault()
  const medium = ref<BookRequestMediaKind>(route.query.shelf === 'audiobooks' ? 'audiobook' : 'ebook')
  const shelf = computed(() => shelves.value.find((s) => s.key === route.query.shelf) ?? shelves.value[0])
  const { libraries, fetchLibraries } = useLibraries()
  const { hasPermission } = usePermissions()
  const canManage = computed(() => hasPermission(Permission.ManageBookRequests))
  const onlyLibrary = computed(() => {
    const writable = libraries.value.filter((library) => !library.readOnly)
    return writable.length === 1 && hasPermission(Permission.BookRequestAutoApprove) ? writable[0] : undefined
  })
  const destination = computed(() => defaults.defaultFor(medium.value).libraryName ?? onlyLibrary.value?.name)
  const all = computed(() => {
    const unique = new Map<string, Entry>()
    for (const s of shelves.value)
      for (const b of s.books) {
        const k = normalize(b.title + ' ' + b.authors[0])
        if (!unique.has(k)) unique.set(k, b)
      }
    return [...unique.values()]
  })
  const results = computed(() => {
    const q = normalize(query.value)
    if (!q) return shelf.value?.books ?? []
    const terms = q.split(/\s+/)
    return all.value.filter((b) => {
      const text = normalize([b.title, ...b.authors, b.genre].join(' '))
      return terms.every((t) => text.includes(t))
    })
  })
  const visible = computed(() => results.value.slice((page.value - 1) * pageSize, page.value * pageSize))
  const pages = computed(() => Math.ceil(results.value.length / pageSize))
  function choose(key: string) {
    query.value = ''
    page.value = 1
    medium.value = key === 'audiobooks' ? 'audiobook' : 'ebook'
    void router.replace({ query: { shelf: key } })
  }
  watch([query, shelf], () => {
    page.value = 1
  })
  const states = ref<Record<string, BookRequestAvailability>>({})
  const checkError = ref(false)
  const stateKey = (b: Entry, kind: BookRequestMediaKind) => kind + '|' + keyOf(b)
  const status = (b: Entry) => states.value[stateKey(b, medium.value)]
  let current = 0
  async function check() {
    const seq = ++current,
      kind = medium.value,
      batch = visible.value
    checkError.value = false
    if (!batch.length) return
    try {
      const items = batch.map((b) => ({ title: b.title, author: b.authors[0], mediaKind: kind, providerKey: b.provider, providerId: b.providerId }))
      const r = await api('/api/v1/book-requests/availability', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items }),
      })
      if (!r.ok) throw Error()
      const rows: BookRequestAvailability[] = await r.json()
      if (rows.length !== batch.length) throw Error()
      if (current === seq)
        batch.forEach((b, i) => {
          states.value[stateKey(b, kind)] = rows[i]!
        })
    } catch {
      if (current === seq) checkError.value = true
    }
  }
  const { onRequestsChanged } = useBookRequestProgress()
  onRequestsChanged(
    useCoalescedRefresh(() => {
      void check()
    }, 800),
  )
  watch([visible, medium], (_, __, clean) => {
    ++current
    const handle = setTimeout(check, query.value ? 220 : 0)
    clean(() => clearTimeout(handle))
  })
  async function load() {
    loading.value = true
    failed.value = false
    try {
      const r = await fetch('/discovery-data/catalog.json', { cache: 'no-cache', credentials: 'omit' })
      if (!r.ok) throw Error()
      const data: Shelf[] = await r.json()
      if (!data.length) throw Error()
      shelves.value = data
    } catch {
      failed.value = true
    } finally {
      loading.value = false
    }
  }
  onMounted(() => {
    void load()
    void fetchLibraries()
    void defaults.load()
    void languages.load()
  })
  async function request(b: Entry) {
    const kind = medium.value
    if (submitting.value || !status(b) || status(b)?.ownedBookId || status(b)?.alreadySubscribed) return
    const fallback = defaults.defaultFor(kind).libraryId === null ? onlyLibrary.value : undefined
    const result = await submit(b, {
      mediaKind: kind,
      language: languages.resolveLanguage(null),
      targetLibraryId: fallback?.id,
      targetFolderId: fallback?.folders[0]?.id,
    })
    if (!result) {
      toast.error(lastFailure.value?.message || 'Could not confirm your request. Check My requests before trying again.')
      void check()
      return
    }
    ++current
    states.value[stateKey(b, kind)] = {
      ownedBookId: null,
      alreadySubscribed: true,
      existingRequestId: result.request.id,
      existingRequestStatus: result.request.status,
    }
    toast.success((result.subscribed ? 'Joined request for ' : 'Requested ') + b.title)
    void refreshSummary()
    void check()
  }
  return {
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
  }
}
