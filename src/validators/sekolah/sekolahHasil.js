/**
 * Validator Masukan Rute Sekolah - Hasil Sesi Skrining.
 * Mengembalikan nilai yang sudah dirapikan untuk service.
 */

import AppError from "../../utils/appError.js";

/**
 * Validasi parameter URL :id hasil skrining.
 * @returns {number}
 */
export function validasiIdHasil(nilai) {
  const angka = Number(nilai);
  if (!Number.isInteger(angka) || angka < 1) {
    throw AppError.badRequest("ID hasil skrining tidak valid.");
  }
  return angka;
}

/**
 * Validasi query daftar hasil. Paginasi yang salah kembali ke default, status yang salah ditolak.
 * @returns {{ page: number, limit: number, search?: string, status?: "selesai" | "belum_selesai" }}
 */
export function validasiQueryDaftarHasil(query = {}) {
  let page = Number(query.page);
  if (!Number.isInteger(page) || page < 1) page = 1;

  let limit = Number(query.limit);
  if (!Number.isInteger(limit) || limit < 1) limit = 10;
  if (limit > 100) limit = 100;

  const search = typeof query.search === "string" && query.search.trim() !== "" ? query.search.trim() : undefined;

  const kosong = query.status === undefined || String(query.status).trim() === "";
  const status = kosong ? undefined : String(query.status).trim();
  if (status !== undefined && status !== "selesai" && status !== "belum_selesai") {
    throw AppError.badRequest("Status hasil harus selesai atau belum_selesai.");
  }

  return { page, limit, search, status };
}
