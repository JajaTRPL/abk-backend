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
  tutupSesi,
  hapusSesi,
  getHasilSesi
} from "../../controllers/sekolah/sekolahSesi.js";

const router = Router();

router.get("/", getDaftarSesi);
router.post("/", tambahSesi);
router.get("/:id", getDetailSesi);
router.patch("/:id", updateSesi);
router.delete("/:id", hapusSesi);
router.post("/:id/tutup", tutupSesi);
router.get("/:id/hasil", getHasilSesi);

export default router;
