# Teks "Apa arti" dan "Rekomendasi" (bagian 3)

Tanggal: 2026-12-09. Status: **menunggu persetujuan user**. Ukuran: perubahan kecil, tanpa migrasi.
Rujukan: `rujukan/hasil-skor-skrining.png`, `rujukan/level2-*.md`.

## Intent

Laporan anak (layar dan PDF) menampilkan blok "Apa arti dari hasil ini?" dan "Rekomendasi Langkah Selanjutnya" untuk
Level 1, serta arti dan rekomendasi per kategori Level 2. Teks Level 2 lebih penting (keputusan user), Level 1 cukup
teks umum.

## Keputusan user

| No | Keputusan |
|---|---|
| K1 | Teks umum Level 1 = **konstanta di kode backend** (pilihan B). Tidak diisi Super Admin, tanpa kolom baru. |
| K2 | Teks per kategori Level 2 tetap dari `rentang_penilaian` (diisi Super Admin, disalin ke `hasil_tes`). Bagian ini mengisi isinya di seed. |

## Approaches

1. Frontend saja: ditolak, PDF di backend butuh salinan kedua.
2. **Konstanta backend (dipilih, K1).** Satu sumber untuk layar dan PDF.
3. Kolom diisi Super Admin: ditolak untuk sekarang, butuh migrasi dan endpoint untuk teks yang jarang berubah.

## Perubahan

### Level 1
- File baru `src/services/sekolah/teksHasil.js` berisi dua pasang teks (**placeholder**, keputusan user 2026-12-09):
  - perlu tindak lanjut: `arti` + `rekomendasi` diambil persis dari Figma `school-sesi-hasil-anak.png` (versi 1).
    Versi `hasil-skor-skrining.png` tidak dipakai: menyebut aspek motorik/kognitif/bahasa dan "jawaban yang salah",
    yang tidak cocok dengan skrining DSM-5.
  - tidak perlu tindak lanjut (tidak ada di Figma): `arti` satu kalimat buatan asisten; `rekomendasi` `null`.
- `GET /api/sekolah/hasil/:id` menambah `teks_level_1: { arti, rekomendasi }` (string atau `null`), dipilih dari
  `perlu_tindak_lanjut`. Fungsi `teksLevel1(perlu_tindak_lanjut)` diekspor agar ekspor PDF memakai sumber yang sama.
- Tidak disalin per anak: mengganti teks juga mengubah tampilan hasil lama. Diterima (teks umum, K1).
- Catatan "Penting: ... preventif dan edukatif ..." di Figma: teks tetap di frontend, tidak dikirim.

### Level 2 (seed)
- `prisma/seedData.js`: setiap rentang Level 2 diberi `deskripsi` dan `rekomendasi`. Instrumen: Somatik, Inatensi,
  Depresi, Kemarahan, Kecemasan, Iritabilitas, Mania (25 kategori). Gangguan Tidur dan Penggunaan Zat tidak punya
  kategori, jadi tidak punya teks.
- **Teks berupa draf yang disusun asisten** (`rujukan/` hanya memuat nama kategori, tanpa narasi). Ditandai di kode
  sebagai draf; harus ditinjau tim atau pembimbing sebelum dipakai sungguhan.
- Seed sekarang hanya membuat rentang bila tes belum punya rentang. Agar DB yang sudah ada ikut terisi, seed juga
  mengisi `deskripsi` dan `rekomendasi` **per field yang masih kosong**, dicocokkan lewat `kategori`. Teks yang sudah
  terisi (dari Super Admin atau seed lama) tidak pernah ditimpa. Per field, bukan "keduanya kosong", karena rentang Mania
  di DB lama sudah punya deskripsi tanpa rekomendasi.
- Hasil yang sudah dikirim (termasuk sesi contoh `HSLDMO`) menyimpan salinan teks saat itu, jadi tetap kosong.
  Untuk melihat teks di data contoh: `npx prisma migrate reset` lalu `npm run db:seed` (dijalankan user).

## Postman
- Deskripsi *GET Detail Hasil Siswa*: field `teks_level_1` dan arti `deskripsi_hasil`/`rekomendasi_hasil` per
  instrumen. Tidak ada endpoint atau filter baru.

## Tes
- Service: `teks_level_1` untuk anak perlu dan tidak perlu tindak lanjut (rekomendasi `null`).
- Seed DB test: setiap rentang Level 2 punya deskripsi dan rekomendasi; seed kedua kali tidak menimpa teks yang diubah.
- DB test: anak baru yang mengirim Level 2 mendapat salinan teks kategori di `hasil_tes`.
