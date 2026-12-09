/**
 * Rute Sekolah - Siswa. Dipasang pada /api/sekolah/siswa.
 * Autentikasi dan cek sekolah aktif dipasang di routes/sekolah/index.js.
 */

import { Router } from "express";
import {
  getDaftarSiswa,
  getDetailSiswa,
  tambahSiswa,
  updateSiswa,
  hapusSiswa
} from "../../controllers/sekolah/sekolahSiswa.js";
import { unduhTemplate, pratinjau, impor } from "../../controllers/sekolah/sekolahImporSiswa.js";
import { unggahExcel } from "../../middlewares/unggahExcel.js";

const router = Router();

// Rute impor sebelum /:id.
router.get("/impor/template", unduhTemplate);
router.post("/impor/pratinjau", unggahExcel, pratinjau);
router.post("/impor", unggahExcel, impor);

router.get("/", getDaftarSiswa);
router.get("/:id", getDetailSiswa);
router.post("/", tambahSiswa);
router.patch("/:id", updateSiswa);
router.delete("/:id", hapusSiswa);

export default router;
