import { test, after } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import jwt from "jsonwebtoken";
import ExcelJS from "exceljs";
import { createApp } from "../src/app.js";
import { prisma } from "../src/lib/prisma.js";
import { config } from "../src/config/index.js";

after(() => prisma.$disconnect());

const testConfig = { env: "test", isDevelopment: false, corsOrigin: ["http://localhost:3000"], jwt: config.jwt };
const tanda = (payload) => jwt.sign(payload, config.jwt.secret, { expiresIn: "1h" });
const tokenSekolah = tanda({ id: 10, role: "SEKOLAH", email: "sekolah@demo.test" });
const tokenAdmin = tanda({ id: 1, role: "SUPER_ADMIN", email: "admin@demo.test" });
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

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

const sekolahAktif = { sekolah: { findUnique: async () => ({ id: 10, aktif: true }) } };

async function fileXlsx() {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Siswa");
  ws.addRow(["Nama Lengkap", "NISN", "Kelas", "Jenis Kelamin"]);
  ws.addRow(["Andi Pratama", "0001234561", "5A", "Laki-laki"]);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

function kirim(base, path, { isi, nama = "data-siswa.xlsx", tipe = XLSX, token = tokenSekolah } = {}) {
  const body = new FormData();
  if (isi) body.append("file", new Blob([isi], { type: tipe }), nama);
  return fetch(`${base}/api/sekolah/siswa/impor${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body
  });
}

test("GET /api/sekolah/siswa/impor/template mengunduh file .xlsx", async () => {
  const pulihkan = mock(sekolahAktif);
  try {
    await denganServer(async (base) => {
      const res = await fetch(`${base}/api/sekolah/siswa/impor/template`, { headers: { Authorization: `Bearer ${tokenSekolah}` } });
      assert.equal(res.status, 200);
      assert.equal(res.headers.get("content-type"), XLSX);
      assert.match(res.headers.get("content-disposition"), /attachment; filename="template-impor-siswa\.xlsx"/);
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(Buffer.from(await res.arrayBuffer()));
      assert.equal(wb.worksheets[0].getCell("A1").text, "Nama Lengkap");
    });
  } finally {
    pulihkan();
  }
});

test("POST /api/sekolah/siswa/impor/pratinjau memeriksa file tanpa menyimpan", async () => {
  let ditulis = false;
  const pulihkan = mock({
    ...sekolahAktif,
    siswa: { findMany: async () => [], createMany: async () => (ditulis = true) },
    kelas: { findMany: async () => [{ id: 1, nama: "5A", tahun_ajaran: "2026/2027" }], create: async () => (ditulis = true) }
  });
  try {
    await denganServer(async (base) => {
      const res = await kirim(base, "/pratinjau", { isi: await fileXlsx() });
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.message, "Validasi data impor selesai.");
      assert.deepEqual(body.data.ringkasan, { total: 1, valid: 1, bermasalah: 0 });
      assert.equal(body.data.baris[0].status, "valid");
      assert.equal(ditulis, false);
    });
  } finally {
    pulihkan();
  }
});

test("rute impor menolak tanpa file, bukan .xlsx, dan file lebih dari 5 MB", async () => {
  const pulihkan = mock(sekolahAktif);
  try {
    await denganServer(async (base) => {
      const tanpa = await kirim(base, "/pratinjau");
      assert.equal(tanpa.status, 400);
      assert.equal((await tanpa.json()).message, "File Excel wajib diunggah.");

      const csv = await kirim(base, "", { isi: Buffer.from("a,b"), nama: "data.csv", tipe: "text/csv" });
      assert.equal(csv.status, 400);
      assert.equal((await csv.json()).message, "Hanya file .xlsx yang didukung.");

      const besar = await kirim(base, "/pratinjau", { isi: Buffer.alloc(5 * 1024 * 1024 + 1) });
      assert.equal(besar.status, 413);
      assert.equal((await besar.json()).message, "Ukuran file maksimal 5 MB.");
    });
  } finally {
    pulihkan();
  }
});

test("rute impor menolak token selain SEKOLAH (403)", async () => {
  await denganServer(async (base) => {
    assert.equal((await kirim(base, "/pratinjau", { isi: await fileXlsx(), token: tokenAdmin })).status, 403);
    const template = await fetch(`${base}/api/sekolah/siswa/impor/template`, { headers: { Authorization: `Bearer ${tokenAdmin}` } });
    assert.equal(template.status, 403);
  });
});
