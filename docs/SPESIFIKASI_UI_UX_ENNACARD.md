# Spesifikasi Fungsional & UI/UX Aplikasi EnnaCard (Blueprint untuk Google AI Studio)

Dokumen ini adalah **spesifikasi lengkap seluruh halaman, fitur, data, tombol, input, filter, modal, navigasi, dan state** dari aplikasi **EnnaCard** (aplikasi belajar bahasa Jepang: Hiragana, Katakana, Kosakata, Kanji + sistem FSRS + Papan Peringkat & Liga Mingguan + Panel Admin).

> **Catatan untuk Perancang UI/UX (Google AI Studio):**
> Dokumen ini **sengaja tidak membatasi gaya visual, warna, atau framework CSS**. Fokusmu adalah merancang prototipe UI/UX yang modern, konsisten, responsif (**Mobile-first 375–412px** & **Desktop ≥1024px**), mendukung **Tema Terang & Gelap**, serta mencakup seluruh fungsi, tombol, dan alur di bawah ini.

---

## 1. Gambaran Umum & Konsep Utama Aplikasi

- **Nama Aplikasi:** EnnaCard
- **Tujuan:** Membantu pelajar menguasai **Hiragana**, **Katakana**, **Kosakata (JLPT N5 & N4)**, dan **Kanji (JLPT N5, N4 & JFT Kerja)** menggunakan **Flashcard FSRS (Spaced Repetition)**, **Latihan Ketik Romaji**, **Quiz interaktif**, dan **Kompetisi Liga Mingguan (XP)**.
- **Platform:** Web PWA (bisa diinstal di HP/desktop) & Android (Capacitor).
- **Sifat Data:** *Offline-First* (tetap berjalan tanpa internet, otomatis sinkron ke cloud saat online).
- **3 Peran / Mode Pengguna:**
  1. **Tamu (Guest):** Tidak login. Bisa penuh Hiragana & Katakana + Bab 1 tiap level Kosakata & Kanji. Tidak masuk Papan Peringkat.
  2. **Siswa / Pengguna Login (Google):** Akses penuh, sinkron cloud, masuk Papan Peringkat & Liga Mingguan, punya Dashboard & Profil.
  3. **Admin / Sensei:** Memiliki akses ke **Panel Admin (`/admin`)**. Akun Admin otomatis **disembunyikan dari daftar Papan Peringkat** dan masuk dalam **Mode Pantau Admin**.

---

## 2. Navigasi Global (Shell Aplikasi)

> Tidak ditampilkan di: `WelcomeGate`, `Onboarding`, dan `Panel Admin` (`/admin/*`).

### A. Header / Top Navbar (Semua halaman siswa)
- **Logo EnnaCard** → klik kembali ke `/` (Home).
- **Menu Navigasi Desktop:**
  - `Beranda` (`/`)
  - Dropdown **`Hiragana`** *(tampil jika modul aktif)*: `Flashcard Hiragana` (`/hiragana/flashcard`), `Kata Hiragana` (`/hiragana/word`)
  - Dropdown **`Katakana`** *(tampil jika modul aktif)*: `Flashcard Katakana` (`/katakana/flashcard`), `Kata Katakana` (`/katakana/word`)
  - Dropdown **`Kosakata`** *(tampil jika modul aktif)*: `N5` (`/vocab?level=n5`), `N4` (`/vocab?level=n4`)
  - Dropdown **`Kanji`** *(tampil jika modul aktif)*: `JLPT N5` (`/kanji?level=n5`), `JLPT N4` (`/kanji?level=n4`), `JFT` (`/kanji?level=jft`)
- **Tombol Aksi Kanan (Desktop & Mobile):**
  - **Ikon Admin** *(khusus role Admin)* → `/admin`
  - **Ikon Papan Peringkat (Piala)** *(khusus Mobile & user login)* → `/leaderboard`
  - **Ikon Progres / Dashboard** *(khusus Desktop & user non-admin)* → `/dashboard`
  - **Tombol Mute / Audio SFX Quiz** → toggle aktif/mati efek suara & pelafalan
  - **Tombol Ganti Tema** → toggle **Mode Terang / Mode Gelap**
  - **Menu Profil (Avatar)** *(jika login)* → dropdown berisi nama, status (`Aktif` / `Admin`), email, tombol `Profil Saya` (`/profile`), `Dasbor Admin` *(khusus admin)*, `Info & Panduan` *(mobile)*, dan `Keluar` (membuka modal konfirmasi).
  - **Tombol `Masuk`** *(jika Mode Tamu)* → membuka modal Login Google + tooltip pengingat mode tamu (bisa ditutup `✕`).

### B. Bottom Navigation Bar / Mobile Dock (Khusus Mobile `< sm`)
- **Tab (dinamis sesuai modul aktif siswa, maks. 5 tab):**
  - `Home` (`/`)
  - `Kana` (`/hiragana/flashcard` atau `/katakana/flashcard`) *(jika aktif)*
  - `Kosakata` (`/vocab`) *(jika aktif)*
  - `Kanji` (`/kanji`) *(jika aktif)*
  - `Dashboard` (`/dashboard`) *(khusus user login non-admin)*
- **Aturan Otomatis Sembunyi:** Disembunyikan saat berada di `/admin/*`, `/practice/:script` (sesi ketik Kana), `/vocab/:level/:chapter` (sesi bab Kosakata), dan `/kanji/:level/:chapter` (sesi bab Kanji).

### C. Modal & Notifikasi Global
- **Modal Login Google** (`GoogleSignInModal`)
- **Modal Konfirmasi Keluar Akun** (tombol: `Keluar`, `Batal`)
- **Modal Konfirmasi Hapus Akun** (tombol: `Hapus Akun`, `Tutup`)
- **Toast Pengingat FSRS Jatuh Tempo** (muncul otomatis saat ada kartu melewati jadwal ulang, berisi daftar tombol pintasan langsung ke bab yang jatuh tempo)
- **Banner Install PWA** (`InstallPrompt`)

---

## 3. Daftar Halaman Siswa / Umum

### 3.1 Halaman Sambutan (`WelcomeGate`)
*Muncul pertama kali jika pengguna belum login dan belum memilih Mode Tamu.*
- **Informasi:** Logo EnnaCard, badge *"Belajar Bahasa Jepang Offline & Cloud"*, judul & deskripsi singkat, 3 poin keunggulan aplikasi (`あ`, `語`, `漢`).
- **Tombol / Kontrol:**
  - `Ganti Tema` (ikon kanan atas)
  - **`Masuk dengan Google`** (tombol utama; ada loading state *"Menghubungkan ke Google..."*)
  - **`Coba sebagai Tamu`** (tombol sekunder)

---

### 3.2 Halaman Onboarding Awal (`/onboarding`)
*Muncul sekali untuk akun Google baru sebelum masuk Home (3 langkah dengan progress stepper bar).*
- **Langkah 1 — Kenalan Dulu Yuk!**
  - Tombol klik **Foto Profil** → buka pemilih file gambar (maks. 15 MB) → membuka **Modal Crop Foto Bulat** (`Potong & Gunakan`, `Batal`, slider zoom, reset).
  - Input teks **`Nama Panggilan / Siswa`** (maks. 60 karakter)
  - Input teks **`Nama Guru / Sensei`** (opsional, maks. 80 karakter)
  - Tombol **`Lanjut →`**
- **Langkah 2 — Sekarang di Level Mana?**
  - 4 kartu pilihan level (single-select): `Pemula (Dari Nol)`, `JLPT N5 (Dasar)`, `JLPT N4 (Menengah Awal)`, `JFT / Persiapan Kerja`
  - Tombol **`← Kembali`**, **`Lanjut →`**
- **Langkah 3 — Sudah Paham Sampai Mana?**
  - 3 tombol preset cepat: `Belum lancar Kana (Semua modul)`, `Sudah paham Kana (Kosakata & Kanji)`, `Fokus Kanji saja`
  - 4 kartu toggle modul (multi-select, minimal 1 wajib aktif): `Hiragana`, `Katakana`, `Kosakata`, `Kanji`
  - Tombol **`← Kembali`**, **`Simpan & Mulai Belajar`**

---

### 3.3 Beranda / Portal (`/`)
*Pusat kendali harian siswa.*
- **Baris Chip Atas** *(di mobile hanya tampil jika punya streak)*:
  - Chip **`🔥 X hari`** (streak harian)
  - Tombol **`? Info & Panduan`** *(desktop)* → toggle panel panduan 3 langkah cara belajar
  - Tombol **`🏆 Peringkat`** *(desktop; di mobile sudah ada di navbar atas)* → `/leaderboard`
- **Kartu `Sisa Kuota XP Hari Ini`** *(khusus user login non-admin; paling atas)*:
  - Judul + keterangan `Reset 00:00 WIB` + tautan **`Aturan XP →`** (`/leaderboard/guide`)
  - **3 Progress Bar sejajar 1 baris** (berjalan **dari penuh → kosong**):
    1. **`Quiz/Kana`**: `X/50` (100% XP) → `X/50` (30% XP) → badge kotak merah **`Kuota habis`**
    2. **`Bonus`**: `X/5` → badge kotak merah **`Kuota habis`**
    3. **`Flashcard`**: `X/20` → badge kotak merah **`Kuota habis`**
  - **Daftar Aksi Dinamis (maks. 2 poin prioritas teratas)** dihitung otomatis dari sisa kuota & jumlah jatuh tempo nyata (mis. belum hadir `+10 XP`, sisa bonus butuh berapa soal, sisa XP Flashcard, atau jumlah kartu jatuh tempo untuk `+15 XP/minggu`).
  - *Loading state:* Skeleton 3 bar.
- **Seksi Hero (Kondisional):**
  - *Jika pengguna baru (0 kartu dipelajari):* Kartu **`Mulai Cepat`** berisi 1–3 kartu pintasan modul aktif (`Hiragana/Katakana`, `Kosakata`, `Kanji`).
  - *Jika pengguna aktif:* 2 kartu berdampingan:
    1. **Kartu `Waktunya Ulang`:** Stiker kondisi (jatuh tempo / semua beres), angka besar jumlah materi jatuh tempo (atau hitung mundur jadwal berikutnya), chip antrean per bab (klik langsung ke bab terkait), tombol utama **`Mulai Ulang Sekarang →`** (atau `Lihat [bab berikutnya]`).
    2. **Kartu `Langkah Berikutnya`:** Rekomendasi materi baru yang cerdas (tag, badge, judul, subjudul, tombol CTA), atau ucapan pencapaian penuh + tombol `Buka Progres Lengkap` (`/dashboard`).
- **Panel Panduan `Cara Belajar & Fitur EnnaCard`** *(opsional via `? Info & Panduan` atau otomatis untuk pemula)*: 3 kartu ringkas + tombol `Tutup`.
- **Grid 4 Kartu Modul (`Hiragana`, `Katakana`, `Kosakata`, `Kanji`):**
  - *Mobile:* **Grid `2×2` ringkas**, seluruh kartu langsung bisa diklik (ikon + nama + `%` + progress bar + teks `X ulang` jika ada).
  - *Desktop (`sm+`):* Kartu detail dengan label kategori, subjudul, `%`, `Hafal kuat X/Y`, `Dipelajari Z`, progress bar, dan tombol sub-level:
    - Hiragana/Katakana: `Daftar Huruf`, `Latihan Kata`, `Ulang (X)` *(jika jatuh tempo)*
    - Kosakata: `N5 Dasar`, `N4 Lanjutan`
    - Kanji: `N5`, `N4`, `JFT Kerja`
- **Strip `Perlu Diperkuat`** *(muncul jika ada kartu yang sering salah)*:
  - Horizontal scrollable carousel kartu (badge modul, badge merah `Xx` salah, karakter Jepang, arti) + tautan **`Analisis Lengkap →`** (`/dashboard`).
- **Banner Sinkronisasi Tamu** *(khusus Mode Tamu yang sudah punya progres)*: tombol **`Masuk dengan Google`**.

---

### 3.4 Pilih Dek Kana (`/hiragana/flashcard`, `/hiragana/word`, `/katakana/flashcard`, `/katakana/word`)
*Halaman konfigurasi sebelum mulai latihan ketik Kana.*
- **Judul Aksara** (`Hiragana` / `Katakana`) + **SlidingTabs Mode**: `Huruf` (`char`) vs `Kata` (`word`).
- **Tabel/Grid Pilih Baris & Kolom Huruf** (`a, ka, sa, ...` + gabungan *yoon* `kya, sha, ...`), masing-masing bisa di-toggle aktif/nonaktif dengan indikator progres hafalan.
- **Tombol Aksi:**
  - `Pilih Semua`
  - `Hapus Semua`
  - Toggle/Opsi **`Hanya yang Jatuh Tempo (SRS)`** *(jika ada)*
  - Tombol utama **`Mulai Latihan`** → `/practice/:script` (jika belum ada kolom dipilih, memunculkan toast peringatan).

---

### 3.5 Sesi Latihan Ketik Kana (`/practice/:script`)
*Halaman fokus mengetik romaji (Mobile Dock disembunyikan).*
- **Header Sesi:** Tombol kembali, progress bar sesi, indikator benar/salah/sisa.
- **Kartu Soal Utama:** Menampilkan huruf/kata Jepang besar (beserta hint/toggle jika relevan), input jawaban romaji (khusus `を`/`ヲ` wajib `wo`), umpan balik instan benar/salah + audio.
- **State Khusus — Semua Jatuh Tempo Selesai:** Menampilkan ikon, pesan, tombol `Latih Semua Dek` dan `Kembali ke Daftar`.
- **Layar Selesai Sesi:**
  - Statistik Benar / Salah / Akurasi
  - **`SessionXpBadge`** (perolehan XP sesi + 2 mini progress bar sisa kuota `Quiz/Kana` & `Bonus` atau pesan 0 XP jika akurasi < 50%)
  - Hitung mundur *live* jadwal review berikutnya
  - Daftar kesalahan (jika ada) + tombol **`Ulangi Sesi`**, **`Ulangi Kesalahan`**, **`Kembali`**.

---

### 3.6 Daftar Bab Kosakata (`/vocab?level=n5|n4`)
- **Judul** + **SlidingTabs Level:** `N5` | `N4`
- **Grid Kartu Bab:** Setiap bab menampilkan nomor/judul bab, jumlah kata, persentase progres, jumlah kartu jatuh tempo FSRS, dan status kunci (untuk Mode Tamu hanya Bab 1 yang terbuka).
- **Tombol per Kartu Bab:**
  - **`Mulai / Lanjutkan`** → `/vocab/:level/:chapter`
  - *Jika Mode Tamu & bab terkunci:* tombol **`Masuk untuk Membuka`** (memicu login Google).
- **Catatan:** Saat mengklik navigasi ke sini di layar mobile, dropdown level/filter kompak.

---

### 3.7 Sesi Belajar Kosakata (`/vocab/:level/:chapter`)
*2 mode dalam 1 halaman (Mobile Dock disembunyikan).*
- **Header:** Tombol kembali (dengan pengaman konfirmasi keluar jika Quiz sedang berjalan), judul bab, **SlidingTabs Mode**: `Flashcard` | `Quiz`.
- **Mode Flashcard (FSRS):**
  - Banner/toggle **`Ulang Jatuh Tempo`** vs **`1 Bab Penuh`**.
  - Tombol toggle bantuan (mis. **tampilkan/sembunyikan romaji di depan**).
  - **Kartu 3D Flip** (klik atau tekan `Spasi`/`Enter` untuk membalik):
    - Depan: kata Jepang + tombol **Audio Pelafalan**.
    - Belakang: bacaan, arti, contoh kalimat/penggunaan (dengan tombol modal detail penggunaan).
  - **Bar Penilaian FSRS (4 tombol):** `Lupa`, `Sulit`, `Ingat`, `Mudah` (menampilkan estimasi interval berikutnya).
  - Navigasi `Sebelumnya` / `Flip` / `Berikutnya`.
  - **Layar Selesai Flashcard:** Ringkasan + **`SessionXpBadge`** (kuota Flashcard terpisah `X/20 XP` + mini bar sisa XP) + tombol `Ulangi`, `Kembali`.
- **Mode Quiz (Pilihan Ganda):**
  - Soal bolak-balik (Jepang → Arti & Arti → Jepang). Romaji disembunyikan jika opsi berbentuk hiragana.
  - 4 tombol pilihan jawaban (mendukung shortcut keyboard `1–4`).
  - **Layar Selesai Quiz:** Statistik Benar / Salah / Akurasi, **`SessionXpBadge`**, stiker motivasi (sesuai aturan Admin), daftar kesalahan, tombol **`Pelajari Kesalahan di Flashcard`**, **`Mulai Quiz Ulang`**, **`Daftar Bab`**.
- **Modal:**
  - Modal **Detail Penggunaan Kata**
  - Modal **Konfirmasi Keluar Quiz** (`Lanjut Quiz`, `Ya, Keluar Quiz`).

---

### 3.8 Daftar Bab Kanji (`/kanji?level=n5|n4|jft`)
- **Judul** + **SlidingTabs Level:** `JLPT N5` | `JLPT N4` | `JFT`
- **Grid Kartu Bab:** Judul bab, jumlah Kanji, progres, jumlah jatuh tempo FSRS, status kunci untuk Mode Tamu.
- **Tombol per Kartu Bab:**
  - **Ikon Unduh Gambar Offline** (cache ilustrasi Kanji per bab agar siap offline)
  - **`Mulai / Lanjutkan`** → `/kanji/:level/:chapter`
  - *Jika Mode Tamu & bab terkunci:* **`Masuk untuk Membuka`**.

---

### 3.9 Sesi Belajar Kanji (`/kanji/:level/:chapter`)
*Mode Flashcard FSRS + Mode Quiz 3 Tahap (Mobile Dock disembunyikan).*
- **Header:** Tombol kembali (dengan pengaman konfirmasi keluar jika Quiz berjalan), judul bab, **SlidingTabs Mode**: `Flashcard` | `Quiz`.
- **Mode Flashcard (FSRS):**
  - Kartu 3D Flip: depan menampilkan huruf Kanji besar; belakang menampilkan ilustrasi (jika ada), Kanji + arti, badge `On:` (*onyomi*) & `Kun:` (*kunyomi*), *mnemonic*, dan contoh kata.
  - Bar Penilaian FSRS (`Lupa`, `Sulit`, `Ingat`, `Mudah`) + navigasi `Sebelumnya` / `Flip` / `Berikutnya`.
- **Mode Quiz 3 Tahap:**
  - **Stage Stepper** (di mobile tampil ringkas sejajar papan) + **Layar Transisi Antar Tahap** (`Lanjut`).
  - **Tahap 1 — Pencocokan (`Match`):** Grid target (gambar ilustrasi atau arti) & bank kartu Kanji yang bisa **drag-and-drop atau tap-pair** (tanpa teks bacaan *onyomi/kunyomi* di bawah Kanji).
  - **Tahap 2 — Pilihan Ganda (`Choice`):** Kartu soal (3 arah: Kanji → Arti, Kanji → Bacaan, Arti → Kanji) + 4 tombol jawaban (shortcut `1–4`). Ukuran teks otomatis menyesuaikan panjang karakter.
  - **Tahap 3 — Merangkai Kata Majemuk (`Compound`):** Menyusun gabungan Kanji menjadi kata yang tepat.
  - **Layar Selesai Quiz:** Statistik Benar / Salah / Akurasi, **`SessionXpBadge`**, stiker hasil kuis, jadwal review berikutnya, daftar Kanji yang salah, tombol `Mulai Quiz 1 Bab Penuh` / `Daftar Bab`.
- **Modal:** **Konfirmasi Keluar Quiz** (`Lanjut Quiz`, `Ya, Keluar Quiz`).

---

### 3.10 Papan Peringkat (`/leaderboard`)
*Khusus user login (tamu melihat kartu ajakan login Google).*
- **Header:** Judul `Papan Peringkat`, badge hitung mundur `Reset [waktu]` (saat mingguan), tombol **`Cara Hitung?`** (`/leaderboard/guide`).
- **3 Tab Utama (`SlidingTabs`):** `Liga` | `Minggu Ini` | `Total XP`.
- **Filter Tambahan** *(khusus tab `Minggu Ini` & `Total XP`, sejajar 1 baris di mobile)*:
  - `SlidingTabs` Modul: `Semua` | `Kana` | `Kosakata` | `Kanji`
  - Dropdown Level: `Semua Level` | `Pemula` | `JLPT N5` | `JLPT N4` | `JFT / Kerja`
- **Kartu Info Liga (Accordion Inline)** *(khusus tab `Liga`)*:
  - Menampilkan **medali SVG tanpa kotak** (`bronze-svg.svg`, `silver.svg`, `gold.svg`, `diamond.svg`), nama liga, `Ruang #X · Y/25 siswa minggu ini`, dan ikon panah buka/tutup.
  - Saat diklik, melebar ke bawah menampilkan **daftar seluruh ruangan liga lain** (bisa diintip tanpa memengaruhi nilai; ditandai badge `Ruanganmu`).
  - **Auto-reset:** Kembali ke tab `Liga` dari tab lain otomatis mereset tampilan ke ruangan milik siswa sendiri.
  - Strip hasil minggu lalu (Promosi / Bertahan / Turun Liga).
- **Banner Kondisional:**
  - *Mode Pantau Admin:* Info bahwa akun Admin disembunyikan dari daftar.
  - *Sedang Mengintip Ruangan Lain:* Info + tombol **`Kembali ke Ruanganmu`**.
  - *Banner Posisimu:* Nomor peringkat langsung (tanpa kotak), teks `Posisimu: Peringkat #X dari Y`, selisih XP menuju peringkat di atasnya, dan di **sisi kanan** (tetap di kanan pada mobile) angka **`XP`** + jumlah `sesi` / `hafal kuat`.
- **Podium Top 3:** Kartu `#2`, `#1` (lebih tinggi + mahkota `👑`), `#3` — bisa diklik membuka Modal Profil Peserta.
- **Daftar Peringkat `#4–#50`:** Baris berisi peringkat, avatar, nama, badge `Kamu`, level (dan ikon medali SVG saat di tab global), sesi/hafal kuat, dan skor XP. Dilengkapi **divider Zona Promosi (hijau)** & **Zona Degradasi (merah)**.
- **Loading & Empty State:** **Skeleton shimmer kustom** (meniru Kartu Liga, Banner Posisimu, Podium Top 3, dan 5 baris daftar) + empty state ajakan `Mulai Belajar →`.
- **Modal Profil Peserta (`LeaderboardProfileModal`):**
  - Header: avatar berbingkai warna peringkat (`#1` mahkota), nama, badge liga (medali SVG), level, streak, tombol tutup `✕`.
  - *Loading:* Skeleton shimmer.
  - 3 kartu ringkasan: **`XP Minggu Ini`**, **`Total XP`**, **`Akurasi Rata-rata`**.
  - Daftar **`Hafalan Kuat per Modul`** (hanya menampilkan modul yang sudah pernah dipelajari).

---

### 3.11 Panduan Papan Peringkat & XP (`/leaderboard/guide`)
- **Judul & Pengantar**
- **Bagian A — Paham Cepat dalam 1 Menit:**
  - Kartu pengantar *"Apa itu XP dan Liga?"* + grid 2×2 langkah cepat.
  - Kartu *"3 Tab di Papan Peringkat"* (`Liga`, `Minggu Ini`, `Total XP`).
- **Bagian B — Aturan Lengkap:**
  1. Poin XP dari Setiap Pelajaran (3 kartu: `Kana`, `Kosakata`, `Kanji` + catatan Flashcard).
  2. Kuota Harian & Bonus (`1–50 = 100%`, `51–100 = 30%`, `101+ = 0 XP`, Bonus Hadir `+10 XP`, Bonus Tuntas Ulangan `+15 XP`).
  3. Aturan Liga (4 kartu tier medali SVG + tabel pembulatan naik/turun per ukuran ruangan + aturan `0 XP`).
  4. **Pertanyaan yang Sering Ditanyakan (12 item FAQ)** menggunakan accordion buka/tutup.
- **Tombol Bawah:** **`← Kembali ke Papan Peringkat`** (`/leaderboard`).

---

### 3.12 Dashboard Progres Siswa (`/dashboard`)
*Khusus user login.*
- **Kartu Ringkasan Identitas & Progres:** Avatar, nama, email, badge `Level`, badge `Sensei` *(jika ada)*, dan progress bar penguasaan per modul aktif (`Hiragana`, `Katakana`, `Kosakata`, `Kanji`).
- **Kartu `Konsistensi & Disiplin FSRS`** *(dipindahkan dari modal profil leaderboard)*:
  - Header + badge status (`✓ Tepat Waktu (0 tunggakan)` / `X kartu menunggu review` / `Belum ada jadwal FSRS`).
  - **Kalender Mini 7 Hari (`Sen`–`Min` WIB)** dengan penanda hari aktif & hari ini.
  - Ringkasan `Hari aktif minggu ini` + **`DailyXpQuotaBars`** (3 progress bar kuota XP 1 baris sama persis seperti di Home, termasuk badge kotak merah `Kuota habis`).
- **Tab Analitik (`SlidingTabs`):** `Kana` | `Kosakata` | `Kanji` (menyesuaikan modul aktif).
  - **Tab Kana:** Sub-tab `Hiragana` / `Katakana`, heatmap/peta penguasaan semua huruf (legenda warna: Belum, Lemah, Belajar, Hampir, Hafal Kuat), statistik & daftar huruf lemah.
  - **Tab Kosakata:** Filter level `N5` / `N4`, distribusi hafalan, carousel horizontal kata yang sering salah, dan daftar progres per bab.
  - **Tab Kanji:** Filter level `N5` / `N4` / `JFT`, distribusi hafalan, carousel horizontal Kanji yang sering salah, dan daftar progres per bab.

---

### 3.13 Profil Pengguna (`/profile`)
*Khusus user login.*
- **Kartu Header Akun:**
  - Avatar bulat dengan **badge ikon pensil** (klik → buka modal Edit Profil).
  - Nama, email, badge `Peran`, badge `Status: Aktif`.
  - **Menu titik tiga (`⋮`):** `Edit Profil`, `Keluar`, `Hapus Akun`.
- **Kartu `Preferensi Belajar`:**
  - Tombol titik tiga (`⋮`) → buka modal **Atur Preferensi Belajar**.
  - Menampilkan: `Nama Guru / Sensei`, `Level Saat Ini`, `Modul Latihan Aktif`.
- **Kartu `Data Identitas Akun`:** `Nama Lengkap`, `Email`, `Peran Akun`, `Metode Masuk`, `Bergabung Sejak`, `ID Pengguna`.
- **Modal `Edit Profil` & Modal `Atur Foto Profil (Crop)` (Tampil Bergantian!):**
  - Modal Edit Profil: tombol `Upload Foto` (maks. 15 MB), 6 avatar preset (`Sakura`, `Fuji`, `Kitsune`, `Neko`, `Daruma`, `Samurai`), input `Nama Lengkap`, tombol `Batal`, `Simpan`, `✕`.
  - Saat foto dipilih, Modal Edit Profil **disembunyikan sementara** dan diganti Modal Crop Bulat (`slider zoom`, `Reset`, `Batal`, `Potong & Gunakan`, `✕`). Setelah selesai/batal, Modal Edit Profil muncul lagi.
- **Modal `Atur Preferensi Belajar`:** input `Nama Guru / Sensei`, 4 tombol pilih `Level Belajar`, 4 tombol toggle `Modul Latihan Aktif`, tombol `Batal`, `Simpan`.

---

## 4. Daftar Halaman Panel Admin (`/admin/*`)

*Layout terpisah (`AdminLayout`) dengan sidebar kiri (desktop) / drawer menu (mobile), breadcrumb, dan proteksi khusus `role = 'admin'`.*

### Sidebar Navigasi Admin
- `Ringkasan` (`/admin`)
- `Daftar Pengguna` (`/admin/users`)
- `Kelola Kosakata` (`/admin/vocab`)
- `Kelola Kanji` (`/admin/kanji`)
- `Setting` (`/admin/settings`)
- Tombol keluar ke aplikasi siswa / Logout.

### 4.1 Ringkasan Admin (`/admin`)
- **Kartu Statistik Global 3 Modul:** `Kana`, `Kosakata`, `Kanji`.
- **Tabel Jadwal FSRS Siswa:**
  - Toggle (`SlidingTabs`): **`Sudah Lewat`** *(merah)* vs **`Jadwal Berikutnya`** *(hijau)*.
  - Filter dropdown durasi keterlambatan / rentang jadwal berikutnya.
  - Daftar siswa + badge jatuh tempo + klik menuju Detail Pengguna (`/admin/users/:id`).
- **Top 10 Kesalahan Global:** `SlidingTabs` (`Kana` | `Kosakata` | `Kanji`) menampilkan kartu paling sering salah dijawab seluruh siswa.

### 4.2 Daftar Pengguna (`/admin/users`)
- Search bar (cari nama/email), filter/ringkasan pengguna.
- Tabel/kartu tiap siswa: avatar, nama, email, **badge level** (mengikuti override admin bila ada), status aktif/nonaktif, progres 4 modul, jatuh tempo FSRS → klik ke `/admin/users/:id`.

### 4.3 Detail Pengguna (`/admin/users/:id`)
- Identitas siswa, status akun, level belajar, streak, guru.
- **Dropdown Override Level Leaderboard** (`Otomatis (dari materi)`, `Pemula`, `JLPT N5`, `JLPT N4`, `JFT / Kerja`).
- **Menu Aksi (Titik 3):** `Reset Progres`, `Ubah Peran (Admin/Pengguna)`, `Aktifkan / Nonaktifkan Akun`.
- **4 Progress Bar Penguasaan** + ringkasan jadwal FSRS *live*.
- **Tab Riwayat Sesi:** `Kana` | `Kosakata` | `Kanji` (rincian tanggal, benar/salah, tahap kuis, rating FSRS).

### 4.4 Kelola Kosakata (`/admin/vocab`) & Kelola Kanji (`/admin/kanji`)
- Filter level & daftar bab.
- Tombol **Tambah Bab / Tambah Kartu**, **Edit** (membuka `SlideOverDrawer` dengan pratinjau kartu flip), **Hapus** (modal konfirmasi).
- **Impor Massal Excel (`.xlsx`)** via `BulkImportDrawer` & **Ekspor Excel**.
- Upload & **Crop Ilustrasi** (`ImageCropModal`) khusus Kanji.

### 4.5 Pengaturan Admin (`/admin/settings`)
- **Bagian 1 — Stiker Home Siswa (Status Jatuh Tempo FSRS):** upload/hapus/crop stiker untuk kondisi *Ada Jatuh Tempo* dan *Tidak Ada Jatuh Tempo*.
- **Bagian 2 — Stiker Hasil Quiz (Kosakata & Kanji):** tambah/edit/hapus aturan stiker (nama aturan, metrik: `Benar Semua`, `Akurasi (%)`, `Jumlah Salah`, `Jumlah Benar`, nilai min/maks, urutan prioritas naik/turun, upload & crop stiker).

---

## 5. Komponen & State Penting yang Perlu Dirancang Prototipenya

1. **Loading States:** Gunakan **skeleton shimmer** (terutama di `Leaderboard`, `LeaderboardProfileModal`, dan `DailyXpQuotaCard`), hindari spinner kosong bila memungkinkan.
2. **Empty States:** Ajakan tindakan jelas (mis. belum ada peserta di kategori leaderboard, semua jatuh tempo selesai, belum ada kartu lemah).
3. **Konfirmasi Destruktif:** Keluar Quiz di tengah jalan, Reset Progres, Keluar Akun, Hapus Akun, Hapus Materi/Stiker.
4. **Offline / Tamu / Admin:** Tampilan tetap jelas untuk badge offline, gembok bab Mode Tamu + ajakan login, dan banner *Mode Pantau Admin* di Leaderboard.
5. **Mode Terang & Gelap:** Seluruh komponen kartu, input, badge, progress bar, modal, dan skeleton harus nyaman dibaca di kedua tema.
