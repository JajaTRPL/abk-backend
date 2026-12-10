/**
 * Rute Sekolah - Sesi Skrining. Dipasang pada /api/sekolah/sesi.
 * Autentikasi dan cek sekolah aktif dipasang di routes/sekolah/index.js.
 */

import { Router } from "express";
import {
  getDaftarSesi,
  getDetailSesi,
  tambahSesi,
  updateSesi,
  akhiriSesi,
  hapusSesi
} from "../../controllers/sekolah/sekolahSesi.js";
import { getDaftarHasil } from "../../controllers/sekolah/sekolahHasil.js";
import { eksporBanyakSesi, eksporHasilSesi } from "../../controllers/sekolah/sekolahEksporHasil.js";

const router = Router();

// Sebelum /:id agar "ekspor" tidak dibaca sebagai id sesi.
router.post("/ekspor", eksporBanyakSesi);
router.post("/:id/hasil/ekspor", eksporHasilSesi);
router.get("/", getDaftarSesi);
router.get("/:id", getDetailSesi);
router.get("/:id/hasil", getDaftarHasil);
router.post("/", tambahSesi);
router.patch("/:id", updateSesi);
router.post("/:id/akhiri", akhiriSesi);
router.delete("/:id", hapusSesi);

export default router;
