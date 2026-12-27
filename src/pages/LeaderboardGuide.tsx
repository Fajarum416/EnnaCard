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
    example: '5×10 atau 1×50 benar semua = 150 XP',
    colorClass: 'text-accent',
  },
  {
    name: 'Kosakata',
    subtitle: 'N5 & N4 (Quiz)',
    baseXp: '2 XP',
    highAcc: '+6 XP / 10 soal',
    perfect: '+12 XP / 10 soal',
    example: '10/10 benar = 32 XP (maks. 1 bonus/bab/hari)',
    colorClass: 'text-info',
  },
  {
    name: 'Kanji',
    subtitle: 'N5, N4 & JFT (Quiz)',
    baseXp: '3 XP',
    highAcc: '+8 XP / 10 soal',
    perfect: '+15 XP / 10 soal',
    example: '5×10 bab beda atau 1×50 benar semua = 225 XP',
    colorClass: 'text-warning',
  },
]

const LEAGUE_TIERS = [
  {
    iconUrl: '/bronze-svg.svg',
    name: 'Bronze',
    desc: 'Tempat awal saat kamu baru mulai. Di sini tidak bisa turun tingkat.',
    accent: 'border-amber-700/40 bg-amber-700/5',
  },
  {
    iconUrl: '/silver.svg',
    name: 'Silver',
    desc: 'Untukmu yang mulai rajin dan berhasil naik dari Bronze.',
    accent: 'border-slate-400/40 bg-slate-400/5',
  },
  {
    iconUrl: '/gold.svg',
    name: 'Gold',
    desc: 'Untukmu yang aktif hampir setiap minggu dan konsisten belajar.',
    accent: 'border-amber-400/50 bg-amber-400/10',
  },
  {
    iconUrl: '/diamond.svg',
    name: 'Diamond',
    desc: 'Tingkat tertinggi! Kumpulan mereka yang paling rajin dan konsisten.',
    accent: 'border-sky-400/50 bg-sky-400/10',
  },
]

const ROUNDING_ROWS = [
  { size: '5–9 orang', quota: '1 naik / 1 turun' },
  { size: '10–14 orang', quota: '2 naik / 2 turun' },
  { size: '15–19 orang', quota: '3 naik / 3 turun' },
  { size: '20–24 orang', quota: '4 naik / 4 turun' },
  { size: '25 orang', quota: '5 naik / 5 turun' },
  { size: '1–4 orang', quota: `Target ≥ ${LEAGUE_SMALL_ROOM_PROMOTE_XP} XP naik (tanpa turun bagi yang > 0 XP)` },
]

const FAQ_ITEMS: Array<{ q: string; points: string[] }> = [
  {
    q: 'Apakah 5×10 soal dan 1×50 soal benar-benar sama nilainya?',
    points: [
      'Di Kana: ya, selalu sama.',
      'Di Kosakata & Kanji: sama jika dikerjakan di bab yang berbeda (tiap bab hanya memberi bonus 1× sehari).',
      'Sisa soal di bawah 10 tidak digabung ke sesi lain (contoh: 2 sesi × 15 soal = 2× bonus).',
    ],
  },
  {
    q: 'Apakah Flashcard memotong jatah 50/100 Quiz-ku?',
    points: [
      'Tidak. Flashcard punya kuota sendiri maksimal 20 XP/hari.',
      'Nilainya 1 XP per kartu yang diingat (tanpa bonus akurasi).',
      'Jadi mengulang Flashcard dulu tidak mengurangi jatah 100% XP di sesi Quiz.',
    ],
  },
  {
    q: 'Bagaimana pembagian ruangan di hari Senin dan kalau aku libur seminggu?',
    points: [
      '1–25 orang: semua berada di 1 ruangan (mis. 24 orang = 1 ruangan).',
      '26+ orang: dibagi rata (mis. 26 orang = 13 + 13).',
      'Peserta susulan masuk ruangan paling sepi (atau dibuatkan ruangan baru jika semua penuh 25).',
      'Di atas Bronze, 0 XP otomatis turun 1 liga di ukuran ruangan berapa pun.',
      'Sudah di Bronze dan absen 1 minggu (0 XP): otomatis dikeluarkan dari ruangan sampai aktif lagi.',
    ],
  },
  {
    q: 'Kalau nilainya seri (XP sama persis), siapa yang berada di atas?',
    points: [
      'Pertama: akurasi minggu ini yang lebih tinggi.',
      'Kedua: siapa yang lebih dulu mencapai skor tersebut.',
    ],
  },
  {
    q: 'Bagaimana kalau aku belajar offline lalu baru online setelah hari Minggu?',
    points: [
      'Evaluasi Liga ditutup tepat Senin pukul 00:00 WIB.',
      'Sesi offline yang masuk sebelum evaluasi (maks. selisih 48 jam) ikut dihitung di Liga.',
      'Sesi yang baru masuk setelah Senin 00:00 WIB tetap aman masuk ke Total XP dan FSRS, tetapi tidak mengubah hasil Liga.',
    ],
  },
  {
    q: 'Bagaimana level (Pemula / N5 / N4 / JFT) di Papan Peringkat ditentukan?',
    points: [
      'Terdeteksi otomatis dari materi tertinggi yang benar-benar kamu kerjakan.',
      'Syarat minimal: 1 sesi berhasil atau 5 kartu dipelajari di level tersebut.',
      'Tidak memengaruhi pilihan tab belajarmu di navigasi bawah.',
    ],
  },
  {
    q: 'Kenapa angka Total XP di daftar dan di modal profil bisa berbeda?',
    points: [
      'Di daftar: jika filter modul aktif (mis. Kanji), angka yang tampil khusus Kanji saja.',
      'Di modal profil: angka Total XP selalu gabungan semua modul (Kana + Kosakata + Kanji).',
      'Pilih filter Semua di daftar agar angkanya sama persis.',
    ],
  },
  {
    q: 'Kalau aku hanya mengerjakan ulangan FSRS 1–2 kartu saja hari ini, bagaimana?',
    points: [
      'Tetap dapat +1 XP per kartu ingat di kuota Flashcard.',
      'Bonus hadir harian (+10 XP) baru aktif jika ada minimal 1 sesi berisi ≥ 10 soal.',
      'Bonus tuntas ulangan (+15 XP) tetap bisa cair jika total soal seminggu ≥ 10 dan tunggakan FSRS = 0.',
    ],
  },
  {
    q: 'Kalau aku hanya fokus Kanji atau Kosakata saja, apakah tetap adil?',
    points: [
      'Ya, selisihnya wajar: Kanji ~1.660 XP, Kosakata ~1.205 XP, Kana ~1.135 XP per minggu.',
      'Yang rutin 7 hari di Kosakata tetap bisa mengalahkan yang bolong 2 hari di Kanji.',
      'Di tab Minggu Ini & Total XP, kamu bisa pakai filter modul untuk bersaing sesama modulmu.',
    ],
  },
  {
    q: 'Kalau semua bab sudah tamat dan tinggal menunggu jadwal FSRS, apakah masih bisa dapat XP?',
    points: [
      'Bisa! Dari Flashcard saja maks. +20 XP/hari (+140 XP/minggu).',
      'Ditambah bonus hadir (+70 XP/minggu jika ≥ 10 kartu/hari) dan bonus tuntas ulangan (+15 XP).',
      'Batas bonus bab reset tiap 00:00 WIB kalau kamu ingin mengulang Quiz.',
    ],
  },
  {
    q: 'Berapa lama waktu yang dibutuhkan untuk mencapai Diamond League?',
    points: [
      'Paling cepat 3 minggu (Bronze → Silver → Gold → Diamond).',
      'Setiap Senin maksimal naik 1 tingkat liga.',
      'Ruangan ≥ 5 orang: masuk 20% teratas (min. 150 XP). Ruangan 1–4 orang: target ≥ 300 XP.',
    ],
  },
  {
    q: 'Kalau sempat telat 1 hari mengerjakan kartu jatuh tempo, apakah bonus +15 XP langsung hangus?',
    points: [
      'Tidak langsung hangus — ini adalah Bonus Tuntas Ulangan (0 Tunggakan).',
      'Selesaikan minimal 10 soal minggu itu dan bereskan semua kartu jatuh tempo sebelum Minggu 23:59 WIB.',
      'Begitu 0 tunggakan tercapai, bonus +15 XP langsung cair dan terkunci.',
    ],
  },
]

export default function LeaderboardGuide() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="w-full space-y-5 pb-8"
    >
      {/* Header */}
      <section className="space-y-2 pb-3 border-b border-line">
        <h1 className="text-xl sm:text-2xl font-extrabold text-ink tracking-tight m-0">
          Panduan Papan Peringkat &amp; XP
        </h1>
        <p className="text-xs sm:text-sm text-muted m-0 leading-relaxed">
          Baru pertama kali melihat <strong>XP</strong> dan <strong>Liga</strong>? Baca dulu <strong>Bagian A</strong> di bawah — cukup 1 menit untuk paham. Kalau ingin tahu rincian angkanya, lanjut ke <strong>Bagian B</strong>.
        </p>
      </section>

      {/* ======================================================= */}
      {/* BAGIAN A: PENGENALAN MUDAH UNTUK YANG BARU MASUK        */}
      {/* ======================================================= */}
      <div className="flex items-center gap-2 pt-1">
        <span className="badge badge-accent badge-sm font-extrabold">Bagian A</span>
        <span className="text-sm sm:text-base font-extrabold text-ink">
          Paham Cepat dalam 1 Menit (Untuk Pemula)
        </span>
      </div>

      {/* Pengertian Sederhana */}
      <section className="bg-accent/10 border border-accent/35 rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="space-y-1">
          <div className="text-sm sm:text-base font-extrabold text-ink">
            Apa itu XP dan Liga?
          </div>
          <p className="text-xs sm:text-sm text-ink/90 m-0 leading-relaxed">
            <strong>XP</strong> itu seperti <strong>poin semangat belajarmu</strong>. Setiap selesai latihan atau kuis, kamu otomatis dapat XP. Semakin rajin kamu belajar tiap minggu, peringkatmu makin tinggi dan kamu bisa naik ke <strong>Liga</strong> berikutnya (mulai dari <strong>🥉 Bronze</strong> sampai <strong>💎 Diamond</strong>).
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="bg-panel border border-line rounded-xl p-3.5 space-y-1">
            <div className="text-xs sm:text-sm font-bold text-ink">1️⃣ Latihan seperti biasa</div>
            <p className="text-[11px] sm:text-xs text-muted m-0 leading-relaxed">
              Pilih materi yang sedang kamu pelajari (Kana, Kosakata, atau Kanji). Asal minimal separuh jawabanmu benar, XP langsung masuk otomatis.
            </p>
          </div>
          <div className="bg-panel border border-line rounded-xl p-3.5 space-y-1">
            <div className="text-xs sm:text-sm font-bold text-ink">2️⃣ Sedikit tiap hari lebih bagus</div>
            <p className="text-[11px] sm:text-xs text-muted m-0 leading-relaxed">
              Kamu tidak perlu memaksakan ratusan soal dalam satu hari. Belajar rutin sebentar-sebentar setiap hari justru menghasilkan poin lebih besar.
            </p>
          </div>
          <div className="bg-panel border border-line rounded-xl p-3.5 space-y-1">
            <div className="text-xs sm:text-sm font-bold text-ink">3️⃣ Bereskan pengingat ulangan</div>
            <p className="text-[11px] sm:text-xs text-muted m-0 leading-relaxed">
              Kalau ada kartu yang waktunya diulang, selesaikan sampai tuntas. Selain bikin hafalan makin nempel, kamu juga dapat bonus poin mingguan.
            </p>
          </div>
          <div className="bg-panel border border-line rounded-xl p-3.5 space-y-1">
            <div className="text-xs sm:text-sm font-bold text-ink">4️⃣ Cek naik liga tiap Senin</div>
            <p className="text-[11px] sm:text-xs text-muted m-0 leading-relaxed">
              Kamu bersaing di kelas kecil maksimal 25 orang. Setiap Senin dini hari, yang paling rajin naik liga dan semua mulai minggu baru dari 0 XP.
            </p>
          </div>
        </div>
      </section>

      {/* Kenalan 3 Tab */}
      <section className="bg-panel border border-line rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs">
        <h2 className="text-sm sm:text-base font-extrabold text-ink m-0">
          Kenalan dengan 3 Tab di Papan Peringkat
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          <div className="bg-bg/70 border border-line rounded-xl p-3 space-y-1">
            <div className="font-bold text-ink">🏟️ Liga</div>
            <p className="text-muted m-0 leading-relaxed">
              Kelas kecilmu sendiri (maks. 25 orang) untuk seru-seruan naik tingkat setiap hari Senin.
            </p>
          </div>
          <div className="bg-bg/70 border border-line rounded-xl p-3 space-y-1">
            <div className="font-bold text-ink">🌍 Minggu Ini</div>
            <p className="text-muted m-0 leading-relaxed">
              Peringkat <strong>semua orang</strong> minggu ini. Bisa difilter per pelajaran (Kana, Kosakata, Kanji) atau per level.
            </p>
          </div>
          <div className="bg-bg/70 border border-line rounded-xl p-3 space-y-1">
            <div className="font-bold text-ink">🏆 Total XP</div>
            <p className="text-muted m-0 leading-relaxed">
              Jumlah seluruh XP kamu sejak hari pertama belajar. <strong>Tidak pernah berkurang atau kembali ke nol.</strong>
            </p>
          </div>
        </div>
      </section>

      {/* ======================================================= */}
      {/* BAGIAN B: RINCIAN LENGKAP & ATURAN DETAIL               */}
      {/* ======================================================= */}
      <div className="flex items-center gap-2 pt-3 border-t border-line">
        <span className="badge badge-neutral badge-sm font-extrabold">Bagian B</span>
        <span className="text-sm sm:text-base font-extrabold text-ink">
          Rincian Angka &amp; Aturan Lengkap
        </span>
      </div>

      {/* 1. Poin per Pelajaran */}
      <section className="bg-panel border border-line rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs">
        <div className="space-y-1.5">
          <h2 className="text-sm sm:text-base font-extrabold text-ink m-0">
            1. Poin XP dari Setiap Pelajaran
          </h2>
          <p className="text-[11px] sm:text-xs text-muted m-0">
            Selain XP dari tiap jawaban benar, kamu bisa dapat <strong>bonus nilai</strong> kalau jawabanmu rapi (≥ 90% atau 100% benar):
          </p>
          <ul className="m-0 pl-4 text-[11px] sm:text-xs text-muted space-y-0.5 leading-relaxed">
            <li>
              <strong>Setiap {MIN_BONUS_CARDS} soal dalam 1 sesi = 1× bonus</strong> (10–19 soal dapat 1× bonus, 20–29 soal dapat 2× bonus, dst. Sisa di bawah 10 soal tidak digabung ke sesi berikutnya).
            </li>
            <li>
              <strong>Maksimal {DAILY_MAX_BONUSES}× bonus per hari</strong> (khusus Quiz &amp; ketik Kana, selama belum lewat batas 100 jawaban benar hari itu).
            </li>
            <li>
              <strong>Khusus Kosakata &amp; Kanji:</strong> tiap bab hanya memberi bonus <strong>1 kali sehari</strong> — lanjutkan ke bab lain untuk mendapat bonus lagi.
            </li>
          </ul>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {MODULE_XP_ROWS.map((row) => (
            <div key={row.name} className="bg-bg/70 border border-line rounded-xl p-3.5 space-y-2">
              <div>
                <div className={`text-sm font-extrabold ${row.colorClass}`}>{row.name}</div>
                <div className="text-[11px] text-muted">{row.subtitle}</div>
              </div>
              <div className="space-y-1 text-xs text-muted">
                <div className="flex items-center justify-between gap-2">
                  <span>Tiap jawaban benar</span>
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
              <div className="pt-2 border-t border-line/60 text-[11px] font-semibold text-ink">
                {row.example}
              </div>
            </div>
          ))}
        </div>

        <div className="text-[11px] sm:text-xs text-muted bg-bg/60 border border-line rounded-xl px-3.5 py-2.5 leading-relaxed">
          <strong className="text-ink">Flashcard FSRS (terpisah):</strong> <strong>1 XP/kartu ingat</strong> hingga maks. <strong>{DAILY_MAX_FLASHCARD_XP} XP/hari</strong> (tanpa bonus akurasi) dan <strong>tidak memotong</strong> kuota 50/100 Quiz. Sesi dengan akurasi &lt; 50% menghasilkan <strong>0 XP</strong>.
        </div>
      </section>

      {/* 2. Kuota Harian & Bonus */}
      <section className="bg-panel border border-line rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs">
        <h2 className="text-sm sm:text-base font-extrabold text-ink m-0">
          2. Kuota Harian &amp; Bonus Mingguan (Reset 00:00 WIB)
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          <div className="bg-accent/10 border border-accent/40 rounded-xl p-3.5 space-y-1">
            <div className="font-extrabold text-good">1–{DAILY_FULL_XP_CORRECT} benar (Quiz/Kana)</div>
            <div className="text-base font-black text-ink">100% XP Penuh</div>
            <p className="text-[11px] text-muted m-0 leading-relaxed">
              5×10 soal atau 1×50 soal hasilnya sama (Kosakata &amp; Kanji: untuk bab berbeda).
            </p>
          </div>
          <div className="bg-warning/10 border border-warning/40 rounded-xl p-3.5 space-y-1">
            <div className="font-extrabold text-amber-500">51–{DAILY_REDUCED_XP_CORRECT} benar (Quiz/Kana)</div>
            <div className="text-base font-black text-ink">30% XP</div>
            <p className="text-[11px] text-muted m-0 leading-relaxed">
              XP dasar per jawaban menjadi 30%; bonus nilai tetap penuh selama jatah 5×/hari masih ada.
            </p>
          </div>
          <div className="bg-bg/70 border border-line rounded-xl p-3.5 space-y-1">
            <div className="font-extrabold text-muted">101+ benar (Quiz/Kana)</div>
            <div className="text-base font-black text-ink">0 XP (FSRS Aman)</div>
            <p className="text-[11px] text-muted m-0 leading-relaxed">
              Bonus juga berhenti. Hafalan &amp; jadwal ulang tetap tersimpan normal!
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <div className="bg-bg/70 border border-line rounded-xl p-3.5 space-y-1">
            <div className="font-bold text-ink">📅 Bonus Hadir Harian (+10 XP)</div>
            <p className="text-muted m-0 leading-relaxed">
              Selesaikan minimal <strong>1 sesi berisi ≥ 10 soal</strong> (akurasi ≥ 50%) hari itu. Seminggu penuh = <strong>+70 XP</strong>.
            </p>
          </div>
          <div className="bg-bg/70 border border-line rounded-xl p-3.5 space-y-1">
            <div className="font-bold text-ink">✅ Bonus Tuntas Ulangan (+{FSRS_ON_TIME_BONUS_XP} XP, Terkunci)</div>
            <p className="text-muted m-0 leading-relaxed">
              Kerjakan minimal 10 soal latihan/kuis minggu ini dan bereskan semua kartu jatuh tempo hingga <strong>0 tunggakan FSRS</strong> (walau yang jatuh tempo kurang dari 10, tetap dapat!). Bonus langsung terkunci sampai Senin.
            </p>
          </div>
        </div>
      </section>

      {/* 3. Liga & Tabel Pembulatan 20% */}
      <section className="bg-panel border border-line rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs">
        <div className="space-y-0.5">
          <h2 className="text-sm sm:text-base font-extrabold text-ink m-0">
            3. Aturan Liga, Pembagian Ruangan &amp; Nilai Seri
          </h2>
          <p className="text-[11px] sm:text-xs text-muted m-0 leading-relaxed">
            Setiap Senin, ruangan dibentuk dari peserta minggu lalu: <strong>1–25 orang</strong> berada di <strong>1 ruangan</strong> (24 orang = 1 ruangan), dan mulai <strong>26 orang</strong> dibagi rata (misal 26 orang menjadi <strong>13 + 13</strong>). Peserta susulan masuk ruangan paling sepi (atau dibuatkan ruangan baru jika semua sudah penuh 25 orang).
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {LEAGUE_TIERS.map((tier) => (
            <div key={tier.name} className={`rounded-xl border p-3 space-y-1 text-center ${tier.accent}`}>
              <img
                src={tier.iconUrl}
                alt={`Liga ${tier.name}`}
                className="w-8 h-8 sm:w-9 sm:h-9 mx-auto object-contain"
              />
              <div className="text-xs font-extrabold text-ink">{tier.name}</div>
              <p className="text-[10px] sm:text-[11px] text-muted m-0 leading-snug">{tier.desc}</p>
            </div>
          ))}
        </div>

        <div className="overflow-x-auto">
          <table className="table table-xs sm:table-sm w-full">
            <thead>
              <tr className="text-muted">
                <th>Ukuran Ruangan</th>
                <th>Aturan Naik / Turun (Pembulatan ke bawah / 20%)</th>
              </tr>
            </thead>
            <tbody className="text-xs">
              {ROUNDING_ROWS.map((r) => (
                <tr key={r.size}>
                  <td className="font-semibold text-ink">{r.size}</td>
                  <td className="text-muted">{r.quota}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="text-[11px] sm:text-xs text-muted m-0 leading-relaxed">
          Syarat naik di ruangan ≥ 5 orang adalah minimal <strong>{LEAGUE_MIN_PROMOTE_XP} XP</strong>. Di atas <strong>Bronze</strong>, peserta dengan <strong>0 XP otomatis turun 1 liga</strong> di ukuran ruangan berapa pun (dan mengisi jatah turun 20% lebih dulu). Khusus <strong>Bronze</strong> tidak ada yang turun, dan <strong>Diamond</strong> tidak ada promosi lagi. Jika XP sama (seri): <strong>(1) akurasi minggu ini lebih tinggi</strong>, lalu <strong>(2) siapa yang lebih dulu mencapai skor tersebut</strong>.
        </p>
      </section>

      {/* 4. FAQ (DaisyUI Accordion) */}
      <section className="bg-panel border border-line rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs">
        <h2 className="text-sm sm:text-base font-extrabold text-ink m-0">
          4. Pertanyaan yang Sering Ditanyakan
        </h2>
        <div className="space-y-2">
          {FAQ_ITEMS.map((item, idx) => (
            <div
              key={item.q}
              className="collapse collapse-arrow bg-base-100 border border-base-300"
            >
              <input
                type="radio"
                name="my-accordion-2"
                defaultChecked={idx === 0}
                aria-label={item.q}
              />
              <div className="collapse-title font-semibold text-xs sm:text-sm text-ink">
                {item.q}
              </div>
              <div className="collapse-content text-xs sm:text-sm text-muted">
                <ul className="m-0 pl-4 space-y-1 leading-relaxed">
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
          className="btn btn-sm sm:btn-md bg-accent hover:opacity-90 text-white border-0 rounded-xl font-bold px-6 no-underline"
        >
          ← Kembali ke Papan Peringkat
        </Link>
      </div>
    </motion.div>
  )
}
