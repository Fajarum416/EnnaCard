# Dokumentasi Lengkap Aplikasi EnnaCard

Dokumen ini adalah panduan menyeluruh untuk aplikasi **EnnaCard** — mencakup cara penggunaan, fitur pembelajaran, aturan Papan Peringkat (XP & Liga), panduan operasional untuk **Admin / Sensei**, serta ringkasan keamanan dan pengelolaan teknis.

---

## Daftar Isi

1. [Tentang EnnaCard](#1-tentang-ennacard)
2. [Akses Awal, Login & Navigasi](#2-akses-awal-login--navigasi)
3. [Panduan Pengguna (Siswa / Pelajar)](#3-panduan-pengguna-siswa--pelajar)
   - [3.1 Beranda (Portal)](#31-beranda-portal)
   - [3.2 Modul Kana (Hiragana & Katakana)](#32-modul-kana-hiragana--katakana)
   - [3.3 Modul Kosakata (JLPT N5 & N4)](#33-modul-kosakata-jlpt-n5--n4)
   - [3.4 Modul Kanji (JLPT N5, N4 & JFT)](#34-modul-kanji-jlpt-n5-n4--jft)
   - [3.5 Sistem Pengulangan Terjadwal (FSRS)](#35-sistem-pengulangan-terjadwal-fsrs)
   - [3.6 Dashboard Progres & Profil](#36-dashboard-progres--profil)
4. [Sistem Papan Peringkat, XP & Liga Mingguan (v4.1)](#4-sistem-papan-peringkat-xp--liga-mingguan-v41)
   - [4.1 Ringkasan Cepat untuk Pemula](#41-ringkasan-cepat-untuk-pemula)
   - [4.2 Perhitungan XP per Pelajaran](#42-perhitungan-xp-per-pelajaran)
   - [4.3 Kuota Harian & Bonus Mingguan](#43-kuota-harian--bonus-mingguan)
   - [4.4 Sistem Liga Mingguan & Pembagian Ruangan](#44-sistem-liga-mingguan--pembagian-ruangan)
   - [4.5 Level Otomatis & Modal Performa](#45-level-otomatis--modal-performa)
   - [4.6 Sinkronisasi Offline & Evaluasi Senin](#46-sinkronisasi-offline--evaluasi-senin)
5. [Panduan Admin / Sensei](#5-panduan-admin--sensei)
   - [5.1 Ringkasan Dashboard Admin](#51-ringkasan-dashboard-admin)
   - [5.2 Manajemen Pengguna & Detail Siswa](#52-manajemen-pengguna--detail-siswa)
   - [5.3 Mode Pantau Admin di Papan Peringkat](#53-mode-pantau-admin-di-papan-peringkat)
   - [5.4 Manajemen Materi Kosakata & Kanji](#54-manajemen-materi-kosakata--kanji)
   - [5.5 Pengaturan Admin & Stiker Kuis](#55-pengaturan-admin--stiker-kuis)
6. [Keamanan, Privasi & Operasional Teknis](#6-keamanan-privasi--operasional-teknis)

---

## 1. Tentang EnnaCard

**EnnaCard** adalah aplikasi belajar bahasa Jepang berbasis **Flashcard FSRS (Spaced Repetition)** dan **Quiz interaktif** untuk menguasai:
- **Kana:** Hiragana & Katakana (104 huruf per aksara: 71 tunggal + 33 gabungan *yoon*).
- **Kosakata:** Level **JLPT N5** dan **JLPT N4** per bab.
- **Kanji:** Level **JLPT N5**, **JLPT N4**, dan **JFT / Kerja** per bab.

### Keunggulan Utama
- **Multi-platform:** Tersedia sebagai **Web PWA** (dapat diinstal di HP/desktop) dan aplikasi **Android** (Capacitor).
- **Siap Offline (*Offline-First*):** Progres hafalan dan riwayat sesi tersimpan lokal di perangkat (IndexedDB / Dexie) dan otomatis tersinkron ke server Supabase saat koneksi internet kembali aktif.
- **Pengingat Pintar (FSRS):** Mengatur jadwal ulang setiap kartu secara personal berdasarkan tingkat ingatan masing-masing pengguna.
- **Kompetisi Sehat:** Papan Peringkat dengan sistem Liga Mingguan, kuota harian anti-kelelahan, dan deteksi level otomatis.

---

## 2. Akses Awal, Login & Navigasi

### 2.1 Halaman Sambutan (`WelcomeGate`)
Saat pertama kali membuka aplikasi, pengguna dapat memilih:
1. **Masuk dengan Google (Disarankan):** Progres tersimpan di cloud, bisa sinkron antar perangkat, dan otomatis ikut **Papan Peringkat & Liga**.
2. **Mode Tamu:** Dapat mencoba belajar tanpa login, tetapi data hanya tersimpan lokal di browser/HP dan tidak masuk ke Papan Peringkat.

### 2.2 Onboarding Awal (`/onboarding`)
Pengguna baru yang login dengan Google akan melewati pengaturan singkat:
- **Nama Guru / Pembimbing** *(opsional)*.
- **Target Level Belajar:** `Pemula`, `JLPT N5`, `JLPT N4`, atau `JFT / Kerja`.
- **Modul Aktif:** Memilih materi mana saja yang ingin ditampilkan di navigasi (`Hiragana`, `Katakana`, `Kosakata`, `Kanji`). Minimal 1 modul harus aktif.

> **Catatan:** Pengaturan modul aktif bisa diubah kapan saja di halaman **Profil** (`/profile`). Jika suatu kelas hanya fokus Kanji, pengguna dapat menyembunyikan tab Kana & Kosakata agar navigasi tetap ringkas.

### 2.3 Navigasi (Desktop & Mobile Dock)
- **Desktop:** Menu navigasi di bar atas, lengkap dengan tombol ganti tema (Terang/Gelap), tombol **Mute/Audio**, serta menu profil.
- **Mobile (Layar HP):** Menggunakan **Mobile Dock** di bagian bawah (`Home`, `Kana`, `Kosakata`, `Kanji`) sesuai modul aktif pengguna.
  - Saat masuk ke sesi latihan ketik Kana (`/practice/*`), Mobile Dock **otomatis disembunyikan** agar keyboard HP memiliki ruang lebih lega.
  - Saat keluar akun (*logout*) pada layar kecil, pengguna otomatis diarahkan kembali ke halaman awal pemilihan metode login.

---

## 3. Panduan Pengguna (Siswa / Pelajar)

### 3.1 Beranda (`/` — Portal)
Halaman utama menampilkan:
- **Ringkasan Progres Belajar:** Persentase hafalan Hiragana, Katakana, Kosakata, dan Kanji.
- **Pengingat Jadwal FSRS:** Menampilkan jumlah kartu yang sedang jatuh tempo dan hitung mundur *live* menuju jadwal review berikutnya.
- **Akses Cepat:** Tombol menuju **🏆 Peringkat** (`/leaderboard`), **Dashboard Progres** (`/dashboard`), serta kartu pintasan untuk langsung melanjutkan materi.

### 3.2 Modul Kana (`/hiragana`, `/katakana`, `/practice/:script`)
- **Pemilihan Dek:** Pengguna dapat memilih baris/kolom huruf tertentu (termasuk huruf tunggal & gabungan *yoon*), mode **Huruf** (`/flashcard`) atau **Kata** (`/word`), serta opsi **Hanya yang Jatuh Tempo (SRS)**.
- **Latihan Ketik Romaji:** Mengetik bacaan romaji yang sesuai.
  - Khusus partikel/huruf **`を` / `ヲ`** menggunakan ketikan **`wo`** (bukan `o`).
- **Selesai Sesi:** Menampilkan ringkasan benar/salah, **Badge XP Sesi** (jika login non-admin), dan hitung mundur *live* untuk review berikutnya.

### 3.3 Modul Kosakata (`/vocab`, `/vocab/:level/:chapter`)
Tersedia level **JLPT N5** dan **JLPT N4**, masing-masing dibagi per bab. Di dalam tiap bab terdapat 2 mode:
1. **Mode Flashcard (FSRS):**
   - Kartu 3D yang bisa dibalik untuk melihat arti/bacaan.
   - 4 tombol penilaian ingatan: **Lupa**, **Sulit**, **Ingat**, **Mudah**.
   - Mode **Ulangan Jatuh Tempo** hanya memunculkan kartu yang waktunya diulang.
2. **Mode Quiz:**
   - Pilihan ganda dua arah (Jepang → Arti & Arti → Jepang).
   - Jika pilihan jawaban berbentuk hiragana, romaji disembunyikan agar tidak membocorkan jawaban.
   - **Pengaman Keluar Sesi:** Jika pengguna mengklik navigasi lain saat Quiz masih berjalan, muncul modal konfirmasi agar progres sesi tidak hilang tanpa sengaja.
   - Di akhir Quiz, kartu yang salah bisa langsung dipelajari ulang lewat tombol **Pelajari Kesalahan di Flashcard**.

### 3.4 Modul Kanji (`/kanji`, `/kanji/:level/:chapter`)
Tersedia level **JLPT N5**, **JLPT N4**, dan **JFT / Kerja**, masing-masing dibagi per bab:
1. **Mode Flashcard (FSRS):** Kartu bolak-balik lengkap dengan *onyomi*, *kunyomi*, arti, contoh kata, serta gambar ilustrasi (jika tersedia).
2. **Mode Quiz 3 Tahap:**
   - **Tahap 1 — Pencocokan (*Match*):** Menarik (*drag-and-drop*) pasangan Kanji dengan arti/gambarnya (tanpa bocoran *onyomi*/*kunyomi* di bawah kanji agar menguji ingatan secara objektif).
   - **Tahap 2 — Pilihan Ganda (*Choice*):** Memilih arti atau bacaan yang tepat; ukuran teks Kanji otomatis mengecil bila teks panjang agar tidak terpotong ke bawah. Animasi geser & goyang kartu memiliki ruang napas kiri-kanan agar tidak terpotong di tepi layar.
   - **Tahap 3 — Merangkai Kata Majemuk (*Compound*):** Menyusun gabungan Kanji menjadi kata yang benar.
   - Di layar HP, indikator tahap menampilkan **tahap aktif secara penuh** sejajar papan agar tampilan ringkas dan bebas kedipan scrollbar.

### 3.5 Sistem Pengulangan Terjadwal (FSRS)
EnnaCard menggunakan algoritma **FSRS (Free Spaced Repetition Scheduler)**:
- Setiap kartu memiliki tingkat penguasaan (`box 1` s.d. `box 5`) dan waktu jatuh tempo (`due_at`).
- **Hafal Kuat:** Kartu yang mencapai **`box ≥ 4`**.
- **Notifikasi & Pengingat:** Jika ada kartu yang melewati `due_at`, muncul pengingat FSRS beserta tombol pintasan langsung ke bab yang perlu diulang.

### 3.6 Dashboard Progres (`/dashboard`) & Profil (`/profile`)
- **Dashboard (`/dashboard`):** Menampilkan statistik ringkas, grafik/persentase hafalan per modul, dan riwayat sesi latihan.
- **Profil (`/profile`):** Mengubah nama tampilan, foto profil (batas unggah maks. **15 MB**, dikompres otomatis ke WebP `256×256` melalui modal crop), nama guru/pembimbing, preferensi modul aktif di Dock, preferensi tampilan, tombol **Keluar Akun**, serta opsi **Hapus Akun**.
  - Modal **Edit Profil** dan modal **Atur Foto Profil (Crop)** tampil **bergantian** (`z-[1100]`) agar tidak saling menimpa di semua ukuran layar.
  - Penyimpanan profil memprioritaskan tabel utama `public.profiles` terlebih dahulu agar perubahan nama dan avatar selalu tersimpan konsisten.

---

## 4. Sistem Papan Peringkat, XP & Liga Mingguan (v4.1)

Halaman Papan Peringkat berada di **`/leaderboard`** dan halaman panduannya di **`/leaderboard/guide`** *(versi PDF cetak tersedia di `docs/Panduan_XP_dan_Liga_EnnaCard.pdf`)*.

### 4.1 Ringkasan Cepat untuk Pemula
- **XP** adalah poin semangat belajar yang didapat otomatis setiap selesai latihan/kuis dengan akurasi minimal **50%**.
- **3 Tab Utama:**
  - **🏟️ Liga:** Kelas kecil mingguan (maks. 25 orang) untuk naik/turun tingkat tiap Senin `00:00 WIB`.
  - **🌍 Minggu Ini:** Peringkat seluruh peserta minggu ini (bisa difilter per **Modul** dan per **Level**).
  - **🏆 Total XP:** Akumulasi seluruh XP sejak hari pertama belajar (tidak pernah diulang ke nol dan tidak pernah berkurang).
- **4 Tingkatan Liga (Ikon Medali SVG):** `Bronze` (`/bronze-svg.svg`) → `Silver` (`/silver.svg`) → `Gold` (`/gold.svg`) → `Diamond` (`/diamond.svg`).
- **Tampilan & Navigasi Modern:**
  - **Accordion Ruangan Liga:** Klik kartu Liga untuk membuka daftar ruangan lain ke bawah dan mengintip peringkatnya (tidak memengaruhi nilai). Saat berpindah tab (`Minggu Ini` / `Total XP`) lalu kembali ke **Liga**, ruangan otomatis di-reset ke ruangan milikmu sendiri.
  - **Loading Skeleton:** Halaman Leaderboard (`Liga`, `Minggu Ini`, `Total XP`) dan modal profil menggunakan **DaisyUI `skeleton`** dengan animasi shimmer kustom yang halus di tema terang maupun gelap.
  - **Banner Posisimu Responsif:** Nomor peringkat tampil langsung tanpa kotak dan angka XP + jumlah sesi/hafal tetap rapi di sisi kanan bahkan pada layar kecil.

### 4.2 Perhitungan XP per Pelajaran

| Pelajaran | XP per Jawaban Benar | Bonus ≥ 90% (per 10 soal) | Bonus 100% / Perfect (per 10 soal) | Contoh (10/10 benar) |
| :--- | :---: | :---: | :---: | :---: |
| **Kana** *(ketik)* | **2 XP** | `+5 XP` | `+10 XP` | **30 XP** |
| **Kosakata** *(Quiz)* | **2 XP** | `+6 XP` | `+12 XP` | **32 XP** |
| **Kanji** *(Quiz)* | **3 XP** | `+8 XP` | `+15 XP` | **45 XP** |
| **Flashcard FSRS** | **1 XP** *(kartu ingat)* | — | — | **10 XP** *(kuota terpisah)* |

**Aturan Bonus Nilai:**
- **Setiap 10 soal dalam 1 sesi = 1× bonus** (`10–19 soal = 1×`, `20–29 = 2×`, `30–39 = 3×`, `40–49 = 4×`, `50+ = 5×`). Sisa soal di bawah 10 tidak digabung ke sesi lain (contoh: `2 sesi × 15 soal = 2× bonus`).
- **Maksimal 5× bonus per hari** (khusus Quiz & ketik Kana, hanya selama belum melewati kuota 100 jawaban benar hari itu).
- **Khusus Kosakata & Kanji:** Setiap bab hanya memberi bonus **1 kali dalam sehari** (reset setiap `00:00 WIB`). Oleh karena itu, kesamaan `5×10 = 1×50` berlaku bebas di Kana, dan di Kosakata/Kanji berlaku untuk **bab yang berbeda**.
- **Aturan Anti-Spam:** Sesi dengan akurasi **< 50%** menghasilkan **0 XP** (dan tidak memotong kuota harian).

### 4.3 Kuota Harian & Bonus Mingguan (Zona Waktu WIB / `Asia/Jakarta`)
Terdapat **2 kuota harian terpisah** (reset setiap `00:00 WIB`):
1. **Kuota Quiz & Ketik Kana (berbasis jawaban benar, progresif per kartu, lintas semua modul):**
   - **Jawaban benar ke-1 s.d. ke-50:** **100% XP penuh**.
   - **Jawaban benar ke-51 s.d. ke-100:** **30% XP** pada XP dasar per jawaban *(bonus nilai tetap penuh selama jatah 5×/hari masih ada)*.
   - **Jawaban benar ke-101 dst:** **0 XP** *(bonus juga berhenti; progres hafalan & FSRS tetap tersimpan normal!)*.
2. **Kuota Flashcard FSRS (terpisah):**
   - **Maksimal 20 XP/hari** (`1 XP` per kartu ingat, tanpa bonus nilai).
   - **Tidak memotong** kuota 50/100 milik Quiz & Ketik Kana.

**Bonus Konsistensi & Disiplin:**
- **Bonus Hadir Harian (`+10 XP / hari`):** Selesaikan minimal **1 sesi valid berisi ≥ 10 soal** (akurasi ≥ 50%) pada hari WIB tersebut. Aktif 7 hari = **+70 XP/minggu**.
- **Bonus Tuntas Ulangan FSRS (`+15 XP / minggu`, Terkunci):** Kerjakan minimal **10 soal** minggu itu (gabungan semua sesi) dan bereskan seluruh kartu jatuh tempo hingga **0 tunggakan FSRS** (walaupun kartu jatuh tempo minggu itu < 10, tetap sah). Begitu tercapai, **`+15 XP` langsung terkunci** sampai Senin dan tidak akan hilang meski nanti ada kartu jatuh tempo baru.

### 4.4 Sistem Liga Mingguan & Pembagian Ruangan
- **Evaluasi & Reset:** Berjalan otomatis dan atomik setiap **Senin pukul 00:00 WIB** (tanpa perlu cron eksternal).
- **Pembagian Ruangan (Maks. 25 Orang/Ruangan):**
  - Setiap Senin, ruangan dibentuk dari peserta minggu lalu: **1–25 orang** berada di **1 ruangan** (`24 orang = 1 ruangan`), dan mulai **26 orang ke atas dibagi rata** (`26 → 13 + 13`).
  - Peserta susulan yang masuk di tengah minggu otomatis ditempatkan ke **ruangan paling sepi** (atau dibuatkan ruangan baru jika seluruh ruangan di liga tersebut sudah penuh 25 orang).
  - Peserta **tidak dipindahkan ruangan di tengah minggu**.
- **Aturan Naik & Turun Liga (Pembulatan ke bawah / `FLOOR 20%`):**

| Ukuran Ruangan | Naik Liga (Zona Hijau) | Turun Liga (Zona Merah) |
| :--- | :--- | :--- |
| **5–9 orang** | **1 teratas** (wajib ≥ 150 XP) | **1 terbawah** |
| **10–14 orang** | **2 teratas** (wajib ≥ 150 XP) | **2 terbawah** |
| **15–19 orang** | **3 teratas** (wajib ≥ 150 XP) | **3 terbawah** |
| **20–24 orang** | **4 teratas** (wajib ≥ 150 XP) | **4 terbawah** |
| **25 orang** | **5 teratas** (wajib ≥ 150 XP) | **5 terbawah** |
| **1–4 orang** | **Capai target ≥ 300 XP** | **Tidak ada turun bagi yang > 0 XP** |

- **Aturan Khusus `0 XP` & Pembersihan Akun Pasif:**
  - Di atas **Bronze** (`Silver / Gold / Diamond`), peserta dengan **`0 XP` otomatis turun 1 liga** di ukuran ruangan berapa pun (termasuk 1–4 orang), dan **mengisi jatah turun 20% lebih dulu** agar peserta aktif tidak ikut terseret turun.
  - Khusus **Bronze** tidak ada degradasi, dan khusus **Diamond** tidak ada promosi lagi.
  - Begitu sudah berada di **Bronze** dan absen 1 minggu penuh (`0 XP`), minggu berikutnya akun tersebut **otomatis dikeluarkan dari ruangan** sampai kembali aktif belajar — agar ruangan tidak menumpuk akun pasif.
- **Penentu Nilai Seri (Jika XP Sama):**
  1. **Akurasi minggu ini** yang lebih tinggi.
  2. **Siapa yang lebih dulu** mencapai skor tersebut.

### 4.5 Level Otomatis & Modal Performa
- **Level Efektif Otomatis (Anti-Manipulasi):** Label & filter level di Papan Peringkat (`Pemula`, `JLPT N5`, `JLPT N4`, `JFT / Kerja`) dideteksi otomatis dari materi tertinggi yang benar-benar dikerjakan (minimal **1 sesi valid** atau **5 kartu dipelajari** di level tersebut), kecuali jika Admin menetapkan override manual. Pengaturan ini **tidak** mengubah tab Dock pengguna.
- **Modal Performa Peserta:** Mengklik kartu Top 3 atau baris `#4–#50` membuka modal animasi berisi:
  - Avatar dengan border warna peringkat (Emas `#1` + mahkota `👑`, Perak `#2`, Perunggu `#3`), badge Liga, level, dan streak harian.
  - 3 kartu ringkasan terpisah: **XP Minggu Ini**, **Total XP**, dan **Akurasi Rata-rata**.
  - Kalender aktif 7 hari (`Sen–Min` WIB), status disiplin FSRS, bonus hadir & tuntas ulangan terkunci, serta 2 kuota harian terpisah (**Quiz/Kana** & **Flashcard**).
  - Daftar **Hafalan Kuat per Modul** (hanya menampilkan modul yang sudah pernah dipelajari).

### 4.6 Sinkronisasi Offline & Evaluasi Senin
- Sesi offline yang tersinkron dalam **≤ 48 jam** sebelum evaluasi **Senin 00:00 WIB** dihitung penuh di Liga & Minggu Ini.
- Sesi yang tersinkron **setelah evaluasi Senin 00:00 WIB** (atau selisih `> 48 jam`) tetap aman masuk ke **Total XP** dan **jadwal FSRS**, tetapi tidak mengubah hasil Liga yang sudah ditutup.

---

## 5. Panduan Admin / Sensei

Halaman Admin dapat diakses di **`/admin`** khusus oleh akun dengan `role = 'admin'`.

### 5.1 Ringkasan Dashboard Admin (`/admin`)
- **Kartu Ringkasan 3 Modul:** Menampilkan statistik progres **Kana**, **Kosakata**, dan **Kanji** secara menyeluruh.
- **Top 10 Kesalahan Global:** Tab terpisah per modul (`Kana`, `Kosakata`, `Kanji`) untuk melihat kartu apa yang paling sering salah dijawab oleh seluruh siswa — berguna sebagai bahan evaluasi kelas.
- **Tabel Jadwal FSRS Siswa:**
  - Toggle **Sudah Lewat** *(merah)* untuk melihat siswa yang menunggak review, dan **Jadwal Berikutnya** *(hijau)* untuk melihat siswa yang segera jatuh tempo.
  - Dilengkapi **filter durasi** sejajar toggle (mis. lewat > 1 hari, > 3 hari, > 7 hari, atau jadwal dalam 24 jam / 3 hari ke depan).

### 5.2 Manajemen Pengguna & Detail Siswa (`/admin/users` & `/admin/users/:id`)
- **Daftar Siswa (`/admin/users`):** Pencarian berdasarkan nama/email, melihat ringkasan progres 4 modul, level belajar, status aktif/nonaktif, dan jatuh tempo FSRS.
- **Detail Siswa (`/admin/users/:id`):**
  - Melihat 4 progress bar penguasaan, ringkasan jadwal FSRS *live*, dan tab riwayat sesi detail untuk **Kana**, **Kosakata**, dan **Kanji** (termasuk rincian tahap & rating FSRS).
  - **Atur Level Leaderboard (Override Admin):** Dropdown untuk menetapkan level secara manual (`Pemula`, `JLPT N5`, `JLPT N4`, `JFT / Kerja`) atau mengembalikannya ke **`Otomatis (dari materi)`**. Perubahan manual ikut menyelaraskan label level di daftar siswa, detail siswa, dan profil siswa.
  - **Menu Aksi (Titik 3):**
    - **Reset Progres:** Menghapus seluruh progres & riwayat belajar siswa.
    - **Ubah Peran:** Menjadikan akun sebagai `Admin` atau `Pengguna`.
    - **Aktifkan / Nonaktifkan Akun:** Akun nonaktif tidak dapat masuk ke Papan Peringkat.

### 5.3 Mode Pantau Admin di Papan Peringkat (`/leaderboard`)
- Akun **Admin otomatis disembunyikan** dari seluruh daftar peringkat (`Liga`, `Minggu Ini`, `Total XP`) agar kompetisi murni untuk siswa.
- Di tab **Liga**, Admin melihat banner **Mode Pantau Admin** dan dropdown **Pilih Kelas / Ruangan** yang menampilkan seluruh ruangan aktif minggu ini di semua tier (`Bronze` s.d. `Diamond`) beserta jumlah pesertanya (`X/25 siswa`).

### 5.4 Manajemen Materi Kosakata (`/admin/vocab`) & Kanji (`/admin/kanji`)
- Menambah, mengubah, atau menghapus bab dan kartu Kosakata/Kanji secara langsung.
- **Impor & Ekspor Excel (`.xlsx`):** Mendukung pengisian materi massal menggunakan file spreadsheet.
- **Unggah & Potong Gambar:** Tersedia modal crop gambar (`ImageCropModal`) untuk kartu bergambar.

### 5.5 Pengaturan Admin (`/admin/settings`)
- **Stiker Hasil Kuis:** Mengelola daftar stiker motivasi yang muncul di layar selesai kuis berdasarkan rentang akurasi (mis. `< 50%`, `50–89%`, `90–99%`, `100%`).
- Pengaturan konfigurasi global aplikasi lainnya.

---

## 6. Keamanan, Privasi & Operasional Teknis

### 6.1 Privasi Data Papan Peringkat
- Papan Peringkat **tidak pernah mengekspos `email` maupun UUID asli** pengguna lain.
- Identifikasi profil publik menggunakan `entry_key` (hash MD5 12 karakter) melalui fungsi RPC `SECURITY DEFINER` yang hanya mengembalikan metrik belajar publik.
- Akun Admin dan akun yang dinonaktifkan otomatis dikecualikan di sisi server (SQL).

### 6.2 Pengaman Integritas & Anti-Curang di Database
- **Kolom `synced_at`:** Diisi otomatis dari jam server PostgreSQL pada `BEFORE INSERT` untuk mencegah pemalsuan tanggal mundur (*backdating*) di Liga/Minggu Ini (toleransi offline maks. 48 jam sebelum evaluasi Senin `00:00 WIB`).
- **Constraint Kewajaran:** Membatasi `0 ≤ correct_cards ≤ total_cards ≤ 200` pada tabel sesi.
- **Rate-Limit Trigger:** Membatasi maksimal **15 insert sesi per menit** per pengguna.
- **Filter Durasi Tidak Wajar:** Sesi dengan `≥ 10` kartu dan rata-rata durasi `< 0,5 detik/kartu` diabaikan dari perhitungan XP.

### 6.3 Daftar Migrasi SQL Utama (`supabase/migrations/`)
Pastikan migrasi berikut sudah dijalankan berurutan di **Supabase SQL Editor** untuk lingkungan produksi:
1. `20261121000000_init.sql` — Skema inti (`profiles`, `card_progress`, `study_sessions`, `user_settings`).
2. `20261124000000_vocab.sql` & `20261125000000_kanji.sql` — Tabel progres & sesi Kosakata dan Kanji.
3. `20261205000000_admin_overview_v2.sql` — Statistik Dashboard Admin v2 (3 modul & Top 10 Kesalahan Global).
4. `20261206000000_leaderboard.sql` — Fondasi Papan Peringkat v1.
5. `20261207000000_leaderboard_leagues.sql` — **Leaderboard v4.1 Lengkap** (ekonomi XP terpusat, kuota terpisah Flashcard 20 XP, bonus per 10 soal, bonus tepat waktu terkunci `+15 XP`, Liga 4 tier & pembagian ruangan rata, level otomatis + override Admin, `synced_at` & rate-limit trigger).

---

*Dokumentasi ini disusun berdasarkan kondisi kode terbaru pada branch `develop` (termasuk pembaruan UI Leaderboard, medali SVG liga, modal crop profil bergantian, dan perbaikan Quiz Kanji).*
