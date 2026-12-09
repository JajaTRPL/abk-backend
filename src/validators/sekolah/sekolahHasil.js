/**
 * Validator Masukan Rute Sekolah - Hasil Sesi Skrining.
 * Mengembalikan nilai yang sudah dirapikan untuk service.
 */

import AppError from "../../utils/appError.js";
import { validasiIdKelas } from "./sekolahKelas.js";

const TAHAP = ["level1", "level2"];

const kosongNilai = (nilai) => nilai === undefined || nilai === null || String(nilai).trim() === "";

function pilihan(nilai, daftar, label) {
  if (kosongNilai(nilai)) return undefined;
  const bersih = String(nilai).trim().toLowerCase();
  if (!daftar.includes(bersih)) throw AppError.badRequest(`${label} harus salah satu dari: ${daftar.join(", ")}.`);
  return bersih;
}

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
 * Filter kelas_id, terindikasi, dan tahap adalah tambahan di luar rancangan Fagan.
 * @returns {{ page: number, limit: number, search?: string, status?: "selesai" | "belum_selesai",
 *   kelas_id?: number, terindikasi?: boolean, tahap?: string }}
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

  const kelas_id = kosongNilai(query.kelas_id) ? undefined : validasiIdKelas(query.kelas_id);

  let terindikasi;
  if (!kosongNilai(query.terindikasi)) {
    const t = String(query.terindikasi).trim().toLowerCase();
    if (t !== "true" && t !== "false") throw AppError.badRequest("Filter terindikasi harus true atau false.");
    terindikasi = t === "true";
  }

  const result = { page, limit, search, status };
  // Kunci tambahan hanya disertakan bila diisi, agar hasil tetap sama dengan rancangan Fagan.
  if (kelas_id !== undefined) result.kelas_id = kelas_id;
  if (terindikasi !== undefined) result.terindikasi = terindikasi;
  const tahap = pilihan(query.tahap, TAHAP, "Tahap skrining");
  if (tahap) result.tahap = tahap;
  return result;
}
