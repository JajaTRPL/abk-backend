/**
 * Seed Hasil Skrining Contoh untuk uji end-to-end (Postman).
 * Jawaban dikirim lewat layanan skrining yang sama dengan alur orang tua, jadi skor, T-Score,
 * kategori, dan snapshot dihitung oleh kode aplikasi, bukan ditulis tangan.
 * Aman dijalankan berulang: siswa yang sudah punya hasil di sesi contoh dilewati.
 */

import * as skrining from "../src/services/public/skriningOrangTua.js";

export const SESI_CONTOH = {
  nama: "Skrining Contoh Hasil (Seed)",
  kode: "HSLDMO",
  tanggal_pelaksanaan: new Date("2026-11-20"),
  status: "aktif"
};

/**
 * Skor Level 2 per soal, urut nomor_urut. null = opsi tanpa skor ("Tidak tahu" Penggunaan Zat).
 * Hasil yang diharapkan ditulis di komentar; dihitung oleh skoringLanjutan.js.
 */
const L2 = {
  // 10 x 15 / 13 = 11,54 -> prorata 12 -> Sedang
  "Instrumen Lanjutan Gejala Somatik": [2, 1, 1, 0, 0, 1, 0, 1, 0, 1, 1, 2, 0],
  // total 23, belum ada kategori (PDF: belum tervalidasi untuk anak)
  "Instrumen Lanjutan Gangguan Tidur": [3, 3, 2, 4, 3, 3, 2, 3],
  // 13 / 8 = 1,63 -> 2 -> Sedang
  "Instrumen Lanjutan Inatensi": [2, 2, 1, 2, 2, 1, 2, 1],
  // 4 / 6 = 0,67 -> 1 -> Ringan - Sedang; soal 7 tidak dihitung
  "Instrumen Lanjutan Iritabilitas": [1, 1, 0, 1, 0, 1, 2],
  // contoh Figma: 36 -> T 68,7 -> Sedang
  "Instrumen Lanjutan Depresi": [4, 3, 3, 3, 4, 4, 3, 2, 4, 3, 3],
  // 20 -> T 72,7 -> Parah
  "Instrumen Lanjutan Kemarahan": [4, 4, 4, 4, 4],
  // 22 -> T 57,1 -> Ringan
  "Instrumen Lanjutan Kecemasan": [2, 3, 2, 3, 2, 2, 2, 2, 2, 2],
  // total 7 -> Kemungkinan tinggi
  "Instrumen Lanjutan Mania": [2, 1, 2, 1, 1],
  // per item, tanpa kategori instrumen
  "Instrumen Lanjutan Penggunaan Zat": [1, 0, null, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0]
};

/**
 * Satu siswa per skenario. `level1`: skor per nomor soal Level 1 (lainnya 0).
 * `tahap`: "selesai" (semua dikirim), "level2_tertunda" (Level 1 dikirim saja), "level1_sebagian".
 */
export const SKENARIO = [
  { nisn: "0000000003", nama: "Andi Pratama", jenis_kelamin: "L", tahap: "selesai", level1: {},
    responden: ["Siti Aminah", "081211110003", "orang_tua"] },
  { nisn: "0000000004", nama: "Bunga Lestari", jenis_kelamin: "P", tahap: "selesai", level1: { 14: 1 },
    responden: ["Rudi Hartono", "081211110004", "orang_tua"] },
  { nisn: "0000000005", nama: "Citra Maharani", jenis_kelamin: "P", tahap: "selesai", level1: { 5: 3, 6: 2 },
    responden: ["Dewi Kartika", "081211110005", "orang_tua"] },
  { nisn: "0000000006", nama: "Dimas Saputra", jenis_kelamin: "L", tahap: "selesai", level1: { 1: 2, 2: 1, 3: 3 },
    responden: ["Agus Salim", "081211110006", "wali"] },
  { nisn: "0000000007", nama: "Eka Wulandari", jenis_kelamin: "P", tahap: "selesai", level1: { 4: 2, 7: 2 },
    responden: ["Nur Hidayah", "081211110007", "orang_tua"] },
  { nisn: "0000000008", nama: "Fajar Nugroho", jenis_kelamin: "L", tahap: "selesai",
    level1: { 8: 3, 9: 2, 11: 2, 12: 3 }, responden: ["Bambang Wijaya", "081211110008", "orang_tua"] },
  { nisn: "0000000009", nama: "Gita Permata", jenis_kelamin: "P", tahap: "selesai", level1: { 20: 2 },
    responden: ["Sri Wahyuni", "081211110009", "lainnya"] },
  { nisn: "0000000010", nama: "Hendra Kurniawan", jenis_kelamin: "L", tahap: "level2_tertunda", level1: { 5: 2 },
    responden: ["Joko Susilo", "081211110010", "orang_tua"] },
  { nisn: "0000000011", nama: "Intan Safitri", jenis_kelamin: "P", tahap: "level1_sebagian", level1: {},
    responden: ["Rina Marlina", "081211110011", "orang_tua"] }
];

/**
 * Memilih opsi berdasarkan skor lalu menyimpannya lewat autosave.
 * @param {object} db
 * @param {string} token
 * @param {{ id: number, opsi_jawaban: Array<{ id: number, skor: number|null }> }} p
 * @param {number|null} skor
 */
async function jawab(db, token, p, skor) {
  const opsi = p.opsi_jawaban.find((o) => o.skor === skor);
  if (!opsi) throw new Error(`Soal ${p.id} tidak punya opsi berskor ${skor}.`);
  await skrining.simpanJawaban(db, token, { pertanyaan_id: p.id, opsi_jawaban_id: opsi.id });
}

/** @param {object} db @param {number} tes_skrining_id */
function soalTes(db, tes_skrining_id) {
  return db.pertanyaan.findMany({
    where: { tes_skrining_id, aktif: true },
    include: { opsi_jawaban: true },
    orderBy: { nomor_urut: "asc" }
  });
}

/**
 * @param {object} db
 * @param {{ sesi: object, kelas: object, sekolah: object, level1: Array<object> }} ctx
 * @param {(typeof SKENARIO)[number]} s
 */
async function jalankanSkenario(db, ctx, s) {
  const siswa = await db.siswa.upsert({
    where: { nisn: s.nisn },
    update: {},
    create: {
      nisn: s.nisn, nama: s.nama, jenis_kelamin: s.jenis_kelamin, tanggal_lahir: new Date("2017-05-01"),
      sekolah_id: ctx.sekolah.id, kelas_id: ctx.kelas.id
    }
  });

  const ada = await db.hasil_skrining.findUnique({
    where: { siswa_id_sesi_skrining_id: { siswa_id: siswa.id, sesi_skrining_id: ctx.sesi.id } }
  });
  if (ada) return;

  const [nama_responden, nomor_hp_responden, hubungan_responden] = s.responden;
  const { token } = await skrining.mulaiSkrining(db, {
    kode: ctx.sesi.kode, siswa_id: siswa.id, nama_responden, nomor_hp_responden, hubungan_responden,
    persetujuan: true
  });

  const level1 = s.tahap === "level1_sebagian" ? ctx.level1.slice(0, 10) : ctx.level1;
  for (const p of level1) await jawab(db, token, p, s.level1[p.nomor_urut] ?? 0);
  if (s.tahap === "level1_sebagian") return;

  await skrining.submitLevel1(db, token);
  if (s.tahap === "level2_tertunda") return;

  // Dashboard sudah urut dan membuka satu per satu, jadi dikerjakan sesuai urutannya.
  const dash = await skrining.getDashboardTindakLanjut(db, token);
  for (const { tes_skrining_id } of dash.daftar_instrumen) {
    const tes = await db.tes_skrining.findUnique({ where: { id: tes_skrining_id }, select: { nama: true } });
    const skor = L2[tes.nama];
    if (!skor) throw new Error(`Seed contoh belum punya jawaban untuk ${tes.nama}.`);
    const soal = await soalTes(db, tes_skrining_id);
    for (const [i, p] of soal.entries()) await jawab(db, token, p, skor[i]);
    await skrining.submitLanjutan(db, token, tes_skrining_id);
  }
}

/**
 * Membuat sesi contoh beserta hasil skrining per skenario. Jalankan setelah jalankanSeed.
 * @param {object} db Prisma client atau transaction client
 * @param {{ sekolah: { npsn: string }, kelas: { nama: string, tahun_ajaran: string }, tes: Array<object> }} data
 */
export async function jalankanSeedContoh(db, data) {
  const sekolah = await db.sekolah.findUnique({ where: { npsn: data.sekolah.npsn } });
  const kelas = await db.kelas.findFirst({
    where: { sekolah_id: sekolah.id, nama: data.kelas.nama, tahun_ajaran: data.kelas.tahun_ajaran }
  });
  const tesL1 = await db.tes_skrining.findFirst({ where: { nama: data.tes.find((t) => t.level === 1).nama } });

  const sesi = await db.sesi_skrining.upsert({
    where: { kode: SESI_CONTOH.kode },
    update: {},
    create: { ...SESI_CONTOH, sekolah_id: sekolah.id, tes_skrining_id: tesL1.id }
  });
  const ctx = { sesi, kelas, sekolah, level1: await soalTes(db, tesL1.id) };

  // Satu transaksi per siswa agar skenario yang gagal tidak tertinggal setengah jadi.
  const atomik = db.$transaction ? (fn) => db.$transaction(fn, { timeout: 30_000 }) : (fn) => fn(db);
  for (const s of SKENARIO) await atomik((tx) => jalankanSkenario(tx, ctx, s));
}
