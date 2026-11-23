/**
 * Validator Masukan Rute Sekolah - Hasil Skrining dan Tinjauan.
 * Mengembalikan nilai yang sudah dirapikan untuk service.
 */

import AppError from "../../utils/appError.js";
import { validasiIdKelas } from "./sekolahKelas.js";

export const STATUS_TINJAUAN = ["belum_ditinjau", "sudah_ditinjau", "dirujuk"];
const STATUS_HASIL = ["selesai", "sedang_berjalan"];
const TAHAP = ["level1", "level2"];
const MAKS_CATATAN = 2000;

const kosong = (nilai) => nilai === undefined || nilai === null || String(nilai).trim() === "";

function pilihan(nilai, daftar, label) {
  if (kosong(nilai)) return undefined;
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
 * Validasi query daftar hasil satu sesi.
 * @returns {{ page: number, limit: number, search?: string, kelas_id?: number, status?: string,
 *   terindikasi?: boolean, tinjauan?: string, tahap?: string }}
 */
export function validasiQueryDaftarHasil(query = {}) {
  let page = Number(query.page);
  if (!Number.isInteger(page) || page < 1) page = 1;

  let limit = Number(query.limit);
  if (!Number.isInteger(limit) || limit < 1) limit = 10;
  if (limit > 100) limit = 100;

  const search = typeof query.search === "string" && query.search.trim() !== "" ? query.search.trim() : undefined;
  const kelas_id = kosong(query.kelas_id) ? undefined : validasiIdKelas(query.kelas_id);

  let terindikasi;
  if (!kosong(query.terindikasi)) {
    const t = String(query.terindikasi).trim().toLowerCase();
    if (t !== "true" && t !== "false") throw AppError.badRequest("Filter terindikasi harus true atau false.");
    terindikasi = t === "true";
  }

  return {
    page,
    limit,
    search,
    kelas_id,
    status: pilihan(query.status, STATUS_HASIL, "Status hasil"),
    terindikasi,
    tinjauan: pilihan(query.tinjauan, STATUS_TINJAUAN, "Status tinjauan"),
    tahap: pilihan(query.tahap, TAHAP, "Tahap skrining")
  };
}

/**
 * Validasi body tinjauan. `catatan` boleh kosong (disimpan null).
 * @returns {{ status: string, catatan: string | null }}
 */
export function validasiTinjauan(body) {
  const data = body ?? {};
  const status = pilihan(data.status, STATUS_TINJAUAN, "Status tinjauan");
  if (!status) throw AppError.badRequest("Status tinjauan wajib diisi.");

  let catatan = null;
  if (!kosong(data.catatan)) {
    if (typeof data.catatan !== "string") throw AppError.badRequest("Catatan tinjauan harus berupa teks.");
    catatan = data.catatan.trim();
    if (catatan.length > MAKS_CATATAN) {
      throw AppError.badRequest(`Catatan tinjauan maksimal ${MAKS_CATATAN} karakter.`);
    }
  }
  return { status, catatan };
}
