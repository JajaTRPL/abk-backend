/**
 * Status sesi skrining dihitung dari jendela waktu, tidak pernah disimpan,
 * sehingga tidak bisa berbeda dengan jam (spec 2026-11-22-sekolah-api-design.md).
 *
 * | Kondisi                            | Status   |
 * |------------------------------------|----------|
 * | sekarang < waktu_mulai             | menunggu |
 * | waktu_mulai <= sekarang < selesai  | aktif    |
 * | sekarang >= waktu_selesai          | selesai  |
 */

export const STATUS_SESI = ["menunggu", "aktif", "selesai"];

/**
 * @param {{ waktu_mulai: Date, waktu_selesai: Date }} sesi
 * @param {Date} [sekarang]
 * @returns {"menunggu" | "aktif" | "selesai"}
 */
export function hitungStatusSesi(sesi, sekarang = new Date()) {
  const t = sekarang.getTime();
  if (t < new Date(sesi.waktu_mulai).getTime()) return "menunggu";
  if (t < new Date(sesi.waktu_selesai).getTime()) return "aktif";
  return "selesai";
}

/**
 * Filter Prisma untuk sesi dengan status tertentu pada saat `sekarang`.
 * @param {"menunggu" | "aktif" | "selesai"} status
 * @param {Date} [sekarang]
 * @returns {object}
 */
export function whereStatusSesi(status, sekarang = new Date()) {
  if (status === "menunggu") return { waktu_mulai: { gt: sekarang } };
  if (status === "aktif") return { waktu_mulai: { lte: sekarang }, waktu_selesai: { gt: sekarang } };
  return { waktu_selesai: { lte: sekarang } };
}
