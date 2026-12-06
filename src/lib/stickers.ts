import { supabase } from './supabase'

export type StickerSlot = 'home_no_due' | 'home_due' | 'quiz_result'

export type QuizStickerMetric = 'perfect' | 'accuracy' | 'wrong_count' | 'correct_count'

export interface StickerRule {
  id: string
  slot: StickerSlot
  label: string
  metric: QuizStickerMetric | null
  minValue: number | null
  maxValue: number | null
  stickerUrls: string[]
  enabled: boolean
  priority: number
}

export interface QuizScoreSnapshot {
  correct: number
  wrong: number
  accuracy: number
}

const MAX_STICKER_BYTES = 5 * 1024 * 1024 // 5 MB (cukup untuk GIF / animated WebP)
const ALLOWED_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'apng', 'svg'])

function client() {
  if (!supabase) throw new Error('Supabase belum dikonfigurasi')
  return supabase
}

function pickRandomUrl(urls: string[], rng: () => number = Math.random): string | null {
  const valid = urls.filter((u) => typeof u === 'string' && u.trim().length > 0)
  if (valid.length === 0) return null
  const idx = Math.min(valid.length - 1, Math.max(0, Math.floor(rng() * valid.length)))
  return valid[idx] ?? null
}

/**
 * Mengecek apakah skor Quiz memenuhi kondisi aturan stiker.
 */
export function matchesQuizStickerRule(rule: StickerRule, score: QuizScoreSnapshot): boolean {
  if (!rule.enabled || rule.slot !== 'quiz_result') return false
  if (rule.stickerUrls.length === 0) return false

  const metric = rule.metric ?? 'accuracy'
  if (metric === 'perfect') {
    return score.wrong === 0 && score.correct > 0
  }

  const value =
    metric === 'accuracy'
      ? score.accuracy
      : metric === 'wrong_count'
        ? score.wrong
        : score.correct

  if (rule.minValue !== null && value < rule.minValue) return false
  if (rule.maxValue !== null && value > rule.maxValue) return false
  return true
}

/**
 * Memilih 1 URL stiker secara acak untuk Home siswa berdasarkan status jatuh tempo FSRS.
 */
export function pickHomeSticker(
  rules: StickerRule[],
  hasDue: boolean,
  rng: () => number = Math.random,
): string | null {
  const targetSlot: StickerSlot = hasDue ? 'home_due' : 'home_no_due'
  const candidates = rules
    .filter((r) => r.enabled && r.slot === targetSlot && r.stickerUrls.length > 0)
    .sort((a, b) => a.priority - b.priority)

  for (const rule of candidates) {
    const picked = pickRandomUrl(rule.stickerUrls, rng)
    if (picked) return picked
  }
  return null
}

/**
 * Memilih 1 URL stiker secara acak dari aturan Quiz aktif dengan prioritas tertinggi
 * yang cocok dengan hasil skor siswa.
 */
export function pickQuizSticker(
  rules: StickerRule[],
  score: QuizScoreSnapshot,
  rng: () => number = Math.random,
): string | null {
  const sorted = [...rules]
    .filter((r) => r.enabled && r.slot === 'quiz_result' && r.stickerUrls.length > 0)
    .sort((a, b) => a.priority - b.priority)

  for (const rule of sorted) {
    if (matchesQuizStickerRule(rule, score)) {
      const picked = pickRandomUrl(rule.stickerUrls, rng)
      if (picked) return picked
    }
  }
  return null
}

interface RawStickerRuleRow {
  id: string
  slot: StickerSlot
  label: string
  metric: QuizStickerMetric | null
  min_value: number | null
  max_value: number | null
  sticker_urls: unknown
  enabled: boolean
  priority: number
}

function mapRow(row: RawStickerRuleRow): StickerRule {
  const urls = Array.isArray(row.sticker_urls)
    ? row.sticker_urls.filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
    : []
  return {
    id: row.id,
    slot: row.slot,
    label: row.label ?? '',
    metric: row.metric ?? null,
    minValue: row.min_value ?? null,
    maxValue: row.max_value ?? null,
    stickerUrls: urls,
    enabled: Boolean(row.enabled),
    priority: Number(row.priority) || 100,
  }
}

export async function fetchStickerRules(): Promise<StickerRule[]> {
  if (!supabase) return []
  const { data, error } = await supabase
    .from('sticker_rules')
    .select('id, slot, label, metric, min_value, max_value, sticker_urls, enabled, priority')
    .order('priority', { ascending: true })
    .order('created_at', { ascending: true })

  if (error) {
    throw new Error(error.message)
  }
  return ((data ?? []) as RawStickerRuleRow[]).map(mapRow)
}

export interface SaveStickerRuleInput {
  id?: string
  slot: StickerSlot
  label: string
  metric: QuizStickerMetric | null
  minValue: number | null
  maxValue: number | null
  stickerUrls: string[]
  enabled: boolean
  priority: number
}

export async function saveStickerRule(input: SaveStickerRuleInput): Promise<StickerRule> {
  const c = client()
  const payload = {
    ...(input.id ? { id: input.id } : {}),
    slot: input.slot,
    label: input.label.trim(),
    metric: input.slot === 'quiz_result' ? input.metric ?? 'accuracy' : null,
    min_value: input.slot === 'quiz_result' ? input.minValue : null,
    max_value: input.slot === 'quiz_result' ? input.maxValue : null,
    sticker_urls: input.stickerUrls,
    enabled: input.enabled,
    priority: input.priority,
    updated_at: new Date().toISOString(),
  }

  const { data, error } = await c
    .from('sticker_rules')
    .upsert(payload, { onConflict: 'id' })
    .select('id, slot, label, metric, min_value, max_value, sticker_urls, enabled, priority')
    .single()

  if (error) throw new Error(error.message)
  return mapRow(data as RawStickerRuleRow)
}

export async function deleteStickerRule(id: string): Promise<void> {
  const c = client()
  const { error } = await c.from('sticker_rules').delete().eq('id', id)
  if (error) throw new Error(error.message)
}

/**
 * Mengupload file stiker asli (mendukung gambar diam maupun animasi GIF/WebP/APNG)
 * ke Supabase Storage bucket `stickers`.
 */
export async function uploadStickerFile(file: File, folder: StickerSlot): Promise<string> {
  if (file.size > MAX_STICKER_BYTES) {
    throw new Error(`Ukuran stiker "${file.name}" melebihi 5 MB.`)
  }
  const ext = (file.name.split('.').pop() || '').toLowerCase()
  const isImageMime = file.type.startsWith('image/')
  if (!isImageMime && !ALLOWED_EXTS.has(ext)) {
    throw new Error(`Format file "${file.name}" tidak didukung. Gunakan PNG, JPG, WebP, GIF, atau APNG.`)
  }

  const c = client()
  const safeExt = ALLOWED_EXTS.has(ext) ? ext : 'png'
  const uniqueId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const path = `${folder}/${uniqueId}.${safeExt}`

  const { error } = await c.storage.from('stickers').upload(path, file, {
    upsert: false,
    cacheControl: '31536000',
    contentType: file.type || undefined,
  })
  if (error) throw new Error(error.message)

  const { data } = c.storage.from('stickers').getPublicUrl(path)
  return data.publicUrl
}

export async function deleteStickerStorageFile(publicUrl: string): Promise<void> {
  if (!supabase) return
  const marker = '/storage/v1/object/public/stickers/'
  const idx = publicUrl.indexOf(marker)
  if (idx === -1) return
  const path = decodeURIComponent(publicUrl.slice(idx + marker.length))
  if (!path) return
  await supabase.storage.from('stickers').remove([path])
}
