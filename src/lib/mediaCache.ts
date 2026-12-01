import { db } from './db'

const memoryCache = new Map<string, string>()
const inflight = new Map<string, Promise<string | null>>()

const REMOTE_URL_RE = /^https?:\/\//i
const PREFETCH_CONCURRENCY = 3

export function isRemoteUrl(url?: string | null): url is string {
  return Boolean(url && REMOTE_URL_RE.test(url))
}

/** Lookup sinkron dari memori agar komponen tidak berkedip saat re-render. */
export function getMemoryCachedUrl(url: string): string | null {
  return memoryCache.get(url) ?? null
}

function toObjectUrl(url: string, blob: Blob): string {
  const existing = memoryCache.get(url)
  if (existing) return existing
  const objectUrl = URL.createObjectURL(blob)
  memoryCache.set(url, objectUrl)
  return objectUrl
}

/** Mengambil URL blob dari memori atau Dexie (100% offline). */
export async function getCachedMediaUrl(url: string): Promise<string | null> {
  if (!isRemoteUrl(url)) return url || null
  const mem = memoryCache.get(url)
  if (mem) return mem

  try {
    const entry = await db.cached_media.get(url)
    if (!entry?.blob) return null
    return toObjectUrl(url, entry.blob)
  } catch {
    return null
  }
}

/** Memastikan media tersedia di cache lokal; mengunduh jika online dan belum ter-cache. */
export async function ensureMediaCached(url: string): Promise<string | null> {
  if (!isRemoteUrl(url)) return url || null

  const cached = await getCachedMediaUrl(url)
  if (cached) return cached

  const pending = inflight.get(url)
  if (pending) return pending

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return null
  }

  const task = (async (): Promise<string | null> => {
    try {
      const res = await fetch(url)
      if (!res.ok) return null
      const blob = await res.blob()
      if (!blob || blob.size === 0) return null

      try {
        await db.cached_media.put({
          url,
          blob,
          mimeType: blob.type || 'image/webp',
          size: blob.size,
          cachedAt: Date.now(),
        })
      } catch {
        // Abaikan kegagalan tulis IndexedDB (mis. mode privat), tetap pakai memori sesi
      }

      return toObjectUrl(url, blob)
    } catch {
      return null
    } finally {
      inflight.delete(url)
    }
  })()

  inflight.set(url, task)
  return task
}

/** Mengecek URL mana saja yang sudah tersimpan di cache lokal. */
export async function getCachedUrlsSet(urls: string[]): Promise<Set<string>> {
  const unique = Array.from(new Set(urls.filter(isRemoteUrl)))
  const result = new Set<string>()
  if (unique.length === 0) return result

  for (const u of unique) {
    if (memoryCache.has(u)) result.add(u)
  }

  const missing = unique.filter((u) => !result.has(u))
  if (missing.length === 0) return result

  try {
    const rows = await db.cached_media.bulkGet(missing)
    rows.forEach((row, idx) => {
      if (row?.blob) result.add(missing[idx])
    })
  } catch {
    // IndexedDB tidak tersedia
  }

  return result
}

/** Mengunduh sekumpulan gambar bab dengan batas konkurensi agar ramah kuota & performa HP. */
export async function prefetchChapterMedia(
  urls: string[],
  onProgress?: (done: number, total: number) => void
): Promise<{ cached: number; failed: number }> {
  const unique = Array.from(new Set(urls.filter(isRemoteUrl)))
  const total = unique.length
  if (total === 0) return { cached: 0, failed: 0 }

  const alreadyCached = await getCachedUrlsSet(unique)
  const queue = unique.filter((u) => !alreadyCached.has(u))
  let done = alreadyCached.size
  let cached = alreadyCached.size
  let failed = 0

  onProgress?.(done, total)
  if (queue.length === 0) return { cached, failed }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { cached, failed: queue.length }
  }

  let cursor = 0
  async function worker() {
    while (cursor < queue.length) {
      const idx = cursor++
      const targetUrl = queue[idx]
      const res = await ensureMediaCached(targetUrl)
      if (res) cached++
      else failed++
      done++
      onProgress?.(done, total)
    }
  }

  const workers = Array.from(
    { length: Math.min(PREFETCH_CONCURRENCY, queue.length) },
    () => worker()
  )
  await Promise.all(workers)

  return { cached, failed }
}

/** Menghapus cache gambar lama yang tidak lagi dipakai oleh bab aktif mana pun. */
export async function pruneOrphanMedia(validUrls: Set<string>): Promise<number> {
  try {
    const keys = (await db.cached_media.toCollection().primaryKeys()) as string[]
    const orphans = keys.filter((k) => !validUrls.has(k))
    if (orphans.length === 0) return 0

    await db.cached_media.bulkDelete(orphans)
    for (const url of orphans) {
      const objectUrl = memoryCache.get(url)
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl)
        memoryCache.delete(url)
      }
    }
    return orphans.length
  } catch {
    return 0
  }
}

/** Mengosongkan seluruh cache media lokal dan membebaskan object URL memori. */
export async function clearMediaCache(): Promise<void> {
  for (const objectUrl of memoryCache.values()) {
    URL.revokeObjectURL(objectUrl)
  }
  memoryCache.clear()
  inflight.clear()
  try {
    await db.cached_media.clear()
  } catch {
    // Abaikan jika IndexedDB tidak tersedia
  }
}
