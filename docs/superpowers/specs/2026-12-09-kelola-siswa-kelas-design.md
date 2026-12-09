# Kelola Siswa dan Kelas mengikuti Figma (bagian 1)

Tanggal: 2026-12-09. Status: **menunggu persetujuan user**. Ukuran: perubahan kecil.
Rujukan: `rujukan/school-kelola-siswa.png`, `school-kelola-siswa-setelah-impor.png`, `school-detail-kelas.png`,
`school-tambah-kelas-dalam-form.png`, `wali-konfirmasi-anak.png`. Spec induk: `2026-11-22-sekolah-api-design.md`.

## Intent

Figma halaman Kelola Siswa menampilkan Total Siswa, Total Kelas, daftar kelas yang bisa dicari, dan form Tambah
Siswa yang bisa membuat kelas baru hanya dengan nama ("6B"). Backend sekarang mewajibkan `tingkat`,
`tahun_ajaran`, dan `tanggal_lahir`, yang tidak ada di form. Bagian ini menyesuaikan backend tanpa mengubah
bentuk respons yang sudah dipakai frontend.

## Keputusan user

| No | Keputusan |
|---|---|
| K1 | Konfirmasi tanggal lahir oleh orang tua (A11) batal. `siswa.tanggal_lahir` menjadi opsional. |
| K2 | NISN tetap wajib (10 digit, unik se-sistem) di `POST`/`PATCH /siswa`. |
| K3 | "Tambahkan Kelas" di form siswa langsung menyimpan kelas, walaupun siswa batal disimpan. |
| K4 | `tingkat` diambil dari angka di nama kelas; pesan error harus jelas dan memberi contoh. |
| K5 | `tahun_ajaran` kelas baru otomatis mengikuti tahun ajaran berjalan. |
| K6 | API hanya menerima dan mengirim `L`/`P`. Label "Laki-laki"/"Perempuan" urusan frontend (impor Excel diatur di bagian impor). |
| K7 | Ringkasan dikirim di `GET /kelas` (`meta.ringkasan`) **dan** lewat endpoint terpisah `GET /kelas/ringkasan`. |
| K8 | Percabangan soal (`pemicu_*`) tidak dikerjakan. |

## Approaches (ringkasan)

1. **`meta.ringkasan` di `GET /kelas` (dipilih, K7).** Satu request untuk halaman Kelola Siswa; `data` tetap
   array kelas seperti sekarang.
2. **Endpoint `GET /kelas/ringkasan` (dipilih juga, K7).** Untuk halaman lain yang hanya butuh angka.
   Keduanya memakai satu fungsi service yang sama agar angkanya tidak pernah berbeda.

## Perubahan

### Skema (satu migrasi `siswa_tanggal_lahir_opsional`)
- `siswa.tanggal_lahir`: `DateTime @db.Date` menjadi `DateTime? @db.Date`. Data lama tidak berubah.
- Backup `mysqldump` ke `backups/` sebelum migrasi.

### Kelas
- `POST /kelas` body: `nama` wajib; `tingkat` dan `tahun_ajaran` opsional.
  - `tingkat` kosong: diambil dari bilangan pertama di `nama` ("6B" → 6, "Kelas 5A" → 5).
    - Tanpa angka: 400 `Nama kelas "Melati" tidak diawali angka tingkat. Awali dengan angka 1–6, contoh: 5A atau 6B.`
    - Di luar 1–6: 400 `Tingkat 7 pada kelas "7A" di luar jenjang SD. Gunakan angka 1–6.`
  - `tahun_ajaran` kosong: tahun ajaran berjalan menurut tanggal WIB. Juli–Desember tahun T → `T/T+1`;
    Januari–Juni tahun T → `T-1/T`.
  - Nilai yang dikirim tetap divalidasi dengan aturan lama.
  - Duplikat nama di tahun ajaran yang sama tetap 409 (pesan lama).
- `PATCH /kelas/:id` tidak berubah (parsial, aturan lama).
- `GET /kelas` query baru `search`: kelas yang nama kelasnya cocok, **atau** punya siswa yang nama atau NISN-nya
  cocok. Filter `tahun_ajaran` dan `tingkat` tetap. `jumlah_siswa` tetap menghitung semua siswa kelas itu.
  Respons: `data` = array kelas (tidak berubah), `ringkasan` = `{ total_siswa, total_kelas }` sejajar `data`.
  `ApiResponse.success` menaruh isi `meta` di tingkat atas, sama seperti `pagination` di `GET /siswa`.
- `GET /kelas/ringkasan` (baru): `data` = `{ total_siswa, total_kelas }`.
- Ringkasan selalu untuk seluruh sekolah, tidak terpengaruh `search` atau filter.
  - `total_siswa`: semua siswa sekolah.
  - `total_kelas`: kelas yang punya minimal satu siswa (Figma: "Kelas dengan siswa terdaftar").

### Siswa
- `tanggal_lahir` opsional di `POST` dan `PATCH`. Tidak dikirim atau string kosong: `null` (di `PATCH`, `null`
  atau `""` menghapus nilai). Bila dikirim, aturan lama berlaku (format, tidak di masa depan).
- Respons `tanggal_lahir`: `"YYYY-MM-DD"` atau `null`.
- NISN, nama, jenis kelamin, kelas: tidak berubah.

## Di luar cakupan bagian ini
- `jenis_kelamin` di konfirmasi anak (bagian 2), impor Excel (bagian 4), dashboard/sesi/hasil (bagian 2),
  teks arti/rekomendasi (bagian 3), ekspor PDF (bagian 5), pemicu (K8).

## Tes
- Validator: tingkat dari nama (6B, Kelas 5A, tanpa angka, 7A), tahun ajaran per bulan (Juni vs Juli, WIB di
  sekitar tengah malam), `tanggal_lahir` kosong/null.
- Service: `search` kelas lewat nama kelas, nama siswa, NISN; ringkasan tidak ikut tersaring dan tidak menghitung
  kelas kosong.
- Route: `GET /kelas` membawa `meta.ringkasan`; `GET /kelas/ringkasan`; peran selain SEKOLAH 403.
- DB test: siswa tanpa `tanggal_lahir` tersimpan dan terbaca `null`.

## Diserahkan ke pelaksana
- Letak fungsi bantu tahun ajaran dan tingkat (validator kelas, bila tidak dipakai di tempat lain).
- Pembaruan README/Postman untuk endpoint dan field baru.
