import { test } from "node:test";
import assert from "node:assert/strict";
import { validasiIdHasil, validasiQueryDaftarHasil } from "../src/validators/sekolah/sekolahHasil.js";

const ditolak = (pola) => (err) => err.statusCode === 400 && pola.test(err.message);

const QUERY_KOSONG = { page: 1, limit: 10, search: undefined, tahap: undefined, kelas_id: undefined, sort: "asc" };

test("validasiQueryDaftarHasil merapikan search, tahap, kelas_id, dan sort", () => {
  assert.deepEqual(
    validasiQueryDaftarHasil({ page: "2", limit: "5", search: "  Budi ", tahap: "level_1_dan_2", kelas_id: "3", sort: "desc" }),
    { page: 2, limit: 5, search: "Budi", tahap: "level_1_dan_2", kelas_id: 3, sort: "desc" }
  );
  assert.equal(validasiQueryDaftarHasil({ tahap: "level_1" }).tahap, "level_1");
});

test("validasiQueryDaftarHasil mengabaikan status lama (daftar hanya berisi hasil selesai)", () => {
  assert.deepEqual(validasiQueryDaftarHasil({ status: "belum_selesai" }), QUERY_KOSONG);
});

test("validasiQueryDaftarHasil menolak tahap, kelas_id, dan sort yang salah", () => {
  assert.throws(() => validasiQueryDaftarHasil({ tahap: "level_2" }), ditolak(/Tahap harus level_1 atau level_1_dan_2/));
  assert.throws(() => validasiQueryDaftarHasil({ kelas_id: "x" }), ditolak(/ID kelas tidak valid/));
  assert.throws(() => validasiQueryDaftarHasil({ sort: "naik" }), ditolak(/Urutan harus asc atau desc/));
});

test("validasiQueryDaftarHasil memakai default untuk paginasi yang salah dan mengosongkan filter kosong", () => {
  assert.deepEqual(validasiQueryDaftarHasil({ page: "x", limit: "-3", search: "   ", tahap: "", kelas_id: "", sort: "" }), QUERY_KOSONG);
  assert.equal(validasiQueryDaftarHasil({ limit: "500" }).limit, 100);
});

test("validasiIdHasil menolak id bukan bilangan bulat positif", () => {
  assert.equal(validasiIdHasil("12"), 12);
  for (const salah of ["0", "abc", "1.5", undefined]) {
    assert.throws(() => validasiIdHasil(salah), ditolak(/ID hasil skrining tidak valid/));
  }
});
