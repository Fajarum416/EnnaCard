import type { LearningLevel } from './learningPreferences'
import { supabase } from './supabase'

export type LeaderboardPeriod = 'weekly' | 'all_time'
export type LeaderboardModule = 'all' | 'kana' | 'vocab' | 'kanji'
export type LeaderboardScope = 'league' | 'global'
export type LeaderboardLevelFilter = 'all' | LearningLevel
export type LeagueTier = 'bronze' | 'silver' | 'gold' | 'diamond'
export type LeagueOutcome = 'promoted' | 'stayed' | 'demoted'

export const DAILY_FULL_XP_CORRECT = 50
export const DAILY_REDUCED_XP_CORRECT = 100
export const DAILY_MAX_FLASHCARD_XP = 20
export const DAILY_MAX_BONUSES = 5
export const MIN_BONUS_CARDS = 10
export const MIN_ATTENDANCE_CARDS = 10
export const FSRS_ON_TIME_BONUS_XP = 15
export const OVER_CAP_XP_RATIO = 0.3
export const LEAGUE_MIN_PROMOTE_XP = 150
export const LEAGUE_SMALL_ROOM_PROMOTE_XP = 300

export interface LeaderboardEntry {
  entryKey: string
  rank: number
  displayName: string
  avatarUrl: string | null
  banner?: string | null
  cardFrame?: string | null
  motto?: string | null
  learningLevel: LearningLevel
  leagueTier: LeagueTier
  score: number
  masteredCount: number
  sessionsCount: number
  isMe: boolean
}

export interface LeaderboardMe {
  isAdminViewer: boolean
  rank: number | null
  displayName?: string
  avatarUrl?: string | null
  banner?: string | null
  cardFrame?: string | null
  motto?: string | null
  learningLevel?: LearningLevel
  score: number
  masteredCount: number
  sessionsCount: number
  pointsToNext: number | null
}

export interface LeaderboardLeagueRoomOption {
  id: string
  tier: LeagueTier
  roomNumber: number
  roomSize: number
  isMyRoom: boolean
}

export interface LeaderboardLeagueMeta {
  roomId?: string | null
  myRoomId?: string | null
  isViewingOwnRoom: boolean
  tier: LeagueTier
  highestTier: LeagueTier
  roomNumber: number
  roomSize: number
  promoteCount: number
  demoteCount: number
  minPromoteXp: number
  isSmallRoom: boolean
  lastOutcome: LeagueOutcome | null
  lastRank: number | null
  lastSettledWeek: string | null
  rooms: LeaderboardLeagueRoomOption[]
  adminRooms?: LeaderboardLeagueRoomOption[]
}

export interface LeaderboardData {
  scope: LeaderboardScope
  period: LeaderboardPeriod
  module: LeaderboardModule
  level: LeaderboardLevelFilter
  weekStartsAt: string
  weekEndsAt: string
  totalRanked: number
  entries: LeaderboardEntry[]
  me: LeaderboardMe | null
  league: LeaderboardLeagueMeta | null
}

interface RawLeaderboardEntry {
  entry_key?: string
  rank?: number
  display_name?: string
  avatar_url?: string | null
  banner?: string | null
  card_frame?: string | null
  motto?: string | null
  learning_level?: string | null
  league_tier?: string | null
  score?: number
  mastered_count?: number
  sessions_count?: number
  is_me?: boolean
}

interface RawLeaderboardMe {
  is_admin_viewer?: boolean
  rank?: number | null
  display_name?: string
  avatar_url?: string | null
  banner?: string | null
  card_frame?: string | null
  motto?: string | null
  learning_level?: string | null
  score?: number
  mastered_count?: number
  sessions_count?: number
  points_to_next?: number | null
}

interface RawLeaderboardLeagueMeta {
  room_id?: string | null
  my_room_id?: string | null
  is_viewing_own_room?: boolean
  tier?: string | null
  highest_tier?: string | null
  room_number?: number
  room_size?: number
  promote_count?: number
  demote_count?: number
  min_promote_xp?: number
  is_small_room?: boolean
  last_outcome?: string | null
  last_rank?: number | null
  last_settled_week?: string | null
  rooms?: Array<{
    id?: string
    tier?: string | null
    room_number?: number
    room_size?: number
    is_my_room?: boolean
  }>
  admin_rooms?: Array<{
    id?: string
    tier?: string | null
    room_number?: number
    room_size?: number
    is_my_room?: boolean
  }>
}

interface RawLeaderboardRpc {
  scope?: LeaderboardScope
  period?: LeaderboardPeriod
  module?: LeaderboardModule
  level?: LeaderboardLevelFilter
  week_starts_at?: string
  week_ends_at?: string
  total_ranked?: number
  entries?: RawLeaderboardEntry[]
  me?: RawLeaderboardMe | null
  league?: RawLeaderboardLeagueMeta | null
}

function normalizeLevel(raw?: string | null): LearningLevel {
  if (raw === 'n5' || raw === 'n4' || raw === 'jft') return raw
  return 'beginner'
}

export interface LevelEvidenceInput {
  validSessions: Partial<Record<'n5' | 'n4' | 'jft', number>>
  learnedCards: Partial<Record<'n5' | 'n4' | 'jft', number>>
}

/**
 * Menentukan level efektif di Papan Peringkat secara otomatis (1:1 dengan SQL).
 * Syarat minimal per level: 1 sesi valid (bobot 5) atau 5 kartu dipelajari (bobot 1 each).
 */
export function detectEffectiveLevel(input: LevelEvidenceInput): LearningLevel {
  const hasLevel = (lvl: 'n5' | 'n4' | 'jft') =>
    (input.validSessions[lvl] ?? 0) * 5 + (input.learnedCards[lvl] ?? 0) >= 5
  if (hasLevel('jft')) return 'jft'
  if (hasLevel('n4')) return 'n4'
  if (hasLevel('n5')) return 'n5'
  return 'beginner'
}

export function normalizeLeagueTier(raw?: string | null): LeagueTier {
  if (raw === 'silver' || raw === 'gold' || raw === 'diamond') return raw
  return 'bronze'
}

function normalizeLeagueOutcome(raw?: string | null): LeagueOutcome | null {
  if (raw === 'promoted' || raw === 'stayed' || raw === 'demoted') return raw
  return null
}

export function getLeagueMeta(tier: LeagueTier): {
  label: string
  shortLabel: string
  emoji: string
  iconUrl: string
  badgeClass: string
  accentClass: string
} {
  switch (tier) {
    case 'diamond':
      return {
        label: 'Diamond League',
        shortLabel: 'Diamond',
        emoji: '💎',
        iconUrl: '/diamond.svg',
        badgeClass: 'badge-info',
        accentClass: 'text-sky-400',
      }
    case 'gold':
      return {
        label: 'Gold League',
        shortLabel: 'Gold',
        emoji: '🥇',
        iconUrl: '/gold.svg',
        badgeClass: 'badge-warning',
        accentClass: 'text-amber-500',
      }
    case 'silver':
      return {
        label: 'Silver League',
        shortLabel: 'Silver',
        emoji: '🥈',
        iconUrl: '/silver.svg',
        badgeClass: 'badge-neutral',
        accentClass: 'text-slate-400',
      }
    default:
      return {
        label: 'Bronze League',
        shortLabel: 'Bronze',
        emoji: '🥉',
        iconUrl: '/bronze-svg.svg',
        badgeClass: 'badge-warning',
        accentClass: 'text-amber-700 dark:text-amber-500',
      }
  }
}

/**
 * Menghitung kuota promosi & degradasi dalam satu ruangan liga (1:1 dengan SQL v3):
 * - Ruangan < 5 orang  : target >= 300 XP untuk naik, tanpa degradasi.
 * - Ruangan >= 5 orang : 20% teratas naik (min. 150 XP), 20% terbawah turun.
 * - Bronze tanpa degradasi; Diamond tanpa promosi.
 */
export function getLeagueZones(
  roomSize: number,
  tier: LeagueTier,
): {
  promoteCount: number
  demoteCount: number
  minPromoteXp: number
  isSmallRoom: boolean
} {
  const safeSize = Math.max(0, Math.floor(roomSize))
  if (safeSize < 5) {
    return {
      promoteCount: 0,
      demoteCount: 0,
      minPromoteXp: tier === 'diamond' ? 0 : LEAGUE_SMALL_ROOM_PROMOTE_XP,
      isSmallRoom: true,
    }
  }

  const quota = Math.max(1, Math.floor(safeSize * 0.2))
  return {
    promoteCount: tier === 'diamond' ? 0 : quota,
    demoteCount: tier === 'bronze' ? 0 : quota,
    minPromoteXp: tier === 'diamond' ? 0 : LEAGUE_MIN_PROMOTE_XP,
    isSmallRoom: false,
  }
}

export interface SessionXpOptions {
  isFlashcard?: boolean
  priorCorrectToday?: number
  priorFlashcardXpToday?: number
  priorBonusesToday?: number
  /** Lewati bonus akurasi (mis. bonus bab ini sudah terpakai hari ini). */
  skipBonus?: boolean
}

/**
 * Menghitung XP satu sesi belajar (1:1 dengan SQL `_calc_leaderboard_xp` v4):
 * - Akurasi < 50% -> 0 XP.
 * - Mode Flashcard: kuota terpisah maks. 20 XP/hari (1 XP/kartu ingat, tanpa bonus akurasi),
 *   TIDAK memotong kuota 50/100 milik Quiz/Ketik Kana.
 * - Mode Quiz / Ketik Kana: Kana = 2 XP, Kosakata = 2 XP, Kanji = 3 XP.
 *   Kuota progresif: 1–50 = 100%, 51–100 = 30%, 101+ = 0 XP.
 * - Bonus akurasi: FLOOR(total / 10) unit per sesi (5x10 = 1x50), maks. 5 unit/hari,
 *   hanya di dalam kuota 100 (priorCorrect < 100). Perfect: 10/12/15, >= 90%: 5/6/8.
 */
export function computeSessionXp(
  module: 'kana' | 'vocab' | 'kanji',
  totalCards: number,
  correctCards: number,
  options?: SessionXpOptions,
): number {
  const safeTotal = Math.max(0, Math.floor(totalCards))
  const safeCorrect = Math.min(Math.max(0, Math.floor(correctCards)), safeTotal)
  if (safeTotal <= 0 || safeCorrect * 2 < safeTotal) return 0

  if (options?.isFlashcard) {
    const priorFc = Math.max(0, Math.floor(options.priorFlashcardXpToday ?? 0))
    return Math.max(0, Math.min(priorFc + safeCorrect, DAILY_MAX_FLASHCARD_XP) - priorFc)
  }

  const weight = module === 'kanji' ? 3 : 2
  const priorCorrect = Math.max(0, Math.floor(options?.priorCorrectToday ?? 0))
  const priorBonuses = Math.max(0, Math.floor(options?.priorBonusesToday ?? 0))

  const fullCards = Math.max(0, Math.min(priorCorrect + safeCorrect, DAILY_FULL_XP_CORRECT) - priorCorrect)
  const reducedCards = Math.max(
    0,
    Math.min(priorCorrect + safeCorrect, DAILY_REDUCED_XP_CORRECT) - Math.max(priorCorrect, DAILY_FULL_XP_CORRECT),
  )
  const baseXp = fullCards * weight + Math.round(reducedCards * weight * OVER_CAP_XP_RATIO)

  let bonusXp = 0
  if (
    !options?.skipBonus &&
    safeTotal >= MIN_BONUS_CARDS &&
    safeCorrect * 10 >= safeTotal * 9 &&
    priorCorrect < DAILY_REDUCED_XP_CORRECT &&
    priorBonuses < DAILY_MAX_BONUSES
  ) {
    const rawUnits = Math.floor(safeTotal / 10)
    const awardedUnits = Math.max(0, Math.min(priorBonuses + rawUnits, DAILY_MAX_BONUSES) - priorBonuses)
    const unitBonus =
      safeCorrect >= safeTotal
        ? module === 'kanji' ? 15 : module === 'vocab' ? 12 : 10
        : module === 'kanji' ? 8 : module === 'vocab' ? 6 : 5
    bonusXp = awardedUnits * unitBonus
  }

  return baseXp + bonusXp
}

/**
 * Penurunan XP harian anti-grinding (1:1 dengan SQL):
 * - Sesi valid ke-1 s.d. ke-5 per hari WIB = 100% XP
 * - Sesi valid ke-6 dst di hari yang sama  = 30% XP (dibulatkan)
 */
export function computeDiminishingSessionXp(
  rawXp: number,
  dailySessionNumber: number,
): number {
  const safeXp = Math.max(0, rawXp)
  if (dailySessionNumber <= 5) return Math.round(safeXp)
  return Math.round(safeXp * OVER_CAP_XP_RATIO)
}

export function formatScoreUnit(_period?: LeaderboardPeriod): string {
  return 'XP'
}

export function getLeaderboardInitials(displayName?: string | null): string {
  const clean = (displayName || 'Pelajar').trim()
  const parts = clean.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  }
  return clean.slice(0, 2).toUpperCase()
}

/**
 * Memisahkan Top 3 untuk tampilan podium (urut visual: #2 kiri, #1 tengah, #3 kanan)
 * dan sisa peringkat #4 ke bawah.
 */
export function splitPodiumAndList(entries: LeaderboardEntry[]): {
  podium: LeaderboardEntry[]
  rest: LeaderboardEntry[]
} {
  const top3 = entries.slice(0, 3)
  const rest = entries.slice(3)
  if (top3.length === 3) {
    return { podium: [top3[1], top3[0], top3[2]], rest }
  }
  return { podium: top3, rest }
}

export async function fetchLeaderboard(
  period: LeaderboardPeriod,
  module: LeaderboardModule,
  limit: number = 50,
  level: LeaderboardLevelFilter = 'all',
  scope: LeaderboardScope = 'global',
  roomId: string | null = null,
): Promise<LeaderboardData> {
  if (!supabase) {
    throw new Error('Supabase belum dikonfigurasi.')
  }

  const { data, error } = await supabase.rpc('get_leaderboard', {
    p_period: period,
    p_module: module,
    p_limit: limit,
    p_level: level,
    p_scope: scope,
    p_room_id: roomId,
  })

  if (error) {
    const msg = error.message ?? ''
    if (/could not find the function|function .*get_leaderboard.* does not exist/i.test(msg)) {
      throw new Error(
        'Fitur Papan Peringkat v2 belum aktif di server. Jalankan migrasi SQL 20261207000000_leaderboard_leagues.sql di Supabase terlebih dahulu.',
      )
    }
    throw new Error(msg || 'Gagal memuat papan peringkat.')
  }

  const raw = (data ?? {}) as RawLeaderboardRpc
  const entries: LeaderboardEntry[] = (raw.entries ?? []).map((e, i) => ({
    entryKey: e.entry_key || `row-${i}`,
    rank: Number(e.rank) || i + 1,
    displayName: e.display_name || 'Pelajar',
    avatarUrl: e.avatar_url ?? null,
    banner: e.banner ?? null,
    cardFrame: e.card_frame ?? null,
    motto: e.motto ?? null,
    learningLevel: normalizeLevel(e.learning_level),
    leagueTier: normalizeLeagueTier(e.league_tier),
    score: Number(e.score) || 0,
    masteredCount: Number(e.mastered_count) || 0,
    sessionsCount: Number(e.sessions_count) || 0,
    isMe: Boolean(e.is_me),
  }))

  const me: LeaderboardMe | null = raw.me
    ? {
        isAdminViewer: Boolean(raw.me.is_admin_viewer),
        rank: raw.me.rank ?? null,
        displayName: raw.me.display_name,
        avatarUrl: raw.me.avatar_url ?? null,
        banner: raw.me.banner ?? null,
        cardFrame: raw.me.card_frame ?? null,
        motto: raw.me.motto ?? null,
        learningLevel: normalizeLevel(raw.me.learning_level),
        score: Number(raw.me.score) || 0,
        masteredCount: Number(raw.me.mastered_count) || 0,
        sessionsCount: Number(raw.me.sessions_count) || 0,
        pointsToNext:
          raw.me.points_to_next !== null && raw.me.points_to_next !== undefined
            ? Number(raw.me.points_to_next)
            : null,
      }
    : null

  const parsedRooms: LeaderboardLeagueRoomOption[] = Array.isArray(raw.league?.rooms ?? raw.league?.admin_rooms)
    ? (raw.league?.rooms ?? raw.league?.admin_rooms ?? [])
        .filter((r) => Boolean(r?.id))
        .map((r) => ({
          id: String(r.id),
          tier: normalizeLeagueTier(r.tier),
          roomNumber: Number(r.room_number) || 1,
          roomSize: Number(r.room_size) || 0,
          isMyRoom: Boolean(r.is_my_room),
        }))
    : []

  const league: LeaderboardLeagueMeta | null = raw.league
    ? {
        roomId: raw.league.room_id ?? null,
        myRoomId: raw.league.my_room_id ?? null,
        isViewingOwnRoom:
          raw.league.is_viewing_own_room !== undefined
            ? Boolean(raw.league.is_viewing_own_room)
            : true,
        tier: normalizeLeagueTier(raw.league.tier),
        highestTier: normalizeLeagueTier(raw.league.highest_tier),
        roomNumber: Number(raw.league.room_number) || 1,
        roomSize: Number(raw.league.room_size) || 0,
        promoteCount: Number(raw.league.promote_count) || 0,
        demoteCount: Number(raw.league.demote_count) || 0,
        minPromoteXp: Number(raw.league.min_promote_xp) || 0,
        isSmallRoom: Boolean(raw.league.is_small_room),
        lastOutcome: normalizeLeagueOutcome(raw.league.last_outcome),
        lastRank:
          raw.league.last_rank !== null && raw.league.last_rank !== undefined
            ? Number(raw.league.last_rank)
            : null,
        lastSettledWeek: raw.league.last_settled_week ?? null,
        rooms: parsedRooms,
        adminRooms: parsedRooms,
      }
    : null

  return {
    scope: raw.scope ?? scope,
    period: raw.period ?? period,
    module: raw.module ?? module,
    level: raw.level ?? level,
    weekStartsAt: raw.week_starts_at ?? new Date().toISOString(),
    weekEndsAt: raw.week_ends_at ?? new Date(Date.now() + 7 * 86_400_000).toISOString(),
    totalRanked: Number(raw.total_ranked) || entries.length,
    entries,
    me,
    league,
  }
}

export interface LeaderboardStudentProfile {
  entryKey: string
  displayName: string
  avatarUrl: string | null
  banner?: string | null
  cardFrame?: string | null
  motto?: string | null
  teacherName?: string | null
  learningLevel: LearningLevel
  leagueTier: LeagueTier
  highestLeagueTier: LeagueTier
  isMe: boolean
  weeklyXp: number
  allTimeXp: number
  weeklyConsistencyXp: number
  weeklyOnTimeBonusXp: number
  totalSessions: number
  weeklySessions: number
  todayCorrect: number
  todayFlashcardXp: number
  todayBonuses: number
  todayValidSessions: number
  avgAccuracyPct: number
  streakDays: number
  /** Daftar hari aktif minggu ini (ISO day-of-week: 1 = Sen .. 7 = Min, zona WIB) */
  activeDaysThisWeek: number[]
  /** Hari ini dalam ISO day-of-week (1 = Sen .. 7 = Min, zona WIB) */
  todayIsoDow: number
  mastery: {
    hiraganaMastered: number
    hiraganaLearned: number
    katakanaMastered: number
    katakanaLearned: number
    vocabMastered: number
    vocabLearned: number
    kanjiMastered: number
    kanjiLearned: number
  }
  fsrs: {
    totalDue: number
    kanaDue: number
    vocabDue: number
    kanjiDue: number
    isOnTime: boolean
  }
}

interface RawLeaderboardProfileRpc {
  entry_key?: string
  display_name?: string
  avatar_url?: string | null
  banner?: string | null
  card_frame?: string | null
  motto?: string | null
  teacher_name?: string | null
  learning_level?: string | null
  league_tier?: string | null
  highest_league_tier?: string | null
  is_me?: boolean
  weekly_xp?: number
  all_time_xp?: number
  weekly_consistency_xp?: number
  weekly_on_time_bonus_xp?: number
  total_sessions?: number
  weekly_sessions?: number
  today_correct?: number
  today_flashcard_xp?: number
  today_bonuses?: number
  today_valid_sessions?: number
  avg_accuracy_pct?: number
  streak_days?: number
  active_days_this_week?: number[]
  today_isodow?: number
  mastery?: {
    hiragana_mastered?: number
    hiragana_learned?: number
    katakana_mastered?: number
    katakana_learned?: number
    vocab_mastered?: number
    vocab_learned?: number
    kanji_mastered?: number
    kanji_learned?: number
  }
  fsrs?: {
    total_due?: number
    kana_due?: number
    vocab_due?: number
    kanji_due?: number
    is_on_time?: boolean
  }
}

/**
 * Menghitung total bonus XP konsistensi (1:1 dengan rumus di SQL RPC `get_leaderboard`):
 * - +10 XP per hari unik aktif (WIB)
 * - +15 XP bonus disiplin FSRS tepat waktu (jika aktif minggu ini & 0 tunggakan)
 */
export function computeConsistencyBonusXp(
  activeDays: number,
  hasLockedOnTimeBonus: boolean = false,
): number {
  const safeDays = Math.max(0, Math.floor(activeDays))
  return safeDays * 10 + (hasLockedOnTimeBonus ? FSRS_ON_TIME_BONUS_XP : 0)
}

export async function fetchMyDailyXpStatus(): Promise<{
  todayCorrect: number
  todayFlashcardXp: number
  todayBonuses: number
  bonusChaptersToday: string[]
}> {
  if (!supabase) {
    return { todayCorrect: 0, todayFlashcardXp: 0, todayBonuses: 0, bonusChaptersToday: [] }
  }
  const { data, error } = await supabase.rpc('get_my_daily_xp_status')
  if (error || !data) {
    return { todayCorrect: 0, todayFlashcardXp: 0, todayBonuses: 0, bonusChaptersToday: [] }
  }
  const raw = data as {
    today_quiz_correct?: number
    today_correct?: number
    today_flashcard_xp?: number
    today_bonuses?: number
    bonus_chapters_today?: unknown
  }
  const bonusChaptersToday = Array.isArray(raw.bonus_chapters_today)
    ? raw.bonus_chapters_today.filter((item): item is string => typeof item === 'string')
    : []
  return {
    todayCorrect: Math.max(0, Number(raw.today_quiz_correct ?? raw.today_correct) || 0),
    todayFlashcardXp: Math.max(0, Number(raw.today_flashcard_xp) || 0),
    todayBonuses: Math.max(0, Number(raw.today_bonuses) || 0),
    bonusChaptersToday,
  }
}

export async function fetchLeaderboardProfile(
  entryKey: string,
): Promise<LeaderboardStudentProfile> {
  if (!supabase) {
    throw new Error('Supabase belum dikonfigurasi.')
  }

  const { data, error } = await supabase.rpc('get_leaderboard_profile', {
    p_entry_key: entryKey,
  })

  if (error) {
    const msg = error.message ?? ''
    if (/could not find the function|function .*get_leaderboard_profile.* does not exist/i.test(msg)) {
      throw new Error(
        'Detail profil siswa belum aktif di server. Jalankan migrasi SQL 20261207000000_leaderboard_leagues.sql di Supabase.',
      )
    }
    if (/profile_not_found/i.test(msg)) {
      throw new Error('Profil siswa tidak ditemukan atau sudah tidak aktif.')
    }
    throw new Error(msg || 'Gagal memuat performa siswa.')
  }

  const raw = (data ?? {}) as RawLeaderboardProfileRpc
  const m = raw.mastery ?? {}
  const f = raw.fsrs ?? {}

  return {
    entryKey: raw.entry_key || entryKey,
    displayName: raw.display_name || 'Pelajar',
    avatarUrl: raw.avatar_url ?? null,
    banner: raw.banner ?? null,
    cardFrame: raw.card_frame ?? null,
    motto: raw.motto ?? null,
    teacherName: raw.teacher_name ?? null,
    learningLevel: normalizeLevel(raw.learning_level),
    leagueTier: normalizeLeagueTier(raw.league_tier),
    highestLeagueTier: normalizeLeagueTier(raw.highest_league_tier),
    isMe: Boolean(raw.is_me),
    weeklyXp: Number(raw.weekly_xp) || 0,
    allTimeXp: Number(raw.all_time_xp) || 0,
    weeklyConsistencyXp: Number(raw.weekly_consistency_xp) || 0,
    weeklyOnTimeBonusXp: Number(raw.weekly_on_time_bonus_xp) || 0,
    totalSessions: Number(raw.total_sessions) || 0,
    weeklySessions: Number(raw.weekly_sessions) || 0,
    todayCorrect: Number(raw.today_correct) || 0,
    todayFlashcardXp: Number(raw.today_flashcard_xp) || 0,
    todayBonuses: Number(raw.today_bonuses) || 0,
    todayValidSessions: Number(raw.today_valid_sessions) || 0,
    avgAccuracyPct: Number(raw.avg_accuracy_pct) || 0,
    streakDays: Number(raw.streak_days) || 0,
    activeDaysThisWeek: Array.isArray(raw.active_days_this_week)
      ? raw.active_days_this_week.map((n) => Number(n)).filter((n) => n >= 1 && n <= 7)
      : [],
    todayIsoDow: Number(raw.today_isodow) >= 1 && Number(raw.today_isodow) <= 7
      ? Number(raw.today_isodow)
      : 1,
    mastery: {
      hiraganaMastered: Number(m.hiragana_mastered) || 0,
      hiraganaLearned: Number(m.hiragana_learned) || 0,
      katakanaMastered: Number(m.katakana_mastered) || 0,
      katakanaLearned: Number(m.katakana_learned) || 0,
      vocabMastered: Number(m.vocab_mastered) || 0,
      vocabLearned: Number(m.vocab_learned) || 0,
      kanjiMastered: Number(m.kanji_mastered) || 0,
      kanjiLearned: Number(m.kanji_learned) || 0,
    },
    fsrs: {
      totalDue: Number(f.total_due) || 0,
      kanaDue: Number(f.kana_due) || 0,
      vocabDue: Number(f.vocab_due) || 0,
      kanjiDue: Number(f.kanji_due) || 0,
      isOnTime: Boolean(f.is_on_time),
    },
  }
}
