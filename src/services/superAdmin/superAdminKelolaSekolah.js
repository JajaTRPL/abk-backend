/**
 * Layanan Fitur Kelola Sekolah untuk Super Admin.
 * Menangani operasi Create, Read, dan Update (CRU) data sekolah dan akun admin sekolah.
 */

import bcrypt from "bcrypt";
import AppError from "../../utils/appError.js";

/**
 * Menghasilkan username unik dari email atau nama sekolah bila tidak disediakan.
 * @param {object} db Prisma client / transaction
 * @param {string} email
 * @param {string} nama
 * @returns {Promise<string>}
 */
async function buatUsernameUnik(db, email, nama) {
  let basis = (email.split("@")[0] || nama || "sekolah")
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 30);

  if (basis.length < 3) {
    basis = "sekolah";
  }

  let kandidat = basis;
  let counter = 1;

  while (await db.sekolah.findUnique({ where: { username: kandidat } })) {
    const akhiran = `_${counter}`;
    kandidat = `${basis.slice(0, 50 - akhiran.length)}${akhiran}`;
    counter++;
  }

  return kandidat;
}

/**
 * Format objek sekolah untuk respon klien (menghapus password_hash dan merapikan total_sesi).
 * @param {object} s Baris sekolah dari database
 */
function formatSekolah(s) {
  return {
    id: s.id,
    npsn: s.npsn,
    nama: s.nama,
    email: s.email,
    username: s.username,
    alamat: s.alamat ?? null,
    provinsi: s.provinsi ?? null,
    kabupaten_kota: s.kabupaten_kota ?? null,
    kecamatan: s.kecamatan ?? null,
    kontak_telepon: s.kontak_telepon ?? null,
    aktif: s.aktif,
    total_sesi: s._count?.sesi_skrining ?? 0,
    created_at: s.created_at,
    updated_at: s.updated_at
  };
}

/**
 * Mendapatkan daftar sekolah dengan paginasi, filter status, pencarian, dan pengurutan.
 *
 * @param {object} db Prisma client / transaction
 * @param {{
 *   page: number,
 *   limit: number,
 *   search?: string,
 *   status?: boolean,
 *   sortBy: "nama" | "created_at" | "total_sesi",
 *   sortOrder: "asc" | "desc"
 * }} params
 */
export async function getDaftarSekolah(db, {
  page = 1,
  limit = 10,
  search,
  status,
  sortBy = "created_at",
  sortOrder = "desc"
}) {
  const where = {};

  if (status !== undefined) {
    where.aktif = status;
  }

  if (search) {
    where.OR = [
      { nama: { contains: search } },
      { email: { contains: search } },
      { npsn: { contains: search } },
      { username: { contains: search } }
    ];
  }

  const total = await db.sekolah.count({ where });

  let orderBy;
  if (sortBy === "nama") {
    orderBy = { nama: sortOrder };
  } else if (sortBy === "total_sesi") {
    orderBy = { sesi_skrining: { _count: sortOrder } };
  } else {
    orderBy = { created_at: sortOrder };
  }

  const skip = (page - 1) * limit;
  const items = await db.sekolah.findMany({
    where,
    include: {
      _count: {
        select: { sesi_skrining: true }
      }
    },
    skip,
    take: limit,
    orderBy
  });

  return {
    items: items.map(formatSekolah),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1
    }
  };
}

/**
 * Mendapatkan data detail satu sekolah berdasarkan ID.
 *
 * @param {object} db Prisma client / transaction
 * @param {number} id ID sekolah
 */
export async function getDetailSekolah(db, id) {
  const sekolah = await db.sekolah.findUnique({
    where: { id },
    include: {
      _count: {
        select: { sesi_skrining: true }
      }
    }
  });

  if (!sekolah) {
    throw AppError.notFound("Data sekolah tidak ditemukan.");
  }

  return formatSekolah(sekolah);
}

/**
 * Menambahkan sekolah baru beserta akun admin sekolah.
 * Sesuai form 'Informasi Sekolah' + 'Informasi Akun Sekolah':
 * nama, npsn, alamat, provinsi, kabupaten_kota, kecamatan, email, password, aktif.
 *
 * @param {object} db Prisma client / transaction
 * @param {{
 *   nama: string,
 *   npsn: string,
 *   alamat: string,
 *   provinsi: string,
 *   kabupaten_kota: string,
 *   kecamatan: string,
 *   email: string,
 *   password: string,
 *   aktif?: boolean,
 *   username?: string,
 *   kontak_telepon?: string | null
 * }} data
 */
export async function tambahSekolah(db, data) {
  // 1. Cek keunikan email di tabel sekolah
  const emailAdaDiSekolah = await db.sekolah.findUnique({
    where: { email: data.email }
  });
  if (emailAdaDiSekolah) {
    throw AppError.conflict("Email admin sekolah sudah terdaftar.");
  }

  // 2. Cek keunikan email di tabel super_admin
  const superAdminModel = db.super_admin;
  if (superAdminModel && typeof superAdminModel.findUnique === "function") {
    const emailAdaDiAdmin = await superAdminModel.findUnique({
      where: { email: data.email }
    });
    if (emailAdaDiAdmin) {
      throw AppError.conflict("Email sudah digunakan oleh akun Super Admin.");
    }
  }

  // 3. NPSN wajib dari klien; periksa keunikan
  const npsnAda = await db.sekolah.findUnique({ where: { npsn: data.npsn } });
  if (npsnAda) {
    throw AppError.conflict("NPSN sudah terdaftar pada sekolah lain.");
  }
  const npsn = data.npsn;

  // 4. Tentukan Username (jika diisi periksa keunikan, jika belum buat otomatis dari email/nama)
  let username = data.username;
  if (username) {
    const usernameAda = await db.sekolah.findUnique({ where: { username } });
    if (usernameAda) {
      throw AppError.conflict("Username sudah digunakan oleh akun lain.");
    }
  } else {
    username = await buatUsernameUnik(db, data.email, data.nama);
  }

  // 5. Hash password dengan bcrypt
  const password_hash = await bcrypt.hash(data.password, 10);

  // 6. Simpan baris sekolah baru
  try {
    const baru = await db.sekolah.create({
      data: {
        npsn,
        nama: data.nama,
        email: data.email,
        username,
        password_hash,
        alamat: data.alamat ?? null,
        provinsi: data.provinsi ?? null,
        kabupaten_kota: data.kabupaten_kota ?? null,
        kecamatan: data.kecamatan ?? null,
        kontak_telepon: data.kontak_telepon ?? null,
        aktif: data.aktif !== undefined ? Boolean(data.aktif) : true
      },
      include: {
        _count: {
          select: { sesi_skrining: true }
        }
      }
    });

    return formatSekolah(baru);
  } catch (err) {
    if (err.code === "P2002") {
      const target = Array.isArray(err.meta?.target) ? err.meta.target.join(", ") : String(err.meta?.target || "");
      if (target.includes("email")) {
        throw AppError.conflict("Email admin sekolah sudah terdaftar.");
      }
      if (target.includes("npsn")) {
        throw AppError.conflict("NPSN sudah terdaftar pada sekolah lain.");
      }
      if (target.includes("username")) {
        throw AppError.conflict("Username sudah digunakan oleh akun lain.");
      }
      throw AppError.conflict("Terjadi konflik data unik pada data sekolah.");
    }
    throw err;
  }
}

/**
 * Memperbarui data sekolah yang sudah ada.
 * Field mengikuti form 'Informasi Sekolah' + 'Informasi Akun Sekolah':
 * nama, npsn, alamat, provinsi, kabupaten_kota, kecamatan, email, password, aktif.
 *
 * @param {object} db Prisma client / transaction
 * @param {number} id ID sekolah
 * @param {{
 *   nama?: string,
 *   npsn?: string,
 *   alamat?: string,
 *   provinsi?: string,
 *   kabupaten_kota?: string,
 *   kecamatan?: string,
 *   email?: string,
 *   password?: string,
 *   aktif?: boolean,
 *   username?: string,
 *   kontak_telepon?: string | null
 * }} data
 */
export async function updateSekolah(db, id, data) {
  // 1. Verifikasi sekolah ada
  const existing = await db.sekolah.findUnique({
    where: { id }
  });

  if (!existing) {
    throw AppError.notFound("Data sekolah tidak ditemukan.");
  }

  const updateData = {};

  // 2. Jika email diubah, periksa keunikan
  if (data.email && data.email !== existing.email) {
    const emailAdaDiSekolah = await db.sekolah.findFirst({
      where: { email: data.email, NOT: { id } }
    });
    if (emailAdaDiSekolah) {
      throw AppError.conflict("Email sudah digunakan oleh sekolah lain.");
    }

    const superAdminModel = db.super_admin;
    if (superAdminModel && typeof superAdminModel.findUnique === "function") {
      const emailAdaDiAdmin = await superAdminModel.findUnique({
        where: { email: data.email }
      });
      if (emailAdaDiAdmin) {
        throw AppError.conflict("Email sudah digunakan oleh akun Super Admin.");
      }
    }

    updateData.email = data.email;
  }

  // 3. Jika NPSN diubah, periksa keunikan
  if (data.npsn && data.npsn !== existing.npsn) {
    const npsnAda = await db.sekolah.findFirst({
      where: { npsn: data.npsn, NOT: { id } }
    });
    if (npsnAda) {
      throw AppError.conflict("NPSN sudah terdaftar pada sekolah lain.");
    }
    updateData.npsn = data.npsn;
  }

  // 4. Jika username diubah, periksa keunikan
  if (data.username && data.username !== existing.username) {
    const usernameAda = await db.sekolah.findFirst({
      where: { username: data.username, NOT: { id } }
    });
    if (usernameAda) {
      throw AppError.conflict("Username sudah digunakan oleh akun lain.");
    }
    updateData.username = data.username;
  }

  if (data.nama !== undefined) {
    updateData.nama = data.nama;
  }

  if (data.aktif !== undefined) {
    updateData.aktif = Boolean(data.aktif);
  }

  if (data.alamat !== undefined) {
    updateData.alamat = data.alamat;
  }

  if (data.provinsi !== undefined) {
    updateData.provinsi = data.provinsi;
  }

  if (data.kabupaten_kota !== undefined) {
    updateData.kabupaten_kota = data.kabupaten_kota;
  }

  if (data.kecamatan !== undefined) {
    updateData.kecamatan = data.kecamatan;
  }

  if (data.kontak_telepon !== undefined) {
    updateData.kontak_telepon = data.kontak_telepon;
  }

  // 5. Ganti password jika diisi dan bukan string kosong
  if (data.password && typeof data.password === "string" && data.password.trim() !== "") {
    updateData.password_hash = await bcrypt.hash(data.password, 10);
  }

  // 6. Jalankan update di database
  try {
    const updated = await db.sekolah.update({
      where: { id },
      data: updateData,
      include: {
        _count: {
          select: { sesi_skrining: true }
        }
      }
    });

    return formatSekolah(updated);
  } catch (err) {
    if (err.code === "P2002") {
      const target = Array.isArray(err.meta?.target) ? err.meta.target.join(", ") : String(err.meta?.target || "");
      if (target.includes("email")) {
        throw AppError.conflict("Email sudah digunakan oleh sekolah lain.");
      }
      if (target.includes("npsn")) {
        throw AppError.conflict("NPSN sudah terdaftar pada sekolah lain.");
      }
      if (target.includes("username")) {
        throw AppError.conflict("Username sudah digunakan oleh akun lain.");
      }
      throw AppError.conflict("Terjadi konflik data unik pada data sekolah.");
    }
    throw err;
  }
}

/**
 * Menghapus sekolah secara permanen, hanya bila sekolah belum pernah memiliki sesi skrining.
 * Kelas dan siswa milik sekolah ikut terhapus; hasil skrining anak tidak pernah terhapus lewat jalur ini
 * karena sekolah yang sudah memiliki sesi ditolak (409). Sekolah seperti itu dinonaktifkan saja.
 *
 * @param {object} db Prisma client
 * @param {number} id ID sekolah
 * @returns {Promise<{ id: number, nama: string }>}
 */
export async function hapusSekolah(db, id) {
  const sekolah = await db.sekolah.findUnique({
    where: { id },
    include: { _count: { select: { sesi_skrining: true } } }
  });
  if (!sekolah) throw AppError.notFound("Data sekolah tidak ditemukan.");

  const pesanAdaSesi =
    "Sekolah sudah memiliki sesi skrining sehingga tidak dapat dihapus. Nonaktifkan sekolah sebagai gantinya.";
  if ((sekolah._count?.sesi_skrining ?? 0) > 0) throw AppError.conflict(pesanAdaSesi);

  try {
    await db.$transaction([
      db.siswa.deleteMany({ where: { sekolah_id: id } }),
      db.kelas.deleteMany({ where: { sekolah_id: id } }),
      db.sekolah.delete({ where: { id } })
    ]);
  } catch (err) {
    // Sesi dibuat bersamaan setelah pengecekan di atas: FK Restrict menolak penghapusan.
    if (err?.code === "P2003") throw AppError.conflict(pesanAdaSesi);
    if (err?.code === "P2025") throw AppError.notFound("Data sekolah tidak ditemukan.");
    throw err;
  }
  return { id: sekolah.id, nama: sekolah.nama };
}
