import { test, after } from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { prisma } from "../../src/lib/prisma.js";
import { buatDataSeed, jalankanSeed } from "../../prisma/seedData.js";
import { dalamTransaksiBatal } from "./helpers.js";
import { pratinjauImpor, simpanImpor } from "../../src/services/sekolah/sekolahImporSiswa.js";

after(() => prisma.$disconnect());

const HEADER = ["Nama Lengkap", "NISN", "Kelas", "Jenis Kelamin", "Tahun Ajaran"];
const TA = "2026/2027";

async function xlsx(rows) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Siswa");
  ws.getColumn(2).numFmt = "@";
  for (const r of [HEADER, ...rows]) ws.addRow(r);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** Seed lalu kembalikan sekolah demo; kelas seed "4A" ada di 2026/2027. */
async function siapkan(tx) {
  await jalankanSeed(tx, await buatDataSeed({ SEED_PASSWORD: "rahasia123" }));
  return tx.sekolah.findUnique({ where: { npsn: "00000001" } });
}

const FILE = [
  ["Uji Satu", "9999999601", "4 a", "Laki-laki", TA], // digabung ke kelas seed 4A
  ["Uji Dua", "9999999602", "6Z", "Perempuan", TA], // kelas baru
  ["Uji Tiga", "9999999603", "6 z", "Laki-laki", TA], // digabung ke kelas baru 6Z
  ["Uji Empat", "0000000001", "4A", "Laki-laki", TA], // NISN siswa seed: sudah terdaftar
  ["Uji Lima", "9999999605", "4A", "Pria", TA] // jenis kelamin salah
];

test("pratinjauImpor memeriksa file tanpa menulis ke database", async () => {
  await dalamTransaksiBatal(async (tx) => {
    const sekolah = await siapkan(tx);
    const sebelum = { siswa: await tx.siswa.count(), kelas: await tx.kelas.count() };

    const h = await pratinjauImpor(tx, sekolah.id, await xlsx(FILE));

    assert.deepEqual(h.ringkasan, { total: 5, valid: 3, bermasalah: 2 });
    assert.deepEqual(h.baris.map((b) => [b.status, b.kelas]), [
      ["valid", "4A"],
      ["valid", "6Z"],
      ["valid", "6Z"],
      ["bermasalah", "4A"],
      ["bermasalah", "4A"]
    ]);
    assert.equal(h.baris[3].masalah[0], "NISN sudah terdaftar");
    assert.deepEqual(h.kelas_baru, [{ nama: "6Z", tahun_ajaran: TA, tingkat: 6 }]);
    assert.equal("untukDisimpan" in h, false);
    assert.deepEqual({ siswa: await tx.siswa.count(), kelas: await tx.kelas.count() }, sebelum);
  });
});

test("simpanImpor membuat kelas baru dan hanya menyimpan siswa yang valid", async () => {
  await dalamTransaksiBatal(async (tx) => {
    const sekolah = await siapkan(tx);
    const kelasSeed = await tx.kelas.findFirst({ where: { sekolah_id: sekolah.id, nama: "4A", tahun_ajaran: TA } });

    const h = await simpanImpor(tx, sekolah.id, await xlsx(FILE));

    assert.equal(h.siswa_ditambahkan, 3);
    assert.equal(h.bermasalah, 2);
    assert.deepEqual(h.kelas_baru, [{ nama: "6Z", tahun_ajaran: TA, tingkat: 6 }]);
    assert.deepEqual(
      h.per_kelas.map((k) => [k.nama, k.jumlah_siswa, k.baru]),
      [["4A", 1, false], ["6Z", 2, true]]
    );

    const kelasBaru = await tx.kelas.findFirst({ where: { sekolah_id: sekolah.id, nama: "6Z", tahun_ajaran: TA } });
    assert.equal(kelasBaru.tingkat, 6);
    const tersimpan = await tx.siswa.findMany({ where: { nisn: { startsWith: "99999996" } }, orderBy: { nisn: "asc" } });
    assert.deepEqual(
      tersimpan.map((s) => [s.nisn, s.kelas_id, s.jenis_kelamin, s.sekolah_id, s.tanggal_lahir]),
      [
        ["9999999601", kelasSeed.id, "L", sekolah.id, null],
        ["9999999602", kelasBaru.id, "P", sekolah.id, null],
        ["9999999603", kelasBaru.id, "L", sekolah.id, null]
      ]
    );
    assert.equal(h.total_setelah_impor.total_siswa, await tx.siswa.count({ where: { sekolah_id: sekolah.id } }));
  });
});
