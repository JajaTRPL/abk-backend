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

test("GET /api/sekolah/kelas memuat kelas milik sekolah pada token", async () => {
  let where;
  const pulihkan = mock({
    ...sekolahAktif,
    siswa: { count: async () => 2 },
    kelas: {
      count: async () => 1,
      findMany: async (a) => {
        where = a.where;
        return [
          {
            id: 1,
            nama: "4A",
            tingkat: 4,
            tahun_ajaran: "2026/2027",
            created_at: new Date(),
            updated_at: new Date(),
            _count: { siswa: 2 }
          }
        ];
      }
    }
  });

  try {
    await denganServer(async (base) => {
      const res = await req(base, "GET", "/kelas?tingkat=4");
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.message, "Data kelas berhasil dimuat.");
      assert.equal(body.data[0].jumlah_siswa, 2);
      assert.deepEqual(where, { sekolah_id: 10, tingkat: 4 });
    });
  } finally {
    pulihkan();
  }
});

test("GET /api/sekolah/kelas membawa ringkasan seluruh sekolah, GET /kelas/ringkasan hanya ringkasan", async () => {
  const pulihkan = mock({
    ...sekolahAktif,
    kelas: { findMany: async () => [], count: async () => 4 },
    siswa: { count: async () => 68 }
  });

  try {
    await denganServer(async (base) => {
      const daftar = await req(base, "GET", "/kelas?search=5A");
      assert.equal(daftar.status, 200);
      const bodyDaftar = await daftar.json();
      assert.deepEqual(bodyDaftar.data, []);
      assert.deepEqual(bodyDaftar.ringkasan, { total_siswa: 68, total_kelas: 4 });

      const ringkasan = await req(base, "GET", "/kelas/ringkasan");
      assert.equal(ringkasan.status, 200);
      const body = await ringkasan.json();
      assert.equal(body.message, "Ringkasan kelas berhasil dimuat.");
      assert.deepEqual(body.data, { total_siswa: 68, total_kelas: 4 });
    });
  } finally {
    pulihkan();
  }
});

test("GET /api/sekolah/kelas/ringkasan menolak token selain SEKOLAH (403)", async () => {
  const tokenAdmin = jwt.sign({ id: 1, role: "SUPER_ADMIN", email: "admin@demo.test" }, config.jwt.secret, {
    expiresIn: "1h"
  });
  await denganServer(async (base) => {
    const res = await fetch(`${base}/api/sekolah/kelas/ringkasan`, { headers: { Authorization: `Bearer ${tokenAdmin}` } });
    assert.equal(res.status, 403);
  });
});

test("POST /api/sekolah/kelas: 400 untuk tahun ajaran salah, 201 untuk input valid", async () => {
  const pulihkan = mock({
    ...sekolahAktif,
    kelas: {
      findFirst: async () => null,
      create: async ({ data }) => ({ id: 3, ...data, created_at: new Date(), updated_at: new Date() })
    }
  });

  try {
    await denganServer(async (base) => {
      const salah = await req(base, "POST", "/kelas", { nama: "4A", tingkat: 4, tahun_ajaran: "2026/2028" });
      assert.equal(salah.status, 400);

      const res = await req(base, "POST", "/kelas", { nama: "4A", tingkat: 4, tahun_ajaran: "2026/2027" });
      assert.equal(res.status, 201);
      const body = await res.json();
      assert.equal(body.message, "Kelas berhasil ditambahkan.");
      assert.equal(body.data.id, 3);
    });
  } finally {
    pulihkan();
  }
});

test("POST /api/sekolah/kelas cukup dengan nama: tingkat dari nama kelas", async () => {
  let dibuat;
  const pulihkan = mock({
    ...sekolahAktif,
    kelas: {
      findFirst: async () => null,
      create: async ({ data }) => {
        dibuat = data;
        return { id: 4, ...data, created_at: new Date(), updated_at: new Date() };
      }
    }
  });

  try {
    await denganServer(async (base) => {
      const res = await req(base, "POST", "/kelas", { nama: "6B" });
      assert.equal(res.status, 201);
      const body = await res.json();
      assert.equal(body.data.tingkat, 6);
      assert.match(dibuat.tahun_ajaran, /^\d{4}\/\d{4}$/);

      const salah = await req(base, "POST", "/kelas", { nama: "Melati" });
      assert.equal(salah.status, 400);
      assert.match((await salah.json()).message, /tidak diawali angka tingkat/);
    });
  } finally {
    pulihkan();
  }
});

test("PATCH dan DELETE /api/sekolah/kelas/:id milik sekolah lain mengembalikan 404", async () => {
  const pulihkan = mock({ ...sekolahAktif, kelas: { findFirst: async () => null } });

  try {
    await denganServer(async (base) => {
      const patch = await req(base, "PATCH", "/kelas/99", { nama: "4B" });
      assert.equal(patch.status, 404);
      assert.equal((await patch.json()).message, "Kelas tidak ditemukan.");

      const del = await req(base, "DELETE", "/kelas/99");
      assert.equal(del.status, 404);
    });
  } finally {
    pulihkan();
  }
});

test("DELETE /api/sekolah/kelas/:id berhasil bila kelas kosong", async () => {
  const pulihkan = mock({
    ...sekolahAktif,
    kelas: { findFirst: async () => ({ id: 1, sekolah_id: 10 }), delete: async () => ({ id: 1 }) },
    siswa: { count: async () => 0 }
  });

  try {
    await denganServer(async (base) => {
      const res = await req(base, "DELETE", "/kelas/1");
      assert.equal(res.status, 200);
      assert.equal((await res.json()).message, "Kelas berhasil dihapus.");
    });
  } finally {
    pulihkan();
  }
});
