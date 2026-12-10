# Impor Excel Siswa (bagian 4)

Tanggal: 2026-12-09. Status: **menunggu persetujuan user**. Ukuran: perubahan sedang, tanpa migrasi, 2 dependency baru.
Rujukan: `rujukan/school-impor-template.png`, `school-impor-file.png`, `school-impor-validasi.png`,
`Konfirmasi impor.png`, `school-impor-hasil.png`, `school-kelola-siswa-setelah-impor.png`.

## Intent

Sekolah menambah banyak siswa sekaligus dari file Excel. Alur Figma: unduh template, unggah file, lihat **Validasi dan
Pratinjau Data** (semua baris beserta status), konfirmasi, lalu **Hasil Impor**. Baris bermasalah tidak disimpan; baris
valid tetap disimpan. Kelas yang belum ada dibuat otomatis setelah konfirmasi.

## Keputusan user

| No | Keputusan |
|---|---|
| K1 | Alur dua langkah: pratinjau (tidak menyimpan) lalu konfirmasi (menyimpan). |
| K2 | Template punya kolom **Tahun Ajaran** (opsional). Kosong = tahun ajaran berjalan. |
| K3 | Nama kelas fleksibel; nama yang **sangat mirip digabung** ke satu kelas (berbeda dari teks Figma "tidak digabungkan otomatis"). |
| K4 | Penggabungan dikerjakan **di kode**, tanpa kolom atau migrasi baru (pilihan termudah). Aturan sama berlaku di form "Tambahkan Kelas". |
| K5 | Jenis kelamin di Excel ditulis "Laki-laki" / "Perempuan"; disimpan `L` / `P`. |

## Approaches

1. **Unggah ulang file yang sama saat konfirmasi (dipilih).** Backend memeriksa ulang sebelum menyimpan; tidak ada data
   pratinjau yang disimpan sementara di server, dan data dari frontend tidak dipercaya begitu saja.
2. Menyimpan hasil pratinjau di server lalu konfirmasi dengan id: ditolak, butuh tabel/penyimpanan sementara dan
   pembersihan.
3. Frontend mengirim JSON baris valid saat konfirmasi: ditolak, tetap harus divalidasi ulang, jadi tidak lebih sederhana.

Penggabungan nama kelas: kolom `nama_kunci` + unique di DB (paling kuat) dan merapikan `nama` saat disimpan (mengubah
tulisan sekolah) ditolak untuk sekarang; dipilih pembandingan di kode (K4).

## Dependency baru

| Paket | Versi | Lisensi | Kegunaan |
|---|---|---|---|
| `exceljs` | 4.4.0 | MIT | Membaca `.xlsx` (`workbook.xlsx.load(buffer)`) dan membuat template (`writeBuffer()`) |
| `multer` | 2.5.0 | MIT | Menerima unggahan `multipart/form-data` di memori (`memoryStorage`, `limits.fileSize`) |

Catatan: rilis terakhir `exceljs` sudah lama (paket terakhir diubah 2024-12). Dipilih karena satu paket cukup untuk baca
dan tulis. Cadangan bila bermasalah: `read-excel-file` + `write-excel-file`. `xlsx` (SheetJS) di npm tidak dipakai
karena versi npm-nya tidak diperbarui.

## Endpoint (semua di `/api/sekolah`, hanya SEKOLAH aktif)

### `GET /siswa/impor/template`
- Unduh `template-impor-siswa.xlsx`: satu sheet, baris 1 berisi header `Nama Lengkap`, `NISN`, `Kelas`,
  `Jenis Kelamin`, `Tahun Ajaran`. Kolom NISN berformat teks agar nol di depan tidak hilang.

### `POST /siswa/impor/pratinjau`
- Body `multipart/form-data`, field `file`. **Tidak menyimpan apa pun.**
- Respons `data`:
  - `ringkasan { total, valid, bermasalah }` (kartu Total Baris Data, Data Valid, Data Bermasalah).
  - `baris[]`: `{ baris, nama, nisn, kelas, jenis_kelamin, tahun_ajaran, status: "valid" | "bermasalah", masalah: string[], catatan: string[] }`.
    `baris` = nomor baris di Excel. `kelas` = nama akhir setelah digabung. `catatan` berisi `"Kelas baru"` dan/atau
    `"Digabung ke 5A"`. `jenis_kelamin` dikirim apa adanya dari file.
  - `per_kelas[]`: `{ nama, tahun_ajaran, jumlah_siswa, baru: boolean }` dari baris valid (dialog konfirmasi).
  - `kelas_baru[]`: `{ nama, tahun_ajaran }`.

### `POST /siswa/impor`
- Body sama (file yang sama diunggah ulang). Diperiksa ulang dengan aturan yang sama, lalu dalam **satu transaksi**:
  buat kelas baru, lalu simpan semua siswa valid.
- Respons `data`: `siswa_ditambahkan`, `bermasalah`, `per_kelas[]`, `kelas_baru[]`, `total_setelah_impor { total_siswa, total_kelas }`
  (pakai `getRingkasan` bagian 1).
- "Gagal saat impor" di Figma: dihitung frontend = `ringkasan.valid` dari pratinjau − `siswa_ditambahkan` (baris yang
  berubah status di antara pratinjau dan konfirmasi). Backend tidak menyimpan hasil pratinjau.
- Tabrakan saat menulis (misalnya NISN didaftarkan di detik yang sama): transaksi dibatalkan, 409
  `Data siswa berubah saat impor. Unggah ulang file untuk memeriksa kembali.`

### Error file (keduanya)
| Kondisi | Status | Pesan |
|---|---|---|
| Tidak ada file | 400 | `File Excel wajib diunggah.` |
| Bukan `.xlsx` | 400 | `Hanya file .xlsx yang didukung.` |
| Lebih dari 5 MB | 413 | `Ukuran file maksimal 5 MB.` |
| Tidak bisa dibaca | 400 | `File tidak dapat dibaca. Gunakan template Excel yang disediakan.` |
| Header wajib hilang | 400 | `Kolom wajib tidak ditemukan: <daftar>. Gunakan template Excel yang disediakan.` |
| Tanpa baris data | 400 | `File tidak berisi data siswa.` |
| Lebih dari 1000 baris | 400 | `Maksimal 1000 baris per impor.` |

## Aturan per baris

- Sheet pertama; header dicocokkan lewat nama (tanpa beda huruf besar/kecil), jadi urutan kolom bebas. Baris yang
  semua selnya kosong dilewati. Nilai sel dibaca sebagai teks lalu di-trim.
- Masalah (semua dikumpulkan di `masalah[]`, Figma menampilkan yang pertama):
  - Nama kosong: `Nama siswa kosong`. Panjang 3–150 memakai pesan validator siswa yang ada.
  - NISN bukan 10 digit: `NISN harus terdiri dari 10 digit`. Sel angka yang kehilangan nol di depan ikut gagal di sini
    (tidak ditebak).
  - NISN sudah ada di sistem: `NISN sudah terdaftar`.
  - NISN muncul lebih dari sekali di file: semua baris itu `NISN ganda di file ini`.
  - Jenis kelamin selain "Laki-laki"/"Perempuan" (tanpa beda huruf besar/kecil): `Pilih Laki-laki atau Perempuan`.
  - Kelas kosong: `Kelas kosong`. Kelas tanpa angka 1–6: pesan `tingkatDariNama` bagian 1.
  - Tahun ajaran terisi tapi salah format: pesan `parseTahunAjaran` yang ada.

## Penggabungan nama kelas (K3, K4)

- `kunciKelas(nama)`: hapus awalan kata "kelas", hapus spasi, titik, dan tanda hubung, jadikan huruf kapital.
  "Kelas 5 a" → `5A`. Diekspor dari `src/validators/sekolah/sekolahKelas.js`.
- Kelompok = (`tahun_ajaran`, kunci). Untuk tiap kelompok:
  - Ada kelas sekolah itu di DB dengan tahun ajaran dan kunci sama → pakai kelas itu (nama dari DB). Bila DB sudah punya
    lebih dari satu (kembar lama), pakai id terkecil.
  - Tidak ada → kelas baru; nama = penulisan yang paling sering di file, seri = yang muncul pertama; tingkat dari
    `tingkatDariNama`.
- Baris yang penulisannya berbeda dari nama akhir mendapat catatan `Digabung ke <nama>`.
- Form **Tambahkan Kelas** (`POST /kelas`) dan ganti nama (`PATCH /kelas/:id`): bila ada kelas lain dengan kunci sama di
  tahun ajaran yang sama → 409 `Kelas <nama yang ada> sudah ada pada tahun ajaran ini.`
- `shortcut:` DB tidak menjamin keunikan kunci; dua permintaan bersamaan ("5A" dan "5 A") masih bisa membuat kelas kembar.
  Naikkan ke kolom `nama_kunci` + unique bila terjadi.

## Struktur kode

- `src/services/sekolah/sekolahImporSiswa.js`:
  - `bacaExcel(buffer) → Promise<Array<{ baris, nama, nisn, kelas, jenis_kelamin, tahun_ajaran }>>` (exceljs; error file di atas).
  - `periksaBaris(barisMentah, { nisnTerdaftar: Set<string>, kelasAda: Array<{ id, nama, tahun_ajaran }>, sekarang })` → hasil pratinjau.
    Murni, tanpa DB, agar mudah diuji.
  - `pratinjauImpor(db, sekolahId, buffer)`, `simpanImpor(db, sekolahId, buffer)`, `buatTemplate() → Promise<Buffer>`.
- Middleware unggah (multer, memori, 5 MB, satu field `file`) dipasang hanya di dua rute impor; error multer diterjemahkan
  ke `AppError`. Rute impor dipasang sebelum `/:id` di `src/routes/sekolah/sekolahSiswa.js`.

## Postman
- Request baru di folder Siswa: *GET Unduh Template Impor* (Send and Download), *POST Pratinjau Impor Siswa*,
  *POST Impor Siswa*. Body `form-data` dengan field `file`.
- File contoh `postman/contoh-impor-siswa.xlsx` (13 baris seperti Figma, disesuaikan data seed: valid, kelas baru,
  digabung, dan satu baris untuk tiap jenis masalah). Dibuat sekali lewat script dan di-commit.
- `postman/README.md`: langkah impor dan cara memilih file di Postman.

## Tes
- `periksaBaris`: setiap pesan masalah; NISN ganda di file; penggabungan "5A"/"5 A"/"Kelas 5a" ke kelas DB dan ke kelas
  baru (penulisan terbanyak, seri = pertama); tahun ajaran kosong = berjalan; per_kelas dan kelas_baru.
- `bacaExcel`: template → isi → baca ulang (header urutan berbeda, baris kosong dilewati, NISN teks); file rusak; header
  hilang; lebih dari 1000 baris.
- Route: tanpa file 400, bukan xlsx 400, terlalu besar 413, token selain SEKOLAH 403, template mengembalikan `.xlsx`.
- `kunciKelas` dan 409 kelas mirip di `POST /kelas`.
- DB test: konfirmasi membuat kelas baru dan siswa valid saja; pratinjau tidak menulis apa pun.

## Di luar cakupan
- Mengedit baris di aplikasi (perbaikan lewat "Perbaiki dan Unggah Ulang"), impor `.xls`/`.csv`, ekspor daftar siswa.
