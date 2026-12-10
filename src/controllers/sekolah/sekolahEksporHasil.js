/**
 * Controller Rute Sekolah - Ekspor PDF hasil skrining.
 * sekolah_id selalu diambil dari token (req.user.id).
 */

import { prisma } from "../../lib/prisma.js";
import * as eksporService from "../../services/sekolah/sekolahEksporHasil.js";
import { validasiIdSesi } from "../../validators/sekolah/sekolahSesi.js";
import { validasiBodyEksporHasil, validasiBodyEksporSesi, validasiIdHasil } from "../../validators/sekolah/sekolahHasil.js";

/** @param {import("express").Response} res @param {{ namaFile: string, tipe: string, isi: Buffer }} berkas */
function kirimBerkas(res, { namaFile, tipe, isi }) {
  res.setHeader("Content-Type", tipe);
  res.setHeader("Content-Disposition", `attachment; filename="${namaFile}"`);
  return res.send(isi);
}

/** GET /api/sekolah/hasil/:id/ekspor */
export async function eksporHasil(req, res, next) {
  try {
    return kirimBerkas(res, await eksporService.eksporSatu(prisma, req.user.id, validasiIdHasil(req.params.id)));
  } catch (err) {
    return next(err);
  }
}

/** POST /api/sekolah/sesi/:id/hasil/ekspor */
export async function eksporHasilSesi(req, res, next) {
  try {
    const sesiId = validasiIdSesi(req.params.id);
    const { hasil_ids } = validasiBodyEksporHasil(req.body);
    return kirimBerkas(res, await eksporService.eksporSesi(prisma, req.user.id, sesiId, hasil_ids));
  } catch (err) {
    return next(err);
  }
}

/** POST /api/sekolah/sesi/ekspor */
export async function eksporBanyakSesi(req, res, next) {
  try {
    const { sesi_ids } = validasiBodyEksporSesi(req.body);
    return kirimBerkas(res, await eksporService.eksporBanyakSesi(prisma, req.user.id, sesi_ids));
  } catch (err) {
    return next(err);
  }
}
