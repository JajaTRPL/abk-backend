/**
 * Controller Rute Sekolah - Impor Siswa dari Excel.
 * sekolah_id selalu diambil dari token (req.user.id). File ada di req.file (middleware unggahExcel).
 */

import ApiResponse from "../../utils/apiResponse.js";
import { prisma } from "../../lib/prisma.js";
import * as imporService from "../../services/sekolah/sekolahImporSiswa.js";

/** GET /api/sekolah/siswa/impor/template */
export async function unduhTemplate(req, res, next) {
  try {
    const isi = await imporService.buatTemplate();
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", 'attachment; filename="template-impor-siswa.xlsx"');
    return res.send(isi);
  } catch (err) {
    return next(err);
  }
}

/** POST /api/sekolah/siswa/impor/pratinjau */
export async function pratinjau(req, res, next) {
  try {
    const data = await imporService.pratinjauImpor(prisma, req.user.id, req.file.buffer);
    return ApiResponse.success(res, { message: "Validasi data impor selesai.", data });
  } catch (err) {
    return next(err);
  }
}

/** POST /api/sekolah/siswa/impor */
export async function impor(req, res, next) {
  try {
    const data = await imporService.simpanImpor(prisma, req.user.id, req.file.buffer);
    return ApiResponse.success(res, { statusCode: 201, message: "Impor data siswa selesai.", data });
  } catch (err) {
    return next(err);
  }
}
