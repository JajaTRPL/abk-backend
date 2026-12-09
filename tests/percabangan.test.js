import { test } from "node:test";
import assert from "node:assert/strict";
import { hitungTampil } from "../src/services/public/percabangan.js";

// Butir 1 = pemicu Ya/Tidak (opsi 11 = Ya skor 2, 12 = Tidak skor 0).
const ya = { id: 11, skor: 2 };
const tidak = { id: 12, skor: 0 };
const pemicu = { id: 1, opsi_jawaban: [ya, tidak] };
const biasa = { id: 4, opsi_jawaban: [] };
// Butir 2 hanya ditanyakan bila butir 1 dijawab "Ya".
const bilaYa = { id: 2, pemicu_pertanyaan_id: 1, pemicu_opsi_id: 11, pemicu_operator: "eq", opsi_jawaban: [] };
// Butir 3 bergantung pada butir 2 (rantai).
const turunan = { id: 3, pemicu_pertanyaan_id: 2, pemicu_opsi_id: null, pemicu_nilai: null, opsi_jawaban: [] };

const ids = (set) => [...set].sort((a, b) => a - b);

test("butir tanpa pemicu selalu ditanyakan; butir bercabang menunggu jawaban pemicu", () => {
  assert.deepEqual(ids(hitungTampil([pemicu, bilaYa, biasa], new Map())), [1, 4]);
});

test("opsi pemicu cocok memunculkan butir, opsi lain menyembunyikannya", () => {
  assert.deepEqual(ids(hitungTampil([pemicu, bilaYa], new Map([[1, 11]]))), [1, 2]);
  assert.deepEqual(ids(hitungTampil([pemicu, bilaYa], new Map([[1, 12]]))), [1]);
});

test("rantai pemicu: turunan ikut tersembunyi bila induknya tidak ditanyakan", () => {
  const semua = [pemicu, bilaYa, turunan];
  // Butir 2 sempat dijawab, lalu pemicu diganti ke "Tidak": butir 2 dan 3 sama-sama tidak ditanyakan.
  assert.deepEqual(ids(hitungTampil(semua, new Map([[1, 12], [2, 99]]))), [1]);
  // Tanpa opsi/nilai, turunan muncul segera setelah induknya dijawab apa saja.
  assert.deepEqual(ids(hitungTampil(semua, new Map([[1, 11], [2, 99]]))), [1, 2, 3]);
  assert.deepEqual(ids(hitungTampil(semua, new Map([[1, 11]]))), [1, 2]);
});

test("operator gte membandingkan skor jawaban dengan nilai atau skor opsi acuan", () => {
  const skala = { id: 5, opsi_jawaban: [0, 1, 2, 3, 4].map((n) => ({ id: 50 + n, skor: n })) };
  const nilaiGte2 = { id: 6, pemicu_pertanyaan_id: 5, pemicu_operator: "gte", pemicu_nilai: 2, opsi_jawaban: [] };
  const opsiGte = { id: 7, pemicu_pertanyaan_id: 5, pemicu_operator: "gte", pemicu_opsi_id: 53, opsi_jawaban: [] };
  const nilaiEq = { id: 8, pemicu_pertanyaan_id: 5, pemicu_operator: "eq", pemicu_nilai: 1, opsi_jawaban: [] };
  const semua = [skala, nilaiGte2, opsiGte, nilaiEq];

  assert.deepEqual(ids(hitungTampil(semua, new Map([[5, 51]]))), [5, 8]);
  assert.deepEqual(ids(hitungTampil(semua, new Map([[5, 52]]))), [5, 6]);
  assert.deepEqual(ids(hitungTampil(semua, new Map([[5, 54]]))), [5, 6, 7]);
});

test("pemicu nonaktif/di luar daftar dan rantai melingkar membuat butir tidak ditanyakan", () => {
  const yatim = { id: 9, pemicu_pertanyaan_id: 999, opsi_jawaban: [] };
  const a = { id: 20, pemicu_pertanyaan_id: 21, opsi_jawaban: [] };
  const b = { id: 21, pemicu_pertanyaan_id: 20, opsi_jawaban: [] };
  assert.deepEqual(ids(hitungTampil([biasa, yatim, a, b], new Map([[20, 1], [21, 1]]))), [4]);
});
