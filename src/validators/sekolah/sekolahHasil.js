/**
 * Validator Masukan Rute Sekolah - Hasil Sesi Skrining.
 * Mengembalikan nilai yang sudah dirapikan untuk service.
 */

import AppError from "../../utils/appError.js";
import { kosong, validasiIdKelas } from "./sekolahKelas.js";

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
 * Validasi query daftar hasil. Paginasi yang salah kembali ke default; tahap, kelas_id, dan sort yang salah ditolak.
 * Query `status` lama diabaikan: daftar hanya berisi hasil yang sudah selesai.
 * @returns {{ page: number, limit: number, search?: string, tahap?: "level_1" | "level_1_dan_2",
 *   kelas_id?: number, sort: "asc" | "desc" }}
 */
export function validasiQueryDaftarHasil(query = {}) {
  let page = Number(query.page);
  if (!Number.isInteger(page) || page < 1) page = 1;

  let limit = Number(query.limit);
  if (!Number.isInteger(limit) || limit < 1) limit = 10;
  if (limit > 100) limit = 100;

  const search = typeof query.search === "string" && query.search.trim() !== "" ? query.search.trim() : undefined;

  const tahap = kosong(query.tahap) ? undefined : String(query.tahap).trim();
  if (tahap !== undefined && tahap !== "level_1" && tahap !== "level_1_dan_2") {
    throw AppError.badRequest("Tahap harus level_1 atau level_1_dan_2.");
  }

  const kelas_id = kosong(query.kelas_id) ? undefined : validasiIdKelas(query.kelas_id);

  const sort = kosong(query.sort) ? "asc" : String(query.sort).trim();
  if (sort !== "asc" && sort !== "desc") throw AppError.badRequest("Urutan harus asc atau desc.");

  return { page, limit, search, tahap, kelas_id, sort };
}
