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

test("teksSkorTertinggi memilih teks jawaban berskor tertinggi per domain", () => {
  const m = hasilService.teksSkorTertinggi([
    { kategori_asesmen_id: 1, nomor_urut: 1, skor: 2, teks: "Jarang" },
    { kategori_asesmen_id: 1, nomor_urut: 2, skor: 5, teks: "Selalu" },
    { kategori_asesmen_id: 1, nomor_urut: 3, skor: 3, teks: "Kadang-kadang" },
    { kategori_asesmen_id: 2, nomor_urut: 4, skor: 0, teks: "Tidak sama sekali" }
  ]);
  assert.equal(m.get(1), "Selalu");
  assert.equal(m.get(2), "Tidak sama sekali");
  assert.equal(m.has(9), false);
});

test("teksSkorTertinggi saat seri memakai nomor_urut terkecil", () => {
  const m = hasilService.teksSkorTertinggi([
    { kategori_asesmen_id: 4, nomor_urut: 6, skor: 2, teks: "Tidak tahu" },
    { kategori_asesmen_id: 4, nomor_urut: 5, skor: 2, teks: "Ya" }
  ]);
  assert.equal(m.get(4), "Ya");
});

test("perluTindakLanjut null sebelum Level 1 dikirim, selain itu ada domain terindikasi", () => {
  assert.equal(hasilService.perluTindakLanjut([]), null);
  assert.equal(hasilService.perluTindakLanjut([{ terindikasi: false }, { terindikasi: true }]), true);
  assert.equal(hasilService.perluTindakLanjut([{ terindikasi: false }]), false);
});

test("getDetailHasil: Level 1 terkirim tetapi Level 2 berjalan tetap perlu_tindak_lanjut true", async () => {
  const db = {
    hasil_skrining: {
      findFirst: async () =>
        barisHasil({
          selesai: false,
          hasil_kategori: [
            { kategori_asesmen: { id: 3, nama: "Inatensi", urutan: 2 }, skor_tertinggi: 1, ambang_batas: 1, terindikasi: true, deskripsi: null, rekomendasi: null }
          ]
        })
    }
  };
  const d = await hasilService.getDetailHasil(db, SEKOLAH_ID, 5);
  assert.equal(d.status, "belum_selesai");
  assert.equal(d.perlu_tindak_lanjut, true);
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
    sesi_skrining: { id: 7, nama: "Skrining", kode: "ABC234", tanggal_pelaksanaan: new Date("2026-11-24T00:00:00Z") },
    hasil_kategori: [],
    hasil_tes: [{ tes_skrining: TES1, selesai: false, total_skor: null, kategori_hasil: null, deskripsi_hasil: null, rekomendasi_hasil: null }],
    jawaban_siswa: [
      { pertanyaan: { nomor_urut: 1, teks: "L2 butir 1", kategori_asesmen_id: 3, tes_skrining: TES2 }, opsi_jawaban: { label: "A", teks: "Ya", skor: 1 } },
      { pertanyaan: { nomor_urut: 2, teks: "L1 butir 2", kategori_asesmen_id: 1, tes_skrining: TES1 }, opsi_jawaban: { label: "0", teks: "Tidak", skor: 0 } },
      { pertanyaan: { nomor_urut: 1, teks: "L1 butir 1", kategori_asesmen_id: 1, tes_skrining: TES1 }, opsi_jawaban: { label: "1", teks: "Ringan", skor: 1 } }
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
  assert.equal(d.perlu_tindak_lanjut, null);
  assert.deepEqual(d.sesi, { id: 7, nama: "Skrining", kode: "ABC234", tanggal_pelaksanaan: "2026-11-24" });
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
              kategori_asesmen: { id: 3, nama: "Inatensi", urutan: 2 },
              skor_tertinggi: 2,
              ambang_batas: 1,
              terindikasi: true,
              deskripsi: "Desk",
              rekomendasi: "Rek"
            },
            {
              kategori_asesmen: { id: 9, nama: "Mania", urutan: 7 },
              skor_tertinggi: 0,
              ambang_batas: 2,
              terindikasi: false,
              deskripsi: null,
              rekomendasi: null
            }
          ],
          jawaban_siswa: [
            // Jawaban Level 2 domain 3 berskor lebih tinggi dan tidak boleh ikut dihitung.
            { pertanyaan: { nomor_urut: 1, teks: "L2 butir 1", kategori_asesmen_id: 3, tes_skrining: TES2 }, opsi_jawaban: { label: "4", teks: "Selalu", skor: 4 } },
            { pertanyaan: { nomor_urut: 3, teks: "L1 butir 3", kategori_asesmen_id: 3, tes_skrining: TES1 }, opsi_jawaban: { label: "2", teks: "Ringan", skor: 2 } }
          ],
          hasil_tes: [
            { tes_skrining: TES1, selesai: true, total_skor: 4, kategori_hasil: null, deskripsi_hasil: null, rekomendasi_hasil: null },
            {
              tes_skrining: TES2, selesai: true, total_skor: 36, metode_skoring: "t_score", skor_prorata: 36,
              rata_rata: null, t_score: { toString: () => "68.7" },
              kategori_hasil: "Sedang", deskripsi_hasil: "D2", rekomendasi_hasil: "R2"
            }
          ]
        })
    }
  };
  const d = await hasilService.getDetailHasil(db, SEKOLAH_ID, 5);

  assert.equal(d.status, "selesai");
  assert.equal(d.perlu_tindak_lanjut, true);
  assert.deepEqual(d.hasil_kategori, [
    {
      kategori: { id: 3, nama: "Inatensi", urutan: 2 },
      skor_tertinggi: 2,
      skor_tertinggi_teks: "Ringan",
      ambang_batas: 1,
      terindikasi: true,
      deskripsi: "Desk",
      rekomendasi: "Rek"
    },
    {
      kategori: { id: 9, nama: "Mania", urutan: 7 },
      skor_tertinggi: 0,
      skor_tertinggi_teks: null,
      ambang_batas: 2,
      terindikasi: false,
      deskripsi: null,
      rekomendasi: null
    }
  ]);
  assert.deepEqual(Object.keys(d.jawaban[0]), ["tes", "nomor_urut", "teks", "opsi"]);
  assert.deepEqual(d.hasil_tes, [
    {
      tes: { id: 30, nama: "Lanjutan Inatensi" }, selesai: true, metode_skoring: "t_score", total_skor: 36,
      skor_prorata: 36, rata_rata: null, t_score: 68.7,
      kategori_hasil: "Sedang", deskripsi_hasil: "D2", rekomendasi_hasil: "R2"
    }
  ]);
});

// ---------------------------------------------------------------------------------------------
// Tambahan di luar rancangan Fagan: kolom ekstra daftar/detail dan tinjauan sekolah.

test("getDaftarHasil: data tambahan di kunci tambahan, kolom bawaan tetap", async () => {
  const db = {
    sesi_skrining: { findFirst: async () => ({ id: 3, nama: "Sesi", kode: "ABC123", status: "aktif" }) },
    hasil_skrining: {
      count: async () => 1,
      findMany: async () => [
        {
          id: 7,
          selesai: false,
          nama_responden: "Ibu Uji",
          hubungan_responden: "orang_tua",
          waktu_mulai: new Date("2026-11-24T03:00:00Z"),
          waktu_selesai: null,
          siswa: { id: 1, nama: "Siswa Satu", nisn: "0000000001", kelas: { id: 4, nama: "4A" } },
          tinjauan: null,
          hasil_kategori: [{ terindikasi: true, kategori_asesmen: { nama: "Depresi", urutan: 4 } }],
          hasil_tes: [{ tes_skrining: { level: 1 } }, { tes_skrining: { level: 2 } }]
        }
      ]
    }
  };
  const { items, tambahan } = await hasilService.getDaftarHasil(db, SEKOLAH_ID, 3, { page: 1, limit: 10 });
  assert.deepEqual(items, [{ id: 7, siswa: { nama: "Siswa Satu", kelas: "4A" }, status: "belum_selesai" }]);
  const x = tambahan[7];
  assert.equal(x.kelas_id, 4);
  assert.equal(x.level1_selesai, true);
  assert.equal(x.tahap, "level2");
  assert.deepEqual(x.domain_terindikasi, ["Depresi"]);
  assert.equal(x.tinjauan, "belum_ditinjau");
});

test("simpanTinjauan menolak hasil yang belum selesai", async () => {
  const db = { hasil_skrining: { findFirst: async () => ({ id: 7, selesai: false }) } };
  await assert.rejects(hasilService.simpanTinjauan(db, SEKOLAH_ID, 7, { status: "dirujuk", catatan: null }), {
    statusCode: 409,
    message: "Hasil skrining belum selesai."
  });
});

test("simpanTinjauan melakukan upsert satu baris per hasil", async () => {
  let arg;
  const db = {
    hasil_skrining: { findFirst: async () => ({ id: 7, selesai: true }) },
    tinjauan: {
      upsert: async (a) => {
        arg = a;
        return { status: "dirujuk", catatan: "Ke psikolog", updated_at: new Date() };
      }
    }
  };
  const hasil = await hasilService.simpanTinjauan(db, SEKOLAH_ID, 7, { status: "dirujuk", catatan: "Ke psikolog" });
  assert.deepEqual(arg.where, { hasil_skrining_id: 7 });
  assert.deepEqual(arg.create, { status: "dirujuk", catatan: "Ke psikolog", hasil_skrining_id: 7 });
  assert.equal(hasil.status, "dirujuk");
});
