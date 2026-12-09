/**
 * Validator Masukan Rute Super Admin - Kelola Sekolah.
 * Memastikan semua data yang dikirimkan klien valid sebelum diproses oleh service.
 */

import AppError from "../../utils/appError.js";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_REGEX = /^[a-zA-Z0-9_-]{3,50}$/;

/**
 * Mengambil teks wajib yang sudah dirapikan.
 * @param {*} nilai
 * @param {string} pesan
 * @returns {string}
 */
function teksWajib(nilai, pesan) {
  if (typeof nilai !== "string" || nilai.trim() === "") {
    throw AppError.badRequest(pesan);
  }
  return nilai.trim();
}

/**
 * Mengambil teks wilayah yang sudah dirapikan dan divalidasi panjangnya.
 * @param {*} nilai
 * @param {string} pesanWajib
 * @param {string} pesanPanjang
 * @returns {string}
 */
function wilayahWajib(nilai, pesanWajib, pesanPanjang) {
  const teks = teksWajib(nilai, pesanWajib);
  if (teks.length > 100) {
    throw AppError.badRequest(pesanPanjang);
  }
  return teks;
}

/**
 * Mengubah nilai status sekolah ke boolean; menolak nilai yang ambigu agar typo tidak menonaktifkan sekolah.
 * @param {*} nilai
 * @returns {boolean}
 */
function parseAktif(nilai) {
  if (typeof nilai === "boolean") return nilai;
  const a = typeof nilai === "string" ? nilai.trim().toLowerCase() : "";
  if (a === "true" || a === "1") return true;
  if (a === "false" || a === "0") return false;
  throw AppError.badRequest("Status sekolah (aktif) harus bernilai true atau false.");
}

/**
 * Memastikan NPSN tepat 8 digit angka.
 * @param {*} nilai
 * @returns {string}
 */
function parseNpsn(nilai) {
  const npsn = String(nilai).trim();
  if (!/^\d{8}$/.test(npsn)) {
    throw AppError.badRequest("NPSN harus terdiri dari 8 digit angka.");
  }
  return npsn;
}

/**
 * Validasi ID numerik positif untuk parameter URL (sekolah_id).
 * @param {*} nilai
 * @returns {number}
 */
export function validasiIdSekolah(nilai) {
  const angka = Number(nilai);
  if (!Number.isInteger(angka) || angka < 1) {
    throw AppError.badRequest("ID sekolah tidak valid.");
  }
  return angka;
}

/**
 * Validasi query string untuk daftar sekolah (paginasi, pencarian, filter, dan sorting).
 * @param {object} query
 * @returns {{
 *   page: number,
 *   limit: number,
 *   search?: string,
 *   status?: boolean,
 *   sortBy: "nama" | "created_at" | "total_sesi",
 *   sortOrder: "asc" | "desc"
 * }}
 */
export function validasiQueryDaftarSekolah(query = {}) {
  let page = Number(query.page);
  if (!Number.isInteger(page) || page < 1) page = 1;

  let limit = Number(query.limit);
  if (!Number.isInteger(limit) || limit < 1) limit = 10;
  if (limit > 100) limit = 100;

  let search = undefined;
  if (typeof query.search === "string" && query.search.trim() !== "") {
    search = query.search.trim();
  }

  let status = undefined;
  if (typeof query.status === "string") {
    const s = query.status.trim().toLowerCase();
    if (s === "aktif" || s === "true") status = true;
    else if (s === "nonaktif" || s === "false") status = false;
  } else if (typeof query.status === "boolean") {
    status = query.status;
  }

  const validSortBy = ["nama", "created_at", "total_sesi"];
  const sortBy = validSortBy.includes(query.sortBy) ? query.sortBy : "created_at";

  let sortOrder = "desc";
  if (typeof query.sortOrder === "string") {
    const o = query.sortOrder.trim().toLowerCase();
    if (o === "asc" || o === "desc") sortOrder = o;
  } else if (sortBy === "nama") {
    sortOrder = "asc";
  }

  return { page, limit, search, status, sortBy, sortOrder };
}

/**
 * Validasi masukan untuk membuat sekolah baru (POST).
 * Sesuai form 'Informasi Sekolah' + 'Informasi Akun Sekolah':
 * - Nama Sekolah * (wajib)
 * - NPSN * (wajib, 8 digit angka)
 * - Alamat Lengkap * (wajib)
 * - Provinsi * / Kabupaten-Kota * / Kecamatan * (wajib, nama wilayah)
 * - Email Sekolah * (wajib, format email)
 * - Password * (wajib, minimal 6 karakter)
 * - Status Sekolah (opsional, boolean, default: true)
 * Kolom skema opsional jika dikirim klien: username, kontak_telepon.
 *
 * @param {object} body
 */
export function validasiTambahSekolah(body = {}) {
  const data = body ?? {};

  const nama = teksWajib(data.nama, "Nama sekolah wajib diisi.");
  if (nama.length < 3) {
    throw AppError.badRequest("Nama sekolah minimal 3 karakter.");
  }
  if (nama.length > 150) {
    throw AppError.badRequest("Nama sekolah maksimal 150 karakter.");
  }

  // NPSN wajib diisi sesuai form Informasi Sekolah.
  const npsn = parseNpsn(data.npsn);

  // Alamat lengkap wajib diisi sesuai form Informasi Sekolah.
  const alamatRaw = teksWajib(data.alamat, "Alamat lengkap wajib diisi.");
  if (alamatRaw.length > 255) {
    throw AppError.badRequest("Alamat maksimal 255 karakter.");
  }
  const alamat = alamatRaw;

  // Wilayah administratif wajib diisi sesuai form Informasi Sekolah.
  const provinsi = wilayahWajib(data.provinsi, "Provinsi wajib diisi.", "Provinsi maksimal 100 karakter.");
  const kabupaten_kota = wilayahWajib(
    data.kabupaten_kota ?? data.kabupatenKota,
    "Kabupaten/Kota wajib diisi.",
    "Kabupaten/Kota maksimal 100 karakter."
  );
  const kecamatan = wilayahWajib(data.kecamatan, "Kecamatan wajib diisi.", "Kecamatan maksimal 100 karakter.");

  const emailRaw = teksWajib(data.email, "Email sekolah wajib diisi.");
  const email = emailRaw.toLowerCase();
  if (!EMAIL_REGEX.test(email)) {
    throw AppError.badRequest("Format email sekolah tidak valid.");
  }
  if (email.length > 191) {
    throw AppError.badRequest("Email maksimal 191 karakter.");
  }

  teksWajib(data.password, "Password admin sekolah wajib diisi.");
  // Tidak di-trim: login membandingkan password apa adanya.
  const password = data.password;
  if (password.length < 6) {
    throw AppError.badRequest("Password minimal 6 karakter.");
  }

  const aktif = data.aktif === undefined || data.aktif === null ? true : parseAktif(data.aktif);

  let username = undefined;
  if (data.username !== undefined && data.username !== null && String(data.username).trim() !== "") {
    username = String(data.username).trim();
    if (username.includes("@")) {
      throw AppError.badRequest("Username tidak boleh mengandung karakter '@'.");
    }
    if (!USERNAME_REGEX.test(username)) {
      throw AppError.badRequest("Username harus 3-50 karakter alfanumerik (boleh huruf, angka, underscore, tanda hubung).");
    }
  }

  let kontak_telepon = undefined;
  if (data.kontak_telepon !== undefined && data.kontak_telepon !== null) {
    kontak_telepon = String(data.kontak_telepon).trim();
    if (kontak_telepon.length > 20) {
      throw AppError.badRequest("Kontak telepon maksimal 20 karakter.");
    }
    if (kontak_telepon === "") kontak_telepon = null;
  }

  return {
    nama,
    npsn,
    alamat,
    provinsi,
    kabupaten_kota,
    kecamatan,
    email,
    password,
    aktif,
    username,
    kontak_telepon
  };
}

/**
 * Validasi masukan untuk memperbarui sekolah (PUT/PATCH).
 * Sesuai form 'Informasi Sekolah' + 'Informasi Akun Sekolah':
 * - Nama Sekolah * (wajib)
 * - NPSN * (wajib, 8 digit angka)
 * - Alamat Lengkap * (wajib)
 * - Provinsi * / Kabupaten-Kota * / Kecamatan * (wajib, nama wilayah)
 * - Email Sekolah * (wajib, format email)
 * - Password (opsional: jika kosong, password lama dipertahankan)
 * - Status Sekolah (boolean)
 *
 * @param {object} body
 */
export function validasiUpdateSekolah(body = {}) {
  const data = body ?? {};
  const hasil = {};

  if (data.nama !== undefined) {
    const nama = teksWajib(data.nama, "Nama sekolah tidak boleh kosong.");
    if (nama.length < 3) {
      throw AppError.badRequest("Nama sekolah minimal 3 karakter.");
    }
    if (nama.length > 150) {
      throw AppError.badRequest("Nama sekolah maksimal 150 karakter.");
    }
    hasil.nama = nama;
  }

  if (data.npsn !== undefined && data.npsn !== null && String(data.npsn).trim() !== "") {
    hasil.npsn = parseNpsn(data.npsn);
  }

  if (data.alamat !== undefined) {
    if (data.alamat === null || String(data.alamat).trim() === "") {
      throw AppError.badRequest("Alamat lengkap wajib diisi.");
    }
    const alamat = String(data.alamat).trim();
    if (alamat.length > 255) {
      throw AppError.badRequest("Alamat maksimal 255 karakter.");
    }
    hasil.alamat = alamat;
  }

  if (data.provinsi !== undefined) {
    hasil.provinsi = wilayahWajib(data.provinsi, "Provinsi wajib diisi.", "Provinsi maksimal 100 karakter.");
  }

  if (data.kabupaten_kota !== undefined || data.kabupatenKota !== undefined) {
    hasil.kabupaten_kota = wilayahWajib(
      data.kabupaten_kota ?? data.kabupatenKota,
      "Kabupaten/Kota wajib diisi.",
      "Kabupaten/Kota maksimal 100 karakter."
    );
  }

  if (data.kecamatan !== undefined) {
    hasil.kecamatan = wilayahWajib(data.kecamatan, "Kecamatan wajib diisi.", "Kecamatan maksimal 100 karakter.");
  }

  if (data.email !== undefined) {
    const emailRaw = teksWajib(data.email, "Email sekolah tidak boleh kosong.");
    const email = emailRaw.toLowerCase();
    if (!EMAIL_REGEX.test(email)) {
      throw AppError.badRequest("Format email sekolah tidak valid.");
    }
    if (email.length > 191) {
      throw AppError.badRequest("Email maksimal 191 karakter.");
    }
    hasil.email = email;
  }

  if (data.password !== undefined && data.password !== null && String(data.password).trim() !== "") {
    // Tidak di-trim: login membandingkan password apa adanya.
    const password = String(data.password);
    if (password.length < 6) {
      throw AppError.badRequest("Password baru minimal 6 karakter.");
    }
    hasil.password = password;
  }

  if (data.aktif !== undefined && data.aktif !== null) {
    hasil.aktif = parseAktif(data.aktif);
  }

  if (data.username !== undefined && data.username !== null && String(data.username).trim() !== "") {
    const username = String(data.username).trim();
    if (username.includes("@")) {
      throw AppError.badRequest("Username tidak boleh mengandung karakter '@'.");
    }
    if (!USERNAME_REGEX.test(username)) {
      throw AppError.badRequest("Username harus 3-50 karakter alfanumerik (boleh huruf, angka, underscore, tanda hubung).");
    }
    hasil.username = username;
  }

  if (data.kontak_telepon !== undefined) {
    if (data.kontak_telepon === null || String(data.kontak_telepon).trim() === "") {
      hasil.kontak_telepon = null;
    } else {
      const kontak = String(data.kontak_telepon).trim();
      if (kontak.length > 20) {
        throw AppError.badRequest("Kontak telepon maksimal 20 karakter.");
      }
      hasil.kontak_telepon = kontak;
    }
  }

  return hasil;
}
