# Ekspor PDF Laporan Hasil Skrining (bagian 5)

Tanggal: 2026-12-10. Status: **menunggu persetujuan user**. Ukuran: perubahan sedang, tanpa migrasi, 1 dependency baru.
Rujukan isi: `rujukan/school-sesi-hasil-anak.png`, `rujukan/hasil-skor-skrining.png`. Tombol "Ekspor Hasil" ada di
`school-daftar-hasil-sesi.png`, `school-hasil-sesi.png`, dan `school-sesi-hasil-anak.png`.

## Intent

Sekolah mengunduh laporan lengkap per anak untuk dicetak atau dibagikan. Isinya sama dengan halaman detail anak,
tampilannya dokumen cetak polos (bukan meniru Figma).

## Keputusan user

| No | Keputusan |
|---|---|
| K1 | Isi = laporan lengkap per anak seperti halaman detail. |
| K2 | Tampilan polos: judul, teks, tabel hitam-putih. |
| K3 | Dari daftar sesi: ZIP berisi satu PDF per sesi (semua anak, tiap anak mulai halaman baru). Dari hasil satu sesi: ZIP berisi satu PDF per anak. Dari detail anak: satu PDF. |
| K4 | Library `pdfmake`. |
| K5 | Hanya hasil yang sudah selesai (sama dengan daftar hasil). |

## Approaches

1. **`pdfmake` (dipilih, K4):** dokumen dideklarasikan sebagai judul/paragraf/tabel; tabel panjang pindah halaman
   sendiri dengan header berulang.
2. `pdfkit`: posisi dan garis tabel ditulis manual. Ditolak, kode lebih panjang.
3. `puppeteer`: HTML ke PDF lewat Chromium (~150 MB). Ditolak, berat untuk dokumen polos.

ZIP memakai `jszip` 3.10.2 yang sudah terpasang lewat `exceljs`; dicantumkan langsung di `package.json` dengan versi
yang sama.

## Isi satu laporan anak

Sumber data: `getDetailHasil` (layar dan PDF selalu sama) dan `teksLevel1`.

1. Judul "Laporan Hasil Skrining" dan nama sekolah.
2. Identitas: nama siswa, NISN, kelas, nama sesi, kode sesi, tanggal sesi (format "24 September 2026").
3. **Level 1: Skrining Awal**: tabel Domain (I–XII), Nama Domain, Skor Domain Tertinggi (teks jawaban), Keterangan
   ("Perlu Tindak Lanjut" / "Tidak Perlu Tindak Lanjut"). Lalu "Apa arti dari hasil ini?" dan, bila ada,
   "Rekomendasi Langkah Selanjutnya" dari `teks_level_1`.
4. Satu bagian per instrumen Level 2, judul "Level 2: <nama domain>" (nama tes tanpa awalan "Instrumen Lanjutan"):
   tabel No, Pertanyaan, Jawaban, Skor; lalu baris ringkasan yang terisi sesuai `metode_skoring` (Total Skor Mentah,
   Prorata, Rata-rata, T-Score, Kategori Hasil); lalu arti (`deskripsi_hasil`) dan rekomendasi (`rekomendasi_hasil`)
   bila ada.
5. Kesimpulan: "Perlu Tindak Lanjut Lebih Lanjut" / "Tidak Memerlukan Tindak Lanjut".
6. Informasi orang tua/wali: nama, hubungan, nomor telepon.
7. Catatan "Penting: Hasil skrining mandiri ini murni bersifat preventif dan edukatif..." (teks Figma) di akhir.
8. Kaki halaman: "Halaman X dari Y" dan tanggal cetak.

## Endpoint (semua di `/api/sekolah`, hanya SEKOLAH aktif)

| Endpoint | Body | Hasil |
|---|---|---|
| `GET /hasil/:id/ekspor` | – | `application/pdf`, satu laporan |
| `POST /sesi/:id/hasil/ekspor` | `{ hasil_ids?: number[] }`; kosong/tidak dikirim = semua hasil selesai di sesi | `application/zip`, satu PDF per anak |
| `POST /sesi/ekspor` | `{ sesi_ids: number[] }` (1–10 sesi) | `application/zip`, satu PDF per sesi |

- Nama file: `hasil-<KODE>-<nama-siswa>.pdf`, `hasil-sesi-<KODE>.pdf`; ZIP `hasil-sesi-<KODE>.zip` dan
  `hasil-skrining-<YYYY-MM-DD>.zip`. Nama siswa disederhanakan (huruf/angka/tanda hubung). Nama siswa kembar di satu
  sesi diberi akhiran id hasil.
- Error:
  - Hasil tidak ada / milik sekolah lain: 404 `Hasil skrining tidak ditemukan.`; belum selesai: 404 pesan "belum tersedia" (bagian 2).
  - Sesi tidak ada / milik sekolah lain: 404 `Sesi skrining tidak ditemukan.`
  - `hasil_ids` berisi id yang bukan hasil selesai di sesi itu: 400 `Sebagian hasil yang dipilih tidak ditemukan atau belum selesai.`
  - `sesi_ids` kosong atau lebih dari 10: 400 `Pilih 1 sampai 10 sesi untuk diekspor.`
  - Tidak ada satu pun hasil selesai untuk diekspor: 400 `Belum ada hasil skrining yang selesai untuk diekspor.`
  - Pada ekspor beberapa sesi, sesi tanpa hasil selesai dilewati (tidak ada PDF kosong).

## Struktur kode

- `src/services/sekolah/sekolahEksporHasil.js`:
  - `susunLaporan(detail, sekolah) → Array` isi pdfmake untuk satu anak (murni, mudah diuji).
  - `buatPdf(isi) → Promise<Buffer>`.
  - `eksporSatu(db, sekolahId, hasilId)`, `eksporSesi(db, sekolahId, sesiId, hasilIds?)`, `eksporBanyakSesi(db, sekolahId, sesiIds)`
    → `{ namaFile, tipe, isi: Buffer }`.
- Font: memakai font Roboto bawaan paket bila tersedia (mendukung karakter seperti "–", "≥", "…"); bila tidak,
  standard font Helvetica dengan teks yang hanya memakai karakter ANSI. Diputuskan saat pemasangan, dicatat di kode.
- Dibuat di memori dalam satu request. `shortcut:` 10 sesi × ~25 anak cukup untuk satu sekolah; pindah ke antrean/latar
  belakang bila ekspor mulai lambat.

## Postman
- Tiga request di folder Hasil Skrining (*Send and Download*), memakai sesi contoh `HSLDMO`. Contoh body memilih
  beberapa `hasil_ids`.
- `postman/README.md` diperbarui.

## Tes
- `susunLaporan`: memuat identitas, 12 baris domain, teks Level 1 perlu/tidak perlu (rekomendasi disembunyikan),
  ringkasan Level 2 per metode (T-Score menampilkan T-Score; per_item tanpa kategori), judul "Level 2: Depresi".
- `buatPdf`: hasil diawali `%PDF`.
- Service/route: 404 sekolah lain dan belum selesai, 400 `hasil_ids` asing, 400 jumlah sesi, ZIP berisi nama file yang
  benar (dibaca ulang dengan jszip), header `Content-Disposition`, 403 untuk peran lain.
- DB test: ekspor sesi contoh `HSLDMO` menghasilkan 7 PDF (anak selesai saja).

## Di luar cakupan
- Ekspor Excel/CSV, logo sekolah, tanda tangan, kirim ke orang tua, pemrosesan latar belakang.
