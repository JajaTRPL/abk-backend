import { test, after } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import jwt from "jsonwebtoken";
import { createApp } from "../src/app.js";
import { prisma } from "../src/lib/prisma.js";
import { config } from "../src/config/index.js";

after(() => prisma.$disconnect());

const testConfig = { env: "test", isDevelopment: false, corsOrigin: ["http://localhost:3000"], jwt: config.jwt };
const tokenSekolah = jwt.sign({ id: 10, role: "SEKOLAH", email: "sekolah@demo.test" }, config.jwt.secret, {
  expiresIn: "1h"
});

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

function req(base, method, path, body) {
  return fetch(`${base}/api/sekolah${path}`, {
    method,
    headers: { Authorization: `Bearer ${tokenSekolah}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
}

const tokenAdmin = jwt.sign({ id: 1, role: "SUPER_ADMIN", email: "admin@demo.test" }, config.jwt.secret, {
  expiresIn: "1h"
});

test("Rute /api/sekolah/sesi menolak role SUPER_ADMIN (403)", async () => {
  await denganServer(async (base) => {
    const res = await fetch(`${base}/api/sekolah/sesi`, { headers: { Authorization: `Bearer ${tokenAdmin}` } });
    assert.equal(res.status, 403);
  });
});

test("GET /api/sekolah/sesi memuat sesi milik sekolah beserta status terhitung", async () => {
  let where;
  const pulihkan = mock({
    ...sekolahAktif,
    sesi_skrining: {
      count: async () => 1,
      findMany: async (a) => {
        where = a.where;
        return [
          {
            id: 3,
            nama: "Sesi Uji",
            kode: "ABC234",
            waktu_mulai: new Date(Date.now() - 60_000),
            waktu_selesai: new Date(Date.now() + 3_600_000),
            created_at: new Date(),
            updated_at: new Date()
          }
        ];
      }
    },
    hasil_skrining: { groupBy: async () => [{ sesi_skrining_id: 3, selesai: true, _count: { _all: 2 } }] }
  });

  try {
    await denganServer(async (base) => {
      const res = await req(base, "GET", "/sesi");
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(where.sekolah_id, 10);
      assert.equal(body.data[0].status, "aktif");
      assert.equal(body.data[0].jumlah_selesai, 2);
      assert.equal(body.pagination.total, 1);
    });
  } finally {
    pulihkan();
  }
});

test("POST /api/sekolah/sesi: 400 untuk waktu tanpa zona, 201 untuk input valid", async () => {
  let dataDibuat;
  const pulihkan = mock({
    ...sekolahAktif,
    sesi_skrining: {
      create: async (a) => {
        dataDibuat = a.data;
        return { id: 9, ...a.data, created_at: new Date(), updated_at: new Date() };
      }
    }
  });

  try {
    await denganServer(async (base) => {
      const salah = await req(base, "POST", "/sesi", {
        nama: "Sesi Baru",
        waktu_mulai: "2030-01-01T07:00:00",
        waktu_selesai: "2030-01-01T09:00:00"
      });
      assert.equal(salah.status, 400);

      const res = await req(base, "POST", "/sesi", {
        nama: "Sesi Baru",
        waktu_mulai: "2030-01-01T07:00:00+07:00",
        waktu_selesai: "2030-01-01T09:00:00+07:00"
      });
      assert.equal(res.status, 201);
      const body = await res.json();
      assert.equal(body.data.status, "menunggu");
      assert.equal(dataDibuat.sekolah_id, 10);
      assert.match(dataDibuat.kode, /^[A-Z2-9]{6}$/);
    });
  } finally {
    pulihkan();
  }
});

test("GET /api/sekolah/sesi/:id milik sekolah lain mengembalikan 404", async () => {
  const pulihkan = mock({ ...sekolahAktif, sesi_skrining: { findFirst: async () => null } });
  try {
    await denganServer(async (base) => {
      const res = await req(base, "GET", "/sesi/77");
      assert.equal(res.status, 404);
    });
  } finally {
    pulihkan();
  }
});

test("PUT /api/sekolah/hasil/:id/tinjauan: 409 bila hasil belum selesai", async () => {
  const pulihkan = mock({ ...sekolahAktif, hasil_skrining: { findFirst: async () => ({ id: 4, selesai: false }) } });
  try {
    await denganServer(async (base) => {
      const res = await req(base, "PUT", "/hasil/4/tinjauan", { status: "dirujuk" });
      assert.equal(res.status, 409);
      assert.equal((await res.json()).message, "Hasil skrining belum selesai.");
    });
  } finally {
    pulihkan();
  }
});

test("GET /api/sekolah/dashboard merangkum data sekolah", async () => {
  const pulihkan = mock({
    ...sekolahAktif,
    sesi_skrining: {
      count: async (a) => (a.where.waktu_mulai ? 1 : 4),
      findMany: async () => []
    },
    siswa: { count: async () => 30 },
    hasil_skrining: { findMany: async () => [{ siswa_id: 1 }, { siswa_id: 2 }], groupBy: async () => [] }
  });
  try {
    await denganServer(async (base) => {
      const res = await req(base, "GET", "/dashboard");
      assert.equal(res.status, 200);
      const { data } = await res.json();
      assert.deepEqual(data, { total_sesi: 4, sesi_aktif: 1, total_siswa: 30, siswa_diskrining: 2, sesi_terbaru: [] });
    });
  } finally {
    pulihkan();
  }
});
