import { test } from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcrypt";
import * as sekolahService from "../src/services/superAdmin/superAdminKelolaSekolah.js";

test("sekolahService.getDaftarSekolah mengambil daftar dan memformat total sesi", async () => {
  const dummySekolah = [
    {
      id: 1,
      npsn: "12345678",
      nama: "SDN Sukamaju 01",
      email: "admin@sukamaju.sch.id",
      username: "sdnsukamaju01",
      alamat: "Jl. Pendidikan No. 1",
      kontak_telepon: "08123456789",
      password_hash: "secret_hash",
      aktif: true,
      created_at: new Date("2026-01-15T10:00:00Z"),
      updated_at: new Date("2026-01-15T10:00:00Z"),
      _count: { sesi_skrining: 12 }
    },
    {
      id: 2,
      npsn: "87654321",
      nama: "SD Al-Hikmah",
      email: "admin@alhikmah.sch.id",
      username: "alhikmah",
      alamat: null,
      kontak_telepon: null,
      password_hash: "secret_hash_2",
      aktif: false,
      created_at: new Date("2026-01-10T10:00:00Z"),
      updated_at: new Date("2026-01-10T10:00:00Z"),
      _count: { sesi_skrining: 5 }
    }
  ];

  let queryCaptured = null;
  const mockDb = {
    sekolah: {
      count: async ({ where }) => {
        queryCaptured = { where };
        return 2;
      },
      findMany: async (args) => {
        queryCaptured = { ...queryCaptured, ...args };
        return dummySekolah;
      }
    }
  };

  const hasil = await sekolahService.getDaftarSekolah(mockDb, {
    page: 1,
    limit: 10,
    search: "Sukamaju",
    status: true,
    sortBy: "nama",
    sortOrder: "asc"
  });

  assert.equal(hasil.pagination.page, 1);
  assert.equal(hasil.pagination.limit, 10);
  assert.equal(hasil.pagination.total, 2);
  assert.equal(hasil.pagination.totalPages, 1);
  assert.equal(hasil.items.length, 2);

  // Verifikasi total_sesi dipetakan dari _count
  assert.equal(hasil.items[0].total_sesi, 12);
  assert.equal(hasil.items[1].total_sesi, 5);

  // Verifikasi password_hash TIDAK bocor ke respon
  assert.equal(hasil.items[0].password_hash, undefined);
  assert.equal(hasil.items[1].password_hash, undefined);

  // Verifikasi query Prisma
  assert.equal(queryCaptured.where.aktif, true);
  assert.ok(queryCaptured.where.OR.length > 0);
  assert.deepEqual(queryCaptured.orderBy, { nama: "asc" });
});

test("sekolahService.getDetailSekolah mengembalikan detail sekolah atau 404", async () => {
  const dummy = {
    id: 1,
    npsn: "12345678",
    nama: "SDN Sukamaju 01",
    email: "admin@sukamaju.sch.id",
    username: "sdnsukamaju01",
    alamat: null,
    kontak_telepon: null,
    password_hash: "secret_hash",
    aktif: true,
    created_at: new Date(),
    updated_at: new Date(),
    _count: { sesi_skrining: 12 }
  };

  const mockDb = {
    sekolah: {
      findUnique: async ({ where }) => {
        if (where.id === 1) return dummy;
        return null;
      }
    }
  };

  const sukses = await sekolahService.getDetailSekolah(mockDb, 1);
  assert.equal(sukses.id, 1);
  assert.equal(sukses.nama, "SDN Sukamaju 01");
  assert.equal(sukses.total_sesi, 12);
  assert.equal(sukses.password_hash, undefined);

  await assert.rejects(
    async () => sekolahService.getDetailSekolah(mockDb, 999),
    (err) => err.statusCode === 404 && /tidak ditemukan/.test(err.message)
  );
});

test("sekolahService.tambahSekolah menolak email duplikat di sekolah atau super_admin", async () => {
  const mockDb = {
    sekolah: {
      findUnique: async ({ where }) => {
        if (where.email === "duplikat@sekolah.sch.id") return { id: 10 };
        return null;
      }
    },
    super_admin: {
      findUnique: async ({ where }) => {
        if (where.email === "admin@superadmin.id") return { id: 1 };
        return null;
      }
    }
  };

  await assert.rejects(
    async () =>
      sekolahService.tambahSekolah(mockDb, {
        nama: "SD Baru",
        email: "duplikat@sekolah.sch.id",
        password: "Password123!"
      }),
    (err) => err.statusCode === 409 && /Email admin sekolah sudah terdaftar/.test(err.message)
  );

  await assert.rejects(
    async () =>
      sekolahService.tambahSekolah(mockDb, {
        nama: "SD Baru",
        email: "admin@superadmin.id",
        password: "Password123!"
      }),
    (err) => err.statusCode === 409 && /Email sudah digunakan oleh akun Super Admin/.test(err.message)
  );
});

test("sekolahService.tambahSekolah membuat sekolah baru dengan password ter-hash dan auto-generate npsn/username", async () => {
  let createdData = null;

  const mockDb = {
    sekolah: {
      findUnique: async ({ where }) => {
        // Anggap belum ada npsn atau username yang bentrok
        return null;
      },
      create: async ({ data }) => {
        createdData = data;
        return {
          id: 5,
          ...data,
          created_at: new Date(),
          updated_at: new Date(),
          _count: { sesi_skrining: 0 }
        };
      }
    },
    super_admin: {
      findUnique: async () => null
    }
  };

  const hasil = await sekolahService.tambahSekolah(mockDb, {
    nama: "SD Cempaka 03",
    email: "admin@cempaka03.sch.id",
    password: "PasswordRahasia123!",
    aktif: true
  });

  assert.equal(hasil.id, 5);
  assert.equal(hasil.nama, "SD Cempaka 03");
  assert.equal(hasil.email, "admin@cempaka03.sch.id");
  assert.equal(hasil.total_sesi, 0);
  assert.equal(hasil.password_hash, undefined);

  // Verifikasi NPSN 8 karakter terbuat otomatis
  assert.ok(createdData.npsn);
  assert.equal(createdData.npsn.length, 8);

  // Verifikasi username terbuat otomatis dari email
  assert.equal(createdData.username, "admin");

  // Verifikasi password_hash di-hash menggunakan bcrypt
  const valid = await bcrypt.compare("PasswordRahasia123!", createdData.password_hash);
  assert.equal(valid, true);
});

test("sekolahService.updateSekolah memperbarui field tanpa mengubah password bila password tidak diisi", async () => {
  const existingSekolah = {
    id: 1,
    npsn: "12345678",
    nama: "SD Lama",
    email: "lama@sekolah.sch.id",
    username: "sd_lama",
    alamat: null,
    kontak_telepon: null,
    password_hash: "hash_lama",
    aktif: true
  };

  let updatedPayload = null;

  const mockDb = {
    sekolah: {
      findUnique: async ({ where }) => {
        if (where.id === 1) return existingSekolah;
        return null;
      },
      findFirst: async () => null,
      update: async ({ where, data }) => {
        updatedPayload = data;
        return {
          ...existingSekolah,
          ...data,
          created_at: new Date(),
          updated_at: new Date(),
          _count: { sesi_skrining: 8 }
        };
      }
    },
    super_admin: {
      findUnique: async () => null
    }
  };

  const hasil = await sekolahService.updateSekolah(mockDb, 1, {
    nama: "SD Baru Diperbarui",
    aktif: false
  });

  assert.equal(hasil.nama, "SD Baru Diperbarui");
  assert.equal(hasil.aktif, false);
  assert.equal(hasil.total_sesi, 8);

  // Password tidak ada dalam payload update
  assert.equal(updatedPayload.password_hash, undefined);
  assert.equal(updatedPayload.nama, "SD Baru Diperbarui");
  assert.equal(updatedPayload.aktif, false);
});

test("sekolahService.updateSekolah meng-hash password baru bila disediakan", async () => {
  const existingSekolah = {
    id: 1,
    npsn: "12345678",
    nama: "SD Lama",
    email: "lama@sekolah.sch.id",
    username: "sd_lama",
    password_hash: "hash_lama",
    aktif: true
  };

  let updatedPayload = null;

  const mockDb = {
    sekolah: {
      findUnique: async ({ where }) => (where.id === 1 ? existingSekolah : null),
      findFirst: async () => null,
      update: async ({ data }) => {
        updatedPayload = data;
        return {
          ...existingSekolah,
          ...data,
          created_at: new Date(),
          updated_at: new Date(),
          _count: { sesi_skrining: 0 }
        };
      }
    },
    super_admin: { findUnique: async () => null }
  };

  await sekolahService.updateSekolah(mockDb, 1, {
    password: "PasswordBaruGanti456!"
  });

  assert.ok(updatedPayload.password_hash);
  assert.notEqual(updatedPayload.password_hash, "hash_lama");
  const isValid = await bcrypt.compare("PasswordBaruGanti456!", updatedPayload.password_hash);
  assert.equal(isValid, true);
});

test("sekolahService.tambahSekolah menangani error Prisma P2002 (unique constraint failed saat create)", async () => {
  const prismaError = new Error("Unique constraint failed");
  prismaError.code = "P2002";
  prismaError.meta = { target: ["email"] };

  const mockDb = {
    sekolah: {
      findUnique: async () => null,
      create: async () => {
        throw prismaError;
      }
    },
    super_admin: { findUnique: async () => null }
  };

  await assert.rejects(
    async () =>
      sekolahService.tambahSekolah(mockDb, {
        nama: "SD Cempaka",
        email: "cempaka@test.sch.id",
        password: "Password123!"
      }),
    (err) => err.statusCode === 409 && /Email admin sekolah sudah terdaftar/.test(err.message)
  );
});

test("sekolahService.updateSekolah menangani error Prisma P2002 (unique constraint failed saat update)", async () => {
  const existingSekolah = {
    id: 1,
    nama: "SD Lama",
    email: "lama@sekolah.sch.id",
    username: "sd_lama",
    password_hash: "hash_lama",
    aktif: true
  };

  const prismaError = new Error("Unique constraint failed");
  prismaError.code = "P2002";
  prismaError.meta = { target: ["username"] };

  const mockDb = {
    sekolah: {
      findUnique: async () => existingSekolah,
      findFirst: async () => null,
      update: async () => {
        throw prismaError;
      }
    },
    super_admin: { findUnique: async () => null }
  };

  await assert.rejects(
    async () =>
      sekolahService.updateSekolah(mockDb, 1, {
        username: "sd_bentrok"
      }),
    (err) => err.statusCode === 409 && /Username sudah digunakan oleh akun lain/.test(err.message)
  );
});

function dbHapus(sekolah, { gagal } = {}) {
  const panggilan = [];
  return {
    panggilan,
    sekolah: {
      findUnique: async () => sekolah,
      delete: (a) => (panggilan.push(["sekolah.delete", a.where]), "op-sekolah")
    },
    siswa: { deleteMany: (a) => (panggilan.push(["siswa.deleteMany", a.where]), "op-siswa") },
    kelas: { deleteMany: (a) => (panggilan.push(["kelas.deleteMany", a.where]), "op-kelas") },
    $transaction: async (ops) => {
      panggilan.push(["transaction", ops]);
      if (gagal) throw gagal;
      return ops;
    }
  };
}

test("sekolahService.hapusSekolah: sekolah tidak ada menghasilkan 404", async () => {
  await assert.rejects(sekolahService.hapusSekolah(dbHapus(null), 9), { statusCode: 404, message: "Data sekolah tidak ditemukan." });
});

test("sekolahService.hapusSekolah: sekolah yang sudah memiliki sesi ditolak 409 tanpa menghapus apa pun", async () => {
  const db = dbHapus({ id: 3, nama: "SDN A", _count: { sesi_skrining: 2 } });
  await assert.rejects(sekolahService.hapusSekolah(db, 3), { statusCode: 409, message: /Nonaktifkan sekolah/ });
  assert.deepEqual(db.panggilan, []);
});

test("sekolahService.hapusSekolah menghapus siswa, kelas, lalu sekolah dalam satu transaksi", async () => {
  const db = dbHapus({ id: 3, nama: "SDN A", _count: { sesi_skrining: 0 } });
  const hasil = await sekolahService.hapusSekolah(db, 3);
  assert.deepEqual(hasil, { id: 3, nama: "SDN A" });
  assert.deepEqual(db.panggilan.slice(0, 3), [
    ["siswa.deleteMany", { sekolah_id: 3 }],
    ["kelas.deleteMany", { sekolah_id: 3 }],
    ["sekolah.delete", { id: 3 }]
  ]);
  assert.deepEqual(db.panggilan[3], ["transaction", ["op-siswa", "op-kelas", "op-sekolah"]]);
});

test("sekolahService.hapusSekolah: sesi yang dibuat bersamaan (FK P2003) dipetakan ke 409", async () => {
  const db = dbHapus({ id: 3, nama: "SDN A", _count: { sesi_skrining: 0 } }, { gagal: Object.assign(new Error("fk"), { code: "P2003" }) });
  await assert.rejects(sekolahService.hapusSekolah(db, 3), { statusCode: 409 });
});
