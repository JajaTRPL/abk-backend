/**
 * Layanan Hasil Sesi Skrining untuk akun Sekolah.
 * Hasil dibatasi lewat sesi_skrining.sekolah_id; milik sekolah lain diperlakukan sebagai tidak ada (404).
 */

import AppError from "../../utils/appError.js";
import { teksLevel1 } from "./teksHasil.js";

const statusHasil = (selesai) => (selesai ? "selesai" : "belum_selesai");
const LEVEL_2 = { tes_skrining: { level: 2 } };

/**
 * Nomor HP ke format https://wa.me/<nomor>: hanya angka, awalan 0 diganti 62.
 * @param {string} nomor
 * @returns {string}
 */
export function nomorWa(nomor) {
  const angka = String(nomor).replace(/\D/g, "");
  return angka.startsWith("0") ? `62${angka.slice(1)}` : angka;
}

/**
 * @param {object} db
 * @param {number} sekolahId
 * @param {number} sesiId
 * Daftar hasil satu sesi. Hanya hasil yang sudah selesai seluruh tahapnya; yang masih mengisi hanya terhitung
 * di `sesi.jumlah_belum_selesai`.
 * @param {{ page: number, limit: number, search?: string, tahap?: "level_1" | "level_1_dan_2",
 *   kelas_id?: number, sort?: "asc" | "desc" }} params
 */
export async function getDaftarHasil(db, sekolahId, sesiId, { page = 1, limit = 10, search, tahap, kelas_id, sort = "asc" }) {
  const sesi = await db.sesi_skrining.findFirst({
    where: { id: sesiId, sekolah_id: sekolahId },
    select: { id: true, nama: true, kode: true, status: true, tanggal_pelaksanaan: true }
  });
  if (!sesi) throw AppError.notFound("Sesi skrining tidak ditemukan.");

  const selesai = { sesi_skrining_id: sesiId, selesai: true };
  const where = { ...selesai };
  if (search || kelas_id !== undefined) {
    where.siswa = {};
    if (search) where.siswa.nama = { contains: search };
    if (kelas_id !== undefined) where.siswa.kelas_id = kelas_id;
  }
  if (tahap === "level_1_dan_2") where.hasil_tes = { some: LEVEL_2 };
  if (tahap === "level_1") where.hasil_tes = { none: LEVEL_2 };

  // Ringkasan sengaja tanpa filter daftar.
  const [jumlah_peserta, jumlah_selesai, jumlah_level_2, total, items] = await Promise.all([
    db.hasil_skrining.count({ where: { sesi_skrining_id: sesiId } }),
    db.hasil_skrining.count({ where: selesai }),
    db.hasil_skrining.count({ where: { ...selesai, hasil_tes: { some: LEVEL_2 } } }),
    db.hasil_skrining.count({ where }),
    db.hasil_skrining.findMany({
      where,
      select: {
        id: true,
        siswa: { select: { nama: true, kelas_id: true, kelas: { select: { nama: true } } } },
        _count: { select: { hasil_tes: { where: LEVEL_2 } } }
      },
      orderBy: [{ siswa: { nama: sort } }, { id: "asc" }],
      skip: (page - 1) * limit,
      take: limit
    })
  ]);

  return {
    sesi: {
      ...sesi,
      tanggal_pelaksanaan: tanggal(sesi.tanggal_pelaksanaan),
      jumlah_peserta,
      jumlah_selesai,
      jumlah_belum_selesai: jumlah_peserta - jumlah_selesai
    },
    ringkasan: { level_1: jumlah_selesai, level_2: jumlah_level_2 },
    items: items.map((h) => ({
      id: h.id,
      // Kelas saat ini, bukan kelas saat skrining; skema belum menyimpannya (Q21).
      siswa: { nama: h.siswa.nama, kelas: h.siswa.kelas.nama, kelas_id: h.siswa.kelas_id },
      tahap: h._count.hasil_tes > 0 ? "level_1_dan_2" : "level_1",
      // Tetap dikirim untuk frontend lama; daftar hanya berisi hasil selesai.
      status: "selesai"
    })),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 }
  };
}

const TES = { select: { id: true, nama: true, level: true } };

/**
 * Teks opsi pada jawaban berskor tertinggi per domain ("Skor Domain Tertinggi"). Seri: nomor_urut terkecil.
 * Teks diambil dari opsi yang dipilih, bukan dicari dari angka, karena satu skor bisa milik beberapa opsi
 * ("Ya" dan "Tidak tahu" sama-sama 2). Pemanggil hanya mengirim jawaban Level 1.
 * @param {Array<{ kategori_asesmen_id: number, nomor_urut: number, skor: number, teks: string }>} jawaban
 * @returns {Map<number, string>}
 */
export function teksSkorTertinggi(jawaban) {
  const terbaik = new Map();
  for (const j of jawaban) {
    const b = terbaik.get(j.kategori_asesmen_id);
    if (!b || j.skor > b.skor || (j.skor === b.skor && j.nomor_urut < b.nomor_urut)) {
      terbaik.set(j.kategori_asesmen_id, j);
    }
  }
  return new Map([...terbaik].map(([id, j]) => [id, j.teks]));
}

/**
 * true bila ada domain Level 1 terindikasi; null selama Level 1 belum dikirim (hasil_kategori kosong).
 * Tidak memakai hasil_skrining.selesai: percobaan tetap belum selesai selama Level 2 berjalan,
 * padahal tanda tindak lanjut sudah pasti sejak Level 1 dikirim.
 * @param {Array<{ terindikasi: boolean }>} hasil_kategori
 * @returns {boolean | null}
 */
export function perluTindakLanjut(hasil_kategori) {
  if (hasil_kategori.length === 0) return null;
  return hasil_kategori.some((k) => k.terindikasi);
}

/** Kolom Decimal dibaca Prisma sebagai objek Decimal; kirim sebagai angka JSON biasa. */
const angka = (d) => (d === null || d === undefined ? null : Number(d.toString()));

/** Kolom @db.Date dibaca Prisma sebagai tengah malam UTC; format dari bagian UTC agar tanggal tidak bergeser. */
const tanggal = (d) => (d ? d.toISOString().slice(0, 10) : null);

/**
 * @param {object} db
 * @param {number} sekolahId
 * @param {number} hasilId
 */
export async function getDetailHasil(db, sekolahId, hasilId) {
  const h = await db.hasil_skrining.findFirst({
    where: { id: hasilId, sesi_skrining: { sekolah_id: sekolahId } },
    include: {
      siswa: { select: { nama: true, nisn: true, kelas: { select: { nama: true } } } },
      sesi_skrining: { select: { id: true, nama: true, kode: true, tanggal_pelaksanaan: true } },
      hasil_kategori: {
        include: { kategori_asesmen: { select: { id: true, nama: true, urutan: true } } },
        orderBy: { kategori_asesmen: { urutan: "asc" } }
      },
      hasil_tes: { include: { tes_skrining: TES }, orderBy: { id: "asc" } },
      jawaban_siswa: {
        include: {
          pertanyaan: { select: { nomor_urut: true, teks: true, kategori_asesmen_id: true, tes_skrining: TES } },
          opsi_jawaban: { select: { label: true, teks: true, skor: true } }
        }
      }
    }
  });
  if (!h) throw AppError.notFound("Hasil skrining tidak ditemukan.");
  // Sekolah hanya membaca hasil lengkap; dicek setelah filter sekolah agar keberadaan milik sekolah lain tidak bocor.
  if (!h.selesai) {
    throw AppError.notFound(
      "Hasil skrining belum tersedia. Hasil dapat dilihat setelah orang tua menyelesaikan seluruh pengisian."
    );
  }

  const jawaban = h.jawaban_siswa
    .map((j) => ({ tes: j.pertanyaan.tes_skrining, nomor_urut: j.pertanyaan.nomor_urut, teks: j.pertanyaan.teks, opsi: j.opsi_jawaban }))
    .sort((a, b) => a.tes.level - b.tes.level || a.tes.id - b.tes.id || a.nomor_urut - b.nomor_urut);

  const teksTertinggi = teksSkorTertinggi(
    h.jawaban_siswa
      .filter((j) => j.pertanyaan.tes_skrining.level === 1)
      .map((j) => ({
        kategori_asesmen_id: j.pertanyaan.kategori_asesmen_id,
        nomor_urut: j.pertanyaan.nomor_urut,
        skor: j.opsi_jawaban.skor,
        teks: j.opsi_jawaban.teks
      }))
  );

  const s = h.sesi_skrining;
  const perlu = perluTindakLanjut(h.hasil_kategori);

  return {
    id: h.id,
    siswa: { nama: h.siswa.nama, nisn: h.siswa.nisn, kelas: h.siswa.kelas.nama },
    sesi: { id: s.id, nama: s.nama, kode: s.kode, tanggal_pelaksanaan: tanggal(s.tanggal_pelaksanaan) },
    responden: {
      nama: h.nama_responden,
      hubungan: h.hubungan_responden,
      nomor_hp: h.nomor_hp_responden,
      nomor_wa: nomorWa(h.nomor_hp_responden)
    },
    status: statusHasil(h.selesai),
    waktu_mulai: h.waktu_mulai,
    waktu_selesai: h.waktu_selesai,
    kesimpulan: h.kesimpulan,
    perlu_tindak_lanjut: perlu,
    teks_level_1: teksLevel1(perlu),
    hasil_kategori: h.hasil_kategori.map((k) => ({
      kategori: k.kategori_asesmen,
      skor_tertinggi: k.skor_tertinggi,
      skor_tertinggi_teks: teksTertinggi.get(k.kategori_asesmen.id) ?? null,
      ambang_batas: k.ambang_batas,
      terindikasi: k.terindikasi,
      deskripsi: k.deskripsi,
      rekomendasi: k.rekomendasi
    })),
    hasil_tes: h.hasil_tes
      .filter((t) => t.tes_skrining.level !== 1)
      .map((t) => ({
        tes: { id: t.tes_skrining.id, nama: t.tes_skrining.nama },
        selesai: t.selesai,
        metode_skoring: t.metode_skoring,
        total_skor: t.total_skor,
        skor_prorata: t.skor_prorata,
        rata_rata: angka(t.rata_rata),
        t_score: angka(t.t_score),
        kategori_hasil: t.kategori_hasil,
        deskripsi_hasil: t.deskripsi_hasil,
        rekomendasi_hasil: t.rekomendasi_hasil
      })),
    jawaban
  };
}
