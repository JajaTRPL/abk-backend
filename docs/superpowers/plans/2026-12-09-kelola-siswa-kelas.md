# Kelola Siswa dan Kelas (bagian 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Kelas bisa dibuat hanya dengan nama, daftar kelas bisa dicari dan membawa ringkasan, dan `tanggal_lahir` siswa opsional.

**Architecture:** Perubahan di lapisan yang sudah ada (`validators/` → `services/` → `controllers/` → `routes/` di `sekolah/`). Satu fungsi service `getRingkasan` dipakai oleh `GET /kelas` dan `GET /kelas/ringkasan`. Satu migrasi aditif.

**Tech Stack:** Node 22, Express 5, Prisma 7 (MySQL), `node:test` lewat `tsx --test`.

**Spec:** `docs/superpowers/specs/2026-12-09-kelola-siswa-kelas-design.md`

## Global Constraints

- Pesan error dan nama dalam Bahasa Indonesia, mengikuti codebase.
- Setiap query difilter `sekolah_id = req.user.id`; data sekolah lain = 404.
- Test dulu, lalu implementasi. `npm test` dan `npm run test:db` hijau di akhir. Hanya user yang commit (D31): langkah "commit" di bawah berarti berhenti dan melapor.
- Backup `mysqldump` ke `backups/` sebelum menjalankan migrasi.
- Pesan tingkat (persis):
  - `Nama kelas "<nama>" tidak diawali angka tingkat. Awali dengan angka 1–6, contoh: 5A atau 6B.`
  - `Tingkat <n> pada kelas "<nama>" di luar jenjang SD. Gunakan angka 1–6.`

## Review Focus

- Nama kelas dengan angka di tengah ("Kelas 5A") harus menghasilkan 5, dan "10A" harus ditolak sebagai tingkat 10, bukan 1.
- Tahun ajaran di batas 30 Juni/1 Juli memakai tanggal WIB: `2027-06-30T17:30:00Z` (1 Juli WIB) → `2027/2028`.
- `PATCH /siswa` dengan `tanggal_lahir: null` atau `""` menghapus nilai; tanpa field tidak mengubah.
- Ringkasan tidak ikut tersaring `search` dan tidak menghitung kelas kosong.
- `search` kelas tidak boleh mencocokkan siswa sekolah lain (filter `sekolah_id` juga di relasi siswa).

---

### Task 1: `tanggal_lahir` siswa opsional

**Files:**
- Create: `prisma/migrations/20261209000000_siswa_tanggal_lahir_opsional/migration.sql`
- Modify: `prisma/schema.prisma` (model `siswa`, baris `tanggal_lahir`)
- Modify: `src/validators/sekolah/sekolahSiswa.js` (`validasiTambahSiswa`, `validasiUpdateSiswa`)
- Modify: `src/services/sekolah/sekolahSiswa.js` (`formatSiswa`, JSDoc `tanggal_lahir: Date|null`)
- Test: `tests/sekolahSiswaValidator.test.js`, `tests/sekolahSiswaService.test.js`, `tests/db/skema.dbtest.js`

**Interfaces:**
- Produces: `validasiTambahSiswa` mengembalikan `tanggal_lahir: Date | null`; `validasiUpdateSiswa` mengembalikan `tanggal_lahir` hanya bila field dikirim (`Date | null`). Respons siswa `tanggal_lahir: "YYYY-MM-DD" | null`.

- [ ] **Step 1: Test validator gagal**
  - `validasiTambahSiswa: tanggal lahir opsional`: body tanpa `tanggal_lahir` dan dengan `""` → `tanggal_lahir === null`; `"2017-03-14"` tetap Date; `"2017-02-30"` tetap 400.
  - `validasiUpdateSiswa: tanggal lahir null atau kosong menghapus nilai`: `{ tanggal_lahir: null }` dan `{ tanggal_lahir: "" }` → `{ tanggal_lahir: null }`; `{}` → `{}`.
- [ ] **Step 2: Test service gagal:** `formatSiswa` lewat `getDetailSiswa` dengan baris `tanggal_lahir: null` → respons `tanggal_lahir: null`.
- [ ] **Step 3: Test DB gagal** di `tests/db/skema.dbtest.js`: `siswa tanpa tanggal_lahir tersimpan dan terbaca null` (pakai helper `buatSekolah`/`buatKelas` yang ada; `tx.siswa.create` tanpa `tanggal_lahir`).
- [ ] **Step 4: Jalankan** `npx tsx --test tests/sekolahSiswaValidator.test.js tests/sekolahSiswaService.test.js` → FAIL.
- [ ] **Step 5: Implementasi.** Schema `tanggal_lahir DateTime? @db.Date`. Migrasi: `ALTER TABLE \`siswa\` MODIFY \`tanggal_lahir\` DATE NULL;` (cek dengan `npx prisma migrate diff`). Validator: `null`, `undefined`, atau string kosong/spasi → `null`; selain itu `parseTanggalLahir`. `formatSiswa`: `s.tanggal_lahir ? s.tanggal_lahir.toISOString().slice(0, 10) : null`.
- [ ] **Step 6: Backup DB, lalu** `npx prisma migrate deploy` dan `npx prisma generate`.
- [ ] **Step 7: Jalankan** test di Step 4 dan `npx tsx --test tests/db/skema.dbtest.js` → PASS.
- [ ] **Step 8: Berhenti, lapor ke user.**

### Task 2: Kelas cukup dengan nama

**Files:**
- Modify: `src/validators/sekolah/sekolahKelas.js`
- Test: `tests/sekolahKelasValidator.test.js`, `tests/sekolahKelasRoutes.test.js`

**Interfaces:**
- Produces: `export function tingkatDariNama(nama: string): number` dan `export function tahunAjaranBerjalan(sekarang: Date): string` di `src/validators/sekolah/sekolahKelas.js` (dipakai lagi oleh impor di bagian 4). `validasiTambahKelas(body, sekarang = new Date())` selalu mengembalikan `{ nama, tingkat, tahun_ajaran }` lengkap.

- [ ] **Step 1: Test validator gagal**
  - `tingkatDariNama`: `"6B"` → 6, `"Kelas 5A"` → 5, `"1"` → 1; `"Melati"` → 400 pesan persis `Nama kelas "Melati" tidak diawali angka tingkat. Awali dengan angka 1–6, contoh: 5A atau 6B.`; `"7A"` → 400 `Tingkat 7 pada kelas "7A" di luar jenjang SD. Gunakan angka 1–6.`; `"10A"` → 400 pesan tingkat 10.
  - `tahunAjaranBerjalan`: `2027-06-30T16:00:00Z` → `"2026/2027"`; `2027-06-30T17:30:00Z` → `"2027/2028"`; `2026-12-09T08:00:00Z` → `"2026/2027"`; `2027-01-01T00:00:00Z` → `"2026/2027"`.
  - `validasiTambahKelas({ nama: "6B" }, new Date("2026-12-09T08:00:00Z"))` → `{ nama: "6B", tingkat: 6, tahun_ajaran: "2026/2027" }`; nilai yang dikirim tetap menang (`{ nama: "Melati", tingkat: 4, tahun_ajaran: "2025/2026" }` lolos); `tingkat: 9` tetap 400 pesan lama.
  - Ubah test lama `validasiTambahKelas menolak nama, tingkat, dan tahun ajaran yang salah`: kasus "tingkat tidak dikirim" sekarang bukan error.
- [ ] **Step 2: Test route gagal:** `POST /kelas` dengan `{ nama: "6B" }` → 201 dan data `tingkat: 6`.
- [ ] **Step 3: Jalankan** `npx tsx --test tests/sekolahKelasValidator.test.js tests/sekolahKelasRoutes.test.js` → FAIL.
- [ ] **Step 4: Implementasi.** `tingkatDariNama`: ambil bilangan pertama `/\d+/`; tanpa angka atau di luar 1–6 → `AppError.badRequest` dengan pesan di Global Constraints. `tahunAjaranBerjalan`: tanggal WIB (`+7 jam`, sama dengan `WIB_MS` di validator siswa); bulan ≥ 7 → `T/T+1`, selain itu `T-1/T`. `validasiTambahKelas`: field kosong (`kosong()`) memakai turunan; field terisi divalidasi `parseTingkat`/`parseTahunAjaran`.
- [ ] **Step 5: Jalankan** test Step 3 → PASS.
- [ ] **Step 6: Berhenti, lapor ke user.**

### Task 3: Search kelas dan ringkasan

**Files:**
- Modify: `src/validators/sekolah/sekolahKelas.js` (`validasiQueryDaftarKelas` menambah `search`)
- Modify: `src/services/sekolah/sekolahKelas.js`
- Modify: `src/controllers/sekolah/sekolahKelas.js`
- Modify: `src/routes/sekolah/sekolahKelas.js`
- Test: `tests/sekolahKelasValidator.test.js`, `tests/sekolahKelasService.test.js`, `tests/sekolahKelasRoutes.test.js`

**Interfaces:**
- Consumes: —
- Produces: `getDaftarKelas(db, sekolahId, { tahun_ajaran?, tingkat?, search? })` tetap mengembalikan array kelas. `export async function getRingkasan(db, sekolahId): Promise<{ total_siswa: number, total_kelas: number }>`. Controller `getRingkasanKelas`. Route `GET /api/sekolah/kelas/ringkasan`.

- [ ] **Step 1: Test validator gagal:** `validasiQueryDaftarKelas({ search: "  5A " })` → `search: "5A"`; `search: "   "` → `undefined`.
- [ ] **Step 2: Test service gagal**
  - `getDaftarKelas dengan search mencari nama kelas, nama siswa, dan NISN`: `where` = `{ sekolah_id: 10, OR: [{ nama: { contains: "And" } }, { siswa: { some: { sekolah_id: 10, OR: [{ nama: { contains: "And" } }, { nisn: { contains: "And" } }] } } }] }`.
  - `getRingkasan menghitung seluruh sekolah dan hanya kelas yang punya siswa`: `siswa.count` dipanggil dengan `{ where: { sekolah_id: 10 } }`; `kelas.count` dengan `{ where: { sekolah_id: 10, siswa: { some: {} } } }`; hasil `{ total_siswa: 68, total_kelas: 4 }`.
- [ ] **Step 3: Test route gagal**
  - `GET /kelas?search=5A` → 200, `body.data` array, `body.ringkasan` = `{ total_siswa, total_kelas }` dari mock count.
  - `GET /kelas/ringkasan` → 200, `body.data` = `{ total_siswa, total_kelas }`, pesan `"Ringkasan kelas berhasil dimuat."`.
  - Token SUPER_ADMIN ke `GET /kelas/ringkasan` → 403.
- [ ] **Step 4: Jalankan** `npx tsx --test tests/sekolahKelas*.test.js` → FAIL.
- [ ] **Step 5: Implementasi.** Service sesuai `where` di Step 2; `getRingkasan` menjalankan kedua `count` dengan `Promise.all`. Controller `getDaftarKelas`: panggil `getDaftarKelas` dan `getRingkasan`, kirim `ApiResponse.success(res, { message, data, meta: { ringkasan } })`. Route `router.get("/ringkasan", getRingkasanKelas)` sebelum rute `/:id`.
- [ ] **Step 6: Jalankan** `npm test` → PASS semua.
- [ ] **Step 7: Berhenti, lapor ke user.**

### Task 4: Dokumentasi

**Files:**
- Modify: `README.md` (tabel endpoint sekolah: `GET /kelas` `search` + `ringkasan`, `GET /kelas/ringkasan`, `POST /kelas` cukup `nama`, `tanggal_lahir` opsional)
- Modify: `postman/capstone-backend.postman_collection.json` (request *GET Ringkasan Kelas*; body *POST Tambah Kelas* hanya `nama`; contoh `search` di *GET Daftar Kelas*)
- Modify: `HANDOFF.md` (status bagian 1, keputusan K1–K8, pemicu tidak dikerjakan)

- [ ] **Step 1:** Perbarui ketiga file. Koleksi Postman tetap JSON valid: `node -e "JSON.parse(require('fs').readFileSync('postman/capstone-backend.postman_collection.json','utf8'))"`.
- [ ] **Step 2: Jalankan** `npm test` dan `npm run test:db` → semua PASS.
- [ ] **Step 3: Berhenti, lapor ke user** dengan daftar file yang berubah.
