import { test, after } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../../src/lib/prisma.js";
import { buatDataSeed, jalankanSeed } from "../../prisma/seedData.js";
import { dalamTransaksiBatal } from "./helpers.js";
import * as layanan from "../../src/services/public/skriningOrangTua.js";
import * as hasilSekolah from "../../src/services/sekolah/sekolahHasil.js";

after(() => prisma.$disconnect());

test("getDetailHasil membaca snapshot domain terindikasi dan satu jawaban per butir", async () => {
  await dalamTransaksiBatal(async (tx) => {
    const data = await buatDataSeed({ SEED_PASSWORD: "rahasia123" });
    await jalankanSeed(tx, data);
    const sesi = await tx.sesi_skrining.findUnique({ where: { kode: data.sesi.kode } });
    const siswa = await tx.siswa.findUnique({ where: { nisn: "0000000001" } });
    const pertanyaan = await tx.pertanyaan.findMany({
      where: { tes_skrining_id: sesi.tes_skrining_id },
      include: { opsi_jawaban: true }
    });

    const { token } = await layanan.mulaiSkrining(tx, {
      kode: sesi.kode,
      siswa_id: siswa.id,
      nama_responden: "Ibu Uji",
      nomor_hp_responden: "08123456789",
      hubungan_responden: "Orang Tua",
      persetujuan: true
    });
    // Inatensi (butir 3) berambang 1, jadi skor 1 menandainya; butir lain 0.
    for (const p of pertanyaan) {
      const skor = p.nomor_urut === 3 ? 1 : 0;
      const opsi = p.opsi_jawaban.find((o) => o.skor === skor);
      await layanan.simpanJawaban(tx, token, { pertanyaan_id: p.id, opsi_jawaban_id: opsi.id });
    }
    await layanan.submitLevel1(tx, token);

    const { id } = await tx.hasil_skrining.findUnique({ where: { token } });
    const tersimpan = await tx.hasil_kategori.findFirst({
      where: { hasil_skrining_id: id, terindikasi: true },
      include: { kategori_asesmen: true }
    });

    const d = await hasilSekolah.getDetailHasil(tx, sesi.sekolah_id, id);

    const inatensi = d.hasil_kategori.find((k) => k.kategori.nama === "Inatensi");
    assert.equal(inatensi.terindikasi, true);
    assert.equal(tersimpan.kategori_asesmen.nama, "Inatensi");
    assert.equal(inatensi.deskripsi, tersimpan.deskripsi);
    assert.equal(inatensi.rekomendasi, tersimpan.rekomendasi);
    assert.equal(d.jawaban.length, pertanyaan.length);
    assert.equal(d.responden.nomor_wa, "628123456789");

    await assert.rejects(hasilSekolah.getDetailHasil(tx, sesi.sekolah_id + 999, id), { statusCode: 404 });
  });
});
