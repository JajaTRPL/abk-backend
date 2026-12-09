/**
 * Controller Rute Sekolah - Hasil Sesi Skrining dan Dashboard.
 * sekolah_id selalu diambil dari token (req.user.id), tidak pernah dari body atau URL.
 * getDaftarHasil/getDetailHasil mengikuti rancangan Fagan; dashboard belum ada di sana.
 */

import ApiResponse from "../../utils/apiResponse.js";
import { prisma } from "../../lib/prisma.js";
import * as hasilService from "../../services/sekolah/sekolahHasil.js";
import * as dashboardService from "../../services/sekolah/sekolahDashboard.js";
import { validasiIdSesi } from "../../validators/sekolah/sekolahSesi.js";
import { validasiIdHasil, validasiQueryDaftarHasil } from "../../validators/sekolah/sekolahHasil.js";

/** GET /api/sekolah/dashboard */
export async function getDashboard(req, res, next) {
  try {
    const data = await dashboardService.getDashboard(prisma, req.user.id);
    return ApiResponse.success(res, { message: "Data dashboard sekolah berhasil dimuat.", data });
  } catch (err) {
    return next(err);
  }
}

/** GET /api/sekolah/sesi/:id/hasil */
export async function getDaftarHasil(req, res, next) {
  try {
    const sesiId = validasiIdSesi(req.params.id);
    const params = validasiQueryDaftarHasil(req.query);
    const hasil = await hasilService.getDaftarHasil(prisma, req.user.id, sesiId, params);
    return ApiResponse.success(res, {
      message: "Data hasil sesi skrining berhasil dimuat.",
      data: { sesi: hasil.sesi, items: hasil.items, tambahan: hasil.tambahan },
      meta: { pagination: hasil.pagination }
    });
  } catch (err) {
    return next(err);
  }
}

/** GET /api/sekolah/hasil/:id */
export async function getDetailHasil(req, res, next) {
  try {
    const id = validasiIdHasil(req.params.id);
    const data = await hasilService.getDetailHasil(prisma, req.user.id, id);
    return ApiResponse.success(res, { message: "Detail hasil skrining berhasil dimuat.", data });
  } catch (err) {
    return next(err);
  }
}
