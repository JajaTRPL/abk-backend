import { test, after } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import jwt from "jsonwebtoken";
import { createApp } from "../src/app.js";
import { prisma } from "../src/lib/prisma.js";
import { config } from "../src/config/index.js";
import { buatPdf, susunLaporan } from "../src/services/sekolah/sekolahEksporHasil.js";
import { teksLevel1 } from "../src/services/sekolah/teksHasil.js";
import { validasiBodyEksporHasil, validasiBodyEksporSesi } from "../src/validators/sekolah/sekolahHasil.js";

after(() => prisma.$disconnect());

/** Semua teks di dalam isi pdfmake, digabung agar mudah dicari. */
function teks(node) {
  if (node === null || node === undefined) return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(teks).join("\n");
  if (typeof node === "object") return Object.values(node).map(teks).join("\n");
  return "";
}

const TES1 = { id: 1, nama: "Skrining Awal", level: 1 };
const DEPRESI = { id: 5, nama: "Instrumen Lanjutan Depresi", level: 2 };
const ZAT = { id: 10, nama: "Instrumen Lanjutan Penggunaan Zat", level: 2 };

function detail(over = {}) {
  const perlu = over.perlu_tindak_lanjut ?? true;
  return {
    id: 5,
    siswa: { nama: "Citra Maharani", nisn: "0000000005", kelas: "4A" },
    sesi: { id: 7, nama: "Skrining Contoh Hasil (Seed)", kode: "HSLDMO", tanggal_pelaksanaan: "2026-09-24" },
    responden: { nama: "Dewi Kartika", hubungan: "orang_tua", nomor_hp: "081211110005", nomor_wa: "6281211110005" },
    status: "selesai",
    perlu_tindak_lanjut: perlu,
    teks_level_1: teksLevel1(perlu),
    hasil_kategori: Array.from({ length: 12 }, (_, i) => ({
      kategori: { id: i + 1, nama: i === 3 ? "Depresi" : `Domain ${i + 1}`, urutan: i + 1 },
      skor_tertinggi: i === 3 && perlu ? 3 : 0,
      skor_tertinggi_teks: i === 3 && perlu ? "Sedang" : "Tidak sama sekali",
      ambang_batas: 2,
      terindikasi: i === 3 && perlu,
      deskripsi: null,
      rekomendasi: null
    })),
    hasil_tes: perlu
      ? [
          {
            tes: { id: 5, nama: DEPRESI.nama }, selesai: true, metode_skoring: "t_score", total_skor: 36, skor_prorata: 36,
            rata_rata: null, t_score: 68.7, kategori_hasil: "Sedang", deskripsi_hasil: "Arti kategori Sedang.", rekomendasi_hasil: "Rekomendasi kategori Sedang."
          },
          {
            tes: { id: 10, nama: ZAT.nama }, selesai: true, metode_skoring: "per_item", total_skor: 3, skor_prorata: null,
            rata_rata: null, t_score: null, kategori_hasil: null, deskripsi_hasil: null, rekomendasi_hasil: null
          }
        ]
      : [],
    jawaban: [
      { tes: TES1, nomor_urut: 1, teks: "Butir L1", opsi: { label: "0", teks: "Tidak sama sekali", skor: 0 } },
      { tes: DEPRESI, nomor_urut: 1, teks: "Merasa sedih", opsi: { label: "4", teks: "Sering", skor: 4 } },
      { tes: ZAT, nomor_urut: 1, teks: "Minum alkohol", opsi: { label: "TT", teks: "Tidak tahu", skor: null } }
    ],
    ...over
  };
}

test("susunLaporan memuat identitas, tabel 12 domain, teks Level 1, dan bagian Level 2", () => {
  const isi = teks(susunLaporan(detail(), { nama: "SD Demo" }));

  for (const harus of [
    "Laporan Hasil Skrining", "SD Demo", "Citra Maharani", "0000000005", "4A", "HSLDMO", "24 September 2026",
    "Level 1: Skrining Awal", "XII", "Perlu Tindak Lanjut", "Tidak Perlu Tindak Lanjut",
    "Apa arti dari hasil ini?", teksLevel1(true).arti, "Rekomendasi Langkah Selanjutnya", teksLevel1(true).rekomendasi,
    "Level 2: Depresi", "Merasa sedih", "Sering", "Total Skor Mentah", "T-Score", "68.7", "Kategori Hasil", "Sedang",
    "Arti kategori Sedang.", "Rekomendasi kategori Sedang.",
    "Level 2: Penggunaan Zat", "Tidak tahu",
    "Perlu Tindak Lanjut Lebih Lanjut", "Dewi Kartika", "Orang Tua", "081211110005", "Penting:"
  ]) {
    assert.ok(isi.includes(harus), `tidak ada: ${harus}`);
  }
  assert.equal(isi.includes("Instrumen Lanjutan"), false);
  // Jawaban Level 1 tidak dicetak sebagai tabel soal.
  assert.equal(isi.includes("Butir L1"), false);
});

test("susunLaporan: tanpa tindak lanjut menyembunyikan rekomendasi Level 1 dan tidak punya bagian Level 2", () => {
  const isi = teks(susunLaporan(detail({ perlu_tindak_lanjut: false }), { nama: "SD Demo" }));
  assert.ok(isi.includes(teksLevel1(false).arti));
  assert.equal(isi.includes("Rekomendasi Langkah Selanjutnya"), false);
  assert.equal(isi.includes("Level 2:"), false);
  assert.ok(isi.includes("Tidak Memerlukan Tindak Lanjut"));
});

test("susunLaporan: instrumen per item tidak menampilkan T-Score", () => {
  const isi = susunLaporan(detail(), { nama: "SD Demo" });
  const bagianZat = teks(isi.slice(isi.findIndex((n) => teks(n).includes("Level 2: Penggunaan Zat"))));
  assert.equal(bagianZat.split("Perlu Tindak Lanjut Lebih Lanjut")[0].includes("T-Score"), false);
});

test("buatPdf menghasilkan file PDF dengan nomor halaman", async () => {
  const buf = await buatPdf(susunLaporan(detail(), { nama: "SD Demo" }));
  assert.equal(buf.subarray(0, 5).toString(), "%PDF-");
  assert.ok(buf.length > 1000);
});

test("validasi body ekspor: hasil_ids opsional, sesi_ids 1 sampai 10", () => {
  assert.deepEqual(validasiBodyEksporHasil({}), { hasil_ids: undefined });
  assert.deepEqual(validasiBodyEksporHasil({ hasil_ids: [] }), { hasil_ids: undefined });
  assert.deepEqual(validasiBodyEksporHasil({ hasil_ids: [3, "4", 3] }), { hasil_ids: [3, 4] });
  for (const salah of [["x"], [0], "1,2", [1.5]]) {
    assert.throws(() => validasiBodyEksporHasil({ hasil_ids: salah }), { statusCode: 400, message: "Daftar hasil yang dipilih tidak valid." });
  }

  assert.deepEqual(validasiBodyEksporSesi({ sesi_ids: [2, "1", 2] }), { sesi_ids: [2, 1] });
  const PESAN = "Pilih 1 sampai 10 sesi untuk diekspor.";
  for (const salah of [undefined, [], Array.from({ length: 11 }, (_, i) => i + 1)]) {
    assert.throws(() => validasiBodyEksporSesi({ sesi_ids: salah }), { statusCode: 400, message: PESAN });
  }
  assert.throws(() => validasiBodyEksporSesi({ sesi_ids: ["x"] }), { statusCode: 400, message: "Daftar sesi yang dipilih tidak valid." });
});

// --- Rute

const testConfig = { env: "test", isDevelopment: false, corsOrigin: ["http://localhost:3000"], jwt: config.jwt };
const tanda = (payload) => jwt.sign(payload, config.jwt.secret, { expiresIn: "1h" });
const tokenSekolah = tanda({ id: 10, role: "SEKOLAH", email: "sekolah@demo.test" });
const tokenAdmin = tanda({ id: 1, role: "SUPER_ADMIN", email: "admin@demo.test" });

async function denganServer(fn) {
  const server = createApp({ config: testConfig, cekDatabase: async () => {} }).listen(0);
  await once(server, "listening");
  try {
    await fn(`http://127.0.0.1:${server.address().port}`);
  } finally {
    server.close();
  }
}

function mock(ganti) {
  const asli = [];
  for (const [model, methods] of Object.entries(ganti)) {
    for (const [nama, fn] of Object.entries(methods)) {
      asli.push([model, nama, prisma[model][nama]]);
      prisma[model][nama] = fn;
    }
  }
  return () => asli.forEach(([model, nama, fn]) => (prisma[model][nama] = fn));
}

const sekolahAktif = { sekolah: { findUnique: async () => ({ id: 10, aktif: true, nama: "SD Demo" }) } };
const kirim = (base, method, path, body, token = tokenSekolah) =>
  fetch(`${base}/api/sekolah${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body)
  });

test("GET /api/sekolah/hasil/:id/ekspor mengirim PDF sebagai lampiran", async () => {
  const pulihkan = mock({
    ...sekolahAktif,
    hasil_skrining: {
      findFirst: async () => ({
        id: 5,
        nama_responden: "Dewi Kartika",
        hubungan_responden: "orang_tua",
        nomor_hp_responden: "081211110005",
        waktu_mulai: new Date(),
        waktu_selesai: new Date(),
        selesai: true,
        kesimpulan: null,
        siswa: { nama: "Citra Maharani", nisn: "0000000005", kelas: { nama: "4A" } },
        sesi_skrining: { id: 7, nama: "Skrining", kode: "HSLDMO", tanggal_pelaksanaan: new Date("2026-09-24T00:00:00Z") },
        hasil_kategori: [],
        hasil_tes: [],
        jawaban_siswa: []
      })
    }
  });
  try {
    await denganServer(async (base) => {
      const res = await kirim(base, "GET", "/hasil/5/ekspor");
      assert.equal(res.status, 200);
      assert.equal(res.headers.get("content-type"), "application/pdf");
      assert.equal(res.headers.get("content-disposition"), 'attachment; filename="hasil-HSLDMO-citra-maharani.pdf"');
      assert.equal(Buffer.from(await res.arrayBuffer()).subarray(0, 5).toString(), "%PDF-");
    });
  } finally {
    pulihkan();
  }
});

test("rute ekspor: body salah 400, sesi sekolah lain 404, peran lain 403", async () => {
  const pulihkan = mock({ ...sekolahAktif, sesi_skrining: { findFirst: async () => null, findMany: async () => [] } });
  try {
    await denganServer(async (base) => {
      assert.equal((await kirim(base, "POST", "/sesi/ekspor", { sesi_ids: [] })).status, 400);
      assert.equal((await kirim(base, "POST", "/sesi/7/hasil/ekspor", { hasil_ids: ["x"] })).status, 400);

      const lain = await kirim(base, "POST", "/sesi/7/hasil/ekspor", {});
      assert.equal(lain.status, 404);
      assert.equal((await lain.json()).message, "Sesi skrining tidak ditemukan.");
      assert.equal((await kirim(base, "POST", "/sesi/ekspor", { sesi_ids: [7] })).status, 404);

      assert.equal((await kirim(base, "GET", "/hasil/5/ekspor", undefined, tokenAdmin)).status, 403);
      assert.equal((await kirim(base, "POST", "/sesi/ekspor", { sesi_ids: [7] }, tokenAdmin)).status, 403);
    });
  } finally {
    pulihkan();
  }
});
