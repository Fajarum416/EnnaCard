import { Link } from 'react-router-dom'
import { motion } from 'motion/react'
import {
  DAILY_FULL_XP_CORRECT,
  DAILY_MAX_BONUSES,
  DAILY_MAX_FLASHCARD_XP,
  DAILY_REDUCED_XP_CORRECT,
  FSRS_ON_TIME_BONUS_XP,
  LEAGUE_MIN_PROMOTE_XP,
  LEAGUE_SMALL_ROOM_PROMOTE_XP,
  MIN_BONUS_CARDS,
} from '../lib/leaderboard'

const MODULE_XP_ROWS = [
  {
    name: 'Kana',
    subtitle: 'Hiragana & Katakana',
    baseXp: '2 XP',
    highAcc: '+5 XP / 10 soal',
    perfect: '+10 XP / 10 soal',
    example: '50 benar semua = 150 XP',
    colorClass: 'text-accent',
  },
  {
    name: 'Kosakata',
    subtitle: 'N5 & N4 (Quiz)',
    baseXp: '2 XP',
    highAcc: '+6 XP / 10 soal',
    perfect: '+12 XP / 10 soal',
    example: '10 dari 10 benar = 32 XP',
    colorClass: 'text-info',
  },
  {
    name: 'Kanji',
    subtitle: 'N5, N4 & JFT (Quiz)',
    baseXp: '3 XP',
    highAcc: '+8 XP / 10 soal',
    perfect: '+15 XP / 10 soal',
    example: '10 dari 10 benar = 45 XP',
    colorClass: 'text-warning',
  },
]

const LEAGUE_TIERS = [
  {
    iconUrl: '/bronze-svg.svg',
    name: 'Bronze',
    desc: 'Tempat awal. Tidak bisa turun.',
    accent: 'border-amber-700/40 bg-amber-700/5',
  },
  {
    iconUrl: '/silver.svg',
    name: 'Silver',
    desc: 'Naik dari Bronze.',
    accent: 'border-slate-400/40 bg-slate-400/5',
  },
  {
    iconUrl: '/gold.svg',
    name: 'Gold',
    desc: 'Naik dari Silver.',
    accent: 'border-amber-400/50 bg-amber-400/10',
  },
  {
    iconUrl: '/diamond.svg',
    name: 'Diamond',
    desc: 'Tingkat tertinggi.',
    accent: 'border-sky-400/50 bg-sky-400/10',
  },
]

const ROUNDING_ROWS = [
  { size: '5–9 orang', quota: '1 naik / 1 turun' },
  { size: '10–14 orang', quota: '2 naik / 2 turun' },
  { size: '15–19 orang', quota: '3 naik / 3 turun' },
  { size: '20–24 orang', quota: '4 naik / 4 turun' },
  { size: '25 orang', quota: '5 naik / 5 turun' },
  { size: '1–4 orang', quota: `Naik jika ≥ ${LEAGUE_SMALL_ROOM_PROMOTE_XP} XP (yang punya XP tidak turun)` },
]

const FAQ_ITEMS: Array<{ q: string; points: string[] }> = [
  {
    q: 'Apakah 5×10 soal sama nilainya dengan 1×50 soal?',
    points: [
      'Kana: sama.',
      'Kosakata & Kanji: sama jika babnya berbeda.',
      'Sisa di bawah 10 soal tidak digabung (2 sesi × 15 soal = 2× bonus).',
    ],
  },
  {
    q: 'Apakah Flashcard memotong jatah Quiz?',
    points: ['Tidak. Jatahnya terpisah.'],
  },
  {
    q: 'Bagaimana pembagian ruangan?',
    points: [
      '1–25 orang: 1 ruangan.',
      '26 orang atau lebih: dibagi rata (26 = 13 + 13).',
      'Peserta susulan masuk ruangan paling sepi, atau ruangan baru jika semua penuh.',
    ],
  },
  {
    q: 'Bagaimana kalau XP seri?',
    points: ['Akurasi minggu ini yang lebih tinggi menang.', 'Kalau masih sama, yang lebih dulu mencapai skor itu.'],
  },
  {
    q: 'Belajar offline, apakah tetap dihitung?',
    points: [
      'Untuk liga, sesi harus tersinkron sebelum Senin 00:00 WIB, maksimal 48 jam setelah dimulai.',
      'Kalau terlambat, tetap masuk Total XP dan jadwal ulangan.',
    ],
  },
  {
    q: 'Bagaimana level (Pemula / N5 / N4 / JFT) ditentukan?',
    points: [
      'Otomatis dari materi tertinggi yang kamu kerjakan.',
      'Minimal 1 sesi berhasil atau 5 kartu di level itu.',
      'Tidak mengubah pilihan tab belajarmu.',
    ],
  },
  {
    q: 'Kenapa Total XP di daftar dan di profil berbeda?',
    points: ['Daftar mengikuti filter modul.', 'Profil selalu menghitung semua modul.'],
  },
  {
    q: 'Kalau hanya mengulang 1–2 kartu hari ini?',
    points: [
      'Tetap dapat 1 XP per kartu yang diingat.',
      'Bonus hadir butuh 1 sesi minimal 10 soal.',
    ],
  },
  {
    q: 'Apakah fokus satu modul saja tetap adil?',
    points: [
      'XP tiap modul berbeda, Kanji paling besar.',
      'Di tab Minggu Ini dan Total XP, pakai filter modul untuk bersaing sesama modul.',
    ],
  },
  {
    q: 'Semua bab sudah tamat, masih bisa dapat XP?',
    points: [
      `Bisa. Flashcard maksimal ${DAILY_MAX_FLASHCARD_XP} XP per hari.`,
      'Bonus bab direset tiap 00:00 WIB, jadi Quiz bisa diulang.',
    ],
  },
  {
    q: 'Berapa lama sampai Diamond?',
    points: ['Paling cepat 3 minggu, karena naik maksimal 1 tingkat per minggu.'],
  },
  {
    q: 'Telat mengulang kartu, apakah bonus tuntas ulangan hangus?',
    points: ['Tidak, asalkan semua kartu jatuh tempo beres sebelum Minggu 23:59 WIB.'],
  },
]

export default function LeaderboardGuide() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="w-full space-y-3.5 sm:space-y-5 pb-6"
    >
      {/* Header */}
      <section className="space-y-1 pb-2.5 border-b border-line">
        <h1 className="text-lg sm:text-2xl font-extrabold text-ink tracking-tight m-0">
          Panduan Papan Peringkat &amp; XP
        </h1>
        <p className="text-xs sm:text-sm text-muted m-0 leading-snug">
          <strong>Bagian A</strong> untuk paham cepat. <strong>Bagian B</strong> untuk aturan lengkap.
        </p>
      </section>

      <div className="flex items-center gap-2">
        <span className="badge badge-accent badge-xs sm:badge-sm font-extrabold">Bagian A</span>
        <span className="text-xs sm:text-base font-extrabold text-ink">
          Paham Cepat dalam 1 Menit
        </span>
      </div>

      <section className="bg-accent/10 border border-accent/35 rounded-2xl p-3 sm:p-4 flex flex-col gap-3">
        <div className="space-y-0.5">
          <div className="text-xs sm:text-base font-extrabold text-ink">
            Apa itu XP dan Liga?
          </div>
          <p className="text-xs sm:text-sm text-ink/90 m-0 leading-snug">
            <strong>XP</strong> adalah poin belajarmu. Kumpulkan XP tiap minggu untuk naik <strong>Liga</strong>, dari <strong>Bronze</strong> sampai <strong>Diamond</strong>.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:gap-2.5">
          <div className="bg-panel border border-line rounded-xl p-2.5 sm:p-3 space-y-0.5">
            <div className="text-[11px] sm:text-sm font-bold text-ink">1. Latihan</div>
            <p className="text-[10.5px] sm:text-xs text-muted m-0 leading-snug">
              Pilih Kana, Kosakata, atau Kanji. Minimal separuh benar.
            </p>
          </div>
          <div className="bg-panel border border-line rounded-xl p-2.5 sm:p-3 space-y-0.5">
            <div className="text-[11px] sm:text-sm font-bold text-ink">2. Rutin tiap hari</div>
            <p className="text-[10.5px] sm:text-xs text-muted m-0 leading-snug">
              Sedikit tiap hari lebih baik daripada sekaligus.
            </p>
          </div>
          <div className="bg-panel border border-line rounded-xl p-2.5 sm:p-3 space-y-0.5">
            <div className="text-[11px] sm:text-sm font-bold text-ink">3. Bereskan ulangan</div>
            <p className="text-[10.5px] sm:text-xs text-muted m-0 leading-snug">
              Tuntaskan kartu jatuh tempo untuk bonus mingguan.
            </p>
          </div>
          <div className="bg-panel border border-line rounded-xl p-2.5 sm:p-3 space-y-0.5">
            <div className="text-[11px] sm:text-sm font-bold text-ink">4. Cek tiap Senin</div>
            <p className="text-[10.5px] sm:text-xs text-muted m-0 leading-snug">
              Ruang maks. 25 orang. XP mingguan mulai dari 0.
            </p>
          </div>
        </div>
      </section>

      <section className="bg-panel border border-line rounded-2xl p-4 sm:p-5 flex flex-col gap-3 shadow-xs">
        <h2 className="text-xs sm:text-base font-extrabold text-ink m-0">
          3 Tab di Papan Peringkat
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          <div className="bg-bg/70 border border-line rounded-xl p-3 flex flex-col gap-1">
            <div className="font-bold text-ink">🏟️ Liga</div>
            <p className="text-[11px] sm:text-xs text-muted m-0 leading-snug">
              Ruanganmu sendiri, maksimal 25 orang.
            </p>
          </div>
          <div className="bg-bg/70 border border-line rounded-xl p-3 flex flex-col gap-1">
            <div className="font-bold text-ink">🌍 Minggu Ini</div>
            <p className="text-[11px] sm:text-xs text-muted m-0 leading-snug">
              Semua peserta minggu ini. Bisa difilter per modul/level.
            </p>
          </div>
          <div className="bg-bg/70 border border-line rounded-xl p-3 flex flex-col gap-1">
            <div className="font-bold text-ink">🏆 Total XP</div>
            <p className="text-[11px] sm:text-xs text-muted m-0 leading-snug">
              Akumulasi XP sejak awal. <strong>Tidak pernah direset.</strong>
            </p>
          </div>
        </div>
      </section>

      <div className="flex items-center gap-2 pt-2.5 border-t border-line">
        <span className="badge badge-neutral badge-xs sm:badge-sm font-extrabold">Bagian B</span>
        <span className="text-xs sm:text-base font-extrabold text-ink">
          Aturan Lengkap
        </span>
      </div>

      <section className="bg-panel border border-line rounded-2xl p-3 sm:p-4 flex flex-col gap-3 shadow-xs">
        <div className="space-y-1">
          <h2 className="text-xs sm:text-base font-extrabold text-ink m-0">
            1. Poin XP dari Setiap Pelajaran
          </h2>
          <p className="text-[11px] sm:text-xs text-muted m-0 leading-snug">
            Ada <strong>bonus nilai</strong> untuk akurasi ≥ 90% atau 100% (tidak dijumlahkan):
          </p>
          <ul className="m-0 pl-4 text-[11px] sm:text-xs text-muted space-y-0.5 leading-snug">
            <li>
              <strong>Tiap {MIN_BONUS_CARDS} soal dalam 1 sesi = 1× bonus</strong> (20–29 soal = 2× bonus).
            </li>
            <li>
              <strong>Maks. {DAILY_MAX_BONUSES}× bonus/hari</strong> untuk Quiz dan ketik Kana.
            </li>
            <li>
              <strong>Kosakata &amp; Kanji:</strong> tiap bab memberi bonus <strong>1× sehari</strong>.
            </li>
          </ul>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-2.5">
          {MODULE_XP_ROWS.map((row) => (
            <div key={row.name} className="bg-bg/70 border border-line rounded-xl p-2.5 sm:p-3 space-y-1.5">
              <div className="flex items-baseline justify-between gap-2 sm:block">
                <div className={`text-xs sm:text-sm font-extrabold ${row.colorClass}`}>{row.name}</div>
                <div className="text-[10.5px] sm:text-[11px] text-muted">{row.subtitle}</div>
              </div>
              <div className="space-y-0.5 text-[11px] sm:text-xs text-muted">
                <div className="flex items-center justify-between gap-2">
                  <span>Tiap benar</span>
                  <strong className="text-ink tabular-nums shrink-0">{row.baseXp}</strong>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span>Bonus ≥ 90%</span>
                  <strong className="text-ink tabular-nums shrink-0">{row.highAcc}</strong>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span>Bonus 100%</span>
                  <strong className="text-good tabular-nums shrink-0">{row.perfect}</strong>
                </div>
              </div>
              <div className="pt-1.5 border-t border-line/60 text-[10.5px] sm:text-[11px] font-semibold text-ink">
                {row.example}
              </div>
            </div>
          ))}
        </div>

        <div className="text-[11px] sm:text-xs text-muted bg-bg/60 border border-line rounded-xl p-2.5 sm:p-3 leading-snug">
          <strong className="text-ink">Flashcard:</strong> <strong>1 XP/kartu</strong> yang diingat, maks. <strong>{DAILY_MAX_FLASHCARD_XP} XP/hari</strong>, tanpa bonus. Akurasi &lt; 50% mendapat <strong>0 XP</strong>.
        </div>
      </section>

      <section className="bg-panel border border-line rounded-2xl p-3 sm:p-4 flex flex-col gap-3 shadow-xs">
        <h2 className="text-xs sm:text-base font-extrabold text-ink m-0">
          2. Kuota Harian &amp; Bonus (Reset 00:00 WIB)
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-2.5 text-xs">
          <div className="bg-accent/10 border border-accent/40 rounded-xl p-2.5 sm:p-3 flex sm:block items-center justify-between gap-2">
            <div className="space-y-0.5 min-w-0">
              <div className="font-extrabold text-[11px] sm:text-xs text-good">1–{DAILY_FULL_XP_CORRECT} benar (Quiz/Kana)</div>
              <p className="text-[10.5px] sm:text-[11px] text-muted m-0 leading-snug">
                XP dan bonus penuh.
              </p>
            </div>
            <div className="text-sm sm:text-base font-black text-ink shrink-0 sm:mt-1">100% XP</div>
          </div>
          <div className="bg-warning/10 border border-warning/40 rounded-xl p-2.5 sm:p-3 flex sm:block items-center justify-between gap-2">
            <div className="space-y-0.5 min-w-0">
              <div className="font-extrabold text-[11px] sm:text-xs text-amber-500">{DAILY_FULL_XP_CORRECT + 1}–{DAILY_REDUCED_XP_CORRECT} benar (Quiz/Kana)</div>
              <p className="text-[10.5px] sm:text-[11px] text-muted m-0 leading-snug">
                Bonus tetap penuh jika jatah masih ada.
              </p>
            </div>
            <div className="text-sm sm:text-base font-black text-ink shrink-0 sm:mt-1">30% XP</div>
          </div>
          <div className="bg-bg/70 border border-line rounded-xl p-2.5 sm:p-3 flex sm:block items-center justify-between gap-2">
            <div className="space-y-0.5 min-w-0">
              <div className="font-extrabold text-[11px] sm:text-xs text-muted">{DAILY_REDUCED_XP_CORRECT + 1}+ benar (Quiz/Kana)</div>
              <p className="text-[10.5px] sm:text-[11px] text-muted m-0 leading-snug">
                Bonus berhenti. Hafalan tetap tersimpan.
              </p>
            </div>
            <div className="text-sm sm:text-base font-black text-ink shrink-0 sm:mt-1">0 XP</div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-2.5 text-xs">
          <div className="bg-bg/70 border border-line rounded-xl p-2.5 sm:p-3 space-y-0.5">
            <div className="font-bold text-ink">📅 Bonus Hadir Harian (+10 XP)</div>
            <p className="text-[11px] sm:text-xs text-muted m-0 leading-snug">
              <strong>1 sesi ≥ 10 soal</strong> dengan akurasi ≥ 50%. Seminggu penuh = <strong>+70 XP</strong>.
            </p>
          </div>
          <div className="bg-bg/70 border border-line rounded-xl p-2.5 sm:p-3 space-y-0.5">
            <div className="font-bold text-ink">✅ Bonus Tuntas Ulangan (+{FSRS_ON_TIME_BONUS_XP} XP)</div>
            <p className="text-[11px] sm:text-xs text-muted m-0 leading-snug">
              Kerjakan min. 10 soal minggu ini dan capai <strong>0 tunggakan</strong>. Bonus terkunci.
            </p>
          </div>
        </div>
      </section>

      <section className="bg-panel border border-line rounded-2xl p-3 sm:p-4 flex flex-col gap-3 shadow-xs">
        <div className="space-y-0.5">
          <h2 className="text-xs sm:text-base font-extrabold text-ink m-0">
            3. Aturan Liga
          </h2>
          <p className="text-[11px] sm:text-xs text-muted m-0 leading-snug">
            Dievaluasi tiap <strong>Senin 00:00 WIB</strong>. Yang teratas naik, yang terbawah turun.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5">
          {LEAGUE_TIERS.map((tier) => (
            <div key={tier.name} className={`rounded-xl border p-2.5 sm:p-3 space-y-1 text-center ${tier.accent}`}>
              <img
                src={tier.iconUrl}
                alt={`Liga ${tier.name}`}
                className="w-7 h-7 sm:w-9 sm:h-9 mx-auto object-contain"
              />
              <div className="text-xs font-extrabold text-ink">{tier.name}</div>
              <p className="text-[10.5px] sm:text-[11px] text-muted m-0 leading-snug">{tier.desc}</p>
            </div>
          ))}
        </div>

        <div className="overflow-x-auto rounded-xl border border-line/70">
          <table className="table table-xs w-full">
            <thead>
              <tr className="text-muted bg-bg/50">
                <th className="py-2 px-3">Ukuran Ruangan</th>
                <th className="py-2 px-3">Naik / Turun</th>
              </tr>
            </thead>
            <tbody className="text-[11px] sm:text-xs">
              {ROUNDING_ROWS.map((r) => (
                <tr key={r.size}>
                  <td className="font-semibold text-ink py-1.5 px-3 whitespace-nowrap">{r.size}</td>
                  <td className="text-muted py-1.5 px-3">{r.quota}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="text-[11px] sm:text-xs text-muted m-0 leading-snug">
          Di ruangan ≥ 5 orang, naik butuh min. <strong>{LEAGUE_MIN_PROMOTE_XP} XP</strong>. Di atas <strong>Bronze</strong>, <strong>0 XP otomatis turun 1 liga</strong>. Di Bronze tidak turun, tapi yang 0 XP keluar dari ruangan sampai aktif lagi. <strong>Diamond</strong> tidak naik lagi.
        </p>
      </section>

      <section className="bg-panel border border-line rounded-2xl p-3 sm:p-4 flex flex-col gap-3 shadow-xs">
        <h2 className="text-xs sm:text-base font-extrabold text-ink m-0">
          4. Pertanyaan yang Sering Ditanyakan
        </h2>
        <div className="space-y-1.5">
          {FAQ_ITEMS.map((item, idx) => (
            <div
              key={item.q}
              className="collapse collapse-arrow bg-base-100 border border-base-300 rounded-xl"
            >
              <input
                type="radio"
                name="my-accordion-2"
                defaultChecked={idx === 0}
                aria-label={item.q}
              />
              <div className="collapse-title font-semibold text-xs sm:text-sm text-ink py-2.5 px-3 pr-9 min-h-0">
                {item.q}
              </div>
              <div className="collapse-content text-[11px] sm:text-xs text-muted px-3 pb-2.5">
                <ul className="m-0 pl-4 space-y-0.5 leading-snug">
                  {item.points.map((pt) => (
                    <li key={pt}>{pt}</li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="flex justify-center pt-1">
        <Link
          to="/leaderboard"
          className="btn btn-sm sm:btn-md bg-accent hover:opacity-90 text-white border-0 rounded-xl font-bold px-5 no-underline"
        >
          ← Kembali ke Papan Peringkat
        </Link>
      </div>
    </motion.div>
  )
}