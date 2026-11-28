/**
 * Rute API Kelola Sekolah untuk Super Admin.
 * Endpoint CRUD sekolah (hapus hanya untuk sekolah tanpa sesi skrining) dan akses baca data skrining
 * milik sekolah, dilindungi autentikasi Super Admin.
 */

import { Router } from "express";
import { verifyToken, authorizeRoles } from "../../middlewares/auth.middleware.js";
import {
  getDaftarSekolah,
  getDetailSekolah,
  tambahSekolah,
  updateSekolah,
  hapusSekolah,
  hapusSekolahDilarang
} from "../../controllers/superAdmin/superAdminKelolaSekolah.js";
import {
  getDaftarSesiSekolah,
  getDetailSesiSekolah,
  getHasilSesiSekolah,
  getDetailHasilSekolah,
  getDaftarKelasSekolah
} from "../../controllers/superAdmin/superAdminDataSekolah.js";

const router = Router();

// Seluruh rute kelola sekolah wajib autentikasi JWT dan role SUPER_ADMIN
router.use(verifyToken, authorizeRoles("SUPER_ADMIN"));

// 1. Ambil daftar sekolah (dengan filter status, pencarian, sort, paginasi)
router.get("/", getDaftarSekolah);

// 2. Ambil detail satu sekolah
router.get("/:id", getDetailSekolah);

// 3. Tambah sekolah baru (Nama, Email, Password, Status)
router.post("/", tambahSekolah);

// 4. Perbarui data sekolah (Nama, Email, Password Baru opsional, Status)
router.put("/:id", updateSekolah);
router.patch("/:id", updateSekolah);

// 5. Hapus sekolah permanen (409 bila sudah memiliki sesi skrining); hapus massal tetap ditolak
router.delete("/", hapusSekolahDilarang);
router.delete("/:id", hapusSekolah);

// 6. Data skrining milik sekolah (baca saja)
router.get("/:id/sesi", getDaftarSesiSekolah);
router.get("/:id/sesi/:sesiId", getDetailSesiSekolah);
router.get("/:id/sesi/:sesiId/hasil", getHasilSesiSekolah);
router.get("/:id/hasil/:hasilId", getDetailHasilSekolah);
router.get("/:id/kelas", getDaftarKelasSekolah);

export default router;
