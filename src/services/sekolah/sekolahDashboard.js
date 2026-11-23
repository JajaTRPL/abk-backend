/**
 * Layanan Dashboard untuk akun Sekolah: ringkasan angka dan sesi terbaru.
 */

import { whereStatusSesi } from "../../utils/statusSesi.js";
import { formatSesi, hitungPeserta } from "./sekolahSesi.js";

const JUMLAH_SESI_TERBARU = 5;

/**
 * @param {object} db Prisma client / transaction
 * @param {number} sekolahId
 * @param {Date} [sekarang]
 */
export async function getDashboard(db, sekolahId, sekarang = new Date()) {
  const [totalSesi, sesiAktif, totalSiswa, diskrining, terbaru] = await Promise.all([
    db.sesi_skrining.count({ where: { sekolah_id: sekolahId } }),
    db.sesi_skrining.count({ where: { sekolah_id: sekolahId, ...whereStatusSesi("aktif", sekarang) } }),
    db.siswa.count({ where: { sekolah_id: sekolahId } }),
    // Siswa unik yang pernah menyelesaikan skrining di sesi milik sekolah ini.
    db.hasil_skrining.findMany({
      where: { selesai: true, sesi_skrining: { sekolah_id: sekolahId } },
      select: { siswa_id: true },
      distinct: ["siswa_id"]
    }),
    db.sesi_skrining.findMany({
      where: { sekolah_id: sekolahId },
      orderBy: [{ waktu_mulai: "desc" }, { id: "desc" }],
      take: JUMLAH_SESI_TERBARU
    })
  ]);

  const jumlah = await hitungPeserta(db, terbaru.map((s) => s.id));

  return {
    total_sesi: totalSesi,
    sesi_aktif: sesiAktif,
    total_siswa: totalSiswa,
    siswa_diskrining: diskrining.length,
    sesi_terbaru: terbaru.map((s) => formatSesi(s, jumlah.get(s.id), sekarang))
  };
}
