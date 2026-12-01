import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CachedMedia } from './db'

const store = new Map<string, CachedMedia>()

vi.mock('./db', () => ({
  db: {
    cached_media: {
      get: vi.fn(async (url: string) => store.get(url)),
      put: vi.fn(async (entry: CachedMedia) => {
        store.set(entry.url, entry)
        return entry.url
      }),
      bulkGet: vi.fn(async (urls: string[]) => urls.map((u) => store.get(u))),
      bulkDelete: vi.fn(async (urls: string[]) => {
        urls.forEach((u) => store.delete(u))
      }),
      clear: vi.fn(async () => {
        store.clear()
      }),
      toCollection: vi.fn(() => ({
        primaryKeys: vi.fn(async () => Array.from(store.keys())),
      })),
    },
  },
}))

import {
  clearMediaCache,
  ensureMediaCached,
  getCachedMediaUrl,
  getCachedUrlsSet,
  getMemoryCachedUrl,
  prefetchChapterMedia,
  pruneOrphanMedia,
} from './mediaCache'

describe('mediaCache', () => {
  let blobCounter = 0

  beforeEach(async () => {
    store.clear()
    blobCounter = 0
    vi.stubGlobal('navigator', { onLine: true })
    vi.stubGlobal('URL', {
      createObjectURL: vi.fn(() => `blob:mock-${++blobCounter}`),
      revokeObjectURL: vi.fn(),
    })
    await clearMediaCache()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('mengunduh saat online dan menyajikan dari cache lokal saat offline', async () => {
    const mockBlob = new Blob(['img-bytes'], { type: 'image/webp' })
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      blob: async () => mockBlob,
    })
    vi.stubGlobal('fetch', fetchMock)

    const url = 'https://example.supabase.co/storage/v1/object/public/kanji-illustrations/hi.webp'
    const first = await ensureMediaCached(url)
    expect(first).toBe('blob:mock-1')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(store.has(url)).toBe(true)
    expect(getMemoryCachedUrl(url)).toBe('blob:mock-1')

    // Simulasi offline & session baru (hapus memory cache saja, IDB tetap ada)
    vi.stubGlobal('navigator', { onLine: false })
    const offline = await getCachedMediaUrl(url)
    expect(offline).toBe('blob:mock-1')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('mengembalikan null saat offline dan media belum pernah di-cache', async () => {
    vi.stubGlobal('navigator', { onLine: false })
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    const url = 'https://example.supabase.co/storage/v1/object/public/kanji-illustrations/mizu.webp'
    const res = await ensureMediaCached(url)
    expect(res).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('melakukan deduplikasi request paralel untuk URL yang sama', async () => {
    const mockBlob = new Blob(['same'], { type: 'image/webp' })
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      blob: async () => mockBlob,
    })
    vi.stubGlobal('fetch', fetchMock)

    const url = 'https://example.supabase.co/storage/v1/object/public/kanji-illustrations/ki.webp'
    const [a, b, c] = await Promise.all([
      ensureMediaCached(url),
      ensureMediaCached(url),
      ensureMediaCached(url),
    ])

    expect(a).toBe('blob:mock-1')
    expect(b).toBe('blob:mock-1')
    expect(c).toBe('blob:mock-1')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('prefetchChapterMedia melewati URL yang sudah ter-cache dan melaporkan progres', async () => {
    const existingUrl = 'https://example.supabase.co/a.webp'
    const newUrl = 'https://example.supabase.co/b.webp'
    store.set(existingUrl, {
      url: existingUrl,
      blob: new Blob(['cached'], { type: 'image/webp' }),
      mimeType: 'image/webp',
      size: 6,
      cachedAt: 1000,
    })

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      blob: async () => new Blob(['new'], { type: 'image/webp' }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const progressUpdates: Array<[number, number]> = []
    const result = await prefetchChapterMedia([existingUrl, newUrl, existingUrl], (done, total) => {
      progressUpdates.push([done, total])
    })

    expect(result).toEqual({ cached: 2, failed: 0 })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledWith(newUrl)
    expect(progressUpdates[0]).toEqual([1, 2])
    expect(progressUpdates[progressUpdates.length - 1]).toEqual([2, 2])

    const cachedSet = await getCachedUrlsSet([existingUrl, newUrl])
    expect(cachedSet.size).toBe(2)
  })

  it('pruneOrphanMedia hanya menghapus URL yang tidak lagi aktif', async () => {
    const keepUrl = 'https://example.supabase.co/keep.webp'
    const oldUrl = 'https://example.supabase.co/old.webp'
    const mockBlob = new Blob(['x'], { type: 'image/webp' })

    store.set(keepUrl, { url: keepUrl, blob: mockBlob, mimeType: 'image/webp', size: 1, cachedAt: 1 })
    store.set(oldUrl, { url: oldUrl, blob: mockBlob, mimeType: 'image/webp', size: 1, cachedAt: 1 })

    const removed = await pruneOrphanMedia(new Set([keepUrl]))
    expect(removed).toBe(1)
    expect(store.has(keepUrl)).toBe(true)
    expect(store.has(oldUrl)).toBe(false)
  })
})
