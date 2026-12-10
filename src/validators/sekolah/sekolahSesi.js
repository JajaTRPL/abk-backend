/**
 * Validator Masukan Rute Sekolah - Sesi Skrining.
 * Mengembalikan nilai yang sudah dirapikan untuk service.
 */

import AppError from "../../utils/appError.js";
import { kosong } from "./sekolahKelas.js";
import { parseTanggal } from "./sekolahSiswa.js";

/** @returns {string} */
function parseNama(nilai) {
  if (typeof nilai !== "string" || nilai.trim() === "") {
    throw AppError.badRequest("Nama sesi skrining wajib diisi.");
  }
  const nama = nilai.trim();
  if (nama.length < 3) throw AppError.badRequest("Nama sesi skrining minimal 3 karakter.");
  if (nama.length > 150) throw AppError.badRequest("Nama sesi skrining maksimal 150 karakter.");
  return nama;
}

/**
 * Validasi parameter URL :id sesi.
 * @returns {number}
 */
export function validasiIdSesi(nilai) {
  const angka = Number(nilai);
  if (!Number.isInteger(angka) || angka < 1) {
    throw AppError.badRequest("ID sesi skrining tidak valid.");
  }
  return angka;
}

const PESAN_TANGGAL = "Tanggal harus berformat YYYY-MM-DD dan merupakan tanggal yang valid.";

/** Tanggal query; kosong menjadi undefined. @returns {Date | undefined} */
const parseTanggalQuery = (nilai) => (kosong(nilai) ? undefined : parseTanggal(String(nilai), PESAN_TANGGAL));

/**
 * Validasi query daftar sesi. Paginasi yang salah kembali ke default; status, tanggal, dan sort yang salah ditolak.
 * @returns {{ page: number, limit: number, status?: "aktif" | "selesai", search?: string,
 *   tanggal_dari?: Date, tanggal_sampai?: Date, sort: "asc" | "desc" }}
 */
export function validasiQueryDaftarSesi(query = {}) {
  let page = Number(query.page);
  if (!Number.isInteger(page) || page < 1) page = 1;

  let limit = Number(query.limit);
  if (!Number.isInteger(limit) || limit < 1) limit = 10;
  if (limit > 100) limit = 100;

  const status = kosong(query.status) ? undefined : String(query.status).trim();
  if (status !== undefined && status !== "aktif" && status !== "selesai") {
    throw AppError.badRequest("Status sesi harus aktif atau selesai.");
  }

  const search = typeof query.search === "string" && query.search.trim() !== "" ? query.search.trim() : undefined;

  const tanggal_dari = parseTanggalQuery(query.tanggal_dari);
  const tanggal_sampai = parseTanggalQuery(query.tanggal_sampai);
  if (tanggal_dari && tanggal_sampai && tanggal_dari > tanggal_sampai) {
    throw AppError.badRequest("Tanggal awal tidak boleh setelah tanggal akhir.");
  }

  const sort = kosong(query.sort) ? "desc" : String(query.sort).trim();
  if (sort !== "asc" && sort !== "desc") throw AppError.badRequest("Urutan harus asc atau desc.");

  return { page, limit, status, search, tanggal_dari, tanggal_sampai, sort };
}

/**
 * Validasi body buat sesi.
 * @returns {{ nama: string, tes_skrining_id: number }}
 */
export function validasiTambahSesi(body) {
  const data = body ?? {};
  const tes_skrining_id = Number(data.tes_skrining_id);
  if (!Number.isInteger(tes_skrining_id) || tes_skrining_id < 1) {
    throw AppError.badRequest("Tes skrining wajib dipilih.");
  }
  return { nama: parseNama(data.nama), tes_skrining_id };
}

/**
 * Validasi body ubah sesi. Hanya nama yang boleh berubah; tes dan status ditolak, bukan diabaikan.
 * @returns {{ nama: string }}
 */
export function validasiUpdateSesi(body) {
  const data = body ?? {};
  const lain = Object.keys(data).filter((k) => k !== "nama");
  if (lain.length > 0) {
    throw AppError.badRequest(`Field ${lain.join(", ")} tidak dapat diubah. Hanya nama sesi yang dapat diubah.`);
  }
  return { nama: parseNama(data.nama) };
}
