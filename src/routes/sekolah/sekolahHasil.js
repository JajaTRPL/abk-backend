/**
 * Rute Sekolah - Hasil Skrining. Dipasang pada /api/sekolah/hasil.
 * Daftar hasil per sesi ada di routes/sekolah/sekolahSesi.js (GET /sesi/:id/hasil).
 */

import { Router } from "express";
import { getDetailHasil } from "../../controllers/sekolah/sekolahHasil.js";
import { eksporHasil } from "../../controllers/sekolah/sekolahEksporHasil.js";

const router = Router();

router.get("/:id/ekspor", eksporHasil);
router.get("/:id", getDetailHasil);

export default router;
