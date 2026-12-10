import { test, after } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../../src/lib/prisma.js";
import { buatDataSeed, jalankanSeed } from "../../prisma/seedData.js";
import { jalankanSeedContoh, SESI_CONTOH, SKENARIO } from "../../prisma/seedContoh.js";
import { getDetailHasil } from "../../src/services/sekolah/sekolahHasil.js";
import { dalamTransaksiBatal } from "./helpers.js";

after(() => prisma.$disconnect());

test("jalankanSeed dua kali tidak menggandakan data", async () => {
  const data = await buatDataSeed({ SEED_PASSWORD: "rahasia123" });

  await dalamTransaksiBatal(async (tx) => {
    await jalankanSeed(tx, data);
    await jalankanSeed(tx, data);

    assert.equal(await tx.super_admin.count({ where: { email: "superadmin@demo.test" } }), 1);
    assert.equal(await tx.sekolah.count({ where: { npsn: "00000001" } }), 1);

    const sekolah = await tx.sekolah.findUnique({ where: { npsn: "00000001" } });
    const kelas = await tx.kelas.findMany({ where: { sekolah_id: sekolah.id, nama: "4A", tahun_ajaran: "2026/2027" } });
    assert.equal(kelas.length, 1);

    const siswa = await tx.siswa.findMany({ where: { nisn: { in: ["0000000001", "0000000002"] } } });
    assert.equal(siswa.length, 2);
    for (const s of siswa) {
      assert.equal(s.sekolah_id, sekolah.id);
      assert.equal(s.kelas_id, kelas[0].id);
    }
  });
});

test("jalankanSeed dua kali tidak menggandakan instrumen skrining", async () => {
  const data = await buatDataSeed({ SEED_PASSWORD: "rahasia123" });

  await dalamTransaksiBatal(async (tx) => {
    await jalankanSeed(tx, data);
    await jalankanSeed(tx, data);

    assert.equal(await tx.tes_skrining.count(), data.tes.length);
    assert.equal(await tx.kategori_asesmen.count(), data.kategori.length);
    assert.equal(await tx.sesi_skrining.count({ where: { kode: data.sesi.kode } }), 1);

    const jumlahButir = data.tes.reduce((n, t) => n + t.pertanyaan.length, 0);
    assert.equal(await tx.pertanyaan.count(), jumlahButir);

    const jumlahOpsi = data.tes.reduce((n, t) => n + t.pertanyaan.reduce((m, p) => m + p.opsi.length, 0), 0);
    assert.equal(await tx.opsi_jawaban.count(), jumlahOpsi);
  });
});

test("seed menghubungkan domain ke instrumen lanjutannya", async () => {
  const data = await buatDataSeed({ SEED_PASSWORD: "rahasia123" });

  await dalamTransaksiBatal(async (tx) => {
    await jalankanSeed(tx, data);

    const inatensi = await tx.kategori_asesmen.findFirst({
      where: { nama: "Inatensi" },
      include: { tes_skrining: true }
    });
    assert.equal(inatensi.ambang_batas, 1);
    assert.equal(inatensi.tes_skrining.level, 2);

    const psikosis = await tx.kategori_asesmen.findFirst({ where: { nama: "Psikosis" } });
    assert.equal(psikosis.tes_skrining_id, null);
  });
});

test("seed contoh mengisi hasil skrining lewat layanan dan aman dijalankan dua kali", async () => {
  const data = await buatDataSeed({ SEED_PASSWORD: "rahasia123" });

  await dalamTransaksiBatal(async (tx) => {
    await jalankanSeed(tx, data);
    await jalankanSeedContoh(tx, data);
    await jalankanSeedContoh(tx, data);

    const sesi = await tx.sesi_skrining.findUnique({ where: { kode: SESI_CONTOH.kode } });
    assert.equal(await tx.hasil_skrining.count({ where: { sesi_skrining_id: sesi.id } }), SKENARIO.length);

    // Setiap instrumen Level 2 punya minimal satu hasil yang sudah dikirim.
    const selesaiL2 = await tx.hasil_tes.findMany({
      where: { selesai: true, tes_skrining: { level: 2 }, hasil_skrining: { sesi_skrining_id: sesi.id } },
      distinct: ["tes_skrining_id"],
      select: { tes_skrining_id: true }
    });
    assert.equal(selesaiL2.length, data.tes.filter((t) => t.level === 2).length);

    // Contoh Figma: Depresi skor mentah 36 -> T-Score 68,7 -> Sedang.
    const siswa = await tx.siswa.findUnique({ where: { nisn: "0000000005" } });
    const h = await tx.hasil_skrining.findUnique({
      where: { siswa_id_sesi_skrining_id: { siswa_id: siswa.id, sesi_skrining_id: sesi.id } }
    });
    const d = await getDetailHasil(tx, sesi.sekolah_id, h.id);
    const { total_skor, skor_prorata, t_score, kategori_hasil } = d.hasil_tes[0];
    assert.deepEqual({ total_skor, skor_prorata, t_score, kategori_hasil }, {
      total_skor: 36, skor_prorata: 36, t_score: 68.7, kategori_hasil: "Sedang"
    });
    assert.equal(d.status, "selesai");
  });
});

test("seed mengisi teks setiap kategori Level 2 tanpa menimpa teks yang sudah diubah", async () => {
  const data = await buatDataSeed({ SEED_PASSWORD: "rahasia123" });

  await dalamTransaksiBatal(async (tx) => {
    await jalankanSeed(tx, data);

    const rentang = await tx.rentang_penilaian.findMany({ where: { tes_skrining: { level: 2 } } });
    assert.ok(rentang.length >= 25);
    for (const r of rentang) {
      assert.ok(r.deskripsi, `deskripsi kosong: ${r.kategori}`);
      assert.ok(r.rekomendasi, `rekomendasi kosong: ${r.kategori}`);
    }

    // Teks milik Super Admin tidak ditimpa; rentang yang keduanya kosong diisi ulang.
    await tx.rentang_penilaian.update({ where: { id: rentang[0].id }, data: { deskripsi: "Teks Super Admin" } });
    await tx.rentang_penilaian.update({ where: { id: rentang[1].id }, data: { deskripsi: null, rekomendasi: null } });
    await jalankanSeed(tx, data);

    assert.equal((await tx.rentang_penilaian.findUnique({ where: { id: rentang[0].id } })).deskripsi, "Teks Super Admin");
    const terisi = await tx.rentang_penilaian.findUnique({ where: { id: rentang[1].id } });
    assert.equal(terisi.deskripsi, rentang[1].deskripsi);
    assert.equal(terisi.rekomendasi, rentang[1].rekomendasi);
  });
});

test("seed menyimpan skor opsi terpisah dari labelnya", async () => {
  const data = await buatDataSeed({ SEED_PASSWORD: "rahasia123" });

  await dalamTransaksiBatal(async (tx) => {
    await jalankanSeed(tx, data);

    const yaTidak = await tx.pertanyaan.findFirst({
      where: { tipe_jawaban: "ya_tidak" },
      include: { opsi_jawaban: true }
    });

    const skorPerTeks = Object.fromEntries(yaTidak.opsi_jawaban.map((o) => [o.teks, o.skor]));
    assert.equal(skorPerTeks["Tidak"], 0);
    assert.equal(skorPerTeks["Ya"], 2);
    assert.equal(skorPerTeks["Tidak tahu"], 2);
  });
});
