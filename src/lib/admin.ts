import { supabase } from './supabase'
import type { SessionDetails } from './sessionDetails'
import { TOTAL_CARDS, percent, type ProgressRow } from './mastery'
import type { LearningLevel, LearningModule } from './learningPreferences'
import { createEmptyUserDueSummary, type UserDueSummary } from './adminDue'
import {
  aggregateKanjiMistakes,
  aggregateVocabMistakes,
  type KanaMistakeStat,
  type KanjiMistakeStat,
  type ModuleSessions7d,
  type VocabMistakeStat,
} from './adminOverviewStats'

function isMissingProfileColumnError(message: string): boolean {
  const lower = message.toLowerCase()
  return (
    lower.includes('42703') ||
    lower.includes('pgrst204') ||
    (lower.includes('column') && lower.includes('does not exist')) ||
    lower.includes('could not find the')
  )
}

function client() {
  if (!supabase) throw new Error('Supabase belum dikonfigurasi')
  return supabase
}

export interface Overview {
  total_users: number
  dau: number
  wau: number
  sessions_7d: ModuleSessions7d
  top_mistakes: KanaMistakeStat[]
  top_vocab_mistakes: VocabMistakeStat[]
  top_kanji_mistakes: KanjiMistakeStat[]
}

interface RawOverviewRpc {
  total_users?: number
  dau?: number
  wau?: number
  sessions_7d?: Partial<ModuleSessions7d>
  top_mistakes?: KanaMistakeStat[]
  top_vocab_mistakes?: VocabMistakeStat[]
  top_kanji_mistakes?: KanjiMistakeStat[]
}

export async function fetchOverview(): Promise<Overview> {
  const c = client()
  const { data, error } = await c.rpc('admin_overview')
  if (error) throw new Error(error.message)

  const raw = (data ?? {}) as RawOverviewRpc
  const hasV2Fields =
    Array.isArray(raw.top_vocab_mistakes) &&
    Array.isArray(raw.top_kanji_mistakes) &&
    raw.sessions_7d !== undefined

  if (hasV2Fields) {
    return {
      total_users: Number(raw.total_users) || 0,
      dau: Number(raw.dau) || 0,
      wau: Number(raw.wau) || 0,
      sessions_7d: {
        kana: Number(raw.sessions_7d?.kana) || 0,
        vocab: Number(raw.sessions_7d?.vocab) || 0,
        kanji: Number(raw.sessions_7d?.kanji) || 0,
      },
      top_mistakes: raw.top_mistakes ?? [],
      top_vocab_mistakes: raw.top_vocab_mistakes ?? [],
      top_kanji_mistakes: raw.top_kanji_mistakes ?? [],
    }
  }

  // Fallback otomatis bila migrasi SQL 20261205000000_admin_overview_v2.sql belum dijalankan di server
  const since7dIso = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
  const dayAgoMs = Date.now() - 24 * 60 * 60 * 1000

  const [
    vocabMistakeRows,
    kanjiMistakeRows,
    kanaSes7d,
    vocabSes7d,
    kanjiSes7d,
    kanaProg7d,
    vocabProg7d,
    kanjiProg7d,
  ] = await Promise.all([
    c.from('vocab_progress').select('word_id, level, chapter, ok, no').gt('no', 0).limit(2000),
    c.from('kanji_progress').select('kanji_id, level, chapter, ok, no').gt('no', 0).limit(2000),
    c.from('study_sessions').select('user_id, started_at').gt('started_at', since7dIso),
    c.from('vocab_sessions').select('user_id, started_at').gt('started_at', since7dIso),
    c.from('kanji_sessions').select('user_id, started_at').gt('started_at', since7dIso),
    c.from('card_progress').select('user_id, last_reviewed_at').gt('last_reviewed_at', since7dIso),
    c.from('vocab_progress').select('user_id, last_reviewed_at').gt('last_reviewed_at', since7dIso),
    c.from('kanji_progress').select('user_id, last_reviewed_at').gt('last_reviewed_at', since7dIso),
  ])

  const dauSet = new Set<string>()
  const wauSet = new Set<string>()
  const collectActive = (
    rows: Array<{ user_id: string; ts?: string | null }> | null | undefined,
  ) => {
    if (!rows) return
    for (const r of rows) {
      if (!r.user_id) continue
      wauSet.add(r.user_id)
      if (r.ts && Date.parse(r.ts) > dayAgoMs) {
        dauSet.add(r.user_id)
      }
    }
  }

  collectActive(kanaSes7d.data?.map((r) => ({ user_id: r.user_id, ts: r.started_at })))
  collectActive(vocabSes7d.data?.map((r) => ({ user_id: r.user_id, ts: r.started_at })))
  collectActive(kanjiSes7d.data?.map((r) => ({ user_id: r.user_id, ts: r.started_at })))
  collectActive(kanaProg7d.data?.map((r) => ({ user_id: r.user_id, ts: r.last_reviewed_at })))
  collectActive(vocabProg7d.data?.map((r) => ({ user_id: r.user_id, ts: r.last_reviewed_at })))
  collectActive(kanjiProg7d.data?.map((r) => ({ user_id: r.user_id, ts: r.last_reviewed_at })))

  return {
    total_users: Number(raw.total_users) || 0,
    dau: Math.max(Number(raw.dau) || 0, dauSet.size),
    wau: Math.max(Number(raw.wau) || 0, wauSet.size),
    sessions_7d: {
      kana: kanaSes7d.data?.length ?? 0,
      vocab: vocabSes7d.data?.length ?? 0,
      kanji: kanjiSes7d.data?.length ?? 0,
    },
    top_mistakes: raw.top_mistakes ?? [],
    top_vocab_mistakes: aggregateVocabMistakes(vocabMistakeRows.data ?? []),
    top_kanji_mistakes: aggregateKanjiMistakes(kanjiMistakeRows.data ?? []),
  }
}

export interface AdminUser {
  id: string
  email: string | null
  display_name: string | null
  avatar_url: string | null
  role: 'user' | 'admin'
  disabled: boolean
  created_at: string
  last_login_at: string | null
  teacher_name?: string | null
  learning_level?: LearningLevel | null
  leaderboard_level_override?: LearningLevel | null
  enabled_modules?: LearningModule[] | null
  hiraganaPct: number
  katakanaPct: number
  vocabMastered: number
  kanjiMastered: number
  due: UserDueSummary
}

type AdminUserProfileBase = Omit<
  AdminUser,
  'hiraganaPct' | 'katakanaPct' | 'vocabMastered' | 'kanjiMastered' | 'due'
>

export async function fetchUsers(): Promise<AdminUser[]> {
  const c = client()
  const [profilesInit, mastery, materialRpc, dueRpc] = await Promise.all([
    c
      .from('profiles')
      .select('id, email, display_name, avatar_url, role, disabled, created_at, last_login_at, teacher_name, learning_level, leaderboard_level_override, enabled_modules')
      .order('created_at', { ascending: false }),
    c.from('user_mastery').select('user_id, script, mastered'),
    c.rpc('admin_material_mastery'),
    c.rpc('admin_due_summary'),
  ])
  let profiles = profilesInit as {
    data: AdminUserProfileBase[] | null
    error: { message: string } | null
  }
  if (profiles.error && isMissingProfileColumnError(profiles.error.message)) {
    const fallback = await c
      .from('profiles')
      .select('id, email, display_name, avatar_url, role, disabled, created_at, last_login_at')
      .order('created_at', { ascending: false })
    profiles = fallback as typeof profiles
  }
  if (profiles.error) throw new Error(profiles.error.message)
  if (!profiles.data) return []
  if (mastery.error) throw new Error(mastery.error.message)
  const m = new Map<string, number>()
  for (const r of mastery.data) m.set(`${r.user_id}:${r.script}`, Number(r.mastered))

  const vocabCounts = new Map<string, number>()
  const kanjiCounts = new Map<string, number>()

  if (!materialRpc.error && Array.isArray(materialRpc.data)) {
    for (const row of materialRpc.data as { user_id: string; vocab_mastered: number; kanji_mastered: number }[]) {
      vocabCounts.set(row.user_id, Number(row.vocab_mastered) || 0)
      kanjiCounts.set(row.user_id, Number(row.kanji_mastered) || 0)
    }
  } else {
    // Fallback kompatibilitas bila RPC admin_material_mastery belum dimigrasikan di server
    const [vocabMastery, kanjiMastery] = await Promise.all([
      c.from('vocab_progress').select('user_id').gte('box', 4),
      c.from('kanji_progress').select('user_id').gte('box', 4),
    ])
    if (!vocabMastery.error && vocabMastery.data) {
      for (const r of vocabMastery.data) {
        vocabCounts.set(r.user_id, (vocabCounts.get(r.user_id) ?? 0) + 1)
      }
    }
    if (!kanjiMastery.error && kanjiMastery.data) {
      for (const r of kanjiMastery.data) {
        kanjiCounts.set(r.user_id, (kanjiCounts.get(r.user_id) ?? 0) + 1)
      }
    }
  }

  const dueMap = new Map<string, UserDueSummary>()
  if (!dueRpc.error && Array.isArray(dueRpc.data)) {
    for (const row of dueRpc.data as Array<{
      user_id: string
      kana_due: number
      vocab_due: number
      kanji_due: number
      total_due: number
      oldest_due_at: string | null
      next_due_at: string | null
    }>) {
      dueMap.set(row.user_id, {
        kanaDue: Number(row.kana_due) || 0,
        vocabDue: Number(row.vocab_due) || 0,
        kanjiDue: Number(row.kanji_due) || 0,
        totalDue: Number(row.total_due) || 0,
        oldestDueAt: row.oldest_due_at ?? null,
        nextDueAt: row.next_due_at ?? null,
      })
    }
  } else {
    // Fallback kompatibilitas bila RPC admin_due_summary belum dimigrasikan di server
    const nowMs = Date.now()
    const [kanaDueRows, vocabDueRows, kanjiDueRows] = await Promise.all([
      c.from('card_progress').select('user_id, due_at').not('due_at', 'is', null),
      c.from('vocab_progress').select('user_id, due_at').not('due_at', 'is', null),
      c.from('kanji_progress').select('user_id, due_at').not('due_at', 'is', null),
    ])

    const applyDueRows = (
      rows: Array<{ user_id: string; due_at: string | null }> | null | undefined,
      kind: 'kana' | 'vocab' | 'kanji',
    ) => {
      if (!rows) return
      for (const r of rows) {
        if (!r.due_at) continue
        const dueMs = Date.parse(r.due_at)
        if (!Number.isFinite(dueMs)) continue
        const cur = dueMap.get(r.user_id) ?? createEmptyUserDueSummary()
        if (dueMs <= nowMs) {
          if (kind === 'kana') cur.kanaDue++
          else if (kind === 'vocab') cur.vocabDue++
          else cur.kanjiDue++
          cur.totalDue++
          if (!cur.oldestDueAt || dueMs < Date.parse(cur.oldestDueAt)) {
            cur.oldestDueAt = r.due_at
          }
        } else if (!cur.nextDueAt || dueMs < Date.parse(cur.nextDueAt)) {
          cur.nextDueAt = r.due_at
        }
        dueMap.set(r.user_id, cur)
      }
    }

    if (!kanaDueRows.error) applyDueRows(kanaDueRows.data, 'kana')
    if (!vocabDueRows.error) applyDueRows(vocabDueRows.data, 'vocab')
    if (!kanjiDueRows.error) applyDueRows(kanjiDueRows.data, 'kanji')
  }

  return profiles.data.map((p) => ({
    ...p,
    hiraganaPct: percent(m.get(`${p.id}:hiragana`) ?? 0, TOTAL_CARDS),
    katakanaPct: percent(m.get(`${p.id}:katakana`) ?? 0, TOTAL_CARDS),
    vocabMastered: vocabCounts.get(p.id) ?? 0,
    kanjiMastered: kanjiCounts.get(p.id) ?? 0,
    due: dueMap.get(p.id) ?? createEmptyUserDueSummary(),
  }))
}

export interface SessionRow {
  id: string
  script: 'hiragana' | 'katakana'
  mode: 'char' | 'word'
  composite: boolean
  total_cards: number
  correct_cards: number
  duration_sec: number | null
  started_at: string
}

export interface MaterialSessionRow {
  id: string | number
  level: string
  chapter: number
  total_cards: number
  correct_cards: number
  duration_sec: number | null
  started_at: string
  details?: SessionDetails | null
}

export interface UserDetail {
  profile: Omit<AdminUser, 'hiraganaPct' | 'katakanaPct' | 'vocabMastered' | 'kanjiMastered' | 'due'>
  progress: Map<string, ProgressRow>
  sessions: SessionRow[]
  vocabProgress: Map<string, ProgressRow>
  vocabSessions: MaterialSessionRow[]
  kanjiProgress: Map<string, ProgressRow>
  kanjiSessions: MaterialSessionRow[]
}

export async function fetchUserDetail(id: string): Promise<UserDetail> {
  const c = client()
  const [pInit, progInit, ses, vpInit, vs, kpInit, ks] = await Promise.all([
    c
      .from('profiles')
      .select('id, email, display_name, avatar_url, role, disabled, created_at, last_login_at, teacher_name, learning_level, leaderboard_level_override, enabled_modules')
      .eq('id', id)
      .maybeSingle(),
    c.from('card_progress').select('kana_id, ok, no, box, due_at').eq('user_id', id),
    c.from('study_sessions').select('*').eq('user_id', id).order('started_at', { ascending: false }).limit(500),
    c.from('vocab_progress').select('word_id, ok, no, box, due_at').eq('user_id', id),
    c.from('vocab_sessions').select('*').eq('user_id', id).order('started_at', { ascending: false }).limit(200),
    c.from('kanji_progress').select('kanji_id, ok, no, box, due_at').eq('user_id', id),
    c.from('kanji_sessions').select('*').eq('user_id', id).order('started_at', { ascending: false }).limit(200),
  ])
  let p = pInit as { data: UserDetail['profile'] | null; error: { message: string } | null }
  if (p.error && isMissingProfileColumnError(p.error.message)) {
    const fallback = await c
      .from('profiles')
      .select('id, email, display_name, avatar_url, role, disabled, created_at, last_login_at')
      .eq('id', id)
      .maybeSingle()
    p = fallback as typeof p
  }
  if (p.error) throw new Error(p.error.message)
  if (!p.data) throw new Error('Pengguna tidak ditemukan')

  let prog = progInit as {
    data: Array<{ kana_id: string; ok: number; no: number; box: number; due_at?: string | null }> | null
    error: { message: string } | null
  }
  if (prog.error && isMissingProfileColumnError(prog.error.message)) {
    prog = (await c.from('card_progress').select('kana_id, ok, no, box').eq('user_id', id)) as typeof prog
  }
  if (prog.error) throw new Error(prog.error.message)
  if (ses.error) throw new Error(ses.error.message)

  let vp = vpInit as {
    data: Array<{ word_id: string; ok: number; no: number; box: number; due_at?: string | null }> | null
    error: { message: string } | null
  }
  if (vp.error && isMissingProfileColumnError(vp.error.message)) {
    vp = (await c.from('vocab_progress').select('word_id, ok, no, box').eq('user_id', id)) as typeof vp
  }

  let kp = kpInit as {
    data: Array<{ kanji_id: string; ok: number; no: number; box: number; due_at?: string | null }> | null
    error: { message: string } | null
  }
  if (kp.error && isMissingProfileColumnError(kp.error.message)) {
    kp = (await c.from('kanji_progress').select('kanji_id, ok, no, box').eq('user_id', id)) as typeof kp
  }

  const progress = new Map<string, ProgressRow>()
  for (const r of prog.data ?? []) {
    progress.set(r.kana_id, { ok: r.ok, no: r.no, box: r.box, dueAt: r.due_at ?? null })
  }

  const vocabProgress = new Map<string, ProgressRow>()
  if (!vp.error && vp.data) {
    for (const r of vp.data) {
      vocabProgress.set(r.word_id, { ok: r.ok, no: r.no, box: r.box, dueAt: r.due_at ?? null })
    }
  }

  const kanjiProgress = new Map<string, ProgressRow>()
  if (!kp.error && kp.data) {
    for (const r of kp.data) {
      kanjiProgress.set(r.kanji_id, { ok: r.ok, no: r.no, box: r.box, dueAt: r.due_at ?? null })
    }
  }

  return {
    profile: p.data as UserDetail['profile'],
    progress,
    sessions: ses.data as SessionRow[],
    vocabProgress,
    vocabSessions: (!vs.error && vs.data ? vs.data : []) as MaterialSessionRow[],
    kanjiProgress,
    kanjiSessions: (!ks.error && ks.data ? ks.data : []) as MaterialSessionRow[],
  }
}

export async function resetProgress(id: string): Promise<void> {
  const { error } = await client().rpc('admin_reset_progress', { p_user: id })
  if (error) throw new Error(error.message)
}

export async function setDisabled(id: string, disabled: boolean): Promise<void> {
  const { error } = await client().rpc('admin_set_disabled', { p_user: id, p_disabled: disabled })
  if (error) throw new Error(error.message)
}

export async function setRole(id: string, role: 'user' | 'admin'): Promise<void> {
  const { error } = await client().rpc('admin_set_role', { p_user: id, p_role: role })
  if (error) throw new Error(error.message)
}

export async function setLeaderboardLevel(id: string, level: LearningLevel | null): Promise<void> {
  const { error } = await client().rpc('admin_set_leaderboard_level', {
    p_user: id,
    p_level: level,
  })
  if (error) {
    const msg = error.message ?? ''
    if (/could not find the function|admin_set_leaderboard_level/i.test(msg)) {
      throw new Error(
        'Fitur ubah level leaderboard belum aktif di server. Jalankan migrasi SQL 20261207000000_leaderboard_leagues.sql di Supabase terlebih dahulu.',
      )
    }
    throw new Error(msg)
  }
}
