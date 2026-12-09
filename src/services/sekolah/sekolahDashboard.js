/**
 * Layanan Dashboard untuk akun Sekolah.
 * Angka dihitung saat diminta; semuanya dibatasi sekolah_id dari token.
 */

import { getDaftarSesi } from "./sekolahSesi.js";

/**
 * @param {object} db Prisma client / transaction
 * @param {number} sekolahId
 * @returns {Promise<{ total_sesi: number, sesi_aktif: number, siswa_diskrining: number, sesi_terbaru: Array<object> }>}
 */
export async function getDashboard(db, sekolahId) {
  const [total_sesi, sesi_aktif, siswa_diskrining, terbaru] = await Promise.all([
    db.sesi_skrining.count({ where: { sekolah_id: sekolahId } }),
    db.sesi_skrining.count({ where: { sekolah_id: sekolahId, status: "aktif" } }),
    // Siswa berbeda yang sudah menyelesaikan skrining di sesi mana pun milik sekolah ini.
    db.siswa.count({ where: { hasil_skrining: { some: { selesai: true, sesi_skrining: { sekolah_id: sekolahId } } } } }),
    getDaftarSesi(db, sekolahId, { page: 1, limit: 5, sort: "desc" })
  ]);

  return { total_sesi, sesi_aktif, siswa_diskrining, sesi_terbaru: terbaru.items };
}
