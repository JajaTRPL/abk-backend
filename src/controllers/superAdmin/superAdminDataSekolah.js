/**
 * Controller Super Admin - data skrining milik satu sekolah (baca saja).
 * Memakai ulang layanan akun Sekolah dengan sekolahId dari parameter rute, bukan dari token.
 */

import ApiResponse from "../../utils/apiResponse.js";
import { prisma } from "../../lib/prisma.js";
import * as sekolahService from "../../services/superAdmin/superAdminKelolaSekolah.js";
import * as sesiService from "../../services/sekolah/sekolahSesi.js";
import * as hasilService from "../../services/sekolah/sekolahHasil.js";
import * as kelasService from "../../services/sekolah/sekolahKelas.js";
import { validasiIdSekolah } from "../../validators/superAdmin/superAdminKelolaSekolah.js";
import { validasiIdSesi, validasiQueryDaftarSesi } from "../../validators/sekolah/sekolahSesi.js";
import { validasiIdHasil, validasiQueryDaftarHasil } from "../../validators/sekolah/sekolahHasil.js";

/** ID sekolah dari rute, sekaligus memastikan sekolahnya ada (404 bila tidak). */
async function sekolahDariRute(req) {
  const id = validasiIdSekolah(req.params.id);
  await sekolahService.getDetailSekolah(prisma, id);
  return id;
}

/** GET /api/super-admin/sekolah/:id/sesi */
export async function getDaftarSesiSekolah(req, res, next) {
  try {
    const sekolahId = await sekolahDariRute(req);
    const hasil = await sesiService.getDaftarSesi(prisma, sekolahId, validasiQueryDaftarSesi(req.query));
    return ApiResponse.success(res, {
      message: "Data sesi skrining berhasil dimuat.",
      data: hasil.items,
      meta: { pagination: hasil.pagination }
    });
  } catch (err) {
    return next(err);
  }
}

/** GET /api/super-admin/sekolah/:id/sesi/:sesiId */
export async function getDetailSesiSekolah(req, res, next) {
  try {
    const sekolahId = await sekolahDariRute(req);
    const data = await sesiService.getDetailSesi(prisma, sekolahId, validasiIdSesi(req.params.sesiId));
    return ApiResponse.success(res, { message: "Detail sesi skrining berhasil dimuat.", data });
  } catch (err) {
    return next(err);
  }
}

/** GET /api/super-admin/sekolah/:id/sesi/:sesiId/hasil */
export async function getHasilSesiSekolah(req, res, next) {
  try {
    const sekolahId = await sekolahDariRute(req);
    const hasil = await hasilService.getDaftarHasil(
      prisma,
      sekolahId,
      validasiIdSesi(req.params.sesiId),
      validasiQueryDaftarHasil(req.query)
    );
    // Bentuk respons sama dengan GET /api/sekolah/sesi/:id/hasil (rancangan Fagan).
    return ApiResponse.success(res, {
      message: "Data hasil sesi skrining berhasil dimuat.",
      data: { sesi: hasil.sesi, ringkasan: hasil.ringkasan, items: hasil.items },
      meta: { pagination: hasil.pagination }
    });
  } catch (err) {
    return next(err);
  }
}

/** GET /api/super-admin/sekolah/:id/hasil/:hasilId */
export async function getDetailHasilSekolah(req, res, next) {
  try {
    const sekolahId = await sekolahDariRute(req);
    const data = await hasilService.getDetailHasil(prisma, sekolahId, validasiIdHasil(req.params.hasilId));
    return ApiResponse.success(res, { message: "Detail hasil skrining berhasil dimuat.", data });
  } catch (err) {
    return next(err);
  }
}

/** GET /api/super-admin/sekolah/:id/kelas */
export async function getDaftarKelasSekolah(req, res, next) {
  try {
    const sekolahId = await sekolahDariRute(req);
    const data = await kelasService.getDaftarKelas(prisma, sekolahId);
    return ApiResponse.success(res, { message: "Data kelas berhasil dimuat.", data });
  } catch (err) {
    return next(err);
  }
}
