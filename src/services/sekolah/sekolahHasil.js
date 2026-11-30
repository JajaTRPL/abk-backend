/**
 * Layanan Hasil Sesi Skrining untuk akun Sekolah.
 * Hasil dibatasi lewat sesi_skrining.sekolah_id; milik sekolah lain diperlakukan sebagai tidak ada (404).
 */

import AppError from "../../utils/appError.js";

const statusHasil = (selesai) => (selesai ? "selesai" : "belum_selesai");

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
 * @param {{ page: number, limit: number, search?: string, status?: "selesai" | "belum_selesai" }} params
 */
export async function getDaftarHasil(db, sekolahId, sesiId, { page = 1, limit = 10, search, status }) {
  const sesi = await db.sesi_skrining.findFirst({
    where: { id: sesiId, sekolah_id: sekolahId },
    select: { id: true, nama: true, kode: true, status: true }
  });
  if (!sesi) throw AppError.notFound("Sesi skrining tidak ditemukan.");

  const where = { sesi_skrining_id: sesiId };
  if (status) where.selesai = status === "selesai";
  if (search) where.siswa = { nama: { contains: search } };

  const [jumlah_peserta, total, items] = await Promise.all([
    db.hasil_skrining.count({ where: { sesi_skrining_id: sesiId } }),
    db.hasil_skrining.count({ where }),
    db.hasil_skrining.findMany({
      where,
      select: { id: true, selesai: true, siswa: { select: { nama: true, kelas: { select: { nama: true } } } } },
      orderBy: [{ created_at: "desc" }, { id: "desc" }],
      skip: (page - 1) * limit,
      take: limit
    })
  ]);

  return {
    sesi: { ...sesi, jumlah_peserta },
    items: items.map((h) => ({
      id: h.id,
      // Kelas saat ini, bukan kelas saat skrining; skema belum menyimpannya (Q21).
      siswa: { nama: h.siswa.nama, kelas: h.siswa.kelas.nama },
      status: statusHasil(h.selesai)
    })),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 }
  };
}

const TES = { select: { id: true, nama: true, level: true } };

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
      sesi_skrining: { select: { id: true, nama: true } },
      hasil_kategori: {
        include: { kategori_asesmen: { select: { id: true, nama: true } } },
        orderBy: { kategori_asesmen: { urutan: "asc" } }
      },
      hasil_tes: { include: { tes_skrining: TES }, orderBy: { id: "asc" } },
      jawaban_siswa: {
        include: {
          pertanyaan: { select: { nomor_urut: true, teks: true, tes_skrining: TES } },
          opsi_jawaban: { select: { label: true, teks: true, skor: true } }
        }
      }
    }
  });
  if (!h) throw AppError.notFound("Hasil skrining tidak ditemukan.");

  const jawaban = h.jawaban_siswa
    .map((j) => ({ tes: j.pertanyaan.tes_skrining, nomor_urut: j.pertanyaan.nomor_urut, teks: j.pertanyaan.teks, opsi: j.opsi_jawaban }))
    .sort((a, b) => a.tes.level - b.tes.level || a.tes.id - b.tes.id || a.nomor_urut - b.nomor_urut);

  return {
    id: h.id,
    // Kelas saat ini, bukan kelas saat skrining; skema belum menyimpannya (Q21).
    siswa: { nama: h.siswa.nama, nisn: h.siswa.nisn, kelas: h.siswa.kelas.nama },
    sesi: h.sesi_skrining,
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
    hasil_kategori: h.hasil_kategori.map((k) => ({
      kategori: k.kategori_asesmen,
      skor_tertinggi: k.skor_tertinggi,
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
        total_skor: t.total_skor,
        kategori_hasil: t.kategori_hasil,
        deskripsi_hasil: t.deskripsi_hasil,
        rekomendasi_hasil: t.rekomendasi_hasil
      })),
    jawaban
  };
}
