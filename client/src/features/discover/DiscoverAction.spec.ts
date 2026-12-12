import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import DiscoverAction from './DiscoverAction.vue'
import { archiveUrl, type Entry } from './composables/useDiscovery'
const book: Entry = { provider: 'openLibrary', providerId: 'OL1W', title: 'Example', authors: ['Author'], coverUrl: '', sourceUrl: '', genre: '' }
const state = { ownedBookId: null, existingRequestId: null, existingRequestStatus: null, alreadySubscribed: false }
function render() {
  return mount(DiscoverAction, {
    props: { book, busy: null, error: false },
    global: { stubs: { RouterLink: { props: ['to'], template: '<a :href="to"><slot/></a>' } } },
  })
}
describe('Discover', () => {
  it('waits for the library check and disables duplicate clicks during a request', async () => {
    const w = render()
    expect(w.get('button').attributes('disabled')).toBeDefined()
    await w.setProps({ state })
    await w.get('button').trigger('click')
    expect(w.emitted('request')).toHaveLength(1)
    await w.setProps({ busy: 'openLibrary:OL1W' })
    expect(w.get('button').attributes('disabled')).toBeDefined()
  })
  it('links to an owned copy, or an active request, and lets another reader join', async () => {
    const w = render()
    await w.setProps({ state: { ...state, ownedBookId: 7 } })
    expect(w.get('a').attributes('href')).toBe('/book/7')
    await w.setProps({ state: { ...state, existingRequestId: 42, alreadySubscribed: true } })
    expect(w.get('a').attributes('href')).toBe('/requests/42')
    await w.setProps({ state: { ...state, existingRequestId: 42 } })
    expect(w.get('button').text()).toContain('Join request')
  })
  it('offers the picker only for approved requests a manager can handle', async () => {
    const w = render()
    const active = { ...state, existingRequestId: 42, alreadySubscribed: true, existingRequestStatus: 'approved' as const }
    await w.setProps({ state: active })
    expect(w.get('a').text()).toBe('Approved')
    await w.setProps({ canManage: true })
    expect(w.get('a').attributes('href')).toBe('/requests/42/releases?tab=mine')
    await w.setProps({ state: { ...active, existingRequestStatus: 'downloading' } })
    expect(w.get('a').text()).toBe('Downloading…')
    await w.setProps({ state: { ...active, existingRequestStatus: 'needs_review' } })
    expect(w.get('a').text()).toBe('Review needed')
  })
  it('keeps archive search input in a single query parameter', () => {
    const url = new URL(archiveUrl('War & Peace #1'))
    expect(url.origin).toBe('https://annas-archive.pk')
    expect([...url.searchParams]).toEqual([['q', 'War & Peace #1']])
  })
})
