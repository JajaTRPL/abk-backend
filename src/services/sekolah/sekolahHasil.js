/**
 * Layanan Hasil Sesi Skrining untuk akun Sekolah.
 * Hasil dibatasi lewat sesi_skrining.sekolah_id; milik sekolah lain diperlakukan sebagai tidak ada (404).
 *
 * Bentuk respons mengikuti rancangan Fagan (getDaftarHasil/getDetailHasil) apa adanya. Data yang dipakai
 * frontend tetapi belum ada di rancangan itu (tahap, tinjauan, skor maksimal, dsb.) dikumpulkan di kunci
 * `tambahan`, sampai tersedia versi resminya. Tinjauan (simpanTinjauan) belum ada di rancangan Fagan.
 */

import AppError from "../../utils/appError.js";

const statusHasil = (selesai) => (selesai ? "selesai" : "belum_selesai");

/** Instrumen Level 2 yang ditugaskan berarti siswa lanjut ke Level 2. */
const tahapDari = (hasilTes) => (hasilTes.some((t) => t.tes_skrining.level === 2) ? "level2" : "level1");

/**
 * Nomor HP ke format https://wa.me/<nomor>: hanya angka, awalan 0 diganti 62.
 * @param {string} nomor
 * @returns {string}
 */
export function nomorWa(nomor) {
  const angka = String(nomor).replace(/\D/g, "");
  return angka.startsWith("0") ? `62${angka.slice(1)}` : angka;
}

/**
 * @param {object} db
 * @param {number} sekolahId
 * @param {number} sesiId
 * @param {{ page: number, limit: number, search?: string, status?: "selesai" | "belum_selesai",
 *   kelas_id?: number, terindikasi?: boolean, tinjauan?: string, tahap?: "level1" | "level2" }} params
 */
export async function getDaftarHasil(db, sekolahId, sesiId, { page = 1, limit = 10, search, status, kelas_id, terindikasi, tinjauan, tahap }) {
  const sesi = await db.sesi_skrining.findFirst({
    where: { id: sesiId, sekolah_id: sekolahId },
    select: { id: true, nama: true, kode: true, status: true }
  });
  if (!sesi) throw AppError.notFound("Sesi skrining tidak ditemukan.");

  const where = { sesi_skrining_id: sesiId };
  if (status) where.selesai = status === "selesai";
  if (search) where.siswa = { nama: { contains: search } };

  // Filter tambahan (belum ada di rancangan Fagan).
  const and = [];
  if (kelas_id !== undefined) and.push({ siswa: { kelas_id } });
  if (terindikasi === true) and.push({ hasil_kategori: { some: { terindikasi: true } } });
  if (terindikasi === false) and.push({ hasil_kategori: { none: { terindikasi: true } } });
  if (tinjauan === "belum_ditinjau") {
    and.push({ OR: [{ tinjauan: { is: null } }, { tinjauan: { is: { status: "belum_ditinjau" } } }] });
  } else if (tinjauan) {
    and.push({ tinjauan: { is: { status: tinjauan } } });
  }
  if (tahap === "level2") and.push({ hasil_tes: { some: { tes_skrining: { level: 2 } } } });
  if (tahap === "level1") and.push({ hasil_tes: { none: { tes_skrining: { level: 2 } } } });
  if (and.length > 0) where.AND = and;

  const [jumlah_peserta, total, items] = await Promise.all([
    db.hasil_skrining.count({ where: { sesi_skrining_id: sesiId } }),
    db.hasil_skrining.count({ where }),
    db.hasil_skrining.findMany({
      where,
      select: {
        id: true,
        selesai: true,
        nama_responden: true,
        hubungan_responden: true,
        waktu_mulai: true,
        waktu_selesai: true,
        siswa: { select: { id: true, nama: true, nisn: true, kelas: { select: { id: true, nama: true } } } },
        tinjauan: { select: { status: true } },
        hasil_kategori: {
          select: { terindikasi: true, kategori_asesmen: { select: { nama: true, urutan: true } } },
          orderBy: { kategori_asesmen: { urutan: "asc" } }
        },
        hasil_tes: { select: { tes_skrining: { select: { level: true } } } }
      },
      orderBy: [{ created_at: "desc" }, { id: "desc" }],
      skip: (page - 1) * limit,
      take: limit
    })
  ]);

  return {
    sesi: { ...sesi, jumlah_peserta },
    items: items.map((h) => ({
      id: h.id,
      // Kelas saat ini, bukan kelas saat skrining; skema belum menyimpannya (Q21).
      siswa: { nama: h.siswa.nama, kelas: h.siswa.kelas.nama },
      status: statusHasil(h.selesai)
    })),
    // Data di luar rancangan Fagan, per id hasil. Kolom bawaan di atas tidak diubah.
    tambahan: Object.fromEntries(
      items.map((h) => {
        const terindikasiList = (h.hasil_kategori ?? []).filter((k) => k.terindikasi).map((k) => k.kategori_asesmen.nama);
        return [
          h.id,
          {
            siswa_id: h.siswa.id,
            nisn: h.siswa.nisn,
            kelas_id: h.siswa.kelas.id,
            selesai: h.selesai,
            level1_selesai: (h.hasil_kategori ?? []).length > 0,
            tahap: tahapDari(h.hasil_tes ?? []),
            nama_responden: h.nama_responden,
            hubungan_responden: h.hubungan_responden,
            waktu_mulai: h.waktu_mulai,
            waktu_selesai: h.waktu_selesai,
            jumlah_domain_terindikasi: terindikasiList.length,
            domain_terindikasi: terindikasiList,
            tinjauan: h.tinjauan?.status ?? "belum_ditinjau"
          }
        ];
      })
    ),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 }
  };
}

/** Nama lama, dipakai rute super admin. */
export const getHasilSesi = getDaftarHasil;

const TES = { select: { id: true, nama: true, level: true } };

/**
 * Teks opsi pada jawaban berskor tertinggi per domain ("Skor Domain Tertinggi"). Seri: nomor_urut terkecil.
 * Teks diambil dari opsi yang dipilih, bukan dicari dari angka, karena satu skor bisa milik beberapa opsi
 * ("Ya" dan "Tidak tahu" sama-sama 2). Pemanggil hanya mengirim jawaban Level 1.
 * @param {Array<{ kategori_asesmen_id: number, nomor_urut: number, skor: number, teks: string }>} jawaban
 * @returns {Map<number, string>}
 */
export function teksSkorTertinggi(jawaban) {
  const terbaik = new Map();
  for (const j of jawaban) {
    const b = terbaik.get(j.kategori_asesmen_id);
    if (!b || j.skor > b.skor || (j.skor === b.skor && j.nomor_urut < b.nomor_urut)) {
      terbaik.set(j.kategori_asesmen_id, j);
    }
  }
  return new Map([...terbaik].map(([id, j]) => [id, j.teks]));
}

/**
 * true bila ada domain Level 1 terindikasi; null selama Level 1 belum dikirim (hasil_kategori kosong).
 * Tidak memakai hasil_skrining.selesai: percobaan tetap belum selesai selama Level 2 berjalan,
 * padahal tanda tindak lanjut sudah pasti sejak Level 1 dikirim.
 * @param {Array<{ terindikasi: boolean }>} hasil_kategori
 * @returns {boolean | null}
 */
export function perluTindakLanjut(hasil_kategori) {
  if (hasil_kategori.length === 0) return null;
  return hasil_kategori.some((k) => k.terindikasi);
}

/** Kolom Decimal dibaca Prisma sebagai objek Decimal; kirim sebagai angka JSON biasa. */
const angka = (d) => (d === null || d === undefined ? null : Number(d.toString()));

/** Kolom @db.Date dibaca Prisma sebagai tengah malam UTC; format dari bagian UTC agar tanggal tidak bergeser. */
const tanggal = (d) => (d ? d.toISOString().slice(0, 10) : null);

function formatTinjauan(t) {
  return t
    ? { status: t.status, catatan: t.catatan, updated_at: t.updated_at }
    : { status: "belum_ditinjau", catatan: null, updated_at: null };
}

/**
 * @param {object} db
 * @param {number} sekolahId
 * @param {number} hasilId
 */
export async function getDetailHasil(db, sekolahId, hasilId) {
  const h = await db.hasil_skrining.findFirst({
    where: { id: hasilId, sesi_skrining: { sekolah_id: sekolahId } },
    include: {
      siswa: { select: { id: true, nama: true, nisn: true, jenis_kelamin: true, kelas: { select: { id: true, nama: true } } } },
      sesi_skrining: { select: { id: true, nama: true, kode: true, status: true, tanggal_pelaksanaan: true } },
      tinjauan: true,
      hasil_kategori: {
        include: { kategori_asesmen: { select: { id: true, nama: true, urutan: true } } },
        orderBy: { kategori_asesmen: { urutan: "asc" } }
      },
      hasil_tes: {
        include: {
          tes_skrining: {
            select: {
              ...TES.select,
              // Tambahan: untuk skor maksimal instrumen.
              pertanyaan: { where: { aktif: true }, select: { opsi_jawaban: { select: { skor: true } } } }
            }
          }
        },
        orderBy: { id: "asc" }
      },
      jawaban_siswa: {
        include: {
          pertanyaan: { select: { nomor_urut: true, teks: true, kategori_asesmen_id: true, tes_skrining: TES } },
          opsi_jawaban: { select: { label: true, teks: true, skor: true } }
        }
      }
    }
  });
  if (!h) throw AppError.notFound("Hasil skrining tidak ditemukan.");

  const jawaban = h.jawaban_siswa
    .map((j) => ({ tes: j.pertanyaan.tes_skrining, nomor_urut: j.pertanyaan.nomor_urut, teks: j.pertanyaan.teks, opsi: j.opsi_jawaban }))
    .sort((a, b) => a.tes.level - b.tes.level || a.tes.id - b.tes.id || a.nomor_urut - b.nomor_urut);

  const teksTertinggi = teksSkorTertinggi(
    h.jawaban_siswa
      .filter((j) => j.pertanyaan.tes_skrining.level === 1)
      .map((j) => ({
        kategori_asesmen_id: j.pertanyaan.kategori_asesmen_id,
        nomor_urut: j.pertanyaan.nomor_urut,
        skor: j.opsi_jawaban.skor,
        teks: j.opsi_jawaban.teks
      }))
  );

  const s = h.sesi_skrining;

  return {
    id: h.id,
    siswa: { nama: h.siswa.nama, nisn: h.siswa.nisn, kelas: h.siswa.kelas.nama },
    sesi: { id: s.id, nama: s.nama, kode: s.kode, tanggal_pelaksanaan: tanggal(s.tanggal_pelaksanaan) },
    responden: {
      nama: h.nama_responden,
      hubungan: h.hubungan_responden,
      nomor_hp: h.nomor_hp_responden,
      nomor_wa: nomorWa(h.nomor_hp_responden)
    },
    status: statusHasil(h.selesai),
    waktu_mulai: h.waktu_mulai,
    waktu_selesai: h.waktu_selesai,
    kesimpulan: h.kesimpulan,
    perlu_tindak_lanjut: perluTindakLanjut(h.hasil_kategori),
    hasil_kategori: h.hasil_kategori.map((k) => ({
      kategori: k.kategori_asesmen,
      skor_tertinggi: k.skor_tertinggi,
      skor_tertinggi_teks: teksTertinggi.get(k.kategori_asesmen.id) ?? null,
      ambang_batas: k.ambang_batas,
      terindikasi: k.terindikasi,
      deskripsi: k.deskripsi,
      rekomendasi: k.rekomendasi
    })),
    hasil_tes: h.hasil_tes
      .filter((t) => t.tes_skrining.level !== 1)
      .map((t) => ({
        tes: { id: t.tes_skrining.id, nama: t.tes_skrining.nama },
        selesai: t.selesai,
        metode_skoring: t.metode_skoring,
        total_skor: t.total_skor,
        skor_prorata: t.skor_prorata,
        rata_rata: angka(t.rata_rata),
        t_score: angka(t.t_score),
        kategori_hasil: t.kategori_hasil,
        deskripsi_hasil: t.deskripsi_hasil,
        rekomendasi_hasil: t.rekomendasi_hasil
      })),
    jawaban,
    // Data di luar rancangan Fagan. Kolom bawaan di atas tidak diubah.
    tambahan: {
      siswa_id: h.siswa.id,
      jenis_kelamin: h.siswa.jenis_kelamin,
      kelas_id: h.siswa.kelas.id,
      sesi_status: s.status,
      selesai: h.selesai,
      tahap: tahapDari(h.hasil_tes),
      waktu_persetujuan: h.waktu_persetujuan,
      tinjauan: formatTinjauan(h.tinjauan),
      // Skor maksimal instrumen Level 2 per id tes = jumlah skor opsi tertinggi tiap butir aktif.
      skor_maksimal: Object.fromEntries(
        h.hasil_tes
          .filter((t) => t.tes_skrining.level !== 1)
          .map((t) => [
            t.tes_skrining.id,
            (t.tes_skrining.pertanyaan ?? []).reduce((n, p) => n + Math.max(0, ...p.opsi_jawaban.map((o) => o.skor)), 0)
          ])
      )
    }
  };
}

/**
 * Menyimpan (upsert) satu tinjauan per hasil. Hanya untuk hasil yang sudah selesai.
 * Belum ada di rancangan Fagan; sementara memakai versi ini.
 * @param {object} db
 * @param {number} sekolahId
 * @param {number} id
 * @param {{ status: string, catatan: string | null }} data
 */
export async function simpanTinjauan(db, sekolahId, id, data) {
  const hasil = await db.hasil_skrining.findFirst({ where: { id, sesi_skrining: { sekolah_id: sekolahId } } });
  if (!hasil) throw AppError.notFound("Hasil skrining tidak ditemukan.");
  if (!hasil.selesai) throw AppError.conflict("Hasil skrining belum selesai.");

  const t = await db.tinjauan.upsert({
    where: { hasil_skrining_id: id },
    update: data,
    create: { ...data, hasil_skrining_id: id }
  });
  return formatTinjauan(t);
}
