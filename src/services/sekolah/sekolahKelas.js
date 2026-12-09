/**
 * Layanan Kelas untuk akun Sekolah.
 * Setiap query difilter sekolah_id dari token; kelas sekolah lain diperlakukan sebagai tidak ada (404).
 */

import AppError from "../../utils/appError.js";
import { kunciKelas } from "../../validators/sekolah/sekolahKelas.js";

const PESAN_DUPLIKAT = "Kelas dengan nama tersebut sudah ada pada tahun ajaran ini.";
const PESAN_ADA_SISWA = "Kelas masih memiliki siswa.";

/** Menghapus sekolah_id dari respon dan menambahkan jumlah_siswa. */
function formatKelas(k) {
  return {
    id: k.id,
    nama: k.nama,
    tingkat: k.tingkat,
    tahun_ajaran: k.tahun_ajaran,
    jumlah_siswa: k._count?.siswa ?? 0,
    created_at: k.created_at,
    updated_at: k.updated_at
  };
}

async function cariKelas(db, sekolahId, id) {
  const kelas = await db.kelas.findFirst({ where: { id, sekolah_id: sekolahId } });
  if (!kelas) throw AppError.notFound("Kelas tidak ditemukan.");
  return kelas;
}

/**
 * Menolak nama yang sama atau sangat mirip ("5A" vs "5 A") dengan kelas lain pada tahun ajaran yang sama.
 * shortcut: dicek di kode, DB hanya unik pada nama persis; dua permintaan bersamaan masih bisa membuat kelas kembar,
 * naikkan ke kolom nama_kunci + unique bila terjadi.
 * @param {object} db
 * @param {number} sekolahId
 * @param {string} nama
 * @param {string} tahun_ajaran
 * @param {number} [kecualiId] kelas yang sedang diubah
 */
async function tolakKelasMirip(db, sekolahId, nama, tahun_ajaran, kecualiId) {
  const where = { sekolah_id: sekolahId, tahun_ajaran };
  if (kecualiId !== undefined) where.NOT = { id: kecualiId };
  const kunci = kunciKelas(nama);
  const bentrok = (await db.kelas.findMany({ where, select: { id: true, nama: true } })).find(
    (k) => kunciKelas(k.nama) === kunci
  );
  if (bentrok) throw AppError.conflict(`Kelas ${bentrok.nama} sudah ada pada tahun ajaran ini.`);
}

/** Mengubah pelanggaran unique [sekolah_id, tahun_ajaran, nama] menjadi 409. */
function tanganiDuplikat(err) {
  if (err.code === "P2002") throw AppError.conflict(PESAN_DUPLIKAT);
  throw err;
}

/**
 * @param {object} db Prisma client / transaction
 * @param {number} sekolahId
 * @param {{ tahun_ajaran?: string, tingkat?: number, search?: string }} filter
 */
export async function getDaftarKelas(db, sekolahId, { tahun_ajaran, tingkat, search } = {}) {
  const where = { sekolah_id: sekolahId };
  if (tahun_ajaran !== undefined) where.tahun_ajaran = tahun_ajaran;
  if (tingkat !== undefined) where.tingkat = tingkat;
  if (search) {
    // Kotak cari Kelola Siswa: "nama siswa, NISN, atau kelas"; hasilnya tetap daftar kelas.
    where.OR = [
      { nama: { contains: search } },
      {
        siswa: {
          some: { sekolah_id: sekolahId, OR: [{ nama: { contains: search } }, { nisn: { contains: search } }] }
        }
      }
    ];
  }

  const items = await db.kelas.findMany({
    where,
    include: { _count: { select: { siswa: true } } },
    orderBy: [{ tingkat: "asc" }, { nama: "asc" }]
  });
  return items.map(formatKelas);
}

/**
 * Ringkasan Kelola Siswa untuk seluruh sekolah, tidak terpengaruh filter atau search.
 * Total kelas hanya kelas yang punya siswa (Figma: "Kelas dengan siswa terdaftar").
 * @param {object} db
 * @param {number} sekolahId
 * @returns {Promise<{ total_siswa: number, total_kelas: number }>}
 */
export async function getRingkasan(db, sekolahId) {
  const [total_siswa, total_kelas] = await Promise.all([
    db.siswa.count({ where: { sekolah_id: sekolahId } }),
    db.kelas.count({ where: { sekolah_id: sekolahId, siswa: { some: {} } } })
  ]);
  return { total_siswa, total_kelas };
}

/**
 * @param {object} db
 * @param {number} sekolahId
 * @param {{ nama: string, tingkat: number, tahun_ajaran: string }} data
 */
export async function tambahKelas(db, sekolahId, data) {
  await tolakKelasMirip(db, sekolahId, data.nama, data.tahun_ajaran);

  try {
    const baru = await db.kelas.create({ data: { sekolah_id: sekolahId, ...data } });
    return formatKelas(baru);
  } catch (err) {
    return tanganiDuplikat(err);
  }
}

/**
 * @param {object} db
 * @param {number} sekolahId
 * @param {number} id
 * @param {{ nama?: string, tingkat?: number, tahun_ajaran?: string }} data
 */
export async function updateKelas(db, sekolahId, id, data) {
  const lama = await cariKelas(db, sekolahId, id);

  const nama = data.nama ?? lama.nama;
  const tahun_ajaran = data.tahun_ajaran ?? lama.tahun_ajaran;
  if (nama !== lama.nama || tahun_ajaran !== lama.tahun_ajaran) {
    await tolakKelasMirip(db, sekolahId, nama, tahun_ajaran, id);
  }

  try {
    const baru = await db.kelas.update({
      where: { id },
      data,
      include: { _count: { select: { siswa: true } } }
    });
    return formatKelas(baru);
  } catch (err) {
    return tanganiDuplikat(err);
  }
}

/**
 * Menghapus kelas kosong. Kelas yang masih punya siswa ditolak 409.
 * @param {object} db
 * @param {number} sekolahId
 * @param {number} id
 */
export async function hapusKelas(db, sekolahId, id) {
  await cariKelas(db, sekolahId, id);

  if ((await db.siswa.count({ where: { kelas_id: id } })) > 0) {
    throw AppError.conflict(PESAN_ADA_SISWA);
  }

  try {
    await db.kelas.delete({ where: { id } });
  } catch (err) {
    // Siswa ditambahkan di antara count dan delete: FK Restrict menolak.
    if (err.code === "P2003") throw AppError.conflict(PESAN_ADA_SISWA);
    throw err;
  }
}
