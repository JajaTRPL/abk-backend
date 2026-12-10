/**
 * Teks umum Level 1 untuk blok "Apa arti dari hasil ini?" dan "Rekomendasi Langkah Selanjutnya".
 * Sama untuk semua anak; dipakai detail hasil dan ekspor PDF.
 *
 * shortcut: teks placeholder dari Figma school-sesi-hasil-anak.png dan ditulis di kode (bukan diisi Super Admin),
 * ganti ke kolom yang bisa diedit bila tim perlu mengubahnya tanpa deploy.
 */

const PERLU = {
  arti:
    "Hasil skrining menunjukkan adanya indikator pada aspek ini yang telah mencapai ambang batas untuk memerlukan skrining lanjutan. Hasil ini mengindikasikan perlunya perhatian lebih lanjut terhadap kondisi anak, tetapi belum dapat digunakan untuk memastikan adanya gangguan atau kondisi tertentu.",
  rekomendasi:
    "Orang tua/wali dan pihak sekolah disarankan untuk melakukan pengamatan lebih lanjut terhadap kondisi dan perilaku anak serta memberikan dukungan sesuai kebutuhannya. Pertimbangkan untuk berkonsultasi dengan psikolog atau tenaga profesional yang sesuai agar anak dapat memperoleh pemeriksaan dan pendampingan lebih lanjut."
};

// Tidak ada di Figma; rekomendasi null agar blok disembunyikan.
const TIDAK_PERLU = {
  arti: "Tidak ditemukan indikator yang mencapai ambang batas untuk skrining lanjutan. Hasil ini bukan diagnosis.",
  rekomendasi: null
};

/**
 * @param {boolean | null} perlu_tindak_lanjut
 * @returns {{ arti: string, rekomendasi: string | null }}
 */
export function teksLevel1(perlu_tindak_lanjut) {
  return perlu_tindak_lanjut ? PERLU : TIDAK_PERLU;
}
