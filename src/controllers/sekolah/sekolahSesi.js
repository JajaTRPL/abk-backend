/**
 * Controller Rute Sekolah - Sesi Skrining, Hasil, Tinjauan, dan Dashboard.
 * sekolah_id selalu diambil dari token (req.user.id), tidak pernah dari body atau URL.
 */

import ApiResponse from "../../utils/apiResponse.js";
import { prisma } from "../../lib/prisma.js";
import * as sesiService from "../../services/sekolah/sekolahSesi.js";
import * as hasilService from "../../services/sekolah/sekolahHasil.js";
import * as dashboardService from "../../services/sekolah/sekolahDashboard.js";
import {
  validasiIdSesi,
  validasiQueryDaftarSesi,
  validasiTambahSesi,
  validasiUpdateSesi
} from "../../validators/sekolah/sekolahSesi.js";
import { validasiIdHasil, validasiQueryDaftarHasil, validasiTinjauan } from "../../validators/sekolah/sekolahHasil.js";

/** GET /api/sekolah/dashboard */
export async function getDashboard(req, res, next) {
  try {
    const data = await dashboardService.getDashboard(prisma, req.user.id);
    return ApiResponse.success(res, { message: "Data dashboard sekolah berhasil dimuat.", data });
  } catch (err) {
    return next(err);
  }
}

/** GET /api/sekolah/sesi */
export async function getDaftarSesi(req, res, next) {
  try {
    const params = validasiQueryDaftarSesi(req.query);
    const hasil = await sesiService.getDaftarSesi(prisma, req.user.id, params);
    return ApiResponse.success(res, {
      message: "Data sesi skrining berhasil dimuat.",
      data: hasil.items,
      meta: { pagination: hasil.pagination }
    });
  } catch (err) {
    return next(err);
  }
}

/** GET /api/sekolah/sesi/:id */
export async function getDetailSesi(req, res, next) {
  try {
    const id = validasiIdSesi(req.params.id);
    const data = await sesiService.getDetailSesi(prisma, req.user.id, id);
    return ApiResponse.success(res, { message: "Detail sesi skrining berhasil dimuat.", data });
  } catch (err) {
    return next(err);
  }
}

/** POST /api/sekolah/sesi */
export async function tambahSesi(req, res, next) {
  try {
    const masukan = validasiTambahSesi(req.body);
    const data = await sesiService.tambahSesi(prisma, req.user.id, masukan);
    return ApiResponse.success(res, { statusCode: 201, message: "Sesi skrining berhasil dibuat.", data });
  } catch (err) {
    return next(err);
  }
}

/** PATCH /api/sekolah/sesi/:id */
export async function updateSesi(req, res, next) {
  try {
    const id = validasiIdSesi(req.params.id);
    const masukan = validasiUpdateSesi(req.body);
    const data = await sesiService.updateSesi(prisma, req.user.id, id, masukan);
    return ApiResponse.success(res, { message: "Sesi skrining berhasil diperbarui.", data });
  } catch (err) {
    return next(err);
  }
}

/** POST /api/sekolah/sesi/:id/tutup */
export async function tutupSesi(req, res, next) {
  try {
    const id = validasiIdSesi(req.params.id);
    const data = await sesiService.tutupSesi(prisma, req.user.id, id);
    return ApiResponse.success(res, { message: "Sesi skrining berhasil ditutup.", data });
  } catch (err) {
    return next(err);
  }
}

/** DELETE /api/sekolah/sesi/:id */
export async function hapusSesi(req, res, next) {
  try {
    const id = validasiIdSesi(req.params.id);
    await sesiService.hapusSesi(prisma, req.user.id, id);
    return ApiResponse.success(res, { message: "Sesi skrining berhasil dihapus." });
  } catch (err) {
    return next(err);
  }
}

/** GET /api/sekolah/sesi/:id/hasil */
export async function getHasilSesi(req, res, next) {
  try {
    const id = validasiIdSesi(req.params.id);
    const params = validasiQueryDaftarHasil(req.query);
    const hasil = await hasilService.getHasilSesi(prisma, req.user.id, id, params);
    return ApiResponse.success(res, {
      message: "Data hasil skrining berhasil dimuat.",
      data: hasil.items,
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

/** PUT /api/sekolah/hasil/:id/tinjauan */
export async function simpanTinjauan(req, res, next) {
  try {
    const id = validasiIdHasil(req.params.id);
    const masukan = validasiTinjauan(req.body);
    const data = await hasilService.simpanTinjauan(prisma, req.user.id, id, masukan);
    return ApiResponse.success(res, { message: "Tinjauan berhasil disimpan.", data });
  } catch (err) {
    return next(err);
  }
}
