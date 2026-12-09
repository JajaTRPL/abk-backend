import { test } from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { bacaExcel, buatTemplate, periksaBaris } from "../src/services/sekolah/sekolahImporSiswa.js";

// 9 Desember 2026 → tahun ajaran berjalan 2026/2027.
const SEKARANG = new Date("2026-12-09T08:00:00Z");
const TA = "2026/2027";
const KELAS_ADA = [
  { id: 1, nama: "5A", tahun_ajaran: TA },
  { id: 2, nama: "6A", tahun_ajaran: TA },
  { id: 3, nama: "6B", tahun_ajaran: "2025/2026" }
];

let n = 1;
/** Baris mentah seperti hasil bacaExcel; nomor baris Excel mulai 2 (baris 1 = header). */
function baris(over = {}) {
  n += 1;
  return { baris: n, nama: "Siswa Uji", nisn: String(1000000000 + n), kelas: "5A", jenis_kelamin: "Laki-laki", tahun_ajaran: "", ...over };
}

const periksa = (rows, opsi = {}) =>
  periksaBaris(rows, { nisnTerdaftar: new Set(), kelasAda: KELAS_ADA, sekarang: SEKARANG, ...opsi });

test("periksaBaris menandai setiap jenis masalah dengan pesan dari desain", () => {
  const h = periksa([
    baris({ nama: "" }),
    baris({ nisn: "12345" }),
    baris({ nisn: "0001234561" }),
    baris({ jenis_kelamin: "Pria" }),
    baris({ kelas: "" }),
    baris({ kelas: "Melati" }),
    baris({ kelas: "7A" }),
    baris({ tahun_ajaran: "2026-2027" })
  ], { nisnTerdaftar: new Set(["0001234561"]) });

  assert.deepEqual(h.baris.map((b) => b.masalah[0]), [
    "Nama siswa kosong",
    "NISN harus terdiri dari 10 digit",
    "NISN sudah terdaftar",
    "Pilih Laki-laki atau Perempuan",
    "Kelas kosong",
    'Nama kelas "Melati" tidak diawali angka tingkat. Awali dengan angka 1–6, contoh: 5A atau 6B.',
    'Tingkat 7 pada kelas "7A" di luar jenjang SD. Gunakan angka 1–6.',
    "Tahun ajaran harus berformat YYYY/YYYY dengan tahun berurutan, contoh 2026/2027."
  ]);
  assert.ok(h.baris.every((b) => b.status === "bermasalah"));
  assert.deepEqual(h.ringkasan, { total: 8, valid: 0, bermasalah: 8 });
  assert.deepEqual(h.untukDisimpan, []);
});

test("periksaBaris: nama terlalu pendek, beberapa masalah sekaligus, dan jenis kelamin tanpa beda huruf", () => {
  const h = periksa([
    baris({ nama: "Al", nisn: "12", jenis_kelamin: "pria" }),
    baris({ jenis_kelamin: "perempuan" }),
    baris({ jenis_kelamin: " LAKI-LAKI " })
  ]);
  assert.deepEqual(h.baris[0].masalah, [
    "Nama siswa minimal 3 karakter",
    "NISN harus terdiri dari 10 digit",
    "Pilih Laki-laki atau Perempuan"
  ]);
  assert.deepEqual(h.untukDisimpan.map((s) => s.jenis_kelamin), ["P", "L"]);
});

test("periksaBaris: NISN yang muncul lebih dari sekali di file menandai semua barisnya", () => {
  const h = periksa([baris({ nisn: "0009999999" }), baris(), baris({ nisn: "0009999999" })]);
  assert.deepEqual(h.baris.map((b) => b.status), ["bermasalah", "valid", "bermasalah"]);
  assert.equal(h.baris[0].masalah[0], "NISN ganda di file ini");
  assert.equal(h.baris[2].masalah[0], "NISN ganda di file ini");
});

test("periksaBaris menggabungkan nama kelas yang sangat mirip ke kelas yang sudah ada", () => {
  const h = periksa([baris({ kelas: "5A" }), baris({ kelas: "5 A" }), baris({ kelas: "Kelas 5a" }), baris({ kelas: "6-a" })]);

  assert.deepEqual(h.baris.map((b) => b.kelas), ["5A", "5A", "5A", "6A"]);
  assert.deepEqual(h.baris.map((b) => b.catatan), [[], ["Digabung ke 5A"], ["Digabung ke 5A"], ["Digabung ke 6A"]]);
  assert.ok(h.baris.every((b) => b.status === "valid" && b.tahun_ajaran === TA));
  assert.deepEqual(h.per_kelas, [
    { nama: "5A", tahun_ajaran: TA, jumlah_siswa: 3, baru: false },
    { nama: "6A", tahun_ajaran: TA, jumlah_siswa: 1, baru: false }
  ]);
  assert.deepEqual(h.kelas_baru, []);
  assert.deepEqual(h.untukDisimpan.map((s) => s.kelas_id), [1, 1, 1, 2]);
});

test("periksaBaris: kelas baru memakai penulisan terbanyak, seri memakai yang muncul pertama", () => {
  const h = periksa([
    baris({ kelas: "6 b" }), // kelas 6B hanya ada di 2025/2026, jadi baru untuk 2026/2027
    baris({ kelas: "6B" }),
    baris({ kelas: "6B" }),
    baris({ kelas: "4 C" }),
    baris({ kelas: "4c" })
  ]);
  assert.deepEqual(h.baris.map((b) => b.kelas), ["6B", "6B", "6B", "4 C", "4 C"]);
  assert.deepEqual(h.baris[0].catatan, ["Kelas baru", "Digabung ke 6B"]);
  assert.deepEqual(h.baris[1].catatan, ["Kelas baru"]);
  assert.deepEqual(h.kelas_baru, [
    { nama: "6B", tahun_ajaran: TA, tingkat: 6 },
    { nama: "4 C", tahun_ajaran: TA, tingkat: 4 }
  ]);
  assert.ok(h.per_kelas.every((k) => k.baru));
  assert.ok(h.untukDisimpan.every((s) => s.kelas_id === null));
});

test("periksaBaris: tahun ajaran dari file dipakai, kelas tanpa angka boleh bila sudah ada di DB", () => {
  const h = periksa(
    [baris({ kelas: "6B", tahun_ajaran: "2025/2026" }), baris({ kelas: "melati" })],
    { kelasAda: [...KELAS_ADA, { id: 9, nama: "Melati", tahun_ajaran: TA }] }
  );
  assert.deepEqual(h.baris.map((b) => [b.status, b.kelas, b.tahun_ajaran]), [
    ["valid", "6B", "2025/2026"],
    ["valid", "Melati", TA]
  ]);
  assert.deepEqual(h.untukDisimpan.map((s) => s.kelas_id), [3, 9]);
});

test("periksaBaris: baris bermasalah tidak masuk per_kelas maupun kelas_baru", () => {
  const h = periksa([baris({ kelas: "3A", nisn: "1" }), baris({ kelas: "5A" })]);
  assert.deepEqual(h.kelas_baru, []);
  assert.deepEqual(h.per_kelas, [{ nama: "5A", tahun_ajaran: TA, jumlah_siswa: 1, baru: false }]);
  assert.deepEqual(h.ringkasan, { total: 2, valid: 1, bermasalah: 1 });
});


/** Membuat buffer .xlsx dari baris (baris pertama = header). */
async function xlsx(rows, { formatSel } = {}) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Siswa");
  for (const r of rows) ws.addRow(r);
  formatSel?.(ws);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

const HEADER = ["Nama Lengkap", "NISN", "Kelas", "Jenis Kelamin", "Tahun Ajaran"];

test("buatTemplate menghasilkan header yang bisa dibaca kembali oleh bacaExcel", async () => {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await buatTemplate());
  const ws = wb.worksheets[0];
  assert.deepEqual(ws.getRow(1).values.slice(1), HEADER);
  // Kolom NISN berformat teks agar nol di depan tidak hilang.
  assert.equal(ws.getColumn(2).numFmt, "@");
});

test("bacaExcel membaca baris, header tanpa beda huruf/urutan, dan melewati baris kosong", async () => {
  const buf = await xlsx([
    ["kelas", " NAMA LENGKAP ", "nisn", "Jenis Kelamin"],
    ["5A", "Andi", "0001234561", "Laki-laki"],
    [],
    ["5 B", "  Citra ", "0001234562", "Perempuan"]
  ]);
  assert.deepEqual(await bacaExcel(buf), [
    { baris: 2, nama: "Andi", nisn: "0001234561", kelas: "5A", jenis_kelamin: "Laki-laki", tahun_ajaran: "" },
    { baris: 4, nama: "Citra", nisn: "0001234562", kelas: "5 B", jenis_kelamin: "Perempuan", tahun_ajaran: "" }
  ]);
});

test("bacaExcel membaca sel angka, rich text, dan formula sebagai teks", async () => {
  const buf = await xlsx([HEADER, ["Andi", 1234561, 5, "Laki-laki", "2026/2027"]], {
    formatSel: (ws) => {
      ws.getCell("A2").value = { richText: [{ text: "An" }, { text: "di" }] };
      ws.getCell("C2").value = { formula: '"5"&"A"', result: "5A" };
    }
  });
  const [b] = await bacaExcel(buf);
  assert.equal(b.nama, "Andi");
  // Sel angka kehilangan nol di depan; dibiarkan agar periksaBaris menandainya.
  assert.equal(b.nisn, "1234561");
  assert.equal(b.kelas, "5A");
  assert.equal(b.tahun_ajaran, "2026/2027");
});

test("bacaExcel menolak file rusak, header hilang, tanpa data, dan lebih dari 1000 baris", async () => {
  await assert.rejects(bacaExcel(Buffer.from("bukan excel")), {
    statusCode: 400,
    message: "File tidak dapat dibaca. Gunakan template Excel yang disediakan."
  });
  await assert.rejects(bacaExcel(await xlsx([["Nama Lengkap", "Kelas"], ["Andi", "5A"]])), {
    statusCode: 400,
    message: "Kolom wajib tidak ditemukan: NISN, Jenis Kelamin. Gunakan template Excel yang disediakan."
  });
  await assert.rejects(bacaExcel(await xlsx([HEADER, []])), { statusCode: 400, message: "File tidak berisi data siswa." });

  const banyak = [HEADER, ...Array.from({ length: 1001 }, (_, i) => [`Siswa ${i}`, "0000000001", "5A", "Laki-laki"])];
  await assert.rejects(bacaExcel(await xlsx(banyak)), { statusCode: 400, message: "Maksimal 1000 baris per impor." });
});