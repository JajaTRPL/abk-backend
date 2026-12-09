/**
 * Rute Sekolah - Hasil Skrining. Dipasang pada /api/sekolah/hasil.
 * Daftar hasil per sesi ada di routes/sekolah/sekolahSesi.js (GET /sesi/:id/hasil).
 */

import { Router } from "express";
import { getDetailHasil } from "../../controllers/sekolah/sekolahHasil.js";

const router = Router();

router.get("/:id", getDetailHasil);

export default router;
