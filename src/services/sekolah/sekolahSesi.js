/**
 * Layanan Sesi Skrining untuk akun Sekolah.
 * Setiap query difilter sekolah_id dari token; sesi sekolah lain diperlakukan sebagai tidak ada (404).
 *
 * Status sesi dihitung dari jendela waktu (utils/statusSesi.js), tidak disimpan.
 */

import { randomInt } from "node:crypto";
import AppError from "../../utils/appError.js";
import { hitungStatusSesi, whereStatusSesi } from "../../utils/statusSesi.js";
import { periksaJendelaWaktu } from "../../validators/sekolah/sekolahSesi.js";

// Tanpa karakter yang mudah tertukar (0/O, 1/I/L). 31^6 ≈ 887 juta kode.
const KARAKTER_KODE = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const PANJANG_KODE = 6;
const MAKS_PERCOBAAN_KODE = 5;
const WIB_MS = 7 * 60 * 60 * 1000;
const HARI_MS = 24 * 60 * 60 * 1000;

/**
 * @param {(max: number) => number} [acak] Disuntikkan oleh test.
 * @returns {string}
 */
export function buatKodeSesi(acak = randomInt) {
  let kode = "";
  for (let i = 0; i < PANJANG_KODE; i++) kode += KARAKTER_KODE[acak(KARAKTER_KODE.length)];
  return kode;
}

/**
 * Jumlah peserta dan peserta selesai per sesi, dalam satu query.
 * @param {object} db
 * @param {number[]} idSesi
 * @returns {Promise<Map<number, { peserta: number, selesai: number }>>}
 */
export async function hitungPeserta(db, idSesi) {
  const peta = new Map(idSesi.map((id) => [id, { peserta: 0, selesai: 0 }]));
  if (idSesi.length === 0) return peta;

  const kelompok = await db.hasil_skrining.groupBy({
    by: ["sesi_skrining_id", "selesai"],
    where: { sesi_skrining_id: { in: idSesi } },
    _count: { _all: true }
  });

  for (const k of kelompok) {
    const jumlah = peta.get(k.sesi_skrining_id);
    if (!jumlah) continue;
    jumlah.peserta += k._count._all;
    if (k.selesai) jumlah.selesai += k._count._all;
  }
  return peta;
}

/**
 * @param {object} s Baris sesi_skrining
 * @param {{ peserta: number, selesai: number }} jumlah
 * @param {Date} sekarang
 */
export function formatSesi(s, jumlah, sekarang) {
  return {
    id: s.id,
    nama: s.nama,
    kode: s.kode,
    waktu_mulai: s.waktu_mulai,
    waktu_selesai: s.waktu_selesai,
    status: hitungStatusSesi(s, sekarang),
    jumlah_peserta: jumlah.peserta,
    jumlah_selesai: jumlah.selesai,
    created_at: s.created_at,
    updated_at: s.updated_at
  };
}

async function cariSesi(db, sekolahId, id) {
  const sesi = await db.sesi_skrining.findFirst({ where: { id, sekolah_id: sekolahId } });
  if (!sesi) throw AppError.notFound("Sesi tidak ditemukan.");
  return sesi;
}

/** Rentang UTC untuk satu tanggal kalender WIB. */
function rentangTanggalWib(tanggal) {
  const awal = new Date(new Date(`${tanggal}T00:00:00Z`).getTime() - WIB_MS);
  return { gte: awal, lt: new Date(awal.getTime() + HARI_MS) };
}

/**
 * @param {object} db Prisma client / transaction
 * @param {number} sekolahId
 * @param {{ page: number, limit: number, status?: string, search?: string, tanggal?: string }} params
 * @param {Date} [sekarang]
 */
export async function getDaftarSesi(db, sekolahId, { page = 1, limit = 10, status, search, tanggal } = {}, sekarang = new Date()) {
  const and = [];
  if (status) and.push(whereStatusSesi(status, sekarang));
  if (search) and.push({ OR: [{ nama: { contains: search } }, { kode: { contains: search } }] });
  if (tanggal) and.push({ waktu_mulai: rentangTanggalWib(tanggal) });
  const where = { sekolah_id: sekolahId, ...(and.length > 0 ? { AND: and } : {}) };

  const total = await db.sesi_skrining.count({ where });
  const items = await db.sesi_skrining.findMany({
    where,
    orderBy: [{ waktu_mulai: "desc" }, { id: "desc" }],
    skip: (page - 1) * limit,
    take: limit
  });
  const jumlah = await hitungPeserta(db, items.map((s) => s.id));

  return {
    items: items.map((s) => formatSesi(s, jumlah.get(s.id), sekarang)),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 }
  };
}

/**
 * Detail sesi beserta ringkasan peserta untuk layar pantau dan hasil.
 * @param {object} db
 * @param {number} sekolahId
 * @param {number} id
 * @param {Date} [sekarang]
 */
export async function getDetailSesi(db, sekolahId, id, sekarang = new Date()) {
  const sesi = await cariSesi(db, sekolahId, id);
  const jumlah = (await hitungPeserta(db, [id])).get(id);

  const [level1Selesai, lanjutLevel2] = await Promise.all([
    db.hasil_skrining.count({ where: { sesi_skrining_id: id, hasil_kategori: { some: {} } } }),
    db.hasil_skrining.count({
      where: { sesi_skrining_id: id, hasil_tes: { some: { tes_skrining: { level: 2 } } } }
    })
  ]);

  return {
    ...formatSesi(sesi, jumlah, sekarang),
    jumlah_belum_selesai: jumlah.peserta - jumlah.selesai,
    jumlah_level1_selesai: level1Selesai,
    jumlah_lanjut_level2: lanjutLevel2
  };
}

/**
 * Membuat sesi dengan kode acak; kode bentrok (P2002) dicoba ulang sampai 5 kali.
 * @param {object} db
 * @param {number} sekolahId
 * @param {{ nama: string, waktu_mulai: Date, waktu_selesai: Date }} data
 * @param {{ acak?: (max: number) => number, sekarang?: Date }} [opsi]
 */
export async function tambahSesi(db, sekolahId, data, { acak = randomInt, sekarang = new Date() } = {}) {
  for (let percobaan = 1; ; percobaan++) {
    try {
      const baru = await db.sesi_skrining.create({
        data: { ...data, sekolah_id: sekolahId, kode: buatKodeSesi(acak) }
      });
      return formatSesi(baru, { peserta: 0, selesai: 0 }, sekarang);
    } catch (err) {
      if (err.code !== "P2002" || percobaan >= MAKS_PERCOBAAN_KODE) throw err;
    }
  }
}

/**
 * Aturan ubah: saat `menunggu` nama dan waktu boleh diubah; setelah dimulai hanya nama.
 * Menutup sesi lebih awal lewat tutupSesi, bukan lewat ubah waktu.
 * @param {object} db
 * @param {number} sekolahId
 * @param {number} id
 * @param {{ nama?: string, waktu_mulai?: Date, waktu_selesai?: Date }} data
 * @param {Date} [sekarang]
 */
export async function updateSesi(db, sekolahId, id, data, sekarang = new Date()) {
  const lama = await cariSesi(db, sekolahId, id);
  const ubahWaktu = data.waktu_mulai !== undefined || data.waktu_selesai !== undefined;

  if (ubahWaktu) {
    if (hitungStatusSesi(lama, sekarang) !== "menunggu") {
      throw AppError.conflict("Waktu sesi tidak dapat diubah setelah sesi dimulai.");
    }
    periksaJendelaWaktu(data.waktu_mulai ?? lama.waktu_mulai, data.waktu_selesai ?? lama.waktu_selesai, sekarang);
  }

  const baru = await db.sesi_skrining.update({ where: { id }, data });
  const jumlah = (await hitungPeserta(db, [id])).get(id);
  return formatSesi(baru, jumlah, sekarang);
}

/**
 * Menutup sesi yang sedang aktif dengan mengisi waktu_selesai = sekarang. Tidak bisa dibuka lagi.
 * Orang tua yang sudah memulai tetap bisa menyelesaikan pengisian lewat tokennya.
 * @param {object} db
 * @param {number} sekolahId
 * @param {number} id
 * @param {Date} [sekarang]
 */
export async function tutupSesi(db, sekolahId, id, sekarang = new Date()) {
  const lama = await cariSesi(db, sekolahId, id);
  if (hitungStatusSesi(lama, sekarang) !== "aktif") {
    throw AppError.conflict("Hanya sesi yang sedang berjalan yang dapat ditutup.");
  }

  const baru = await db.sesi_skrining.update({ where: { id }, data: { waktu_selesai: sekarang } });
  const jumlah = (await hitungPeserta(db, [id])).get(id);
  return formatSesi(baru, jumlah, sekarang);
}

/**
 * Menghapus sesi tanpa peserta.
 * @param {object} db
 * @param {number} sekolahId
 * @param {number} id
 */
export async function hapusSesi(db, sekolahId, id) {
  await cariSesi(db, sekolahId, id);

  const PESAN = "Sesi sudah memiliki peserta dan tidak dapat dihapus.";
  if ((await db.hasil_skrining.count({ where: { sesi_skrining_id: id } })) > 0) {
    throw AppError.conflict(PESAN);
  }

  try {
    await db.sesi_skrining.delete({ where: { id } });
  } catch (err) {
    // Orang tua memulai skrining di antara count dan delete: FK Restrict menolak.
    if (err.code === "P2003") throw AppError.conflict(PESAN);
    throw err;
  }
}
