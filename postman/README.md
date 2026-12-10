# Pengujian API

Koleksi: `capstone-backend.postman_collection.json` (format Postman v2.1, 97 request).
Environment: `capstone-backend.postman_environment.json` (disarankan, berisi semua variabel koleksi dengan nilai awal).

## Impor

Kedua file bisa dipakai di Postman maupun Hoppscotch. **Environment wajib diimpor dan dipilih**: script penyimpan menulis ke environment yang aktif (`pm.environment.set`), dan tanpa environment aktif nilainya tidak tersimpan ke mana pun.

**Hoppscotch:**

1. *Collections* -> *Import* -> *Import from Postman* -> pilih file koleksi. Saat ditanya, **setujui impor script** (fitur eksperimental) supaya script penyimpan token dan id ikut terbawa.
2. *Environments* -> *Import* -> *Import from Postman* -> pilih file environment.
3. Pilih environment **Capstone Backend - Local Environment** di pojok kanan atas.
4. Bila memakai Hoppscotch di browser (hoppscotch.io), aktifkan interceptor **Agent** (atau ekstensi browser) supaya bisa memanggil `localhost`. Hoppscotch Desktop tidak perlu.

Bila script tidak ikut terimpor (versi Hoppscotch lama atau impor script ditolak), salin `data.token` dari respons login ke `auth_token` / `token_sekolah`, dan id dari respons *GET Daftar ...* ke variabel yang sesuai, secara manual di environment.

**Postman:** *Import* -> pilih file koleksi dan environment, lalu pilih environment **Capstone Backend - Local Environment** di pojok kanan atas.

## Persiapan

1. `npm run dev` (server di `http://localhost:5000`).
2. `npm run db:seed` bila akun demo belum ada.
3. Isi variabel `password` di environment dengan nilai `SEED_PASSWORD` dari `.env` Anda. Hoppscotch mengimpor `password` sebagai *secret*, jadi nilainya memang harus diisi manual.

Variabel `password` sengaja dikosongkan di kedua file supaya sandi tidak ikut ter-commit. Akun Super Admin dan akun sekolah demo memakai sandi yang sama.

Environment sudah berisi nilai awal untuk semua variabel:

- **Id** mengikuti data seed pada DB yang baru di-reset (`npx prisma migrate reset`, lalu `npm run db:seed`): sekolah, kelas, siswa, sesi, dan tes Level 1 bernilai `1`; `tes_l2_id` = `5` (Depresi, punya tabel T-Score); `rentang_id` = `9` (rentang pertama Depresi). Bila DB Anda berisi data lain, jalankan request *GET Daftar ...* agar id diganti otomatis.
- **Token** dan id yang hanya ada setelah sebuah request dijalankan diisi teks petunjuk, misalnya `jalankan-POST-Login-dulu`. Bila request dijalankan sebelum token diisi, server membalas `401 Token autentikasi tidak valid.`, bukan memakai cookie lama tanpa terlihat.

Variabel koleksi di file koleksi hanya cadangan untuk Postman tanpa environment; script tidak menulis ke sana, karena Hoppscotch belum mendukung `pm.collectionVariables`.

## Isi koleksi

| Folder | Endpoint |
|---|---|
| Sistem | health check |
| Autentikasi | login, profil saya, logout |
| Skrining Publik | 10 langkah, dari validasi kode sesi sampai pengiriman bagian lanjutan |
| Sekolah | login sekolah, dashboard, kelas (termasuk ringkasan), siswa, sesi skrining, hasil skrining, impor siswa dari Excel, ekspor PDF hasil, serta sub-folder *Contoh Filter* (45 request) |
| Super Admin | dashboard, kelola sekolah, akhiri sesi, tes skrining, pertanyaan, pemetaan domain, penilaian, interpretasi (38 request) |

## Folder Sekolah

1. Jalankan *POST Login Sekolah* (`identifier_sekolah` = `sd_demo`). Token disimpan ke `token_sekolah`, jadi token Super Admin di `auth_token` tidak tertimpa.
2. Jalankan request *Daftar* lebih dulu (Kelas, Siswa, Tes Level 1, Sesi). Masing-masing mengisi id yang dipakai request berikutnya.
   - *GET Daftar Kelas* juga mengirim `ringkasan` (Total Siswa, Total Kelas) untuk halaman Kelola Siswa. Aktifkan query `search` untuk mencari nama kelas, nama siswa, atau NISN. *GET Ringkasan Kelas* hanya mengirim angka ringkasan.
   - *POST Tambah Kelas* cukup mengirim `nama` ("5B"), seperti tombol "Tambahkan Kelas" di form siswa. `tingkat` dan `tahun_ajaran` diisi otomatis.
   - *POST Tambah Siswa*: `tanggal_lahir` boleh dihapus dari body.
3. *POST Buat Sesi* juga mengisi `kode_sesi`, jadi folder *Skrining Publik* langsung memakai sesi baru itu.
4. Setelah orang tua **menyelesaikan seluruh tahap** alur publik, jalankan *GET Daftar Hasil Sesi* lalu *GET Detail Hasil Siswa*. Hasil yang belum selesai tidak muncul di daftar, dan detailnya dibalas `404` "belum tersedia".

*GET Dashboard Sekolah* berisi angka halaman Dashboard dan 5 sesi terbaru.

*GET Detail Hasil Siswa* menampilkan hasil Level 2 per instrumen. Field yang terisi bergantung pada `metode_skoring`; tabelnya ada di deskripsi request.

### Impor siswa dari Excel

Tiga request di folder Siswa mengikuti alur Figma: *GET Unduh Template Impor* (pakai **Send and Download**), *POST Pratinjau Impor Siswa* (tidak menyimpan), lalu *POST Impor Siswa* dengan file yang sama.

Body kedua request POST memakai `form-data` dengan field `file`. File contoh ada di `postman/contoh-impor-siswa.xlsx`: 13 baris, 8 valid dan 5 bermasalah, termasuk kelas baru 5A dan 6B dan penulisan `4 A` / `Kelas 4a` yang digabung ke kelas seed 4A. Bila Postman tidak menemukan file itu, pilih ulang di tab **Body** (Postman menyimpan path file relatif terhadap folder kerjanya).

*POST Impor Siswa* benar-benar menyimpan. Setelah sekali dijalankan, pratinjau berikutnya menandai baris yang sama sebagai "NISN sudah terdaftar".

### Ekspor PDF hasil

Tiga request di folder Hasil Skrining, semuanya dijalankan dengan **Send and Download**:

| Request | Hasil |
|---|---|
| *GET Ekspor PDF Hasil Siswa* | Satu PDF untuk `hasil_id` |
| *POST Ekspor PDF Hasil Sesi* | ZIP berisi satu PDF per anak di `sesi_id`. Body `hasil_ids` kosong = semua anak yang sudah selesai |
| *POST Ekspor PDF Beberapa Sesi* | ZIP berisi satu PDF per sesi (body `sesi_ids`, 1–10 sesi) |

Untuk data contoh, jalankan dulu *GET Daftar Sesi* dengan `search=HSLDMO` lalu *GET Daftar Hasil Sesi*, agar `sesi_id` dan `hasil_id` terisi. Hanya hasil yang sudah selesai yang bisa diekspor; sesi `HSLDMO` menghasilkan 7 PDF.

### Contoh Filter

Folder Kelas, Siswa, Sesi Skrining, dan Hasil Skrining masing-masing punya sub-folder **Contoh Filter**: satu request per filter, search, atau sort, dengan query yang sudah aktif dan bernilai data seed. Deskripsi tiap request menjelaskan apa yang disaring, format nilainya, dan error bila nilainya salah. Request contoh tidak punya script, jadi `sesi_id`, `kelas_id`, dan variabel lain tidak tertimpa.

| Folder | Contoh |
|---|---|
| Kelas | `search` (nama kelas, nama siswa, NISN), `tahun_ajaran`, `tingkat` |
| Siswa | `search` nama, `search` NISN, `kelas_id`, `page`/`limit` |
| Sesi Skrining | `status`, `search` (kode, nama sesi, nama tes), rentang `tanggal_dari`/`tanggal_sampai`, satu sisi tanggal, `sort=asc`, gabungan |
| Hasil Skrining | `tahap=level_1`, `tahap=level_1_dan_2`, `kelas_id`, `search` nama siswa, `sort=desc` |

Request utama (*GET Daftar ...*) juga memuat query yang sama dalam keadaan nonaktif; centang untuk mencobanya.

## Data contoh dari seed

`npm run db:seed` juga membuat sesi **`HSLDMO`** ("Skrining Contoh Hasil (Seed)") berisi 9 siswa kelas 4A yang hasilnya sudah terisi. Jawaban dikirim lewat layanan skrining yang sama dengan alur orang tua, jadi angkanya dihitung oleh aplikasi. Setelah *Login Sekolah*, jalankan *GET Daftar Sesi* dengan query `search=HSLDMO` dicentang (sesi itu tersimpan ke `sesi_id`), lalu *GET Daftar Hasil Sesi* dan *GET Detail Hasil Siswa*. Untuk siswa lain, ganti `hasil_id` dengan `id` dari daftar.

Daftar hasil hanya memuat 7 anak yang sudah selesai (`ringkasan: { level_1: 7, level_2: 5 }`). Hendra dan Intan masih mengisi, jadi hanya terhitung di `sesi.jumlah_belum_selesai` (2).

| Siswa | Status | Yang bisa dicek |
|---|---|---|
| Andi Pratama | selesai | Tidak ada domain terindikasi, `perlu_tindak_lanjut: false` |
| Bunga Lestari | selesai | Psikosis terindikasi, domain tanpa Level 2 |
| Citra Maharani | selesai | Depresi: mentah 36, prorata 36, T-Score 68.7, Sedang (contoh Figma) |
| Dimas Saputra | selesai | Somatik prorata 10 → 12 (Sedang); Gangguan Tidur total 23 tanpa kategori |
| Eka Wulandari | selesai | Inatensi rata-rata 1.63 (Sedang); Iritabilitas 0.67 (Ringan - Sedang), soal 7 tidak dihitung |
| Fajar Nugroho | selesai | Kemarahan T 72.7 (Parah), Mania total 7 (Kemungkinan tinggi), Kecemasan T 57.1 (Ringan) |
| Gita Permata | selesai | Penggunaan Zat per item, ada jawaban "Tidak tahu" tanpa skor |
| Hendra Kurniawan | belum_selesai | Level 1 terkirim, Level 2 Depresi belum dikerjakan. Tidak muncul di daftar hasil |
| Intan Safitri | belum_selesai | Level 1 baru 10 dari 25 soal. Tidak muncul di daftar hasil |

Sesi `ABC123` tetap kosong, sehingga alur *Skrining Publik* bisa dicoba dari awal dengan "Siswa Demo Satu" atau "Siswa Demo Dua". Siswa di sesi `HSLDMO` yang sudah punya hasil hanya melanjutkan percobaan yang ada.

## Folder Super Admin

1. Login dengan akun Super Admin (`identifier` = `superadmin@demo.test`).
2. Jalankan *GET Daftar Domain (Kategori Asesmen)* dan *GET Daftar Tes Skrining* lebih dulu. Keduanya mengisi `kategori_id`, `tes_l1_id`, dan `tes_l2_id` yang dipakai request lain.
3. Request tulis (tambah, ubah, hapus) benar-benar mengubah database. Jalankan di database pengembangan.

*GET Daftar Tes Skrining* menyimpan tes Level 2 pertama ke `tes_l2_id`. Untuk melihat tabel konversi T-Score di *GET Konfigurasi Penilaian*, ganti `tes_l2_id` dengan id instrumen Depresi, Kemarahan, atau Kecemasan.

Tidak ada alias `/api/admin/...`; prefix tersebut mengembalikan 404. Logout hanya lewat `POST /api/auth/logout`.

## Menjalankan alur skrining

Jalankan folder *Skrining Publik* berurutan dari atas. Tiap request menyimpan nilai yang dibutuhkan request berikutnya, jadi tidak perlu salin-tempel token.

Pada langkah 5-6, ulangi *GET Daftar Pertanyaan Skrining Awal* lalu *PUT Simpan Jawaban (Autosave)* bergantian sampai `total_dijawab` sama dengan `total_soal`, baru kirim Skrining Awal. Skrining Awal sekarang berisi 25 soal. Variabel `kode_sesi` default `ABC123` mengikuti data seed; *Sekolah → POST Buat Sesi* menggantinya dengan kode sesi baru.
