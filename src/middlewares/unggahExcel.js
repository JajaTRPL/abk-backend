/**
 * Middleware unggah satu file .xlsx (field `file`) ke memori. Dipakai rute impor siswa.
 */

import multer from "multer";
import AppError from "../utils/appError.js";

const MAKS_BYTE = 5 * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAKS_BYTE, files: 1 },
  // Mimetype dari browser tidak seragam; ekstensi yang dicek, isi file dicek lagi oleh exceljs.
  fileFilter: (req, file, cb) =>
    /\.xlsx$/i.test(file.originalname) ? cb(null, true) : cb(AppError.badRequest("Hanya file .xlsx yang didukung."))
}).single("file");

/** @type {import("express").RequestHandler} */
export function unggahExcel(req, res, next) {
  upload(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") return next(new AppError("Ukuran file maksimal 5 MB.", 413));
      return next(AppError.badRequest("Unggah satu file Excel pada field file."));
    }
    if (err) return next(err);
    if (!req.file) return next(AppError.badRequest("File Excel wajib diunggah."));
    return next();
  });
}
