import { useEffect, useRef, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { motion } from 'motion/react'
import { ImageCropModal } from '../components/ImageCropModal'
import {
  ALL_LEARNING_MODULES,
  formatLearningLevel,
  formatModuleLabel,
  type LearningLevel,
  type LearningModule,
} from '../lib/learningPreferences'
import { resolveAvatarUrl, resolveDisplayName, useAuth } from '../store/useAuth'
import { showToast } from '../store/useToast'

interface ProfileProps {
  onDeleteAccount: () => void
  onLogout: () => void
}

const AVATAR_PRESET_SEEDS = ['Sakura', 'Fuji', 'Kitsune', 'Neko', 'Daruma', 'Samurai']

export default function Profile({ onDeleteAccount, onLogout }: ProfileProps) {
  const user = useAuth((s) => s.user)
  const role = useAuth((s) => s.role)
  const profile = useAuth((s) => s.profile)
  const updateProfile = useAuth((s) => s.updateProfile)
  const saveLearningPreferences = useAuth((s) => s.saveLearningPreferences)

  const [editModalOpen, setEditModalOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [draftName, setDraftName] = useState('')
  const [draftAvatar, setDraftAvatar] = useState('')
  const [prefModalOpen, setPrefModalOpen] = useState(false)
  const [savingPref, setSavingPref] = useState(false)
  const [draftTeacher, setDraftTeacher] = useState('')
  const [draftLevel, setDraftLevel] = useState<LearningLevel>('beginner')
  const [draftModules, setDraftModules] = useState<LearningModule[]>(ALL_LEARNING_MODULES)
  const [pendingAvatarFile, setPendingAvatarFile] = useState<File | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const isCroppingAvatar = pendingAvatarFile !== null

  useEffect(() => {
    if ((!editModalOpen && !prefModalOpen) || isCroppingAvatar) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (editModalOpen && !saving) {
          setPendingAvatarFile(null)
          setEditModalOpen(false)
        }
        if (prefModalOpen && !savingPref) setPrefModalOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [editModalOpen, saving, prefModalOpen, savingPref, isCroppingAvatar])

  if (!user) return <Navigate to="/" replace />

  const fullName = resolveDisplayName(user, profile, 'Pelajar')
  const email = user.email || '-'
  const avatarUrl = resolveAvatarUrl(user, profile, 'User')
  const providerRaw = (user.app_metadata?.provider as string | undefined) || 'email'
  const providerLabel = providerRaw.charAt(0).toUpperCase() + providerRaw.slice(1)
  const joinedAt = user.created_at
    ? new Date(user.created_at).toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : '-'

  const openEditor = () => {
    setPendingAvatarFile(null)
    setDraftName(fullName)
    setDraftAvatar(avatarUrl)
    setEditModalOpen(true)
  }

  const closeEditor = () => {
    if (saving) return
    setPendingAvatarFile(null)
    setEditModalOpen(false)
  }

  const openPrefEditor = () => {
    setDraftTeacher(profile?.teacherName ?? '')
    setDraftLevel(profile?.learningLevel ?? 'beginner')
    setDraftModules(profile?.enabledModules ?? ALL_LEARNING_MODULES)
    setPrefModalOpen(true)
  }

  const toggleDraftModule = (mod: LearningModule) => {
    setDraftModules((prev) => {
      if (prev.includes(mod)) {
        if (prev.length <= 1) {
          showToast('Minimal 1 modul belajar harus aktif.', 'error')
          return prev
        }
        return prev.filter((m) => m !== mod)
      }
      return [...prev, mod]
    })
  }

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault()
    if (draftModules.length === 0) {
      showToast('Pilih minimal 1 modul belajar.', 'error')
      return
    }
    setSavingPref(true)
    const err = await saveLearningPreferences({
      teacherName: draftTeacher.trim(),
      learningLevel: draftLevel,
      enabledModules: draftModules,
      onboardingCompleted: true,
    })
    setSavingPref(false)
    if (err) {
      showToast(err, 'error')
      return
    }
    showToast('Preferensi belajar berhasil diperbarui.', 'success')
    setPrefModalOpen(false)
  }

  const handleAvatarFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (file.size > 15 * 1024 * 1024) {
      showToast('Ukuran gambar maksimal 15 MB.', 'error')
      return
    }
    setPendingAvatarFile(file)
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!draftName.trim()) {
      showToast('Nama lengkap tidak boleh kosong.', 'error')
      return
    }
    setSaving(true)
    const err = await updateProfile({
      fullName: draftName.trim(),
      avatarUrl: draftAvatar.trim(),
    })
    setSaving(false)
    if (err) {
      showToast(err, 'error')
      return
    }
    setEditModalOpen(false)
    showToast('Profil berhasil diperbarui.', 'success')
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="max-w-lg sm:max-w-2xl w-full mx-auto"
    >
      <h1 className="text-lg sm:text-2xl font-bold mt-0 mb-3 sm:mb-5">Profil Pengguna</h1>

      {/* Account Header Card */}
      <div className="w-full bg-panel border border-line rounded-xl p-3 sm:p-6 mb-3 sm:mb-5">
        <div className="flex items-center gap-3 sm:gap-4">
          <motion.button
            type="button"
            onClick={openEditor}
            title="Ubah avatar & nama"
            aria-label="Ubah avatar & nama"
            whileTap={{ scale: 0.94 }}
            whileHover={{ scale: 1.05 }}
            initial={{ scale: 0.85, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 360, damping: 22 }}
            className="relative group w-12 h-12 sm:w-[72px] sm:h-[72px] shrink-0 cursor-pointer"
          >
            <span className="block w-full h-full rounded-full overflow-hidden ring-2 ring-line group-hover:ring-accent transition-all">
              <img alt={fullName} referrerPolicy="no-referrer" className="w-full h-full object-cover" src={avatarUrl} />
            </span>
            {/* Badge edit di luar lingkaran agar selalu terlihat (juga di layar sentuh) */}
            <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-accent text-white flex items-center justify-center shadow-md ring-2 ring-panel">
              <svg className="w-2.5 h-2.5 sm:w-3 sm:h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
              </svg>
            </span>
          </motion.button>

          <div className="min-w-0 flex-1">
            <h2 className="m-0 sm:mb-1 text-sm sm:text-xl font-bold truncate">{fullName}</h2>
            <div className="text-muted text-xs sm:text-sm mb-1.5 sm:mb-2 truncate">{email}</div>
            <div className="flex gap-1.5 sm:gap-2 flex-wrap">
              <span className="badge badge-soft badge-info badge-xs sm:badge-sm font-medium">
                Peran: {role === 'admin' ? 'Admin' : 'Pengguna'}
              </span>
              <span className="badge badge-soft badge-success badge-xs sm:badge-sm font-semibold">
                Status: Aktif
              </span>
            </div>
          </div>

          {/* Three-dots menu: Edit Profil, Keluar & Hapus Akun */}
          <div className="dropdown dropdown-end shrink-0">
            <div
              tabIndex={0}
              role="button"
              aria-label="Opsi akun"
              title="Opsi akun"
              className="btn btn-ghost btn-sm btn-circle text-muted hover:text-ink"
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
                <circle cx="12" cy="5" r="1.75" />
                <circle cx="12" cy="12" r="1.75" />
                <circle cx="12" cy="19" r="1.75" />
              </svg>
            </div>
            <ul
              tabIndex={0}
              className="dropdown-content menu bg-panel border border-line rounded-xl z-20 w-44 p-1.5 shadow-lg mt-1 text-xs sm:text-sm"
            >
              <li>
                <button
                  type="button"
                  onClick={() => {
                    ;(document.activeElement as HTMLElement | null)?.blur()
                    openEditor()
                  }}
                  className="flex items-center gap-2 font-semibold text-ink hover:bg-pill rounded-lg"
                >
                  <svg className="w-4 h-4 shrink-0 text-accent" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 20h9" />
                    <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                  </svg>
                  <span>Edit Profil</span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => {
                    ;(document.activeElement as HTMLElement | null)?.blur()
                    onLogout()
                  }}
                  className="flex items-center gap-2 font-semibold text-ink hover:bg-pill rounded-lg"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="size-4 shrink-0 text-muted">
                    <path fillRule="evenodd" d="M16.5 3.75a1.5 1.5 0 0 1 1.5 1.5v13.5a1.5 1.5 0 0 1-1.5 1.5h-6a1.5 1.5 0 0 1-1.5-1.5V15a.75.75 0 0 0-1.5 0v3.75a3 3 0 0 0 3 3h6a3 3 0 0 0 3-3V5.25a3 3 0 0 0-3-3h-6a3 3 0 0 0-3 3V9A.75.75 0 1 0 9 9V5.25a1.5 1.5 0 0 1 1.5-1.5h6ZM5.78 8.47a.75.75 0 0 0-1.06 0l-3 3a.75.75 0 0 0 0 1.06l3 3a.75.75 0 0 0 1.06-1.06l-1.72-1.72H15a.75.75 0 0 0 0-1.5H4.06l1.72-1.72a.75.75 0 0 0 0-1.06Z" clipRule="evenodd" />
                  </svg>
                  <span>Keluar</span>
                </button>
              </li>
              <div className="my-1 border-t border-line/70" />
              <li>
                <button
                  type="button"
                  onClick={() => {
                    ;(document.activeElement as HTMLElement | null)?.blur()
                    onDeleteAccount()
                  }}
                  className="flex items-center gap-2 font-semibold text-error hover:bg-error/10 rounded-lg"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="3 6 5 6 21 6" />
                    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                    <path d="M10 11v6M14 11v6" />
                    <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                  </svg>
                  <span>Hapus Akun</span>
                </button>
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* Preferensi Belajar */}
      <div className="w-full bg-panel border border-line rounded-xl p-3 sm:p-6">
        <div className="flex items-center justify-between gap-2 mb-2 sm:mb-4">
          <h3 className="m-0 text-xs sm:text-base font-semibold">Preferensi Belajar</h3>
          <button
            type="button"
            onClick={openPrefEditor}
            aria-label="Atur Preferensi Belajar"
            title="Atur Preferensi Belajar"
            className="w-8 h-8 rounded-xl bg-pill/80 hover:bg-pill border border-line text-ink flex items-center justify-center cursor-pointer transition-colors shrink-0"
          >
            <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
              <circle cx="12" cy="5" r="1.75" />
              <circle cx="12" cy="12" r="1.75" />
              <circle cx="12" cy="19" r="1.75" />
            </svg>
          </button>
        </div>
        <dl className="m-0 divide-y divide-line text-xs sm:text-sm">
          <div className="py-1.5 sm:py-3 flex justify-between gap-3 sm:gap-4 flex-wrap">
            <dt className="text-muted">Nama Guru / Sensei</dt>
            <dd className="m-0 font-medium text-ink text-right">
              {profile?.teacherName || <span className="text-muted italic">Belum diisi</span>}
            </dd>
          </div>
          <div className="py-1.5 sm:py-3 flex justify-between gap-3 sm:gap-4 flex-wrap">
            <dt className="text-muted">Level Saat Ini</dt>
            <dd className="m-0 font-medium text-ink text-right">
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-accent/10 border border-accent/25 text-[11px] font-semibold text-accent">
                {formatLearningLevel(profile?.learningLevel ?? 'beginner')}
              </span>
            </dd>
          </div>
          <div className="pt-1.5 sm:pt-3 flex justify-between items-start gap-3 sm:gap-4 flex-wrap">
            <dt className="text-muted">Modul Latihan Aktif</dt>
            <dd className="m-0 flex flex-wrap justify-end gap-1.5">
              {(profile?.enabledModules ?? ALL_LEARNING_MODULES).map((mod) => (
                <span
                  key={mod}
                  className="inline-flex items-center px-2 py-0.5 rounded-full bg-pill border border-line text-[11px] font-semibold text-ink"
                >
                  {formatModuleLabel(mod)}
                </span>
              ))}
            </dd>
          </div>
        </dl>
      </div>

      {/* Account Identity Details */}
      <div className="w-full bg-panel border border-line rounded-xl p-3 sm:p-6">
        <h3 className="m-0 mb-2 sm:mb-4 text-xs sm:text-base font-semibold">Data Identitas Akun</h3>
        <dl className="m-0 divide-y divide-line text-xs sm:text-sm">
          <div className="py-1.5 sm:py-3 flex justify-between gap-3 sm:gap-4 flex-wrap">
            <dt className="text-muted">Nama Lengkap</dt>
            <dd className="m-0 font-medium text-ink text-right">{fullName}</dd>
          </div>
          <div className="py-1.5 sm:py-3 flex justify-between gap-3 sm:gap-4 flex-wrap">
            <dt className="text-muted">Email</dt>
            <dd className="m-0 font-medium text-ink text-right break-all">{email}</dd>
          </div>
          <div className="py-1.5 sm:py-3 flex justify-between gap-3 sm:gap-4 flex-wrap">
            <dt className="text-muted">Peran Akun</dt>
            <dd className="m-0 font-medium text-ink text-right">
              {role === 'admin' ? 'Admin' : 'Pengguna'}
            </dd>
          </div>
          <div className="py-1.5 sm:py-3 flex justify-between gap-3 sm:gap-4 flex-wrap">
            <dt className="text-muted">Metode Masuk</dt>
            <dd className="m-0 font-medium text-ink text-right">{providerLabel}</dd>
          </div>
          <div className="py-1.5 sm:py-3 flex justify-between gap-3 sm:gap-4 flex-wrap">
            <dt className="text-muted">Bergabung Sejak</dt>
            <dd className="m-0 font-medium text-ink text-right">{joinedAt}</dd>
          </div>
          <div className="pt-1.5 sm:pt-3 flex justify-between gap-3 sm:gap-4 flex-wrap">
            <dt className="text-muted">ID Pengguna</dt>
            <dd className="m-0 font-mono text-[10px] sm:text-xs text-muted text-right break-all">{user.id}</dd>
          </div>
        </dl>
      </div>

      {/* Modal Edit Nama & Avatar (disembunyikan sementara saat modal crop foto aktif agar tampil bergantian) */}
      <dialog id="edit_profile_modal" className={`modal ${editModalOpen && !isCroppingAvatar ? 'modal-open' : ''}`}>
        <div className="modal-box bg-panel border border-line text-ink max-w-md p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-line pb-2.5">
            <h3 className="font-bold text-base text-ink m-0">Edit Profil</h3>
            <button
              type="button"
              onClick={closeEditor}
              aria-label="Tutup"
              className="btn btn-xs btn-ghost btn-circle text-muted hover:text-ink"
            >
              ✕
            </button>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-4">
            {/* Avatar Picker */}
            <div className="flex items-center gap-3.5">
              <div className="w-14 h-14 rounded-full overflow-hidden ring-2 ring-accent/40 shrink-0 bg-bg">
                <img src={draftAvatar || avatarUrl} alt="Preview avatar" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
              </div>
              <div className="flex-1 min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="btn btn-xs bg-pill hover:bg-pill-on border border-line text-ink rounded-lg font-semibold"
                  >
                    Upload Foto
                  </button>
                  <span className="text-[11px] text-muted">atau pilih preset:</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {AVATAR_PRESET_SEEDS.map((seed) => {
                    const presetUrl = `https://api.dicebear.com/7.x/fun-emoji/svg?seed=${encodeURIComponent(seed)}`
                    const active = draftAvatar === presetUrl
                    return (
                      <button
                        key={seed}
                        type="button"
                        onClick={() => setDraftAvatar(presetUrl)}
                        title={`Avatar ${seed}`}
                        className={`w-7 h-7 rounded-full overflow-hidden border-2 cursor-pointer transition-transform ${
                          active ? 'border-accent scale-110' : 'border-line hover:border-accent/60'
                        }`}
                      >
                        <img src={presetUrl} alt={seed} className="w-full h-full object-cover" />
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>

            {/* Display Name Input */}
            <label className="form-control block">
              <span className="text-xs font-semibold text-muted block mb-1">Nama Lengkap</span>
              <input
                type="text"
                required
                maxLength={60}
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                placeholder="Masukkan nama tampilan..."
                className="input input-bordered input-sm bg-bg border-line w-full"
              />
            </label>

            <div className="modal-action border-t border-line pt-3 mt-0 flex justify-end gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={closeEditor}
                className="btn btn-sm btn-ghost border border-line text-muted hover:text-ink rounded-full px-4"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="btn btn-sm bg-accent hover:opacity-90 text-white border-0 rounded-full px-5 font-semibold"
              >
                {saving ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </form>
        </div>
        <form
          method="dialog"
          className="modal-backdrop"
          onClick={closeEditor}
        >
          <button type="button">close</button>
        </form>
      </dialog>

      {/* Modal Preferensi Belajar */}
      <dialog className={`modal ${prefModalOpen ? 'modal-open' : ''}`}>
        <div className="modal-box bg-panel border border-line text-ink rounded-2xl max-w-md w-full p-5 sm:p-6">
          <h3 className="m-0 text-base sm:text-lg font-bold">Atur Preferensi Belajar</h3>
          <p className="text-xs text-muted mt-1 mb-4">
            Sesuaikan level, nama guru, dan modul latihan yang tampil di Portal, Navbar, dan Dasbor.
          </p>

          <form onSubmit={handleSavePreferences} className="space-y-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-muted">Nama Guru / Sensei (opsional)</span>
              <input
                type="text"
                maxLength={80}
                value={draftTeacher}
                onChange={(e) => setDraftTeacher(e.target.value)}
                placeholder="Contoh: Tanaka Sensei / Bu Rina"
                className="input input-bordered input-sm bg-bg border-line w-full"
              />
            </label>

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-muted block">Level Belajar Saat Ini</span>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { value: 'beginner', label: 'Pemula (Kana)' },
                    { value: 'n5', label: 'JLPT N5' },
                    { value: 'n4', label: 'JLPT N4' },
                    { value: 'jft', label: 'JFT-Basic' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setDraftLevel(opt.value)}
                    className={`px-3 py-2 rounded-xl border text-xs font-semibold text-left cursor-pointer transition-colors ${
                      draftLevel === opt.value
                        ? 'bg-accent/15 border-accent text-accent'
                        : 'bg-bg border-line text-ink hover:bg-pill'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-muted block">Modul Latihan Aktif</span>
              <div className="grid grid-cols-2 gap-2">
                {ALL_LEARNING_MODULES.map((mod) => {
                  const active = draftModules.includes(mod)
                  return (
                    <button
                      key={mod}
                      type="button"
                      onClick={() => toggleDraftModule(mod)}
                      className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-between cursor-pointer transition-colors ${
                        active
                          ? 'bg-ok/15 border-ok text-ok'
                          : 'bg-bg border-line text-muted hover:text-ink'
                      }`}
                    >
                      <span>{formatModuleLabel(mod)}</span>
                      <span>{active ? '✓' : '+'}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="modal-action border-t border-line pt-3 mt-0 flex justify-end gap-2">
              <button
                type="button"
                disabled={savingPref}
                onClick={() => setPrefModalOpen(false)}
                className="btn btn-sm btn-ghost border border-line text-muted hover:text-ink rounded-full px-4"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingPref}
                className="btn btn-sm bg-accent hover:opacity-90 text-white border-0 rounded-full px-5 font-semibold"
              >
                {savingPref ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </form>
        </div>
        <form
          method="dialog"
          className="modal-backdrop"
          onClick={() => {
            if (!savingPref) setPrefModalOpen(false)
          }}
        >
          <button type="button">close</button>
        </form>
      </dialog>

      <ImageCropModal
        file={pendingAvatarFile}
        title="Atur Foto Profil"
        cropShape="round"
        outputSize={256}
        allowPassthrough={false}
        onCancel={() => setPendingAvatarFile(null)}
        onConfirm={(res) => {
          setDraftAvatar(res.dataUrl)
          setPendingAvatarFile(null)
        }}
      />
    </motion.div>
  )
}
