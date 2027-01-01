import { db, type PendingReviewLog } from './db'
import { deriveBoxFromFSRS, getCardRetrievability, type FSRSCardSnapshot, type ReviewRating } from './fsrs'
import type { SessionDetails } from './sessionDetails'
import { isDue, shouldUpdateSRS, type CardStat } from './srs'
import type { VocabQuizDirection } from './vocabQuiz'
import { supabase } from './supabase'
import { parseSelection, pickSelection } from './settings'
import { isGuestModeActive } from './learningPreferences'
import { useAuth } from '../store/useAuth'
import { useContentStore } from '../store/useContentStore'
import { useSelection } from '../store/useSelection'
import { useVocabStore } from '../store/useVocabStore'
import { useKanjiStore } from '../store/useKanjiStore'

const LEGACY_SNAPSHOT = 'kana-legacy-snapshot'
const LEGACY_DONE = 'kana-legacy-migrated'
const LAST_SYNCED_USER_KEY = 'enna_last_synced_user_id'

function isMissingRpcSignatureError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false
  if (err.code === 'PGRST202' || err.code === '42883') return true
  const msg = err.message ?? ''
  return /could not find the function|function .* does not exist/i.test(msg)
}

function isMissingColumnError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false
  if (err.code === '42703' || err.code === 'PGRST204') return true
  return /column .*fsrs.* does not exist/i.test(err.message ?? '')
}

function parseFsrsSnapshot(raw: unknown): FSRSCardSnapshot | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const candidate = raw as Partial<FSRSCardSnapshot>
  if (typeof candidate.due !== 'number' || typeof candidate.stability !== 'number') {
    return undefined
  }
  return candidate as FSRSCardSnapshot
}

function pickNewerFsrs(
  remote?: FSRSCardSnapshot,
  local?: FSRSCardSnapshot,
): FSRSCardSnapshot | undefined {
  if (remote && local) {
    return (remote.lastReview ?? 0) >= (local.lastReview ?? 0) ? remote : local
  }
  return remote ?? local
}

/**
 * Memastikan saat akun yang login berganti tanpa melalui modal logout
 * (mis. sesi kedaluwarsa atau login akun lain), progres lokal akun sebelumnya
 * tidak bocor ke akun yang baru.
 */
async function ensureUserIsolation(userId: string): Promise<void> {
  let prevUserId: string | null = null
  try {
    prevUserId = localStorage.getItem(LAST_SYNCED_USER_KEY)
  } catch {
    prevUserId = null
  }

  if (prevUserId && prevUserId !== userId) {
    useSelection.getState().setStats({})
    useVocabStore.getState().setStats({})
    useKanjiStore.getState().setStats({})
    resetSyncStateOnLogout()
    await Promise.allSettled([
      db.pending_answers.where('userId').equals('').delete(),
      db.pending_sessions.where('userId').equals('').delete(),
      db.pending_vocab_answers.where('userId').equals('').delete(),
      db.pending_vocab_sessions.where('userId').equals('').delete(),
      db.pending_kanji_answers.where('userId').equals('').delete(),
      db.pending_kanji_sessions.where('userId').equals('').delete(),
      db.pending_review_logs.where('userId').equals('').delete(),
    ])
  } else if (!prevUserId) {
    resetSyncStateOnLogout()
  }

  try {
    localStorage.setItem(LAST_SYNCED_USER_KEY, userId)
  } catch {
    // Abaikan jika storage penuh / mode privat ketat
  }
}

function isGuestSession(): boolean {
  return !useAuth.getState().user && isGuestModeActive()
}

/** Mencatat satu jawaban kana: update stats lokal (FSRS-7), lalu masuk antrean untuk dikirim ke server. */
export async function recordAnswer(kanaId: string, correct: boolean, rating?: ReviewRating): Promise<void> {
  if (isGuestSession()) return
  useSelection.getState().record(kanaId, correct, rating)
  const stat = useSelection.getState().stats[kanaId]
  await db.pending_answers.add({
    userId: useAuth.getState().user?.id ?? '',
    kanaId,
    correct,
    rating: rating ?? (correct ? 'good' : 'again'),
    box: stat?.box,
    fsrs: stat?.fsrs,
    at: Date.now(),
  })
  void syncNow()
}

export interface VocabReviewLogMeta {
  mode: 'flashcard' | 'quiz'
  direction?: VocabQuizDirection | null
  dontKnow?: boolean
  responseMs?: number | null
}

function generateReviewLogId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    const v = c === 'x' ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

/**
 * Menyusun baris `pending_review_logs` dari state kartu SEBELUM diperbarui FSRS.
 */
export function buildReviewLogSnapshot(params: {
  userId: string
  module: 'kana' | 'vocab' | 'kanji'
  itemId: string
  prevStat: CardStat | undefined
  isCorrect: boolean
  rating: ReviewRating
  now: number
  meta: VocabReviewLogMeta
}): PendingReviewLog {
  const { userId, module, itemId, prevStat, isCorrect, rating, now, meta } = params
  const wasDue = isDue(prevStat, now)
  const scheduleUpdated = shouldUpdateSRS(prevStat, isCorrect, now)
  const stateBefore = prevStat?.fsrs?.state ?? null
  const stabilityBefore =
    prevStat?.fsrs && Number.isFinite(prevStat.fsrs.stability) ? prevStat.fsrs.stability : null
  const rawRet = getCardRetrievability(prevStat, now)
  const retrievabilityBefore = rawRet !== undefined && Number.isFinite(rawRet) ? rawRet : null
  const safeResponseMs =
    meta.responseMs !== undefined && meta.responseMs !== null && Number.isFinite(meta.responseMs)
      ? Math.max(0, Math.round(meta.responseMs))
      : null

  return {
    id: generateReviewLogId(),
    userId,
    module,
    itemId,
    mode: meta.mode,
    direction: meta.mode === 'flashcard' ? null : (meta.direction ?? null),
    rating,
    isCorrect,
    dontKnow: Boolean(meta.dontKnow),
    responseMs: safeResponseMs,
    reviewedAt: new Date(now).toISOString(),
    wasDue,
    scheduleUpdated,
    stateBefore,
    stabilityBefore,
    retrievabilityBefore,
  }
}

/** Mencatat satu jawaban kosakata: update stats lokal (FSRS-7), lalu masuk antrean sync ke tabel vocab_progress (dan review_logs jika meta diberikan). */
export async function recordVocabAnswer(
  wordId: string,
  level: string,
  chapter: number,
  correct: boolean,
  rating?: ReviewRating,
  logMeta?: VocabReviewLogMeta,
): Promise<void> {
  if (isGuestSession()) return
  const userId = useAuth.getState().user?.id ?? ''
  const now = Date.now()
  const resolvedRating: ReviewRating = rating ?? (correct ? 'good' : 'again')
  const prevStat = useVocabStore.getState().stats[wordId]
  const reviewLog = logMeta
    ? buildReviewLogSnapshot({
        userId,
        module: 'vocab',
        itemId: wordId,
        prevStat,
        isCorrect: correct,
        rating: resolvedRating,
        now,
        meta: logMeta,
      })
    : null

  useVocabStore.getState().recordAnswer(wordId, correct, resolvedRating, now)
  const stat = useVocabStore.getState().stats[wordId]
  await db.pending_vocab_answers.add({
    userId,
    wordId,
    level,
    chapter,
    correct,
    rating: resolvedRating,
    box: stat?.box,
    fsrs: stat?.fsrs,
    at: now,
  })
  if (reviewLog) {
    await db.pending_review_logs.add(reviewLog)
  }
  void syncNow()
}

export interface SessionInput {
  script: 'hiragana' | 'katakana'
  mode: 'char' | 'word'
  composite: boolean
  totalCards: number
  correctCards: number
  durationSec: number
  startedAt: string
}

export async function queueSession(s: SessionInput): Promise<void> {
  if (isGuestSession()) return
  await db.pending_sessions.add({ ...s, userId: useAuth.getState().user?.id ?? '' })
  void syncNow()
}

export interface VocabSessionInput {
  level: string
  chapter: number
  totalCards: number
  correctCards: number
  durationSec: number
  startedAt: string
  details?: SessionDetails
}

export async function queueVocabSession(s: VocabSessionInput): Promise<void> {
  if (isGuestSession()) return
  await db.pending_vocab_sessions.add({ ...s, userId: useAuth.getState().user?.id ?? '' })
  void syncNow()
}

export interface KanjiBatchAnswerInput {
  kanjiId: string
  level: string
  chapter: number
  correct: boolean
  rating?: ReviewRating
}

/** Mencatat sekumpulan jawaban kanji sekaligus (1 transaksi Dexie & 1 kali pemicu sync). */
export async function recordKanjiAnswersBatch(entries: KanjiBatchAnswerInput[]): Promise<void> {
  if (isGuestSession() || entries.length === 0) return
  const userId = useAuth.getState().user?.id ?? ''
  const now = Date.now()
  const store = useKanjiStore.getState()
  const rows = entries.map((e) => {
    store.recordAnswer(e.kanjiId, e.correct, e.rating)
    const stat = useKanjiStore.getState().stats[e.kanjiId]
    return {
      userId,
      kanjiId: e.kanjiId,
      level: e.level,
      chapter: e.chapter,
      correct: e.correct,
      rating: e.rating ?? (e.correct ? 'good' : 'again'),
      box: stat?.box,
      fsrs: stat?.fsrs,
      at: now,
    }
  })
  await db.pending_kanji_answers.bulkAdd(rows)
  void syncNow()
}

export interface KanjiSessionInput {
  level: string
  chapter: number
  totalCards: number
  correctCards: number
  durationSec: number
  startedAt: string
  details?: SessionDetails
}

export async function queueKanjiSession(s: KanjiSessionInput): Promise<void> {
  if (isGuestSession()) return
  await db.pending_kanji_sessions.add({ ...s, userId: useAuth.getState().user?.id ?? '' })
  void syncNow()
}

/** Progres sebelum Tahap 4 hanya ada di stats lokal. Simpan salinannya sekali untuk dimigrasi. */
function initLegacySnapshot() {
  try {
    if (localStorage.getItem(LEGACY_SNAPSHOT) !== null || localStorage.getItem(LEGACY_DONE)) return
    localStorage.setItem(LEGACY_SNAPSHOT, JSON.stringify(useSelection.getState().stats))
  } catch {
    // Abaikan jika storage tidak tersedia
  }
}

/** Satu kali per perangkat: kirim progres lama lewat RPC merge_progress. */
async function migrateLegacy(): Promise<void> {
  if (!supabase) return
  try {
    if (localStorage.getItem(LEGACY_DONE)) return
  } catch {
    return
  }

  let stats: Record<string, { ok: number; no: number }> = {}
  try {
    stats = JSON.parse(localStorage.getItem(LEGACY_SNAPSHOT) ?? '{}')
  } catch {
    /* snapshot rusak: anggap kosong */
  }
  const rows = Object.entries(stats)
    .filter(([, v]) => v && v.ok + v.no > 0)
    .map(([kana_id, v]) => ({ kana_id, ok: v.ok, no: v.no }))
  if (rows.length) {
    const { error } = await supabase.rpc('merge_progress', { p: rows })
    if (error) {
      console.warn('[sync] merge_progress gagal:', error.message)
      return // coba lagi di login/online berikutnya
    }
  }

  // Petakan word_id ke level & chapter yang sebenarnya dari materi kosakata
  const wordMeta = new Map<string, { level: string; chapter: number }>()
  for (const ch of useContentStore.getState().vocabChapters) {
    const lvl = ch.level.toUpperCase()
    for (const w of ch.words) {
      wordMeta.set(w.id, { level: lvl, chapter: ch.chapter })
    }
  }

  const localVocab = useVocabStore.getState().stats
  const vRows = Object.entries(localVocab)
    .filter(([, v]) => v && v.ok + v.no > 0)
    .map(([word_id, v]) => {
      const meta = wordMeta.get(word_id)
      const parsedChapter = Number(word_id.split('-')[1])
      return {
        word_id,
        level: meta?.level ?? (word_id.startsWith('n4') ? 'N4' : 'N5'),
        chapter: meta?.chapter ?? (Number.isFinite(parsedChapter) && parsedChapter > 0 ? parsedChapter : 1),
        ok: v.ok,
        no: v.no,
        box: v.box ?? 1,
      }
    })
  if (vRows.length) {
    try {
      await supabase.rpc('merge_vocab_progress', { p: vRows })
    } catch {
      /* Abaikan jika rpc belum dieksekusi di server */
    }
  }

  try {
    localStorage.setItem(LEGACY_DONE, '1')
    localStorage.removeItem(LEGACY_SNAPSHOT)
  } catch {
    // Abaikan jika storage tidak tersedia
  }
}

/** Mengirim antrean milik akun yang sedang login. Mengembalikan true jika antrean kosong. */
async function flush(): Promise<boolean> {
  const user = useAuth.getState().user
  if (!supabase || !user || !navigator.onLine) return false

  // Klaim item yang dibuat saat tamu (belum login) di perangkat ini
  await db.pending_answers.where('userId').equals('').modify({ userId: user.id })
  await db.pending_sessions.where('userId').equals('').modify({ userId: user.id })
  await db.pending_vocab_answers.where('userId').equals('').modify({ userId: user.id })
  await db.pending_vocab_sessions.where('userId').equals('').modify({ userId: user.id })
  await db.pending_kanji_answers.where('userId').equals('').modify({ userId: user.id })
  await db.pending_kanji_sessions.where('userId').equals('').modify({ userId: user.id })
  await db.pending_review_logs.where('userId').equals('').modify({ userId: user.id })

  // 1. Flush antrean jawaban kana
  const answers = await db.pending_answers.where('userId').equals(user.id).sortBy('id')
  for (const a of answers) {
    const dueIso = a.fsrs ? new Date(a.fsrs.due).toISOString() : null
    let { error } = await supabase.rpc('record_answer', {
      p_kana_id: a.kanaId,
      p_correct: a.correct,
      p_box: a.box ?? (a.fsrs ? deriveBoxFromFSRS(a.fsrs) : null),
      p_fsrs: a.fsrs ?? null,
      p_due_at: dueIso,
    })
    if (isMissingRpcSignatureError(error)) {
      const retry = await supabase.rpc('record_answer', { p_kana_id: a.kanaId, p_correct: a.correct })
      error = retry.error
    }
    if (error) {
      console.warn('[sync] record_answer gagal:', error.message)
      return false
    }
    await db.pending_answers.delete(a.id!)
  }

  // 2. Flush antrean sesi kana
  const sessions = await db.pending_sessions.where('userId').equals(user.id).sortBy('id')
  for (const s of sessions) {
    const { error } = await supabase.from('study_sessions').insert({
      user_id: user.id,
      script: s.script,
      mode: s.mode,
      composite: s.composite,
      total_cards: s.totalCards,
      correct_cards: s.correctCards,
      duration_sec: s.durationSec,
      started_at: s.startedAt,
    })
    if (error) {
      console.warn('[sync] insert study_sessions gagal:', error.message)
      return false
    }
    await db.pending_sessions.delete(s.id!)
  }

  // 3. Flush antrean jawaban kosakata ke tabel vocab_progress
  const vocabAnswers = await db.pending_vocab_answers.where('userId').equals(user.id).sortBy('id')
  for (const va of vocabAnswers) {
    const dueIso = va.fsrs ? new Date(va.fsrs.due).toISOString() : null
    let { error } = await supabase.rpc('record_vocab_answer', {
      p_word_id: va.wordId,
      p_level: va.level,
      p_chapter: va.chapter,
      p_correct: va.correct,
      p_box: va.box ?? (va.fsrs ? deriveBoxFromFSRS(va.fsrs) : null),
      p_fsrs: va.fsrs ?? null,
      p_due_at: dueIso,
    })
    if (isMissingRpcSignatureError(error)) {
      const retry = await supabase.rpc('record_vocab_answer', {
        p_word_id: va.wordId,
        p_level: va.level,
        p_chapter: va.chapter,
        p_correct: va.correct,
      })
      error = retry.error
    }
    if (error) {
      console.warn('[sync] record_vocab_answer gagal:', error.message)
      return false
    }
    await db.pending_vocab_answers.delete(va.id!)
  }

  // 4. Flush antrean sesi kosakata ke tabel vocab_sessions
  const vocabSessions = await db.pending_vocab_sessions.where('userId').equals(user.id).sortBy('id')
  for (const vs of vocabSessions) {
    const baseRow = {
      user_id: user.id,
      level: vs.level,
      chapter: vs.chapter,
      total_cards: vs.totalCards,
      correct_cards: vs.correctCards,
      duration_sec: vs.durationSec,
      started_at: vs.startedAt,
    }
    let { error } = await supabase
      .from('vocab_sessions')
      .insert((vs.details ? { ...baseRow, details: vs.details } : baseRow) as typeof baseRow)
    if (error && vs.details) {
      const retry = await supabase.from('vocab_sessions').insert(baseRow)
      error = retry.error
    }
    if (error) {
      console.warn('[sync] insert vocab_sessions gagal:', error.message)
      return false
    }
    await db.pending_vocab_sessions.delete(vs.id!)
  }

  // 5. Flush antrean jawaban kanji ke tabel kanji_progress
  const kanjiAnswers = await db.pending_kanji_answers.where('userId').equals(user.id).sortBy('id')
  for (const ka of kanjiAnswers) {
    const dueIso = ka.fsrs ? new Date(ka.fsrs.due).toISOString() : null
    let { error } = await supabase.rpc('record_kanji_answer', {
      p_kanji_id: ka.kanjiId,
      p_level: ka.level,
      p_chapter: ka.chapter,
      p_correct: ka.correct,
      p_box: ka.box ?? (ka.fsrs ? deriveBoxFromFSRS(ka.fsrs) : null),
      p_fsrs: ka.fsrs ?? null,
      p_due_at: dueIso,
    })
    if (isMissingRpcSignatureError(error)) {
      const retry = await supabase.rpc('record_kanji_answer', {
        p_kanji_id: ka.kanjiId,
        p_level: ka.level,
        p_chapter: ka.chapter,
        p_correct: ka.correct,
      })
      error = retry.error
    }
    if (error) {
      console.warn('[sync] record_kanji_answer gagal:', error.message)
      return false
    }
    await db.pending_kanji_answers.delete(ka.id!)
  }

  // 6. Flush antrean sesi kanji ke tabel kanji_sessions
  const kanjiSessions = await db.pending_kanji_sessions.where('userId').equals(user.id).sortBy('id')
  for (const ks of kanjiSessions) {
    const baseRow = {
      user_id: user.id,
      level: ks.level,
      chapter: ks.chapter,
      total_cards: ks.totalCards,
      correct_cards: ks.correctCards,
      duration_sec: ks.durationSec,
      started_at: ks.startedAt,
    }
    let { error } = await supabase
      .from('kanji_sessions')
      .insert((ks.details ? { ...baseRow, details: ks.details } : baseRow) as typeof baseRow)
    if (error && ks.details) {
      const retry = await supabase.from('kanji_sessions').insert(baseRow)
      error = retry.error
    }
    if (error) {
      console.warn('[sync] insert kanji_sessions gagal:', error.message)
      return false
    }
    await db.pending_kanji_sessions.delete(ks.id!)
  }

  if (settingsDirty && hasLoadedRemoteSettings) {
    await pushSettings()
  }

  // 7. Kirim log review paling akhir (non-blocking: gagal tidak boleh menghentikan flush/pull)
  await flushReviewLogs(user.id)

  return true
}

const REVIEW_LOG_BATCH_SIZE = 50

interface ReviewLogErrorLike {
  code?: string
  message?: string
  status?: number
}

/**
 * Error global/sementara (tabel belum ada, jaringan, sesi/auth, rate limit, 5xx)
 * di mana seluruh baris harus tetap disimpan di Dexie untuk dicoba lagi nanti.
 */
export function isGlobalRetryableReviewLogError(err: ReviewLogErrorLike | null | undefined): boolean {
  if (!err) return false
  const code = err.code ?? ''
  const msg = err.message ?? ''
  if (err.status !== undefined && (err.status >= 500 || err.status === 429 || err.status === 401 || err.status === 403)) {
    return true
  }
  if (code === '42P01' || code === 'PGRST204' || code === 'PGRST205' || code === 'PGRST301' || code === '42501') {
    return true
  }
  return /relation .*review_logs.* does not exist|could not find the table|failed to fetch|networkerror|fetch failed|jwt expired|timeout|rate.?limit/i.test(msg)
}

/**
 * Error permanen akibat isi baris ditolak skema/constraint Postgres/PostgREST
 * (mis. sintaks tipe invalid, check/not-null/FK violation, payload tidak valid)
 * sehingga baris tersebut aman dibuang setelah gagal agar tidak memblokir baris lain.
 */
export function isPermanentReviewLogError(err: ReviewLogErrorLike | null | undefined): boolean {
  if (!err || isGlobalRetryableReviewLogError(err)) return false
  const code = err.code ?? ''
  if (/^(22|23)[0-9A-Z]{3}$/.test(code)) return true
  if (code === 'PGRST102') return true
  return false
}

export interface ReviewLogUpsertResult {
  deletedIds: string[]
  rejectedIds: string[]
  stoppedEarly: boolean
}

/**
 * Mengirim satu batch `PendingReviewLog` ke server dengan fallback per baris:
 * jika batch ditolak bukan karena error global/sementara, tiap baris dicoba satu per satu
 * sehingga baris bermasalah tidak menahan baris valid lain selamanya.
 */
export async function syncReviewLogBatch(
  batch: PendingReviewLog[],
  upsertFn: (rows: Record<string, unknown>[]) => Promise<{ error: ReviewLogErrorLike | null }>,
): Promise<ReviewLogUpsertResult> {
  const toPayload = (l: PendingReviewLog, userId: string): Record<string, unknown> => ({
    id: l.id,
    user_id: userId,
    module: l.module,
    item_id: l.itemId,
    mode: l.mode,
    direction: l.direction,
    rating: l.rating,
    is_correct: l.isCorrect,
    dont_know: l.dontKnow,
    response_ms: l.responseMs,
    reviewed_at: l.reviewedAt,
    was_due: l.wasDue,
    schedule_updated: l.scheduleUpdated,
    state_before: l.stateBefore,
    stability_before: l.stabilityBefore,
    retrievability_before: l.retrievabilityBefore,
  })

  if (batch.length === 0) {
    return { deletedIds: [], rejectedIds: [], stoppedEarly: false }
  }

  const batchRes = await upsertFn(batch.map((l) => toPayload(l, l.userId)))
  if (!batchRes.error) {
    return { deletedIds: batch.map((l) => l.id), rejectedIds: [], stoppedEarly: false }
  }

  if (isGlobalRetryableReviewLogError(batchRes.error)) {
    console.warn('[sync] upsert review_logs ditunda (tetap disimpan):', batchRes.error.message)
    return { deletedIds: [], rejectedIds: [], stoppedEarly: true }
  }

  if (batch.length === 1) {
    if (isPermanentReviewLogError(batchRes.error)) {
      console.warn(
        `[sync] review_logs baris ${batch[0].id} ditolak permanen (${batchRes.error.code}):`,
        batchRes.error.message,
      )
      return { deletedIds: [batch[0].id], rejectedIds: [batch[0].id], stoppedEarly: false }
    }
    console.warn('[sync] upsert review_logs gagal sementara (dicoba lagi):', batchRes.error.message)
    return { deletedIds: [], rejectedIds: [], stoppedEarly: true }
  }

  // Fallback per baris agar 1 baris buruk tidak menahan seluruh batch
  const deletedIds: string[] = []
  const rejectedIds: string[] = []
  let stoppedEarly = false

  for (const log of batch) {
    const rowRes = await upsertFn([toPayload(log, log.userId)])
    if (!rowRes.error) {
      deletedIds.push(log.id)
      continue
    }
    if (isPermanentReviewLogError(rowRes.error)) {
      console.warn(
        `[sync] review_logs baris ${log.id} ditolak permanen (${rowRes.error.code}):`,
        rowRes.error.message,
      )
      deletedIds.push(log.id)
      rejectedIds.push(log.id)
      continue
    }
    console.warn('[sync] upsert review_logs per baris tertunda:', rowRes.error.message)
    stoppedEarly = true
    break
  }

  return { deletedIds, rejectedIds, stoppedEarly }
}

async function flushReviewLogs(userId: string): Promise<void> {
  if (!supabase || !navigator.onLine) return
  try {
    const logs = await db.pending_review_logs.where('userId').equals(userId).toArray()
    if (logs.length === 0) return
    logs.sort((a, b) => a.reviewedAt.localeCompare(b.reviewedAt))

    const sb = supabase
    for (let i = 0; i < logs.length; i += REVIEW_LOG_BATCH_SIZE) {
      const batch = logs.slice(i, i + REVIEW_LOG_BATCH_SIZE)
      const res = await syncReviewLogBatch(batch, async (rows) => {
        const { error } = await sb
          .from('review_logs')
          .upsert(rows, { onConflict: 'id', ignoreDuplicates: true })
        return { error }
      })
      if (res.deletedIds.length > 0) {
        await db.pending_review_logs.bulkDelete(res.deletedIds)
      }
      if (res.stoppedEarly) return
    }
  } catch (err) {
    console.warn('[sync] kirim review_logs tertunda:', err)
  }
}

let lastPushed = ''
let settingsDirty = false
let applyingRemoteSettings = false
let hasLoadedRemoteSettings = false
let settingsDebounceTimer: number | undefined

function resetSyncStateOnLogout(): void {
  lastPushed = ''
  settingsDirty = false
  applyingRemoteSettings = false
  hasLoadedRemoteSettings = false
  window.clearTimeout(settingsDebounceTimer)
  settingsDebounceTimer = undefined
}

async function pushSettings(): Promise<void> {
  const user = useAuth.getState().user
  if (!supabase || !user || !navigator.onLine) return
  const { data: sessionData } = await supabase.auth.getSession()
  if (!sessionData.session?.access_token) return
  const selection = pickSelection(useSelection.getState())
  const json = JSON.stringify(selection)
  if (json === lastPushed) {
    settingsDirty = false
    return
  }
  const { error } = await supabase
    .from('user_settings')
    .upsert({ user_id: user.id, selection, updated_at: new Date().toISOString() })
  if (error) {
    console.warn('[sync] simpan user_settings gagal:', error.message)
  } else {
    lastPushed = json
    settingsDirty = false
  }
}

async function selectProgressRows<T>(
  table: 'card_progress' | 'vocab_progress' | 'kanji_progress',
  idCol: string,
  userId: string,
): Promise<{ data: T[] | null; error: { message: string } | null }> {
  if (!supabase) return { data: null, error: null }
  const withFsrs = await supabase
    .from(table)
    .select(`${idCol}, ok, no, box, last_reviewed_at, fsrs`)
    .eq('user_id', userId)
  if (isMissingColumnError(withFsrs.error)) {
    const legacy = await supabase
      .from(table)
      .select(`${idCol}, ok, no, box, last_reviewed_at`)
      .eq('user_id', userId)
    return { data: (legacy.data as T[] | null) ?? null, error: legacy.error }
  }
  return { data: (withFsrs.data as T[] | null) ?? null, error: withFsrs.error }
}

interface RawProgressRow {
  ok: number
  no: number
  box: number
  last_reviewed_at: string | null
  fsrs?: unknown
}

/** Server menjadi sumber kebenaran: ambil progres (termasuk FSRS) dan pilihan kolom. */
async function pull(userId: string): Promise<void> {
  if (!supabase) return
  const [prog, set, vprog, kprog] = await Promise.all([
    selectProgressRows<RawProgressRow & { kana_id: string }>('card_progress', 'kana_id', userId),
    supabase.from('user_settings').select('selection').eq('user_id', userId).maybeSingle(),
    selectProgressRows<RawProgressRow & { word_id: string }>('vocab_progress', 'word_id', userId),
    selectProgressRows<RawProgressRow & { kanji_id: string }>('kanji_progress', 'kanji_id', userId),
  ])

  if (prog.error) {
    console.warn('[sync] ambil card_progress gagal:', prog.error.message)
  } else if (prog.data) {
    const localKana = useSelection.getState().stats
    const stats: Record<string, CardStat> = {}
    for (const r of prog.data) {
      const chosenFsrs = pickNewerFsrs(parseFsrsSnapshot(r.fsrs), localKana[r.kana_id]?.fsrs)
      stats[r.kana_id] = {
        ok: r.ok,
        no: r.no,
        box: chosenFsrs ? deriveBoxFromFSRS(chosenFsrs) : r.box,
        lastReviewedAt: r.last_reviewed_at ? new Date(r.last_reviewed_at).getTime() : undefined,
        fsrs: chosenFsrs,
      }
    }
    useSelection.getState().setStats(stats)
  }

  if (vprog.error) {
    console.warn('[sync] ambil vocab_progress gagal:', vprog.error.message)
  } else if (vprog.data) {
    const localVocab = useVocabStore.getState().stats
    const vocabStats: Record<string, CardStat> = {}
    for (const r of vprog.data) {
      const chosenFsrs = pickNewerFsrs(parseFsrsSnapshot(r.fsrs), localVocab[r.word_id]?.fsrs)
      vocabStats[r.word_id] = {
        ok: r.ok,
        no: r.no,
        box: chosenFsrs ? deriveBoxFromFSRS(chosenFsrs) : r.box,
        lastReviewedAt: r.last_reviewed_at ? new Date(r.last_reviewed_at).getTime() : undefined,
        fsrs: chosenFsrs,
      }
    }
    useVocabStore.getState().setStats(vocabStats)
  }

  if (kprog.error) {
    console.warn('[sync] ambil kanji_progress gagal:', kprog.error.message)
  } else if (kprog.data) {
    const localKanji = useKanjiStore.getState().stats
    const kanjiStats: Record<string, CardStat> = {}
    for (const r of kprog.data) {
      const chosenFsrs = pickNewerFsrs(parseFsrsSnapshot(r.fsrs), localKanji[r.kanji_id]?.fsrs)
      kanjiStats[r.kanji_id] = {
        ok: r.ok,
        no: r.no,
        box: chosenFsrs ? deriveBoxFromFSRS(chosenFsrs) : r.box,
        lastReviewedAt: r.last_reviewed_at ? new Date(r.last_reviewed_at).getTime() : undefined,
        fsrs: chosenFsrs,
      }
    }
    useKanjiStore.getState().setStats(kanjiStats)
  }

  if (set.error) {
    console.warn('[sync] ambil user_settings gagal:', set.error.message)
    return
  }
  const remote = set.data ? parseSelection(set.data.selection) : null
  hasLoadedRemoteSettings = true
  if (remote) {
    if (settingsDirty) {
      // Pengguna baru saja mengubah pilihan kolom secara lokal sebelum terunggah -> utamakan lokal
      await pushSettings()
    } else {
      applyingRemoteSettings = true
      try {
        useSelection.getState().applySelection(remote)
      } finally {
        applyingRemoteSettings = false
      }
      lastPushed = JSON.stringify(remote)
    }
  } else {
    lastPushed = ''
    await pushSettings()
  }
}

let activeSync: Promise<void> | null = null
let syncPending = false

async function runSyncCycle(): Promise<void> {
  try {
    const user = useAuth.getState().user
    if (!user) return
    await ensureUserIsolation(user.id)
    initLegacySnapshot()
    await migrateLegacy()
    const flushed = await flush()
    if (flushed) await pull(user.id)
  } catch (err) {
    console.warn('[sync] siklus syncNow tertunda karena gangguan:', err)
  }
}

/**
 * Sinkronisasi penuh dengan single-flight coalescing:
 * pemanggilan beruntun digabung menjadi maksimal 1 siklus aktif + 1 siklus susulan
 * agar tidak memicu puluhan request `pull()` berulang.
 */
export function syncNow(): Promise<void> {
  if (activeSync) {
    syncPending = true
    return activeSync
  }
  activeSync = (async () => {
    try {
      do {
        syncPending = false
        await runSyncCycle()
      } while (syncPending)
    } finally {
      activeSync = null
    }
  })()
  return activeSync
}

export function startSync(): () => void {
  if (navigator.onLine && useAuth.getState().user) {
    void syncNow()
  }
  const unsubscribeAuth = useAuth.subscribe((state, prevState) => {
    if (prevState.user && !state.user) {
      resetSyncStateOnLogout()
    }
  })
  const unsubscribeSelection = useSelection.subscribe((state) => {
    if (applyingRemoteSettings || !useAuth.getState().user) return
    const json = JSON.stringify(pickSelection(state))
    if (json === lastPushed) return
    settingsDirty = true
    window.clearTimeout(settingsDebounceTimer)
    settingsDebounceTimer = window.setTimeout(() => {
      if (hasLoadedRemoteSettings) {
        void pushSettings()
      }
    }, 500)
  })
  const onOnline = () => void syncNow()
  window.addEventListener('online', onOnline)
  const timer = window.setInterval(() => {
    if (navigator.onLine && useAuth.getState().user) void syncNow()
  }, 60_000)
  return () => {
    unsubscribeAuth()
    unsubscribeSelection()
    window.clearTimeout(settingsDebounceTimer)
    window.removeEventListener('online', onOnline)
    window.clearInterval(timer)
  }
}

/**
 * Membersihkan seluruh progres lokal & antrean sync offline setelah reset progres / hapus akun,
 * sambil mempertahankan flag `LEGACY_DONE` agar `migrateLegacy` tidak berjalan ulang.
 */
export async function clearAllLocalProgress(): Promise<void> {
  useSelection.getState().setStats({})
  useVocabStore.getState().setStats({})
  useKanjiStore.getState().setStats({})
  resetSyncStateOnLogout()
  try {
    localStorage.removeItem(LEGACY_SNAPSHOT)
    localStorage.setItem(LEGACY_DONE, '1')
  } catch {
    // Abaikan jika storage tidak tersedia
  }
  await Promise.allSettled([
    db.pending_answers.clear(),
    db.pending_sessions.clear(),
    db.pending_vocab_answers.clear(),
    db.pending_vocab_sessions.clear(),
    db.pending_kanji_answers.clear(),
    db.pending_kanji_sessions.clear(),
    db.pending_review_logs.clear(),
  ])
}
