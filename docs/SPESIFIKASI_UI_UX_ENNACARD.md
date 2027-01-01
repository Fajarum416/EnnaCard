# Spesifikasi Fungsional & UI/UX Lengkap Aplikasi EnnaCard (100% Blueprint)

Dokumen ini adalah **spesifikasi antarmuka & fungsional lengkap (100%)** dari aplikasi **EnnaCard** — mencakup seluruh **token desain aktual (DaisyUI v5 Light/Dark)**, **peta rute lengkap**, **shell navigasi**, setiap **halaman siswa & panel admin**, seluruh **tombol, input, filter, form, drawer, modal, format impor Excel**, hingga **interaksi mikro, shortcut keyboard, audio/TTS, dan perilaku native Android**.

> Dokumen ini dirancang sebagai **acuan resmi UI/UX, handover teknis, serta konteks referensi lengkap** agar siap digunakan baik oleh desainer, developer, maupun model AI untuk menjawab pertanyaan sedetail apa pun mengenai aplikasi EnnaCard.

---

## 1. Gambaran Umum, Peran Pengguna & Sistem Desain Aktual

### 1.1 Identitas & Peran Pengguna
- **Nama Aplikasi:** EnnaCard (`appId: com.ennacard.app`)
- **Tujuan:** Aplikasi belajar bahasa Jepang (**Hiragana**, **Katakana**, **Kosakata JLPT N5 & N4**, **Kanji JLPT N5, N4 & JFT Kerja**) dengan **Flashcard FSRS-7**, **Latihan Ketik Romaji**, **Quiz Interaktif**, **Kompetisi Liga Mingguan (XP)**, dan **Panel Admin/Sensei**.
- **Platform:** Web PWA (`standalone`, `portrait-primary`, *offline-first*) & Android Native (Capacitor 7).
- **3 Peran / Mode:**
  1. **Tamu (Guest):** Tidak login. Penuh Hiragana & Katakana + Bab 1 tiap level Kosakata & Kanji. Tidak masuk Papan Peringkat.
  2. **Siswa Login (`role = 'user'`):** Akses penuh seluruh materi, sinkron cloud, masuk Papan Peringkat & Liga Mingguan, Dashboard Progres, Kustomisasi Profil, Tur Panduan Profil, dan notifikasi FSRS Android.
  3. **Admin / Sensei (`role = 'admin'`):** Akses Panel Admin (`/admin/*`) dengan pembaruan *live* Realtime. Otomatis disembunyikan dari daftar Papan Peringkat (*Mode Pantau Admin*).

### 1.2 Sistem Desain Aktual (Tailwind CSS v4 + DaisyUI v5 + Lucide React)
- **Framework UI:** Tailwind CSS v4 + **DaisyUI v5** + **Lucide React** (ikon) + **Motion** (transisi & *spring animation*).
- **Tipografi (`src/styles/index.css`):**
  - Display: `"Plus Jakarta Sans", "DM Sans", sans-serif`
  - Sans / Body: `"DM Sans", "Plus Jakarta Sans", sans-serif`
  - Bahasa Jepang (`font-jp`): `"Noto Sans JP", "DM Sans", sans-serif`
  - Angka & Kode (`font-mono tabular-nums`): `"JetBrains Mono", ui-monospace, monospace`
- **Palet Warna Tema Light & Dark:**

| Token DaisyUI / CSS | Tema Terang (`light`, default) | Tema Gelap (`dark`) | Penggunaan Utama |
| :--- | :---: | :---: | :--- |
| `--color-base-100` (`--panel`) | `#ffffff` | `#131926` | Permukaan kartu, navbar, modal |
| `--color-base-200` (`--bg`) | `#f7f8fa` | `#0b0f17` | Latar belakang halaman utama |
| `--color-base-300` (`--line`) | `#e4e7ec` | `#242d3e` | Garis tepi (border), divider |
| `--color-base-content` (`--ink`) | `#101828` | `#f2f4f7` | Teks utama |
| `--muted` | `#667085` | `#98a2b3` | Teks sekunder / keterangan |
| `--color-primary` | `#2563eb` | `#3b82f6` | Aksi utama, tombol CTA, highlight aktif |
| `--color-secondary` | `#4f46e5` | `#6366f1` | Aksen sekunder (mis. modul Kanji) |
| `--color-accent` | `#0284c7` | `#38bdf8` | Aksen pendukung (bar Flashcard/Kartu) |
| `--color-success` (`--ok`) | `#059669` | `#10b981` | Jawaban benar, hafal kuat, zona promosi |
| `--color-warning` | `#d97706` | `#f59e0b` | Jatuh tempo, kuota 30%, streak, status dot Home |
| `--color-error` (`--bad`) | `#dc2626` | `#ef4444` | Jawaban salah, kuota habis, zona degradasi, aksi destruktif |

- **Radius & Layout:** `--radius-box: 1rem`, `--radius-field: 0.75rem`, `--radius-selector: 0.75rem`, `--border: 1px`. Kontainer halaman siswa `max-w-[1200px]` dengan *breakpoint* utama **Mobile-first (`< 640px` / `< sm`)**, Tablet (`sm`–`lg`), dan Desktop (`≥ 1024px` / `lg+`).
- **Efek Khusus:** Kelas aura bingkai peringkat (`aura-rainbow` untuk `#1`, `aura-silver` untuk `#2`, `aura-bronze` untuk `#3`, serta bingkai kustom `primary`/`sakura`/`emerald`/`amber`), kartu **3D Flip** iOS-safe (`preserve-3d` & `backface-visibility`), dan animasi **DaisyUI `skeleton` shimmer**.

---

## 2. Peta Rute Lengkap (`src/App.tsx`)

| Rute | Halaman / Komponen | Akses | Top Navbar (Mobile) | Mobile Dock |
| :--- | :--- | :--- | :---: | :---: |
| *(Gate)* | `WelcomeGate` (bila belum login & bukan tamu) | Publik | Sembunyi | Sembunyi |
| *(Gate)* | `OnboardingPage` (bila login baru & `onboardingCompleted = false`) | Siswa baru | Sembunyi | Sembunyi |
| `/` | `Portal` (Beranda) | Semua | Tampil | Tampil |
| `/hiragana` → `/hiragana/flashcard` | Redirect → `Home` (`script="hiragana", mode="char"`) | Semua | Tampil | Tampil |
| `/hiragana/word` | `Home` (`script="hiragana", mode="word"`) | Semua | Tampil | Tampil |
| `/katakana` → `/katakana/flashcard` | Redirect → `Home` (`script="katakana", mode="char"`) | Semua | Tampil | Tampil |
| `/katakana/word` | `Home` (`script="katakana", mode="word"`) | Semua | Tampil | Tampil |
| `/practice/:script` | `Practice` (Sesi Ketik Kana; `?due=1` opsional) | Semua | **Sembunyi** | **Sembunyi** |
| `/vocab` | `VocabHome` (`?level=n5\|n4`) | Semua | Tampil | Tampil |
| `/vocab/:level/:chapter` | `VocabPractice` (`?mode=quiz`, `?due=1` opsional) | Bab 1 (Tamu) / Penuh | **Sembunyi** | **Sembunyi** |
| `/kanji` | `KanjiHome` (`?level=n5\|n4\|jft`) | Semua | Tampil | Tampil |
| `/kanji/:level/:chapter` | `KanjiPractice` (`?mode=quiz`, `?due=1` opsional) | Bab 1 (Tamu) / Penuh | **Sembunyi** | **Sembunyi** |
| `/leaderboard` | `Leaderboard` | Login (Tamu lihat ajakan) | Tampil | Tampil |
| `/leaderboard/guide` | `LeaderboardGuide` | Semua | Tampil | Tampil |
| `/dashboard` | `UserDashboard` | Login | Tampil | Tampil |
| `/profile` | `Profile` | Login | Tampil | Tampil |
| `/admin` | `AdminLayout` → `AdminOverview` | **Admin** | Layout Admin | Sembunyi |
| `/admin/users` | `AdminUsers` | **Admin** | Layout Admin | Sembunyi |
| `/admin/users/:id` | `AdminUserDetail` | **Admin** | Layout Admin | Sembunyi |
| `/admin/vocab` | `AdminVocab` | **Admin** | Layout Admin | Sembunyi |
| `/admin/kanji` | `AdminKanji` | **Admin** | Layout Admin | Sembunyi |
| `/admin/settings` | `AdminSettings` | **Admin** | Layout Admin | Sembunyi |
| `*` | Redirect otomatis ke `/` | Semua | — | — |

---

## 3. Navigasi Global (Shell Aplikasi)

> Tidak ditampilkan di `WelcomeGate`, `OnboardingPage`, dan Panel Admin (`/admin/*`).

### A. Header / Top Navbar (Halaman Siswa)
- **Aturan Otomatis Sembunyi (Mobile `< sm`):** Disembunyikan saat berada di rute sesi fokus (`/practice/:script`, `/vocab/:level/:chapter`, `/kanji/:level/:chapter`).
- **Kiri:** **Logo EnnaCard** (`logo light.svg` / `logo dark.svg`) → klik kembali ke `/` (dilindungi *quiz leave guard*).
- **Tengah (Desktop `lg+`):**
  - `Beranda` (`/`)
  - Dropdown **`Hiragana`** *(jika modul aktif)*: `Flashcard Hiragana`, `Kata Hiragana`
  - Dropdown **`Katakana`** *(jika modul aktif)*: `Flashcard Katakana`, `Kata Katakana`
  - Dropdown **`Kosakata`** *(jika modul aktif)*: `JLPT N5`, `JLPT N4`
  - Dropdown **`Kanji`** *(jika modul aktif)*: `JLPT N5`, `JLPT N4`, `JFT Kerja`
- **Kanan (Desktop & Mobile):**
  - **Ikon Admin (Perisai)** *(khusus role Admin)* → `/admin`
  - **Ikon Papan Peringkat (Piala)** *(khusus Mobile `< sm` & user login)* → `/leaderboard`
  - **Ikon Dashboard Progres (Grafik)** *(khusus Desktop `sm+` & user non-admin)* → `/dashboard`
  - **Menu Profil (Avatar)** *(jika login)* → dropdown (`w-64`):
    - Header: Nama tampilan, badge status (`Aktif` / `Admin`), email.
    - Menu: `Profil Saya` (`/profile`), `Panduan Fitur Profil` *(khusus non-admin, memutar ulang tur profil dari `/`)*, `Dasbor Admin` *(khusus admin)*, `Info & Panduan` *(khusus mobile → `/leaderboard/guide`)*.
    - Baris **`Tema & Suara`**: `ThemeToggle` (Terang/Gelap) + tombol `swap` **Audio & SFX** (`Volume2` / `VolumeX`).
    - Tombol **`Keluar`** (teks merah → modal konfirmasi).
  - **Mode Tamu (Belum Login):** `ThemeToggle` + tombol **`Masuk`** (membuka `GoogleSignInModal` atau OAuth langsung) + kartu tooltip pengingat mode tamu (klik teks untuk masuk, tombol `✕` untuk tutup).

### B. Bottom Navigation Bar / Mobile Dock (Khusus Mobile `< sm`)
- **Tab Dinamis (maks. 5 tab):** `Home` (`/`), `Kana` (`/hiragana/flashcard` atau `/katakana/flashcard`), `Kosakata` (`/vocab`), `Kanji` (`/kanji`), `Dashboard` (`/dashboard`, khusus login non-admin).
- **Indikator Titik Status (*Status Dot*):**
  - `Home`: titik **kuning** (`status-warning`) bila ada jatuh tempo FSRS atau `todayQuizCorrect === 0`.
  - `Kana` / `Kosakata` / `Kanji`: titik **merah** (`status-error`) bila ada kartu jatuh tempo di modul terkait; titik **biru** (`status-info`) di `Kosakata`/`Kanji` bila terdapat bab baru yang belum dibuka (jika tidak ada jatuh tempo).
- **Sembunyi Otomatis:** Di `/admin/*`, `/practice/:script`, `/vocab/:level/:chapter`, dan `/kanji/:level/:chapter`.

### C. Modal, Overlay & Notifikasi Global
- **`GoogleSignInModal`:** Tombol Google Identity Services + tombol fallback OAuth Supabase.
- **`ConfirmModal` Keluar Akun:** Tombol `Keluar` (danger) & `Batal`.
- **`ConfirmModal` Hapus Akun:** Tombol `Hapus Akun` (danger) & `Tutup`.
- **`ProfileTourOverlay` (Tur Panduan Profil — 11 Langkah):**
  - Urutan langkah: `intro` (aturan Tour Lock) → `home-profile` → `profile-style-btn` → `modal-preview` → `modal-rank-preview` → `modal-banner` *(wajib pilih banner)* → `modal-frame` *(wajib pilih bingkai)* → `modal-save` → `profile-bio` → `nav-leaderboard` → `leaderboard-result`.
  - Menggunakan *4-panel spotlight cutout* untuk langkah interaktif dan *full blocker* untuk langkah penjelasan; memblokir `Escape` & rute di luar target; otomatis jeda saat Modal Crop terbuka (`[data-tour-pause="crop-modal"]`).
- **`ToastContainer`:** Notifikasi toast (`info`, `success`, `warning`, `error`) + **Toast Pengingat FSRS Jatuh Tempo** berisi tombol pintasan langsung ke bab yang jatuh tempo.
- **`InstallPrompt`:** Banner ajakan instalasi PWA di browser yang mendukung `beforeinstallprompt`.

---

## 4. Daftar Halaman Siswa / Umum

### 4.1 Halaman Sambutan (`WelcomeGate`)
- **Konten:** Logo EnnaCard, badge *"Belajar Bahasa Jepang Offline & Cloud"*, judul & deskripsi singkat, 3 poin keunggulan (`あ` Kana, `語` Kosakata, `漢` Kanji).
- **Kontrol:** `ThemeToggle` (kanan atas), tombol utama **`Masuk dengan Google`** (loading: *"Menghubungkan ke Google..."*), tombol sekunder **`Coba sebagai Tamu`**.

### 4.2 Halaman Onboarding Awal (`/onboarding`)
*3 langkah dengan progress stepper bar untuk akun Google baru.*
- **Langkah 1 — Kenalan Dulu Yuk!:** Foto profil klik-upload (maks. 15 MB → `ImageCropModal` bulat `256×256` WebP), input `Nama Panggilan / Siswa` (maks. 60 karakter), input `Nama Guru / Sensei` *(opsional, maks. 80 karakter)*, tombol `Lanjut →`.
- **Langkah 2 — Sekarang di Level Mana?:** 4 kartu *single-select*: `Pemula (Dari Nol)`, `JLPT N5 (Dasar)`, `JLPT N4 (Menengah Awal)`, `JFT / Persiapan Kerja`, tombol `← Kembali`, `Lanjut →`.
- **Langkah 3 — Sudah Paham Sampai Mana?:** 3 tombol preset cepat (`Belum lancar Kana`, `Sudah paham Kana`, `Fokus Kanji saja`), 4 kartu toggle modul (`Hiragana`, `Katakana`, `Kosakata`, `Kanji`; min. 1 wajib aktif), tombol `← Kembali`, `Simpan & Mulai Belajar`.

### 4.3 Beranda / Portal (`/`)
- **Baris Chip Atas:** Chip `🔥 X hari` *(streak)*, tombol **`Panduan`** *(toggle panel panduan 3 langkah)*, tombol **`🏆 Peringkat`** *(desktop)*.
- **Kartu `Kuota XP Hari Ini` & `Misi Harian`** *(siswa login non-admin)*:
  - Header `Kuota XP Hari Ini`, `Reset 00:00 WIB`, tautan `Aturan →` (`/leaderboard/guide`).
  - **3 Progress Bar 1 Baris (penuh → kosong):**
    1. **`Quiz`**: `X/50` (100% XP) → `X (30%)` → teks merah **`Habis`**
    2. **`Bonus`**: `X/5` → teks merah **`Habis`**
    3. **`Kartu`** *(Flashcard FSRS)*: `X/20` → teks merah **`Habis`**
  - **Checklist `Misi Harian` (`X/3 selesai`):** `Hadir hari ini`, `1 Quiz selesai`, `Ulang jatuh tempo` (menampilkan misi yang tersisa atau banner hijau `Semua misi harian selesai!`). *Loading:* Skeleton 3 bar.
- **Mini League Strip (1 Baris)** *(siswa login non-admin)*: Medali SVG liga, nama liga (`Liga Perunggu`/`Perak`/`Emas`/`Berlian`), `#peringkat`, selisih XP ke `#(X-1)` atau `Memimpin grup!`, panah kanan → `/leaderboard`.
- **Seksi Hero (Kondisional):**
  - *Pemula (0 kartu dipelajari):* Kartu **`Mulai Cepat`** dengan 1–3 tombol modul aktif.
  - *Pengguna aktif:* 2 kartu berdampingan:
    1. **Kartu `Waktunya Ulang`:** Stiker kondisi (dari Admin `home_due`/`home_no_due`), jumlah jatuh tempo atau hitung mundur *live*, chip antrean per bab, tombol utama `Mulai Ulang Sekarang →`.
    2. **Kartu `Langkah Berikutnya`:** Rekomendasi materi baru cerdas (tag, badge, judul, subjudul, tombol CTA) atau ucapan tuntas + tombol `Buka Progres Lengkap` (`/dashboard`).
- **Panel Panduan `Cara Belajar & Fitur EnnaCard`** *(collapsible)*: 3 kartu ringkas + tombol `Tutup`.
- **Grid 4 Kartu Modul (`Hiragana`, `Katakana`, `Kosakata`, `Kanji`):**
  - *Mobile:* Grid `2×2` ringkas klik-langsung (ikon, nama, `%`, progress bar, `X ulang`).
  - *Desktop (`sm+`):* Kartu detail (`%`, `Hafal kuat X/Y`, `Dipelajari Z`, progress bar, tombol sub-level: `Daftar Huruf`/`Latihan Kata`/`Ulang (X)`, `N5 Dasar`/`N4 Lanjutan`, `N5`/`N4`/`JFT Kerja`).
- **Strip `Perlu Diperkuat`** *(jika ada kartu sering salah)*: Horizontal carousel + tautan `Analisis Lengkap →` (`/dashboard`).
- **Banner Sinkronisasi Tamu** *(Mode Tamu yang sudah punya progres)*: tombol `Masuk dengan Google`.

### 4.4 Pilih Dek Kana (`/hiragana/flashcard`, `/hiragana/word`, `/katakana/flashcard`, `/katakana/word`)
- **Baris Switcher Atas:** `SlidingTabs` Aksara (`Hiragana` | `Katakana`, bila keduanya aktif) + `SlidingTabs` Mode (`Huruf` | `Kata`).
- **Kontrol Kelompok Baris:** Tab **`Dasar`** (`a`–`n`) | **`Dakuten`** (`ga`–`pa`) | **`Yoon`** (`kya`–`pya`), indikator jumlah baris dipilih / kata aktif.
- **Grid Baris Huruf:** Toggle aktif/nonaktif per baris dengan pewarnaan penguasaan 5 tingkat (`none`, `weak`, `learning`, `almost`, `mastered`).
- **Tombol Aksi:** `Pilih Semua`, `Hapus Semua`, toggle **`Hanya yang Jatuh Tempo (SRS)`**, tombol **`Mulai Latihan`** → `/practice/:script`.

### 4.5 Sesi Latihan Ketik Kana (`/practice/:script`)
*Mode fokus (Top Navbar mobile & Mobile Dock disembunyikan).*
- **Header Sesi:** Tombol kembali, progress bar sesi, indikator benar/salah/sisa.
- **Kartu Soal:** Karakter/kata Jepang besar, tombol **Audio Pelafalan TTS (`ja-JP`)**, input teks romaji (khusus `を`/`ヲ` wajib `wo`), umpan balik instan benar/salah + SFX.
- **State Semua Jatuh Tempo Selesai:** Pesan selesai + tombol `Latih Semua Dek` & `Kembali ke Daftar`.
- **Layar Selesai:** Confetti, statistik Benar/Salah/Akurasi, **`SessionXpBadge`** *(estimasi `maks. +XX XP` + 2 mini bar `Sisa Quiz/Kana` & `Sisa Bonus` atau peringatan `0 XP` bila `< 50%`)*, daftar kesalahan, tombol `Ulangi Sesi`, `Ulangi Kesalahan` *(tetap mencatat FSRS & riwayat sesi)*, `Kembali`.

### 4.6 Daftar Bab Kosakata (`/vocab?level=n5|n4`)
- **Header:** Judul `Kosakata JLPT`, subjudul, `SlidingTabs` Level (`N5` | `N4`).
- **Grid Kartu Bab:** Nomor bab & level, jumlah kata, judul, deskripsi, `% hafal kuat`, `X ulang` jatuh tempo, **estimasi reward `+XX XP` / `0 XP`** *(memperhitungkan sisa kuota harian & `bonus_chapters_today`)*, progress bar, dan gembok Mode Tamu (hanya Bab 1 terbuka).
- **Tombol per Bab:** 2 tombol sejajar **`Flashcard`** dan **`Quiz`** (berikon centang hijau jika 100% hafal kuat), atau **`Masuk untuk Membuka`** jika terkunci.

### 4.7 Sesi Belajar Kosakata (`/vocab/:level/:chapter`)
*Mode fokus (Top Navbar mobile & Mobile Dock disembunyikan).*
- **Header:** Tombol kembali (dengan pengaman keluar jika Quiz aktif), judul bab, `SlidingTabs` Mode (`Flashcard` | `Quiz`).
- **Mode Flashcard (FSRS):**
  - Banner/toggle `Ulang Jatuh Tempo` vs `1 Bab Penuh`; toggle tampilkan/sembunyikan romaji depan.
  - **Kartu 3D Flip** (klik atau `Spasi`/`Enter`): Depan = kata Jepang + tombol TTS; Belakang = bacaan, romaji, arti, contoh kalimat + tombol modal detail penggunaan.
  - **`FsrsRatingBar` (grid 2×2):** `Lupa` (`btn-error`), `Sulit` (`btn-warning`), `Ingat` (`btn-primary`), `Mudah` (`btn-success`) — masing-masing menampilkan label interval pratinjau FSRS-7 (`1 mnt`, `10 mnt`, `4 hr`, dst.).
  - Navigasi `Sebelumnya` / `Flip` / `Berikutnya`.
  - **Layar Selesai Flashcard:** Ringkasan + **`SessionXpBadge`** (kuota Flashcard `X/20 XP`) + `Latihan Bebas (Ulangi Semua)`, `Kerjakan Quiz`, `Kembali ke Daftar Bab`.
- **Mode Quiz (Pilihan Ganda Variasi Arah):**
  - Setiap kata dalam bab muncul **1 kali per sesi** dengan arah soal bergilir (`Jepang → Arti`, `Arti → Jepang`, dan `Kanji → Bacaan` bila kata punya Kanji & bab punya ≥ 4 bacaan kana unik); romaji disembunyikan bila opsi berupa hiragana; 4 opsi jawaban (shortcut `1–4`).
  - Setiap jawaban langsung memperbarui FSRS (`gradeObjectiveResponse`), kecuali pada mode *Ulangi yang Salah* / *Hafalkan di Flashcard* (tidak mengubah FSRS maupun riwayat sesi).
  - **Layar Selesai Quiz:** Confetti, stiker hasil kuis (aturan Admin), statistik Benar/Salah/Akurasi, **`SessionXpBadge`** *(estimasi `maks. +XX XP` + mini bar sisa kuota harian)*, daftar kesalahan, tombol `Hafalkan di Flashcard`, `Ulangi yang Salah`, `Ulangi Semua`, `Daftar Bab`.
- **Modal:** Modal Detail Penggunaan Kata & Modal Konfirmasi Keluar Quiz (`Lanjut Quiz`, `Ya, Keluar Quiz`).

### 4.8 Daftar Bab Kanji (`/kanji?level=n5|n4|jft`)
- **Header:** Judul `Kanji`, subjudul, `SlidingTabs` Level (`N5` | `N4` | `JFT`).
- **Grid Kartu Bab:** Nomor bab & level, jumlah Kanji, judul, deskripsi, `% hafal kuat`, `X ulang` jatuh tempo, **estimasi reward `+XX XP` / `0 XP`** *(dihitung dari `countKanjiQuizQuestions` + sisa kuota harian + `bonus_chapters_today`)*, progress bar, dan gembok Mode Tamu.
- **Tombol per Bab:** Ikon **Unduh Ilustrasi Offline** (dengan progres `done/total` & status ter-cache), 2 tombol sejajar **`Flashcard`** dan **`Quiz`**, atau **`Masuk untuk Membuka`**.

### 4.9 Sesi Belajar Kanji (`/kanji/:level/:chapter`)
*Mode fokus (Top Navbar mobile & Mobile Dock disembunyikan).*
- **Header:** Tombol kembali (dengan pengaman keluar Quiz), judul bab, `SlidingTabs` Mode (`Flashcard` | `Quiz`).
- **Mode Flashcard (Pelajari Kartu Bebas — Tanpa Rating Bar FSRS):**
  - Kartu 3D Flip: Depan = Kanji besar + tombol TTS; Belakang = ilustrasi (`CachedImage`), Kanji + arti, badge `On:` & `Kun:`, *mnemonic*, dan daftar contoh kata.
  - Navigasi `Sebelumnya` / `Flip` / `Berikutnya` *(pembaruan jadwal FSRS Kanji dilakukan melalui Mode Quiz 3 Tahap)*.
- **Mode Quiz 3 Tahap:**
  - `KanjiStageStepper` + layar transisi `KanjiStageTransition` (`Lanjut`) + `KanjiCorrectOverlay`.
  - **Tahap 1 — Pencocokan (`Match`):** Grid target (gambar/arti) & bank kartu Kanji *drag-and-drop* / *tap-pair* tanpa teks *onyomi/kunyomi*.
  - **Tahap 2 — Pilihan Ganda (`Choice`):** 3 arah soal (Kanji → Arti, Kanji → Bacaan, Arti → Kanji) + 4 opsi (shortcut `1–4`) + ukuran teks adaptif.
  - **Tahap 3 — Merangkai Kata Majemuk (`Compound`):** Menyusun huruf Kanji menjadi kata majemuk (2–6 karakter).
  - **Penggabungan FSRS (Batch di Akhir Kuis):** Hasil per Kanji lintas tahap ditahan di memori selama kuis berlangsung dan dikirim sebagai **1 batch** hanya setelah seluruh tahapan selesai (`flushSession`). Jika Kanji salah di tahap mana pun, hasil akhirnya `again`; jika benar semua, rating diambil dari rata-rata waktu respon (`gradeObjectiveResponse`, faktor `0,65×` untuk Tahap `Compound`). Keluar di tengah jalan tidak menyimpan FSRS maupun riwayat sesi. Tombol `Ulangi yang Salah` tetap mencatat FSRS & riwayat sesi.
  - **Layar Selesai Quiz:** Confetti, stiker hasil kuis, statistik, **`SessionXpBadge`** *(estimasi `maks. +XX XP` + mini bar sisa kuota harian)*, jadwal review berikutnya, daftar kesalahan, tombol `Ulangi yang Salah` / `Ulangi Semua` / `Daftar Bab`.
- **Modal:** Konfirmasi Keluar Quiz (`Lanjut Quiz`, `Ya, Keluar Quiz` — menginformasikan bahwa sesi Quiz tidak akan tercatat).

### 4.10 Papan Peringkat (`/leaderboard`)
*Tamu melihat kartu ajakan `Gabung Liga Mingguan` dengan tombol `Masuk dengan Google` & `Kembali ke Home`.*
- **Header:** `Papan Peringkat`, hitung mundur `Reset [waktu]` (tab mingguan), tautan **`Aturan`** (`/leaderboard/guide`).
- **3 Tab Utama (`SlidingTabs`):** `Liga` | `Minggu Ini` | `Total XP`.
- **Filter Tambahan** *(tab `Minggu Ini` & `Total XP`, 1 baris)*: `SlidingTabs` Modul (`Semua` | `Kana` | `Kosakata` | `Kanji`) + Dropdown Level (`Semua Level`, `Pemula`, `JLPT N5`, `JLPT N4`, `JFT / Kerja`).
- **Kartu Info Liga (Accordion Inline)** *(tab `Liga`)*: Medali SVG, nama liga (`Liga Perunggu`/`Perak`/`Emas`/`Berlian`), `Ruang #X · Y/25 siswa`, daftar ruangan lain (*read-only*, badge `Ruanganmu`), auto-reset ke ruangan sendiri saat balik ke tab `Liga`, dan strip hasil minggu lalu (Promosi/Bertahan/Turun).
- **Banner Kondisional:** *Mode Pantau Admin*, *Sedang Mengintip Ruangan Lain* (`Kembali ke Ruanganmu`), dan *Banner Posisimu* (`#rank`, `Peringkat #X dari Y`, selisih XP ke `#(X-1)`, skor XP + sesi/hafal kuat di sisi kanan).
- **Podium Top 3 (`#2`, `#1` + mahkota, `#3`):** Menampilkan **strip banner profil** (atau gradien fallback), aura peringkat, avatar, nama, skor XP, medali liga *(tab global)*, level, dan sesi/hafal kuat.
- **Daftar `#4–#50`:** Peringkat, avatar, nama, `Kamu`, level (+ medali SVG di tab global), sesi/hafal kuat, **banner profil transparan di sisi kanan**, skor XP, plus divider **Zona Promosi (hijau)** & **Zona Degradasi (merah)**.
- **Loading & Empty:** Skeleton shimmer kustom (Kartu Liga, Banner Posisimu, Podium 3 kolom, 4 baris) & empty state `Mulai Belajar →`.
- **Modal Profil Peserta (`LeaderboardProfileModal`):**
  - Aura peringkat `#1–#3`, **Banner 3:1** + tombol `✕`, avatar bercincin warna peringkat (`#1` mahkota), medali & nama liga, nama + `#rank` + `Kamu`, **motto**, level, **nama guru**, streak.
  - **Grid `Ringkasan Performa` (5 sel):** Baris 1 = `Minggu Ini (XP)`, `Total XP`, `Akurasi (%)`; Baris 2 = `Total Sesi`, `Streak (hr)`.

### 4.11 Panduan Papan Peringkat & XP (`/leaderboard/guide`)
- **Bagian A — Paham Cepat 1 Menit:** Pengantar XP & Liga, grid 2×2 langkah cepat, penjelasan 3 Tab Papan Peringkat.
- **Bagian B — Aturan Lengkap:** Tabel XP per pelajaran, kuota harian (`1–50 = 100%`, `51–100 = 30%`, `101+ = 0 XP`, Flashcard `20 XP`, Bonus Hadir `+10 XP`, Bonus Tuntas FSRS `+15 XP`), aturan Liga 4 tier + tabel pembulatan `FLOOR 20%`, dan **12 FAQ Accordion**.
- **Tombol Bawah:** `← Kembali ke Papan Peringkat`.

### 4.12 Dashboard Progres Siswa (`/dashboard`)
- **Kartu Banner Profil Tersinkron** *(klik → `/profile`)*: Banner & aura bingkai aktif, avatar, nama, level, `#rank`, medali liga.
- **Strip 4 KPI Utama:** `Total XP` (+ minggu ini), `Streak Belajar` (`X/7 hari WIB`), `Hafal Kuat` (`X/Y · Z%`), `Jadwal FSRS`.
- **Grid Analitik 2 Kolom:**
  - *Kiri — `Konsistensi Mingguan`:* Status FSRS, kalender mini 7 hari (`Sen`–`Min` WIB), `DailyXpQuotaBars` (`Quiz`, `Bonus`, `Kartu`), dan `Progres per Modul`.
  - *Kanan — `Aktivitas Terakhir`:* Akurasi rata-rata `%`, daftar sesi terbaru lengkap `+XP` dengan *infinite scroll* / tombol `Muat lagi`.
- **Detail Penguasaan Materi (`SlidingTabs`):** `Kana` (heatmap + huruf lemah) | `Kosakata` (filter N5/N4, distribusi, kartu salah, progres bab) | `Kanji` (filter N5/N4/JFT, distribusi, kartu salah, progres bab).

### 4.13 Profil Pengguna (`/profile`)
- **Kartu Identitas Terpadu (`Live Identity Card`):**
  - Aura bingkai aktif, **Banner 3:1**, pojok kanan atas: **Medali Liga SVG** + menu `⋮` (`Edit Nama & Foto`, `Atur Tampilan`).
  - Avatar bulat dengan badge pensil + tombol **`Atur Tampilan`**, nama + `#rank` + peran (`Siswa`/`Admin`).
  - **Edit Motto/Bio Langsung (*Inline*):** Maks. 60 karakter (`Simpan` / `Batal`, `Escape` batal).
  - Grid identitas: `Guru / Sensei`, `Level Belajar`, `Divisi Liga`, `Email`, `Bergabung`, ringkasan `Modul:` aktif + status `Aktif`, tombol penuh **`Pengaturan`**.
- **Tombol Mandiri `Keluar Akun`** di bawah kartu.
- **Modal `Atur Tampilan Profil` ↔ `ImageCropModal` Banner (3:1, `720×240` WebP):** Sticky header/footer, Pratinjau Kartu Profil, Pratinjau Baris Peringkat `#4+`, `Default` + **5 preset banner** (`Sakura`, `Fuji`, `Shibuya`, `Matcha`, `Kintsugi`) + `Upload Sendiri` (maks. 15 MB), **6 bingkai kartu** (`Ikuti Peringkat`, `Polos`, `Biru`, `Sakura`, `Zamrud`, `Emas`).
- **Modal `Edit Profil` ↔ `ImageCropModal` Avatar (1:1 bulat, `256×256` WebP):** `Upload Foto` (maks. 15 MB), 6 avatar preset (`Kitsune`, `Sakura`, `Fuji`, `Neko`, `Daruma`, `Samurai`), input `Nama Lengkap`.
- **Modal `Pengaturan` Terpadu:** Input `Nama Guru / Sensei`, 4 tombol `Level Belajar`, 4 toggle `Modul Latihan Aktif`, tombol **`Buka Ulang Panduan Profil`** *(non-admin)*, tombol **`Hapus Akun`**, `Batal`, `Simpan`.

---

## 5. Daftar Halaman Panel Admin (`/admin/*`)

*Layout terpisah (`AdminLayout`) dengan sidebar kiri (desktop) / drawer menu (mobile), breadcrumb, tombol kembali ke aplikasi siswa / Logout, badge **`Live`** (Supabase Realtime), dan proteksi `role = 'admin'`.*

### Sidebar Navigasi Admin
`Ringkasan` (`/admin`) · `Daftar Pengguna` (`/admin/users`) · `Kelola Kosakata` (`/admin/vocab`) · `Kelola Kanji` (`/admin/kanji`) · `Setting` (`/admin/settings`).

### 5.1 Ringkasan Admin (`/admin`)
- **4 Kartu Metrik Utama (`stats`):** `Total Pengguna`, `Aktif Harian (DAU 24j)`, `Aktif Mingguan (WAU 7h)`, `Siswa Jatuh Tempo` (+ total kartu tertunda).
- **3 Kartu Ringkasan Modul:**
  1. `Hiragana & Katakana` (208 kartu, `% Hira`, `% Kata`, kartu `Tempo`, `sesi 7h`).
  2. `Kosakata (N5 & N4)` (jumlah bab/kata, `Kuat`, `Tempo`, `Sesi 7h`, tautan `Kelola →`).
  3. `Kanji (N5, N4 & JFT)` (jumlah bab/kanji, `Kuat`, `Tempo`, `Sesi 7h`, tautan `Kelola →`).
- **Tabel `Jadwal Review FSRS Siswa`:**
  - `SlidingTabs`: **`Sudah Lewat`** vs **`Jadwal Berikutnya`** + dropdown filter durasi keterlambatan / rentang jadwal berikutnya + tautan `Semua →` (`/admin/users`).
  - Kolom tabel: `#`, `Siswa`, `Total Tagihan`/`Status`, `Jatuh Tempo`/`Review Berikutnya`, `Kana`, `Kosakata`, `Kanji` (preview maks. 8 siswa + tombol tampilkan semua; klik menuju `/admin/users/:id`).
- **Top 10 Kesalahan Global:** `SlidingTabs` (`Semua` | `Kana` | `Kosakata` | `Kanji`).

### 5.2 Daftar Pengguna (`/admin/users`)
- **Toolbar Filter & Pencarian:**
  - Search bar: `Cari nama, email, atau ID...` (juga mencocokkan `teacher_name`).
  - 3 Dropdown Filter:
    1. **Peran:** `Semua Peran` | `Pengguna` | `Admin`
    2. **Status:** `Semua Status` | `Aktif` | `Nonaktif`
    3. **Jadwal FSRS:** `Semua Jadwal FSRS` | `Jatuh Tempo` | `Terjadwal (Aman)` | `Belum Ada Jadwal`
  - Penghitung `X/Y pengguna` & paginasi **15 pengguna per halaman**.
- **Tabel Pengguna:** Kolom `#`, `Pengguna` (avatar, nama, badge `Nonaktif`, email, badge level mengikuti override admin, nama Sensei), `Peran` (dropdown ubah peran langsung dengan modal konfirmasi; akun sendiri ditandai `Admin (Anda)`), `Progres Kana`, `Kosakata & Kanji` (`%`), `Jadwal FSRS`, `Login Terakhir`, dan tombol `Detail` → `/admin/users/:id`.

### 5.3 Detail Pengguna (`/admin/users/:id`)
- **Kartu Header Profil:** Avatar, nama, email, badge `Peran`, `Status`, `🔥 Beruntun`, `Level`, `Sensei`, `Modul` aktif, badge `Live`.
- **Menu Aksi (`⋮`):** `Reset Progres` (`reset_confirm_modal`), `Jadikan Admin / Pengguna` (`detail_role_confirm_modal`), `Aktifkan / Nonaktifkan Akun` (`status_confirm_modal`). *(Ubah peran & status disembunyikan untuk akun sendiri.)*
- **4 Progress Bar Penguasaan:** `Hiragana`, `Katakana`, `Kosakata`, `Kanji` + baris **Ringkasan Jadwal FSRS Live** (rincian Kana/Kosakata/Kanji jatuh tempo atau waktu review berikutnya).
- **Override Level Leaderboard** *(khusus non-admin)*: Badge `Otomatis (dari materi)` / `Manual (Admin)` + dropdown (`Otomatis`, `Pemula`, `JLPT N5`, `JLPT N4`, `JFT / Kerja`).
- **3 Tab Kategori Analitik (`SlidingTabs`):**
  1. `Hiragana & Katakana` (sub-tab Hiragana/Katakana heatmap & riwayat sesi ketik).
  2. `Kosakata` (filter level, distribusi/bab & riwayat sesi beserta detail kartu/rating).
  3. `Kanji` (filter level, distribusi/bab & riwayat sesi beserta rincian 3 tahap kuis).

### 5.4 Kelola Kosakata (`/admin/vocab`) & Kelola Kanji (`/admin/kanji`)
- **Navigasi & Daftar:** `SlidingTabs` Level (`N5`/`N4` untuk Kosakata; `N5`/`N4`/`JFT` untuk Kanji), daftar bab (tambah/edit/hapus bab, toggle publikasi), search kartu dalam bab, tombol **Tambah Kartu**, **Import Massal**, dan **Ekspor**.
- **`SlideOverDrawer` Tambah/Edit Kosakata (2 Langkah + Live Preview):**
  - *Langkah 1:* Level & Bab Tujuan (mendukung pindah bab), `Kana` *(wajib)*, `Romaji` *(opsional)*, `Arti Bahasa Indonesia` *(wajib)*, `Kanji` *(opsional)*, `Jenis Kata` (chip cepat + input bebas).
  - *Langkah 2:* `Contoh Kalimat (Jepang)`, `Arti Contoh Kalimat`, dan **Pratinjau Kartu Siswa** *real-time*.
- **`SlideOverDrawer` Tambah/Edit Kanji (3 Langkah + Live Preview):**
  - *Langkah 1:* Kategori & Bab Tujuan, `Huruf Kanji` *(wajib)*, `Arti Indonesia` *(wajib)*, `Onyomi`, `Kunyomi`.
  - *Langkah 2:* Upload & crop `Gambar Ilustrasi Kanji` (WebP/PNG/JPG/SVG + tombol hapus), textarea `Catatan Ingatan / Mnemonic`.
  - *Langkah 3:* Daftar dinamis `Contoh Kata` (`Kata`, `Bacaan`, `Arti`, tombol `+ Tambah Contoh` & hapus baris) + **Pratinjau Kartu Siswa** *real-time*.
- **`BulkImportDrawer` (3 Langkah):**
  - *Langkah 1 (Sumber Data):* Tab `Upload File` (`.xlsx`, `.xls`, `.csv`, `.tsv`, `.json`) vs `Tempel Teks Langsung` + tombol **Unduh Template** (`XLSX`, `CSV`, `JSON`).
  - *Langkah 2 (Pratinjau & Validasi):* Ringkasan jumlah `Baru` / `Duplikat` / `Error`, pilihan strategi duplikat (`Lewati` vs `Perbarui`), filter status baris, tabel pratinjau, tombol **Unduh Laporan Error (CSV)**.
  - *Langkah 3 (Hasil Import):* Progress bar penulisan batch & ringkasan jumlah ditambahkan/diperbarui/dilewati/error.

### 5.5 Pengaturan Admin (`/admin/settings`)
- **Bagian 1 — Stiker Home Siswa (`home_no_due` & `home_due`):** Unggah banyak stiker (PNG/JPG/WebP/GIF/APNG) via antrean `ImageCropModal`, hapus stiker individual, tombol simpan perubahan.
- **Bagian 2 — Aturan Stiker Hasil Quiz (`quiz_result`):**
  - Tombol `+ Tambah Aturan`, toggle aktif/nonaktif, tombol urutkan prioritas (`↑`/`↓`), tombol hapus aturan.
  - Field per aturan: `Nama Aturan`, dropdown `Metrik` (`Benar Semua (0 salah)`, `Berdasarkan Akurasi (%)`, `Berdasarkan Jumlah Salah`, `Berdasarkan Jumlah Benar`), input `Min` & `Maks`, galeri stiker + unggah/crop.

---

## 6. Interaksi Mikro, Shortcut Keyboard & State Penting

1. **Shortcut Keyboard:**
   - Flashcard (`VocabPractice`, `KanjiPractice`): `Spasi` / `Enter` untuk flip kartu; tombol panah navigasi.
   - Quiz Pilihan Ganda (`VocabPractice`, `KanjiChoiceStage`): tombol angka `1`–`4` memilih opsi jawaban.
   - Modal & Edit Inline: `Escape` menutup modal atau membatalkan edit motto *(diblokir saat Profile Tour aktif)*.
2. **Audio, TTS, Haptic & Confetti:**
   - Web Audio SFX untuk ketukan, jawaban benar, selesai tahap, dan menang kuis; `/sounds/incorrect.mp3` untuk jawaban salah; TTS `ja-JP` kecepatan `0.7`; getaran haptic di perangkat mobile; *confetti* otomatis di layar selesai kuis/latihan (menghormati `prefers-reduced-motion`).
3. **Loading States:** Gunakan **DaisyUI `skeleton` shimmer** (terutama di `Leaderboard`, `LeaderboardProfileModal`, `DailyXpQuotaCard`, dan `UserDashboard`).
4. **Empty States & Guard Destruktif:**
   - Empty state ber-CTA jelas (belum ada peserta leaderboard, jatuh tempo selesai, belum ada kartu lemah/riwayat).
   - Modal konfirmasi wajib untuk: Keluar Quiz di tengah jalan, Reset Progres, Ubah Peran, Nonaktifkan Akun, Keluar Akun, Hapus Akun, dan Hapus Bab/Kartu/Stiker.
5. **Offline, Mode Tamu, Mode Admin & Android Native:**
   - Badge/toast status offline, gembok bab Mode Tamu + ajakan login, banner *Mode Pantau Admin* di Leaderboard.
   - Android Capacitor: sinkronisasi warna StatusBar Light/Dark, *hardware back button* menutup modal terbuka terlebih dulu sebelum kembali ke halaman sebelumnya, dan *deep link* notifikasi FSRS membuka rute bab target secara langsung.
