/**
 * Controller Rute Sekolah - Dashboard.
 * sekolah_id selalu diambil dari token (req.user.id).
 */

import ApiResponse from "../../utils/apiResponse.js";
import { prisma } from "../../lib/prisma.js";
import { getDashboard as ambilDashboard } from "../../services/sekolah/sekolahDashboard.js";

/** GET /api/sekolah/dashboard */
export async function getDashboard(req, res, next) {
  try {
    const data = await ambilDashboard(prisma, req.user.id);
    return ApiResponse.success(res, { message: "Data dashboard berhasil dimuat.", data });
  } catch (err) {
    return next(err);
  }
}
