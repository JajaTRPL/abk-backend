/**
 * Skoring Instrumen Level 2 (DSM-5-TR Level 2, versi orang tua/wali anak 6–17).
 * Rancangan: docs/superpowers/specs/2026-11-30-skoring-level2-design.md
 *
 * Semua soal wajib dijawab sebelum dikirim, jadi prorata untuk jawaban kosong tidak terjadi.
 * Pembulatan memakai "ke bilangan bulat terdekat" sesuai PDF APA; ,5 dibulatkan ke atas (K4).
 *
 * Konfigurasi instrumen yang rusak (misalnya tabel konversi tidak lengkap) adalah kesalahan server,
 * jadi dilempar sebagai Error biasa: error handler membalas 500 tanpa membocorkan pesannya.
 */

/**
 * Menghitung hasil satu instrumen dari jawaban yang sudah lengkap.
 * @param {{
 *   tes: { metode_skoring: "total"|"rata_rata"|"prorata"|"t_score"|"per_item", jumlah_item_acuan: number|null },
 *   jawaban: Array<{ dihitung: boolean, skor: number|null }>,
 *   konversi?: Array<{ skor_mentah: number, t_score: number|string|{ toString(): string } }>
 * }} params
 * @returns {{
 *   metode_skoring: string,
 *   total_skor: number,
 *   skor_prorata: number|null,
 *   rata_rata: number|null,
 *   t_score: number|null,
 *   nilai_kategori: number|null
 * }}
 */
export function hitungSkorLanjutan({ tes, jawaban, konversi = [] }) {
  const dihitung = jawaban.filter((j) => j.dihitung);
  // Skor null ("Tidak tahu" pada Penggunaan Zat) tidak menambah total.
  const total_skor = dihitung.reduce((n, j) => n + (j.skor ?? 0), 0);
  const jumlah = dihitung.length;

  const hasil = {
    metode_skoring: tes.metode_skoring,
    total_skor,
    skor_prorata: null,
    rata_rata: null,
    t_score: null,
    nilai_kategori: null
  };

  switch (tes.metode_skoring) {
    case "total":
      hasil.nilai_kategori = total_skor;
      break;

    case "prorata": {
      if (!tes.jumlah_item_acuan || jumlah === 0) {
        throw new Error("Instrumen prorata belum punya jumlah item acuan.");
      }
      hasil.skor_prorata = Math.round((total_skor * tes.jumlah_item_acuan) / jumlah);
      hasil.nilai_kategori = hasil.skor_prorata;
      break;
    }

    case "rata_rata": {
      if (jumlah === 0) throw new Error("Instrumen rata-rata tidak punya soal yang dihitung.");
      const rata = total_skor / jumlah;
      hasil.rata_rata = Math.round(rata * 100) / 100;
      hasil.nilai_kategori = Math.round(rata);
      break;
    }

    case "t_score": {
      // Semua soal dijawab, jadi skor prorata sama dengan skor mentah.
      hasil.skor_prorata = total_skor;
      const baris = konversi.find((k) => k.skor_mentah === total_skor);
      if (!baris) {
        throw new Error(`Tabel konversi T-Score tidak memuat skor ${total_skor}.`);
      }
      hasil.t_score = Number(baris.t_score.toString());
      hasil.nilai_kategori = hasil.t_score;
      break;
    }

    case "per_item":
      // Tiap soal dibaca sendiri (Penggunaan Zat); tidak ada kategori instrumen.
      break;

    default:
      throw new Error(`Metode skoring tidak dikenal: ${tes.metode_skoring}`);
  }

  return hasil;
}

/**
 * Mencari rentang kategori yang memuat nilai. Rentang tanpa skor_max tidak punya batas atas.
 * @param {Array<{ skor_min: number|string, skor_max: number|string|null, kategori: string,
 *   deskripsi?: string|null, rekomendasi?: string|null }>} rentang urut sesuai prioritas
 * @param {number|null} nilai
 */
export function cariRentang(rentang, nilai) {
  if (nilai === null) return null;
  return (
    rentang.find((r) => {
      const min = Number(r.skor_min);
      const max = r.skor_max === null || r.skor_max === undefined ? null : Number(r.skor_max);
      return nilai >= min && (max === null || nilai <= max);
    }) ?? null
  );
}
