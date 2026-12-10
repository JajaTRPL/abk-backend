# Impor Excel Siswa (bagian 4) Implementation Plan

> Dikerjakan Native (superpowers:executing-plans). Spec: `docs/superpowers/specs/2026-12-09-impor-siswa-design.md`.

**Goal:** template, pratinjau, dan konfirmasi impor siswa dari `.xlsx`, plus penggabungan nama kelas yang mirip.

## Global Constraints
- Test dulu, lihat gagal, lalu implementasi. `npm test` dan `npm run test:db` hijau. Hanya user yang commit.
- Pesan persis dari tabel spec. Batas file 5 MB, 1000 baris.
- Dependency: `exceljs@4.4.0`, `multer@2.5.0` (versi dipin seperti dependency lain di `package.json`).

## Review Focus
- NISN sel angka (`1234567890` tanpa nol depan) harus bermasalah, bukan disimpan.
- Sel Excel berisi rich text / hyperlink / formula dibaca sebagai teks, bukan `[object Object]`.
- Konfirmasi tidak boleh menyimpan sebagian bila satu insert gagal (transaksi).
- Data sekolah lain: NISN terdaftar di sekolah lain tetap "NISN sudah terdaftar" tanpa menyebut sekolahnya.
- Header dengan spasi/huruf besar berbeda tetap dikenali.

### Task 1: `kunciKelas` dan 409 kelas mirip
- `src/validators/sekolah/sekolahKelas.js`: `export function kunciKelas(nama: string): string`.
- `src/services/sekolah/sekolahKelas.js`: `tambahKelas`/`updateKelas` menolak kunci sama di tahun ajaran sama:
  409 `Kelas <nama> sudah ada pada tahun ajaran ini.`
- Test: validator (`Kelas 5 a`→`5A`, `5-A`, `5.A`, `5 Melati`→`5MELATI`), service (409 dengan nama kelas yang ada).

### Task 2: `periksaBaris` (murni)
- `src/services/sekolah/sekolahImporSiswa.js`.
- Test semua pesan masalah, NISN ganda, penggabungan ke DB / ke kelas baru (terbanyak, seri = pertama), tahun ajaran
  kosong = berjalan, `per_kelas`, `kelas_baru`, `ringkasan`.

### Task 3: `bacaExcel` dan `buatTemplate`
- exceljs; test bolak-balik template → isi → baca, header acak, baris kosong, sel angka, file rusak, header hilang,
  tanpa data, >1000 baris.

### Task 4: `pratinjauImpor`, `simpanImpor`, rute, multer
- Rute `GET /siswa/impor/template`, `POST /siswa/impor/pratinjau`, `POST /siswa/impor` sebelum `/:id`.
- Test route (400 tanpa file, 400 bukan xlsx, 413, 403, template `.xlsx`) dan DB test (pratinjau tidak menulis;
  konfirmasi membuat kelas baru + siswa valid saja).

### Task 5: Postman, README, HANDOFF
- 3 request di folder Siswa (form-data `file`), `postman/contoh-impor-siswa.xlsx`, `postman/README.md`.
