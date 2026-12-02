# EnnaCard — Aplikasi Flashcard Bahasa Jepang (Web PWA & Android)

**EnnaCard** adalah aplikasi pembelajaran bahasa Jepang berbasis **Flashcard & Kuis interaktif** dengan sistem pengulangan berjarak (**Leitner SRS — Spaced Repetition System**). Aplikasi ini dirancang dengan pendekatan **Offline-First**, dapat berjalan di browser (sebagai **PWA** yang bisa diinstal) maupun dibungkus menjadi **Aplikasi Android Native** menggunakan **Capacitor**, serta terhubung dengan **Supabase** untuk sinkronisasi cloud dan **Panel Admin + CMS**.

---

## Inti dari Aplikasi Ini

Tujuan utama **EnnaCard** adalah membantu pelajar bahasa Jepang menghafal aksara, kosakata, dan kanji secara **terstruktur, aktif, dan tahan lama** tanpa mudah lupa:

1. **Belajar Bertahap dari Dasar hingga Menengah**: Mulai dari **Hiragana & Katakana**, berlanjut ke **Kosakata (JLPT N5 & N4)**, hingga **Kanji (JLPT N5, N4, & JFT)**.
2. **Hafalan Berbasis Sains (Leitner SRS)**: Kartu yang sering salah atau sudah jatuh tempo akan muncul lebih sering, sedangkan kartu yang sudah dikuasai akan diberi jeda waktu lebih panjang agar waktu belajar lebih efisien.
3. **Tetap Jalan Tanpa Internet (Offline-First)**: Siswa tetap bisa berlatih kapan saja meski tanpa sinyal; progres disimpan secara lokal di perangkat dan otomatis disinkronkan ke cloud begitu online kembali.
4. **Mudah Dikelola Pengajar/Admin**: Dilengkapi dasbor analitik untuk memantau progres hafalan siswa serta **CMS (Content Management System)** untuk menambah/mengedit materi Kosakata & Kanji secara langsung atau lewat impor massal Excel/CSV.

---

## Fitur Utama

### 1. Modul Hiragana & Katakana
- **Flashcard Karakter (`char`)**:
  - **Single**: 71 karakter dasar (Gojūon, Dakuten, Handakuten) per aksara.
  - **Composite**: 33 karakter gabungan Yōon (`kya`, `shu`, `cho`, dll.) per aksara.
  - Validasi fleksibel untuk variasi Romaji (Hepburn, Kunrei, vokal panjang, sokuon/konsonan ganda, `wo`/`o`).
- **Latihan Kata (`word`)**: Membaca kata Jepang nyata dari kombinasi huruf yang dipilih.
- **Filter & Kustomisasi**: Pilih baris/kolom huruf tertentu dan sesuaikan gaya tampilan huruf.

### 2. Modul Kosakata (JLPT N5 & N4)
- Materi tersusun rapi per **Bab (Chapter)**.
- **Mode Flashcard**: Kartu bolak-balik menampilkan Kanji, Kana, Romaji (bisa diatur tampil/sembunyi), arti bahasa Indonesia, jenis kata, dan contoh kalimat.
- **Mode Kuis Pilihan Ganda**: 4 pilihan jawaban acak dengan pengecoh unik otomatis.

### 3. Modul Kanji (JLPT N5, N4, & JFT)
- Materi per bab lengkap dengan **Onyomi, Kunyomi, arti, mnemonik, gambar ilustrasi**, dan contoh kosakata.
- **Cache Ilustrasi Offline**: Gambar ilustrasi Kanji disimpan otomatis di database lokal perangkat (`IndexedDB`) sehingga tetap tampil saat offline.
- **Mode Flashcard** & **Mode Kuis 3 Tahap**:
  1. **Match (Pencocokan)**: Mencocokkan beberapa Kanji dengan artinya pada papan.
  2. **Choice (Pilihan Ganda)**: Memilih arti yang tepat dari 4 opsi.
  3. **Compound (Rangkai Gabungan)**: Menyusun ubin karakter Kanji untuk membentuk kata gabungan.
- Dilengkapi efek suara interaktif (Web Audio API dengan tombol mute) dan selebrasi konfeti saat menyelesaikan sesi.

### 4. Sistem Pengulangan Berjarak (Leitner SRS — 5 Kotak)
Setiap kartu (Kana, Kosakata, maupun Kanji) memiliki tingkat penguasaan **Box 1 hingga Box 5**:

| Box | Label Hafalan | Interval Peninjauan |
| :---: | :--- | :--- |
| **Box 1** | Perlu Ulang | 0 hari (segera / hari yang sama) |
| **Box 2** | Masih Belajar | 1 hari |
| **Box 3** | Hampir Hafal | 3 hari |
| **Box 4** | Lancar | 7 hari |
| **Box 5** | Hafal Kuat | 14 hari |

- **Jawaban benar** (saat kartu sudah *due*/jatuh tempo) → naik 1 kotak (maksimal Box 5).
- **Jawaban salah** → langsung turun kembali ke **Box 1** agar segera dilatih ulang.
- Urutan kartu di setiap sesi dihitung secara dinamis (`sortDeckBySRS`) dengan memprioritaskan kartu baru, kartu yang sudah jatuh tempo, kartu di Box rendah, serta kartu dengan rasio kesalahan tinggi.

### 5. Dasbor Progres Siswa (`/dashboard`) & Profil (`/profile`)
- **Kana Heatmap**: Peta warna status hafalan setiap huruf Hiragana & Katakana (Belum dipelajari, Lemah, Masih Belajar, Hampir Hafal, Hafal Kuat).
- Ringkasan progres per bab untuk **Kosakata** dan **Kanji**, beserta daftar kartu lemah yang perlu diulang.
- Dukungan **Tema Terang & Gelap** (*Light / Dark Mode*).

### 6. Offline-First PWA & Aplikasi Android Native
- **PWA (Progressive Web App)**: Bisa diinstal langsung dari browser (Chrome/Android & Safari/iOS) dengan Service Worker precaching.
- **Android Native (Capacitor 7)**: Dibungkus menjadi aplikasi Android (`com.ennacard.app`) dengan dukungan tombol *Hardware Back*, warna *Status Bar* yang mengikuti tema, dan *deep-link* login Google (`com.ennacard.app://login-callback`).

### 7. Cloud Sync & Autentikasi (Supabase + Google OAuth)
- Bisa langsung dipakai sebagai **Tamu** tanpa login; saat siswa login dengan Google, progres lokal di perangkat otomatis diklaim dan digabungkan ke akun cloud.
- Keamanan data per pengguna dijaga dengan **Row Level Security (RLS)** di PostgreSQL Supabase.

### 8. Panel Admin & CMS (`/admin`)
- **Ringkasan Analitik**: Total pengguna, pengguna aktif harian/mingguan (DAU/WAU), dan 10 kesalahan tersering secara global.
- **Manajemen Pengguna**: Daftar siswa, detail progres & Kana Heatmap per siswa, ekspor data ke **CSV**, reset progres, dan pengelolaan akun.
- **CMS Kosakata (`/admin/vocab`) & Kanji (`/admin/kanji`)**: Tambah, edit, publikasikan/draft bab & kartu, unggah ilustrasi Kanji ke Supabase Storage, serta **Impor Massal (Bulk Import)** dari file **Excel (`.xlsx`), CSV, TSV, dan JSON** lengkap dengan pratinjau dan deteksi duplikat.

---

## Cara Kerja Aplikasi (Arsitektur & Alur Data)

```mermaid
flowchart LR
    UI["Antarmuka React (Web PWA / Android Capacitor)"]
    Store["State Lokal (Zustand + localStorage)"]
    IDB["Database Lokal (Dexie / IndexedDB)"]
    Cloud["Supabase (PostgreSQL, Auth, Storage)"]

    UI <--> Store
    UI --> IDB
    IDB <-->|"Sync Antrean & Cache Materi (saat online)"| Cloud
```

1. **Pencatatan Jawaban Instan (Offline-First)**:
   - Saat siswa menjawab kartu, progres langsung diperbarui di **Zustand** (`localStorage`) agar UI merespons seketika tanpa jeda jaringan.
   - Secara bersamaan, jawaban dan ringkasan sesi dimasukkan ke tabel antrean di **Dexie / IndexedDB** (`pending_answers`, `pending_sessions`, `pending_vocab_*`, `pending_kanji_*`).
2. **Sinkronisasi Otomatis ke Cloud (`src/lib/sync.ts`)**:
   - Begitu perangkat online dan pengguna dalam keadaan login, *sync engine* mengosongkan antrean tersebut secara berurutan ke Supabase melalui fungsi RPC (`record_answer`, `record_vocab_answer`, `record_kanji_answer`) dan tabel sesi.
3. **Pemuatan Materi Berlapis (`src/lib/content.ts`)**:
   - Materi Kosakata & Kanji dimuat dengan 3 lapis ketahanan:
     1. **Cache Lokal (Dexie)** untuk muat instan saat offline.
     2. **Sinkronisasi Remote (Supabase CMS)** untuk mengambil pembaruan materi terbaru dari Admin.
     3. **Fallback Data Bawaan** (`src/data/vocab` & `src/data/kanji`) jika belum pernah online atau Supabase belum dikonfigurasi.

---

## Bahasa & Teknologi yang Digunakan

| Kategori | Teknologi |
| :--- | :--- |
| **Bahasa Pemrograman** | **TypeScript** (logika & UI utama), **TSX** (komponen React), **CSS**, **SQL** (migrasi PostgreSQL), **HTML** |
| **Framework Frontend** | **React 19**, **Vite 8**, **React Router 7** |
| **Styling & UI** | **Tailwind CSS 4**, **DaisyUI 5**, **Motion** (animasi), **canvas-confetti** |
| **State & Penyimpanan Lokal** | **Zustand** (state & persistensi), **Dexie.js** (IndexedDB untuk antrean offline, cache materi, & cache gambar) |
| **Backend & Cloud** | **Supabase** (PostgreSQL, Google OAuth, Row Level Security, RPC, Storage) |
| **PWA & Mobile Android** | **vite-plugin-pwa** (Workbox), **Capacitor 7** (`@capacitor/android`, `@capacitor/app`, `@capacitor/browser`, `@capacitor/status-bar`) |
| **Utilitas & Pengujian** | **SheetJS (`xlsx`)** untuk impor Excel/CSV, **Vitest** untuk unit testing (13 file test, 75 test) |
| **Hosting Web** | **Cloudflare Workers / Static Assets** (`wrangler.jsonc`) |

---

## Struktur Proyek

```text
EnnaCard/
├── android/                  # Proyek Android native (Capacitor)
├── public/                   # Aset statis, ikon PWA, favicon
├── src/
│   ├── components/           # Komponen UI (umum, admin/, kanji/)
│   ├── data/                 # Data bawaan Kana, Words, Vocab (N5/N4), Kanji (N5/N4/JFT)
│   ├── lib/                  # Logika inti (SRS, Deck, Romaji, DB Dexie, Sync, CMS, Importer, Capacitor)
│   ├── pages/                # Halaman aplikasi (Home, Practice, Vocab, Kanji, Dashboard, Profile, Admin)
│   ├── store/                # State management Zustand (Auth, Selection, Vocab, Kanji, Content, Theme, Toast)
│   ├── styles/               # Konfigurasi CSS & Tailwind
│   ├── App.tsx               # Routing utama, navbar, dan integrasi listener Capacitor
│   └── main.tsx              # Entry point React
├── supabase/
│   └── migrations/           # Skrip migrasi SQL PostgreSQL (tabel, RPC, RLS, CMS, Admin)
├── capacitor.config.json     # Konfigurasi Capacitor Android
├── vite.config.ts            # Konfigurasi Vite, PWA manifest, caching, & Vitest
├── wrangler.jsonc            # Konfigurasi deploy Cloudflare
└── package.json              # Daftar dependensi & skrip npm
```

---

## Proses Development & Daftar Perintah

### Prasyarat
- **Node.js** (disarankan versi LTS terbaru) & **npm**
- **Android Studio** (hanya diperlukan jika ingin build/run aplikasi Android `.apk` / `.aab`)
- Akun **Supabase** & **Google Cloud Console** (opsional; tanpa ini aplikasi tetap berjalan penuh dalam mode lokal/offline)

### 1. Instalasi & Konfigurasi Lingkungan
```bash
# 1. Install semua dependensi
npm install

# 2. Salin template environment (opsional untuk cloud sync & login Google)
cp .env.example .env
```
Isi file `.env` dengan kredensial proyek Anda:
```env
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon-key>
VITE_GOOGLE_CLIENT_ID=<google-oauth-web-client-id>.apps.googleusercontent.com
```
> **Catatan Keamanan:** Jangan pernah menaruh `service_role` key atau `client_secret` di `.env` klien.

### 2. Perintah Pengembangan Harian

| Perintah | Fungsi |
| :--- | :--- |
| `npm run dev` | Menjalankan server pengembangan lokal di `http://localhost:5173` (hot reload). |
| `npm run typecheck` | Mengecek tipe TypeScript (`tsc --noEmit`) tanpa membuat build. |
| `npm test` | Menjalankan seluruh **75 unit test** otomatis dengan Vitest (SRS, Romaji, Deck, Importer, Media Cache, Quiz, dll.). |
| `npm run build` | Melakukan pengecekan TypeScript lalu mem-build bundle produksi + Service Worker PWA ke folder `dist/`. |
| `npm run preview` | Menjalankan pratinjau hasil build produksi secara lokal. |
| `npm run cap:sync` | Menjalankan `npm run build` lalu menyinkronkan hasil build & plugin ke proyek `android/`. |
| `npm run cap:open` | Membuka proyek `android/` di **Android Studio** untuk menjalankan emulator atau build APK/AAB. |

### 3. Alur Build Aplikasi Android
```bash
# Build web dan sinkronisasi aset ke proyek Android
npm run cap:sync

# Buka di Android Studio untuk Run / Generate Signed APK / AAB
npm run cap:open
```

---

## Konfigurasi Backend (Supabase & Google OAuth)

1. Buat proyek baru di [Supabase](https://supabase.com).
2. Jalankan file migrasi SQL di **SQL Editor** Supabase secara berurutan dari folder `supabase/migrations/`:
   1. `20261121000000_init.sql` — Skema awal profil, progres kana, sesi belajar, & RLS.
   2. `20261121000100_sync.sql` — Fungsi RPC sinkronisasi & penggabungan progres.
   3. `20261121000200_admin.sql` — Fungsi dan tampilan analitik Panel Admin.
   4. `20261122000000_admin_role.sql` — Pengaturan peran (*role*) admin.
   5. `20261124000000_vocab.sql` — Tabel progres & sesi Kosakata.
   6. `20261124010000_vocab_srs_due.sql` — Pembaruan logika *due* SRS Kosakata di server.
   7. `20261125000000_kanji.sql` — Tabel progres & sesi Kanji.
   8. `20261125010000_cms_content.sql` — Tabel CMS Kosakata/Kanji & bucket Storage ilustrasi Kanji.
   9. `20261129000000_admin_reset_all_progress.sql` — RPC admin untuk reset seluruh progres pengguna.
3. **Google Cloud Console**: Buat OAuth Client ID (Web Application) dengan Authorized Redirect URI:
   `https://<project-ref>.supabase.co/auth/v1/callback`
4. **Supabase Auth**:
   - Buka **Authentication → Providers → Google**, aktifkan dan masukkan Client ID & Client Secret.
   - Buka **Authentication → URL Configuration**, tambahkan ke **Redirect URLs**:
     - `http://localhost:5173` (pengembangan lokal)
     - Domain produksi web Anda
     - `com.ennacard.app://login-callback` (untuk login Google di aplikasi Android Capacitor)
5. **Menjadikan Akun sebagai Admin**:
   Setelah akun Anda pernah login sekali, jalankan query berikut di SQL Editor Supabase:
   ```sql
   update public.profiles set role = 'admin' where email = 'email-anda@gmail.com';
   ```
