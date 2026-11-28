/**
 * Layanan Dashboard untuk akun Sekolah: ringkasan angka dan sesi terbaru.
 */

import { getDaftarSesi } from "./sekolahSesi.js";

const JUMLAH_SESI_TERBARU = 5;

/**
 * @param {object} db Prisma client / transaction
 * @param {number} sekolahId
 */
export async function getDashboard(db, sekolahId) {
  const [totalSesi, sesiAktif, totalSiswa, diskrining, terbaru] = await Promise.all([
    db.sesi_skrining.count({ where: { sekolah_id: sekolahId } }),
    db.sesi_skrining.count({ where: { sekolah_id: sekolahId, status: "aktif" } }),
    db.siswa.count({ where: { sekolah_id: sekolahId } }),
    // Siswa unik yang pernah menyelesaikan skrining di sesi milik sekolah ini.
    db.hasil_skrining.findMany({
      where: { selesai: true, sesi_skrining: { sekolah_id: sekolahId } },
      select: { siswa_id: true },
      distinct: ["siswa_id"]
    }),
    getDaftarSesi(db, sekolahId, { page: 1, limit: JUMLAH_SESI_TERBARU })
  ]);

  return {
    total_sesi: totalSesi,
    sesi_aktif: sesiAktif,
    total_siswa: totalSiswa,
    siswa_diskrining: diskrining.length,
    sesi_terbaru: terbaru.items
  };
}
