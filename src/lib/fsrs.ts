import { dateChrono, defineScheduler, Rating, State, type Grade } from 'ts-fsrs'
import {
  schedulerDesiredRetentionMiddleware,
  schedulerLearningStepsMiddleware,
  schedulerMaximumIntervalMiddleware,
  schedulerMonotonicIntervalMiddleware,
  schedulerScheduledDaysMiddleware,
  schedulerStatsMiddleware,
} from 'ts-fsrs/middlewares'
import { FSRS7_DEFAULT_WEIGHTS, FSRS7Model } from 'ts-fsrs/models/fsrs-7'

export type ReviewRating = 'again' | 'hard' | 'good' | 'easy'

/** Representasi serializable dari state kartu FSRS-7 (semua timestamp dalam epoch ms). */
export interface FSRSCardSnapshot {
  due: number
  stability: number
  stabilityFast: number
  difficulty: number
  reps: number
  lapses: number
  state: number
  scheduleStatus?: 'new' | 'learning' | 'review'
  learningSteps: number
  scheduledDays: number
  lastReview?: number
}

export interface LegacyStatHint {
  ok: number
  no: number
  box?: number
  lastReviewedAt?: number
  fsrs?: FSRSCardSnapshot
}

export interface IntervalPreviewItem {
  rating: ReviewRating
  due: number
  label: string
}

const DAY_MS = 24 * 60 * 60 * 1000

const RATING_TO_GRADE: Record<ReviewRating, Grade> = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy,
}

const GRADE_TO_RATING: Record<Grade, ReviewRating> = {
  [Rating.Again]: 'again',
  [Rating.Hard]: 'hard',
  [Rating.Good]: 'good',
  [Rating.Easy]: 'easy',
}

/**
 * Definisi scheduler FSRS-7 sinkron (tanpa async) agar aman dipanggil langsung
 * di dalam Zustand store dan render React.
 */
const fsrsSchedulerDefinition = defineScheduler({
  model: FSRS7Model,
  chrono: dateChrono,
})
  .use(schedulerDesiredRetentionMiddleware)
  .use(schedulerStatsMiddleware)
  .use(schedulerScheduledDaysMiddleware)
  .use(schedulerLearningStepsMiddleware)
  .use(schedulerMaximumIntervalMiddleware)
  .use(schedulerMonotonicIntervalMiddleware)

const fsrsScheduler = fsrsSchedulerDefinition.create({
  config: {
    weights: Array.from(FSRS7_DEFAULT_WEIGHTS),
    fractionalDays: true,
    enableShortTerm: true,
    desiredRetention: 0.9,
    learningSteps: ['1m', '10m'],
    relearningSteps: ['10m'],
    allowModelOverride: true,
    maximumInterval: 36_500,
  },
})

type SchedulerCard = ReturnType<typeof fsrsScheduler.newCard>

function stateToScheduleStatus(state: number): SchedulerCard['scheduleStatus'] {
  if (state === State.New) return 'new'
  if (state === State.Review) return 'review'
  return 'learning'
}

function toSnapshot(card: SchedulerCard): FSRSCardSnapshot {
  return {
    due: card.dueAt.getTime(),
    stability: card.stability,
    stabilityFast: card.stabilityFast,
    difficulty: card.difficulty,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    scheduleStatus: card.scheduleStatus,
    learningSteps: card.learningStep,
    scheduledDays: card.scheduledDays,
    lastReview: card.lastReviewAt ? card.lastReviewAt.getTime() : undefined,
  }
}

function fromSnapshot(snapshot: FSRSCardSnapshot): SchedulerCard {
  return {
    dueAt: new Date(snapshot.due),
    stability: snapshot.stability,
    stabilityFast: snapshot.stabilityFast,
    difficulty: snapshot.difficulty,
    reps: snapshot.reps,
    lapses: snapshot.lapses,
    state: snapshot.state as SchedulerCard['state'],
    scheduleStatus: snapshot.scheduleStatus ?? stateToScheduleStatus(snapshot.state),
    learningStep: snapshot.learningSteps,
    scheduledDays: snapshot.scheduledDays,
    lastReviewAt: snapshot.lastReview !== undefined ? new Date(snapshot.lastReview) : null,
  }
}

/**
 * Membuat state FSRS awal:
 * - Jika belum pernah dipelajari, membuat kartu baru (State.New).
 * - Jika berasal dari data Leitner lama (punya `box` & `ok + no > 0`), mengonversi
 *   ke estimasi FSRS agar progres lama pengguna tetap terjaga.
 */
export function resolveFSRSCard(stat?: LegacyStatHint, now: number = Date.now()): SchedulerCard {
  if (stat?.fsrs) {
    return fromSnapshot(stat.fsrs)
  }

  if (!stat || stat.ok + stat.no === 0) {
    return fsrsScheduler.newCard({ now: new Date(now) })
  }

  const box = Math.max(1, Math.min(5, stat.box ?? 1))
  const lastRev = stat.lastReviewedAt ?? now
  const legacyMap: Record<
    number,
    { state: SchedulerCard['state']; status: SchedulerCard['scheduleStatus']; stability: number; difficulty: number; days: number }
  > = {
    1: { state: State.Relearning, status: 'learning', stability: 0.5, difficulty: 6.5, days: 0 },
    2: { state: State.Review, status: 'review', stability: 1.5, difficulty: 5.5, days: 1 },
    3: { state: State.Review, status: 'review', stability: 4, difficulty: 5.0, days: 3 },
    4: { state: State.Review, status: 'review', stability: 9, difficulty: 4.5, days: 7 },
    5: { state: State.Review, status: 'review', stability: 20, difficulty: 4.0, days: 14 },
  }
  const preset = legacyMap[box] ?? legacyMap[1]

  return {
    dueAt: new Date(lastRev + preset.days * DAY_MS),
    stability: preset.stability,
    stabilityFast: preset.stability,
    difficulty: preset.difficulty,
    reps: stat.ok + stat.no,
    lapses: stat.no,
    state: preset.state,
    scheduleStatus: preset.status,
    learningStep: 0,
    scheduledDays: preset.days,
    lastReviewAt: new Date(lastRev),
  }
}

/**
 * Memetakan state & stability FSRS ke skala Box 1–5 agar tetap kompatibel
 * dengan Heatmap Kana, Dasbor Progres, dan Panel Admin.
 */
export function deriveBoxFromFSRS(snapshot: FSRSCardSnapshot): number {
  if (snapshot.state === State.New || snapshot.state === State.Relearning) return 1
  if (snapshot.state === State.Learning) return snapshot.stability >= 1 ? 2 : 1
  if (snapshot.stability < 1) return 1
  if (snapshot.stability < 5) return 2
  if (snapshot.stability < 12) return 3
  if (snapshot.stability < 25) return 4
  return 5
}

/**
 * Menjalankan satu kali review FSRS-7 dan mengembalikan snapshot baru + box turunan (1–5).
 */
export function reviewCardFSRS(
  prevStat: LegacyStatHint | undefined,
  rating: ReviewRating,
  now: number = Date.now(),
): { fsrs: FSRSCardSnapshot; box: number } {
  const card = resolveFSRSCard(prevStat, now)
  const grade = RATING_TO_GRADE[rating]
  const result = fsrsScheduler.review({ card, grade, now: new Date(now) })
  const fsrs = toSnapshot(result.card)
  return {
    fsrs,
    box: deriveBoxFromFSRS(fsrs),
  }
}

/** Memformat jeda waktu dalam milidetik ke label singkat bahasa Indonesia. */
export function formatIntervalLabel(ms: number): string {
  const safeMs = Math.max(0, ms)
  if (safeMs < 1_000) return '< 1 dtk'
  if (safeMs < 60_000) return `${Math.round(safeMs / 1_000)} dtk`
  const minutes = Math.round(safeMs / 60_000)
  if (minutes < 60) return `${minutes} mnt`
  const hours = Math.round(safeMs / (60 * 60_000))
  if (hours < 24) return `${hours} jam`
  const days = Math.round(safeMs / DAY_MS)
  if (days < 30) return `${days} hr`
  if (days < 365) {
    const months = Math.round((days / 30) * 10) / 10
    return `${months} bln`
  }
  const years = Math.round((days / 365) * 10) / 10
  return `${years} thn`
}

/**
 * Menghitung pratinjau interval untuk keempat tombol penilaian FSRS (Again, Hard, Good, Easy)
 * sebelum siswa menekan tombol.
 */
export function previewCardIntervals(
  prevStat: LegacyStatHint | undefined,
  now: number = Date.now(),
): Record<ReviewRating, IntervalPreviewItem> {
  const card = resolveFSRSCard(prevStat, now)
  const nowDate = new Date(now)
  const out = {} as Record<ReviewRating, IntervalPreviewItem>

  for (const item of fsrsScheduler.preview({ card, now: nowDate })) {
    const rating = GRADE_TO_RATING[item.grade]
    const due = item.card.dueAt.getTime()
    out[rating] = {
      rating,
      due,
      label: formatIntervalLabel(due - now),
    }
  }

  return out
}

/**
 * Menghitung estimasi probabilitas ingat (Retrievability, 0–1) untuk kartu saat ini.
 * Mengembalikan `undefined` untuk kartu baru yang belum pernah direview.
 */
export function getCardRetrievability(
  stat: LegacyStatHint | undefined,
  now: number = Date.now(),
): number | undefined {
  if (!stat?.fsrs) return undefined
  if (stat.fsrs.state === State.New || stat.fsrs.lastReview === undefined) return undefined
  const elapsedDays = Math.max(0, (now - stat.fsrs.lastReview) / DAY_MS)
  return fsrsScheduler.model.forgettingCurve(
    {
      stability: stat.fsrs.stability,
      stabilityFast: stat.fsrs.stabilityFast,
      difficulty: stat.fsrs.difficulty,
    },
    elapsedDays,
  )
}

/**
 * Mengecek apakah kartu sedang berada pada fase belajar jangka pendek
 * (`State.Learning` atau `State.Relearning`) sehingga wajib diizinkan lanjut
 * ke langkah berikutnya meskipun jeda menitnya belum habis di sesi yang sama.
 */
export function isShortTermLearningCard(stat?: LegacyStatHint): boolean {
  if (!stat?.fsrs) return false
  return stat.fsrs.state === State.Learning || stat.fsrs.state === State.Relearning
}

/**
 * Memetakan hasil jawaban kuis/ketik objektif + waktu respon ke rating FSRS-7:
 * - Salah -> 'again'
 * - Benar <= 3,5 detik -> 'easy'
 * - Benar 3,5 - 9 detik -> 'good'
 * - Benar 9 - 30 detik -> 'hard'
 * - Benar > 30 detik (indikasi AFK/terdistraksi) -> 'good' agar tidak menghukum interval.
 */
export function gradeObjectiveResponse(isCorrect: boolean, elapsedMs?: number): ReviewRating {
  if (!isCorrect) return 'again'
  if (elapsedMs === undefined || elapsedMs < 0) return 'good'
  if (elapsedMs <= 3_500) return 'easy'
  if (elapsedMs <= 9_000) return 'good'
  if (elapsedMs <= 30_000) return 'hard'
  return 'good'
}

/**
 * Memetakan hasil jawaban Quiz pilihan ganda Kosakata ke rating FSRS-7:
 * - Benar -> 'good' (kecepatan menjawab tidak memengaruhi rating)
 * - Salah -> 'again'
 */
export function gradeMultipleChoice(isCorrect: boolean): ReviewRating {
  return isCorrect ? 'good' : 'again'
}
