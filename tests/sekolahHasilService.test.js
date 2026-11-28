import { test } from "node:test";
import assert from "node:assert/strict";
import { getHasilSesi, getDetailHasil, simpanTinjauan } from "../src/services/sekolah/sekolahHasil.js";
import { validasiQueryDaftarHasil, validasiTinjauan } from "../src/validators/sekolah/sekolahHasil.js";

const BARIS_HASIL = {
  id: 7,
  nama_responden: "Ibu Uji",
  hubungan_responden: "orang_tua",
  selesai: true,
  waktu_mulai: new Date("2026-11-24T03:00:00Z"),
  waktu_selesai: new Date("2026-11-24T03:20:00Z"),
  siswa: { id: 1, nama: "Siswa Satu", nisn: "0000000001", kelas: { id: 1, nama: "4A" } },
  tinjauan: null,
  hasil_kategori: [
    { terindikasi: false, kategori_asesmen: { nama: "Gejala Somatik", urutan: 1 } },
    { terindikasi: true, kategori_asesmen: { nama: "Depresi", urutan: 4 } }
  ],
  hasil_tes: [
    { selesai: true, tes_skrining: { level: 1 } },
    { selesai: true, tes_skrining: { level: 2 } }
  ]
};

test("getHasilSesi: sesi sekolah lain menghasilkan 404", async () => {
  const db = { sesi_skrining: { findFirst: async () => null } };
  await assert.rejects(getHasilSesi(db, 10, 5, { page: 1, limit: 10 }), { statusCode: 404 });
});

test("getHasilSesi menyusun baris dan menyaring lewat sesi", async () => {
  let where;
  const db = {
    sesi_skrining: { findFirst: async (a) => (a.where.sekolah_id === 10 ? { id: 5 } : null) },
    hasil_skrining: {
      count: async () => 1,
      findMany: async (a) => {
        where = a.where;
        return [BARIS_HASIL];
      }
    }
  };
  const hasil = await getHasilSesi(db, 10, 5, { page: 1, limit: 10, tahap: "level2", tinjauan: "belum_ditinjau" });

  assert.equal(where.sesi_skrining_id, 5);
  assert.deepEqual(where.AND[0], {
    OR: [{ tinjauan: { is: null } }, { tinjauan: { is: { status: "belum_ditinjau" } } }]
  });
  assert.deepEqual(where.AND[1], { hasil_tes: { some: { tes_skrining: { level: 2 } } } });

  const baris = hasil.items[0];
  assert.equal(baris.status, "selesai");
  assert.equal(baris.tahap, "level2");
  assert.equal(baris.level1_selesai, true);
  assert.equal(baris.jumlah_domain_terindikasi, 1);
  assert.deepEqual(baris.domain_terindikasi, ["Depresi"]);
  assert.equal(baris.tinjauan, "belum_ditinjau");
});

test("getDetailHasil dibatasi lewat sekolah penyelenggara sesi", async () => {
  let where;
  const db = {
    hasil_skrining: {
      findFirst: async (a) => {
        where = a.where;
        return null;
      }
    }
  };
  await assert.rejects(getDetailHasil(db, 10, 7), { statusCode: 404, message: "Hasil skrining tidak ditemukan." });
  assert.deepEqual(where, { id: 7, sesi_skrining: { sekolah_id: 10 } });
});

test("getDetailHasil menghitung skor maksimal dan tinjauan default", async () => {
  const db = {
    hasil_skrining: {
      findFirst: async () => ({
        ...BARIS_HASIL,
        nomor_hp_responden: "0812",
        waktu_persetujuan: BARIS_HASIL.waktu_mulai,
        kesimpulan: "Selesai.",
        sesi_skrining: { id: 5, kode: "ABC234", nama: "Sesi" },
        hasil_kategori: [
          {
            kategori_asesmen_id: 4,
            kategori_asesmen: { nama: "Depresi", urutan: 4 },
            skor_tertinggi: 3,
            ambang_batas: 2,
            terindikasi: true,
            deskripsi: "d",
            rekomendasi: "r"
          }
        ],
        hasil_tes: [
          {
            tes_skrining_id: 3,
            tes_skrining: {
              nama: "Depresi Level 2",
              level: 2,
              pertanyaan: [
                { opsi_jawaban: [{ skor: 0 }, { skor: 4 }] },
                { opsi_jawaban: [{ skor: 0 }, { skor: 3 }] }
              ]
            },
            total_skor: 5,
            kategori_hasil: "Sedang",
            selesai: true
          }
        ],
        jawaban_siswa: [
          {
            pertanyaan: { id: 22, tes_skrining_id: 3, kategori_asesmen_id: 4, nomor_urut: 2, teks: "Butir dua" },
            opsi_jawaban: { teks: "Sering", skor: 3 }
          },
          {
            pertanyaan: { id: 21, tes_skrining_id: 3, kategori_asesmen_id: 4, nomor_urut: 1, teks: "Butir satu" },
            opsi_jawaban: { teks: "Jarang", skor: 2 }
          }
        ]
      })
    }
  };
  const hasil = await getDetailHasil(db, 10, 7);
  assert.equal(hasil.responden.nomor_hp, "0812");
  assert.equal(hasil.hasil_kategori[0].nama, "Depresi");
  assert.equal(hasil.hasil_tes[0].skor_maksimal, 7);
  assert.deepEqual(
    hasil.hasil_tes[0].jawaban.map((j) => [j.nomor_urut, j.pertanyaan, j.jawaban, j.skor]),
    [
      [1, "Butir satu", "Jarang", 2],
      [2, "Butir dua", "Sering", 3]
    ]
  );
  assert.deepEqual(hasil.tinjauan, { status: "belum_ditinjau", catatan: null, updated_at: null });
});

test("simpanTinjauan menolak hasil yang belum selesai", async () => {
  const db = { hasil_skrining: { findFirst: async () => ({ id: 7, selesai: false }) } };
  await assert.rejects(simpanTinjauan(db, 10, 7, { status: "dirujuk", catatan: null }), {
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
  const hasil = await simpanTinjauan(db, 10, 7, { status: "dirujuk", catatan: "Ke psikolog" });
  assert.deepEqual(arg.where, { hasil_skrining_id: 7 });
  assert.deepEqual(arg.create, { status: "dirujuk", catatan: "Ke psikolog", hasil_skrining_id: 7 });
  assert.equal(hasil.status, "dirujuk");
});

test("validasiTinjauan dan validasiQueryDaftarHasil", () => {
  assert.deepEqual(validasiTinjauan({ status: "sudah_ditinjau", catatan: "  ok  " }), {
    status: "sudah_ditinjau",
    catatan: "ok"
  });
  assert.deepEqual(validasiTinjauan({ status: "dirujuk", catatan: "" }), { status: "dirujuk", catatan: null });
  assert.throws(() => validasiTinjauan({}), { statusCode: 400 });
  assert.throws(() => validasiTinjauan({ status: "lainnya" }), { statusCode: 400 });
  assert.throws(() => validasiTinjauan({ status: "dirujuk", catatan: "x".repeat(2001) }), { statusCode: 400 });

  const q = validasiQueryDaftarHasil({ terindikasi: "true", tahap: "level1", status: "selesai" });
  assert.equal(q.terindikasi, true);
  assert.equal(q.tahap, "level1");
  assert.throws(() => validasiQueryDaftarHasil({ terindikasi: "ya" }), { statusCode: 400 });
});
