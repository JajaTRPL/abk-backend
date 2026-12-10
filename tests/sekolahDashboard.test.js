import { test, after } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import jwt from "jsonwebtoken";
import { createApp } from "../src/app.js";
import { prisma } from "../src/lib/prisma.js";
import { config } from "../src/config/index.js";
import { getDashboard } from "../src/services/sekolah/sekolahDashboard.js";

after(() => prisma.$disconnect());

const SEKOLAH_ID = 10;
const SESI = {
  id: 7,
  sekolah_id: SEKOLAH_ID,
  nama: "Skrining Kelas 5",
  kode: "ABC234",
  tanggal_pelaksanaan: new Date("2026-09-24T00:00:00Z"),
  status: "aktif",
  created_at: new Date(),
  updated_at: new Date(),
  tes_skrining: { id: 24, nama: "Skrining Awal" },
  _count: { hasil_skrining: 20 }
};

/** db tiruan; mencatat argumen setiap panggilan. */
function dbTiruan() {
  const catat = {};
  const db = {
    sesi_skrining: {
      count: async (a) => {
        (catat.sesiCount ??= []).push(a.where);
        return a.where.status ? 1 : 12;
      },
      findMany: async (a) => {
        catat.sesiFind = a;
        return [SESI];
      }
    },
    siswa: {
      count: async (a) => {
        catat.siswaCount = a.where;
        return 156;
      }
    },
    hasil_skrining: { groupBy: async () => [{ sesi_skrining_id: 7, _count: { _all: 18 } }] }
  };
  return { db, catat };
}

test("getDashboard menghitung sesi, sesi aktif, siswa diskrining, dan 5 sesi terbaru", async () => {
  const { db, catat } = dbTiruan();

  const d = await getDashboard(db, SEKOLAH_ID);

  assert.equal(d.total_sesi, 12);
  assert.equal(d.sesi_aktif, 1);
  assert.equal(d.siswa_diskrining, 156);
  assert.ok(catat.sesiCount.some((w) => w.sekolah_id === SEKOLAH_ID && w.status === "aktif"));
  // Siswa berbeda yang punya minimal satu hasil selesai di sesi sekolah ini.
  assert.deepEqual(catat.siswaCount, {
    hasil_skrining: { some: { selesai: true, sesi_skrining: { sekolah_id: SEKOLAH_ID } } }
  });
  assert.equal(catat.sesiFind.take, 5);
  assert.deepEqual(catat.sesiFind.orderBy, [{ tanggal_pelaksanaan: "desc" }, { id: "desc" }]);
  assert.equal(d.sesi_terbaru[0].kode, "ABC234");
  assert.equal(d.sesi_terbaru[0].jumlah_peserta, 20);
});

const testConfig = { env: "test", isDevelopment: false, corsOrigin: ["http://localhost:3000"], jwt: config.jwt };
const tanda = (payload) => jwt.sign(payload, config.jwt.secret, { expiresIn: "1h" });

async function denganServer(fn) {
  const server = createApp({ config: testConfig, cekDatabase: async () => {} }).listen(0);
  await once(server, "listening");
  try {
    await fn(`http://127.0.0.1:${server.address().port}`);
  } finally {
    server.close();
  }
}

test("GET /api/sekolah/dashboard: 200 untuk sekolah, 403 untuk Super Admin", async () => {
  const { db } = dbTiruan();
  const asli = {
    sekolah: prisma.sekolah.findUnique,
    sesiCount: prisma.sesi_skrining.count,
    sesiFind: prisma.sesi_skrining.findMany,
    siswaCount: prisma.siswa.count,
    groupBy: prisma.hasil_skrining.groupBy
  };
  prisma.sekolah.findUnique = async () => ({ id: SEKOLAH_ID, aktif: true });
  prisma.sesi_skrining.count = db.sesi_skrining.count;
  prisma.sesi_skrining.findMany = db.sesi_skrining.findMany;
  prisma.siswa.count = db.siswa.count;
  prisma.hasil_skrining.groupBy = db.hasil_skrining.groupBy;

  try {
    await denganServer(async (base) => {
      const res = await fetch(`${base}/api/sekolah/dashboard`, {
        headers: { Authorization: `Bearer ${tanda({ id: SEKOLAH_ID, role: "SEKOLAH", email: "s@demo.test" })}` }
      });
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.message, "Data dashboard berhasil dimuat.");
      assert.equal(body.data.total_sesi, 12);
      assert.equal(body.data.sesi_terbaru.length, 1);

      const admin = await fetch(`${base}/api/sekolah/dashboard`, {
        headers: { Authorization: `Bearer ${tanda({ id: 1, role: "SUPER_ADMIN", email: "a@demo.test" })}` }
      });
      assert.equal(admin.status, 403);
    });
  } finally {
    prisma.sekolah.findUnique = asli.sekolah;
    prisma.sesi_skrining.count = asli.sesiCount;
    prisma.sesi_skrining.findMany = asli.sesiFind;
    prisma.siswa.count = asli.siswaCount;
    prisma.hasil_skrining.groupBy = asli.groupBy;
  }
});
