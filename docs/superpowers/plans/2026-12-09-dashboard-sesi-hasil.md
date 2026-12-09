# Dashboard, Sesi, dan Hasil Sesi (bagian 2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (dipilih user: Native). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dashboard sekolah, filter/search/sort daftar sesi, daftar hasil yang hanya berisi anak selesai beserta tahap dan ringkasan, dan jenis kelamin di konfirmasi anak.

**Architecture:** Memperluas validator/service/controller yang ada di `sekolah/`, plus modul baru `sekolahDashboard` dengan pola yang sama. Tanpa migrasi.

**Tech Stack:** Node 22, Express 5, Prisma 7 (MySQL), `node:test` lewat `tsx --test`.

**Spec:** `docs/superpowers/specs/2026-12-09-dashboard-sesi-hasil-design.md`

## Global Constraints

- Pesan Bahasa Indonesia; data dibatasi `sekolah_id = req.user.id`; milik sekolah lain = 404.
- Test dulu (lihat gagal), lalu implementasi. `npm test` dan `npm run test:db` hijau di akhir. Hanya user yang commit.
- Tanggal query `YYYY-MM-DD`; kolom `@db.Date` dibandingkan dengan `new Date(Date.UTC(y, m-1, d))`.
- Pesan 404 detail belum selesai (persis): `Hasil skrining belum tersedia. Hasil dapat dilihat setelah orang tua menyelesaikan seluruh pengisian.`
- Setiap perubahan endpoint memperbarui Postman, termasuk sub-folder "Contoh Filter" per filter (spec bagian Postman).

## Review Focus

- `tanggal_sampai` inklusif: sesi bertanggal tepat `tanggal_sampai` ikut (pakai `lte` tanggal itu, bukan `lt`).
- Tanggal tidak nyata (`2026-02-30`) ditolak, bukan bergeser ke Maret.
- `siswa_diskrining` tidak menghitung dua kali siswa yang selesai di dua sesi.
- Ringkasan hasil tidak ikut tersaring `tahap`/`kelas_id`/`search`.
- Detail hasil milik sekolah lain tetap "tidak ditemukan", bukan "belum tersedia" (tidak membocorkan keberadaan).

---

### Task 1: Filter, search, dan sort daftar sesi

**Files:** Modify `src/validators/sekolah/sekolahSesi.js`, `src/services/sekolah/sekolahSesi.js`. Test `tests/sekolahSesiValidator.test.js`, `tests/sekolahSesiService.test.js`, `tests/sekolahSesiRoutes.test.js`.

**Interfaces:**
- Produces: `validasiQueryDaftarSesi(query)` → `{ page, limit, status?, search?, tanggal_dari?: Date, tanggal_sampai?: Date, sort: "asc"|"desc" }`. `getDaftarSesi(db, sekolahId, params)` menerima semua field itu; dipakai Task 3 dengan `{ page: 1, limit: 5 }`.

- [ ] **Step 1: Test validator gagal:** default `sort: "desc"`; `search` dirapikan; `tanggal_dari: "2026-09-01"` → `new Date(Date.UTC(2026, 8, 1))`; `"2026-02-30"`, `"01-09-2026"` → 400 `Tanggal harus berformat YYYY-MM-DD dan merupakan tanggal yang valid.`; `tanggal_dari > tanggal_sampai` → 400 `Tanggal awal tidak boleh setelah tanggal akhir.`; `sort: "naik"` → 400 `Urutan harus asc atau desc.`
- [ ] **Step 2: Test service gagal:** `where` = `{ sekolah_id, status?, OR: [{ kode: { contains } }, { nama: { contains } }, { tes_skrining: { nama: { contains } } }], tanggal_pelaksanaan: { gte?, lte? } }`; `orderBy` = `[{ tanggal_pelaksanaan: sort }, { id: sort }]`.
- [ ] **Step 3: Test route gagal:** `GET /sesi?tanggal_dari=2026-09-30&tanggal_sampai=2026-09-01` → 400.
- [ ] **Step 4: Jalankan** `npx tsx --test tests/sekolahSesi*.test.js` → FAIL sesuai harapan.
- [ ] **Step 5: Implementasi**, lalu jalankan lagi → PASS.

### Task 2: Daftar hasil hanya yang selesai, tahap, kelas, sort, ringkasan; detail belum selesai 404

**Files:** Modify `src/validators/sekolah/sekolahHasil.js`, `src/services/sekolah/sekolahHasil.js`, `src/controllers/sekolah/sekolahHasil.js`. Test `tests/sekolahHasilValidator.test.js`, `tests/sekolahHasilService.test.js`, `tests/sekolahHasilRoutes.test.js`, `tests/db/sekolahHasil.dbtest.js`.

**Interfaces:**
- Produces: `validasiQueryDaftarHasil(query)` → `{ page, limit, search?, tahap?: "level_1"|"level_1_dan_2", kelas_id?: number, sort: "asc"|"desc" }` (`status` diabaikan). `getDaftarHasil` mengembalikan `{ sesi: { id, nama, kode, status, tanggal_pelaksanaan, jumlah_peserta, jumlah_selesai, jumlah_belum_selesai }, ringkasan: { level_1, level_2 }, items: [{ id, siswa: { nama, kelas, kelas_id }, tahap, status }], pagination }`. Controller menaruh `ringkasan` di `data`.

- [ ] **Step 1: Test validator gagal:** `tahap` salah → 400 `Tahap harus level_1 atau level_1_dan_2.`; `kelas_id: "x"` → 400 `ID kelas tidak valid.`; `status: "belum_selesai"` diabaikan; `sort` default `asc`.
- [ ] **Step 2: Test service gagal:**
  - `where` daftar = `{ sesi_skrining_id, selesai: true, siswa?: { nama?: { contains }, kelas_id? }, hasil_tes?: { some: { tes_skrining: { level: 2 } } } | { none: { tes_skrining: { level: 2 } } } }`; `orderBy` = `[{ siswa: { nama: sort } }, { id: "asc" }]`.
  - Ringkasan dihitung dengan `{ sesi_skrining_id, selesai: true }` dan `{ ..., hasil_tes: { some: { tes_skrining: { level: 2 } } } }`, tanpa filter lain.
  - Baris: `tahap` dari `_count`/relasi hasil_tes level 2.
  - Detail `selesai: false` → 404 pesan "belum tersedia"; tidak ada → 404 "tidak ditemukan". Ganti test lama yang membaca detail belum selesai.
- [ ] **Step 3: Test route gagal:** `GET /sesi/:id/hasil?tahap=level_2` → 400; respons membawa `data.ringkasan`.
- [ ] **Step 4: Test DB gagal** (`tests/db/sekolahHasil.dbtest.js`): setelah `jalankanSeed` + `jalankanSeedContoh`, sesi `HSLDMO`: `ringkasan` `{ level_1: 7, level_2: 5 }`, `jumlah_belum_selesai: 2`, `tahap=level_1` → 2 baris (Andi, Bunga), detail Hendra → 404 "belum tersedia". Test DB lama yang membaca detail sebelum selesai disesuaikan (selesaikan dulu, atau periksa 404).
- [ ] **Step 5: Jalankan** test Step 1–4 → FAIL; implementasi; jalankan → PASS.

### Task 3: Dashboard sekolah

**Files:** Create `src/services/sekolah/sekolahDashboard.js`, `src/controllers/sekolah/sekolahDashboard.js`. Modify `src/routes/sekolah/index.js` (`router.get("/dashboard", getDashboard)`). Test `tests/sekolahDashboard.test.js` (service + route).

**Interfaces:**
- Consumes: `getDaftarSesi(db, sekolahId, { page: 1, limit: 5, sort: "desc" })` dari Task 1.
- Produces: `getDashboard(db, sekolahId)` → `{ total_sesi, sesi_aktif, siswa_diskrining, sesi_terbaru }`.

- [ ] **Step 1: Test gagal:** `total_sesi` = `sesi_skrining.count({ where: { sekolah_id } })`; `sesi_aktif` dengan `status: "aktif"`; `siswa_diskrining` = `siswa.count({ where: { hasil_skrining: { some: { selesai: true, sesi_skrining: { sekolah_id } } } } })`; `sesi_terbaru` = 5 item dari `getDaftarSesi`. Route 200 dengan pesan `Data dashboard berhasil dimuat.`; token SUPER_ADMIN → 403.
- [ ] **Step 2: Jalankan** `npx tsx --test tests/sekolahDashboard.test.js` → FAIL; implementasi; → PASS.

### Task 4: Jenis kelamin di konfirmasi anak

**Files:** Modify `src/services/public/skriningOrangTua.js` (`konfirmasiSiswa`). Test `tests/db/skriningOrangTua.dbtest.js` (test "konfirmasiSiswa tidak membocorkan NISN maupun jenis kelamin" diganti).

- [ ] **Step 1: Ubah test** menjadi "konfirmasiSiswa mengirim jenis kelamin tetapi tidak NISN": `hasil.jenis_kelamin === r.siswa.jenis_kelamin`, `"nisn" in hasil === false`. Jalankan → FAIL.
- [ ] **Step 2: Implementasi** (`select` + `jenis_kelamin` di return); jalankan → PASS.

### Task 5: Postman, README, HANDOFF

**Files:** `postman/capstone-backend.postman_collection.json`, `postman/README.md`, `README.md`, `HANDOFF.md`.

- [ ] **Step 1:** Request baru *GET Dashboard Sekolah*; perbarui deskripsi *GET Daftar Sesi*, *GET Daftar Hasil Sesi*, *GET Detail Hasil Siswa*, *GET Konfirmasi Data Anak*.
- [ ] **Step 2:** Sub-folder "Contoh Filter" di Kelas, Siswa, Sesi Skrining, Hasil Skrining sesuai tabel spec; query aktif bernilai seed (`HSLDMO`, kelas `4A`, nama `Citra`); tanpa script.
- [ ] **Step 3:** `postman/README.md` (jumlah request, sub-folder Contoh Filter, hasil hanya yang selesai), `README.md` tabel endpoint, `HANDOFF.md` status bagian 2.
- [ ] **Step 4:** JSON valid; `npm test` dan `npm run test:db` → PASS. Lapor ke user.
