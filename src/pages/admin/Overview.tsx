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

  if (loading) return <div className="flex justify-center py-12"><span className="loading loading-spinner loading-md text-primary" /></div>
  if (error) return <p className="text-error text-xs text-center py-10">Kesalahan: {error}</p>
  if (!data) return null

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-base-content/65 m-0">
          Pantau aktivitas pengguna, penguasaan 3 modul belajar, dan materi paling sering salah.
        </p>
        {isLive && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-success/15 border border-success/30 text-[11px] font-semibold text-success shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" />
            Live
          </span>
        )}
      </div>

      {/* 1. Empat Kartu Metrik Utama */}
      <div className="stats stats-horizontal w-full grid grid-cols-2 lg:grid-cols-4 bg-base-100 border border-base-300 overflow-hidden">
        <div className="stat px-4 py-3 min-w-0">
          <div className="stat-title text-base-content/60 text-[11px] truncate">Total Pengguna</div>
          <div className="stat-value text-base-content text-xl sm:text-2xl font-mono tabular-nums">{data.total_users}</div>
          <div className="stat-desc text-base-content/55 text-[11px]">Akun terdaftar</div>
        </div>

        <div className="stat px-4 py-3 min-w-0">
          <div className="stat-title text-primary text-[11px] truncate">Aktif Harian (DAU)</div>
          <div className="stat-value text-primary text-xl sm:text-2xl font-mono tabular-nums">{data.dau}</div>
          <div className="stat-desc text-base-content/55 text-[11px]">24 jam terakhir</div>
        </div>

        <div className="stat px-4 py-3 min-w-0">
          <div className="stat-title text-success text-[11px] truncate">Aktif Mingguan (WAU)</div>
          <div className="stat-value text-success text-xl sm:text-2xl font-mono tabular-nums">{data.wau}</div>
          <div className="stat-desc text-base-content/55 text-[11px]">7 hari terakhir</div>
        </div>

        <div className="stat px-4 py-3 min-w-0">
          <div className="stat-title text-warning text-[11px] truncate">Siswa Jatuh Tempo</div>
          <div className="stat-value text-warning text-xl sm:text-2xl font-mono tabular-nums">{dueUsers.length}</div>
          <div className="stat-desc text-base-content/55 text-[11px]">
            {totalDueCards > 0 ? `${totalDueCards} kartu tertunda` : 'Semua jadwal aman'}
          </div>
        </div>
      </div>

      {/* 2. Ringkasan 3 Modul Belajar (Kana · Kosakata · Kanji) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="card bg-base-100 border border-base-300">
          <div className="card-body p-4 justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-lg bg-success/15 text-success font-jp text-lg font-bold flex items-center justify-center shrink-0">
                  あ
                </span>
                <div>
                  <h3 className="m-0 text-sm font-semibold text-base-content">Hiragana &amp; Katakana</h3>
                  <p className="m-0 text-[11px] text-base-content/60">208 kartu huruf &amp; gabungan</p>
                </div>
              </div>
              <span className="badge badge-soft badge-xs font-mono tabular-nums">
                {moduleSummary.kana.sessions7d} sesi
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-base-300 text-center">
              <div>
                <div className="text-[10px] text-base-content/60">Hira</div>
                <div className="text-sm font-bold font-mono tabular-nums">{moduleSummary.kana.avgHiraganaPct}%</div>
              </div>
              <div>
                <div className="text-[10px] text-base-content/60">Kata</div>
                <div className="text-sm font-bold font-mono tabular-nums">{moduleSummary.kana.avgKatakanaPct}%</div>
              </div>
              <div>
                <div className="text-[10px] text-base-content/60">Tempo</div>
                <div className="text-sm font-bold font-mono text-warning tabular-nums">{moduleSummary.kana.dueCards}</div>
              </div>
            </div>
          </div>
        </div>

        <div className="card bg-base-100 border border-base-300">
          <div className="card-body p-4 justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-lg bg-primary/15 text-primary font-jp text-lg font-bold flex items-center justify-center shrink-0">
                  語
                </span>
                <div>
                  <h3 className="m-0 text-sm font-semibold text-base-content">Kosakata (N5 &amp; N4)</h3>
                  <p className="m-0 text-[11px] text-base-content/60">
                    {moduleSummary.vocab.chapterCount} bab · {moduleSummary.vocab.wordCount} kata
                  </p>
                </div>
              </div>
              <Link
                to="/admin/vocab"
                className="text-[11px] font-semibold text-primary hover:opacity-80 no-underline shrink-0"
              >
                Kelola →
              </Link>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-base-300 text-center">
              <div>
                <div className="text-[10px] text-base-content/60">Kuat</div>
                <div className="text-sm font-bold font-mono tabular-nums">{moduleSummary.vocab.totalMastered}</div>
              </div>
              <div>
                <div className="text-[10px] text-base-content/60">Tempo</div>
                <div className="text-sm font-bold font-mono text-warning tabular-nums">{moduleSummary.vocab.dueCards}</div>
              </div>
              <div>
                <div className="text-[10px] text-base-content/60">Sesi 7h</div>
                <div className="text-sm font-bold font-mono text-primary tabular-nums">{moduleSummary.vocab.sessions7d}</div>
              </div>
            </div>
          </div>
        </div>

        <div className="card bg-base-100 border border-base-300">
          <div className="card-body p-4 justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-lg bg-secondary/15 text-secondary font-jp text-lg font-bold flex items-center justify-center shrink-0">
                  漢
                </span>
                <div>
                  <h3 className="m-0 text-sm font-semibold text-base-content">Kanji (N5, N4 &amp; JFT)</h3>
                  <p className="m-0 text-[11px] text-base-content/60">
                    {moduleSummary.kanji.chapterCount} bab · {moduleSummary.kanji.itemCount} kanji
                  </p>
                </div>
              </div>
              <Link
                to="/admin/kanji"
                className="text-[11px] font-semibold text-primary hover:opacity-80 no-underline shrink-0"
              >
                Kelola →
              </Link>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-base-300 text-center">
              <div>
                <div className="text-[10px] text-base-content/60">Kuat</div>
                <div className="text-sm font-bold font-mono tabular-nums">{moduleSummary.kanji.totalMastered}</div>
              </div>
              <div>
                <div className="text-[10px] text-base-content/60">Tempo</div>
                <div className="text-sm font-bold font-mono text-warning tabular-nums">{moduleSummary.kanji.dueCards}</div>
              </div>
              <div>
                <div className="text-[10px] text-base-content/60">Sesi 7h</div>
                <div className="text-sm font-bold font-mono text-primary tabular-nums">{moduleSummary.kanji.sessions7d}</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Tabel Jadwal Review & Jatuh Tempo FSRS */}
      <div className="card bg-base-100 border border-base-300">
        <div className="card-body p-4 gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="m-0 text-sm font-semibold text-base-content">
                  Jadwal Review FSRS Siswa
                </h3>
                <span
                  className={`badge badge-soft badge-xs font-semibold ${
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
              <p className="text-[11px] text-base-content/60 m-0 mt-0.5">
                {dueTab === 'overdue'
                  ? 'Daftar pengguna dengan materi melewati jadwal review.'
                  : 'Daftar pengguna dengan jadwal review terdekat.'}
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
                  className="select select-xs sm:select-sm w-auto shrink-0 bg-base-100 border-base-300"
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
                  className="select select-xs sm:select-sm w-auto shrink-0 bg-base-100 border-base-300"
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
                size="sm"
              />
              <Link
                to="/admin/users"
                className="hidden sm:inline-flex items-center text-xs font-semibold text-primary hover:opacity-80 no-underline whitespace-nowrap shrink-0 pl-1"
              >
                Semua →
              </Link>
            </div>
          </div>

          {activeDueList.length === 0 ? (
            <p className="text-base-content/60 text-xs m-0">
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
              <div className="overflow-x-auto rounded-box border border-base-300 bg-base-100">
                <table className="table table-xs sm:table-sm">
                  <thead>
                    <tr className="bg-base-200/70">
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
                      <tr key={u.id} className="hover:bg-base-200/50">
                        <th className="font-mono tabular-nums text-base-content/55">{idx + 1}</th>
                        <td>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-semibold text-base-content truncate max-w-[170px]">
                                {u.display_name || u.email || 'Tanpa Nama'}
                              </span>
                              {u.role === 'admin' && (
                                <span className="badge badge-soft badge-warning badge-xs font-semibold shrink-0">
                                  Admin
                                </span>
                              )}
                            </div>
                            {u.teacher_name && (
                              <div className="text-[11px] text-base-content/60 truncate max-w-[180px]">
                                Sensei: {u.teacher_name}
                              </div>
                            )}
                          </div>
                        </td>
                        <td>
                          {dueTab === 'overdue' ? (
                            <span className="badge badge-soft badge-warning badge-xs font-mono tabular-nums">
                              {u.due.totalDue} kartu
                            </span>
                          ) : (
                            <span className="badge badge-soft badge-success badge-xs font-semibold">
                              Aman
                            </span>
                          )}
                        </td>
                        <td
                          className={`whitespace-nowrap text-xs font-medium ${
                            dueTab === 'overdue' ? 'text-error' : 'text-base-content'
                          }`}
                        >
                          {dueTab === 'overdue'
                            ? formatRelativeDue(u.due.oldestDueAt, nowTick)
                            : formatRelativeDue(u.due.nextDueAt, nowTick)}
                        </td>
                        <td className="font-mono tabular-nums">{u.due.kanaDue}</td>
                        <td className="font-mono tabular-nums">{u.due.vocabDue}</td>
                        <td className="font-mono tabular-nums">{u.due.kanjiDue}</td>
                        <td>
                          <Link
                            to={`/admin/users/${u.id}`}
                            className="text-primary font-medium text-xs hover:underline whitespace-nowrap"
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
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    onClick={() => setShowAllDueUsers((prev) => !prev)}
                    className="btn btn-xs sm:btn-sm btn-outline border-base-300"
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
      </div>

      {/* 4. Materi Paling Sering Salah */}
      <div className="card bg-base-100 border border-base-300">
        <div className="card-body p-4 gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="m-0 text-sm font-semibold text-base-content">
                  Materi Paling Sering Salah (Top 10 Global)
                </h3>
                <span className="badge badge-soft badge-neutral badge-xs font-mono">
                  {resolvedMistakes.length} item
                </span>
              </div>
              <p className="text-[11px] text-base-content/60 m-0 mt-0.5">
                Item dengan akumulasi jawaban salah terbanyak lintas pengguna.
              </p>
            </div>

            <SlidingTabs
              ariaLabel="Filter Modul Kesalahan Global"
              value={mistakeTab}
              options={MISTAKE_TABS}
              onChange={setMistakeTab}
              size="sm"
            />
          </div>

          {resolvedMistakes.length === 0 ? (
            <p className="text-base-content/60 text-xs m-0">
              Belum ada data kesalahan yang tercatat pada kategori ini.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-box border border-base-300 bg-base-100">
              <table className="table table-xs sm:table-sm">
                <thead>
                  <tr className="bg-base-200/70">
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
                      <tr key={m.key} className="hover:bg-base-200/50">
                        <th className="font-mono tabular-nums text-base-content/55">{idx + 1}</th>
                        <td>
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="min-w-8 h-8 px-1.5 rounded-lg bg-base-200 border border-base-300 flex items-center justify-center font-jp text-sm font-bold shrink-0">
                              {m.glyph}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-semibold truncate max-w-[220px] sm:max-w-[300px]">
                                {m.title}
                              </div>
                              <div className="text-[10px] text-base-content/55 font-mono truncate max-w-[200px]">
                                {m.itemId}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className={`badge badge-soft ${moduleBadgeClass} badge-xs font-semibold whitespace-nowrap`}>
                            {m.subtitle}
                          </span>
                        </td>
                        <td className="text-error font-bold font-mono tabular-nums">{m.wrong}</td>
                        <td className="text-success font-semibold font-mono tabular-nums">{m.correct}</td>
                        <td>
                          <span className={`badge badge-soft badge-xs font-mono font-bold tabular-nums ${badgeClass}`}>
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
    </div>
  )
}
