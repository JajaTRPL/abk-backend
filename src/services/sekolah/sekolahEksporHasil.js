/**
 * Ekspor PDF laporan hasil skrining untuk akun Sekolah.
 * Isi diambil dari getDetailHasil, jadi PDF selalu sama dengan layar detail anak. Tampilan polos (K2).
 * Rancangan: docs/superpowers/specs/2026-12-10-ekspor-pdf-design.md
 *
 * shortcut: semua PDF dan ZIP dibuat di memori dalam satu request (maks 10 sesi), pindah ke proses latar belakang
 * bila ekspor mulai lambat.
 */

import { createRequire } from "node:module";
import path from "node:path";
import pdfmake from "pdfmake";
import JSZip from "jszip";
import AppError from "../../utils/appError.js";
import { getDetailHasil } from "./sekolahHasil.js";

const require = createRequire(import.meta.url);
// Roboto bawaan pdfmake mendukung karakter seperti "–" dan "≥"; font standar PDF hanya ANSI.
const DIR_FONT = path.join(path.dirname(require.resolve("pdfmake/package.json")), "fonts", "Roboto");
pdfmake.addFonts({
  Roboto: {
    normal: path.join(DIR_FONT, "Roboto-Regular.ttf"),
    bold: path.join(DIR_FONT, "Roboto-Medium.ttf"),
    italics: path.join(DIR_FONT, "Roboto-Italic.ttf"),
    bolditalics: path.join(DIR_FONT, "Roboto-MediumItalic.ttf")
  }
});
// Laporan tidak memuat gambar atau URL: tolak semua unduhan, dan baca file lokal hanya dari folder font.
pdfmake.setUrlAccessPolicy(() => false);
pdfmake.setLocalAccessPolicy((p) => path.resolve(p).startsWith(DIR_FONT));

const ROMAWI = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV"];
const HUBUNGAN = { orang_tua: "Orang Tua", wali: "Wali", lainnya: "Lainnya" };
const PENTING =
  "Hasil skrining mandiri ini murni bersifat preventif dan edukatif. Diagnosis formal medis atau psikologis hanya sah apabila diterbitkan oleh dokter spesialis anak, psikolog klinis, atau lembaga medis berwenang.";
const WIB_MS = 7 * 60 * 60 * 1000;

/** "2026-09-24" → "24 September 2026". */
const tanggalPanjang = (iso) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

const hariIniWib = () => new Date(Date.now() + WIB_MS).toISOString().slice(0, 10);

/** Nama untuk file: huruf kecil, angka, dan tanda hubung. */
const slug = (teks) => teks.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "siswa";

const namaDomain = (namaTes) => namaTes.replace(/^Instrumen Lanjutan\s+/i, "");

/** Tabel polos dengan header berulang saat pindah halaman. */
const tabel = (widths, header, baris) => ({
  table: { headerRows: 1, widths, body: [header.map((h) => ({ text: h, bold: true })), ...baris] },
  layout: "lightHorizontalLines",
  margin: [0, 4, 0, 8]
});

const judul = (text) => ({ text, style: "judulBagian" });

/** Baris ringkasan Level 2 sesuai metode skoring; field yang kosong tidak dicetak. */
function ringkasanLevel2(t) {
  const baris = [["Total Skor Mentah", t.total_skor]];
  if (t.metode_skoring === "t_score" || t.metode_skoring === "prorata") {
    baris.push(["Total Skor Mentah yang Diperkirakan (Prorata)", t.skor_prorata]);
  }
  if (t.metode_skoring === "rata_rata") baris.push(["Rata-rata", t.rata_rata]);
  if (t.metode_skoring === "t_score") baris.push(["T-Score", t.t_score]);
  if (t.kategori_hasil) baris.push(["Kategori Hasil", t.kategori_hasil]);
  return baris.filter(([, nilai]) => nilai !== null && nilai !== undefined).map(([label, nilai]) => [label, String(nilai)]);
}

/**
 * Isi pdfmake satu laporan anak. Murni (tanpa DB), mudah diuji.
 * @param {Awaited<ReturnType<typeof getDetailHasil>>} d
 * @param {{ nama: string }} sekolah
 * @returns {Array<object>}
 */
export function susunLaporan(d, sekolah) {
  const isi = [
    { text: "Laporan Hasil Skrining", style: "judul" },
    { text: sekolah.nama, margin: [0, 0, 0, 10] },
    {
      table: {
        widths: [110, "*"],
        body: [
          ["Nama Siswa", d.siswa.nama],
          ["NISN", d.siswa.nisn],
          ["Kelas", d.siswa.kelas],
          ["Nama Sesi", d.sesi.nama],
          ["Kode Sesi", d.sesi.kode],
          ["Tanggal Sesi", tanggalPanjang(d.sesi.tanggal_pelaksanaan)]
        ]
      },
      layout: "noBorders",
      margin: [0, 0, 0, 8]
    },

    judul("Level 1: Skrining Awal"),
    tabel(
      [40, "*", 120, 120],
      ["Domain", "Nama Domain", "Skor Domain Tertinggi", "Keterangan"],
      d.hasil_kategori.map((k) => [
        ROMAWI[k.kategori.urutan - 1] ?? String(k.kategori.urutan),
        k.kategori.nama,
        k.skor_tertinggi_teks ?? "-",
        k.terindikasi ? "Perlu Tindak Lanjut" : "Tidak Perlu Tindak Lanjut"
      ])
    ),
    { text: "Apa arti dari hasil ini?", bold: true },
    { text: d.teks_level_1.arti, margin: [0, 2, 0, 8] }
  ];
  if (d.teks_level_1.rekomendasi) {
    isi.push({ text: "Rekomendasi Langkah Selanjutnya", bold: true }, { text: d.teks_level_1.rekomendasi, margin: [0, 2, 0, 8] });
  }

  for (const t of d.hasil_tes) {
    const soal = d.jawaban.filter((j) => j.tes.id === t.tes.id);
    isi.push(
      judul(`Level 2: ${namaDomain(t.tes.nama)}`),
      tabel(
        [25, "*", 120, 35],
        ["No", "Pertanyaan", "Jawaban", "Skor"],
        soal.map((j) => [String(j.nomor_urut), j.teks, j.opsi.teks, j.opsi.skor === null ? "-" : String(j.opsi.skor)])
      ),
      { table: { widths: ["*", 80], body: ringkasanLevel2(t) }, layout: "noBorders", margin: [0, 0, 0, 6] }
    );
    if (t.deskripsi_hasil) isi.push({ text: "Apa arti dari hasil ini?", bold: true }, { text: t.deskripsi_hasil, margin: [0, 2, 0, 6] });
    if (t.rekomendasi_hasil) isi.push({ text: "Rekomendasi", bold: true }, { text: t.rekomendasi_hasil, margin: [0, 2, 0, 6] });
  }

  isi.push(
    judul("Kesimpulan"),
    d.perlu_tindak_lanjut
      ? {
          text: [
            { text: "Perlu Tindak Lanjut Lebih Lanjut. ", bold: true },
            "Hasil skrining awal menunjukkan adanya area perkembangan yang perlu mendapat observasi atau asesmen lanjutan."
          ]
        }
      : { text: [{ text: "Tidak Memerlukan Tindak Lanjut. ", bold: true }, "Tidak ditemukan area yang memerlukan tindak lanjut."] },

    judul("Informasi Orang Tua/Wali"),
    {
      table: {
        widths: [110, "*"],
        body: [
          ["Nama Orang Tua/Wali", d.responden.nama],
          ["Hubungan dengan Anak", HUBUNGAN[d.responden.hubungan] ?? d.responden.hubungan],
          ["No. Telepon/WhatsApp", d.responden.nomor_hp]
        ]
      },
      layout: "noBorders"
    },
    { text: [{ text: "Penting: ", bold: true }, PENTING], fontSize: 8, italics: true, margin: [0, 14, 0, 0] }
  );
  return isi;
}

/**
 * @param {Array<object>} isi isi pdfmake (satu atau beberapa laporan)
 * @returns {Promise<Buffer>}
 */
export function buatPdf(isi) {
  const dicetak = tanggalPanjang(hariIniWib());
  return pdfmake
    .createPdf({
      pageSize: "A4",
      pageMargins: [40, 40, 40, 50],
      content: isi,
      defaultStyle: { font: "Roboto", fontSize: 10 },
      styles: {
        judul: { fontSize: 16, bold: true },
        judulBagian: { fontSize: 12, bold: true, margin: [0, 10, 0, 2] }
      },
      footer: (halaman, total) => ({
        columns: [`Dicetak ${dicetak}`, { text: `Halaman ${halaman} dari ${total}`, alignment: "right" }],
        fontSize: 8,
        margin: [40, 15, 40, 0]
      })
    })
    .getBuffer();
}

/** Beberapa laporan dalam satu PDF; tiap anak mulai di halaman baru. */
const gabung = (laporan) => laporan.flatMap((isi, i) => (i === 0 ? isi : [{ text: "", pageBreak: "before" }, ...isi]));

const ambilSekolah = (db, sekolahId) => db.sekolah.findUnique({ where: { id: sekolahId }, select: { nama: true } });

/** Hasil selesai satu sesi, urut nama siswa. */
const hasilSelesai = (db, sesiId, hasilIds) =>
  db.hasil_skrining.findMany({
    where: { sesi_skrining_id: sesiId, selesai: true, ...(hasilIds ? { id: { in: hasilIds } } : {}) },
    select: { id: true, siswa: { select: { nama: true } } },
    orderBy: [{ siswa: { nama: "asc" } }, { id: "asc" }]
  });

const PESAN_KOSONG = "Belum ada hasil skrining yang selesai untuk diekspor.";

/**
 * Satu PDF dari halaman detail anak. 404 bila milik sekolah lain atau belum selesai (dari getDetailHasil).
 * @returns {Promise<{ namaFile: string, tipe: string, isi: Buffer }>}
 */
export async function eksporSatu(db, sekolahId, hasilId) {
  const [d, sekolah] = await Promise.all([getDetailHasil(db, sekolahId, hasilId), ambilSekolah(db, sekolahId)]);
  return {
    namaFile: `hasil-${d.sesi.kode}-${slug(d.siswa.nama)}.pdf`,
    tipe: "application/pdf",
    isi: await buatPdf(susunLaporan(d, sekolah))
  };
}

/**
 * ZIP berisi satu PDF per anak dari satu sesi. `hasilIds` kosong = semua hasil selesai.
 * @param {number[]} [hasilIds]
 */
export async function eksporSesi(db, sekolahId, sesiId, hasilIds) {
  const sesi = await db.sesi_skrining.findFirst({ where: { id: sesiId, sekolah_id: sekolahId }, select: { id: true, kode: true } });
  if (!sesi) throw AppError.notFound("Sesi skrining tidak ditemukan.");

  const daftar = await hasilSelesai(db, sesiId, hasilIds);
  if (hasilIds && daftar.length !== hasilIds.length) {
    throw AppError.badRequest("Sebagian hasil yang dipilih tidak ditemukan atau belum selesai.");
  }
  if (daftar.length === 0) throw AppError.badRequest(PESAN_KOSONG);

  const sekolah = await ambilSekolah(db, sekolahId);
  const jumlahNama = new Map();
  for (const h of daftar) jumlahNama.set(slug(h.siswa.nama), (jumlahNama.get(slug(h.siswa.nama)) ?? 0) + 1);

  const zip = new JSZip();
  for (const h of daftar) {
    const d = await getDetailHasil(db, sekolahId, h.id);
    const nama = slug(h.siswa.nama);
    // Nama siswa kembar di satu sesi diberi akhiran id hasil agar file tidak saling menimpa.
    const akhiran = jumlahNama.get(nama) > 1 ? `-${h.id}` : "";
    zip.file(`hasil-${sesi.kode}-${nama}${akhiran}.pdf`, await buatPdf(susunLaporan(d, sekolah)));
  }
  return { namaFile: `hasil-sesi-${sesi.kode}.zip`, tipe: "application/zip", isi: await zip.generateAsync({ type: "nodebuffer" }) };
}

/**
 * ZIP berisi satu PDF per sesi (semua anak selesai, tiap anak halaman baru). Sesi tanpa hasil selesai dilewati.
 * @param {number[]} sesiIds 1 sampai 10, sudah divalidasi
 */
export async function eksporBanyakSesi(db, sekolahId, sesiIds) {
  const sesi = await db.sesi_skrining.findMany({ where: { id: { in: sesiIds }, sekolah_id: sekolahId }, select: { id: true, kode: true } });
  if (sesi.length !== sesiIds.length) throw AppError.notFound("Sesi skrining tidak ditemukan.");

  const sekolah = await ambilSekolah(db, sekolahId);
  const zip = new JSZip();
  let jumlah = 0;
  for (const id of sesiIds) {
    const s = sesi.find((x) => x.id === id);
    const daftar = await hasilSelesai(db, id);
    if (daftar.length === 0) continue;
    const laporan = [];
    for (const h of daftar) laporan.push(susunLaporan(await getDetailHasil(db, sekolahId, h.id), sekolah));
    zip.file(`hasil-sesi-${s.kode}.pdf`, await buatPdf(gabung(laporan)));
    jumlah += 1;
  }
  if (jumlah === 0) throw AppError.badRequest(PESAN_KOSONG);

  return { namaFile: `hasil-skrining-${hariIniWib()}.zip`, tipe: "application/zip", isi: await zip.generateAsync({ type: "nodebuffer" }) };
}
