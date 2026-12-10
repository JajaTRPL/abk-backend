# Dashboard, Sesi, dan Hasil Sesi mengikuti Figma (bagian 2)

Tanggal: 2026-12-09. Status: **menunggu persetujuan user**. Ukuran: perubahan sedang, tanpa migrasi.
Rujukan: `rujukan/school-dashboard.png`, `school-daftar-sesi-aktif.png`, `school-daftar-hasil-sesi.png`,
`school-hasil-sesi.png`, `wali-konfirmasi-anak.png`. Spec induk: `2026-11-22-sekolah-api-design.md`.

## Intent

Figma halaman Dashboard, Sesi Skrining, Hasil Skrining, dan Hasil Sesi butuh angka ringkasan, filter tanggal,
pencarian, urutan, dan kolom tahap yang belum ada. Sekolah hanya membaca hasil yang sudah lengkap.

## Keputusan user

| No | Keputusan |
|---|---|
| K1 | Daftar dan detail hasil **hanya untuk anak yang sudah selesai** seluruh tahapnya (pilihan A). |
| K2 | Filter tanggal berupa rentang, dikirim sebagai query `tanggal_dari` / `tanggal_sampai`, tidak disimpan. |
| K3 | Halaman Hasil Skrining memakai `GET /sesi` yang sama dengan halaman Sesi Skrining. |
| K4 | Konfirmasi anak di alur orang tua menampilkan jenis kelamin. |
| K5 | Setiap perubahan endpoint ikut memperbarui Postman. |

## Approaches

1. **Memperluas endpoint yang ada + satu endpoint dashboard (dipilih).** Tanpa tabel atau migrasi. Angka dihitung
   saat diminta; data per sekolah kecil (puluhan sesi, ratusan siswa).
2. Endpoint hasil terpisah untuk halaman Hasil Skrining: ditolak, kolomnya sama dengan `GET /sesi`.
3. Menyimpan angka ringkasan di tabel: ditolak, butuh sinkronisasi tanpa manfaat pada ukuran data ini.

## Perubahan

### Dashboard: `GET /api/sekolah/dashboard` (baru)
`data`:
- `total_sesi`: semua sesi sekolah.
- `sesi_aktif`: sesi berstatus `aktif`.
- `siswa_diskrining`: jumlah siswa **berbeda** yang punya minimal satu hasil `selesai = true` di sesi sekolah ini.
- `sesi_terbaru`: 5 sesi terbaru, bentuk baris sama dengan item `GET /sesi`.

### Daftar sesi: `GET /api/sekolah/sesi`
Query baru (semua opsional, digabung dengan `status` yang sudah ada):
- `search`: kode sesi, nama sesi, atau nama tes (`contains`).
- `tanggal_dari`, `tanggal_sampai`: `YYYY-MM-DD`, inklusif, menyaring `tanggal_pelaksanaan`. Salah satu boleh
  kosong. Format salah atau `tanggal_dari > tanggal_sampai`: 400.
- `sort`: `desc` (bawaan, terbaru dulu) atau `asc`, berdasarkan `tanggal_pelaksanaan` lalu `id`. Nilai lain: 400.

### Hasil satu sesi: `GET /api/sekolah/sesi/:id/hasil`
- Daftar hanya berisi hasil `selesai = true` (K1). Filter `status` dihapus: query `status` diabaikan.
- Query baru: `tahap` (`level_1` / `level_1_dan_2`), `kelas_id`, `sort` nama siswa (`asc` bawaan / `desc`).
  `search` nama siswa tetap. Nilai `tahap`, `kelas_id`, atau `sort` yang salah: 400.
- Tiap baris ditambah `tahap` dan `siswa.kelas_id`; `status` tetap dikirim (selalu `"selesai"`).
  - `level_1_dan_2`: punya minimal satu `hasil_tes` dengan tes Level 2. `level_1`: tidak punya.
- `sesi` ditambah `tanggal_pelaksanaan`, `jumlah_selesai`, `jumlah_belum_selesai`. `jumlah_peserta` tetap semua yang
  sudah mulai ("Total Peserta").
- `ringkasan`: `{ level_1, level_2 }` dari hasil yang selesai saja, tidak ikut filter/search.
  `level_1` = jumlah hasil selesai (kartu "menyelesaikan Level 1"); `level_2` = berapa di antaranya yang ikut
  Level 2 (kartu "melanjutkan ke Level 2").
- Urutan bawaan diganti dari `created_at desc` menjadi nama siswa `asc` (Figma: sort pada kolom Nama Siswa).

### Detail hasil: `GET /api/sekolah/hasil/:id`
- Hasil yang belum selesai: 404 `Hasil skrining belum tersedia. Hasil dapat dilihat setelah orang tua menyelesaikan seluruh pengisian.`
- Hasil yang tidak ada atau milik sekolah lain: tetap 404 `Hasil skrining tidak ditemukan.`
- Bentuk respons tidak berubah.

### Konfirmasi anak: `GET /api/public/skrining/sesi/:kode/siswa/:id`
- Ditambah `jenis_kelamin` (`L` / `P`). Pencarian siswa (`cariSiswa`) tetap nama + kelas saja.

## Postman

Selain memperbarui request yang ada (K5), **setiap filter, search, dan sort mendapat request contoh sendiri**
(permintaan user 2026-12-09), supaya terlihat bahwa daftar itu bisa difilter dan bagaimana caranya.

- Letak: sub-folder **"Contoh Filter"** di dalam folder Postman masing-masing (Kelas, Siswa, Sesi Skrining,
  Hasil Skrining). Satu request per filter, query-nya sudah aktif dengan nilai dari data seed.
- Nama request menyebut filternya, misalnya *GET Daftar Sesi - rentang tanggal*.
- Deskripsi tiap contoh: apa yang disaring, format nilai, boleh digabung dengan filter apa, dan error bila nilainya
  salah.
- Request contoh **tidak punya script** penyimpan variabel, supaya `sesi_id`, `kelas_id`, dan lainnya tidak tertimpa
  saat contoh dijalankan.
- Cakupan: filter bagian 2 dan juga filter yang sudah ada di folder Sekolah:

| Folder | Request contoh |
|---|---|
| Kelas | `search`, `tahun_ajaran`, `tingkat` |
| Siswa | `search` (nama atau NISN), `kelas_id`, paginasi `page`/`limit` |
| Sesi Skrining | `status`, `search`, rentang `tanggal_dari`/`tanggal_sampai`, satu sisi tanggal saja, `sort=asc`, gabungan beberapa filter |
| Hasil Skrining | `tahap=level_1`, `tahap=level_1_dan_2`, `kelas_id`, `search` nama siswa, `sort=desc` |

- `postman/README.md` menjelaskan sub-folder ini dan jumlah request diperbarui.

## Akibat
- Seed contoh: Hendra (Level 2 belum) dan Intan (Level 1 sebagian) tidak muncul di daftar hasil, tetapi terhitung
  di `jumlah_belum_selesai`. Postman README diperbarui.
- Test lama yang membaca detail hasil belum selesai dan filter `status` diubah.
- `kelas` di hasil tetap kelas siswa **saat ini** (Q21 terbuka); filter `kelas_id` memakai kelas saat ini juga.

## Di luar cakupan
Teks arti/rekomendasi (bagian 3), impor (bagian 4), ekspor (bagian 5), checkbox pilih sesi/siswa (dipakai ekspor,
bagian 5).

## Tes
- Validator: rentang tanggal (format, terbalik, satu sisi), `sort`, `tahap`, `kelas_id`.
- Service: `where` sesi untuk search + rentang; dashboard menghitung siswa berbeda dari hasil selesai; daftar hasil
  hanya `selesai: true`, filter tahap via relasi `hasil_tes`, ringkasan tidak ikut filter; detail belum selesai 404.
- Route: `GET /dashboard` (200, 403 untuk peran lain), query baru di `GET /sesi` dan `GET /sesi/:id/hasil`.
- DB test: tahap dan ringkasan dari data seed contoh (sesi `HSLDMO`: 7 selesai, 5 di antaranya Level 2).
