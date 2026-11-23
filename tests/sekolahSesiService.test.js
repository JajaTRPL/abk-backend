import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buatKodeSesi,
  getDaftarSesi,
  getDetailSesi,
  tambahSesi,
  updateSesi,
  tutupSesi,
  hapusSesi
} from "../src/services/sekolah/sekolahSesi.js";

const SEKARANG = new Date("2026-11-24T03:00:00Z");
const JAM = 60 * 60 * 1000;

function sesi(mulaiOffsetJam, selesaiOffsetJam, ekstra = {}) {
  return {
    id: 5,
    sekolah_id: 10,
    nama: "Sesi Uji",
    kode: "ABC234",
    waktu_mulai: new Date(SEKARANG.getTime() + mulaiOffsetJam * JAM),
    waktu_selesai: new Date(SEKARANG.getTime() + selesaiOffsetJam * JAM),
    created_at: SEKARANG,
    updated_at: SEKARANG,
    ...ekstra
  };
}

/** db tiruan: satu sesi tersimpan, hasil_skrining dapat diatur. */
function dbDengan(baris, { peserta = [] } = {}) {
  const panggilan = { update: [], delete: [], findFirst: [] };
  const db = {
    panggilan,
    sesi_skrining: {
      findFirst: async (a) => {
        panggilan.findFirst.push(a.where);
        return baris && a.where.id === baris.id && a.where.sekolah_id === baris.sekolah_id ? baris : null;
      },
      update: async (a) => {
        panggilan.update.push(a);
        return { ...baris, ...a.data };
      },
      delete: async (a) => {
        panggilan.delete.push(a);
        return baris;
      }
    },
    hasil_skrining: {
      groupBy: async () => peserta,
      count: async () => peserta.reduce((n, p) => n + p._count._all, 0)
    }
  };
  return db;
}

test("buatKodeSesi menghasilkan 6 karakter tanpa 0/O/1/I/L", () => {
  for (let i = 0; i < 200; i++) {
    const kode = buatKodeSesi();
    assert.match(kode, /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/);
  }
  assert.equal(buatKodeSesi(() => 0), "AAAAAA");
});

test("tambahSesi mencoba ulang saat kode bentrok (P2002)", async () => {
  let percobaan = 0;
  const db = {
    sesi_skrining: {
      create: async (a) => {
        percobaan++;
        if (percobaan < 3) throw Object.assign(new Error("dup"), { code: "P2002" });
        return { id: 1, ...a.data, created_at: SEKARANG, updated_at: SEKARANG };
      }
    }
  };
  const data = { nama: "Sesi", waktu_mulai: SEKARANG, waktu_selesai: new Date(SEKARANG.getTime() + JAM) };
  const hasil = await tambahSesi(db, 10, data, { sekarang: SEKARANG });
  assert.equal(percobaan, 3);
  assert.equal(hasil.status, "aktif");
  assert.equal(hasil.jumlah_peserta, 0);
});

test("tambahSesi menyerah setelah 5 kali bentrok", async () => {
  let percobaan = 0;
  const db = {
    sesi_skrining: {
      create: async () => {
        percobaan++;
        throw Object.assign(new Error("dup"), { code: "P2002" });
      }
    }
  };
  await assert.rejects(tambahSesi(db, 10, { nama: "Sesi" }), { code: "P2002" });
  assert.equal(percobaan, 5);
});

test("getDaftarSesi memfilter sekolah dan menghitung peserta", async () => {
  let where;
  const db = {
    sesi_skrining: {
      count: async () => 1,
      findMany: async (a) => {
        where = a.where;
        return [sesi(-1, 1)];
      }
    },
    hasil_skrining: {
      groupBy: async () => [
        { sesi_skrining_id: 5, selesai: true, _count: { _all: 3 } },
        { sesi_skrining_id: 5, selesai: false, _count: { _all: 2 } }
      ]
    }
  };
  const hasil = await getDaftarSesi(db, 10, { page: 1, limit: 10, status: "aktif" }, SEKARANG);
  assert.equal(where.sekolah_id, 10);
  assert.deepEqual(where.AND[0], { waktu_mulai: { lte: SEKARANG }, waktu_selesai: { gt: SEKARANG } });
  assert.equal(hasil.items[0].status, "aktif");
  assert.equal(hasil.items[0].jumlah_peserta, 5);
  assert.equal(hasil.items[0].jumlah_selesai, 3);
  assert.deepEqual(hasil.pagination, { page: 1, limit: 10, total: 1, totalPages: 1 });
});

test("getDaftarSesi: filter tanggal memakai hari kalender WIB", async () => {
  let where;
  const db = {
    sesi_skrining: {
      count: async () => 0,
      findMany: async (a) => {
        where = a.where;
        return [];
      }
    },
    hasil_skrining: { groupBy: async () => [] }
  };
  await getDaftarSesi(db, 10, { page: 1, limit: 10, tanggal: "2026-11-24" }, SEKARANG);
  assert.deepEqual(where.AND[0].waktu_mulai, {
    gte: new Date("2026-11-23T17:00:00Z"),
    lt: new Date("2026-11-24T17:00:00Z")
  });
});

test("getDetailSesi sekolah lain menghasilkan 404", async () => {
  const db = dbDengan(sesi(-1, 1, { sekolah_id: 99 }));
  await assert.rejects(getDetailSesi(db, 10, 5, SEKARANG), { statusCode: 404, message: "Sesi tidak ditemukan." });
});

test("updateSesi: saat menunggu waktu boleh diubah", async () => {
  const db = dbDengan(sesi(1, 3));
  const hasil = await updateSesi(db, 10, 5, { waktu_mulai: SEKARANG }, SEKARANG);
  assert.equal(hasil.status, "aktif");
  assert.equal(db.panggilan.update[0].data.waktu_mulai, SEKARANG);
});

test("updateSesi: setelah dimulai waktu tidak boleh diubah, nama boleh", async () => {
  const db = dbDengan(sesi(-1, 1));
  await assert.rejects(updateSesi(db, 10, 5, { waktu_selesai: new Date(SEKARANG.getTime() + 5 * JAM) }, SEKARANG), {
    statusCode: 409,
    message: "Waktu sesi tidak dapat diubah setelah sesi dimulai."
  });
  const hasil = await updateSesi(db, 10, 5, { nama: "Nama Baru" }, SEKARANG);
  assert.equal(hasil.nama, "Nama Baru");
});

test("updateSesi: sesi selesai tidak bisa dibuka lagi lewat ubah waktu", async () => {
  const db = dbDengan(sesi(-3, -1));
  await assert.rejects(
    updateSesi(db, 10, 5, { waktu_selesai: new Date(SEKARANG.getTime() + 5 * JAM) }, SEKARANG),
    { statusCode: 409 }
  );
});

test("updateSesi: jendela waktu gabungan tetap diperiksa", async () => {
  const db = dbDengan(sesi(1, 3));
  await assert.rejects(updateSesi(db, 10, 5, { waktu_mulai: new Date(SEKARANG.getTime() + 4 * JAM) }, SEKARANG), {
    statusCode: 400,
    message: "Waktu selesai harus setelah waktu mulai."
  });
});

test("tutupSesi hanya untuk sesi aktif dan mengisi waktu_selesai = sekarang", async () => {
  await assert.rejects(tutupSesi(dbDengan(sesi(1, 3)), 10, 5, SEKARANG), {
    statusCode: 409,
    message: "Hanya sesi yang sedang berjalan yang dapat ditutup."
  });
  await assert.rejects(tutupSesi(dbDengan(sesi(-3, -1)), 10, 5, SEKARANG), { statusCode: 409 });

  const db = dbDengan(sesi(-1, 1));
  const hasil = await tutupSesi(db, 10, 5, SEKARANG);
  assert.equal(db.panggilan.update[0].data.waktu_selesai, SEKARANG);
  assert.equal(hasil.status, "selesai");
});

test("hapusSesi ditolak bila sudah ada peserta", async () => {
  const db = dbDengan(sesi(-1, 1), { peserta: [{ sesi_skrining_id: 5, selesai: false, _count: { _all: 1 } }] });
  await assert.rejects(hapusSesi(db, 10, 5), {
    statusCode: 409,
    message: "Sesi sudah memiliki peserta dan tidak dapat dihapus."
  });
  assert.equal(db.panggilan.delete.length, 0);
});

test("hapusSesi tanpa peserta menghapus baris", async () => {
  const db = dbDengan(sesi(1, 3));
  await hapusSesi(db, 10, 5);
  assert.deepEqual(db.panggilan.delete[0], { where: { id: 5 } });
});
