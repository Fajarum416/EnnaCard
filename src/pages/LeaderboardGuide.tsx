import { useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'motion/react'
import { ArrowLeft } from 'lucide-react'
import { LeagueMedalSvg } from '../components/ui/Primitives'
import {
  DAILY_FULL_XP_CORRECT,
  DAILY_MAX_BONUSES,
  DAILY_MAX_FLASHCARD_XP,
  DAILY_REDUCED_XP_CORRECT,
  FSRS_ON_TIME_BONUS_XP,
  LEAGUE_MIN_PROMOTE_XP,
  LEAGUE_SMALL_ROOM_PROMOTE_XP,
  MIN_BONUS_CARDS,
  type LeagueTier,
} from '../lib/leaderboard'

const MODULE_XP_ROWS = [
  {
    name: 'Kana',
    subtitle: 'Hiragana & Katakana',
    baseXp: '2 XP',
    highAcc: '+5 XP / 10 soal',
    perfect: '+10 XP / 10 soal',
    example: '50 benar semua = 150 XP',
    colorClass: 'text-primary',
  },
  {
    name: 'Kosakata',
    subtitle: 'N5 & N4 (Quiz)',
    baseXp: '2 XP',
    highAcc: '+6 XP / 10 soal',
    perfect: '+12 XP / 10 soal',
    example: '10 dari 10 benar = 32 XP',
    colorClass: 'text-accent',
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

const LEAGUE_TIERS: Array<{ tier: LeagueTier; name: string; desc: string }> = [
  { tier: 'bronze', name: 'Liga Perunggu', desc: 'Tempat awal. Tidak bisa turun.' },
  { tier: 'silver', name: 'Liga Perak', desc: 'Naik dari Perunggu.' },
  { tier: 'gold', name: 'Liga Emas', desc: 'Naik dari Perak.' },
  { tier: 'diamond', name: 'Liga Berlian', desc: 'Tingkat tertinggi.' },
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
    q: 'Berapa lama sampai Berlian (Diamond)?',
    points: ['Paling cepat 3 minggu, karena naik maksimal 1 tingkat per minggu.'],
  },
  {
    q: 'Telat mengulang kartu, apakah bonus tuntas ulangan hangus?',
    points: ['Tidak, asalkan semua kartu jatuh tempo beres sebelum Minggu 23:59 WIB.'],
  },
]

export default function LeaderboardGuide() {
  const [openFaq, setOpenFaq] = useState<number | null>(0)

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="max-w-3xl mx-auto w-full space-y-5"
    >
      {/* Top Nav & Header */}
      <div className="space-y-1.5">
        <Link
          to="/leaderboard"
          className="btn btn-ghost btn-xs px-1 gap-1 text-base-content/65 no-underline"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Kembali ke Papan Peringkat
        </Link>
        <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-base-content m-0">
          Panduan Papan Peringkat &amp; XP
        </h1>
        <p className="text-xs sm:text-sm text-base-content/65 m-0">
          <strong>Bagian A</strong> untuk paham cepat. <strong>Bagian B</strong> untuk aturan lengkap.
        </p>
      </div>

      {/* Bagian A */}
      <section className="space-y-3">
        <h2 className="text-sm sm:text-base font-bold text-base-content m-0">
          Bagian A — Paham Cepat dalam 1 Menit
        </h2>

        <div className="card bg-base-100 border border-base-300">
          <div className="card-body p-3.5 sm:p-4 gap-3">
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-base-content m-0">Apa itu XP dan Liga?</h3>
              <p className="text-xs text-base-content/70 m-0 leading-relaxed">
                <strong>XP</strong> adalah poin belajarmu. Kumpulkan XP tiap minggu untuk naik{' '}
                <strong>Liga</strong>, dari <strong>Perunggu (Bronze)</strong> sampai{' '}
                <strong>Berlian (Diamond)</strong>.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              {[
                { title: '1. Latihan', desc: 'Pilih Kana, Kosakata, atau Kanji. Minimal separuh benar.' },
                { title: '2. Rutin tiap hari', desc: 'Sedikit tiap hari lebih baik daripada sekaligus.' },
                { title: '3. Bereskan ulangan', desc: 'Tuntaskan kartu jatuh tempo untuk bonus mingguan.' },
                { title: '4. Cek tiap Senin', desc: 'Ruang maks. 25 orang. XP mingguan mulai dari 0.' },
              ].map((s) => (
                <div key={s.title} className="rounded-xl bg-base-200 p-2.5 space-y-0.5">
                  <p className="text-xs font-semibold text-base-content m-0">{s.title}</p>
                  <p className="text-[11px] text-base-content/65 m-0 leading-snug">{s.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {[
            { t: 'Tab Liga', d: 'Ruanganmu sendiri, maksimal 25 orang.' },
            { t: 'Tab Minggu Ini', d: 'Semua peserta minggu ini per modul/level.' },
            { t: 'Tab Total XP', d: 'Akumulasi sejak awal. Tidak pernah direset.' },
          ].map((c) => (
            <div key={c.t} className="card bg-base-100 border border-base-300">
              <div className="card-body p-3 gap-0.5">
                <p className="font-semibold text-xs sm:text-sm text-base-content m-0">{c.t}</p>
                <p className="text-[11px] text-base-content/65 m-0 leading-relaxed">{c.d}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Bagian B */}
      <section className="space-y-4">
        <h2 className="text-sm sm:text-base font-bold text-base-content m-0">
          Bagian B — Aturan Lengkap
        </h2>

        {/* 1. XP per Module */}
        <div className="space-y-2">
          <h3 className="text-xs sm:text-sm font-semibold text-base-content m-0">
            1. Poin XP dari Setiap Pelajaran
          </h3>
          <ul className="m-0 pl-4 text-[11px] sm:text-xs text-base-content/65 space-y-0.5">
            <li>
              Tiap <strong>{MIN_BONUS_CARDS} soal</strong> dalam 1 sesi = 1× bonus akurasi (20–29 soal = 2× bonus).
            </li>
            <li>
              Maks. <strong>{DAILY_MAX_BONUSES}× bonus/hari</strong> untuk Quiz dan ketik Kana.
            </li>
            <li>
              <strong>Kosakata &amp; Kanji:</strong> tiap bab memberi bonus 1× sehari.
            </li>
          </ul>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {MODULE_XP_ROWS.map((row) => (
              <div key={row.name} className="card bg-base-100 border border-base-300">
                <div className="card-body p-3 gap-1">
                  <div>
                    <p className={`text-xs sm:text-sm font-semibold m-0 ${row.colorClass}`}>{row.name}</p>
                    <p className="text-[10.5px] text-base-content/60 m-0">{row.subtitle}</p>
                  </div>
                  <div className="space-y-0.5 text-[11px] text-base-content/70">
                    <div className="flex justify-between">
                      <span>Tiap benar</span>
                      <strong className="font-mono tabular-nums text-base-content">{row.baseXp}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Bonus ≥ 90%</span>
                      <strong className="font-mono tabular-nums text-base-content">{row.highAcc}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Bonus 100%</span>
                      <strong className="font-mono tabular-nums text-success">{row.perfect}</strong>
                    </div>
                  </div>
                  <p className="pt-1 border-t border-base-300 text-[10.5px] font-semibold text-base-content m-0">
                    {row.example}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <p className="text-[11px] text-base-content/60 m-0">
            <strong className="text-base-content">Flashcard:</strong> 1 XP/kartu yang diingat, maks.{' '}
            <strong>{DAILY_MAX_FLASHCARD_XP} XP/hari</strong>, tanpa bonus. Akurasi &lt; 50% bernilai{' '}
            <strong>0 XP</strong>.
          </p>
        </div>

        {/* 2. Kuota Harian & Bonus */}
        <div className="card bg-base-100 border border-base-300">
          <div className="card-body p-3.5 gap-2.5">
            <h3 className="text-xs sm:text-sm font-semibold text-base-content m-0">
              2. Kuota Harian &amp; Bonus (Reset 00:00 WIB)
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <div className="rounded-xl bg-base-200 p-2.5">
                <p className="font-mono font-bold text-primary m-0">1–{DAILY_FULL_XP_CORRECT} benar = 100%</p>
                <p className="text-[11px] text-base-content/65 m-0 mt-0.5">XP dan bonus penuh.</p>
              </div>
              <div className="rounded-xl bg-base-200 p-2.5">
                <p className="font-mono font-bold text-warning m-0">{DAILY_FULL_XP_CORRECT + 1}–{DAILY_REDUCED_XP_CORRECT} benar = 30%</p>
                <p className="text-[11px] text-base-content/65 m-0 mt-0.5">Bonus tetap penuh jika tersisa.</p>
              </div>
              <div className="rounded-xl bg-base-200 p-2.5">
                <p className="font-mono font-bold text-error m-0">{DAILY_REDUCED_XP_CORRECT + 1}+ benar = 0 XP</p>
                <p className="text-[11px] text-base-content/65 m-0 mt-0.5">Hafalan tetap tersimpan.</p>
              </div>
            </div>

            <p className="text-[11px] text-base-content/75 m-0">
              Bonus Hadir: <strong className="font-mono">+10 XP/hari</strong> (1 sesi ≥ 10 soal, akurasi ≥ 50%) · Bonus Tuntas Ulangan FSRS:{' '}
              <strong className="font-mono">+{FSRS_ON_TIME_BONUS_XP} XP/minggu</strong> (0 tunggakan).
            </p>
          </div>
        </div>

        {/* 3. Aturan Liga */}
        <div className="space-y-2.5">
          <div>
            <h3 className="text-xs sm:text-sm font-semibold text-base-content m-0">
              3. Aturan Liga
            </h3>
            <p className="text-[11px] text-base-content/65 m-0 mt-0.5">
              Dievaluasi tiap <strong>Senin 00:00 WIB</strong>. Yang teratas naik, yang terbawah turun.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {LEAGUE_TIERS.map((t) => (
              <div key={t.tier} className="card bg-base-100 border border-base-300">
                <div className="card-body p-3 items-center text-center gap-1.5">
                  <LeagueMedalSvg tier={t.tier} size={32} />
                  <p className="text-xs font-semibold text-base-content m-0">{t.name}</p>
                  <p className="text-[10.5px] text-base-content/60 m-0 leading-snug">{t.desc}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="card bg-base-100 border border-base-300 overflow-x-auto">
            <table className="table table-xs sm:table-sm">
              <thead className="bg-base-200/70">
                <tr>
                  <th>Ukuran Ruangan</th>
                  <th>Naik / Turun</th>
                </tr>
              </thead>
              <tbody className="font-mono tabular-nums text-xs">
                {ROUNDING_ROWS.map((r) => (
                  <tr key={r.size}>
                    <td className="font-semibold whitespace-nowrap">{r.size}</td>
                    <td className="text-base-content/70 font-sans">{r.quota}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="text-[11px] text-base-content/60 m-0 leading-relaxed">
            Di ruangan ≥ 5 orang, naik butuh min. <strong className="font-mono">{LEAGUE_MIN_PROMOTE_XP} XP</strong>. Di atas{' '}
            <strong>Bronze</strong>, <strong className="font-mono">0 XP</strong> otomatis turun 1 liga. Di Bronze tidak turun, tapi yang 0 XP keluar dari ruangan sampai aktif lagi.
          </p>
        </div>

        {/* 4. FAQ Accordion */}
        <div className="space-y-2">
          <h3 className="text-xs sm:text-sm font-semibold text-base-content m-0">
            4. Pertanyaan yang Sering Ditanyakan ({FAQ_ITEMS.length})
          </h3>
          <div className="space-y-1.5">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx
              return (
                <div
                  key={item.q}
                  className={`collapse collapse-arrow bg-base-100 border border-base-300 ${
                    isOpen ? 'collapse-open' : 'collapse-close'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    aria-expanded={isOpen}
                    className="collapse-title text-left text-xs sm:text-sm font-medium py-2.5 min-h-0 cursor-pointer"
                  >
                    {item.q}
                  </button>
                  <div className="collapse-content text-xs text-base-content/70 leading-relaxed">
                    <ul className="m-0 pl-4 space-y-0.5 leading-snug">
                      {item.points.map((pt) => (
                        <li key={pt}>{pt}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      <div className="pt-1">
        <Link to="/leaderboard" className="btn btn-outline border-base-300 btn-sm gap-1.5 no-underline">
          <ArrowLeft className="w-3.5 h-3.5" />
          Kembali ke Papan Peringkat
        </Link>
      </div>
    </motion.div>
  )
}
