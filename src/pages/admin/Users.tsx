import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAdminRealtime } from '../../hooks/useAdminRealtime'
import { fetchUsers, setRole, type AdminUser } from '../../lib/admin'
import { formatRelativeDue } from '../../lib/adminDue'
import { formatLearningLevel } from '../../lib/learningPreferences'
import { useAuth } from '../../store/useAuth'
import { useContentStore } from '../../store/useContentStore'
import { showToast } from '../../store/useToast'

import { AvatarDisplay, ConfirmModal } from '../../components/ui/Primitives'

const PAGE_SIZE = 15

function UserAvatar({ name, email, avatarUrl }: { name?: string | null; email?: string | null; avatarUrl?: string | null }) {
  return <AvatarDisplay avatar={avatarUrl || undefined} name={name || email || 'User'} size={32} />
}

export default function AdminUsers() {
  const currentUser = useAuth((s) => s.user)
  const vocabChapters = useContentStore((s) => s.vocabChapters)
  const kanjiChapters = useContentStore((s) => s.kanjiChapters)
  const [users, setUsers] = useState<AdminUser[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState<'all' | 'user' | 'admin'>('all')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'disabled'>('all')
  const [dueFilter, setDueFilter] = useState<'all' | 'due' | 'scheduled' | 'none'>('all')
  const [page, setPage] = useState(1)
  const [pendingRole, setPendingRole] = useState<{ user: AdminUser; nextRole: 'user' | 'admin' } | null>(null)
  const [savingRoleId, setSavingRoleId] = useState<string | null>(null)

  const loadUsers = useCallback((silent: boolean = false) => {
    if (!silent) setLoading(true)
    fetchUsers()
      .then((res) => {
        setUsers(res)
        setLoading(false)
      })
      .catch((err) => {
        if (!silent) setError(err.message)
        setLoading(false)
      })
  }, [])

  useEffect(() => {
    loadUsers(false)
  }, [loadUsers])

  const { isLive, nowTick } = useAdminRealtime({
    channelName: 'admin-users-live',
    onDataChange: () => loadUsers(true),
  })

  const totalVocabWords = vocabChapters.reduce((acc, ch) => acc + ch.words.length, 0)
  const totalKanjiItems = kanjiChapters.reduce((acc, ch) => acc + ch.items.length, 0)

  const filtered = users.filter((u) => {
    if (roleFilter !== 'all' && u.role !== roleFilter) return false
    if (statusFilter === 'active' && u.disabled) return false
    if (statusFilter === 'disabled' && !u.disabled) return false
    if (dueFilter === 'due' && u.due.totalDue === 0) return false
    if (dueFilter === 'scheduled' && (u.due.totalDue > 0 || !u.due.nextDueAt)) return false
    if (dueFilter === 'none' && (u.due.totalDue > 0 || Boolean(u.due.nextDueAt))) return false
    const q = search.toLowerCase()
    if (!q) return true
    return (
      (u.display_name && u.display_name.toLowerCase().includes(q)) ||
      (u.email && u.email.toLowerCase().includes(q)) ||
      (u.teacher_name && u.teacher_name.toLowerCase().includes(q)) ||
      u.id.toLowerCase().includes(q)
    )
  })

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pageStart = (safePage - 1) * PAGE_SIZE
  const paginatedUsers = filtered.slice(pageStart, pageStart + PAGE_SIZE)

  const askRoleChange = (user: AdminUser, nextRole: 'user' | 'admin') => {
    if (user.role === nextRole) return
    setPendingRole({ user, nextRole })
    ;(document.getElementById('role_confirm_modal') as HTMLDialogElement | null)?.showModal()
  }

  const confirmRoleChange = async () => {
    if (!pendingRole) return
    const { user, nextRole } = pendingRole
    ;(document.getElementById('role_confirm_modal') as HTMLDialogElement | null)?.close()
    setSavingRoleId(user.id)
    try {
      await setRole(user.id, nextRole)
      setUsers((prev) => prev.map((u) => (u.id === user.id ? { ...u, role: nextRole } : u)))
      showToast(
        `Peran ${user.display_name || user.email} berhasil diubah menjadi ${nextRole === 'admin' ? 'Admin' : 'Pengguna'}.`,
        'success',
      )
    } catch (err: any) {
      showToast(`Gagal mengubah peran: ${err?.message ?? 'Terjadi kesalahan'}`, 'error')
    } finally {
      setSavingRoleId(null)
      setPendingRole(null)
    }
  }

  if (loading) return <div className="flex justify-center py-12"><span className="loading loading-spinner loading-md text-primary" /></div>
  if (error) return <p className="text-error text-xs text-center py-10">Kesalahan: {error}</p>

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-base-content/65 m-0">
          {users.length} akun terdaftar · Pantau progres belajar dan atur peran pengguna.
        </p>
        {isLive && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-success/15 border border-success/30 text-[11px] font-semibold text-success shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" />
            Live
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 w-full sm:w-auto sm:flex-1">
          <input
            className="input input-bordered input-sm bg-base-100 border-base-300 w-full sm:max-w-[280px]"
            placeholder="Cari nama, email, atau ID..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
          />
          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto">
            <select
              aria-label="Filter peran"
              className="select select-bordered select-sm w-full sm:w-auto bg-base-100 border-base-300"
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value as 'all' | 'user' | 'admin')
                setPage(1)
              }}
            >
              <option value="all">Semua Peran</option>
              <option value="user">Pengguna</option>
              <option value="admin">Admin</option>
            </select>
            <select
              aria-label="Filter status"
              className="select select-bordered select-sm w-full sm:w-auto bg-base-100 border-base-300"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'all' | 'active' | 'disabled')
                setPage(1)
              }}
            >
              <option value="all">Semua Status</option>
              <option value="active">Aktif</option>
              <option value="disabled">Nonaktif</option>
            </select>
            <select
              aria-label="Filter jadwal FSRS"
              className="select select-bordered select-sm col-span-2 sm:w-auto bg-base-100 border-base-300"
              value={dueFilter}
              onChange={(e) => {
                setDueFilter(e.target.value as 'all' | 'due' | 'scheduled' | 'none')
                setPage(1)
              }}
            >
              <option value="all">Semua Jadwal FSRS</option>
              <option value="due">Jatuh Tempo</option>
              <option value="scheduled">Terjadwal (Aman)</option>
              <option value="none">Belum Ada Jadwal</option>
            </select>
          </div>
        </div>

        <span className="text-[11px] text-base-content/60 font-mono tabular-nums">
          {filtered.length}/{users.length} pengguna
        </span>
      </div>

      <div className="overflow-x-auto rounded-box border border-base-300 bg-base-100">
        <table className="table table-xs sm:table-sm">
          <thead>
            <tr className="bg-base-200/70">
              <th>#</th>
              <th>Pengguna</th>
              <th>Peran</th>
              <th>Progres Kana</th>
              <th>Kosakata &amp; Kanji</th>
              <th>Jadwal FSRS</th>
              <th>Login Terakhir</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {paginatedUsers.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-6 text-center text-base-content/60">
                  Tidak ada pengguna yang cocok.
                </td>
              </tr>
            ) : (
              paginatedUsers.map((u, idx) => {
                const isSelf = currentUser?.id === u.id
                const vocabPct = totalVocabWords > 0 ? Math.min(100, Math.round((u.vocabMastered / totalVocabWords) * 100)) : 0
                const kanjiPct = totalKanjiItems > 0 ? Math.min(100, Math.round((u.kanjiMastered / totalKanjiItems) * 100)) : 0
                return (
                  <tr key={u.id} className={`hover:bg-base-200/50 ${u.disabled ? 'opacity-60' : ''}`}>
                    <th className="font-mono tabular-nums text-base-content/55">{pageStart + idx + 1}</th>
                    <td>
                      <div className="flex items-center gap-2.5">
                        <UserAvatar name={u.display_name} email={u.email} avatarUrl={u.avatar_url} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold text-base-content truncate">{u.display_name || 'Tanpa Nama'}</span>
                            {u.disabled && (
                              <span className="badge badge-soft badge-error badge-xs font-semibold">
                                Nonaktif
                              </span>
                            )}
                          </div>
                          <div className="text-base-content/60 text-[11px] truncate">{u.email || u.id}</div>
                          {(u.leaderboard_level_override || u.learning_level || u.teacher_name) && (
                            <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                              {(u.leaderboard_level_override || u.learning_level) && (
                                <span className="badge badge-soft badge-primary badge-xs font-semibold">
                                  {formatLearningLevel(u.leaderboard_level_override ?? u.learning_level)}
                                </span>
                              )}
                              {u.teacher_name && (
                                <span className="text-[10px] text-base-content/60 truncate">
                                  Sensei: {u.teacher_name}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td>
                      {isSelf ? (
                        <span className="badge badge-primary badge-sm font-semibold">
                          Admin (Anda)
                        </span>
                      ) : (
                        <select
                          aria-label={`Ubah peran ${u.display_name || u.email || u.id}`}
                          className="select select-bordered select-xs sm:select-sm w-32 bg-base-100 border-base-300"
                          value={u.role}
                          disabled={savingRoleId === u.id}
                          onChange={(e) => askRoleChange(u, e.target.value as 'user' | 'admin')}
                        >
                          <option disabled value="">
                            Pilih peran
                          </option>
                          <option value="user">Pengguna</option>
                          <option value="admin">Admin</option>
                        </select>
                      )}
                    </td>
                    <td>
                      <div className="space-y-1 min-w-[130px]">
                        <div className="flex items-center gap-2 text-[11px]">
                          <span className="text-base-content/60 w-9">Hira</span>
                          <progress className="progress progress-success h-1.5 w-16" value={u.hiraganaPct} max={100} />
                          <span className="font-mono font-semibold tabular-nums">{u.hiraganaPct}%</span>
                        </div>
                        <div className="flex items-center gap-2 text-[11px]">
                          <span className="text-base-content/60 w-9">Kata</span>
                          <progress className="progress progress-primary h-1.5 w-16" value={u.katakanaPct} max={100} />
                          <span className="font-mono font-semibold tabular-nums">{u.katakanaPct}%</span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="space-y-1 min-w-[140px]">
                        <div
                          className="flex items-center gap-2 text-[11px]"
                          title={`${u.vocabMastered}/${totalVocabWords} kosakata hafal kuat`}
                        >
                          <span className="text-base-content/60 w-11">Kosakata</span>
                          <progress className="progress progress-warning h-1.5 w-16" value={vocabPct} max={100} />
                          <span className="font-mono font-semibold tabular-nums">{vocabPct}%</span>
                        </div>
                        <div
                          className="flex items-center gap-2 text-[11px]"
                          title={`${u.kanjiMastered}/${totalKanjiItems} kanji hafal kuat`}
                        >
                          <span className="text-base-content/60 w-11">Kanji</span>
                          <progress className="progress progress-secondary h-1.5 w-16" value={kanjiPct} max={100} />
                          <span className="font-mono font-semibold tabular-nums">{kanjiPct}%</span>
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap">
                      {u.due.totalDue > 0 ? (
                        <div
                          className="space-y-0.5"
                          title={`Kana: ${u.due.kanaDue}, Kosakata: ${u.due.vocabDue}, Kanji: ${u.due.kanjiDue}`}
                        >
                          <span className="badge badge-soft badge-warning badge-xs font-mono tabular-nums">
                            {u.due.totalDue} jatuh tempo
                          </span>
                          <div className="text-[11px] font-medium text-error">
                            {formatRelativeDue(u.due.oldestDueAt, nowTick)}
                          </div>
                        </div>
                      ) : u.due.nextDueAt ? (
                        <div className="space-y-0.5">
                          <span className="badge badge-soft badge-success badge-xs font-semibold">
                            Aman
                          </span>
                          <div className="text-[11px] text-base-content/60">
                            {formatRelativeDue(u.due.nextDueAt, nowTick)}
                          </div>
                        </div>
                      ) : (
                        <span className="text-[11px] text-base-content/55">Belum mulai</span>
                      )}
                    </td>
                    <td className="text-base-content/60 text-xs font-mono tabular-nums">
                      {u.last_login_at ? new Date(u.last_login_at).toLocaleDateString('id-ID') : '-'}
                    </td>
                    <td>
                      <Link
                        to={`/admin/users/${u.id}`}
                        className="text-primary font-medium text-xs hover:underline whitespace-nowrap"
                      >
                        Detail →
                      </Link>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between gap-2 text-xs text-base-content/60">
          <span className="font-mono tabular-nums">
            Halaman {safePage} / {totalPages}
          </span>
          <div className="join">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="join-item btn btn-xs sm:btn-sm btn-outline border-base-300 bg-base-100"
            >
              ‹ Sebelumnya
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="join-item btn btn-xs sm:btn-sm btn-outline border-base-300 bg-base-100"
            >
              Berikutnya ›
            </button>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(pendingRole)}
        title="Ubah Peran Pengguna?"
        description={`Yakin ingin mengubah peran ${pendingRole?.user.display_name || pendingRole?.user.email || ''} menjadi ${pendingRole?.nextRole === 'admin' ? 'Admin' : 'Pengguna'}?`}
        confirmLabel="Simpan Peran"
        cancelLabel="Tutup"
        onCancel={() => setPendingRole(null)}
        onConfirm={() => void confirmRoleChange()}
      />
    </div>
  )
}
