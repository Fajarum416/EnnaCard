import { useRef, useState } from 'react'
import { motion } from 'motion/react'
import { ArrowLeft, ArrowRight, Camera, Check } from 'lucide-react'
import { ImageCropModal } from '../components/ImageCropModal'
import { Logo } from '../components/Logo'
import { AvatarDisplay } from '../components/ui/Primitives'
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
}> = [
  { key: 'hiragana', title: 'Hiragana', jp: 'あ', desc: 'Aksara dasar bahasa Jepang' },
  { key: 'katakana', title: 'Katakana', jp: 'ア', desc: 'Kata serapan & nama asing' },
  { key: 'vocab', title: 'Kosakata', jp: '語', desc: 'Kata harian N5 & N4 + audio' },
  { key: 'kanji', title: 'Kanji', jp: '漢', desc: 'Arti, bacaan & kuis 3 tahap' },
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

  const handleNextFromStep1 = () => {
    if (!displayName.trim()) {
      showToast('Isi nama panggilan terlebih dahulu.', 'warning')
      return
    }
    setStep(2)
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
    <div className="min-h-screen flex flex-col bg-base-200 text-base-content">
      {/* External Top Header */}
      <header className="w-full">
        <div className="navbar min-h-0 h-12 max-w-2xl w-full mx-auto px-3.5 pt-safe">
          <div className="navbar-start">
            <Logo className="h-7 sm:h-8 w-auto block select-none" />
          </div>
          <div className="navbar-end">
            <span className="font-mono tabular-nums text-[11px] text-base-content/60">
              Langkah {step} / 3
            </span>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-3.5 py-3 pb-safe">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="card w-full max-w-2xl bg-base-100 border border-base-300"
        >
          <div className="card-body p-4 sm:p-6 gap-4">
            {/* DaisyUI Steps */}
            <ul className="steps steps-horizontal w-full text-[11px]">
              <li className={`step ${step >= 1 ? 'step-primary' : ''}`}>Profil</li>
              <li className={`step ${step >= 2 ? 'step-primary' : ''}`}>Level</li>
              <li className={`step ${step >= 3 ? 'step-primary' : ''}`}>Modul</li>
            </ul>

            <motion.div
              key={step}
              initial={{ opacity: 0, x: 18 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ type: 'spring', stiffness: 320, damping: 30 }}
            >
              {step === 1 && (
                <div className="space-y-4">
                  <div>
                    <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-base-content m-0">
                      Kenalan Dulu Yuk!
                    </h1>
                    <p className="text-xs sm:text-sm text-base-content/65 mt-0.5 mb-0">
                      Isi nama panggilanmu dan nama guru pendamping (jika ada).
                    </p>
                  </div>

                  {/* Avatar Upload */}
                  <div className="flex items-center gap-3.5">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      aria-label="Upload foto profil"
                      className="relative shrink-0 rounded-full cursor-pointer group"
                    >
                      <AvatarDisplay
                        avatar={avatarPreview}
                        name={displayName || 'User'}
                        size={68}
                        ringClass="ring-2 ring-base-300 group-hover:ring-primary transition-all"
                      />
                      <span className="btn btn-primary btn-circle btn-xs absolute -bottom-1 -right-1 pointer-events-none">
                        <Camera className="w-3 h-3" />
                      </span>
                    </button>
                    <div className="space-y-0.5">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="btn btn-link btn-xs px-0 h-auto min-h-0 no-underline hover:underline text-primary"
                      >
                        Unggah Foto Profil
                      </button>
                      <p className="text-[11px] text-base-content/55 m-0">
                        JPG/PNG, maks. 15 MB. Dapat dipotong bulat.
                      </p>
                    </div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleAvatarFile}
                      className="hidden"
                    />
                  </div>

                  <div className="space-y-3">
                    <fieldset className="fieldset p-0">
                      <legend className="fieldset-legend text-xs py-1">Nama Panggilan / Siswa</legend>
                      <input
                        type="text"
                        maxLength={60}
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Nama lengkap atau panggilanmu..."
                        className="input input-bordered input-sm sm:input-md w-full"
                      />
                    </fieldset>

                    <fieldset className="fieldset p-0">
                      <legend className="fieldset-legend text-xs py-1">
                        Nama Guru / Sensei <span className="text-base-content/50 font-normal">(opsional)</span>
                      </legend>
                      <input
                        type="text"
                        maxLength={80}
                        value={teacherName}
                        onChange={(e) => setTeacherName(e.target.value)}
                        placeholder="Mis. Sensei Tanaka / LPK Sakura / Mandiri"
                        className="input input-bordered input-sm sm:input-md w-full"
                      />
                    </fieldset>
                  </div>

                  <div className="flex justify-end pt-1">
                    <button
                      type="button"
                      onClick={handleNextFromStep1}
                      className="btn btn-primary btn-sm sm:btn-md gap-1.5"
                    >
                      Lanjut <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-4">
                  <div>
                    <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-base-content m-0">
                      Sekarang di Level Mana?
                    </h1>
                    <p className="text-xs sm:text-sm text-base-content/65 mt-0.5 mb-0">
                      Kami akan menyesuaikan rekomendasi bab awal &amp; tab materi sesuai levelmu.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {LEVEL_OPTIONS.map((opt) => {
                      const active = learningLevel === opt.value
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => {
                            setLearningLevel(opt.value)
                            if (opt.value === 'beginner') {
                              setEnabledModules([...ALL_LEARNING_MODULES])
                            }
                          }}
                          className={`card text-left border transition-all cursor-pointer ${
                            active
                              ? 'border-primary bg-primary/8'
                              : 'border-base-300 bg-base-100 hover:bg-base-200/60'
                          }`}
                        >
                          <div className="card-body p-3.5 gap-1">
                            <div className="flex items-start justify-between gap-2">
                              <p className="font-semibold text-xs sm:text-sm text-base-content m-0">{opt.title}</p>
                              {active && <Check className="w-4 h-4 text-primary shrink-0 mt-0.5" />}
                            </div>
                            <p className="text-[11px] text-base-content/65 m-0 leading-relaxed">
                              {opt.desc}
                            </p>
                          </div>
                        </button>
                      )
                    })}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="btn btn-outline border-base-300 btn-sm gap-1.5"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" /> Kembali
                    </button>
                    <button
                      type="button"
                      onClick={() => setStep(3)}
                      className="btn btn-primary btn-sm gap-1.5"
                    >
                      Lanjut <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="space-y-4">
                  <div>
                    <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-base-content m-0">
                      Sudah Paham Sampai Mana?
                    </h1>
                    <p className="text-xs sm:text-sm text-base-content/65 mt-0.5 mb-0">
                      Pilih modul yang ingin ditampilkan di Portal, Menu, &amp; Dashboardmu.
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => applyPreset('all')}
                      className="btn btn-soft btn-xs"
                    >
                      Belum lancar Kana (Semua)
                    </button>
                    <button
                      type="button"
                      onClick={() => applyPreset('no_kana')}
                      className="btn btn-soft btn-xs"
                    >
                      Sudah paham Kana
                    </button>
                    <button
                      type="button"
                      onClick={() => applyPreset('kanji_only')}
                      className="btn btn-soft btn-xs"
                    >
                      Fokus Kanji
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {MODULE_OPTIONS.map((mod) => {
                      const checked = enabledModules.includes(mod.key)
                      return (
                        <button
                          key={mod.key}
                          type="button"
                          onClick={() => toggleModule(mod.key)}
                          aria-pressed={checked}
                          className={`card text-left border transition-all cursor-pointer ${
                            checked
                              ? 'border-primary bg-primary/8'
                              : 'border-base-300 bg-base-100 opacity-75 hover:opacity-100'
                          }`}
                        >
                          <div className="card-body p-3 flex-row items-center gap-3">
                            <span className="w-10 h-10 rounded-lg bg-base-200 border border-base-300 font-jp text-lg font-bold text-primary flex items-center justify-center shrink-0">
                              {mod.jp}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="font-semibold text-xs sm:text-sm text-base-content m-0">
                                {mod.title}
                              </p>
                              <p className="text-[11px] text-base-content/60 truncate m-0">
                                {mod.desc}
                              </p>
                            </div>
                            <input
                              type="checkbox"
                              checked={checked}
                              readOnly
                              className="toggle toggle-primary toggle-sm pointer-events-none shrink-0"
                            />
                          </div>
                        </button>
                      )
                    })}
                  </div>

                  <p className="text-[11px] text-base-content/55 m-0">
                    Kamu selalu bisa mengubah modul aktif, level, dan nama guru kapan saja di halaman Profil.
                  </p>

                  <div className="flex items-center justify-between gap-2 pt-2">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setStep(2)}
                      className="btn btn-outline border-base-300 btn-sm gap-1.5"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" /> Kembali
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleFinish()}
                      className="btn btn-primary btn-sm"
                    >
                      {saving ? 'Menyimpan...' : 'Simpan & Mulai Belajar'}
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          </div>
        </motion.div>
      </main>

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
