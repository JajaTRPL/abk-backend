import { test } from "node:test";
import assert from "node:assert/strict";
import * as hasilService from "../src/services/sekolah/sekolahHasil.js";
import { teksLevel1 } from "../src/services/sekolah/teksHasil.js";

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

const LEVEL_2 = { tes_skrining: { level: 2 } };
const SESI_BARIS = {
  id: 7,
  nama: "Skrining",
  kode: "ABC234",
  status: "aktif",
  tanggal_pelaksanaan: new Date("2026-09-24T00:00:00Z")
};

/** db tiruan getDaftarHasil; count dijawab berdasarkan bentuk where agar urutan panggilan tidak penting. */
function dbDaftar(baris, { jumlah } = {}) {
  const panggilan = { counts: [], find: null };
  const db = {
    sesi_skrining: { findFirst: async () => SESI_BARIS },
    hasil_skrining: {
      count: async ({ where }) => {
        panggilan.counts.push(where);
        if (Object.keys(where).length === 1) return jumlah?.peserta ?? 9;
        if (where.selesai === true && Object.keys(where).length === 2) return jumlah?.selesai ?? 7;
        if (where.hasil_tes && Object.keys(where).length === 3) return jumlah?.level2 ?? 5;
        return jumlah?.terfilter ?? baris.length;
      },
      findMany: async (a) => {
        panggilan.find = a;
        return baris;
      }
    }
  };
  return { db, panggilan };
}

test("getDaftarHasil hanya mengambil hasil selesai, lalu memetakan tahap dan kelas", async () => {
  const { db, panggilan } = dbDaftar([
    { id: 5, selesai: true, siswa: { nama: "Andi", kelas_id: 1, kelas: { nama: "4A" } }, _count: { hasil_tes: 0 } },
    { id: 6, selesai: true, siswa: { nama: "Citra", kelas_id: 2, kelas: { nama: "4B" } }, _count: { hasil_tes: 1 } }
  ]);

  const hasil = await hasilService.getDaftarHasil(db, SEKOLAH_ID, 7, { page: 1, limit: 10 });

  assert.deepEqual(panggilan.find.where, { sesi_skrining_id: 7, selesai: true });
  assert.deepEqual(panggilan.find.orderBy, [{ siswa: { nama: "asc" } }, { id: "asc" }]);
  assert.deepEqual(panggilan.find.select._count, { select: { hasil_tes: { where: LEVEL_2 } } });
  assert.deepEqual(hasil.items, [
    { id: 5, siswa: { nama: "Andi", kelas: "4A", kelas_id: 1 }, tahap: "level_1", status: "selesai" },
    { id: 6, siswa: { nama: "Citra", kelas: "4B", kelas_id: 2 }, tahap: "level_1_dan_2", status: "selesai" }
  ]);
  assert.deepEqual(hasil.sesi, {
    id: 7,
    nama: "Skrining",
    kode: "ABC234",
    status: "aktif",
    tanggal_pelaksanaan: "2026-09-24",
    jumlah_peserta: 9,
    jumlah_selesai: 7,
    jumlah_belum_selesai: 2
  });
  assert.deepEqual(hasil.ringkasan, { level_1: 7, level_2: 5 });
});

test("getDaftarHasil memfilter tahap, kelas, dan nama; ringkasan tidak ikut tersaring", async () => {
  const { db, panggilan } = dbDaftar([], { jumlah: { terfilter: 3 } });

  const hasil = await hasilService.getDaftarHasil(db, SEKOLAH_ID, 7, {
    page: 2,
    limit: 1,
    search: "Cit",
    tahap: "level_1_dan_2",
    kelas_id: 2,
    sort: "desc"
  });

  const whereDiharapkan = {
    sesi_skrining_id: 7,
    selesai: true,
    siswa: { nama: { contains: "Cit" }, kelas_id: 2 },
    hasil_tes: { some: LEVEL_2 }
  };
  assert.deepEqual(panggilan.find.where, whereDiharapkan);
  assert.equal(panggilan.find.skip, 1);
  assert.deepEqual(panggilan.find.orderBy, [{ siswa: { nama: "desc" } }, { id: "asc" }]);
  // Ringkasan dihitung tanpa filter daftar; total memakai filter. Urutan panggilan tidak penting.
  for (const w of [
    { sesi_skrining_id: 7 },
    { sesi_skrining_id: 7, selesai: true },
    { sesi_skrining_id: 7, selesai: true, hasil_tes: { some: LEVEL_2 } },
    whereDiharapkan
  ]) {
    assert.ok(panggilan.counts.some((c) => JSON.stringify(c) === JSON.stringify(w)), JSON.stringify(w));
  }
  assert.deepEqual(hasil.ringkasan, { level_1: 7, level_2: 5 });
  assert.deepEqual(hasil.pagination, { page: 2, limit: 1, total: 3, totalPages: 3 });
});

test("getDaftarHasil tahap level_1 berarti tanpa instrumen Level 2", async () => {
  const { db, panggilan } = dbDaftar([]);
  await hasilService.getDaftarHasil(db, SEKOLAH_ID, 7, { page: 1, limit: 10, tahap: "level_1" });
  assert.deepEqual(panggilan.find.where, { sesi_skrining_id: 7, selesai: true, hasil_tes: { none: LEVEL_2 } });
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

test("getDetailHasil menolak hasil yang belum selesai dengan 404 'belum tersedia'", async () => {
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
  await assert.rejects(
    hasilService.getDetailHasil(db, SEKOLAH_ID, 5),
    {
      statusCode: 404,
      message: "Hasil skrining belum tersedia. Hasil dapat dilihat setelah orang tua menyelesaikan seluruh pengisian."
    }
  );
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

test("getDetailHasil mengirim teks Level 1 sesuai perlu_tindak_lanjut", async () => {
  const domain = (terindikasi) => ({
    kategori_asesmen: { id: 3, nama: "Inatensi", urutan: 3 },
    skor_tertinggi: terindikasi ? 2 : 0,
    ambang_batas: 1,
    terindikasi,
    deskripsi: null,
    rekomendasi: null
  });
  const detail = (terindikasi) =>
    hasilService.getDetailHasil(
      { hasil_skrining: { findFirst: async () => barisHasil({ selesai: true, hasil_kategori: [domain(terindikasi)] }) } },
      SEKOLAH_ID,
      5
    );

  const perlu = await detail(true);
  assert.deepEqual(perlu.teks_level_1, teksLevel1(true));
  assert.match(perlu.teks_level_1.arti, /mencapai ambang batas untuk memerlukan skrining lanjutan/);
  assert.match(perlu.teks_level_1.rekomendasi, /berkonsultasi dengan psikolog/);

  const tidak = await detail(false);
  assert.deepEqual(tidak.teks_level_1, teksLevel1(false));
  assert.equal(tidak.teks_level_1.rekomendasi, null);
  assert.ok(tidak.teks_level_1.arti);
});

test("getDetailHasil memetakan identitas, responden, dan jawaban terurut level lalu nomor", async () => {
  const db = { hasil_skrining: { findFirst: async () => barisHasil({ selesai: true }) } };
  const d = await hasilService.getDetailHasil(db, SEKOLAH_ID, 5);

  assert.equal(d.status, "selesai");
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
