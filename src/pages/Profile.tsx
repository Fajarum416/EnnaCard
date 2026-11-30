import { useRef, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../store/useAuth'
import { showToast } from '../store/useToast'

interface ProfileProps {
  onDeleteAccount: () => void
  onLogout: () => void
}

const AVATAR_PRESET_SEEDS = ['Sakura', 'Fuji', 'Kitsune', 'Neko', 'Daruma', 'Samurai']

function resizeImageToAvatarDataUrl(file: File, size: number = 192): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Gagal membaca file gambar'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('File bukan gambar yang valid'))
      img.onload = () => {
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          reject(new Error('Canvas tidak tersedia'))
          return
        }
        const minSide = Math.min(img.width, img.height)
        const sx = (img.width - minSide) / 2
        const sy = (img.height - minSide) / 2
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size)
        const webp = canvas.toDataURL('image/webp', 0.82)
        if (webp.startsWith('data:image/webp')) {
          resolve(webp)
        } else {
          resolve(canvas.toDataURL('image/jpeg', 0.82))
        }
      }
      img.src = String(reader.result ?? '')
    }
    reader.readAsDataURL(file)
  })
}

export default function Profile({ onDeleteAccount, onLogout }: ProfileProps) {
  const user = useAuth((s) => s.user)
  const role = useAuth((s) => s.role)
  const updateProfile = useAuth((s) => s.updateProfile)

  const [editModalOpen, setEditModalOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [draftName, setDraftName] = useState('')
  const [draftAvatar, setDraftAvatar] = useState('')
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  if (!user) return <Navigate to="/" replace />

  const fullName = user.user_metadata?.full_name || 'Pelajar'
  const email = user.email || '-'
  const avatarUrl =
    user.user_metadata?.avatar_url ||
    user.user_metadata?.picture ||
    `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(user.email ?? 'User')}`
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
    setDraftName(fullName)
    setDraftAvatar(avatarUrl)
    setEditModalOpen(true)
  }

  const handleAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (file.size > 5 * 1024 * 1024) {
      showToast('Ukuran gambar maksimal 5 MB.', 'error')
      return
    }
    try {
      const dataUrl = await resizeImageToAvatarDataUrl(file, 192)
      setDraftAvatar(dataUrl)
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal memproses gambar.', 'error')
    }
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
    <div className="max-w-lg sm:max-w-2xl w-full mx-auto">
      <h1 className="text-lg sm:text-2xl font-bold mt-0 mb-3 sm:mb-5">Profil Pengguna</h1>

      {/* Account Header Card */}
      <div className="w-full bg-panel border border-line rounded-xl p-3 sm:p-6 mb-3 sm:mb-5">
        <div className="flex items-center gap-3 sm:gap-4">
          <button
            type="button"
            onClick={openEditor}
            title="Ubah avatar & nama"
            className="relative group w-11 h-11 sm:w-16 sm:h-16 rounded-full overflow-hidden ring-2 ring-line shrink-0 cursor-pointer"
          >
            <img alt={fullName} className="w-full h-full object-cover" src={avatarUrl} />
            <span className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-[10px] sm:text-xs font-bold text-white">
              Ubah
            </span>
          </button>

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

      {/* Modal Edit Nama & Avatar */}
      <dialog id="edit_profile_modal" className={`modal ${editModalOpen ? 'modal-open' : ''}`}>
        <div className="modal-box bg-panel border border-line text-ink max-w-md p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-line pb-2.5">
            <h3 className="font-bold text-base text-ink m-0">Edit Profil</h3>
            <button
              type="button"
              onClick={() => !saving && setEditModalOpen(false)}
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
                <img src={draftAvatar || avatarUrl} alt="Preview avatar" className="w-full h-full object-cover" />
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
                onClick={() => setEditModalOpen(false)}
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
          onClick={() => {
            if (!saving) setEditModalOpen(false)
          }}
        >
          <button>close</button>
        </form>
      </dialog>
    </div>
  )
}
