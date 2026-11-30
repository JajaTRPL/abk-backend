/**
 * Rute Sekolah - Hasil Skrining. Dipasang pada /api/sekolah/hasil.
 * Daftar hasil per sesi ada di routes/sekolah/sekolahSesi.js (GET /sesi/:id/hasil).
 * Tinjauan belum ada di rancangan Fagan; sementara memakai versi ini.
 */

import { Router } from "express";
import { getDetailHasil, simpanTinjauan } from "../../controllers/sekolah/sekolahHasil.js";

const router = Router();

router.get("/:id", getDetailHasil);
router.put("/:id/tinjauan", simpanTinjauan);

export default router;
