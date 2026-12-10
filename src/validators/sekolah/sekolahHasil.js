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
 * Daftar id bilangan bulat positif, urutan dipertahankan, duplikat dibuang.
 * @returns {number[] | null} null bila ada nilai yang tidak valid
 */
function daftarId(nilai) {
  const id = nilai.map((x) => (typeof x === "number" || (typeof x === "string" && x.trim() !== "") ? Number(x) : NaN));
  if (id.some((x) => !Number.isInteger(x) || x < 1)) return null;
  return [...new Set(id)];
}

/**
 * Body ekspor hasil satu sesi. `hasil_ids` kosong atau tidak dikirim berarti semua hasil selesai.
 * @returns {{ hasil_ids?: number[] }}
 */
export function validasiBodyEksporHasil(body) {
  const nilai = body?.hasil_ids;
  if (nilai === undefined || nilai === null || (Array.isArray(nilai) && nilai.length === 0)) return { hasil_ids: undefined };
  const id = Array.isArray(nilai) ? daftarId(nilai) : null;
  if (!id) throw AppError.badRequest("Daftar hasil yang dipilih tidak valid.");
  return { hasil_ids: id };
}

/**
 * Body ekspor beberapa sesi: 1 sampai 10 sesi.
 * @returns {{ sesi_ids: number[] }}
 */
export function validasiBodyEksporSesi(body) {
  const PESAN = "Pilih 1 sampai 10 sesi untuk diekspor.";
  const nilai = body?.sesi_ids;
  if (!Array.isArray(nilai) || nilai.length === 0) throw AppError.badRequest(PESAN);
  const id = daftarId(nilai);
  if (!id) throw AppError.badRequest("Daftar sesi yang dipilih tidak valid.");
  if (id.length > 10) throw AppError.badRequest(PESAN);
  return { sesi_ids: id };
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
