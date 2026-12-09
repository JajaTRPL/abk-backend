/**
 * Validator Masukan Rute Sekolah - Kelas.
 * Mengembalikan nilai yang sudah dirapikan untuk service.
 */

import AppError from "../../utils/appError.js";

const PESAN_TINGKAT = "Tingkat kelas harus bilangan bulat 1 sampai 6.";
const PESAN_TAHUN_AJARAN = "Tahun ajaran harus berformat YYYY/YYYY dengan tahun berurutan, contoh 2026/2027.";

/** @returns {string} */
function parseNama(nilai) {
  if (typeof nilai !== "string" || nilai.trim() === "") {
    throw AppError.badRequest("Nama kelas wajib diisi.");
  }
  const nama = nilai.trim();
  if (nama.length > 20) {
    throw AppError.badRequest("Nama kelas maksimal 20 karakter.");
  }
  return nama;
}

/** Tingkat SD saja (D2). @returns {number} */
function parseTingkat(nilai) {
  const angka = typeof nilai === "number" || (typeof nilai === "string" && nilai.trim() !== "") ? Number(nilai) : NaN;
  if (!Number.isInteger(angka) || angka < 1 || angka > 6) {
    throw AppError.badRequest(PESAN_TINGKAT);
  }
  return angka;
}

/** Dipakai juga impor siswa. @returns {string} */
export function parseTahunAjaran(nilai) {
  const cocok = typeof nilai === "string" ? /^(\d{4})\/(\d{4})$/.exec(nilai.trim()) : null;
  if (!cocok || Number(cocok[2]) !== Number(cocok[1]) + 1) {
    throw AppError.badRequest(PESAN_TAHUN_AJARAN);
  }
  return cocok[0];
}

/** Field tidak dikirim, null, atau string kosong. Dipakai juga validator sesi dan hasil. */
export const kosong = (nilai) => nilai === undefined || nilai === null || String(nilai).trim() === "";

const WIB_MS = 7 * 60 * 60 * 1000;

/**
 * Kunci pembanding nama kelas: "Kelas 5 a", "5-A", dan "5.A" semuanya "5A". Dipakai form kelas dan impor.
 * @param {string} nama
 * @returns {string}
 */
export function kunciKelas(nama) {
  return nama
    .trim()
    .replace(/^kelas\s+/i, "")
    .replace(/[\s.-]/g, "")
    .toUpperCase();
}

/**
 * Tingkat dari bilangan pertama pada nama kelas ("6B" → 6, "Kelas 5A" → 5). Dipakai juga oleh impor.
 * @param {string} nama
 * @returns {number}
 */
export function tingkatDariNama(nama) {
  const angka = /\d+/.exec(nama);
  if (!angka) {
    throw AppError.badRequest(
      `Nama kelas "${nama}" tidak diawali angka tingkat. Awali dengan angka 1–6, contoh: 5A atau 6B.`
    );
  }
  const tingkat = Number(angka[0]);
  if (tingkat < 1 || tingkat > 6) {
    throw AppError.badRequest(`Tingkat ${tingkat} pada kelas "${nama}" di luar jenjang SD. Gunakan angka 1–6.`);
  }
  return tingkat;
}

/**
 * Tahun ajaran yang sedang berjalan menurut tanggal WIB; berganti setiap 1 Juli.
 * @param {Date} sekarang
 * @returns {string} contoh "2026/2027"
 */
export function tahunAjaranBerjalan(sekarang) {
  const wib = new Date(sekarang.getTime() + WIB_MS);
  const tahun = wib.getUTCFullYear();
  const awal = wib.getUTCMonth() >= 6 ? tahun : tahun - 1;
  return `${awal}/${awal + 1}`;
}

/**
 * Validasi parameter URL :id kelas.
 * @returns {number}
 */
export function validasiIdKelas(nilai) {
  const angka = Number(nilai);
  if (!Number.isInteger(angka) || angka < 1) {
    throw AppError.badRequest("ID kelas tidak valid.");
  }
  return angka;
}

/**
 * Validasi query daftar kelas. Filter kosong diabaikan, filter salah ditolak.
 * @returns {{ tahun_ajaran?: string, tingkat?: number, search?: string }}
 */
export function validasiQueryDaftarKelas(query = {}) {
  return {
    tahun_ajaran: kosong(query.tahun_ajaran) ? undefined : parseTahunAjaran(query.tahun_ajaran),
    tingkat: kosong(query.tingkat) ? undefined : parseTingkat(query.tingkat),
    search: typeof query.search === "string" && query.search.trim() !== "" ? query.search.trim() : undefined
  };
}

/**
 * Validasi body tambah kelas. Hanya nama yang wajib (form "Tambah Kelas Baru" hanya mengirim nama):
 * tingkat kosong diambil dari nama, tahun ajaran kosong memakai tahun ajaran berjalan.
 * @param {object} body
 * @param {Date} [sekarang] Disuntikkan oleh test.
 * @returns {{ nama: string, tingkat: number, tahun_ajaran: string }}
 */
export function validasiTambahKelas(body, sekarang = new Date()) {
  const data = body ?? {};
  const nama = parseNama(data.nama);
  return {
    nama,
    tingkat: kosong(data.tingkat) ? tingkatDariNama(nama) : parseTingkat(data.tingkat),
    tahun_ajaran: kosong(data.tahun_ajaran) ? tahunAjaranBerjalan(sekarang) : parseTahunAjaran(data.tahun_ajaran)
  };
}

/**
 * Validasi body ubah kelas. Hanya field yang dikirim yang divalidasi dan dikembalikan.
 * @returns {{ nama?: string, tingkat?: number, tahun_ajaran?: string }}
 */
export function validasiUpdateKelas(body) {
  const data = body ?? {};
  const hasil = {};
  if (data.nama !== undefined) hasil.nama = parseNama(data.nama);
  if (data.tingkat !== undefined) hasil.tingkat = parseTingkat(data.tingkat);
  if (data.tahun_ajaran !== undefined) hasil.tahun_ajaran = parseTahunAjaran(data.tahun_ajaran);
  return hasil;
}
