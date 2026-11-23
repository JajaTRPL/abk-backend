import { test } from "node:test";
import assert from "node:assert/strict";
import {
  validasiIdSesi,
  validasiQueryDaftarSesi,
  validasiTambahSesi,
  validasiUpdateSesi
} from "../src/validators/sekolah/sekolahSesi.js";
import { hitungStatusSesi, whereStatusSesi } from "../src/utils/statusSesi.js";

const SEKARANG = new Date("2026-11-24T03:00:00Z");

test("hitungStatusSesi tepat di tiga batas jendela waktu", () => {
  const sesi = { waktu_mulai: new Date("2026-11-24T03:00:00Z"), waktu_selesai: new Date("2026-11-24T05:00:00Z") };
  assert.equal(hitungStatusSesi(sesi, new Date("2026-11-24T02:59:59.999Z")), "menunggu");
  assert.equal(hitungStatusSesi(sesi, new Date("2026-11-24T03:00:00Z")), "aktif");
  assert.equal(hitungStatusSesi(sesi, new Date("2026-11-24T04:59:59.999Z")), "aktif");
  assert.equal(hitungStatusSesi(sesi, new Date("2026-11-24T05:00:00Z")), "selesai");
});

test("whereStatusSesi menyusun filter Prisma sesuai status", () => {
  assert.deepEqual(whereStatusSesi("menunggu", SEKARANG), { waktu_mulai: { gt: SEKARANG } });
  assert.deepEqual(whereStatusSesi("aktif", SEKARANG), {
    waktu_mulai: { lte: SEKARANG },
    waktu_selesai: { gt: SEKARANG }
  });
  assert.deepEqual(whereStatusSesi("selesai", SEKARANG), { waktu_selesai: { lte: SEKARANG } });
});

test("validasiTambahSesi menerima ISO 8601 dengan zona waktu", () => {
  const hasil = validasiTambahSesi(
    { nama: "  Skrining Kelas 4  ", waktu_mulai: "2026-11-24T10:00:00+07:00", waktu_selesai: "2026-11-24T05:00:00Z" },
    SEKARANG
  );
  assert.equal(hasil.nama, "Skrining Kelas 4");
  assert.equal(hasil.waktu_mulai.toISOString(), "2026-11-24T03:00:00.000Z");
  assert.equal(hasil.waktu_selesai.toISOString(), "2026-11-24T05:00:00.000Z");
});

test("validasiTambahSesi mengizinkan waktu mulai di masa lalu", () => {
  const hasil = validasiTambahSesi(
    { nama: "Sesi", waktu_mulai: "2026-11-20T00:00:00Z", waktu_selesai: "2026-11-25T00:00:00Z" },
    SEKARANG
  );
  assert.equal(hasil.waktu_mulai.toISOString(), "2026-11-20T00:00:00.000Z");
});

test("validasiTambahSesi menolak masukan yang salah", () => {
  const dasar = { nama: "Sesi Uji", waktu_mulai: "2026-11-24T04:00:00Z", waktu_selesai: "2026-11-24T06:00:00Z" };
  const kasus = [
    [{ ...dasar, nama: "" }, /Nama sesi wajib/],
    [{ ...dasar, nama: "ab" }, /minimal 3/],
    [{ ...dasar, nama: "a".repeat(151) }, /maksimal 150/],
    [{ ...dasar, waktu_mulai: "2026-11-24T04:00:00" }, /zona waktu/],
    [{ ...dasar, waktu_mulai: "2026-11-24" }, /zona waktu/],
    [{ ...dasar, waktu_selesai: "2026-11-24T04:00:00Z" }, /setelah waktu mulai/],
    [{ ...dasar, waktu_mulai: "2026-11-24T01:00:00Z", waktu_selesai: "2026-11-24T02:00:00Z" }, /masa depan/]
  ];
  for (const [body, pesan] of kasus) {
    assert.throws(() => validasiTambahSesi(body, SEKARANG), { statusCode: 400, message: pesan });
  }
});

test("validasiUpdateSesi hanya mengembalikan field yang dikirim", () => {
  assert.deepEqual(validasiUpdateSesi({ nama: "Nama Baru" }), { nama: "Nama Baru" });
  const hasil = validasiUpdateSesi({ waktu_mulai: "2026-11-24T03:00:00Z" });
  assert.deepEqual(Object.keys(hasil), ["waktu_mulai"]);
  assert.throws(() => validasiUpdateSesi({}), { statusCode: 400 });
});

test("validasiQueryDaftarSesi memakai default dan menolak filter salah", () => {
  assert.deepEqual(validasiQueryDaftarSesi({}), {
    page: 1,
    limit: 10,
    status: undefined,
    search: undefined,
    tanggal: undefined
  });
  assert.equal(validasiQueryDaftarSesi({ limit: "500" }).limit, 100);
  assert.equal(validasiQueryDaftarSesi({ status: "AKTIF" }).status, "aktif");
  assert.equal(validasiQueryDaftarSesi({ tanggal: "2026-11-24" }).tanggal, "2026-11-24");
  assert.throws(() => validasiQueryDaftarSesi({ status: "berjalan" }), { statusCode: 400 });
  assert.throws(() => validasiQueryDaftarSesi({ tanggal: "2026-02-30" }), { statusCode: 400 });
});

test("validasiIdSesi menolak id bukan bilangan bulat positif", () => {
  assert.equal(validasiIdSesi("7"), 7);
  for (const id of ["0", "-1", "abc", "1.5"]) {
    assert.throws(() => validasiIdSesi(id), { statusCode: 400 });
  }
});
