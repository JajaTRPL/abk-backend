import { test, after } from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { prisma } from "../../src/lib/prisma.js";
import { buatDataSeed, jalankanSeed } from "../../prisma/seedData.js";
import { jalankanSeedContoh, SESI_CONTOH } from "../../prisma/seedContoh.js";
import { dalamTransaksiBatal } from "./helpers.js";
import { eksporBanyakSesi, eksporSatu, eksporSesi } from "../../src/services/sekolah/sekolahEksporHasil.js";

after(() => prisma.$disconnect());

async function siapkan(tx) {
  const data = await buatDataSeed({ SEED_PASSWORD: "rahasia123" });
  await jalankanSeed(tx, data);
  await jalankanSeedContoh(tx, data);
  const contoh = await tx.sesi_skrining.findUnique({ where: { kode: SESI_CONTOH.kode } });
  const kosong = await tx.sesi_skrining.findUnique({ where: { kode: data.sesi.kode } });
  return { contoh, kosong };
}

const hasilSiswa = (tx, nisn, sesiId) =>
  tx.hasil_skrining.findFirst({ where: { siswa: { nisn }, sesi_skrining_id: sesiId } });

test("ekspor sesi contoh: satu PDF per anak yang sudah selesai", async () => {
  await dalamTransaksiBatal(async (tx) => {
    const { contoh } = await siapkan(tx);

    const zip = await eksporSesi(tx, contoh.sekolah_id, contoh.id);
    assert.equal(zip.namaFile, "hasil-sesi-HSLDMO.zip");
    const isi = await JSZip.loadAsync(zip.isi);
    const nama = Object.keys(isi.files).sort();
    assert.equal(nama.length, 7);
    assert.ok(nama.includes("hasil-HSLDMO-citra-maharani.pdf"));
    // Hendra dan Intan belum selesai.
    assert.equal(nama.some((n) => n.includes("hendra") || n.includes("intan")), false);
    assert.equal((await isi.file(nama[0]).async("nodebuffer")).subarray(0, 5).toString(), "%PDF-");
  });
});

test("ekspor sesi dengan hasil_ids: hanya yang dipilih; id belum selesai ditolak", async () => {
  await dalamTransaksiBatal(async (tx) => {
    const { contoh } = await siapkan(tx);
    const citra = await hasilSiswa(tx, "0000000005", contoh.id);
    const hendra = await hasilSiswa(tx, "0000000010", contoh.id);

    const zip = await JSZip.loadAsync((await eksporSesi(tx, contoh.sekolah_id, contoh.id, [citra.id])).isi);
    assert.deepEqual(Object.keys(zip.files), ["hasil-HSLDMO-citra-maharani.pdf"]);

    await assert.rejects(eksporSesi(tx, contoh.sekolah_id, contoh.id, [citra.id, hendra.id]), {
      statusCode: 400,
      message: "Sebagian hasil yang dipilih tidak ditemukan atau belum selesai."
    });
    await assert.rejects(eksporSesi(tx, contoh.sekolah_id + 999, contoh.id), { statusCode: 404 });
  });
});

test("ekspor satu anak dan beberapa sesi; sesi tanpa hasil selesai dilewati", async () => {
  await dalamTransaksiBatal(async (tx) => {
    const { contoh, kosong } = await siapkan(tx);
    const citra = await hasilSiswa(tx, "0000000005", contoh.id);
    const hendra = await hasilSiswa(tx, "0000000010", contoh.id);

    const satu = await eksporSatu(tx, contoh.sekolah_id, citra.id);
    assert.equal(satu.namaFile, "hasil-HSLDMO-citra-maharani.pdf");
    assert.equal(satu.isi.subarray(0, 5).toString(), "%PDF-");
    await assert.rejects(eksporSatu(tx, contoh.sekolah_id, hendra.id), { statusCode: 404, message: /belum tersedia/ });

    // ABC123 di DB test bisa kosong atau berisi; yang penting hanya sesi dengan hasil selesai yang menjadi file.
    const banyak = await JSZip.loadAsync((await eksporBanyakSesi(tx, contoh.sekolah_id, [contoh.id, kosong.id])).isi);
    assert.ok(Object.keys(banyak.files).includes("hasil-sesi-HSLDMO.pdf"));
    assert.ok(Object.keys(banyak.files).every((n) => /^hasil-sesi-[A-Z0-9]+\.pdf$/.test(n)));

    await assert.rejects(eksporBanyakSesi(tx, contoh.sekolah_id, [contoh.id, 999999]), {
      statusCode: 404,
      message: "Sesi skrining tidak ditemukan."
    });
  });
});
