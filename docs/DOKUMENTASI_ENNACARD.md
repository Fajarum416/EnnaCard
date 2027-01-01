# Dokumentasi Lengkap & Teknis Handover Aplikasi EnnaCard

Dokumen ini adalah **referensi resmi menyeluruh (100%)** untuk aplikasi **EnnaCard** — mencakup panduan fitur siswa, sistem pengulangan terjadwal **FSRS-7**, sistem **Papan Peringkat, XP & Liga Mingguan (v4.1)**, panduan operasional **Admin / Sensei**, serta **dokumentasi teknis handover** (arsitektur sistem, tech stack, struktur folder, setup environment, PWA/Workbox, Android Capacitor, IndexedDB Dexie, sinkronisasi offline-first, skema Supabase, keamanan, dan seluruh 19 migrasi SQL).

---

## Daftar Isi

1. [Tentang EnnaCard](#1-tentang-ennacard)
2. [Akses Awal, Autentikasi, Onboarding & Navigasi](#2-akses-awal-autentikasi-onboarding--navigasi)
3. [Panduan Fitur Pengguna (Siswa / Pelajar)](#3-panduan-fitur-pengguna-siswa--pelajar)
   - [3.1 Beranda (Portal)](#31-beranda-portal)
   - [3.2 Modul Kana (Hiragana & Katakana)](#32-modul-kana-hiragana--katakana)
   - [3.3 Modul Kosakata (JLPT N5 & N4)](#33-modul-kosakata-jlpt-n5--n4)
   - [3.4 Modul Kanji (JLPT N5, N4 & JFT)](#34-modul-kanji-jlpt-n5-n4--jft)
   - [3.5 Sistem Pengulangan Terjadwal (FSRS-7)](#35-sistem-pengulangan-terjadwal-fsrs-7)
   - [3.6 Dashboard Progres & Profil (Kustomisasi & Tur Profil)](#36-dashboard-progres--profil-kustomisasi--tur-profil)
   - [3.7 Audio, Pelafalan TTS, Haptic & Confetti](#37-audio-pelafalan-tts-haptic--confetti)
4. [Sistem Papan Peringkat, XP & Liga Mingguan (v4.1)](#4-sistem-papan-peringkat-xp--liga-mingguan-v41)
   - [4.1 Ringkasan Cepat & 4 Tingkatan Liga](#41-ringkasan-cepat--4-tingkatan-liga)
   - [4.2 Perhitungan XP per Pelajaran](#42-perhitungan-xp-per-pelajaran)
   - [4.3 Kuota Harian & Bonus Mingguan](#43-kuota-harian--bonus-mingguan)
   - [4.4 Sistem Liga Mingguan & Pembagian Ruangan](#44-sistem-liga-mingguan--pembagian-ruangan)
   - [4.5 Level Otomatis, Banner/Bingkai & Modal Performa](#45-level-otomatis-bannerbingkai--modal-performa)
   - [4.6 Sinkronisasi Offline & Evaluasi Senin](#46-sinkronisasi-offline--evaluasi-senin)
5. [Panduan Operasional Admin / Sensei](#5-panduan-operasional-admin--sensei)
   - [5.1 Ringkasan Dashboard Admin](#51-ringkasan-dashboard-admin)
   - [5.2 Manajemen Pengguna & Detail Siswa](#52-manajemen-pengguna--detail-siswa)
   - [5.3 Mode Pantau Admin di Papan Peringkat](#53-mode-pantau-admin-di-papan-peringkat)
   - [5.4 Manajemen Materi Kosakata & Kanji + Bulk Import](#54-manajemen-materi-kosakata--kanji--bulk-import)
   - [5.5 Pengaturan Admin & Sistem Stiker](#55-pengaturan-admin--sistem-stiker)
6. [Arsitektur Teknis & Tech Stack](#6-arsitektur-teknis--tech-stack)
   - [6.1 Stack Teknologi & Dependensi Utama](#61-stack-teknologi--dependensi-utama)
   - [6.2 Struktur Folder Repositori](#62-struktur-folder-repositori)
   - [6.3 Diagram Alur Autentikasi & Onboarding](#63-diagram-alur-autentikasi--onboarding)
   - [6.4 Arsitektur Offline-First, Dexie IndexedDB & Sinkronisasi](#64-arsitektur-offline-first-dexie-indexeddb--sinkronisasi)
   - [6.5 PWA (Workbox) & Aplikasi Android (Capacitor)](#65-pwa-workbox--aplikasi-android-capacitor)
7. [Skema Database Supabase, Storage, RPC & 19 Migrasi SQL](#7-skema-database-supabase-storage-rpc--19-migrasi-sql)
   - [7.1 Tabel Utama & Storage Buckets](#71-tabel-utama--storage-buckets)
   - [7.2 Fungsi RPC & Supabase Realtime](#72-fungsi-rpc--supabase-realtime)
   - [7.3 Keamanan, Privasi & Anti-Curang Database](#73-keamanan-privasi--anti-curang-database)
   - [7.4 Daftar Lengkap 19 Migrasi SQL (`supabase/migrations/`)](#74-daftar-lengkap-19-migrasi-sql-supabasemigrations)
8. [Panduan Setup, Environment, Build, Test & Deploy](#8-panduan-setup-environment-build-test--deploy)
9. [Referensi Teknis Detail Logika Aplikasi (`src/lib/` & SQL)](#9-referensi-teknis-detail-logika-aplikasi-srclib--sql)
   - [9.1 Antrean FSRS, Prioritas SRS & Penyusunan Dek (`fsrsQueue.ts`, `srs.ts`, `deck.ts`)](#91-antrean-fsrs-prioritas-srs--penyusunan-dek-fsrsqueuets-srsts-deckts)
   - [9.2 Kategori Hafalan, Streak Lokal, Beranda & Pengingat (`mastery.ts`, `portalStats.ts`, `fsrsReminder.ts`)](#92-kategori-hafalan-streak-lokal-beranda--pengingat-masteryts-portalstatsts-fsrsreminderts)
   - [9.3 Normalisasi Romaji & Arah Soal Quiz (`romaji.ts`, `vocabQuiz.ts`, `kanjiQuiz.ts`)](#93-normalisasi-romaji--arah-soal-quiz-romajits-vocabquizts-kanjiquizts)
   - [9.4 Drag Hit-Test, Ukuran Teks Adaptif, Detail Sesi & Crop Gambar](#94-drag-hit-test-ukuran-teks-adaptif-detail-sesi--crop-gambar)
   - [9.5 Analitik Admin (`adminDue.ts`, `adminOverviewStats.ts`)](#95-analitik-admin-adminduets-adminoverviewstatsts)
   - [9.6 Detail Mekanisme `sync.ts` & Logika SQL Server](#96-detail-mekanisme-syncts--logika-sql-server)

---

## 1. Tentang EnnaCard

**EnnaCard** adalah aplikasi belajar bahasa Jepang berbasis **Flashcard FSRS-7 (Spaced Repetition)**, **Latihan Ketik Romaji**, dan **Quiz Interaktif** untuk menguasai:
- **Kana:** Hiragana & Katakana (**104 huruf per aksara**: 71 tunggal `Dasar`+`Dakuten` + 33 gabungan `Yoon`; total 208 kartu) beserta dek latihan kata.
- **Kosakata:** Level **JLPT N5** dan **JLPT N4** per bab (dikelola dinamis via CMS Admin + fallback data bawaan lokal).
- **Kanji:** Level **JLPT N5**, **JLPT N4**, dan **JFT / Kerja** per bab lengkap dengan *onyomi*, *kunyomi*, *mnemonic*, contoh kata, dan ilustrasi offline-cacheable.

### 3 Peran / Mode Pengguna
1. **Mode Tamu (Guest):** Tanpa login Google. Dapat menggunakan penuh Hiragana & Katakana serta **Bab 1** tiap level Kosakata & Kanji. Progres tersimpan lokal di browser/HP dan tidak masuk Papan Peringkat.
2. **Siswa / Pengguna Login (`role = 'user'`):** Masuk dengan Google (One-Tap/OAuth Web atau Chrome Custom Tabs di Android). Akses penuh seluruh bab, sinkron cloud otomatis, ikut **Papan Peringkat & Liga Mingguan**, memiliki **Dashboard Progres**, **Profil** (banner, bingkai, motto), serta notifikasi lokal FSRS (Android).
3. **Admin / Sensei (`role = 'admin'`):** Memiliki akses penuh ke **Panel Admin (`/admin`)** dengan pembaruan *live* (Supabase Realtime). Akun Admin otomatis **disembunyikan** dari daftar Papan Peringkat dan masuk ke **Mode Pantau Admin**.

---

## 2. Akses Awal, Autentikasi, Onboarding & Navigasi

### 2.1 Halaman Sambutan (`WelcomeGate`)
Muncul pertama kali jika `supabaseEnabled = true`, pengguna belum login, dan belum memilih Mode Tamu:
1. **Masuk dengan Google (Disarankan):**
   - Di **Web**: Jika `VITE_GOOGLE_CLIENT_ID` terisi, tombol `Masuk` di navbar membuka `GoogleSignInModal` (Google Identity Services + tombol fallback OAuth Supabase); tombol di `WelcomeGate` langsung memicu `signIn()` OAuth Supabase.
   - Di **Android (Capacitor)**: Membuka Google OAuth lewat Chrome Custom Tab dan kembali melalui *deep link* `com.ennacard.app://login-callback` (`exchangeCodeForSession` / `setSession`).
2. **Coba sebagai Tamu:** Mengaktifkan flag lokal Mode Tamu, membersihkan sisa progres akun sebelumnya, dan langsung masuk ke Beranda.

### 2.2 Onboarding Awal (`/onboarding`)
Muncul sekali untuk akun Google baru non-admin (`onboarding_completed = false`), terdiri dari 3 langkah:
1. **Profil Dasar:** Upload/crop foto profil bulat (`256×256` WebP, maks. 15 MB), input `Nama Panggilan / Siswa` (maks. 60 karakter), input `Nama Guru / Sensei` *(opsional, maks. 80 karakter)*.
2. **Target Level Belajar:** `Pemula (Dari Nol)`, `JLPT N5 (Dasar)`, `JLPT N4 (Menengah Awal)`, atau `JFT / Persiapan Kerja`.
3. **Modul Latihan Aktif:** 3 preset cepat (*Belum lancar Kana*, *Sudah paham Kana*, *Fokus Kanji saja*) atau pilih manual 1–4 modul (`Hiragana`, `Katakana`, `Kosakata`, `Kanji`; minimal 1 wajib aktif).

> **Catatan:** Seluruh preferensi ini dapat diubah kapan saja melalui tombol **Pengaturan** di halaman **Profil** (`/profile`).

### 2.3 Navigasi (Desktop & Mobile Dock)
- **Desktop (`lg+`):** Top Navbar berisi Logo, menu `Beranda`, dropdown modul aktif (`Hiragana`, `Katakana`, `Kosakata`, `Kanji`), tombol **Admin** *(khusus admin)*, tombol **Dashboard Progres** *(non-admin)*, serta **Menu Profil (Avatar)** yang memuat:
  - Identitas nama, status (`Aktif`/`Admin`), email.
  - Pintasan **Profil Saya** (`/profile`), **Panduan Fitur Profil** *(memutar ulang tur 11 langkah khusus non-admin)*, **Dasbor Admin** *(khusus admin)*, **Info & Panduan** *(mobile → `/leaderboard/guide`)*.
  - Baris **`Tema & Suara`**: toggle **Tema Terang/Gelap** dan toggle **Audio & SFX**.
  - Tombol **Keluar** (membuka modal konfirmasi).
  - *(Pada Mode Tamu, toggle Tema diletakkan langsung di sebelah tombol `Masuk`.)*
- **Mobile (`< sm`) — Mobile Dock:** Bottom navigation dinamis (maks. 5 tab): `Home`, `Kana`, `Kosakata`, `Kanji`, `Dashboard` *(khusus siswa login)*.
  - **Indikator Status (*Status Dot*):**
    - `Home`: titik **kuning** bila misi harian belum tuntas (ada jatuh tempo FSRS atau `todayQuizCorrect === 0`).
    - `Kana` / `Kosakata` / `Kanji`: titik **merah** bila ada kartu FSRS jatuh tempo; titik **biru** di `Kosakata` / `Kanji` bila ada bab baru yang belum pernah dibuka *(disimpan di `localStorage` kunci `ennacard_seen_vocab_chapters_v1` & `ennacard_seen_kanji_chapters_v1`)*.
  - **Mode Fokus Sesi (`isFocusSessionRoute`):** Saat berada di `/practice/:script`, `/vocab/:level/:chapter`, atau `/kanji/:level/:chapter`, **Top Navbar (di mobile `< sm`) dan Mobile Dock otomatis disembunyikan** agar ruang layar dan keyboard HP maksimal.
  - **Logout & Hapus Akun:** Membersihkan seluruh state lokal (`useSelection`, `useVocabStore`, `useKanjiStore`, antrean Dexie, toast pengingat FSRS, notifikasi Android) dan mengarahkan kembali ke `/`.

---

## 3. Panduan Fitur Pengguna (Siswa / Pelajar)

### 3.1 Beranda (`/` — Portal)
Pusat kendali harian siswa:
- **Baris Chip Atas:** Streak harian (`🔥 X hari`), tombol **Panduan** *(membuka/menutup panel panduan 3 langkah)*, dan tombol **🏆 Peringkat** *(desktop; di mobile ikon Piala ada di Top Navbar)*.
- **Kartu `Kuota XP Hari Ini` & `Misi Harian`** *(siswa login non-admin)*:
  - 3 progress bar sejajar 1 baris berjalan mundur dari penuh → kosong (`Quiz`, `Bonus`, `Kartu` — reset `00:00 WIB`, menampilkan teks merah `Habis` bila 0).
  - Checklist **3 Misi Harian** (`Hadir hari ini`, `1 Quiz selesai`, `Ulang jatuh tempo` — menampilkan `X/3 selesai`, hanya menampilkan misi yang belum selesai atau banner hijau `Semua misi harian selesai!`).
- **Mini League Strip (1 Baris)** *(siswa login non-admin)*: Menampilkan medali liga, nama liga (`Liga Perunggu` / `Perak` / `Emas` / `Berlian`), peringkat `#X`, dan selisih XP menuju `#(X-1)` (atau `Memimpin grup!`). Klik langsung membuka `/leaderboard`.
- **Hero Section:**
  - *Pemula (0 kartu dipelajari):* Kartu **Mulai Cepat** berisi 1–3 pintasan modul aktif.
  - *Pengguna aktif:* 2 kartu berdampingan: **Waktunya Ulang** (stiker FSRS dari pengaturan Admin, jumlah jatuh tempo / hitung mundur *live*, chip antrean per bab, tombol CTA) dan **Langkah Berikutnya** (rekomendasi materi baru cerdas atau tautan ke `/dashboard`).
- **Grid 4 Kartu Modul (`Hiragana`, `Katakana`, `Kosakata`, `Kanji`):** Ringkas `2×2` di mobile; kartu detail dengan tombol sub-level di desktop.
- **Strip `Perlu Diperkuat`:** Carousel horizontal kartu dengan tingkat kesalahan tertinggi + tautan **Analisis Lengkap →** (`/dashboard`).
- **Banner Sinkronisasi Tamu:** Ajakan login Google bila Mode Tamu sudah memiliki progres lokal.

### 3.2 Modul Kana (`/hiragana/*`, `/katakana/*`, `/practice/:script`)
- **Pilih Dek (`Home.tsx`):**
  - *Switcher* langsung `Hiragana` ↔ `Katakana` (bila keduanya aktif) dan mode `Huruf` (`/flashcard`) ↔ `Kata` (`/word`).
  - Pengelompokan 3 tab baris: **`Dasar`** (11 baris: `a`–`n`), **`Dakuten`** (5 baris: `ga`–`pa`), dan **`Yoon`** (gabungan `kya`–`pya`).
  - Tombol `Pilih Semua`, `Hapus Semua`, opsi `Hanya yang Jatuh Tempo (SRS)` (`?due=1`), dan tombol `Mulai Latihan`.
- **Sesi Ketik Romaji (`Practice.tsx`):**
  - Input ketik romaji dengan dukungan pelafalan TTS `ja-JP` dan umpan balik SFX/visual instan.
  - Khusus partikel/huruf **`を` / `ヲ`** wajib diketik **`wo`** (bukan `o`).
  - Mendukung pengecekan romaji fleksibel (`romaji.ts`, mis. `si`/`shi`, `ti`/`chi`, `tu`/`tsu`, `hu`/`fu`, konsonan ganda *sokuon* `っ`, *n* `nn`/`n'`).
  - Di akhir sesi: statistik benar/salah/akurasi, efek *confetti*, **`SessionXpBadge`** (menampilkan estimasi `maks. +XX XP` atau `0 XP` bila akurasi `< 50%` serta 2 mini bar sisa kuota harian `Sisa Quiz/Kana` & `Sisa Bonus` — angka utama belum memotong kuota pra-sesi), daftar kesalahan, dan tombol `Ulangi Sesi` / `Ulangi Kesalahan`. *(Catatan: tombol `Ulangi Kesalahan` di Kana tetap mencatat `recordAnswer` dan `queueSession` seperti putaran normal.)*

### 3.3 Modul Kosakata (`/vocab`, `/vocab/:level/:chapter`)
- **Daftar Bab (`VocabHome.tsx`):** Level **JLPT N5** & **JLPT N4**. Setiap kartu bab menampilkan jumlah kata, `% hafal kuat`, jumlah `ulang` jatuh tempo, **estimasi reward `+XX XP` / `0 XP`** (menghitung otomatis sisa kuota harian & apakah bonus bab ini sudah terpakai hari ini via `bonus_chapters_today`), serta 2 tombol langsung: **`Flashcard`** dan **`Quiz`**. *(Mode Tamu hanya bisa membuka Bab 1 tiap level.)*
- **Sesi Bab (`VocabPractice.tsx`):**
  1. **Mode Flashcard (FSRS):** Toggle `Ulang Jatuh Tempo` vs `1 Bab Penuh`, toggle tampilkan/sembunyikan romaji di depan, kartu 3D Flip dengan audio pelafalan TTS, modal detail contoh kalimat, **4 tombol penilaian FSRS** (`Lupa`, `Sulit`, `Ingat`, `Mudah` — shortcut `1–4` setelah flip) dengan pratinjau interval berikutnya. Tiap penilaian langsung memperbarui FSRS (`recordVocabAnswer`), dan kartu berating `Lupa` otomatis dimasukkan kembali ke antrean sesi yang sama (`advanceFlashcardQueue`). Layar selesai menampilkan `SessionXpBadge` (kuota Flashcard `X/20 XP`).
  2. **Mode Quiz (Pilihan Ganda Variasi Arah):** Setiap kata dalam bab muncul **1 kali per sesi** dengan **arah soal bergilir** otomatis berdasarkan indeks (`pickVocabQuizDirection`):
     - `Jepang → Arti` (`jp_to_id`)
     - `Arti → Jepang` (`id_to_jp`)
     - `Kanji → Bacaan` (`kanji_to_kana`, ikut bergilir jika kata memiliki Kanji yang berbeda dari kana dan bab memiliki minimal 4 bacaan kana unik)
     - Romaji otomatis disembunyikan jika opsi berbentuk hiragana; mendukung shortcut keyboard `1–4`.
     - **Pengaman Keluar Quiz:** Modal konfirmasi jika pengguna menekan navigasi lain atau tombol Back saat quiz berlangsung.
     - **Aturan Pembaruan FSRS:** Karena tiap kata hanya muncul 1 kali per sesi, **setiap jawaban langsung dicatat ke FSRS** (`recordVocabAnswer`) berdasarkan kebenaran + waktu respon (`gradeObjectiveResponse`). Khusus sesi pengulangan kesalahan (*Ulangi yang Salah* / *Hafalkan di Flashcard*), jawaban **tidak** dicatat ulang ke FSRS maupun riwayat sesi.
     - Layar selesai menampilkan **`SessionXpBadge`** (`maks. +XX XP` + mini bar kuota harian), stiker motivasi sesuai aturan Admin, confetti, dan tombol **Hafalkan di Flashcard**.

### 3.4 Modul Kanji (`/kanji`, `/kanji/:level/:chapter`)
- **Daftar Bab (`KanjiHome.tsx`):** Level **JLPT N5**, **JLPT N4**, dan **JFT / Kerja**. Dilengkapi tombol **Unduh Ilustrasi Offline** per bab (menyimpan gambar ke Dexie `cached_media` + progres unduh), **estimasi reward `+XX XP` / `0 XP`** (menghitung otomatis jumlah soal kuis 3 tahap lewat `countKanjiQuizQuestions`), serta tombol **`Flashcard`** dan **`Quiz`**.
- **Sesi Bab (`KanjiPractice.tsx`):**
  1. **Mode Flashcard (Pelajari Kartu):** Kartu 3D Flip untuk mempelajari materi secara bebas **tanpa tombol rating FSRS** (depan: Kanji besar + audio TTS `getKanjiSpeechText`; belakang: ilustrasi cached, arti, badge `On:` & `Kun:`, *mnemonic*, daftar contoh kata) dengan navigasi `Sebelumnya` / `Flip` / `Berikutnya`. Jadwal FSRS Kanji diperbarui secara objektif melalui **Mode Quiz 3 Tahap**.
  2. **Mode Quiz 3 Tahap Otomatis (`buildKanjiQuizPlan`):**
     - **Tahap 1 — Pencocokan (`Match`):** *Drag-and-drop* (dengan hit-testing presisi `dragHitTest.ts`) atau *tap-pair* mencocokkan Kanji dengan gambar/arti (tanpa bocoran *onyomi/kunyomi*). Aktif jika bab memiliki `≥ 2` Kanji.
     - **Tahap 2 — Pilihan Ganda (`Choice`):** 3 arah soal (Kanji → Arti, Kanji → Bacaan, Arti → Kanji) + shortcut `1–4` + penskalaan teks otomatis (`cardTextSize.ts`).
     - **Tahap 3 — Merangkai Kata Majemuk (`Compound`):** Menyusun gabungan Kanji menjadi kata majemuk untuk item dengan panjang 2–6 karakter.
     - **Aturan Penggabungan FSRS (Batch di Akhir Kuis):**
       - Selama kuis berlangsung, hasil per `kanjiId` lintas tahap **ditahan di memori** (`pendingKanjiOutcomesRef`, tidak langsung mengubah jadwal FSRS per tahap).
       - Begitu seluruh tahapan kuis selesai (`flushSession`), seluruh hasil dikirim dalam **1 batch** (`recordKanjiAnswersBatch`) — **1 pembaruan FSRS per Kanji**. Jika Kanji pernah salah di salah satu tahap mana pun (`hadMistake = true`), hasil akhirnya dicatat `correct: false` (`rating: 'again'`). Jika benar di semua tahap, rating diambil dari rata-rata waktu respon (`gradeObjectiveResponse`; khusus Tahap 3 `Compound` waktu respon dikali **`0,65×`**).
       - **Keluar di tengah kuis:** Tidak ada perubahan FSRS maupun riwayat sesi (`queueKanjiSession`) yang disimpan.
       - **Tombol `Ulangi yang Salah`:** Berjalan seperti sesi kuis normal (tetap mencatat FSRS, riwayat sesi, dan menampilkan `SessionXpBadge`).
     - Dilengkapi `KanjiStageStepper`, layar transisi `KanjiStageTransition`, overlay umpan balik `KanjiCorrectOverlay`, pengaman keluar quiz, stiker hasil kuis, confetti, dan `SessionXpBadge`.

### 3.5 Sistem Pengulangan Terjadwal (FSRS-7)
Implementasi di `src/lib/fsrs.ts` menggunakan library **`ts-fsrs` v6 (`FSRS7Model`)** dengan scheduler sinkron (tanpa async) agar aman dipanggil di Zustand store dan render React:

| Parameter FSRS-7 | Nilai di EnnaCard |
| :--- | :--- |
| **Model & Bobot** | `FSRS7Model` dengan `FSRS7_DEFAULT_WEIGHTS` |
| **Desired Retention** | `0.9` (target retensi 90%) |
| **Learning Steps** | `['1m', '10m']` (jangka pendek aktif: `enableShortTerm: true`) |
| **Relearning Steps** | `['10m']` |
| **Allow Model Override** | **`true`** (`allowModelOverride: true`) |
| **Maximum Interval** | `36.500` hari (100 tahun) |
| **Fractional Days** | `true` (mendukung interval menit/jam presisi) |
| **Middleware** | DesiredRetention, Stats, ScheduledDays, LearningSteps, MaximumInterval, MonotonicInterval |

- **Pemetaan Stability FSRS-7 → Box 1–5 (`deriveBoxFromFSRS`):**
  - `State.New` / `State.Relearning` → **Box 1**
  - `State.Learning` → **Box 2** jika `stability ≥ 1`, selain itu **Box 1**
  - `State.Review`:
    - `stability < 1` → **Box 1**
    - `stability < 5` → **Box 2**
    - `stability < 12` → **Box 3**
    - `stability < 25` → **Box 4**
    - `stability ≥ 25` → **Box 5**
  - **Hafal Kuat:** Kartu dengan **`box >= 4`**.
- **Pemetaan Otomatis Kecepatan Jawaban Quiz/Ketik (`gradeObjectiveResponse`):**
  - Jawaban salah → **`again`**
  - Benar `≤ 3,5 dtk` → **`easy`**
  - Benar `> 3,5 s.d. 9 dtk` → **`good`**
  - Benar `> 9 s.d. 30 dtk` → **`hard`**
  - Benar `> 30 dtk` → **`good`** *(AFK safeguard agar tidak menghukum interval; timer juga otomatis dijeda melalui `createResponseTimer` + `visibilitychange` saat pengguna berpindah tab/aplikasi atau layar mati.)*
- **Ringkasan Mekanisme Pencatatan FSRS per Modul & Mode:**

| Modul & Mode | Frekuensi Kemunculan per Sesi | Kapan Jadwal FSRS Diubah? | Aturan Khusus |
| :--- | :--- | :--- | :--- |
| **Kana (Ketik)** | 1× per huruf/kata | **Langsung** pada percobaan pertama tiap kartu | Salah ketik / *reveal* (`Spasi`) langsung mencatat 1× `again`. Mode *Ulangi Kesalahan* tetap mencatat FSRS & riwayat sesi. |
| **Kosakata (Flashcard)** | 1× (+ muncul lagi bila rating `Lupa`) | **Langsung** tiap kali tombol rating ditekan (`Lupa`/`Sulit`/`Ingat`/`Mudah`) | Khusus *Hafalkan di Flashcard* (perbaikan kesalahan) tidak mengubah FSRS maupun riwayat sesi. |
| **Kosakata (Quiz)** | **1× per kata** (arah soal bergilir: `jp_to_id`, `id_to_jp`, `kanji_to_kana`) | **Langsung** tiap jawaban via `gradeObjectiveResponse` | Khusus *Ulangi yang Salah* (`isMistakeDrill`) tidak mengubah FSRS maupun riwayat sesi. |
| **Kanji (Flashcard)** | Bebas (`Sebelumnya`/`Berikutnya`) | **Tidak mengubah FSRS** (mode baca/hafal bebas tanpa rating bar) | Progres FSRS Kanji diuji dan dicatat melalui Quiz 3 Tahap. |
| **Kanji (Quiz 3 Tahap)** | **1–3× per Kanji** (lintas `Match`, `Choice`, `Compound`) | **1 batch di akhir kuis** (`flushSession`) setelah semua tahap tuntas | 1× salah di tahap mana pun = `again`. Keluar di tengah kuis tidak menyimpan FSRS maupun riwayat sesi. Tombol *Ulangi yang Salah* tetap mencatat FSRS & riwayat sesi. |

- **Proteksi Anti-Spam Over-Review (`shouldUpdateSRS` di `src/lib/srs.ts`):** Berlaku di semua modul (`useSelection`, `useVocabStore`, `useKanjiStore`):
  - Jawaban **salah** (`!isCorrect`) **selalu** memperbarui state FSRS sebagai *lapse*.
  - Kartu **baru** atau masih dalam fase belajar jangka pendek (`State.Learning` / `State.Relearning`) **selalu** diperbarui agar langkah `1m` / `10m` tuntas.
  - Kartu `State.Review` jangka panjang yang **belum jatuh tempo** (`!isDue`, mis. saat Latihan Bebas / mengulang bab yang sama) **ditahan jadwal & stabilitas FSRS-nya** (hanya counter `ok` yang bertambah) agar stabilitas memori tidak menggelembung akibat spam review.
- **Konversi Data Leitner Lama (`resolveFSRSCard`):** Kartu lama tanpa snapshot `fsrs` otomatis dikonversi dari `box 1–5` ke estimasi `stability` & `difficulty` FSRS agar progres siswa lama tetap terjaga.
- **Pengingat FSRS (`fsrsReminder.ts` & `notifications.ts`):**
  - Di **Web & Android**: Toast otomatis di dalam aplikasi berisi pintasan langsung ke bab jatuh tempo.
  - Di **Android (Capacitor)**: Menjadwalkan `LocalNotifications` (ID `7001`) pada waktu jatuh tempo terdekat (minimal +1 menit, fallback +4 jam jika sudah ada tunggakan). Ketukan notifikasi langsung membuka rute belajar terkait.

### 3.6 Dashboard Progres & Profil (Kustomisasi & Tur Profil)
- **Dashboard (`/dashboard` — `UserDashboard.tsx`):**
  - **Kartu Banner Profil Tersinkron** (klik ke `/profile`): menampilkan banner 3:1, bingkai/aura aktif, avatar, level, peringkat `#X`, dan medali liga.
  - **4 KPI Strip:** `Total XP` (+ mingguan), `Streak Belajar` (`X/7 hari aktif WIB`), `Hafal Kuat` (`%` total), dan `Jadwal FSRS`.
  - **Grid Analitik 2 Kolom:** Kiri = `Konsistensi Mingguan` (kalender 7 hari `Sen–Min` WIB, status disiplin FSRS, `DailyXpQuotaBars`, dan progres per modul); Kanan = `Aktivitas Terakhir` (riwayat sesi gabungan Kana/Kosakata/Kanji beserta `+XP`, akurasi rata-rata, dan *load more*).
  - **Detail Penguasaan Materi (`Kana` | `Kosakata` | `Kanji`):** Heatmap semua huruf Kana, distribusi hafalan, carousel kartu sering salah, dan progres per bab.
- **Profil (`/profile` — `Profile.tsx`):**
  - **Kartu Identitas Terpadu:** Banner 3:1, Medali Liga SVG, menu `⋮` (`Edit Nama & Foto`, `Atur Tampilan`), avatar klik-edit, tombol `Atur Tampilan`, peringkat `#X`, peran (`Siswa`/`Admin`), **Edit Motto/Bio *inline* (maks. 60 karakter)**, grid data (`Guru / Sensei`, `Level Belajar`, `Divisi Liga`, `Email`, `Bergabung`), daftar modul aktif, dan tombol penuh **`Pengaturan`**.
  - **Tombol Mandiri `Keluar Akun`** di bawah kartu.
  - **Kustomisasi Tampilan (`Atur Tampilan Profil`):**
    - Pratinjau *real-time* **Kartu Profil** & **Baris Daftar Peringkat (`#4+`)**.
    - **Banner Profil (rasio 3:1):** `Default`, **5 preset** (`Sakura`, `Fuji`, `Shibuya`, `Matcha`, `Kintsugi`), atau **Upload Sendiri** (maks. 15 MB → crop persegi panjang `720×240` WebP).
    - **Bingkai Kartu (6 opsi):** `Ikuti Peringkat` (`auto` — aura khusus Top 3), `Polos` (`none`), `Biru` (`primary`), `Sakura` (`sakura`), `Zamrud` (`emerald`), `Emas` (`amber`).
  - **Edit Nama & Foto:** 6 avatar preset DiceBear (`Kitsune`, `Sakura`, `Fuji`, `Neko`, `Daruma`, `Samurai`) atau upload foto (maks. 15 MB → crop bulat `256×256` WebP). Modal Edit / Atur Tampilan tampil **bergantian** dengan Modal Crop agar tidak saling bertumpuk.
  - **Modal `Pengaturan` Terpadu:** Mengubah `Nama Guru / Sensei`, `Level Belajar`, `Modul Latihan Aktif`, memutar ulang **Panduan Profil**, dan **Hapus Akun**.
  - **Tur Panduan Interaktif Profil (`ProfileTourOverlay.tsx` & `useProfileTour.ts`):** Spotlight 11 langkah (`intro` → `home-profile` → `profile-style-btn` → `modal-preview` → `modal-rank-preview` → `modal-banner` → `modal-frame` → `modal-save` → `profile-bio` → `nav-leaderboard` → `leaderboard-result`) dengan **Tour Lock** (mengunci klik luar sorotan & tombol `Escape`, jeda otomatis saat Modal Crop terbuka, wajib memilih banner & bingkai sebelum lanjut). Berjalan otomatis sekali per akun siswa di Beranda dan bisa diputar ulang kapan saja.

### 3.7 Audio, Pelafalan TTS, Haptic & Confetti
Implementasi terpusat di `src/lib/quizFeedback.ts`:
- **SFX Web Audio API:** Suara ketukan (`playTapSound`), jawaban benar arpeggio C5-E5-G5 (`playCorrectSound`), selesai tahap (`playStageCompleteSound`), menang kuis (`playQuizWinSound`), dan jawaban salah memutar `/sounds/incorrect.mp3` (dengan fallback *sawtooth tone*). Status mute tersimpan di `localStorage` (`kanji_quiz_sfx_v1`).
- **Text-to-Speech Bahasa Jepang (`ja-JP`):** Menggunakan `window.speechSynthesis` pada kecepatan **`0.7`** agar artikulasi jelas bagi pelajar. Untuk Kanji tunggal, otomatis membacakan bacaan kana bersih (*kunyomi* → *onyomi* → kanji) agar pitch akurat. Dilengkapi *safety timeout* 2,6 detik agar UI tidak pernah membeku.
- **Haptic Feedback:** `navigator.vibrate` untuk sentuhan (`12ms`), benar (`[18, 30, 24]`), dan salah (`[35, 30, 35]`).
- **Confetti (`canvas-confetti`):** Menyala di layar selesai latihan/kuis (lebih meriah dengan 3 tembakan jika akurasi `≥ 80%`, otomatis nonaktif jika pengguna mengaktifkan `prefers-reduced-motion`).

---

## 4. Sistem Papan Peringkat, XP & Liga Mingguan (v4.1)

Halaman Papan Peringkat berada di **`/leaderboard`** dan panduannya di **`/leaderboard/guide`** *(versi PDF cetak tersedia di `docs/Panduan_XP_dan_Liga_EnnaCard.pdf`)*.

### 4.1 Ringkasan Cepat & 4 Tingkatan Liga
- **XP** didapat otomatis setiap selesai latihan/kuis dengan akurasi minimal **50%**.
- **3 Tab Utama:**
  - **`Liga`:** Kelas kecil mingguan (maks. 25 orang/ruangan) untuk promosi/degradasi tiap Senin `00:00 WIB`.
  - **`Minggu Ini`:** Peringkat seluruh siswa minggu ini (filter **Modul**: `Semua`/`Kana`/`Kosakata`/`Kanji` dan **Level**: `Semua`/`Pemula`/`JLPT N5`/`JLPT N4`/`JFT`).
  - **`Total XP`:** Akumulasi seluruh XP sejak hari pertama (tidak pernah di-reset atau berkurang).
- **4 Tingkatan Liga (Ikon Medali SVG):**
  1. **Liga Perunggu** (`bronze` — `/bronze-svg.svg`)
  2. **Liga Perak** (`silver` — `/silver.svg`)
  3. **Liga Emas** (`gold` — `/gold.svg`)
  4. **Liga Berlian** (`diamond` — `/diamond.svg`)
- **Accordion Ruangan Liga:** Klik kartu Liga untuk mengintip ruangan lain (*read-only*). Kembali ke tab `Liga` dari tab lain otomatis mereset ke ruangan milik sendiri.

### 4.2 Perhitungan XP per Pelajaran

| Pelajaran | XP per Jawaban Benar | Bonus ≥ 90% (per 10 soal) | Bonus 100% / Perfect (per 10 soal) | Contoh (10/10 benar) |
| :--- | :---: | :---: | :---: | :---: |
| **Kana** *(ketik)* | **2 XP** | `+5 XP` | `+10 XP` | **30 XP** |
| **Kosakata** *(Quiz)* | **2 XP** | `+6 XP` | `+12 XP` | **32 XP** |
| **Kanji** *(Quiz)* | **3 XP** | `+8 XP` | `+15 XP` | **45 XP** |
| **Flashcard FSRS** | **1 XP** *(kartu ingat)* | — | — | **10 XP** *(kuota terpisah)* |

- **Setiap 10 soal dalam 1 sesi = 1× bonus** (`10–19 = 1×`, ..., `50+ = 5×`). Maksimal **5× bonus per hari** selama belum melewati kuota 100 jawaban benar.
- **Khusus Kosakata & Kanji:** Setiap bab hanya memberi bonus akurasi **1 kali per hari (WIB)** — dilacak server via `bonus_chapters_today` pada `get_my_daily_xp_status()`.
- **Anti-Spam:** Sesi dengan akurasi **< 50%** bernilai **0 XP** dan tidak memotong kuota harian.

### 4.3 Kuota Harian & Bonus Mingguan (Zona Waktu WIB / `Asia/Jakarta`)
Reset setiap **`00:00 WIB`**:
1. **Kuota Quiz & Ketik Kana (lintas modul):**
   - Benar ke-1 s.d. ke-50: **100% XP penuh**.
   - Benar ke-51 s.d. ke-100: **30% XP** pada XP dasar *(bonus akurasi tetap penuh bila jatah 5× belum habis)*.
   - Benar ke-101 dst: **0 XP** *(progres hafalan & FSRS tetap tersimpan normal)*.
2. **Kuota Flashcard FSRS (terpisah):** Maksimal **20 XP/hari** (`1 XP`/kartu ingat, tidak memotong kuota Quiz/Kana).
3. **Bonus Hadir Harian (`+10 XP / hari`):** Minimal 1 sesi valid `≥ 10` soal (akurasi `≥ 50%`) per hari WIB (maks. `+70 XP/minggu`).
4. **Bonus Tuntas Ulangan FSRS (`+15 XP / minggu`, Terkunci):** Minimal 10 soal minggu itu + **0 tunggakan FSRS**. Begitu tercapai, `+15 XP` langsung terkunci sampai Senin.

### 4.4 Sistem Liga Mingguan & Pembagian Ruangan
- **Evaluasi & Reset Atomik:** Otomatis setiap **Senin `00:00 WIB`** (`settle_and_sync_leagues`) tanpa cron eksternal.
- **Pembagian Ruangan (Maks. 25 Orang):** `1–25` orang = 1 ruangan; `26+` dibagi rata (`26 → 13 + 13`). Peserta susulan masuk ruangan paling sepi. Tidak ada pemindahan di tengah minggu.
- **Aturan Promosi & Degradasi (`FLOOR 20%`):**

| Ukuran Ruangan | Naik Liga (Zona Hijau) | Turun Liga (Zona Merah) |
| :--- | :--- | :--- |
| **5–9 orang** | **1 teratas** (wajib ≥ 150 XP) | **1 terbawah** |
| **10–14 orang** | **2 teratas** (wajib ≥ 150 XP) | **2 terbawah** |
| **15–19 orang** | **3 teratas** (wajib ≥ 150 XP) | **3 terbawah** |
| **20–24 orang** | **4 teratas** (wajib ≥ 150 XP) | **4 terbawah** |
| **25 orang** | **5 teratas** (wajib ≥ 150 XP) | **5 terbawah** |
| **1–4 orang** | **Target ≥ 300 XP** | **Tidak turun jika > 0 XP** |

- **Aturan `0 XP` & Pembersihan Pasif:** Di atas Perunggu (`Silver/Gold/Diamond`), `0 XP` otomatis turun 1 liga dan mengisi kuota degradasi lebih dulu. Di Perunggu tidak ada degradasi, namun absen 1 minggu penuh (`0 XP`) otomatis dikeluarkan dari ruangan minggu berikutnya hingga aktif lagi. Di Berlian tidak ada promosi lagi.
- **Tie-breaker:** (1) Akurasi minggu ini lebih tinggi → (2) Lebih dulu mencapai skor tersebut.

### 4.5 Level Otomatis, Banner/Bingkai & Modal Performa
- **Deteksi Level Efektif Otomatis:** Ditentukan dari materi tertinggi yang benar-benar dikerjakan (minimal **1 sesi valid** berbobot 5 atau **5 kartu dipelajari** berbobot 1 di level `n5`/`n4`/`jft`), kecuali jika Admin menetapkan `leaderboard_level_override`.
- **Tampilan Kustomisasi Profil:** Banner 3:1 dan aura bingkai tampil di **Podium Top 3**, banner tampil transparan halus di sisi kanan baris **`#4–#50`**, dan tampil penuh di **Modal Profil Peserta**.
- **Modal Profil Peserta (`LeaderboardProfileModal`):** Menampilkan banner 3:1, aura Top 3, avatar + mahkota `#1`, nama + `#rank` + `Kamu`, medali & nama liga, motto, level, nama guru/sensei, streak, serta **Grid Ringkasan Performa 5 Sel** (`Minggu Ini`, `Total XP`, `Akurasi`, `Total Sesi`, `Streak`).

### 4.6 Sinkronisasi Offline & Evaluasi Senin
- Sesi offline yang tersinkron dalam **`≤ 48 jam`** (`synced_at - started_at <= 48h`) sebelum Senin `00:00 WIB` dihitung penuh di Liga & Minggu Ini.
- Sesi yang tersinkron **`> 48 jam`** atau setelah penutupan Senin tetap masuk **Total XP** dan **FSRS**, tanpa mengubah hasil Liga yang sudah ditutup.

---

## 5. Panduan Operasional Admin / Sensei

Panel Admin berada di **`/admin`** (dilindungi pengecekan `role = 'admin'` di klien dan `public.is_admin()` di seluruh RPC server) serta dilengkapi indikator **`Live`** (Supabase Realtime via `useAdminRealtime`).

### 5.1 Ringkasan Dashboard Admin (`/admin`)
- **4 Kartu KPI Utama:** `Total Pengguna`, `Aktif Harian (DAU 24j)`, `Aktif Mingguan (WAU 7h)`, dan `Siswa Jatuh Tempo` (+ total kartu tertunda).
- **3 Kartu Ringkasan Modul:** `Hiragana & Katakana` (rata-rata % Hira/Kata, kartu tempo, sesi 7h), `Kosakata (N5 & N4)` (jumlah bab/kata, total kuat, tempo, sesi 7h), `Kanji (N5, N4 & JFT)` (jumlah bab/kanji, total kuat, tempo, sesi 7h).
- **Tabel Jadwal Review FSRS Siswa:** Toggle `Sudah Lewat` vs `Jadwal Berikutnya` + dropdown filter durasi keterlambatan / rentang jadwal berikutnya (menampilkan rincian Kana, Kosakata, Kanji per siswa).
- **Top 10 Kesalahan Global:** Tab `Semua` | `Kana` | `Kosakata` | `Kanji`.

### 5.2 Manajemen Pengguna & Detail Siswa (`/admin/users` & `/admin/users/:id`)
- **Daftar Pengguna (`/admin/users`):** Pencarian nama/email/guru/ID, **3 filter dropdown** (`Peran`, `Status`, `Jadwal FSRS`), paginasi **15 pengguna/halaman**, ubah peran langsung (`Pengguna`/`Admin` dengan modal konfirmasi), dan ringkasan progres Kana/Kosakata/Kanji + jadwal FSRS.
- **Detail Siswa (`/admin/users/:id`):**
  - Identitas lengkap, 4 progress bar penguasaan, ringkasan jadwal FSRS *live*, dan **Dropdown Override Level Leaderboard** (`Otomatis`, `Pemula`, `JLPT N5`, `JLPT N4`, `JFT / Kerja`).
  - **Menu Aksi (`⋮`):** `Reset Progres` (menghapus semua progres & sesi Kana/Kosakata/Kanji via `admin_reset_progress`), `Jadikan Admin / Pengguna`, dan `Aktifkan / Nonaktifkan Akun`.
  - **3 Tab Analitik Detail:** `Kana` (heatmap & riwayat sesi), `Kosakata` (progres bab & riwayat sesi beserta detail kartu), `Kanji` (progres bab & riwayat sesi beserta rincian 3 tahap kuis).

### 5.3 Mode Pantau Admin di Papan Peringkat (`/leaderboard`)
- Akun Admin otomatis dikecualikan di sisi SQL dari semua tab Papan Peringkat.
- Di tab `Liga`, Admin melihat banner *Mode Pantau Admin* dan dapat membuka Accordion Ruangan Liga untuk memantau seluruh ruangan aktif di semua tingkatan (`Perunggu` s.d. `Berlian`).

### 5.4 Manajemen Materi Kosakata (`/admin/vocab`) & Kanji (`/admin/kanji`) + Bulk Import
- **CRUD Bab & Kartu:** Tambah/edit/hapus bab (termasuk status publikasi & pindah bab) dan kartu melalui **`SlideOverDrawer`** multi-langkah dengan **Live Preview Kartu Siswa** serta indikator field berubah.
- **Upload Ilustrasi Kanji:** Unggah gambar (WebP, PNG, JPG, SVG) ke Supabase Storage bucket `kanji-illustrations` dengan crop.
- **Impor Massal (`BulkImportDrawer` & `importer.ts`):**
  - Mendukung 2 sumber: **Upload File** (`.xlsx`, `.xls`, `.csv`, `.tsv`, `.json`) atau **Tempel Teks Langsung** (salin-tempel dari Excel / Google Sheets / CSV / JSON).
  - **3 Langkah:** *Sumber Data* → *Pratinjau & Validasi* (deteksi status `Baru`, `Duplikat`, `Error`; strategi duplikat `Lewati` atau `Perbarui`; filter baris; **Unduh Laporan Error CSV**) → *Hasil Import* (dengan progress bar).
  - Tersedia tombol **Unduh Template** dalam 3 format (`XLSX`, `CSV`, `JSON`) dan mendukung alias header Bahasa Indonesia maupun Bahasa Inggris:
    - **Kolom Kosakata:** `kana` *(wajib)*, `romaji`, `meaning`/`arti` *(wajib)*, `kanji`, `type`/`jenis`, `exampleJp`/`contohJp`, `exampleId`/`artiContoh`.
    - **Kolom Kanji:** `kanji` *(wajib)*, `onyomi`/`on`, `kunyomi`/`kun`, `meaning`/`arti` *(wajib)*, `mnemonic`/`catatan`, `examples`/`contoh` (format `kata|bacaan|arti; ...` atau array JSON).

### 5.5 Pengaturan Admin & Sistem Stiker (`/admin/settings`)
Mengelola media stiker (mendukung gambar diam maupun bergerak: PNG, JPG, WebP, GIF, APNG — disimpan di bucket Storage `stickers`) dengan modal crop (`ImageCropModal`):
- **Slot Home Siswa:** `home_no_due` (*Tidak Ada Jatuh Tempo*) dan `home_due` (*Ada Jatuh Tempo*).
- **Aturan Stiker Hasil Quiz (`quiz_result`):** Dapat menambah banyak aturan, mengaktifkan/menonaktifkan, mengatur urutan prioritas (naik/turun), dan memilih 4 jenis metrik kondisi:
  1. `perfect` — *Benar Semua (0 salah)*
  2. `accuracy` — *Berdasarkan Akurasi (%)* (min/maks)
  3. `wrong_count` — *Berdasarkan Jumlah Salah* (min/maks)
  4. `correct_count` — *Berdasarkan Jumlah Benar* (min/maks)

---

## 6. Arsitektur Teknis & Tech Stack

### 6.1 Stack Teknologi & Dependensi Utama

| Lapisan | Teknologi & Versi (`package.json`) | Fungsi |
| :--- | :--- | :--- |
| **UI Framework** | React `19.3.1`, TypeScript `7.0.2`, React Router DOM `7.18.6` | SPA routing & komponen antarmuka |
| **Styling & Animasi** | Tailwind CSS `4.3.5` (`@tailwindcss/vite`), DaisyUI `5.8.2`, Motion `14.14.0`, Lucide React `1.97.0` | Desain sistem Light/Dark, ikon, transisi & *spring animation* |
| **State Management** | Zustand `5.1.0` (`persist` ke `localStorage`) | Auth, pemilihan Kana, progres FSRS, konten CMS, stiker, tema, toast, tur profil |
| **Offline Database** | Dexie `4.4.7` (IndexedDB `kana-sync` v5) | Antrean sync offline (6 tabel), cache CMS (4 tabel), cache blob gambar (`cached_media`) |
| **Spaced Repetition** | `ts-fsrs` `6.0.1` (`FSRS7Model`) | Penjadwalan pengulangan memori FSRS-7 |
| **Backend & Cloud** | Supabase (`@supabase/supabase-js` `2.119.2`) | PostgreSQL, Auth (Google OAuth/ID Token), RPC, Storage, Realtime |
| **PWA & Hosting** | `vite-plugin-pwa` `2.0.0` (Workbox), Vite `8.3.8`, Cloudflare Workers Static Assets (`wrangler.jsonc`) | Service Worker, caching aset & SPA fallback |
| **Mobile Native** | Capacitor `7.6.11` (`android`, `app`, `browser`, `local-notifications`, `status-bar`) | Build APK/AAB Android (`com.ennacard.app`) |
| **Utilitas & Test** | `xlsx` `0.18.5`, `react-easy-crop` `6.2.5`, `canvas-confetti` `1.9.4`, Vitest `5.1.1` | Import/export Excel, crop avatar/banner/stiker, selebrasi, unit test |

### 6.2 Struktur Folder Repositori

```text
EnnaCard/
├── android/                     # Proyek native Android (Capacitor 7)
├── docs/                        # Dokumentasi lengkap, Spesifikasi UI/UX & Panduan PDF
├── public/                      # Aset statis: ikon PWA, logo Light/Dark, medali SVG liga, /sounds/incorrect.mp3
├── supabase/migrations/         # 19 file migrasi SQL berurutan (20261121 s.d. 20261231)
├── src/
│   ├── App.tsx                  # Shell global, router (22 rute), guard auth/onboarding, navbar, modal global
│   ├── main.tsx                 # Entry point React
│   ├── components/              # Komponen reusable (DailyXpQuotaCard, MobileDock, ProfileTourOverlay, FsrsRatingBar,
│   │   ├── admin/               #   AdminFlipCard, BulkImportDrawer, SlideOverDrawer
│   │   ├── kanji/               #   KanjiMatchStage, KanjiChoiceStage, KanjiCompoundStage, Stepper, Transition, Overlay
│   │   └── ui/Primitives.tsx    #   AvatarDisplay, ProfileBanner, LeagueMedalSvg, RankCrownBadge, ConfirmModal, ThemeToggle
│   ├── data/                    # Data bawaan lokal (kana.ts, words.ts, vocab/{n5,n4}, kanji/{n5,n4,jft})
│   ├── hooks/                   # useAdminRealtime.ts, useDailyXpStatus.ts, useNowTick.ts
│   ├── lib/                     # Logika inti (fsrs.ts, sync.ts, db.ts, leaderboard.ts, content.ts, admin.ts,
│   │                            #   importer.ts, mediaCache.ts, quizFeedback.ts, capacitor.ts, notifications.ts,
│   │                            #   profileAssets.ts, learningPreferences.ts, romaji.ts, deck.ts, kanjiQuiz.ts, vocabQuiz.ts, + unit tests)
│   ├── pages/                   # Halaman siswa (Portal, Home, Practice, Leaderboard, LeaderboardGuide, UserDashboard,
│   │   ├── vocab/               #   VocabHome, VocabPractice
│   │   ├── kanji/               #   KanjiHome, KanjiPractice
│   │   └── admin/               #   AdminLayout, Overview, Users, UserDetail, AdminVocab, AdminKanji, AdminSettings
│   ├── store/                   # Zustand stores (useAuth, useSelection, useVocabStore, useKanjiStore,
│   │                            #   useContentStore, useStickerStore, useProfileTour, useTheme, useToast)
│   └── styles/index.css         # Konfigurasi Tailwind v4, tema DaisyUI v5 Light/Dark, aura, animasi 3D flip
├── capacitor.config.json        # Konfigurasi appId com.ennacard.app & StatusBar
├── vite.config.ts               # Konfigurasi Vite, Workbox PWA caching, manual chunks, Vitest
├── wrangler.jsonc               # Konfigurasi deploy static SPA Cloudflare
└── .env.example                 # Template variabel environment
```

### 6.3 Diagram Alur Autentikasi & Onboarding

```mermaid
flowchart TD
    A["Buka Aplikasi EnnaCard"] --> B{"Sudah Login Google?"}
    B -- "Tidak" --> C{"Mode Tamu Aktif?"}
    C -- "Tidak" --> D["WelcomeGate"]
    D -- "Masuk dengan Google" --> E["OAuth Web / Android Custom Tab"]
    D -- "Coba sebagai Tamu" --> F["Beranda (Mode Tamu: Kana + Bab 1)"]
    C -- "Ya" --> F
    B -- "Ya" --> G{"Role = Admin?"}
    E --> G
    G -- "Ya" --> H["Beranda + Akses Panel Admin (/admin)"]
    G -- "Tidak" --> I{"onboarding_completed?"}
    I -- "False" --> J["OnboardingPage (3 Langkah)"]
    J --> K["Beranda (Akses Penuh + Sync Cloud + Liga)"]
    I -- "True" --> K
    K --> L{"Tur Profil Pernah Dilihat?"}
    L -- "Belum" --> M["ProfileTourOverlay (11 Langkah)"]
    L -- "Sudah" --> N["Siap Belajar"]
```

### 6.4 Arsitektur Offline-First, Dexie IndexedDB & Sinkronisasi

```mermaid
sequenceDiagram
    participant UI as "UI & Zustand Stores"
    participant IDB as "Dexie IndexedDB (kana-sync v5)"
    participant Sync as "sync.ts (Single-Flight)"
    participant SB as "Supabase PostgreSQL & RPC"

    UI->>UI: Update statistik FSRS-7 instan (optimistik)
    UI->>IDB: Tambah ke antrean pending_*_answers / pending_*_sessions
    UI->>Sync: Panggil syncNow() (coalescing)
    alt Online & User Login
        Sync->>Sync: ensureUserIsolation() & migrateLegacy()
        Sync->>IDB: Baca antrean & klaim item tamu (userId = '')
        Sync->>SB: Flush via RPC (record_*_answer) & insert (*_sessions)
        SB-->>Sync: Sukses -> hapus item dari IndexedDB
        Sync->>SB: Pull sumber kebenaran (*_progress & user_settings)
        SB-->>UI: Gabungkan snapshot FSRS terbaru (pickNewerFsrs)
    else Offline
        Sync-->>UI: Antrean bertahan aman di IndexedDB hingga event 'online' / interval 60 dtk
    end
```

- **Skema Dexie `kana-sync` (Versi 5 — 11 Tabel):**
  - *Antrean Sinkronisasi (6 tabel):* `pending_answers`, `pending_sessions`, `pending_vocab_answers`, `pending_vocab_sessions`, `pending_kanji_answers`, `pending_kanji_sessions`.
  - *Cache CMS Offline (4 tabel):* `cached_vocab_chapters`, `cached_vocab_words`, `cached_kanji_chapters`, `cached_kanji_items`.
  - *Cache Media Offline (1 tabel):* `cached_media` (menyimpan `Blob` ilustrasi Kanji per URL).
- **Mekanisme Keandalan `sync.ts`:**
  - *Single-flight coalescing:* Pemanggilan `syncNow()` beruntun digabung menjadi maksimal 1 siklus aktif + 1 siklus susulan.
  - *Periodic & Event Sync:* Otomatis jalan saat aplikasi terbuka, saat event `window.online`, dan tiap **60 detik**; perubahan pemilihan baris Kana (`user_settings`) di-*debounce* **500 ms**.
  - *Isolasi Akun (`ensureUserIsolation`):* Mencegah kebocoran progres lokal bila akun berganti tanpa tombol logout (melacak `enna_last_synced_user_id`), termasuk menghapus item antrean bertanda tamu (`userId = ''`).
  - *Urutan `flush()` & `pull()` Presisi:* `flush()` mengklaim item tamu ke `userId` aktif, mengirim 6 antrean secara berurutan, dan langsung berhenti (`return false`) pada kegagalan pertama sehingga `pull()` dilewati agar data lokal yang belum terunggah tidak tertimpa. Pada `pull()`, `ok`, `no`, dan `lastReviewedAt` mengikuti baris server, `fsrs` dipilih lewat `pickNewerFsrs(remote, local)`, `box` dihitung ulang dengan `deriveBoxFromFSRS(chosenFsrs)` (atau `r.box` bila `fsrs` kosong), dan seluruh peta store diganti (`setStats`). *(Rincian lengkap ada di Bagian 9.6.)*

### 6.5 PWA (Workbox) & Aplikasi Android (Capacitor)
- **PWA (`vite.config.ts`):** `registerType: 'autoUpdate'`, mode `standalone`, orientasi `portrait-primary`, precache `js,css,html,svg,png,woff2,mp3`.
  - *Runtime Caching:* `CacheFirst` 1 tahun untuk Google Fonts (`google-fonts-cache`, `gstatic-fonts-cache`), `StaleWhileRevalidate` 90 hari untuk bucket `kanji-illustrations` (maks. 500 entri) dan `stickers` (maks. 200 entri).
- **Android Capacitor (`capacitor.config.json` & `capacitor.ts`):**
  - `appId`: `com.ennacard.app`, `androidScheme: "https"`, `StatusBar.overlaysWebView: false` (warna status bar otomatis sinkron dengan tema Light/Dark).
  - *Hardware Back Button:* Menutup modal terbuka (`dialog[open]`, DaisyUI `dialog.modal-open`, `[data-back-dismiss="true"]`) lebih dulu sebelum `window.history.back()`, dan keluar aplikasi (`CapApp.exitApp()`) hanya saat berada di root `/`.
  - *Deep Link OAuth:* `com.ennacard.app://login-callback` menutup Chrome Custom Tab dan menukar kode sesi Supabase.

---

## 7. Skema Database Supabase, Storage, RPC & 19 Migrasi SQL

### 7.1 Tabel Utama & Storage Buckets
- **Tabel Inti Pengguna & Preferensi:**
  - `public.profiles`: `id`, `email`, `display_name`, `avatar_url`, `role` (`'user'|'admin'`), `disabled`, `teacher_name`, `learning_level`, `enabled_modules`, `onboarding_completed`, `leaderboard_level_override`, `banner`, `card_frame`, `motto`, `created_at`, `last_seen_at`.
  - `public.user_settings`: `user_id`, `selection` (JSONB pemilihan kolom Kana), `updated_at`.
- **Tabel Progres FSRS-7 & Riwayat Sesi:**
  - `public.card_progress` (`kana_id`), `public.vocab_progress` (`word_id`, `level`, `chapter`), `public.kanji_progress` (`kanji_id`, `level`, `chapter`) — masing-masing menyimpan `ok`, `no`, `box`, `last_reviewed_at`, `fsrs` (JSONB), `due_at` (TIMESTAMPTZ).
  - `public.study_sessions`, `public.vocab_sessions` (`details` JSONB), `public.kanji_sessions` (`details` JSONB) — masing-masing memiliki `synced_at` (server-assigned `BEFORE INSERT`) untuk anti-backdate.
- **Tabel Leaderboard & Liga:** `public.leaderboard_league_state`, `public.leaderboard_league_rooms`, `public.leaderboard_league_members`, `public.leaderboard_weekly_bonuses`.
- **Tabel CMS & Stiker:** `public.vocab_chapters`, `public.vocab_words`, `public.kanji_chapters`, `public.kanji_items`, `public.sticker_rules`.
- **Storage Buckets Publik:**
  - `kanji-illustrations`: Ilustrasi kartu Kanji.
  - `stickers`: Gambar/GIF/WebP stiker Home & hasil Quiz.

### 7.2 Fungsi RPC & Supabase Realtime
- **RPC Siswa:** `record_answer`, `record_vocab_answer`, `record_kanji_answer`, `merge_progress`, `merge_vocab_progress`, `get_leaderboard`, `get_leaderboard_profile`, `get_my_daily_xp_status`, `delete_own_account`.
- **RPC Internal Liga:** `_calc_leaderboard_xp`, `sync_weekly_on_time_bonuses`, `settle_and_sync_leagues`, `_league_tier_rank`.
- **RPC Admin (semua memeriksa `public.is_admin()`):** `admin_overview`, `admin_users`, `admin_user_detail`, `admin_due_summary`, `admin_set_role`, `admin_set_disabled`, `admin_reset_progress`, `admin_set_leaderboard_level`.
- **Supabase Realtime:** Diaktifkan pada tabel progres & sesi (`20261204010000_admin_realtime.sql`) sehingga halaman Admin Overview, Users, dan UserDetail menerima pembaruan *live*.

### 7.3 Keamanan, Privasi & Anti-Curang Database
- **RLS & Column-Level Grant:** Pengguna hanya dapat mengubah kolom profil miliknya yang diizinkan (`role` dan `disabled` dilindungi dari update langsung klien).
- **Privasi Leaderboard:** Papan Peringkat **tidak pernah mengekspos `email` atau UUID asli** pengguna lain; identifikasi profil publik memakai `entry_key` (`left(md5(id::text), 12)`) melalui RPC `SECURITY DEFINER`.
- **Anti-Curang Sesi:**
  - `synced_at` diisi jam server PostgreSQL (`BEFORE INSERT`) + jendela toleransi offline `≤ 48 jam` untuk Liga/Minggu Ini.
  - `CHECK` constraint kewajaran `0 ≤ correct_cards ≤ total_cards ≤ 200`.
  - Trigger *rate-limit* maksimal **15 insert sesi per menit** per user **per tabel sesi** (`study_sessions`, `vocab_sessions`, dan `kanji_sessions` dihitung terpisah oleh `_guard_session_insert()`).
  - Filter durasi tidak wajar di `_calc_leaderboard_xp`: sesi `≥ 10` kartu dengan rata-rata `< 0,5 detik/kartu` (`duration_sec * 2 < total_cards`) diabaikan dari XP. *(Pada `get_my_daily_xp_status()` untuk `bonus_chapters_today`, pengecekan `duration_sec * 2 < total_cards` berlaku tanpa syarat `total_cards >= 10`, namun query tersebut sudah memfilter `total_cards >= 10`.)*

### 7.4 Daftar Lengkap 19 Migrasi SQL (`supabase/migrations/`)
Jalankan berurutan melalui `supabase db push` atau **Supabase SQL Editor**:

| No | File Migrasi | Ringkasan Perubahan |
| :-: | :--- | :--- |
| 1 | `20261121000000_init.sql` | Skema awal: `profiles`, `card_progress`, `study_sessions`, `user_settings`, RLS & trigger user baru. |
| 2 | `20261121000100_sync.sql` | RPC `merge_progress` untuk migrasi progres lokal awal & sinkronisasi. |
| 3 | `20261121000200_admin.sql` | Fondasi Panel Admin: `is_admin()`, `disabled`, `admin_overview`, `admin_users`, `admin_user_detail`. |
| 4 | `20261122000000_admin_role.sql` | RPC `admin_set_role` untuk mengubah peran `user` ↔ `admin`. |
| 5 | `20261124000000_vocab.sql` | Tabel `vocab_progress` & `vocab_sessions` + RPC `record_vocab_answer`, `merge_vocab_progress`. |
| 6 | `20261124010000_vocab_srs_due.sql` | Proteksi agar pengulangan di hari yang sama tidak mempercepat kenaikan box SRS Kosakata. |
| 7 | `20261125000000_kanji.sql` | Tabel `kanji_progress` & `kanji_sessions` + RPC `record_kanji_answer`. |
| 8 | `20261125010000_cms_content.sql` | Tabel CMS `vocab_chapters`, `vocab_words`, `kanji_chapters`, `kanji_items` + bucket `kanji-illustrations`. |
| 9 | `20261129000000_admin_reset_all_progress.sql` | RPC `admin_reset_progress` untuk mereset penuh Kana, Kosakata, dan Kanji satu siswa. |
| 10 | `20261201000000_fsrs_state.sql` | Menambahkan kolom `fsrs` (JSONB) & `due_at` (TIMESTAMPTZ) serta pembaruan RPC `record_*_answer` untuk FSRS-7. |
| 11 | `20261202000000_onboarding_preferences.sql` | Menambahkan `teacher_name`, `learning_level`, `enabled_modules`, `onboarding_completed` di `profiles`. |
| 12 | `20261204000000_admin_fsrs_due.sql` | RPC `admin_due_summary()` untuk pemantauan jadwal jatuh tempo FSRS semua siswa. |
| 13 | `20261204010000_admin_realtime.sql` | Aktivasi idempotent Supabase Realtime untuk tabel progres & sesi belajar. |
| 14 | `20261204020000_stickers.sql` | Bucket publik `stickers` & tabel `sticker_rules` (slot Home & aturan skor Quiz). |
| 15 | `20261205000000_admin_overview_v2.sql` | Upgrade `admin_overview()` v2: DAU/WAU gabungan 3 modul, `sessions_7d`, Top 10 kesalahan Kosakata & Kanji. |
| 16 | `20261206000000_leaderboard.sql` | Fondasi Papan Peringkat Global v1 (`get_leaderboard`, `get_leaderboard_profile`). |
| 17 | `20261207000000_leaderboard_leagues.sql` | **Leaderboard & Liga v4.1 Lengkap**: ekonomi XP terpusat, kuota terpisah Flashcard 20 XP, bonus per 10 soal, bonus tepat waktu terkunci `+15 XP`, Liga 4 tier & pembagian ruangan Senin, level otomatis + override Admin, `synced_at`, constraint & rate-limit trigger. |
| 18 | `20261230000000_profile_customization.sql` | Kolom `banner`, `card_frame`, `motto` di `profiles` + update RPC `get_leaderboard` & `get_leaderboard_profile` (termasuk `teacher_name`). |
| 19 | `20261231000000_daily_bonus_chapters.sql` | Menambahkan `bonus_chapters_today` pada RPC `get_my_daily_xp_status()` agar estimasi `+XP` bab akurat. |

---

## 8. Panduan Setup, Environment, Build, Test & Deploy

### 8.1 Variabel Environment (`.env`)
Salin `.env.example` menjadi `.env` di root proyek:
```env
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon-key>
VITE_GOOGLE_CLIENT_ID=<google-oauth-web-client-id>.apps.googleusercontent.com
```
> **Penting:** Jangan pernah menaruh `service_role` key atau `client_secret` di `.env` frontend. Tanpa `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY`, aplikasi tetap dapat berjalan murni dalam mode lokal offline.

### 8.2 Perintah Pengembangan, Uji & Build (`package.json`)
- **Instal dependensi:** `npm install`
- **Jalankan server pengembangan:** `npm run dev`
- **Cek tipe TypeScript:** `npm run typecheck` (`tsc --noEmit`)
- **Jalankan seluruh unit test (Vitest):** `npm test` (`vitest run` — mencakup `src/**/*.test.ts`: FSRS, SRS, romaji, deck, kanjiQuiz, vocab, leaderboard, importer, mediaCache, stickers, MobileDock, ProfileTour, dll.)
- **Build produksi Web PWA:** `npm run build` (menghasilkan folder `dist/` termasuk `sw.js`, `manifest.webmanifest`, dan chunk terpisah `vendor`, `supabase`, `dexie`)
- **Pratinjau build lokal:** `npm run preview`
- **Sinkron & buka proyek Android (Capacitor):**
  - `npm run cap:sync` (`npm run build && npx cap sync android`)
  - `npm run cap:open` (membuka folder `android/` di Android Studio untuk build APK/AAB)
- **Deploy Web (Cloudflare):** Konfigurasi static SPA tersedia di `wrangler.jsonc` (`directory: "./dist"`, `not_found_handling: "single-page-application"`).

---

## 9. Referensi Teknis Detail Logika Aplikasi (`src/lib/` & SQL)

Bagian ini mendokumentasikan rumus, ambang batas, urutan prioritas, dan *edge case* aktual di modul logika klien (`src/lib/`) serta fungsi SQL PostgreSQL (`supabase/migrations/`) sebagai acuan teknis penuh untuk handover maupun analisis AI.

### 9.1 Antrean FSRS, Prioritas SRS & Penyusunan Dek (`fsrsQueue.ts`, `srs.ts`, `deck.ts`)

#### Antrean Flashcard FSRS (`src/lib/fsrsQueue.ts`)
- **`buildDueFlashcardQueue(items, stats, now, rng, onlyLearnedDue)`:** Memfilter kartu yang memenuhi `isDue(stat, now)`. Jika `onlyLearnedDue = true`, kartu baru (`!stat || ok + no === 0`) disingkirkan sehingga hanya kartu yang pernah dipelajari dan sudah jatuh tempo yang masuk. Hasilnya diurutkan via `sortDeckBySRS`.
- **`countLearnedDueItems(items, stats, now)`:** Menghitung jumlah kartu `ok + no > 0` yang memenuhi `isDue(stat, now)` untuk banner *Soft Nudge* di Quiz Kosakata.
- **`advanceFlashcardQueue(queue, currentIndex, rating, reinsertOffset = 3)`:**
  - Menghapus kartu saat ini (`currentItem`) dari antrean sementara `remaining`.
  - Jika `rating === 'again'` (`Lupa`): kartu diselipkan kembali pada indeks `Math.min(remaining.length, safeIndex + Math.max(1, reinsertOffset))` (default **3 posisi ke depan** dalam sesi yang sama; bila sisa kartu `< 3`, masuk ke paling akhir). `isComplete` tetap `false`.
  - Jika `rating` adalah `hard` / `good` / `easy`: kartu dikeluarkan dari antrean sesi; `isComplete = true` bila `remaining.length === 0`.

#### Prioritas, Jatuh Tempo & Fallback Leitner (`src/lib/srs.ts`)
- **Label Penguasaan (`getMasteryLabel`):** `undefined` → `'Baru'`, `1` → `'Perlu Ulang'`, `2` → `'Masih Belajar'`, `3` → `'Hampir Hafal'`, `4` → `'Lancar'`, `5` → `'Hafal Kuat'`.
- **Fallback Interval Leitner (`LEITNER_INTERVALS_MS`, hanya bila `stat.fsrs` tidak ada):** Box 1 = `0` (segera), Box 2 = `1 hari`, Box 3 = `3 hari`, Box 4 = `7 hari`, Box 5 = `14 hari`.
- **`isDue(stat, now)`:**
  - Kartu belum punya `stat` → `true` (selalu siap dipelajari).
  - Bila `stat.fsrs` ada → `stat.fsrs.due <= now`.
  - Fallback Leitner → `!stat.lastReviewedAt || stat.lastReviewedAt + LEITNER_INTERVALS_MS[box] <= now`.
- **`shouldUpdateSRS(stat, isCorrect, now)`:** `true` jika `!isCorrect` (lapse), atau `isShortTermLearningCard(stat)` (`State.Learning` / `State.Relearning`), atau `isDue(stat, now)`. Selain itu (kartu `State.Review` belum jatuh tempo yang dijawab benar) → `false`.
- **Skor Prioritas Kartu (`getCardPriority`):**
  - Kartu baru (`!stat`) → **`10`**.
  - Kartu dengan snapshot **FSRS-7**: `priority = (1 - retrievability) * 10`; ditambah **`+12`** jika `due`, ditambah **`+2`** jika `lapses > 0 && errorRate >= 0.4` (`errorRate = no / max(1, ok + no)`). Dengan demikian kartu jatuh tempo (skor `≥ 12`) selalu diprioritaskan di atas kartu baru (`10`).
  - Kartu fallback **Leitner**: bobot dasar per Box (`1→6`, `2→4`, `3→3`, `4→2`, `5→1`), dikali **`2`** bila `due`, lalu ditambah **`+2`** bila `errorRate >= 0.4`.
- **`sortDeckBySRS(cards, stats, now, rng)`:** Menambahkan jitter acak `rng() * 2` ke `getCardPriority` lalu mengurutkan menurun (*descending*) agar urutan kartu tidak kaku.

#### Penyusunan Dek Kana (`src/lib/deck.ts`)
- **`selectedChars(selection, script)`:** Mengambil huruf dari `YOON_TABLE` bila `comp = true`, atau dari `TABLE` (membuang sel `null`) bila `comp = false`.
- **Validasi Kata:**
  - `wordOk` (kata tunggal): setiap karakter harus `'ー'`, spasi `' '`, atau termasuk kolom `sel[script]`.
  - `compositeWordOk` (kata gabungan/yoon): `'っ'`, `'ッ'`, `'ー'`, dan spasi selalu valid; bila karakter diikuti kana kecil (`ゃゅょャュョ`), basis harus terpetakan di `BASE_TO_YOON_COL` dan ada di `selY[script]` (lalu melewati karakter kecil); karakter lain wajib ada di `sel[script]`.
- **`buildDeck(selection, opts)`:**
  - Mode `'char'`: membuat `Card` dengan `id: "${script}:${c.k}"` (`kind: 'comp' | 'single'`). Jika `srsMode && stats` aktif → `sortDeckBySRS`; selain itu `shuffle` (Fisher-Yates).
  - Mode `'word'`: memakai `COMP_WORDS` (`comp = true`) atau `WORDS` (`comp = false`), tanpa `id` progres kartu (sehingga progres FSRS per huruf hanya tercatat di mode `'char'`), diacak dengan `shuffle`.
- **`buildDueKanaDeck(script, stats, now, rng)`:** Mengumpulkan seluruh huruf `TABLE` (`'single'`) dan `YOON_TABLE` (`'comp'`) yang unik, pernah dipelajari (`ok + no > 0`), dan sedang `isDue`, lalu diurutkan dengan `sortDeckBySRS`.

### 9.2 Kategori Hafalan, Streak Lokal, Beranda & Pengingat (`mastery.ts`, `portalStats.ts`, `fsrsReminder.ts`)

#### Kategori Hafalan & Streak (`src/lib/mastery.ts`)
- **`TOTAL_CARDS`:** `104` per aksara (`71` huruf tunggal + `33` yoon).
- **`masteryLevel(row)`** (urutan evaluasi ketat):
  1. `!row || ok + no === 0` → `'none'`
  2. `ok / (ok + no) < 0.6` → `'weak'` *(akurasi di bawah 60%, berapa pun box-nya)*
  3. `box >= 4 && acc >= 0.8` → `'mastered'` *(Hafal Kuat khusus Kana menuntut box ≥ 4 **dan** akurasi ≥ 80%)*
  4. `box === 3` → `'almost'`
  5. Sisanya (`box 1–2`, atau `box 4–5` dengan akurasi `60%–79%`) → `'learning'`
  - *Perbedaan penting:* Untuk total/progres bab **Kosakata** dan **Kanji** di `portalStats.ts` dan `admin_material_mastery()`, `mastered` memakai syarat **`box >= 4`** (tanpa syarat akurasi `80%`).
- **`streak(dates, now)`:** Menghitung hari beruntun berdasarkan zona waktu **lokal perangkat** (`fullYear-month-date`). Dimulai dari hari ini; jika hari ini belum ada sesi, mundur ke kemarin sebagai titik mulai, lalu menghitung ke belakang selama masih ada tanggal aktif. *(Berbeda dengan Leaderboard/Liga di SQL yang memakai zona waktu `Asia/Jakarta` / WIB.)*

#### Agregasi Portal & Rekomendasi Langkah Berikutnya (`src/lib/portalStats.ts`)
- **Sapaan (`getIndonesianGreeting`):** `04:00–10:59` = `Selamat pagi`, `11:00–14:59` = `Selamat siang`, `15:00–17:59` = `Selamat sore`, sisanya = `Selamat malam`.
- **Timestamp Aktivitas Kartu:** `Math.max(stat.lastReviewedAt ?? 0, stat.fsrs?.lastReview ?? 0)`. Hanya bab dengan `published !== false` yang dihitung.
- **Daftar `weakItems` (*Perlu Diperkuat*):** Mengambil kartu dari modul aktif yang memenuhi `stat.no > 0 && box < 4`, diurutkan dari `wrongCount` terbanyak lalu `acc` terendah, dibatasi **maks. 5 item**.
- **Aturan Prioritas `computeNextStep()`:**
  1. Jika belum ada `lastActivity` → `null` (tampil kartu *Mulai Cepat*).
  2. Jika aktivitas terakhir adalah **Kana** dan `attempted < 104` → lanjutkan aksara tersebut (`reason: 'continue'`).
  3. Jika aktivitas terakhir adalah **Kosakata/Kanji** dan bab terakhir masih punya kartu `unseen > 0` → lanjutkan bab itu (`reason: 'continue'`); jika sudah semua dicoba → cari bab berikutnya setelah bab itu di daftar yang punya `unseen > 0` (`reason: 'next_chapter'`).
  4. Jika semua habis → cari modul aktif lain yang belum tuntas (`reason: 'next_module'`, urutan: `hiragana` → `katakana` → `vocab` (prioritas `learningLevel` bila bukan `'beginner'`) → `kanji` (prioritas `learningLevel` bila bukan `'beginner'`)).
- **`fetchUserSessionDates(userId)`:** Mengambil maksimal `60` nilai `started_at` terbaru dari masing-masing tabel (`study_sessions`, `vocab_sessions`, `kanji_sessions`) untuk menghitung streak lintas perangkat.

#### Ringkasan Jatuh Tempo & Target Utama (`src/lib/fsrsReminder.ts`)
- **`computeDueSummary()`:** Hanya menghitung kartu `ok + no > 0` dari modul aktif (dan bab `published !== false`). Tautan target otomatis:
  - Kosakata → `/vocab/${level}/${chapter}?due=1` (buka Flashcard FSRS)
  - Kanji → `/kanji/${level}/${chapter}?mode=quiz&due=1` (buka Quiz 3 tahap jatuh tempo)
  - Kana → `/practice/hiragana?due=1` atau `/practice/katakana?due=1`
- Daftar `targets` diurutkan berdasarkan `dueCount` terbanyak; `primaryTarget = targets[0]`. Pada saat yang sama, `nextFutureDueAt` menyimpan jadwal jatuh tempo terdekat di masa depan (`dueAt > now`) untuk notifikasi lokal Android dan hitung mundur *live*.
- **`getNextDueInfo(items, stats, now)`:** Mencari `stat.fsrs.due > now` terkecil di dalam satu bab dan memformatnya lewat `formatIntervalLabel`.

### 9.3 Normalisasi Romaji & Arah Soal Quiz (`romaji.ts`, `vocabQuiz.ts`, `kanjiQuiz.ts`)

#### Normalisasi Romaji (`src/lib/romaji.ts`)
- `norm(input)` mengubah huruf ke kecil, menghapus spasi / `-` / `'`, mengganti macron (`ā→a, ī→i, ū→u, ē→e, ō→o`), lalu menerapkan aturan substitusi berurutan:
  - `si→shi`, `ti→chi`, `tu→tsu`, `hu→fu`, `zi→ji`, `di→ji`, `du→zu`
  - `nn→n`, `cch→tch`
  - `(sh|ch)y→$1`, `sy→sh`, `ty|cy→ch`, `zy|jy→j`
  - `ou→o`, dan vokal ganda beruntun (`aa+→a`, `ii+→i`, `uu+→u`, `ee+→e`, `oo+→o`)
- `accuracy(correct, total)` = `total > 0 ? Math.round((correct / total) * 100) : 0`.

#### Arah Soal & Opsi Kosakata (`src/lib/vocabQuiz.ts`)
- `pickVocabQuizDirection(target, pool, index)`: Arah dasar `['jp_to_id', 'id_to_jp']`. Arah `'kanji_to_kana'` ditambahkan ke rotasi **hanya jika** `target.kanji` tidak kosong & berbeda dari `target.kana`, **serta** `pool` memiliki `≥ 4` bacaan kana unik (diambil dengan `available[Math.abs(index) % available.length]`).
- `generateQuizOptions(target, pool, count = 4, rng, direction)`: Mencegah duplikat teks opsi dengan kunci unik sesuai arah (`id_to_jp`: `kanji || kana`, `kanji_to_kana`: `kana`, `jp_to_id`: `meaning`), mengacak kandidat pengecoh dan posisi akhir menggunakan Fisher-Yates.

#### Perencanaan Quiz 3 Tahap Kanji (`src/lib/kanjiQuiz.ts`)
- **`buildMatchRounds(items, boardSize = 4, rng)`:** Tidak aktif jika `items.length < 2`. Membagi dek menjadi papan 4 item; bila papan terakhir tersisa hanya **1 item**, dua papan terakhir diseimbangkan (`prev >= 3` → pindah 1 item sehingga jadi `3 + 2`; selain itu digabung).
- **`pickKanjiChoiceDirection(target, pool, index)`:** Arah dasar `['kanji_to_meaning', 'meaning_to_kanji']`; `'kanji_to_reading'` ditambahkan jika item punya bacaan (`kunyomi` lalu fallback `onyomi`, bukan `'-'`) **dan** bab punya `≥ 4` bacaan unik.
- **`buildCompoundQuestions(items, allChapterItems, rng)`:** Mengambil langsung dari `item.kanji.trim()` (bukan `examples`) yang panjang karakter Unicode-nya **2–6 karakter** (`Array.from(word)`). Jumlah pengecoh = `Math.min(4, Math.max(2, 6 - targetChars.length))`, diambil dari karakter unik bab lalu fallback `['日','月','火','水','木','金','土','山','川','人','口','大','小','中']`.
- **`countKanjiQuizQuestions(items)`:** Menghitung total soal dinilai 1:1 dengan `buildKanjiQuizPlan`: `match` (`items.length` bila `≥ 2`, else `0`) + `choice` (`items.length`) + `compound` (jumlah item berpanjang `2–6` karakter).

### 9.4 Drag Hit-Test, Ukuran Teks Adaptif, Detail Sesi & Crop Gambar

- **`src/lib/dragHitTest.ts`:**
  - `resolveViewportPoint` menormalisasi `clientX`/`clientY`, `changedTouches`/`touches`, atau `pagePoint - scrollOffset` agar sejajar dengan `getBoundingClientRect()` walau halaman ter-scroll.
  - `captureDragGrabOffset` menyimpan selisih titik tengah kartu terhadap titik pegangan saat `onDragStart`; `projectDraggedRect` memproyeksikan kotak kartu selama drag.
  - `findBestDropTarget(..., paddingPx = 10, minOverlapRatio = 0.28)`: Kandidat valid jika pusat kartu mengenai kotak (`+10px` padding), atau titik pointer mengenai kotak (`+10px` padding), atau rasio irisan terhadap area kotak terkecil `≥ 0,28`. Pemenang dipilih dari `overlapArea` terbesar (toleransi seri `1 px²`), lalu jarak kuadrat pusat-ke-pusat terkecil.
- **`src/lib/cardTextSize.ts`:** Mengembalikan kelas utilitas Tailwind penuh (*safe* untuk *CSS scanning* v4) berdasarkan panjang karakter `trim().length`:
  - `getVocabPrimarySize`: `≤4`, `≤8`, `≤13`, `≤20`, `>20`.
  - `getVocabSubSize`: `≤8`, `≤16`, `>16`.
  - `getVocabBackPrimarySize`: `≤6`, `≤12`, `>12`.
  - `getVocabMeaningSize`: `≤16`, `≤32`, `≤55`, `>55`.
  - `getKanjiDisplaySize`: `≤2`, `≤4`, `≤6`, `≤9`, `>9`.
  - `getKanjiOptionSize`: `≤3`, `≤6`, `>6`.
  - Kartu ringkas Admin: `getAdminVocabPrimarySize` (`≤5`, `≤10`, `≤16`, `>16`), `getAdminVocabSubSize` (`≤10`, `>10`), `getAdminMeaningSize` (`≤20`, `≤40`, `>40`).
- **`src/lib/sessionDetails.ts`:** Struktur kolom JSONB `details` pada `vocab_sessions` & `kanji_sessions`:
  - `mode`: `'flashcard' | 'quiz'`
  - `stages`: `{ match?, choice?, compound? }` masing-masing `{ ok, no }` *(khusus Kanji)*
  - `directions`: map arah soal → `{ ok, no }`
  - `ratings`: `{ again, hard, good, easy }`
- **`src/lib/imageCrop.ts`:**
  - `detectAnimatedBytes` memeriksa header biner (64 KB pertama) agar animasi tidak rusak oleh `<canvas>`: GIF (`GIF87a`/`GIF89a`), APNG (header PNG + chunk `acTL`), Animated WebP (`RIFF...WEBP` + flag VP8X `0x02` atau chunk `ANIM`), dan SVG (`isSvg: true`).
  - `cropImageToWebp` memotong ke ukuran target (default `512×512`, kualitas WebP `0.88`, menjaga *alpha channel* transparan) dan mengembalikan `File` + `dataUrl`.

### 9.5 Analitik Admin (`adminDue.ts`, `adminOverviewStats.ts`)

- **`src/lib/adminDue.ts`:**
  - `formatRelativeDue(dueAtIso, now)`: `diff <= 0` dan `< 60 dtk` → `'Baru saja'`; lewat lebih lama → `'Lewat X'`; akan datang → `'X lagi'`.
  - Filter keterlambatan (`OVERDUE_AGE_OPTIONS`): `all`, `under_1d` (`< 1 hr`), `gte_1d` (`≥ 1 hr`), `gte_3d`, `gte_7d`, `gte_14d`, `gte_30d`.
  - Filter jadwal mendatang (`UPCOMING_WINDOW_OPTIONS`): `all`, `lte_1d` (`≤ 24 jam`), `lte_3d`, `lte_7d`, `gt_7d`.
- **`src/lib/adminOverviewStats.ts`:**
  - `aggregateVocabMistakes` / `aggregateKanjiMistakes`: Fallback agregasi klien jika RPC `admin_overview` v2 belum aktif; memfilter `wrong > 0`, mengurutkan dari `wrong` terbanyak lalu ID alfabetis, limit default `10`.
  - `resolveOverviewMistakes`: Menerjemahkan ID ke glif/arti/bab, menghitung `errorRatePct = Math.round(wrong / (wrong + correct) * 100)`, mengurutkan dari `wrong` → `errorRatePct` → `key`.
  - `summarizeAdminModules`: Rata-rata `%` Hiragana/Katakana dihitung dari siswa aktif non-admin (fallback ke semua user aktif jika belum ada siswa non-admin); jumlah kartu jatuh tempo & total hafal kuat dijumlah dari semua user aktif (`!disabled`); jumlah bab/kartu hanya menghitung bab `published !== false`.

### 9.6 Detail Mekanisme `sync.ts` & Logika SQL Server

#### Alur Lengkap `src/lib/sync.ts`
- **Pencatatan Optimistik:** `recordAnswer`, `recordVocabAnswer`, dan `recordKanjiAnswersBatch` langsung memperbarui Zustand store (beserta FSRS-7 & `box`), menulis ke tabel `pending_*_answers` di Dexie (dengan `userId: user?.id ?? ''`), lalu memanggil `syncNow()`. Mode Tamu (`!user && isGuestModeActive()`) melewati penulisan antrean & sync.
- **Migrasi Lama (`migrateLegacy`):** Jalan sekali per perangkat (flag `localStorage` `kana-legacy-migrated`), mengirim snapshot Kana (`kana-legacy-snapshot`) lewat `merge_progress` dan progres lokal Kosakata lewat `merge_vocab_progress`. Gagal di `merge_progress` menunda flag selesai agar dicoba ulang nanti.
- **Pengiriman Antrean (`flush()`):**
  1. Mengklaim seluruh baris tamu (`userId = ''`) pada 6 tabel Dexie ke `user.id` saat ini.
  2. Mengirim berurutan (`sortBy('id')`): `pending_answers` → `pending_sessions` → `pending_vocab_answers` → `pending_vocab_sessions` → `pending_kanji_answers` → `pending_kanji_sessions`.
  3. Untuk RPC jawaban, mengirim `p_box`, `p_fsrs`, `p_due_at`. Jika server mengembalikan error signature lama (`PGRST202` / `42883`), otomatis *retry* memakai signature lama tanpa parameter FSRS. Untuk insert sesi, bila kolom `details` ditolak, otomatis *retry* tanpa `details`.
  4. Jika **satu** item gagal, `flush()` langsung `return false` — item tetap tersimpan di Dexie dan `pull()` **tidak** dijalankan pada siklus itu.
  5. Setelah antrean bersih, bila `settingsDirty && hasLoadedRemoteSettings`, memanggil `pushSettings()` (dilengkapi guard `supabase.auth.getSession()` untuk memastikan `access_token` tersedia).
- **Pengambilan Sumber Kebenaran (`pull()`):**
  - Menarik `card_progress`, `vocab_progress`, `kanji_progress` (dengan fallback `select` tanpa kolom `fsrs` pada error `42703`/`PGRST204`) serta `user_settings`.
  - Resolusi snapshot FSRS per kartu memakai `pickNewerFsrs(remote, local)`: memilih `remote` bila `(remote.lastReview ?? 0) >= (local.lastReview ?? 0)`, selain itu `local`.
  - Kolom `ok`, `no`, dan `lastReviewedAt` **selalu** diambil dari baris server; `box` dihitung ulang lewat `chosenFsrs ? deriveBoxFromFSRS(chosenFsrs) : r.box`. Peta store diganti penuh (`setStats`).
  - `user_settings`: jika `settingsDirty = true`, pilihan lokal diunggah menimpa server; selain itu pilihan server diterapkan (`applySelection`) dengan flag `applyingRemoteSettings` agar tidak memicu loop debounce `500 ms`.
- **Single-Flight & Siklus Otomatis:** `syncNow()` menggabungkan pemanggilan paralel menjadi maks. 1 siklus aktif + 1 siklus susulan. `startSync()` memicu sync saat start, event `online`, dan interval `60 detik`. `clearAllLocalProgress()` mengosongkan 3 store + 6 tabel antrean Dexie dan mempertahankan `LEGACY_DONE = '1'`.

#### Logika Penting pada Migrasi SQL
- **Proteksi Hari yang Sama Lama (`20261124010000_vocab_srs_due.sql` & `20261201000000_fsrs_state.sql`):**
  - Di versi terbaru `record_vocab_answer` & `record_kanji_answer` (`20261201000000`), proteksi `last_reviewed_at + INTERVAL '0/1/3/7/14 days' <= now()` **hanya** dieksekusi jika `p_box IS NULL` (klien lama pra-FSRS). Bila `p_box` dikirim klien FSRS, server langsung menulis `LEAST(GREATEST(p_box, 1), 5)` dan selalu memperbarui `last_reviewed_at = now()` serta `due_at`/`fsrs` lewat `COALESCE(param, existing)`.
  - Pada `record_answer` (Kana), bila `p_box IS NULL` tidak ada guard hari yang sama — jawaban benar langsung menaikkan `LEAST(box + 1, 5)`.
- **Urutan Kalkulasi `_calc_leaderboard_xp` (`20261207000000_leaderboard_leagues.sql`):**
  1. `raw_all`: Menggabungkan 3 tabel sesi; menentukan `session_day` dalam `Asia/Jakarta`, `safe_correct = LEAST(GREATEST(correct_cards, 0), total_cards)`, dan flag `is_valid` (`total_cards > 0`, akurasi `≥ 50%`, `started_at <= now() + 5m`, toleransi sync `≤ 48 jam` bila `p_enforce_sync_window`, dan bukan durasi tidak wajar `total_cards >= 10 && duration_sec * 2 < total_cards`).
  2. `with_weights`: Bobot dasar `1` (Flashcard), `2` (Kana/Kosakata), `3` (Kanji). Akumulasi `prev_quiz_correct` dan `prev_fc_correct` dihitung per `(user_id, session_day)` berurutan `started_at ASC, id ASC` (terpisah satu sama lain).
  3. `with_chapter_gate`: Untuk `vocab` & `kanji`, memakai `ROW_NUMBER()` per `(user_id, session_day, chapter_key)` agar **hanya 1 sesi pertama** yang memenuhi syarat bonus (`total_cards >= 10`, akurasi `≥ 90%`, `prev_quiz_correct < 100`) yang mendapat bonus bab hari itu.
  4. `with_bonus_seq` & `scored`: Unit bonus = `FLOOR(total_cards / 10.0)` dibatasi sisa kuota `5` unit/hari. `base_xp` Quiz/Kana = kartu `1–50` × `weight` + `ROUND(kartu 51–100 × weight × 0.30)`. Flashcard = maks. `20 XP/hari`.
  5. `session_agg` & `bonus_agg`: `active_days` menghitung hari unik sesi valid dengan `total_cards >= 10` (`+10 XP/hari`); `on_time_bonus_xp` dijumlah dari `leaderboard_weekly_bonuses` (hanya saat `p_module = 'all'`).
- **Kunci Bonus Tepat Waktu (`sync_weekly_on_time_bonuses`):** Menyisipkan `('fsrs_on_time', 15)` dengan `ON CONFLICT DO NOTHING` bila total kartu valid minggu berjalan (WIB) `≥ 10`, pengguna non-admin aktif, punya minimal 1 kartu di 3 tabel progres, dan **0** kartu dengan `due_at <= now()`.
- **`get_my_daily_xp_status()` (`20261231000000_daily_bonus_chapters.sql`):** Memanggil `_calc_leaderboard_xp(v_today_start, NULL, 'all', v_uid, true)` untuk `today_quiz_correct`, `today_flashcard_xp` (di-*cap* `20`), `today_bonuses` (di-*cap* `5`), ditambah array `bonus_chapters_today` berformat `"vocab:n5:1"` / `"kanji:n4:2"` untuk seluruh sesi non-flashcard hari ini (WIB) berjumlah `≥ 10` soal dengan akurasi `≥ 90%` dan memenuhi syarat anti-backdate & durasi.
