# Rancangan Skoring Level 2 dan Seed Instrumen Lengkap

Tanggal: 2026-11-30. Status: **menunggu persetujuan user**.

Sumber: folder `rujukan/` (level1.md, level2-*.md, skoring.md, rujukan_desain.md) dan PDF resmi APA DSM-5-TR
"Parent/Guardian of Child Age 6–17" untuk tiap instrumen (psychiatry.org).

## 1. Keputusan yang sudah diambil user

| No | Keputusan |
|---|---|
| K1 | Kelima kelompok skoring dikerjakan sekaligus (total, rata-rata, prorata, T-Score, per item). |
| K2 | Tabel konversi T-Score hanya diisi lewat seed. Tidak ada endpoint untuk mengubahnya. |
| K3 | Seed demo diganti dengan instrumen lengkap dari `rujukan/`. |
| K4 | Rata-rata (Inatensi, Iritabilitas) dibulatkan ke bilangan bulat terdekat untuk menentukan kategori; ,5 dibulatkan ke atas. Nilai rata-rata tetap disimpan dan ditampilkan dengan desimal. |
| K5 | Kategori T-Score "Parah" adalah **≥ 70** (PDF: "70 and over"). |

## 2. Aturan skoring per instrumen

Semua soal tetap wajib dijawab (`pastikanLengkap`). Karena itu prorata untuk jawaban kosong tidak pernah terjadi,
dan aturan "lebih dari 25% kosong" tidak perlu dikodekan.

| Instrumen | Item | Nilai opsi | Metode | Nilai yang dicocokkan ke kategori | Kategori |
|---|---|---|---|---|---|
| Gejala Somatik | 13 | 0–2 | `prorata` | round(sum × 15 / 13) | 0–4 Minimal, 5–9 Rendah, 10–14 Sedang, 15–30 Tinggi |
| Gangguan Tidur | 8 | 1–5, item 2, 3, 7, 8 dibalik | `total` | sum (8–40) | Tidak ada (PDF: belum tervalidasi untuk anak) |
| Inatensi | 8 | 0–3 | `rata_rata` | sum / 8 | <0,5 Tidak ada; 0,5–1,49 Ringan; 1,5–2,49 Sedang; ≥2,5 Berat |
| Iritabilitas | 7 | 0–2 | `rata_rata` | sum item 1–6 / 6 | <0,5 Tidak ada; 0,5–1,49 Ringan–Sedang; ≥1,5 Sedang–Berat |
| Depresi | 11 | 1–5 | `t_score` | tabel 11–55 | <55 Tidak ada hingga ringan; 55–59,9 Ringan; 60–69,9 Sedang; ≥70 Parah |
| Kemarahan | 5 | 1–5 | `t_score` | tabel 5–25 | sama dengan Depresi |
| Kecemasan | 10 | 1–5 | `t_score` | tabel 10–50 | sama dengan Depresi |
| Mania | 5 | 0–4, teks opsi berbeda tiap soal | `total` | sum (0–20) | 0–5 Tidak signifikan; ≥6 Kemungkinan tinggi |
| Penggunaan Zat | 15 | 0–4 + Tidak tahu | `per_item` | tidak ada | tidak ada kategori instrumen; tiap soal dibaca sendiri |

Catatan:
- **Somatik:** PDF menulis "round to the nearest whole number" untuk prorata; berlaku juga saat 13 soal dijawab
  (contoh 10 × 15 / 13 = 11,54 → 12).
- **Gangguan Tidur:** pembalikan skor cukup di seed (opsi "Sangat banyak" pada soal yang dibalik diberi skor 1).
  Kode tidak perlu tahu soal mana yang dibalik.
- **Iritabilitas:** soal 7 ("menimbulkan masalah") tetap ditanyakan dan ditampilkan, tetapi tidak dijumlahkan.
- **Penggunaan Zat:** "Tidak tahu" tidak diberi skor (PDF: "unscored").

## 3. Perubahan skema (satu migrasi)

```prisma
enum metode_skoring {
  total
  rata_rata
  prorata
  t_score
  per_item
}

model tes_skrining {
  // baru
  metode_skoring   metode_skoring @default(total)
  // Pembilang prorata. Somatik = 15 (skor diskalakan ke 15 item PHQ-15). Null = tidak dipakai.
  jumlah_item_acuan Int?          @db.UnsignedTinyInt
  konversi_t_score  konversi_t_score[]
}

model pertanyaan {
  // baru. false = ditanyakan dan ditampilkan, tetapi tidak ikut dijumlahkan (Iritabilitas soal 7).
  dihitung Boolean @default(true)
}

model opsi_jawaban {
  // berubah: Int -> Int?. Null hanya untuk "Tidak tahu" di Penggunaan Zat Level 2.
  // "Tidak tahu" Level 1 tetap skor 2 (disetarakan dengan "Ya").
  skor Int? @db.UnsignedTinyInt
}

/// Tabel konversi skor mentah ke T-Score (PROMIS). Hanya diisi seed (K2).
model konversi_t_score {
  id              Int     @id @default(autoincrement())
  tes_skrining_id Int
  skor_mentah     Int     @db.UnsignedTinyInt
  t_score         Decimal @db.Decimal(4, 1)
  se              Decimal @db.Decimal(3, 1)

  tes_skrining tes_skrining @relation(fields: [tes_skrining_id], references: [id], onDelete: Restrict)

  @@unique([tes_skrining_id, skor_mentah])
}

model hasil_tes {
  // baru, snapshot saat instrumen dikirim (D41)
  metode_skoring metode_skoring?
  skor_prorata   Int?     @db.UnsignedSmallInt
  rata_rata      Decimal? @db.Decimal(4, 2)
  t_score        Decimal? @db.Decimal(4, 1)
  // total_skor yang sudah ada = skor mentah (hanya soal dengan dihitung = true)
}
```

Pertimbangan `opsi_jawaban.skor` nullable: alternatifnya kolom flag `tidak_dinilai`. Nullable dipilih karena
lebih jujur (tidak ada skor palsu 0) dan hanya `per_item` yang memakai opsi ini, sementara `per_item` tidak
menjumlahkan. Kode yang membaca skor Level 1 (`submitLevel1`, `teksSkorTertinggi`) tidak terdampak karena opsi
Level 1 selalu punya skor.

## 4. Alur hitung di `submitLanjutan`

Fungsi murni baru `hitungSkorLanjutan(tes, jawaban, konversi)` di `src/services/public/skoringLanjutan.js`
supaya bisa diuji tanpa DB:

1. `total_skor` = jumlah skor soal dengan `dihitung = true` (skor null dilewati).
2. Per metode:
   - `total`: nilai kategori = `total_skor`.
   - `prorata`: `skor_prorata = Math.round(total × jumlah_item_acuan / jumlah soal dihitung)`; nilai kategori = `skor_prorata`.
   - `rata_rata`: `rata_rata = total / jumlah soal dihitung` (disimpan 2 desimal); nilai kategori = `Math.round(rata_rata)`.
   - `t_score`: `skor_prorata = total_skor` (semua soal wajib dijawab); `t_score` dari `konversi_t_score`.
     Bila baris tidak ditemukan: lempar error 500 (data seed rusak), bukan diam-diam null.
   - `per_item`: tidak ada nilai kategori; `kategori_hasil` null.
3. Kategori dicocokkan ke `rentang_penilaian` dengan aturan yang sudah ada (min ≤ nilai ≤ max; max null = tanpa batas atas).
   Untuk `rata_rata`, yang dicocokkan adalah nilai yang sudah dibulatkan, sehingga rentang seed cukup bilangan bulat
   (0, 1, 2, 3). Ini lebih sederhana daripada rentang 0,5–1,49 di tabel bagian 2; hasilnya sama.
4. `catch` kosong di sekitar `rentang_penilaian` dihapus. Mock di tes unit disesuaikan.

## 5. Seed instrumen lengkap (`prisma/seedData.js`)

- **Level 1:** 25 soal dari `level1.md`, 12 domain dengan urutan I–XII sesuai Figma:
  Gejala Somatik, Gangguan Tidur, Inatensi, Depresi, Kemarahan, Iritabilitas, Mania, Kecemasan, Psikosis,
  Pikiran dan Perilaku Berulang, Penggunaan Zat, Ide/Percobaan Bunuh Diri.
  Ambang: 1 untuk Inatensi dan Psikosis, 2 untuk lainnya; Zat dan Bunuh Diri memakai Ya/Tidak/Tidak tahu.
  Psikosis, Pikiran Berulang, dan Bunuh Diri tidak punya Level 2 (`tes_nama: null`).
- **Level 2:** 9 instrumen dari `level2-*.md` beserta teks opsinya, `metode_skoring`, `jumlah_item_acuan`,
  `dihitung`, `rentang_penilaian` (bagian 2), dan `konversi_t_score` (tabel di `level2-aparent.md`,
  `level2-dparent.md`, `level2.aparent.md`). Penggunaan Zat memakai `kalimat_pengantar` untuk dua kelompok soalnya.
- Akun, sekolah, kelas, siswa, dan sesi demo tetap.
- Seed tetap idempoten (upsert, `update: {}`).

**Dampak ke DB dev yang sudah ada:** seed lama sudah membuat domain urutan 1–4 dan instrumen demo. Karena upsert
tidak menimpa, seed baru tidak bisa memperbaiki data lama. DB dev perlu di-reset (`prisma migrate reset`)
setelah backup `mysqldump`. **Ini menghapus data dev; akan ditanyakan ke user sebelum dijalankan.**

## 6. Perubahan endpoint

- `GET /api/sekolah/hasil/:id`, tiap elemen `hasil_tes` ditambah:
  `metode_skoring`, `skor_prorata`, `rata_rata`, `t_score` (angka atau null). Field lama tetap.
  Frontend memetakan ke Figma: "Total Skor Mentah" = `total_skor`, "Prorata" = `skor_prorata`,
  "T-Score" = `t_score`, "Kategori Hasil" = `kategori_hasil`.
- Halaman penilaian Super Admin (`superAdminPenilaianSkrining.js`): `keluaran`, `rumus`, dan
  `hasil_perhitungan` diturunkan dari `metode_skoring` tes, tidak lagi selalu "T-Score".
  Tabel konversi ikut dikirim (baca saja) untuk tes `t_score`.
- Tidak ada endpoint tulis untuk `metode_skoring`, `jumlah_item_acuan`, `dihitung`, atau `konversi_t_score`.
  Tes Level 2 baru yang dibuat Super Admin memakai default `total`.

## 7. Tes

- Unit: `hitungSkorLanjutan` per metode, termasuk contoh Figma (Depresi total 36 → T 68,7 → Sedang),
  batas T = 70 → Parah, Somatik 10 → 12, Inatensi 13/8 = 1,625 → Sedang, Iritabilitas soal 7 tidak dihitung,
  Zat "Tidak tahu" tidak menambah skor.
- Unit seed: jumlah soal per instrumen, rentang skor tabel konversi = jumlah soal × min/maks skala.
- DB test yang memakai nama dan jumlah soal seed lama (`alurPercabanganSkrining`, `skriningOrangTua`,
  `seed`, `sekolahHasil`) disesuaikan.

## 8. Di luar cakupan

- Prorata untuk jawaban kosong (soal tetap wajib dijawab).
- Interpretasi Gangguan Tidur (belum ada di PDF).
- Instrumen laporan anak sendiri (11–17 tahun).
- Izin penggunaan elektronik PROMIS/APA: dicatat sebagai catatan untuk pembimbing, bukan pekerjaan kode.
