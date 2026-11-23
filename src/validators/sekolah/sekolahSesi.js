/**
 * Validator Masukan Rute Sekolah - Sesi Skrining.
 * Mengembalikan nilai yang sudah dirapikan untuk service.
 */

import AppError from "../../utils/appError.js";
import { STATUS_SESI } from "../../utils/statusSesi.js";

// ISO 8601 dengan zona waktu eksplisit (Z atau ±hh:mm), contoh 2026-12-01T07:00:00+07:00.
const POLA_WAKTU = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;
const POLA_TANGGAL = /^(\d{4})-(\d{2})-(\d{2})$/;

/** @returns {string} */
function parseNama(nilai) {
  if (typeof nilai !== "string" || nilai.trim() === "") {
    throw AppError.badRequest("Nama sesi wajib diisi.");
  }
  const nama = nilai.trim();
  if (nama.length < 3) throw AppError.badRequest("Nama sesi minimal 3 karakter.");
  if (nama.length > 150) throw AppError.badRequest("Nama sesi maksimal 150 karakter.");
  return nama;
}

/**
 * @param {*} nilai
 * @param {string} label "Waktu mulai" / "Waktu selesai"
 * @returns {Date}
 */
function parseWaktu(nilai, label) {
  const teks = typeof nilai === "string" ? nilai.trim() : "";
  const waktu = POLA_WAKTU.test(teks) ? new Date(teks) : null;
  if (!waktu || Number.isNaN(waktu.getTime())) {
    throw AppError.badRequest(
      `${label} harus berformat ISO 8601 dengan zona waktu, contoh 2026-12-01T07:00:00+07:00.`
    );
  }
  return waktu;
}

/**
 * Aturan bersama untuk jendela waktu sesi.
 * @param {Date} mulai
 * @param {Date} selesai
 * @param {Date} sekarang
 */
export function periksaJendelaWaktu(mulai, selesai, sekarang) {
  if (selesai.getTime() <= mulai.getTime()) {
    throw AppError.badRequest("Waktu selesai harus setelah waktu mulai.");
  }
  if (selesai.getTime() <= sekarang.getTime()) {
    throw AppError.badRequest("Waktu selesai harus di masa depan.");
  }
}

/**
 * Validasi parameter URL :id sesi.
 * @returns {number}
 */
export function validasiIdSesi(nilai) {
  const angka = Number(nilai);
  if (!Number.isInteger(angka) || angka < 1) {
    throw AppError.badRequest("ID sesi tidak valid.");
  }
  return angka;
}

/**
 * Validasi query daftar sesi. Paginasi yang salah kembali ke default, filter yang salah ditolak.
 * `tanggal` (YYYY-MM-DD) mencocokkan sesi yang dimulai pada tanggal itu menurut WIB.
 * @returns {{ page: number, limit: number, status?: string, search?: string, tanggal?: string }}
 */
export function validasiQueryDaftarSesi(query = {}) {
  let page = Number(query.page);
  if (!Number.isInteger(page) || page < 1) page = 1;

  let limit = Number(query.limit);
  if (!Number.isInteger(limit) || limit < 1) limit = 10;
  if (limit > 100) limit = 100;

  let status;
  if (typeof query.status === "string" && query.status.trim() !== "") {
    status = query.status.trim().toLowerCase();
    if (!STATUS_SESI.includes(status)) {
      throw AppError.badRequest(`Status sesi harus salah satu dari: ${STATUS_SESI.join(", ")}.`);
    }
  }

  const search = typeof query.search === "string" && query.search.trim() !== "" ? query.search.trim() : undefined;

  let tanggal;
  if (typeof query.tanggal === "string" && query.tanggal.trim() !== "") {
    const cocok = POLA_TANGGAL.exec(query.tanggal.trim());
    const tgl = cocok ? new Date(Date.UTC(Number(cocok[1]), Number(cocok[2]) - 1, Number(cocok[3]))) : null;
    if (!tgl || tgl.toISOString().slice(0, 10) !== cocok[0]) {
      throw AppError.badRequest("Tanggal harus berformat YYYY-MM-DD.");
    }
    tanggal = cocok[0];
  }

  return { page, limit, status, search, tanggal };
}

/**
 * Validasi body buat sesi. Semua field wajib.
 * Waktu mulai di masa lalu diperbolehkan: sesi langsung terbuka.
 * @param {object} body
 * @param {Date} [sekarang] Disuntikkan oleh test.
 * @returns {{ nama: string, waktu_mulai: Date, waktu_selesai: Date }}
 */
export function validasiTambahSesi(body, sekarang = new Date()) {
  const data = body ?? {};
  const hasil = {
    nama: parseNama(data.nama),
    waktu_mulai: parseWaktu(data.waktu_mulai, "Waktu mulai"),
    waktu_selesai: parseWaktu(data.waktu_selesai, "Waktu selesai")
  };
  periksaJendelaWaktu(hasil.waktu_mulai, hasil.waktu_selesai, sekarang);
  return hasil;
}

/**
 * Validasi body ubah sesi. Hanya format yang diperiksa di sini; aturan fase sesi ada di service
 * karena butuh data sesi yang tersimpan.
 * @returns {{ nama?: string, waktu_mulai?: Date, waktu_selesai?: Date }}
 */
export function validasiUpdateSesi(body) {
  const data = body ?? {};
  const hasil = {};
  if (data.nama !== undefined) hasil.nama = parseNama(data.nama);
  if (data.waktu_mulai !== undefined) hasil.waktu_mulai = parseWaktu(data.waktu_mulai, "Waktu mulai");
  if (data.waktu_selesai !== undefined) hasil.waktu_selesai = parseWaktu(data.waktu_selesai, "Waktu selesai");
  if (Object.keys(hasil).length === 0) {
    throw AppError.badRequest("Tidak ada data sesi yang diubah.");
  }
  return hasil;
}
