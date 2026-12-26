import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { SlidingTabs } from '../../components/Segmented'
import { useAdminRealtime } from '../../hooks/useAdminRealtime'
import { fetchOverview, fetchUsers, type AdminUser, type Overview } from '../../lib/admin'
import {
  formatRelativeDue,
  matchesOverdueAgeFilter,
  matchesUpcomingWindowFilter,
  OVERDUE_AGE_OPTIONS,
  UPCOMING_WINDOW_OPTIONS,
  type OverdueAgeFilter,
  type UpcomingWindowFilter,
} from '../../lib/adminDue'
import {
  resolveOverviewMistakes,
  summarizeAdminModules,
  type MistakeModuleTab,
} from '../../lib/adminOverviewStats'
import { useContentStore } from '../../store/useContentStore'

const DUE_PREVIEW_LIMIT = 8

const MISTAKE_TABS: Array<{ value: MistakeModuleTab; label: string }> = [
  { value: 'all', label: 'Semua' },
  { value: 'kana', label: 'Kana' },
  { value: 'vocab', label: 'Kosakata' },
  { value: 'kanji', label: 'Kanji' },
]

type DueScheduleTab = 'overdue' | 'upcoming'

const DUE_TABS: Array<{ value: DueScheduleTab; label: string }> = [
  { value: 'overdue', label: 'Sudah Lewat' },
  { value: 'upcoming', label: 'Jadwal Berikutnya' },
]

export default function AdminOverview() {
  const [data, setData] = useState<Overview | null>(null)
  const [users, setUsers] = useState<AdminUser[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [dueTab, setDueTab] = useState<DueScheduleTab>('overdue')
  const [overdueAgeFilter, setOverdueAgeFilter] = useState<OverdueAgeFilter>('all')
  const [upcomingWindowFilter, setUpcomingWindowFilter] = useState<UpcomingWindowFilter>('all')
  const [mistakeTab, setMistakeTab] = useState<MistakeModuleTab>('all')
  const [showAllDueUsers, setShowAllDueUsers] = useState(false)

  const adminVocabChapters = useContentStore((s) => s.adminVocabChapters)
  const adminKanjiChapters = useContentStore((s) => s.adminKanjiChapters)

  const loadData = useCallback((silent: boolean = false) => {
    if (!silent) setLoading(true)
    Promise.all([fetchOverview(), fetchUsers()])
      .then(([overviewRes, usersRes]) => {
        setData(overviewRes)
        setUsers(usersRes)
        setLoading(false)
      })
      .catch((err) => {
        if (!silent) setError(err.message)
        setLoading(false)
      })
  }, [])

  useEffect(() => {
    loadData(false)
    void useContentStore.getState().refresh(true)
  }, [loadData])

  const { isLive, nowTick } = useAdminRealtime({
    channelName: 'admin-overview-live',
    onDataChange: () => loadData(true),
  })

  const dueUsers = useMemo(() => {
    return users
      .filter((u) => !u.disabled && u.due.totalDue > 0)
      .sort((a, b) => {
        if (b.due.totalDue !== a.due.totalDue) return b.due.totalDue - a.due.totalDue
        const aOld = a.due.oldestDueAt ? Date.parse(a.due.oldestDueAt) : Number.MAX_SAFE_INTEGER
        const bOld = b.due.oldestDueAt ? Date.parse(b.due.oldestDueAt) : Number.MAX_SAFE_INTEGER
        return aOld - bOld
      })
  }, [users])

  const upcomingUsers = useMemo(() => {
    return users
      .filter((u) => !u.disabled && u.due.totalDue === 0 && Boolean(u.due.nextDueAt))
      .sort((a, b) => {
        const aNext = a.due.nextDueAt ? Date.parse(a.due.nextDueAt) : Number.MAX_SAFE_INTEGER
        const bNext = b.due.nextDueAt ? Date.parse(b.due.nextDueAt) : Number.MAX_SAFE_INTEGER
        return aNext - bNext
      })
  }, [users])

  const filteredDueUsers = useMemo(
    () =>
      dueUsers.filter((u) =>
        matchesOverdueAgeFilter(u.due.oldestDueAt, overdueAgeFilter, nowTick),
      ),
    [dueUsers, overdueAgeFilter, nowTick],
  )

  const filteredUpcomingUsers = useMemo(
    () =>
      upcomingUsers.filter((u) =>
        matchesUpcomingWindowFilter(u.due.nextDueAt, upcomingWindowFilter, nowTick),
      ),
    [upcomingUsers, upcomingWindowFilter, nowTick],
  )

  const activeDueList = dueTab === 'overdue' ? filteredDueUsers : filteredUpcomingUsers

  const visibleDueUsers = useMemo(
    () => (showAllDueUsers ? activeDueList : activeDueList.slice(0, DUE_PREVIEW_LIMIT)),
    [activeDueList, showAllDueUsers],
  )

  const totalDueCards = useMemo(
    () => dueUsers.reduce((acc, u) => acc + u.due.totalDue, 0),
    [dueUsers],
  )

  const moduleSummary = useMemo(
    () =>
      summarizeAdminModules({
        users,
        vocabChapters: adminVocabChapters,
        kanjiChapters: adminKanjiChapters,
        sessions7d: data?.sessions_7d ?? { kana: 0, vocab: 0, kanji: 0 },
      }),
    [users, adminVocabChapters, adminKanjiChapters, data?.sessions_7d],
  )

  const resolvedMistakes = useMemo(
    () =>
      resolveOverviewMistakes({
        tab: mistakeTab,
        kanaMistakes: data?.top_mistakes ?? [],
        vocabMistakes: data?.top_vocab_mistakes ?? [],
        kanjiMistakes: data?.top_kanji_mistakes ?? [],
        vocabChapters: adminVocabChapters,
        kanjiChapters: adminKanjiChapters,
        limit: 10,
      }),
    [
      mistakeTab,
      data?.top_mistakes,
      data?.top_vocab_mistakes,
      data?.top_kanji_mistakes,
      adminVocabChapters,
      adminKanjiChapters,
    ],
  )

  if (loading) return <p className="text-muted text-[13px] text-center py-10">Memuat ringkasan admin...</p>
  if (error) return <p className="text-bad text-center py-10">Kesalahan: {error}</p>
  if (!data) return null

  return (
    <div className="space-y-4 md:space-y-6">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-base sm:text-xl md:text-2xl font-bold text-ink m-0">Ringkasan Admin</h2>
          <p className="text-[11px] sm:text-xs md:text-sm leading-snug text-muted mt-0.5 m-0">
            Pantau aktivitas pengguna, penguasaan 3 modul belajar (Kana, Kosakata, Kanji), dan materi paling sering salah.
          </p>
        </div>
        {isLive && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-ok/15 border border-ok/30 text-[11px] font-semibold text-ok shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-ok animate-pulse" />
            Live
          </span>
        )}
      </div>

      {/* 1. Empat Kartu Metrik Utama */}
      <div className="stats stats-horizontal shadow-sm w-full grid grid-cols-2 lg:grid-cols-4 bg-panel border border-line rounded-2xl overflow-hidden">
        <div className="stat px-2.5 py-2.5 sm:px-4 sm:py-3.5 md:px-6 md:py-5 min-w-0">
          <div className="stat-figure hidden sm:flex w-10 h-10 md:w-12 md:h-12 rounded-xl bg-pill border border-line text-ink items-center justify-center">
            <svg className="w-5 h-5 md:w-6 md:h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.9">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19.128a9.38 9.38 0 0 0 2.625.372 9.337 9.337 0 0 0 4.121-.952 4.125 4.125 0 0 0-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 0 1 8.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0 1 11.964-3.07M12 6.375a3.375 3.375 0 1 1-6.75 0 3.375 3.375 0 0 1 6.75 0Zm8.25 2.25a2.625 2.625 0 1 1-5.25 0 2.625 2.625 0 0 1 5.25 0Z" />
            </svg>
          </div>
          <div className="stat-title text-muted text-[10px] sm:text-xs md:text-sm truncate">
            <span className="sm:hidden">Pengguna</span>
            <span className="hidden sm:inline">Total Pengguna</span>
          </div>
          <div className="stat-value text-ink text-lg sm:text-2xl md:text-3xl font-black tabular-nums">{data.total_users}</div>
          <div className="stat-desc text-muted text-[11px] md:text-xs hidden sm:block">Akun terdaftar</div>
        </div>

        <div className="stat px-2.5 py-2.5 sm:px-4 sm:py-3.5 md:px-6 md:py-5 min-w-0">
          <div className="stat-figure hidden sm:flex w-10 h-10 md:w-12 md:h-12 rounded-xl bg-accent/15 text-accent items-center justify-center">
            <svg className="w-5 h-5 md:w-6 md:h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.9">
              <path strokeLinecap="round" strokeLinejoin="round" d="m3.75 13.5 10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75Z" />
            </svg>
          </div>
          <div className="stat-title text-accent text-[10px] sm:text-xs md:text-sm truncate">
            <span className="sm:hidden">DAU 24j</span>
            <span className="hidden sm:inline">Aktif Harian (DAU 24j)</span>
          </div>
          <div className="stat-value text-accent text-lg sm:text-2xl md:text-3xl font-black tabular-nums">{data.dau}</div>
          <div className="stat-desc text-muted text-[11px] md:text-xs hidden sm:block">24 jam terakhir</div>
        </div>

        <div className="stat px-2.5 py-2.5 sm:px-4 sm:py-3.5 md:px-6 md:py-5 min-w-0">
          <div className="stat-figure hidden sm:flex w-10 h-10 md:w-12 md:h-12 rounded-xl bg-ok/15 text-ok items-center justify-center">
            <svg className="w-5 h-5 md:w-6 md:h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.9">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5" />
            </svg>
          </div>
          <div className="stat-title text-ok text-[10px] sm:text-xs md:text-sm truncate">
            <span className="sm:hidden">WAU 7h</span>
            <span className="hidden sm:inline">Aktif Mingguan (WAU 7h)</span>
          </div>
          <div className="stat-value text-ok text-lg sm:text-2xl md:text-3xl font-black tabular-nums">{data.wau}</div>
          <div className="stat-desc text-muted text-[11px] md:text-xs hidden sm:block">7 hari terakhir</div>
        </div>

        <div className="stat px-2.5 py-2.5 sm:px-4 sm:py-3.5 md:px-6 md:py-5 min-w-0">
          <div className="stat-figure hidden sm:flex w-10 h-10 md:w-12 md:h-12 rounded-xl bg-warning/15 text-warning items-center justify-center">
            <svg className="w-5 h-5 md:w-6 md:h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.9">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
            </svg>
          </div>
          <div className="stat-title text-warning text-[10px] sm:text-xs md:text-sm truncate">
            <span className="sm:hidden">Jatuh Tempo</span>
            <span className="hidden sm:inline">Siswa Jatuh Tempo</span>
          </div>
          <div className="stat-value text-warning text-lg sm:text-2xl md:text-3xl font-black tabular-nums">{dueUsers.length}</div>
          <div className="stat-desc text-muted text-[11px] md:text-xs hidden sm:block">
            {totalDueCards > 0 ? `${totalDueCards} kartu tertunda` : 'Semua jadwal aman'}
          </div>
        </div>
      </div>

      {/* 2. Ringkasan 3 Modul Belajar (Kana · Kosakata · Kanji) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 md:gap-4">
        <div className="bg-panel border border-line rounded-2xl p-3.5 sm:p-4 shadow-sm flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-ok/15 text-ok jp text-lg font-bold flex items-center justify-center shrink-0">
                あ
              </span>
              <div>
                <h3 className="m-0 text-sm font-bold text-ink">Hiragana &amp; Katakana</h3>
                <p className="m-0 text-[11px] text-muted">208 kartu huruf &amp; gabungan</p>
              </div>
            </div>
            <span className="badge badge-soft badge-xs font-semibold tabular-nums">
              {moduleSummary.kana.sessions7d} sesi / 7h
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-line/60 text-center">
            <div>
              <div className="text-[10px] text-muted">Rata-rata Hira</div>
              <div className="text-sm font-extrabold text-ink tabular-nums">{moduleSummary.kana.avgHiraganaPct}%</div>
            </div>
            <div>
              <div className="text-[10px] text-muted">Rata-rata Kata</div>
              <div className="text-sm font-extrabold text-ink tabular-nums">{moduleSummary.kana.avgKatakanaPct}%</div>
            </div>
            <div>
              <div className="text-[10px] text-muted">Jatuh Tempo</div>
              <div className="text-sm font-extrabold text-warning tabular-nums">{moduleSummary.kana.dueCards}</div>
            </div>
          </div>
        </div>

        <div className="bg-panel border border-line rounded-2xl p-3.5 sm:p-4 shadow-sm flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-accent/15 text-accent jp text-lg font-bold flex items-center justify-center shrink-0">
                語
              </span>
              <div>
                <h3 className="m-0 text-sm font-bold text-ink">Kosakata (N5 &amp; N4)</h3>
                <p className="m-0 text-[11px] text-muted">
                  {moduleSummary.vocab.chapterCount} bab · {moduleSummary.vocab.wordCount} kata aktif
                </p>
              </div>
            </div>
            <Link
              to="/admin/vocab"
              className="text-[11px] font-semibold text-accent hover:opacity-80 no-underline shrink-0"
            >
              Kelola →
            </Link>
          </div>
          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-line/60 text-center">
            <div>
              <div className="text-[10px] text-muted">Hafal Kuat</div>
              <div className="text-sm font-extrabold text-ink tabular-nums">{moduleSummary.vocab.totalMastered}</div>
            </div>
            <div>
              <div className="text-[10px] text-muted">Jatuh Tempo</div>
              <div className="text-sm font-extrabold text-warning tabular-nums">{moduleSummary.vocab.dueCards}</div>
            </div>
            <div>
              <div className="text-[10px] text-muted">Sesi 7h</div>
              <div className="text-sm font-extrabold text-accent tabular-nums">{moduleSummary.vocab.sessions7d}</div>
            </div>
          </div>
        </div>

        <div className="bg-panel border border-line rounded-2xl p-3.5 sm:p-4 shadow-sm flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-secondary/15 text-secondary jp text-lg font-bold flex items-center justify-center shrink-0">
                漢
              </span>
              <div>
                <h3 className="m-0 text-sm font-bold text-ink">Kanji (N5, N4 &amp; JFT)</h3>
                <p className="m-0 text-[11px] text-muted">
                  {moduleSummary.kanji.chapterCount} bab · {moduleSummary.kanji.itemCount} kanji aktif
                </p>
              </div>
            </div>
            <Link
              to="/admin/kanji"
              className="text-[11px] font-semibold text-accent hover:opacity-80 no-underline shrink-0"
            >
              Kelola →
            </Link>
          </div>
          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-line/60 text-center">
            <div>
              <div className="text-[10px] text-muted">Hafal Kuat</div>
              <div className="text-sm font-extrabold text-ink tabular-nums">{moduleSummary.kanji.totalMastered}</div>
            </div>
            <div>
              <div className="text-[10px] text-muted">Jatuh Tempo</div>
              <div className="text-sm font-extrabold text-warning tabular-nums">{moduleSummary.kanji.dueCards}</div>
            </div>
            <div>
              <div className="text-[10px] text-muted">Sesi 7h</div>
              <div className="text-sm font-extrabold text-accent tabular-nums">{moduleSummary.kanji.sessions7d}</div>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Tabel Jadwal Review & Jatuh Tempo FSRS */}
      <div className="bg-panel border border-line rounded-2xl p-3.5 sm:p-4 md:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 mb-3 md:mb-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="m-0 text-sm sm:text-base md:text-lg font-semibold text-ink">
                Jadwal Review FSRS Siswa
              </h3>
              <span
                className={`badge badge-soft badge-xs md:badge-sm font-semibold ${
                  dueTab === 'overdue'
                    ? dueUsers.length > 0
                      ? 'badge-warning'
                      : 'badge-success'
                    : upcomingUsers.length > 0
                      ? 'badge-success'
                      : 'badge-neutral'
                }`}
              >
                {activeDueList.length} pengguna
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-muted m-0 mt-0.5">
              {dueTab === 'overdue'
                ? 'Daftar pengguna yang memiliki materi melewati jadwal review (diurutkan dari tunggakan terbanyak).'
                : 'Daftar pengguna dengan jadwal review berikutnya (diurutkan dari yang paling dekat waktunya).'}
            </p>
          </div>
          <div className="flex items-center gap-2 flex-nowrap overflow-x-auto sm:overflow-visible shrink-0 max-w-full">
            {dueTab === 'overdue' ? (
              <select
                aria-label="Filter durasi keterlambatan jatuh tempo"
                value={overdueAgeFilter}
                onChange={(e) => {
                  setOverdueAgeFilter(e.target.value as OverdueAgeFilter)
                  setShowAllDueUsers(false)
                }}
                className="select select-xs sm:select-sm w-auto shrink-0 h-8 min-h-8 bg-bg border-line text-ink rounded-full px-3 pr-7 font-medium text-xs"
              >
                {OVERDUE_AGE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            ) : (
              <select
                aria-label="Filter rentang jadwal berikutnya"
                value={upcomingWindowFilter}
                onChange={(e) => {
                  setUpcomingWindowFilter(e.target.value as UpcomingWindowFilter)
                  setShowAllDueUsers(false)
                }}
                className="select select-xs sm:select-sm w-auto shrink-0 h-8 min-h-8 bg-bg border-line text-ink rounded-full px-3 pr-7 font-medium text-xs"
              >
                {UPCOMING_WINDOW_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            )}
            <SlidingTabs
              ariaLabel="Filter Status Jadwal FSRS"
              value={dueTab}
              options={DUE_TABS}
              onChange={(next) => {
                setDueTab(next)
                setShowAllDueUsers(false)
              }}
              className="inline-flex shrink-0 h-8 items-center bg-pill border border-line rounded-full p-0.5"
              indicatorClassName={
                dueTab === 'overdue'
                  ? 'bg-error rounded-full shadow-sm'
                  : 'bg-success rounded-full shadow-sm'
              }
              buttonClassName="text-xs font-semibold px-3 h-full rounded-full flex items-center justify-center whitespace-nowrap"
            />
            <Link
              to="/admin/users"
              className="hidden sm:inline-flex items-center text-xs font-semibold text-accent hover:opacity-80 no-underline whitespace-nowrap shrink-0 pl-1"
            >
              Semua Pengguna →
            </Link>
          </div>
        </div>

        {activeDueList.length === 0 ? (
          <p className="text-muted text-xs md:text-sm m-0">
            {dueTab === 'overdue'
              ? overdueAgeFilter === 'all'
                ? 'Belum ada pengguna yang memiliki kartu jatuh tempo saat ini.'
                : 'Tidak ada pengguna pada rentang keterlambatan yang dipilih.'
              : upcomingWindowFilter === 'all'
                ? 'Belum ada pengguna yang memiliki jadwal review mendatang.'
                : 'Tidak ada pengguna pada rentang jadwal yang dipilih.'}
          </p>
        ) : (
          <>
            <div className="overflow-x-auto rounded-xl border border-base-content/5 bg-base-100">
              <table className="table table-xs sm:table-sm md:table-md">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Siswa</th>
                    <th>{dueTab === 'overdue' ? 'Total Tagihan' : 'Status'}</th>
                    <th>{dueTab === 'overdue' ? 'Jatuh Tempo' : 'Review Berikutnya'}</th>
                    <th>Kana</th>
                    <th>Kosakata</th>
                    <th>Kanji</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleDueUsers.map((u, idx) => (
                    <tr key={u.id} className="hover:bg-pill/30">
                      <th className="tabular-nums text-muted">{idx + 1}</th>
                      <td>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-ink truncate max-w-[170px]">
                              {u.display_name || u.email || 'Tanpa Nama'}
                            </span>
                            {u.role === 'admin' && (
                              <span className="badge badge-soft badge-warning badge-xs font-bold shrink-0">
                                Admin
                              </span>
                            )}
                          </div>
                          {u.teacher_name && (
                            <div className="text-[11px] text-muted truncate max-w-[180px]">
                              Sensei: {u.teacher_name}
                            </div>
                          )}
                        </div>
                      </td>
                      <td>
                        {dueTab === 'overdue' ? (
                          <span className="badge badge-soft badge-warning badge-xs sm:badge-sm font-bold tabular-nums">
                            {u.due.totalDue} kartu
                          </span>
                        ) : (
                          <span className="badge badge-soft badge-success badge-xs sm:badge-sm font-semibold">
                            Aman
                          </span>
                        )}
                      </td>
                      <td
                        className={`whitespace-nowrap text-xs font-medium ${
                          dueTab === 'overdue' ? 'text-error' : 'text-ink'
                        }`}
                      >
                        {dueTab === 'overdue'
                          ? formatRelativeDue(u.due.oldestDueAt, nowTick)
                          : formatRelativeDue(u.due.nextDueAt, nowTick)}
                      </td>
                      <td className="tabular-nums font-medium text-ink">{u.due.kanaDue}</td>
                      <td className="tabular-nums font-medium text-ink">{u.due.vocabDue}</td>
                      <td className="tabular-nums font-medium text-ink">{u.due.kanjiDue}</td>
                      <td>
                        <Link
                          to={`/admin/users/${u.id}`}
                          className="text-accent font-medium text-xs sm:text-[13px] underline hover:opacity-80 whitespace-nowrap"
                        >
                          Detail →
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {activeDueList.length > DUE_PREVIEW_LIMIT && (
              <div className="mt-3 flex justify-center">
                <button
                  type="button"
                  onClick={() => setShowAllDueUsers((prev) => !prev)}
                  className="btn btn-xs sm:btn-sm btn-ghost border border-line rounded-xl text-xs font-semibold text-ink cursor-pointer"
                >
                  {showAllDueUsers
                    ? `Ringkas ke Top ${DUE_PREVIEW_LIMIT}`
                    : `Tampilkan Semua (${activeDueList.length} pengguna)`}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* 4. Materi Paling Sering Salah (Top 10 Kesalahan Global: Semua | Kana | Kosakata | Kanji) */}
      <div className="bg-panel border border-line rounded-2xl p-3.5 sm:p-4 md:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 mb-3 md:mb-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="m-0 text-sm sm:text-base md:text-lg font-semibold text-ink">
                Materi Paling Sering Salah (Top 10 Global)
              </h3>
              <span className="badge badge-soft badge-neutral badge-xs md:badge-sm font-semibold">
                {resolvedMistakes.length} item
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-muted m-0 mt-0.5">
              Item dengan akumulasi jawaban salah terbanyak lintas pengguna pada Kana, Kosakata, dan Kanji.
            </p>
          </div>

          <SlidingTabs
            ariaLabel="Filter Modul Kesalahan Global"
            value={mistakeTab}
            options={MISTAKE_TABS}
            onChange={setMistakeTab}
            className="grid grid-cols-4 w-full sm:w-auto sm:inline-flex shrink-0 bg-pill border border-line rounded-full p-0.5"
            buttonClassName="text-xs font-semibold px-2.5 py-1.5 sm:px-3.5 rounded-full text-center"
          />
        </div>

        {resolvedMistakes.length === 0 ? (
          <p className="text-muted text-xs md:text-sm m-0">
            Belum ada data kesalahan yang tercatat pada kategori ini.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-base-content/5 bg-base-100">
            <table className="table table-xs sm:table-sm md:table-md">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Materi</th>
                  <th>Modul / Bab</th>
                  <th>Salah</th>
                  <th>Benar</th>
                  <th>Rasio Salah</th>
                </tr>
              </thead>
              <tbody>
                {resolvedMistakes.map((m, idx) => {
                  const badgeClass =
                    m.errorRatePct >= 60
                      ? 'badge-error'
                      : m.errorRatePct >= 35
                        ? 'badge-warning'
                        : 'badge-neutral'
                  const moduleBadgeClass =
                    m.module === 'kanji'
                      ? 'badge-secondary'
                      : m.module === 'vocab'
                        ? 'badge-accent'
                        : 'badge-success'
                  return (
                    <tr key={m.key} className="hover:bg-pill/30">
                      <th className="tabular-nums text-muted">{idx + 1}</th>
                      <td>
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="min-w-8 h-8 px-1.5 rounded-lg bg-pill border border-line flex items-center justify-center jp text-sm sm:text-base font-bold text-ink shrink-0">
                            {m.glyph}
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-semibold text-ink truncate max-w-[220px] sm:max-w-[300px]">
                              {m.title}
                            </div>
                            <div className="text-[10px] text-muted font-mono truncate max-w-[200px]">
                              {m.itemId}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className={`badge badge-soft ${moduleBadgeClass} badge-xs sm:badge-sm font-semibold whitespace-nowrap`}>
                          {m.subtitle}
                        </span>
                      </td>
                      <td className="text-bad font-bold tabular-nums">{m.wrong}</td>
                      <td className="text-ok font-semibold tabular-nums">{m.correct}</td>
                      <td>
                        <span className={`badge badge-soft badge-xs sm:badge-sm font-bold tabular-nums ${badgeClass}`}>
                          {m.errorRatePct}%
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
