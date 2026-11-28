/**
 * Layanan Hasil Skrining dan Tinjauan untuk akun Sekolah.
 *
 * Hasil dibatasi lewat sesi_skrining.sekolah_id, bukan siswa.sekolah_id, sehingga hasil tetap milik
 * sekolah penyelenggara walaupun siswanya pindah sekolah (D23). Hasil dibaca dari snapshot yang
 * disimpan saat pengisian, tidak pernah dihitung ulang (D41).
 *
 * Catatan: `kelas` adalah kelas siswa saat ini; skema belum menyimpan kelas saat skrining (Q21).
 */

import AppError from "../../utils/appError.js";

const SELECT_SISWA = {
  id: true,
  nama: true,
  nisn: true,
  kelas: { select: { id: true, nama: true } }
};

/** Instrumen Level 2 yang ditugaskan berarti siswa lanjut ke Level 2. */
function tahapDari(hasilTes) {
  return hasilTes.some((t) => t.tes_skrining.level === 2) ? "level2" : "level1";
}

/**
 * @param {object} db
 * @param {number} sekolahId
 * @param {number} sesiId
 */
async function pastikanSesiMilikSekolah(db, sekolahId, sesiId) {
  const sesi = await db.sesi_skrining.findFirst({ where: { id: sesiId, sekolah_id: sekolahId }, select: { id: true } });
  if (!sesi) throw AppError.notFound("Sesi tidak ditemukan.");
}

/**
 * Daftar hasil (peserta) satu sesi. Dipakai juga oleh layar pantau sesi.
 * @param {object} db
 * @param {number} sekolahId
 * @param {number} sesiId
 * @param {{ page: number, limit: number, search?: string, kelas_id?: number, status?: string,
 *   terindikasi?: boolean, tinjauan?: string, tahap?: string }} params
 */
export async function getHasilSesi(db, sekolahId, sesiId, params) {
  const { page = 1, limit = 10, search, kelas_id, status, terindikasi, tinjauan, tahap } = params;
  await pastikanSesiMilikSekolah(db, sekolahId, sesiId);

  const and = [];
  if (search) and.push({ siswa: { OR: [{ nama: { contains: search } }, { nisn: { contains: search } }] } });
  if (kelas_id !== undefined) and.push({ siswa: { kelas_id } });
  if (status) and.push({ selesai: status === "selesai" });
  if (terindikasi === true) and.push({ hasil_kategori: { some: { terindikasi: true } } });
  if (terindikasi === false) and.push({ hasil_kategori: { none: { terindikasi: true } } });
  if (tinjauan === "belum_ditinjau") {
    and.push({ OR: [{ tinjauan: { is: null } }, { tinjauan: { is: { status: "belum_ditinjau" } } }] });
  } else if (tinjauan) {
    and.push({ tinjauan: { is: { status: tinjauan } } });
  }
  if (tahap === "level2") and.push({ hasil_tes: { some: { tes_skrining: { level: 2 } } } });
  if (tahap === "level1") and.push({ hasil_tes: { none: { tes_skrining: { level: 2 } } } });

  const where = { sesi_skrining_id: sesiId, ...(and.length > 0 ? { AND: and } : {}) };

  const total = await db.hasil_skrining.count({ where });
  const items = await db.hasil_skrining.findMany({
    where,
    include: {
      siswa: { select: SELECT_SISWA },
      tinjauan: { select: { status: true } },
      hasil_kategori: {
        select: { terindikasi: true, kategori_asesmen: { select: { nama: true, urutan: true } } },
        orderBy: { kategori_asesmen: { urutan: "asc" } }
      },
      hasil_tes: { select: { selesai: true, tes_skrining: { select: { level: true } } } }
    },
    orderBy: [{ siswa: { nama: "asc" } }, { id: "asc" }],
    skip: (page - 1) * limit,
    take: limit
  });

  return {
    items: items.map((h) => {
      const terindikasiList = h.hasil_kategori.filter((k) => k.terindikasi).map((k) => k.kategori_asesmen.nama);
      return {
        id: h.id,
        siswa: h.siswa,
        nama_responden: h.nama_responden,
        hubungan_responden: h.hubungan_responden,
        status: h.selesai ? "selesai" : "sedang_berjalan",
        selesai: h.selesai,
        level1_selesai: h.hasil_kategori.length > 0,
        tahap: tahapDari(h.hasil_tes),
        waktu_mulai: h.waktu_mulai,
        waktu_selesai: h.waktu_selesai,
        jumlah_domain_terindikasi: terindikasiList.length,
        domain_terindikasi: terindikasiList,
        tinjauan: h.tinjauan?.status ?? "belum_ditinjau"
      };
    }),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 }
  };
}

async function cariHasil(db, sekolahId, id, include) {
  const hasil = await db.hasil_skrining.findFirst({
    where: { id, sesi_skrining: { sekolah_id: sekolahId } },
    include
  });
  if (!hasil) throw AppError.notFound("Hasil skrining tidak ditemukan.");
  return hasil;
}

function formatTinjauan(t) {
  return t
    ? { status: t.status, catatan: t.catatan, updated_at: t.updated_at }
    : { status: "belum_ditinjau", catatan: null, updated_at: null };
}

/**
 * Detail satu hasil: responden, hasil per domain Level 1, hasil instrumen Level 2, dan tinjauan.
 * @param {object} db
 * @param {number} sekolahId
 * @param {number} id
 */
export async function getDetailHasil(db, sekolahId, id) {
  const h = await cariHasil(db, sekolahId, id, {
    siswa: { select: { ...SELECT_SISWA, jenis_kelamin: true } },
    sesi_skrining: { select: { id: true, kode: true, nama: true, status: true, tanggal_pelaksanaan: true } },
    tinjauan: true,
    hasil_kategori: {
      include: { kategori_asesmen: { select: { nama: true, urutan: true } } },
      orderBy: { kategori_asesmen: { urutan: "asc" } }
    },
    hasil_tes: {
      include: {
        tes_skrining: {
          select: {
            id: true,
            nama: true,
            level: true,
            pertanyaan: { where: { aktif: true }, select: { opsi_jawaban: { select: { skor: true } } } }
          }
        }
      },
      orderBy: { tes_skrining: { level: "asc" } }
    },
    jawaban_siswa: {
      select: {
        pertanyaan: { select: { id: true, tes_skrining_id: true, kategori_asesmen_id: true, nomor_urut: true, teks: true } },
        opsi_jawaban: { select: { teks: true, skor: true } }
      }
    }
  });

  // Jawaban per butir, dikelompokkan per instrumen dan diurutkan sesuai nomor butir.
  const jawabanPerTes = new Map();
  for (const j of h.jawaban_siswa ?? []) {
    const list = jawabanPerTes.get(j.pertanyaan.tes_skrining_id) ?? [];
    list.push({
      pertanyaan_id: j.pertanyaan.id,
      kategori_asesmen_id: j.pertanyaan.kategori_asesmen_id,
      nomor_urut: j.pertanyaan.nomor_urut,
      pertanyaan: j.pertanyaan.teks,
      jawaban: j.opsi_jawaban.teks,
      skor: j.opsi_jawaban.skor
    });
    jawabanPerTes.set(j.pertanyaan.tes_skrining_id, list);
  }
  for (const list of jawabanPerTes.values()) list.sort((x, y) => x.nomor_urut - y.nomor_urut);

  return {
    id: h.id,
    siswa: h.siswa,
    sesi: h.sesi_skrining,
    responden: {
      nama: h.nama_responden,
      nomor_hp: h.nomor_hp_responden,
      hubungan: h.hubungan_responden
    },
    waktu_persetujuan: h.waktu_persetujuan,
    waktu_mulai: h.waktu_mulai,
    waktu_selesai: h.waktu_selesai,
    selesai: h.selesai,
    status: h.selesai ? "selesai" : "sedang_berjalan",
    tahap: tahapDari(h.hasil_tes),
    kesimpulan: h.kesimpulan,
    hasil_kategori: h.hasil_kategori.map((k) => ({
      kategori_asesmen_id: k.kategori_asesmen_id,
      nama: k.kategori_asesmen.nama,
      urutan: k.kategori_asesmen.urutan,
      skor_tertinggi: k.skor_tertinggi,
      ambang_batas: k.ambang_batas,
      terindikasi: k.terindikasi,
      deskripsi: k.deskripsi,
      rekomendasi: k.rekomendasi
    })),
    hasil_tes: h.hasil_tes.map((t) => ({
      tes_skrining_id: t.tes_skrining_id,
      nama: t.tes_skrining.nama,
      level: t.tes_skrining.level,
      total_skor: t.total_skor,
      // Skor maksimal = jumlah skor opsi tertinggi tiap butir aktif.
      skor_maksimal: t.tes_skrining.pertanyaan.reduce(
        (n, p) => n + Math.max(0, ...p.opsi_jawaban.map((o) => o.skor)),
        0
      ),
      kategori_hasil: t.kategori_hasil,
      deskripsi_hasil: t.deskripsi_hasil,
      rekomendasi_hasil: t.rekomendasi_hasil,
      selesai: t.selesai,
      waktu_selesai: t.waktu_selesai,
      jawaban: jawabanPerTes.get(t.tes_skrining_id) ?? []
    })),
    tinjauan: formatTinjauan(h.tinjauan)
  };
}

/**
 * Menyimpan (upsert) satu tinjauan per hasil. Hanya untuk hasil yang sudah selesai.
 * @param {object} db
 * @param {number} sekolahId
 * @param {number} id
 * @param {{ status: string, catatan: string | null }} data
 */
export async function simpanTinjauan(db, sekolahId, id, data) {
  const hasil = await cariHasil(db, sekolahId, id);
  if (!hasil.selesai) throw AppError.conflict("Hasil skrining belum selesai.");

  const t = await db.tinjauan.upsert({
    where: { hasil_skrining_id: id },
    update: data,
    create: { ...data, hasil_skrining_id: id }
  });
  return formatTinjauan(t);
}
