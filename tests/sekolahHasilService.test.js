import { test } from "node:test";
import assert from "node:assert/strict";
import * as hasilService from "../src/services/sekolah/sekolahHasil.js";

const SEKOLAH_ID = 10;
const ditolak = (status, pola) => (err) => err.statusCode === status && pola.test(err.message);

test("nomorWa mengubah nomor lokal menjadi format wa.me", () => {
  assert.equal(hasilService.nomorWa("081234567890"), "6281234567890");
  assert.equal(hasilService.nomorWa("+62 812-3456-7890"), "6281234567890");
  assert.equal(hasilService.nomorWa("6281234567890"), "6281234567890");
});

test("getDaftarHasil menolak sesi sekolah lain dengan 404", async () => {
  let where;
  const db = {
    sesi_skrining: {
      findFirst: async (a) => {
        where = a.where;
        return null;
      }
    }
  };
  await assert.rejects(
    hasilService.getDaftarHasil(db, SEKOLAH_ID, 7, { page: 1, limit: 10 }),
    ditolak(404, /Sesi skrining tidak ditemukan/)
  );
  assert.deepEqual(where, { id: 7, sekolah_id: SEKOLAH_ID });
});

test("getDaftarHasil memfilter status dan nama lalu memetakan baris", async () => {
  const counts = [];
  let findArgs;
  const db = {
    sesi_skrining: { findFirst: async () => ({ id: 7, nama: "Skrining", kode: "ABC234", status: "aktif" }) },
    hasil_skrining: {
      count: async (a) => {
        counts.push(a.where);
        return counts.length === 1 ? 3 : 1;
      },
      findMany: async (a) => {
        findArgs = a;
        return [{ id: 5, selesai: false, siswa: { nama: "Budi", kelas: { nama: "4A" } } }];
      }
    }
  };

  const hasil = await hasilService.getDaftarHasil(db, SEKOLAH_ID, 7, {
    page: 2,
    limit: 1,
    search: "Bud",
    status: "belum_selesai"
  });

  assert.deepEqual(counts[0], { sesi_skrining_id: 7 });
  assert.deepEqual(findArgs.where, { sesi_skrining_id: 7, selesai: false, siswa: { nama: { contains: "Bud" } } });
  assert.equal(findArgs.skip, 1);
  assert.deepEqual(hasil.sesi, { id: 7, nama: "Skrining", kode: "ABC234", status: "aktif", jumlah_peserta: 3 });
  assert.deepEqual(hasil.items, [{ id: 5, siswa: { nama: "Budi", kelas: "4A" }, status: "belum_selesai" }]);
  assert.deepEqual(hasil.pagination, { page: 2, limit: 1, total: 1, totalPages: 1 });
});

const TES1 = { id: 24, nama: "Skrining Awal", level: 1 };
const TES2 = { id: 30, nama: "Lanjutan Inatensi", level: 2 };

function barisHasil(over = {}) {
  return {
    id: 5,
    nama_responden: "Ibu Uji",
    hubungan_responden: "Wali",
    nomor_hp_responden: "081234567890",
    waktu_mulai: new Date("2026-11-24T01:00:00Z"),
    waktu_selesai: null,
    selesai: false,
    kesimpulan: null,
    siswa: { nama: "Budi", nisn: "0000000001", kelas: { nama: "4A" } },
    sesi_skrining: { id: 7, nama: "Skrining" },
    hasil_kategori: [],
    hasil_tes: [{ tes_skrining: TES1, selesai: false, total_skor: null, kategori_hasil: null, deskripsi_hasil: null, rekomendasi_hasil: null }],
    jawaban_siswa: [
      { pertanyaan: { nomor_urut: 1, teks: "L2 butir 1", tes_skrining: TES2 }, opsi_jawaban: { label: "A", teks: "Ya", skor: 1 } },
      { pertanyaan: { nomor_urut: 2, teks: "L1 butir 2", tes_skrining: TES1 }, opsi_jawaban: { label: "0", teks: "Tidak", skor: 0 } },
      { pertanyaan: { nomor_urut: 1, teks: "L1 butir 1", tes_skrining: TES1 }, opsi_jawaban: { label: "1", teks: "Ringan", skor: 1 } }
    ],
    ...over
  };
}

test("getDetailHasil menolak hasil sekolah lain dengan 404", async () => {
  let where;
  const db = {
    hasil_skrining: {
      findFirst: async (a) => {
        where = a.where;
        return null;
      }
    }
  };
  await assert.rejects(hasilService.getDetailHasil(db, SEKOLAH_ID, 5), ditolak(404, /Hasil skrining tidak ditemukan/));
  assert.deepEqual(where, { id: 5, sesi_skrining: { sekolah_id: SEKOLAH_ID } });
});

test("getDetailHasil untuk hasil belum selesai: tanpa hasil_kategori, jawaban terurut level lalu nomor", async () => {
  const db = { hasil_skrining: { findFirst: async () => barisHasil() } };
  const d = await hasilService.getDetailHasil(db, SEKOLAH_ID, 5);

  assert.equal(d.status, "belum_selesai");
  assert.deepEqual(d.hasil_kategori, []);
  assert.deepEqual(d.hasil_tes, []);
  assert.deepEqual(d.siswa, { nama: "Budi", nisn: "0000000001", kelas: "4A" });
  assert.deepEqual(d.responden, { nama: "Ibu Uji", hubungan: "Wali", nomor_hp: "081234567890", nomor_wa: "6281234567890" });
  assert.deepEqual(
    d.jawaban.map((j) => j.teks),
    ["L1 butir 1", "L1 butir 2", "L2 butir 1"]
  );
  assert.deepEqual(d.jawaban[0], {
    tes: TES1,
    nomor_urut: 1,
    teks: "L1 butir 1",
    opsi: { label: "1", teks: "Ringan", skor: 1 }
  });
});

test("getDetailHasil memetakan snapshot hasil_kategori dan hasil_tes Level 2", async () => {
  const db = {
    hasil_skrining: {
      findFirst: async () =>
        barisHasil({
          selesai: true,
          hasil_kategori: [
            {
              kategori_asesmen: { id: 3, nama: "Inatensi" },
              skor_tertinggi: 2,
              ambang_batas: 1,
              terindikasi: true,
              deskripsi: "Desk",
              rekomendasi: "Rek"
            }
          ],
          hasil_tes: [
            { tes_skrining: TES1, selesai: true, total_skor: 4, kategori_hasil: null, deskripsi_hasil: null, rekomendasi_hasil: null },
            { tes_skrining: TES2, selesai: true, total_skor: 9, kategori_hasil: "Sedang", deskripsi_hasil: "D2", rekomendasi_hasil: "R2" }
          ]
        })
    }
  };
  const d = await hasilService.getDetailHasil(db, SEKOLAH_ID, 5);

  assert.equal(d.status, "selesai");
  assert.deepEqual(d.hasil_kategori, [
    { kategori: { id: 3, nama: "Inatensi" }, skor_tertinggi: 2, ambang_batas: 1, terindikasi: true, deskripsi: "Desk", rekomendasi: "Rek" }
  ]);
  assert.deepEqual(d.hasil_tes, [
    { tes: { id: 30, nama: "Lanjutan Inatensi" }, selesai: true, total_skor: 9, kategori_hasil: "Sedang", deskripsi_hasil: "D2", rekomendasi_hasil: "R2" }
  ]);
});
