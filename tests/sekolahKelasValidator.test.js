import { test } from "node:test";
import assert from "node:assert/strict";
import {
  kunciKelas,
  tahunAjaranBerjalan,
  tingkatDariNama,
  validasiIdKelas,
  validasiQueryDaftarKelas,
  validasiTambahKelas,
  validasiUpdateKelas
} from "../src/validators/sekolah/sekolahKelas.js";

const TA = /Tahun ajaran harus berformat YYYY\/YYYY dengan tahun berurutan/;

test("validasiIdKelas menerima bilangan bulat positif saja", () => {
  assert.equal(validasiIdKelas("3"), 3);
  for (const salah of ["0", "-1", "abc", "1.5", undefined]) {
    assert.throws(() => validasiIdKelas(salah), /ID kelas tidak valid/);
  }
});

test("validasiTambahKelas merapikan input yang valid", () => {
  assert.deepEqual(validasiTambahKelas({ nama: " 4A ", tingkat: "4", tahun_ajaran: "2026/2027" }), {
    nama: "4A",
    tingkat: 4,
    tahun_ajaran: "2026/2027"
  });
});

test("validasiTambahKelas menolak nama, tingkat, dan tahun ajaran yang salah", () => {
  const dasar = { nama: "4A", tingkat: 4, tahun_ajaran: "2026/2027" };
  assert.throws(() => validasiTambahKelas({ ...dasar, nama: "  " }), /Nama kelas wajib diisi/);
  assert.throws(() => validasiTambahKelas({ ...dasar, nama: "x".repeat(21) }), /Nama kelas maksimal 20 karakter/);

  // Tingkat yang dikirim tetap divalidasi; tingkat kosong diturunkan dari nama (test di bawah).
  for (const tingkat of [0, 7, 2.5, true]) {
    assert.throws(() => validasiTambahKelas({ ...dasar, tingkat }), /Tingkat kelas harus bilangan bulat 1 sampai 6/);
  }

  for (const tahun_ajaran of ["2026-2027", "2026/2028", "2027/2026", "26/27"]) {
    assert.throws(() => validasiTambahKelas({ ...dasar, tahun_ajaran }), TA);
  }
});

test("kunciKelas menyamakan penulisan kelas yang sangat mirip", () => {
  for (const nama of ["5A", "5 A", "5a", "5-A", "5.A", "Kelas 5A", "kelas 5 a", " KELAS  5-a "]) {
    assert.equal(kunciKelas(nama), "5A", nama);
  }
  assert.equal(kunciKelas("5 Melati"), "5MELATI");
  assert.notEqual(kunciKelas("5A"), kunciKelas("5B"));
  // "Kelas" hanya dibuang sebagai awalan kata, bukan bagian dari nama lain.
  assert.equal(kunciKelas("Kelasku 5"), "KELASKU5");
});

test("tingkatDariNama mengambil angka pertama pada nama kelas", () => {
  assert.equal(tingkatDariNama("6B"), 6);
  assert.equal(tingkatDariNama("Kelas 5A"), 5);
  assert.equal(tingkatDariNama("1"), 1);
  assert.throws(
    () => tingkatDariNama("Melati"),
    { statusCode: 400, message: 'Nama kelas "Melati" tidak diawali angka tingkat. Awali dengan angka 1–6, contoh: 5A atau 6B.' }
  );
  assert.throws(
    () => tingkatDariNama("7A"),
    { statusCode: 400, message: 'Tingkat 7 pada kelas "7A" di luar jenjang SD. Gunakan angka 1–6.' }
  );
  assert.throws(
    () => tingkatDariNama("10A"),
    { statusCode: 400, message: 'Tingkat 10 pada kelas "10A" di luar jenjang SD. Gunakan angka 1–6.' }
  );
});

test("tahunAjaranBerjalan berganti pada 1 Juli menurut WIB", () => {
  assert.equal(tahunAjaranBerjalan(new Date("2027-06-30T16:00:00Z")), "2026/2027"); // 30 Juni 23.00 WIB
  assert.equal(tahunAjaranBerjalan(new Date("2027-06-30T17:30:00Z")), "2027/2028"); // 1 Juli 00.30 WIB
  assert.equal(tahunAjaranBerjalan(new Date("2026-12-09T08:00:00Z")), "2026/2027");
  assert.equal(tahunAjaranBerjalan(new Date("2027-01-01T00:00:00Z")), "2026/2027");
});

test("validasiTambahKelas cukup dengan nama: tingkat dan tahun ajaran diturunkan", () => {
  const sekarang = new Date("2026-12-09T08:00:00Z");
  assert.deepEqual(validasiTambahKelas({ nama: "6B" }, sekarang), { nama: "6B", tingkat: 6, tahun_ajaran: "2026/2027" });
  assert.deepEqual(validasiTambahKelas({ nama: "6B", tingkat: "", tahun_ajaran: "" }, sekarang), {
    nama: "6B",
    tingkat: 6,
    tahun_ajaran: "2026/2027"
  });
  // Nilai yang dikirim tetap dipakai, walau nama tidak berawalan angka.
  assert.deepEqual(validasiTambahKelas({ nama: "Melati", tingkat: 4, tahun_ajaran: "2025/2026" }, sekarang), {
    nama: "Melati",
    tingkat: 4,
    tahun_ajaran: "2025/2026"
  });
  assert.throws(() => validasiTambahKelas({ nama: "Melati" }, sekarang), /tidak diawali angka tingkat/);
});

test("validasiUpdateKelas hanya memproses field yang dikirim", () => {
  assert.deepEqual(validasiUpdateKelas({}), {});
  assert.deepEqual(validasiUpdateKelas({ tingkat: 5 }), { tingkat: 5 });
  assert.throws(() => validasiUpdateKelas({ tahun_ajaran: "2026/2026" }), TA);
  assert.throws(() => validasiUpdateKelas({ nama: "" }), /Nama kelas wajib diisi/);
});

test("validasiQueryDaftarKelas: filter opsional, nilai salah ditolak", () => {
  const kosong = { tahun_ajaran: undefined, tingkat: undefined, search: undefined };
  assert.deepEqual(validasiQueryDaftarKelas({}), kosong);
  assert.deepEqual(validasiQueryDaftarKelas({ tahun_ajaran: "2026/2027", tingkat: "4", search: "  5A " }), {
    tahun_ajaran: "2026/2027",
    tingkat: 4,
    search: "5A"
  });
  assert.deepEqual(validasiQueryDaftarKelas({ tahun_ajaran: "", tingkat: "", search: "   " }), kosong);
  assert.throws(() => validasiQueryDaftarKelas({ tingkat: "9" }), /Tingkat kelas/);
  assert.throws(() => validasiQueryDaftarKelas({ tahun_ajaran: "2026" }), TA);
});
