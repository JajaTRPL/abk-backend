import { test, after } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import jwt from "jsonwebtoken";
import { createApp } from "../src/app.js";
import { prisma } from "../src/lib/prisma.js";
import { config } from "../src/config/index.js";

after(() => prisma.$disconnect());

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

/** Mengganti method prisma sementara; mengembalikan fungsi pemulih. */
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

function req(base, path, token = tokenSekolah) {
  return fetch(`${base}/api${path}`, { headers: { Authorization: `Bearer ${token}` } });
}

test("rute hasil sekolah menolak Super Admin dengan 403", async () => {
  await denganServer(async (base) => {
    assert.equal((await req(base, "/sekolah/hasil/5", tokenAdmin)).status, 403);
    assert.equal((await req(base, "/sekolah/sesi/7/hasil", tokenAdmin)).status, 403);
  });
});

test("GET /api/sekolah/sesi/:id/hasil mengembalikan sesi, baris, dan pagination", async () => {
  const pulihkan = mock({
    ...sekolahAktif,
    sesi_skrining: {
      findFirst: async () => ({
        id: 7,
        nama: "Skrining",
        kode: "ABC234",
        status: "aktif",
        tanggal_pelaksanaan: new Date("2026-09-24T00:00:00Z")
      })
    },
    hasil_skrining: {
      count: async () => 1,
      findMany: async () => [
        { id: 5, selesai: true, siswa: { nama: "Budi", kelas_id: 1, kelas: { nama: "4A" } }, _count: { hasil_tes: 1 } }
      ]
    }
  });
  try {
    await denganServer(async (base) => {
      const res = await req(base, "/sekolah/sesi/7/hasil?tahap=level_1_dan_2&kelas_id=1&sort=desc");
      const body = await res.json();
      assert.equal(res.status, 200);
      assert.equal(body.data.sesi.kode, "ABC234");
      assert.deepEqual(body.data.ringkasan, { level_1: 1, level_2: 1 });
      assert.deepEqual(body.data.items, [
        { id: 5, siswa: { nama: "Budi", kelas: "4A", kelas_id: 1 }, tahap: "level_1_dan_2", status: "selesai" }
      ]);
      assert.deepEqual(body.pagination, { page: 1, limit: 10, total: 1, totalPages: 1 });

      const salah = await req(base, "/sekolah/sesi/7/hasil?tahap=level_2");
      assert.equal(salah.status, 400);
    });
  } finally {
    pulihkan();
  }
});

test("GET /api/sekolah/hasil/:id mengembalikan detail, dan 404 untuk hasil sekolah lain", async () => {
  let ada = true;
  const pulihkan = mock({
    ...sekolahAktif,
    hasil_skrining: {
      findFirst: async () =>
        ada
          ? {
              id: 5,
              nama_responden: "Ibu Uji",
              hubungan_responden: "Orang Tua",
              nomor_hp_responden: "08123",
              waktu_mulai: new Date(),
              waktu_selesai: new Date(),
              selesai: true,
              kesimpulan: null,
              siswa: { nama: "Budi", nisn: "0000000001", kelas: { nama: "4A" } },
              sesi_skrining: { id: 7, nama: "Skrining" },
              hasil_kategori: [],
              hasil_tes: [],
              jawaban_siswa: []
            }
          : null
    }
  });
  try {
    await denganServer(async (base) => {
      const res = await req(base, "/sekolah/hasil/5");
      const body = await res.json();
      assert.equal(res.status, 200);
      assert.equal(body.data.responden.nomor_wa, "628123");

      ada = false;
      const res404 = await req(base, "/sekolah/hasil/5");
      assert.equal(res404.status, 404);
    });
  } finally {
    pulihkan();
  }
});
