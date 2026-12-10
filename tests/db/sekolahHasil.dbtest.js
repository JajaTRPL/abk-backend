import { test, after } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../../src/lib/prisma.js";
import { buatDataSeed, jalankanSeed } from "../../prisma/seedData.js";
import { jalankanSeedContoh, SESI_CONTOH } from "../../prisma/seedContoh.js";
import { buatSiswaUji, dalamTransaksiBatal } from "./helpers.js";
import * as layanan from "../../src/services/public/skriningOrangTua.js";
import * as hasilSekolah from "../../src/services/sekolah/sekolahHasil.js";

after(() => prisma.$disconnect());

/** Detail hasil hanya untuk hasil selesai: kerjakan semua instrumen lanjutan dengan opsi pertama. */
async function selesaikanLanjutan(tx, token) {
  const dash = await layanan.getDashboardTindakLanjut(tx, token);
  for (const { tes_skrining_id } of dash.daftar_instrumen) {
    const soal = await layanan.getPertanyaanLanjutan(tx, token, tes_skrining_id);
    for (const p of soal.pertanyaan) {
      await layanan.simpanJawaban(tx, token, { pertanyaan_id: p.id, opsi_jawaban_id: p.opsi_jawaban[0].id });
    }
    await layanan.submitLanjutan(tx, token, tes_skrining_id);
  }
}

test("getDetailHasil membaca snapshot domain terindikasi dan satu jawaban per butir", async () => {
  await dalamTransaksiBatal(async (tx) => {
    const data = await buatDataSeed({ SEED_PASSWORD: "rahasia123" });
    await jalankanSeed(tx, data);
    const sesi = await tx.sesi_skrining.findUnique({ where: { kode: data.sesi.kode } });
    const siswa = await buatSiswaUji(tx, await tx.siswa.findUnique({ where: { nisn: "0000000001" } }), "9999999703");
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
    // Inatensi (butir 4) berambang 1, jadi skor 1 menandainya; butir lain 0.
    for (const p of pertanyaan) {
      const skor = p.nomor_urut === 4 ? 1 : 0;
      const opsi = p.opsi_jawaban.find((o) => o.skor === skor);
      await layanan.simpanJawaban(tx, token, { pertanyaan_id: p.id, opsi_jawaban_id: opsi.id });
    }
    await layanan.submitLevel1(tx, token);

    const { id } = await tx.hasil_skrining.findUnique({ where: { token } });
    await assert.rejects(hasilSekolah.getDetailHasil(tx, sesi.sekolah_id, id), { statusCode: 404, message: /belum tersedia/ });
    await selesaikanLanjutan(tx, token);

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
    assert.equal(d.jawaban.filter((j) => j.tes.level === 1).length, pertanyaan.length);
    assert.equal(d.responden.nomor_wa, "628123456789");

    const butir4 = pertanyaan.find((p) => p.nomor_urut === 4);
    assert.equal(inatensi.skor_tertinggi_teks, butir4.opsi_jawaban.find((o) => o.skor === 1).teks);
    assert.equal(inatensi.kategori.urutan, 3);
    assert.equal(d.perlu_tindak_lanjut, true);
    assert.equal(d.sesi.kode, sesi.kode);
    assert.match(d.sesi.tanggal_pelaksanaan, /^\d{4}-\d{2}-\d{2}$/);

    await assert.rejects(hasilSekolah.getDetailHasil(tx, sesi.sekolah_id + 999, id), { statusCode: 404 });
  });
});

test("skor_tertinggi_teks mengikuti opsi yang dipilih, bukan angka skor", async () => {
  await dalamTransaksiBatal(async (tx) => {
    const data = await buatDataSeed({ SEED_PASSWORD: "rahasia123" });
    await jalankanSeed(tx, data);
    const sesi = await tx.sesi_skrining.findUnique({ where: { kode: data.sesi.kode } });
    const siswa = await buatSiswaUji(tx, await tx.siswa.findUnique({ where: { nisn: "0000000001" } }), "9999999703");
    const pertanyaan = await tx.pertanyaan.findMany({
      where: { tes_skrining_id: sesi.tes_skrining_id },
      include: { opsi_jawaban: true, kategori_asesmen: true }
    });

    const { token } = await layanan.mulaiSkrining(tx, {
      kode: sesi.kode,
      siswa_id: siswa.id,
      nama_responden: "Ibu Uji",
      nomor_hp_responden: "08123456789",
      hubungan_responden: "Orang Tua",
      persetujuan: true
    });
    // Butir ya/tidak: "Ya" dan "Tidak tahu" sama-sama skor 2. Orang tua memilih "Tidak tahu".
    const yaTidak = pertanyaan.find((p) => p.tipe_jawaban === "ya_tidak");
    for (const p of pertanyaan) {
      const opsi = p.id === yaTidak.id ? p.opsi_jawaban.find((o) => o.teks === "Tidak tahu") : p.opsi_jawaban.find((o) => o.skor === 0);
      await layanan.simpanJawaban(tx, token, { pertanyaan_id: p.id, opsi_jawaban_id: opsi.id });
    }
    await layanan.submitLevel1(tx, token);
    await selesaikanLanjutan(tx, token);

    const { id } = await tx.hasil_skrining.findUnique({ where: { token } });
    const d = await hasilSekolah.getDetailHasil(tx, sesi.sekolah_id, id);
    const domain = d.hasil_kategori.find((k) => k.kategori.id === yaTidak.kategori_asesmen_id);

    assert.equal(domain.skor_tertinggi, 2);
    assert.equal(domain.skor_tertinggi_teks, "Tidak tahu");
    assert.equal(domain.terindikasi, true);
  });
});

test("daftar hasil sesi contoh: hanya yang selesai, tahap, ringkasan, dan detail belum selesai 404", async () => {
  await dalamTransaksiBatal(async (tx) => {
    const data = await buatDataSeed({ SEED_PASSWORD: "rahasia123" });
    await jalankanSeed(tx, data);
    await jalankanSeedContoh(tx, data);
    const sesi = await tx.sesi_skrining.findUnique({ where: { kode: SESI_CONTOH.kode } });

    const semua = await hasilSekolah.getDaftarHasil(tx, sesi.sekolah_id, sesi.id, { page: 1, limit: 20 });
    assert.deepEqual(semua.ringkasan, { level_1: 7, level_2: 5 });
    assert.equal(semua.sesi.jumlah_belum_selesai, 2);
    assert.equal(semua.items.length, 7);
    assert.ok(semua.items.every((i) => i.status === "selesai"));
    assert.deepEqual(semua.items.map((i) => i.siswa.nama), [...semua.items.map((i) => i.siswa.nama)].sort());

    const level1 = await hasilSekolah.getDaftarHasil(tx, sesi.sekolah_id, sesi.id, { page: 1, limit: 20, tahap: "level_1" });
    assert.deepEqual(level1.items.map((i) => i.siswa.nama), ["Andi Pratama", "Bunga Lestari"]);
    assert.deepEqual(level1.ringkasan, { level_1: 7, level_2: 5 });

    const hendra = await tx.siswa.findUnique({ where: { nisn: "0000000010" } });
    const h = await tx.hasil_skrining.findUnique({
      where: { siswa_id_sesi_skrining_id: { siswa_id: hendra.id, sesi_skrining_id: sesi.id } }
    });
    await assert.rejects(hasilSekolah.getDetailHasil(tx, sesi.sekolah_id, h.id), { statusCode: 404, message: /belum tersedia/ });
  });
});

test("hasil Level 2 baru membawa salinan teks kategori dari seed", async () => {
  await dalamTransaksiBatal(async (tx) => {
    const data = await buatDataSeed({ SEED_PASSWORD: "rahasia123" });
    await jalankanSeed(tx, data);
    const sesi = await tx.sesi_skrining.findUnique({ where: { kode: data.sesi.kode } });
    // Siswa baru: hasil seed contoh di DB dev bisa tersimpan sebelum seed punya teks.
    const siswa = await buatSiswaUji(tx, await tx.siswa.findUnique({ where: { nisn: "0000000001" } }), "9999999704");
    const pertanyaan = await tx.pertanyaan.findMany({
      where: { tes_skrining_id: sesi.tes_skrining_id },
      include: { opsi_jawaban: true }
    });

    const { token } = await layanan.mulaiSkrining(tx, {
      kode: sesi.kode,
      siswa_id: siswa.id,
      nama_responden: "Ibu Uji",
      nomor_hp_responden: "08123456789",
      hubungan_responden: "orang_tua",
      persetujuan: true
    });
    // Butir 5 (Depresi, ambang 2) skor 2; Depresi Level 2 dijawab opsi pertama (skor 1 x 11 = 11 -> T 32,1).
    for (const p of pertanyaan) {
      const opsi = p.opsi_jawaban.find((o) => o.skor === (p.nomor_urut === 5 ? 2 : 0));
      await layanan.simpanJawaban(tx, token, { pertanyaan_id: p.id, opsi_jawaban_id: opsi.id });
    }
    await layanan.submitLevel1(tx, token);
    await selesaikanLanjutan(tx, token);

    const { id } = await tx.hasil_skrining.findUnique({ where: { token } });
    const d = await hasilSekolah.getDetailHasil(tx, sesi.sekolah_id, id);
    const rentang = await tx.rentang_penilaian.findFirst({
      where: { kategori: "Tidak ada hingga ringan", tes_skrining: { nama: "Instrumen Lanjutan Depresi" } }
    });
    assert.equal(d.hasil_tes[0].kategori_hasil, "Tidak ada hingga ringan");
    assert.equal(d.hasil_tes[0].deskripsi_hasil, rentang.deskripsi);
    assert.equal(d.hasil_tes[0].rekomendasi_hasil, rentang.rekomendasi);
    assert.ok(d.hasil_tes[0].rekomendasi_hasil);
    assert.ok(d.teks_level_1.rekomendasi);
  });
});