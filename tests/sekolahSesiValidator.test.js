import { test } from "node:test";
import assert from "node:assert/strict";
import {
  validasiIdSesi,
  validasiQueryDaftarSesi,
  validasiTambahSesi,
  validasiUpdateSesi
} from "../src/validators/sekolah/sekolahSesi.js";

const ditolak = (pola) => (err) => err.statusCode === 400 && pola.test(err.message);

test("validasiTambahSesi merapikan nama dan mewajibkan tes_skrining_id", () => {
  assert.deepEqual(validasiTambahSesi({ nama: "  Skrining Kelas 4  ", tes_skrining_id: "24" }), {
    nama: "Skrining Kelas 4",
    tes_skrining_id: 24
  });
  assert.throws(() => validasiTambahSesi({ nama: "Skrining" }), ditolak(/tes skrining/i));
  assert.throws(() => validasiTambahSesi({ nama: "Skrining", tes_skrining_id: 0 }), ditolak(/tes skrining/i));
  assert.throws(() => validasiTambahSesi({ nama: "ab", tes_skrining_id: 1 }), ditolak(/minimal 3/));
  assert.throws(() => validasiTambahSesi({ nama: "a".repeat(151), tes_skrining_id: 1 }), ditolak(/maksimal 150/));
  assert.throws(() => validasiTambahSesi({ tes_skrining_id: 1 }), ditolak(/wajib/));
});

test("validasiUpdateSesi hanya menerima nama", () => {
  assert.deepEqual(validasiUpdateSesi({ nama: " Sesi Baru " }), { nama: "Sesi Baru" });
  assert.throws(() => validasiUpdateSesi({ nama: "Sesi", tes_skrining_id: 2 }), ditolak(/tidak dapat diubah/));
  assert.throws(() => validasiUpdateSesi({ nama: "Sesi", status: "selesai" }), ditolak(/tidak dapat diubah/));
  assert.throws(() => validasiUpdateSesi({}), ditolak(/wajib/));
});

const QUERY_KOSONG = {
  page: 1,
  limit: 10,
  status: undefined,
  search: undefined,
  tanggal_dari: undefined,
  tanggal_sampai: undefined,
  sort: "desc"
};

test("validasiQueryDaftarSesi: paginasi salah kembali ke default, status salah ditolak", () => {
  assert.deepEqual(validasiQueryDaftarSesi({ page: "x", limit: "-1" }), QUERY_KOSONG);
  assert.deepEqual(validasiQueryDaftarSesi({ status: "aktif", limit: "500" }), { ...QUERY_KOSONG, limit: 100, status: "aktif" });
  assert.throws(() => validasiQueryDaftarSesi({ status: "menunggu" }), ditolak(/status/i));
});

test("validasiQueryDaftarSesi: search, rentang tanggal, dan sort", () => {
  assert.deepEqual(
    validasiQueryDaftarSesi({ search: "  kelas 5 ", tanggal_dari: "2026-09-01", tanggal_sampai: "2026-09-30", sort: "asc" }),
    {
      ...QUERY_KOSONG,
      search: "kelas 5",
      tanggal_dari: new Date(Date.UTC(2026, 8, 1)),
      tanggal_sampai: new Date(Date.UTC(2026, 8, 30)),
      sort: "asc"
    }
  );
  // Satu sisi saja boleh; string kosong diabaikan.
  assert.deepEqual(validasiQueryDaftarSesi({ tanggal_dari: "2026-09-01", tanggal_sampai: "", search: "  " }), {
    ...QUERY_KOSONG,
    tanggal_dari: new Date(Date.UTC(2026, 8, 1))
  });
  // Tanggal sama di kedua sisi berarti satu hari.
  assert.equal(validasiQueryDaftarSesi({ tanggal_dari: "2026-09-24", tanggal_sampai: "2026-09-24" }).tanggal_sampai.getTime(), Date.UTC(2026, 8, 24));

  const PESAN_TANGGAL = /Tanggal harus berformat YYYY-MM-DD dan merupakan tanggal yang valid/;
  for (const salah of ["2026-02-30", "01-09-2026", "2026-9-1", "besok"]) {
    assert.throws(() => validasiQueryDaftarSesi({ tanggal_dari: salah }), ditolak(PESAN_TANGGAL));
    assert.throws(() => validasiQueryDaftarSesi({ tanggal_sampai: salah }), ditolak(PESAN_TANGGAL));
  }
  assert.throws(
    () => validasiQueryDaftarSesi({ tanggal_dari: "2026-09-30", tanggal_sampai: "2026-09-01" }),
    ditolak(/Tanggal awal tidak boleh setelah tanggal akhir/)
  );
  assert.throws(() => validasiQueryDaftarSesi({ sort: "naik" }), ditolak(/Urutan harus asc atau desc/));
});

test("validasiIdSesi menolak id bukan bilangan bulat positif", () => {
  assert.equal(validasiIdSesi("7"), 7);
  assert.throws(() => validasiIdSesi("abc"), ditolak(/ID sesi/));
});
