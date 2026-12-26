import { useRef, useState } from 'react'
import { motion } from 'motion/react'
import { ImageCropModal } from '../components/ImageCropModal'
import { Logo } from '../components/Logo'
import {
  ALL_LEARNING_MODULES,
  type LearningLevel,
  type LearningModule,
} from '../lib/learningPreferences'
import { resolveAvatarUrl, resolveDisplayName, useAuth } from '../store/useAuth'
import { showToast } from '../store/useToast'

const LEVEL_OPTIONS: Array<{ value: LearningLevel; title: string; desc: string }> = [
  { value: 'beginner', title: 'Pemula (Dari Nol)', desc: 'Baru mulai mengenal huruf & dasar bahasa Jepang' },
  { value: 'n5', title: 'JLPT N5 (Dasar)', desc: 'Sudah kenal huruf dasar dan mulai hafalan N5' },
  { value: 'n4', title: 'JLPT N4 (Menengah Awal)', desc: 'Fokus materi lanjutan N4 & memperbanyak kanji' },
  { value: 'jft', title: 'JFT / Persiapan Kerja', desc: 'Persiapan ujian kerja ke Jepang & penguasaan kanji' },
]

const MODULE_OPTIONS: Array<{
  key: LearningModule
  title: string
  jp: string
  desc: string
  accentClass: string
}> = [
  { key: 'hiragana', title: 'Hiragana', jp: 'あ', desc: 'Aksara dasar bahasa Jepang', accentClass: 'bg-ok/15 text-ok' },
  { key: 'katakana', title: 'Katakana', jp: 'ア', desc: 'Kata serapan & nama asing', accentClass: 'bg-accent/15 text-accent' },
  { key: 'vocab', title: 'Kosakata', jp: '語', desc: 'Kata harian N5 & N4 + audio', accentClass: 'bg-[#e6a23c]/15 text-[#e6a23c]' },
  { key: 'kanji', title: 'Kanji', jp: '漢', desc: 'Arti, bacaan & kuis 3 tahap', accentClass: 'bg-secondary/15 text-secondary' },
]

export default function OnboardingPage() {
  const user = useAuth((s) => s.user)
  const profile = useAuth((s) => s.profile)
  const saveLearningPreferences = useAuth((s) => s.saveLearningPreferences)

  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [displayName, setDisplayName] = useState(() => resolveDisplayName(user, profile, ''))
  const [avatarPreview, setAvatarPreview] = useState(() => resolveAvatarUrl(user, profile, 'User'))
  const [customAvatarUrl, setCustomAvatarUrl] = useState<string | undefined>(undefined)
  const [teacherName, setTeacherName] = useState(() => profile?.teacherName ?? '')
  const [learningLevel, setLearningLevel] = useState<LearningLevel>(() => profile?.learningLevel ?? 'beginner')
  const [enabledModules, setEnabledModules] = useState<LearningModule[]>(() =>
    profile?.enabledModules?.length ? profile.enabledModules : [...ALL_LEARNING_MODULES],
  )
  const [saving, setSaving] = useState(false)
  const [pendingAvatarFile, setPendingAvatarFile] = useState<File | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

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

  const toggleModule = (mod: LearningModule) => {
    setEnabledModules((prev) => {
      if (prev.includes(mod)) {
        if (prev.length <= 1) {
          showToast('Minimal 1 modul harus tetap aktif.', 'warning')
          return prev
        }
        return prev.filter((m) => m !== mod)
      }
      return ALL_LEARNING_MODULES.filter((m) => m === mod || prev.includes(m))
    })
  }

  const applyPreset = (preset: 'all' | 'no_kana' | 'kanji_only') => {
    if (preset === 'all') setEnabledModules([...ALL_LEARNING_MODULES])
    else if (preset === 'no_kana') setEnabledModules(['vocab', 'kanji'])
    else setEnabledModules(['kanji'])
  }

  const handleFinish = async () => {
    if (saving) return
    setSaving(true)
    const err = await saveLearningPreferences({
      displayName: displayName.trim() || undefined,
      avatarUrl: customAvatarUrl,
      teacherName: teacherName.trim(),
      learningLevel,
      enabledModules,
      onboardingCompleted: true,
    })
    setSaving(false)
    if (err) {
      showToast(`Gagal menyimpan preferensi: ${err}`, 'error')
    } else {
      showToast('Profil belajar siap! Selamat belajar.', 'success')
    }
  }

  return (
    <div className="relative z-10 min-h-screen flex flex-col justify-center px-4 py-6 sm:px-6">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="w-full max-w-lg mx-auto bg-panel border border-line rounded-2xl p-5 sm:p-6 shadow-lg space-y-5"
      >
        <div className="flex items-center justify-between gap-3 border-b border-line pb-3.5">
          <Logo className="h-7 w-auto block" />
          <span className="text-xs font-bold text-accent bg-accent/15 px-2.5 py-1 rounded-full">
            Langkah {step} dari 3
          </span>
        </div>

        {/* Stepper Bar */}
        <div className="grid grid-cols-3 gap-1.5">
          {[1, 2, 3].map((idx) => (
            <div key={idx} className="h-1.5 rounded-full bg-pill overflow-hidden">
              <motion.div
                className="h-full w-full rounded-full bg-accent origin-left"
                initial={false}
                animate={{ scaleX: idx <= step ? 1 : 0 }}
                transition={{ type: 'spring', stiffness: 260, damping: 28 }}
              />
            </div>
          ))}
        </div>

        <motion.div
          key={step}
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ type: 'spring', stiffness: 320, damping: 30 }}
        >
        {step === 1 && (
          <div className="space-y-4">
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold text-ink m-0">
                Kenalan Dulu Yuk!
              </h1>
              <p className="text-xs sm:text-sm text-muted mt-1 mb-0">
                Isi nama panggilanmu dan nama guru pendamping (jika ada).
              </p>
            </div>

            <div className="flex items-center gap-3.5 sm:gap-4">
              <div className="shrink-0 flex flex-col items-center gap-1">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  whileHover={{ scale: 1.04 }}
                  initial={{ scale: 0.85, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 360, damping: 22 }}
                  onClick={() => fileInputRef.current?.click()}
                  title="Upload foto profil"
                  aria-label="Upload foto profil"
                  className="relative group w-[72px] h-[72px] sm:w-20 sm:h-20 cursor-pointer"
                >
                  <span className="block w-full h-full rounded-full overflow-hidden ring-2 ring-line group-hover:ring-accent bg-pill transition-all">
                    <img
                      alt="Foto profil"
                      className="w-full h-full object-cover"
                      src={avatarPreview}
                    />
                  </span>
                  {/* Badge edit diletakkan di luar lingkaran (tidak terpotong overflow-hidden) */}
                  <span className="absolute -bottom-0.5 -right-0.5 w-7 h-7 rounded-full bg-accent text-white flex items-center justify-center shadow-md ring-2 ring-panel">
                    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                      <circle cx="12" cy="13" r="4" />
                    </svg>
                  </span>
                </motion.button>
                <span className="text-[10px] font-medium text-muted">Foto Profil</span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarFile}
                  className="hidden"
                />
              </div>

              <label className="block flex-1 min-w-0 space-y-1">
                <span className="text-xs font-semibold text-ink block">Nama Panggilan / Siswa</span>
                <input
                  type="text"
                  maxLength={60}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Nama lengkap atau panggilanmu..."
                  className="input input-bordered input-sm sm:input-md bg-bg border-line w-full"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-ink block">
                Nama Guru / Sensei <span className="text-muted font-normal">(opsional jika belajar mandiri)</span>
              </span>
              <input
                type="text"
                maxLength={80}
                value={teacherName}
                onChange={(e) => setTeacherName(e.target.value)}
                placeholder="Mis. Sensei Tanaka / LPK Sakura / Mandiri"
                className="input input-bordered input-sm sm:input-md bg-bg border-line w-full"
              />
            </label>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="btn btn-sm sm:btn-md bg-accent hover:opacity-90 text-white border-0 rounded-xl px-6 font-bold cursor-pointer"
              >
                Lanjut →
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold text-ink m-0">
                Sekarang di Level Mana?
              </h1>
              <p className="text-xs sm:text-sm text-muted mt-1 mb-0">
                Kami akan menyesuaikan rekomendasi bab awal &amp; tab materi sesuai levelmu.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {LEVEL_OPTIONS.map((opt, i) => {
                const active = learningLevel === opt.value
                return (
                  <motion.button
                    key={opt.value}
                    type="button"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.05 * i, type: 'spring', stiffness: 320, damping: 26 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => {
                      setLearningLevel(opt.value)
                      if (opt.value === 'beginner') {
                        setEnabledModules([...ALL_LEARNING_MODULES])
                      }
                    }}
                    className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                      active
                        ? 'bg-accent/10 border-accent ring-1 ring-accent/30'
                        : 'bg-bg/60 border-line hover:border-accent/40'
                    }`}
                  >
                    <div className="text-sm font-bold text-ink">{opt.title}</div>
                    <div className="text-[11px] text-muted mt-0.5 leading-snug">{opt.desc}</div>
                  </motion.button>
                )
              })}
            </div>

            <div className="flex items-center justify-between gap-2 pt-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="btn btn-sm sm:btn-md btn-ghost border border-line text-ink rounded-xl px-4 font-semibold cursor-pointer"
              >
                ← Kembali
              </button>
              <button
                type="button"
                onClick={() => setStep(3)}
                className="btn btn-sm sm:btn-md bg-accent hover:opacity-90 text-white border-0 rounded-xl px-6 font-bold cursor-pointer"
              >
                Lanjut →
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold text-ink m-0">
                Sudah Paham Sampai Mana?
              </h1>
              <p className="text-xs sm:text-sm text-muted mt-1 mb-0">
                Pilih modul yang ingin ditampilkan di Portal, Menu, &amp; Dashboardmu.
              </p>
            </div>

            {/* Preset Cepat */}
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => applyPreset('all')}
                className="px-2.5 py-1 rounded-lg bg-pill hover:bg-pill-on border border-line text-[11px] font-semibold text-ink cursor-pointer"
              >
                Belum lancar Kana (Semua modul)
              </button>
              <button
                type="button"
                onClick={() => applyPreset('no_kana')}
                className="px-2.5 py-1 rounded-lg bg-pill hover:bg-pill-on border border-line text-[11px] font-semibold text-ink cursor-pointer"
              >
                Sudah paham Kana (Kosakata &amp; Kanji)
              </button>
              <button
                type="button"
                onClick={() => applyPreset('kanji_only')}
                className="px-2.5 py-1 rounded-lg bg-pill hover:bg-pill-on border border-line text-[11px] font-semibold text-ink cursor-pointer"
              >
                Fokus Kanji saja
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {MODULE_OPTIONS.map((mod, i) => {
                const checked = enabledModules.includes(mod.key)
                return (
                  <motion.button
                    key={mod.key}
                    type="button"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: checked ? 1 : 0.65, y: 0 }}
                    transition={{ delay: 0.05 * i, type: 'spring', stiffness: 320, damping: 26 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => toggleModule(mod.key)}
                    aria-pressed={checked}
                    className={`flex items-center gap-3 p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      checked
                        ? 'bg-accent/10 border-accent'
                        : 'bg-bg/50 border-line opacity-65 hover:opacity-100'
                    }`}
                  >
                    <span className={`w-9 h-9 rounded-lg jp text-lg font-medium flex items-center justify-center shrink-0 ${mod.accentClass}`}>
                      {mod.jp}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs sm:text-sm font-bold text-ink">{mod.title}</div>
                      <div className="text-[11px] text-muted truncate">{mod.desc}</div>
                    </div>
                    <span
                      className={`w-5 h-5 rounded-md border flex items-center justify-center text-xs font-bold shrink-0 ${
                        checked ? 'bg-accent border-accent text-white' : 'border-line bg-panel text-transparent'
                      }`}
                    >
                      ✓
                    </span>
                  </motion.button>
                )
              })}
            </div>

            <p className="text-[11px] text-muted m-0">
              Kamu selalu bisa mengubah modul aktif, level, dan nama guru kapan saja di halaman Profil.
            </p>

            <div className="flex items-center justify-between gap-2 pt-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => setStep(2)}
                className="btn btn-sm sm:btn-md btn-ghost border border-line text-ink rounded-xl px-4 font-semibold cursor-pointer"
              >
                ← Kembali
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleFinish()}
                className="btn btn-sm sm:btn-md bg-accent hover:opacity-90 text-white border-0 rounded-xl px-6 font-bold cursor-pointer"
              >
                {saving ? 'Menyimpan...' : 'Simpan & Mulai Belajar'}
              </button>
            </div>
          </div>
        )}
        </motion.div>
      </motion.div>

      <ImageCropModal
        file={pendingAvatarFile}
        title="Atur Foto Profil"
        cropShape="round"
        outputSize={256}
        allowPassthrough={false}
        onCancel={() => setPendingAvatarFile(null)}
        onConfirm={(res) => {
          setAvatarPreview(res.dataUrl)
          setCustomAvatarUrl(res.dataUrl)
          setPendingAvatarFile(null)
        }}
      />
    </div>
  )
}
