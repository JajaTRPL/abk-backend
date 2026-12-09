# Pengujian API

Koleksi: `capstone-backend.postman_collection.json` (format Postman v2.1, 71 request).
Environment: `capstone-backend.postman_environment.json` (opsional, berisi `base_url`, `identifier`, `identifier_sekolah`, `password`, `kode_sesi`).

## Impor

**Postman:** *Import* -> pilih file koleksi (dan environment bila ingin memakainya), lalu pilih environment **Capstone Backend - Local Environment** di pojok kanan atas.

**Hoppscotch:** *Collections* -> *Import* -> *Postman*. Script penyimpan variabel tidak terbawa, jadi isi `auth_token`, `token_sekolah`, `token`, `siswa_id`, `tes_skrining_id`, dan id pada folder Sekolah dan Super Admin secara manual dari respons sebelumnya.

## Persiapan

1. `npm run dev` (server di `http://localhost:5000`).
2. `npm run db:seed` bila akun demo belum ada.
3. Isi variabel `password` dengan nilai `SEED_PASSWORD` dari `.env` Anda. Bila environment aktif, isi di environment, karena nilai environment menimpa variabel koleksi dengan nama yang sama.

Variabel `password` sengaja dikosongkan di kedua file supaya sandi tidak ikut ter-commit. Akun Super Admin dan akun sekolah demo memakai sandi yang sama.

Token (`auth_token`, `token_sekolah`) dan id hanya ada di variabel koleksi. Jangan tambahkan ke environment: nilai environment yang kosong akan menimpa nilai yang disimpan script.

## Isi koleksi

| Folder | Endpoint |
|---|---|
| Sistem | health check |
| Autentikasi | login, profil saya, logout |
| Skrining Publik | 10 langkah, dari validasi kode sesi sampai pengiriman bagian lanjutan |
| Sekolah | login sekolah, kelas, siswa, sesi skrining, hasil skrining (19 request) |
| Super Admin | dashboard, kelola sekolah, akhiri sesi, tes skrining, pertanyaan, pemetaan domain, penilaian, interpretasi (38 request) |

## Folder Sekolah

1. Jalankan *POST Login Sekolah* (`identifier_sekolah` = `sd_demo`). Token disimpan ke `token_sekolah`, jadi token Super Admin di `auth_token` tidak tertimpa.
2. Jalankan request *Daftar* lebih dulu (Kelas, Siswa, Tes Level 1, Sesi). Masing-masing mengisi id yang dipakai request berikutnya.
3. *POST Buat Sesi* juga mengisi `kode_sesi`, jadi folder *Skrining Publik* langsung memakai sesi baru itu.
4. Setelah orang tua menyelesaikan alur publik, jalankan *GET Daftar Hasil Sesi* lalu *GET Detail Hasil Siswa*.

*GET Detail Hasil Siswa* menampilkan hasil Level 2 per instrumen. Field yang terisi bergantung pada `metode_skoring`; tabelnya ada di deskripsi request.

## Folder Super Admin

1. Login dengan akun Super Admin (`identifier` = `superadmin@demo.test`).
2. Jalankan *GET Daftar Domain (Kategori Asesmen)* dan *GET Daftar Tes Skrining* lebih dulu. Keduanya mengisi `kategori_id`, `tes_l1_id`, dan `tes_l2_id` yang dipakai request lain.
3. Request tulis (tambah, ubah, hapus) benar-benar mengubah database. Jalankan di database pengembangan.

*GET Daftar Tes Skrining* menyimpan tes Level 2 pertama ke `tes_l2_id`. Untuk melihat tabel konversi T-Score di *GET Konfigurasi Penilaian*, ganti `tes_l2_id` dengan id instrumen Depresi, Kemarahan, atau Kecemasan.

Tidak ada alias `/api/admin/...`; prefix tersebut mengembalikan 404. Logout hanya lewat `POST /api/auth/logout`.

## Menjalankan alur skrining

Jalankan folder *Skrining Publik* berurutan dari atas. Tiap request menyimpan nilai yang dibutuhkan request berikutnya, jadi tidak perlu salin-tempel token.

Pada langkah 5-6, ulangi *GET Daftar Pertanyaan Skrining Awal* lalu *PUT Simpan Jawaban (Autosave)* bergantian sampai `total_dijawab` sama dengan `total_soal`, baru kirim Skrining Awal. Skrining Awal sekarang berisi 25 soal. Variabel `kode_sesi` default `ABC123` mengikuti data seed; *Sekolah → POST Buat Sesi* menggantinya dengan kode sesi baru.
