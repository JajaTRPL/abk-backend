/**
 * Rute Sekolah - Hasil Skrining dan Tinjauan. Dipasang pada /api/sekolah/hasil.
 * Autentikasi dan cek sekolah aktif dipasang di routes/sekolah/index.js.
 */

import { Router } from "express";
import { getDetailHasil, simpanTinjauan } from "../../controllers/sekolah/sekolahHasil.js";

const router = Router();

router.get("/:id", getDetailHasil);
router.put("/:id/tinjauan", simpanTinjauan);

export default router;
