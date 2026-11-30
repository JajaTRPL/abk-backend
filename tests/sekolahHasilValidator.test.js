import { test } from "node:test";
import assert from "node:assert/strict";
import { validasiIdHasil, validasiQueryDaftarHasil } from "../src/validators/sekolah/sekolahHasil.js";

const ditolak = (pola) => (err) => err.statusCode === 400 && pola.test(err.message);

test("validasiQueryDaftarHasil menerima status selesai/belum_selesai dan merapikan search", () => {
  assert.deepEqual(validasiQueryDaftarHasil({ page: "2", limit: "5", search: "  Budi ", status: "belum_selesai" }), {
    page: 2,
    limit: 5,
    search: "Budi",
    status: "belum_selesai"
  });
  assert.equal(validasiQueryDaftarHasil({ status: "selesai" }).status, "selesai");
});

test("validasiQueryDaftarHasil menolak status lain", () => {
  assert.throws(() => validasiQueryDaftarHasil({ status: "aktif" }), ditolak(/selesai atau belum_selesai/));
});

test("validasiQueryDaftarHasil memakai default untuk paginasi yang salah dan mengosongkan search kosong", () => {
  assert.deepEqual(validasiQueryDaftarHasil({ page: "x", limit: "-3", search: "   " }), {
    page: 1,
    limit: 10,
    search: undefined,
    status: undefined
  });
  assert.equal(validasiQueryDaftarHasil({ limit: "500" }).limit, 100);
});

test("validasiIdHasil menolak id bukan bilangan bulat positif", () => {
  assert.equal(validasiIdHasil("12"), 12);
  for (const salah of ["0", "abc", "1.5", undefined]) {
    assert.throws(() => validasiIdHasil(salah), ditolak(/ID hasil skrining tidak valid/));
  }
});
