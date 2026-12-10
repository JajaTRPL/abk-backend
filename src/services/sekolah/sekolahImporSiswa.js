/**
 * Impor Siswa dari Excel untuk akun Sekolah.
 * Alur: pratinjau (memeriksa, tidak menyimpan) lalu konfirmasi (file yang sama diperiksa ulang, lalu disimpan).
 * Rancangan: docs/superpowers/specs/2026-12-09-impor-siswa-design.md
 */

import ExcelJS from "exceljs";
import AppError from "../../utils/appError.js";
import { getRingkasan } from "./sekolahKelas.js";
import {
  kunciKelas,
  parseTahunAjaran,
  tahunAjaranBerjalan,
  tingkatDariNama
} from "../../validators/sekolah/sekolahKelas.js";

const JENIS_KELAMIN = { "laki-laki": "L", perempuan: "P" };

const MAKS_BARIS = 1000;
const PESAN_TEMPLATE = "Gunakan template Excel yang disediakan.";
/** Header template → field. Tahun Ajaran opsional. */
const KOLOM = [
  { header: "Nama Lengkap", field: "nama", wajib: true, lebar: 30 },
  { header: "NISN", field: "nisn", wajib: true, lebar: 16 },
  { header: "Kelas", field: "kelas", wajib: true, lebar: 10 },
  { header: "Jenis Kelamin", field: "jenis_kelamin", wajib: true, lebar: 16 },
  { header: "Tahun Ajaran", field: "tahun_ajaran", wajib: false, lebar: 14 }
];

/**
 * Template impor kosong: header saja, kolom NISN berformat teks agar nol di depan tidak hilang.
 * @returns {Promise<Buffer>}
 */
export async function buatTemplate() {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Siswa");
  ws.columns = KOLOM.map((k) => ({ header: k.header, width: k.lebar }));
  ws.getColumn(2).numFmt = "@";
  ws.getRow(1).font = { bold: true };
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/**
 * Membaca sheet pertama menjadi baris mentah (semua nilai teks, di-trim). Header dicocokkan lewat nama tanpa beda
 * huruf, jadi urutan kolom bebas. Baris yang semua selnya kosong dilewati.
 * @param {Buffer} buffer
 * @returns {Promise<Array<{ baris: number, nama: string, nisn: string, kelas: string, jenis_kelamin: string, tahun_ajaran: string }>>}
 */
export async function bacaExcel(buffer) {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buffer);
  } catch {
    throw AppError.badRequest(`File tidak dapat dibaca. ${PESAN_TEMPLATE}`);
  }
  const ws = wb.worksheets[0];
  if (!ws) throw AppError.badRequest(`File tidak dapat dibaca. ${PESAN_TEMPLATE}`);

  // cell.text merangkai rich text, hasil formula, dan angka menjadi teks biasa.
  const teks = (cell) => String(cell.text ?? "").trim();

  const posisi = new Map();
  ws.getRow(1).eachCell((cell, kolom) => posisi.set(teks(cell).toLowerCase(), kolom));
  const hilang = KOLOM.filter((k) => k.wajib && !posisi.has(k.header.toLowerCase())).map((k) => k.header);
  if (hilang.length) throw AppError.badRequest(`Kolom wajib tidak ditemukan: ${hilang.join(", ")}. ${PESAN_TEMPLATE}`);

  const hasil = [];
  for (let r = 2; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const isi = { baris: r };
    for (const k of KOLOM) {
      const kolom = posisi.get(k.header.toLowerCase());
      isi[k.field] = kolom ? teks(row.getCell(kolom)) : "";
    }
    if (KOLOM.every((k) => isi[k.field] === "")) continue;
    hasil.push(isi);
    if (hasil.length > MAKS_BARIS) throw AppError.badRequest(`Maksimal ${MAKS_BARIS} baris per impor.`);
  }
  if (hasil.length === 0) throw AppError.badRequest("File tidak berisi data siswa.");
  return hasil;
}

/** Pesan AppError dari validator yang dipakai ulang, tanpa melempar. */
function pesanError(fn) {
  try {
    return { nilai: fn(), pesan: null };
  } catch (err) {
    if (!err.isOperational) throw err;
    return { nilai: null, pesan: err.message };
  }
}

/**
 * Memeriksa semua baris tanpa menyentuh DB. Nama kelas yang sangat mirip (kunciKelas sama, tahun ajaran sama)
 * digabung: ke kelas yang sudah ada bila ada, selain itu ke penulisan terbanyak di file (seri: yang muncul pertama).
 * @param {Array<{ baris: number, nama: string, nisn: string, kelas: string, jenis_kelamin: string, tahun_ajaran: string }>} barisMentah
 * @param {{ nisnTerdaftar: Set<string>, kelasAda: Array<{ id: number, nama: string, tahun_ajaran: string }>, sekarang: Date }} konteks
 */
export function periksaBaris(barisMentah, { nisnTerdaftar, kelasAda, sekarang }) {
  const jumlahNisn = new Map();
  for (const b of barisMentah) jumlahNisn.set(b.nisn.trim(), (jumlahNisn.get(b.nisn.trim()) ?? 0) + 1);

  // Kelas yang sudah ada per (tahun ajaran, kunci); kembar lama: id terkecil.
  const kelasDb = new Map();
  for (const k of [...kelasAda].sort((a, b) => a.id - b.id)) {
    const kunci = `${k.tahun_ajaran}|${kunciKelas(k.nama)}`;
    if (!kelasDb.has(kunci)) kelasDb.set(kunci, k);
  }

  const diperiksa = barisMentah.map((b) => {
    const masalah = [];
    const nama = b.nama.trim();
    if (nama === "") masalah.push("Nama siswa kosong");
    else if (nama.length < 3) masalah.push("Nama siswa minimal 3 karakter");
    else if (nama.length > 150) masalah.push("Nama siswa maksimal 150 karakter");

    const nisn = b.nisn.trim();
    if (!/^\d{10}$/.test(nisn)) masalah.push("NISN harus terdiri dari 10 digit");
    else if (jumlahNisn.get(nisn) > 1) masalah.push("NISN ganda di file ini");
    else if (nisnTerdaftar.has(nisn)) masalah.push("NISN sudah terdaftar");

    const jenis_kelamin = JENIS_KELAMIN[b.jenis_kelamin.trim().toLowerCase()];
    if (!jenis_kelamin) masalah.push("Pilih Laki-laki atau Perempuan");

    const ta = b.tahun_ajaran.trim() === "" ? { nilai: tahunAjaranBerjalan(sekarang), pesan: null } : pesanError(() => parseTahunAjaran(b.tahun_ajaran));

    const kelasTulis = b.kelas.trim();
    let kunci = null;
    let ada = null;
    if (kelasTulis === "") {
      masalah.push("Kelas kosong");
    } else if (ta.nilai) {
      kunci = `${ta.nilai}|${kunciKelas(kelasTulis)}`;
      ada = kelasDb.get(kunci) ?? null;
      // Kelas yang sudah ada boleh bernama bebas; kelas baru butuh angka tingkat.
      const tingkat = ada ? null : pesanError(() => tingkatDariNama(kelasTulis)).pesan;
      if (tingkat) masalah.push(tingkat);
    }
    if (ta.pesan) masalah.push(ta.pesan);

    return { mentah: b, nama, nisn, jenis_kelamin, tahun_ajaran: ta.nilai, kelasTulis, kunci, ada, masalah };
  });

  // Nama akhir kelas baru: penulisan terbanyak di antara baris valid, seri = yang muncul pertama.
  const ejaan = new Map();
  for (const d of diperiksa) {
    if (d.masalah.length || d.ada) continue;
    const hitung = ejaan.get(d.kunci) ?? new Map();
    hitung.set(d.kelasTulis, (hitung.get(d.kelasTulis) ?? 0) + 1);
    ejaan.set(d.kunci, hitung);
  }
  const namaBaru = new Map(
    [...ejaan].map(([kunci, hitung]) => [kunci, [...hitung].reduce((a, b) => (b[1] > a[1] ? b : a))[0]])
  );

  const perKelas = new Map();
  const hasilBaris = [];
  const untukDisimpan = [];
  for (const d of diperiksa) {
    const valid = d.masalah.length === 0;
    const kelas = valid ? (d.ada?.nama ?? namaBaru.get(d.kunci)) : d.kelasTulis;
    const catatan = [];
    if (valid && !d.ada) catatan.push("Kelas baru");
    if (valid && kelas !== d.kelasTulis) catatan.push(`Digabung ke ${kelas}`);

    hasilBaris.push({
      baris: d.mentah.baris,
      nama: d.nama,
      nisn: d.nisn,
      kelas,
      jenis_kelamin: d.mentah.jenis_kelamin,
      tahun_ajaran: d.tahun_ajaran ?? d.mentah.tahun_ajaran,
      status: valid ? "valid" : "bermasalah",
      masalah: d.masalah,
      catatan
    });
    if (!valid) continue;

    const ringkas = perKelas.get(d.kunci) ?? { nama: kelas, tahun_ajaran: d.tahun_ajaran, jumlah_siswa: 0, baru: !d.ada };
    ringkas.jumlah_siswa += 1;
    perKelas.set(d.kunci, ringkas);
    untukDisimpan.push({
      nama: d.nama,
      nisn: d.nisn,
      jenis_kelamin: d.jenis_kelamin,
      kelas_id: d.ada?.id ?? null,
      kelas_nama: kelas,
      tahun_ajaran: d.tahun_ajaran
    });
  }

  const jumlahValid = untukDisimpan.length;
  return {
    ringkasan: { total: hasilBaris.length, valid: jumlahValid, bermasalah: hasilBaris.length - jumlahValid },
    baris: hasilBaris,
    per_kelas: [...perKelas.values()],
    kelas_baru: [...perKelas.values()]
      .filter((k) => k.baru)
      .map((k) => ({ nama: k.nama, tahun_ajaran: k.tahun_ajaran, tingkat: tingkatDariNama(k.nama) })),
    untukDisimpan
  };
}

/**
 * Data DB yang dibutuhkan periksaBaris: NISN di file yang sudah terdaftar (sekolah mana pun, D22) dan kelas sekolah ini.
 * @param {object} db
 * @param {number} sekolahId
 * @param {Array<{ nisn: string }>} mentah
 */
async function konteksDb(db, sekolahId, mentah) {
  const nisnFile = [...new Set(mentah.map((b) => b.nisn.trim()).filter((n) => /^\d{10}$/.test(n)))];
  const [terdaftar, kelasAda] = await Promise.all([
    nisnFile.length ? db.siswa.findMany({ where: { nisn: { in: nisnFile } }, select: { nisn: true } }) : [],
    db.kelas.findMany({ where: { sekolah_id: sekolahId }, select: { id: true, nama: true, tahun_ajaran: true } })
  ]);
  return { nisnTerdaftar: new Set(terdaftar.map((s) => s.nisn)), kelasAda, sekarang: new Date() };
}

/**
 * Langkah "Lanjutkan": memeriksa file tanpa menyimpan apa pun.
 * @param {object} db
 * @param {number} sekolahId
 * @param {Buffer} buffer
 */
export async function pratinjauImpor(db, sekolahId, buffer) {
  const mentah = await bacaExcel(buffer);
  const { untukDisimpan: _, ...hasil } = periksaBaris(mentah, await konteksDb(db, sekolahId, mentah));
  return hasil;
}

/**
 * Langkah "Konfirmasi Impor": file yang sama diperiksa ulang, lalu kelas baru dan siswa valid disimpan dalam satu
 * transaksi. Bila satu tulisan gagal (misalnya NISN baru saja didaftarkan), tidak ada yang tersimpan.
 * @param {object} db Prisma client; transaction client juga diterima (test)
 * @param {number} sekolahId
 * @param {Buffer} buffer
 */
export async function simpanImpor(db, sekolahId, buffer) {
  const mentah = await bacaExcel(buffer);

  const tulis = async (tx) => {
    const hasil = periksaBaris(mentah, await konteksDb(tx, sekolahId, mentah));
    const idKelasBaru = new Map();
    for (const k of hasil.kelas_baru) {
      const dibuat = await tx.kelas.create({ data: { ...k, sekolah_id: sekolahId } });
      idKelasBaru.set(`${k.tahun_ajaran}|${k.nama}`, dibuat.id);
    }
    if (hasil.untukDisimpan.length) {
      await tx.siswa.createMany({
        data: hasil.untukDisimpan.map((s) => ({
          nama: s.nama,
          nisn: s.nisn,
          jenis_kelamin: s.jenis_kelamin,
          sekolah_id: sekolahId,
          kelas_id: s.kelas_id ?? idKelasBaru.get(`${s.tahun_ajaran}|${s.kelas_nama}`)
        }))
      });
    }
    return hasil;
  };

  let hasil;
  try {
    hasil = db.$transaction ? await db.$transaction(tulis, { timeout: 30_000 }) : await tulis(db);
  } catch (err) {
    if (err.code === "P2002" || err.code === "P2003") {
      throw AppError.conflict("Data siswa berubah saat impor. Unggah ulang file untuk memeriksa kembali.");
    }
    throw err;
  }

  return {
    siswa_ditambahkan: hasil.untukDisimpan.length,
    bermasalah: hasil.ringkasan.bermasalah,
    per_kelas: hasil.per_kelas,
    kelas_baru: hasil.kelas_baru,
    total_setelah_impor: await getRingkasan(db, sekolahId)
  };
}