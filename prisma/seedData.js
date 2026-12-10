/**
 * Data Seed Akun + Instrumen Skrining.
 * buatDataSeed menyiapkan data (password di-hash bcrypt), jalankanSeed menyimpannya dengan upsert.
 *
 * Instrumen: DSM-5-TR Level 1 dan Level 2 versi orang tua/wali anak 6–17, terjemahan dari folder rujukan/.
 * Aturan skoring: docs/superpowers/specs/2026-11-30-skoring-level2-design.md
 * Akun, sekolah, kelas, siswa, dan sesi masih data demo.
 */

import bcrypt from "bcryptjs";
import { KONVERSI_DEPRESI, KONVERSI_KECEMASAN, KONVERSI_KEMARAHAN } from "./seedKonversiTScore.js";

/**
 * Menyusun opsi skala. Label opsi sama dengan skornya.
 * @param {string[]} teks
 * @param {number[]} skor skor per opsi, urut sesuai teks
 * @param {string[]} [penjelasan]
 */
function skala(teks, skor, penjelasan = []) {
  return teks.map((t, i) => ({
    label: String(skor[i]),
    teks: t,
    penjelasan: penjelasan[i] ?? null,
    skor: skor[i],
    urutan: i + 1
  }));
}

const NAIK_0_4 = [0, 1, 2, 3, 4];
const NAIK_1_5 = [1, 2, 3, 4, 5];
const TURUN_5_1 = [5, 4, 3, 2, 1];

/** Skala 0–4 Level 1. */
const OPSI_LEVEL1 = skala(["Tidak sama sekali", "Sedikit", "Ringan", "Sedang", "Parah"], NAIK_0_4, [
  "Sama sekali tidak",
  "Jarang, kurang dari satu hari atau dua hari",
  "Beberapa hari",
  "Lebih dari setengah hari",
  "Hampir setiap hari"
]);

/** "Tidak tahu" disetarakan dengan "Ya" agar tetap ditindaklanjuti. */
const OPSI_YA_TIDAK = [
  { label: "T", teks: "Tidak", skor: 0, urutan: 1 },
  { label: "Y", teks: "Ya", skor: 2, urutan: 2 },
  { label: "TT", teks: "Tidak tahu", skor: 2, urutan: 3 }
];

const OPSI_SOMATIK = skala(["Tidak terganggu sama sekali", "Sedikit terganggu", "Sangat terganggu"], [0, 1, 2]);
const TEKS_TIDUR_A = ["Tidak sama sekali", "Sedikit", "Cukup", "Cukup banyak", "Sangat banyak"];
const TEKS_TIDUR_B = ["Tidak pernah", "Jarang", "Terkadang", "Sering", "Selalu"];
const TEKS_TIDUR_C = ["Sangat buruk", "Buruk", "Cukup", "Baik", "Sangat baik"];
const OPSI_INATENSI = skala(["Tidak sama sekali", "Sedikit", "Cukup banyak", "Sangat banyak"], [0, 1, 2, 3]);
const OPSI_IRITABILITAS = skala(["Tidak benar", "Cukup benar", "Sangat benar"], [0, 1, 2]);
const OPSI_PROMIS = skala(["Tidak pernah", "Hampir tidak pernah", "Terkadang", "Sering", "Hampir selalu"], NAIK_1_5);
const OPSI_ZAT = [
  ...skala(
    ["Tidak sama sekali", "Kurang dari 1 atau 2 hari", "Beberapa hari", "Lebih dari setengah hari", "Hampir setiap hari"],
    NAIK_0_4
  ),
  // PDF: "Don't Know" tidak diberi skor.
  { label: "TT", teks: "Tidak tahu", penjelasan: null, skor: null, urutan: 6 }
];

/** Kategori T-Score PROMIS; "Parah" mulai 70 (PDF: "70 and over"). */
const RENTANG_T_SCORE = [
  { kategori: "Tidak ada hingga ringan", skor_min: 0, skor_max: 54.9, urutan: 1 },
  { kategori: "Ringan", skor_min: 55, skor_max: 59.9, urutan: 2 },
  { kategori: "Sedang", skor_min: 60, skor_max: 69.9, urutan: 3 },
  { kategori: "Parah", skor_min: 70, skor_max: null, urutan: 4 }
];

const PANTAU = "Lanjutkan pemantauan seperti biasa dan berikan dukungan yang konsisten di rumah dan di sekolah.";
const AMATI =
  "Amati perkembangan anak selama beberapa minggu ke depan, catat situasi yang memicu gejala, dan diskusikan dengan orang tua/wali.";
const KONSULTASI =
  "Diskusikan hasil ini dengan orang tua/wali dan pertimbangkan konsultasi dengan guru BK, psikolog, atau tenaga kesehatan untuk asesmen lebih lanjut.";
const RUJUK =
  "Segera bicarakan dengan orang tua/wali dan rujuk anak ke psikolog, dokter, atau layanan kesehatan jiwa anak untuk pemeriksaan lebih lanjut.";

/**
 * shortcut: teks arti dan rekomendasi kategori Level 2 adalah DRAF buatan asisten (rujukan/ hanya memuat nama
 * kategori), harus ditinjau tim atau pembimbing sebelum dipakai sungguhan; Super Admin bisa menggantinya.
 * Format: domain → kategori → [deskripsi, rekomendasi].
 */
const TEKS_KATEGORI = {
  "Gejala Somatik": {
    Minimal: ["Keluhan fisik anak tergolong minimal.", PANTAU],
    Rendah: ["Anak mengalami beberapa keluhan fisik ringan yang mungkin mengganggu aktivitasnya sesekali.", AMATI],
    Sedang: ["Keluhan fisik anak cukup sering muncul dan dapat mengganggu kegiatan sehari-hari atau belajar.", KONSULTASI],
    Tinggi: ["Keluhan fisik anak tergolong tinggi dan berpotensi mengganggu kegiatan sehari-hari secara bermakna.", RUJUK]
  },
  Inatensi: {
    "Tidak ada": ["Tidak tampak kesulitan memusatkan perhatian yang bermakna.", PANTAU],
    Ringan: ["Anak menunjukkan kesulitan memusatkan perhatian dalam tingkat ringan.", AMATI],
    Sedang: ["Kesulitan memusatkan dan mempertahankan perhatian cukup sering muncul dan dapat memengaruhi belajar.", KONSULTASI],
    Berat: ["Kesulitan memusatkan perhatian tergolong berat dan kemungkinan besar mengganggu belajar serta kegiatan sehari-hari.", RUJUK]
  },
  Depresi: {
    "Tidak ada hingga ringan": ["Gejala suasana hati menurun tidak tampak atau sangat ringan.", PANTAU],
    Ringan: ["Anak menunjukkan gejala suasana hati menurun dalam tingkat ringan.", AMATI],
    Sedang: ["Gejala suasana hati menurun dan kehilangan minat cukup sering muncul.", KONSULTASI],
    Parah: ["Gejala suasana hati menurun tergolong parah dan perlu mendapat perhatian segera.", RUJUK]
  },
  Kemarahan: {
    "Tidak ada hingga ringan": ["Perasaan marah anak masih dalam batas wajar.", PANTAU],
    Ringan: ["Anak cukup sering merasa marah atau kesal, dalam tingkat ringan.", AMATI],
    Sedang: ["Perasaan marah cukup sering muncul dan dapat memengaruhi hubungan dengan teman atau keluarga.", KONSULTASI],
    Parah: ["Perasaan marah tergolong parah dan berpotensi mengganggu hubungan serta kegiatan sehari-hari.", RUJUK]
  },
  Kecemasan: {
    "Tidak ada hingga ringan": ["Rasa cemas anak tidak tampak atau masih sangat ringan.", PANTAU],
    Ringan: ["Anak menunjukkan rasa cemas atau khawatir dalam tingkat ringan.", AMATI],
    Sedang: ["Rasa cemas dan khawatir cukup sering muncul dan dapat menghambat kegiatan anak.", KONSULTASI],
    Parah: ["Rasa cemas tergolong parah dan kemungkinan besar mengganggu kegiatan sehari-hari anak.", RUJUK]
  },
  Iritabilitas: {
    "Tidak ada": ["Anak tidak tampak lebih mudah tersinggung dibanding anak seusianya.", PANTAU],
    "Ringan - Sedang": ["Anak lebih mudah tersinggung atau kesal dibanding anak seusianya, dalam tingkat ringan hingga sedang.", AMATI],
    "Sedang - Berat": ["Sifat mudah tersinggung anak tergolong sedang hingga berat.", KONSULTASI]
  },
  Mania: {
    "Tidak signifikan": ["Cenderung tidak terkait dengan gejala mania yang signifikan.", PANTAU],
    "Kemungkinan tinggi": [
      "Kemungkinan tinggi terjadinya kondisi manik atau hipomanik, menandakan perlunya pengobatan dan/atau pemeriksaan diagnostik lebih lanjut.",
      RUJUK
    ]
  }
};

/** Memasang teks kategori pada rentang satu domain. @param {string} domain @param {Array<object>} rentang */
const beriTeks = (domain, rentang) =>
  rentang.map((r) => {
    const [deskripsi, rekomendasi] = TEKS_KATEGORI[domain][r.kategori];
    return { ...r, deskripsi, rekomendasi };
  });

/**
 * @param {number} nomor_urut
 * @param {string} kategori_nama
 * @param {string} teks
 * @param {Array<object>} opsi
 * @param {{ tipe_jawaban?: "skala"|"ya_tidak", dihitung?: boolean, kalimat_pengantar?: string }} [lain]
 */
function butir(nomor_urut, kategori_nama, teks, opsi, lain = {}) {
  return {
    nomor_urut,
    kategori_nama,
    teks,
    tipe_jawaban: lain.tipe_jawaban ?? "skala",
    dihitung: lain.dihitung ?? true,
    kalimat_pengantar: lain.kalimat_pengantar ?? null,
    opsi
  };
}

/** @param {Array<[number, number, number]>} baris */
const konversi = (baris) => baris.map(([skor_mentah, t_score, se]) => ({ skor_mentah, t_score, se }));

const NAMA_LEVEL_1 = "Skrining Awal";
const lanjutan = (domain) => `Instrumen Lanjutan ${domain}`;

const D = {
  somatik: "Gejala Somatik",
  tidur: "Gangguan Tidur",
  inatensi: "Inatensi",
  depresi: "Depresi",
  kemarahan: "Kemarahan",
  iritabilitas: "Iritabilitas",
  mania: "Mania",
  kecemasan: "Kecemasan",
  psikosis: "Psikosis",
  berulang: "Pikiran dan Perilaku Berulang",
  zat: "Penggunaan Zat",
  bunuhDiri: "Ide/Percobaan Bunuh Diri"
};

const REKOMENDASI_LANJUTAN = "Lanjutkan ke instrumen tindak lanjut untuk domain ini.";
const REKOMENDASI_AHLI = "Diskusikan dengan orang tua dan rujuk ke tenaga profesional (psikolog atau dokter).";

/**
 * Domain DSM-5 (urutan I–XII sesuai desain). Ambang 1 untuk inatensi dan psikosis, 2 untuk lainnya.
 * Domain tanpa Level 2 (tes_nama null) hanya ditandai untuk sekolah.
 */
const KATEGORI = [
  { nama: D.somatik, ambang_batas: 2, urutan: 1, tes_nama: lanjutan(D.somatik),
    deskripsi: "Keluhan fisik seperti sakit perut, sakit kepala, atau nyeri lainnya.", rekomendasi: REKOMENDASI_LANJUTAN },
  { nama: D.tidur, ambang_batas: 2, urutan: 2, tes_nama: lanjutan(D.tidur),
    deskripsi: "Kesulitan tertidur, mempertahankan tidur, atau bangun terlalu pagi.", rekomendasi: REKOMENDASI_LANJUTAN },
  { nama: D.inatensi, ambang_batas: 1, urutan: 3, tes_nama: lanjutan(D.inatensi),
    deskripsi: "Kesulitan memusatkan dan mempertahankan perhatian.", rekomendasi: REKOMENDASI_LANJUTAN },
  { nama: D.depresi, ambang_batas: 2, urutan: 4, tes_nama: lanjutan(D.depresi),
    deskripsi: "Suasana hati menurun dan kehilangan minat.", rekomendasi: REKOMENDASI_LANJUTAN },
  { nama: D.kemarahan, ambang_batas: 2, urutan: 5, tes_nama: lanjutan(D.kemarahan),
    deskripsi: "Mudah marah atau kehilangan kesabaran.", rekomendasi: REKOMENDASI_LANJUTAN },
  { nama: D.iritabilitas, ambang_batas: 2, urutan: 6, tes_nama: lanjutan(D.iritabilitas),
    deskripsi: "Lebih mudah tersinggung atau kesal daripada biasanya.", rekomendasi: REKOMENDASI_LANJUTAN },
  { nama: D.mania, ambang_batas: 2, urutan: 7, tes_nama: lanjutan(D.mania),
    deskripsi: "Energi atau aktivitas berlebihan dengan kebutuhan tidur yang berkurang.", rekomendasi: REKOMENDASI_LANJUTAN },
  { nama: D.kecemasan, ambang_batas: 2, urutan: 8, tes_nama: lanjutan(D.kecemasan),
    deskripsi: "Rasa gugup, cemas, takut, atau khawatir yang sulit dihentikan.", rekomendasi: REKOMENDASI_LANJUTAN },
  { nama: D.psikosis, ambang_batas: 1, urutan: 9, tes_nama: null,
    deskripsi: "Mendengar suara atau melihat sesuatu yang tidak didengar atau dilihat orang lain.", rekomendasi: REKOMENDASI_AHLI },
  { nama: D.berulang, ambang_batas: 2, urutan: 10, tes_nama: null,
    deskripsi: "Pikiran yang terus muncul atau dorongan melakukan sesuatu berulang kali.", rekomendasi: REKOMENDASI_AHLI },
  { nama: D.zat, ambang_batas: 2, urutan: 11, tes_nama: lanjutan(D.zat),
    deskripsi: "Penggunaan alkohol, tembakau, atau obat tanpa resep.", rekomendasi: REKOMENDASI_LANJUTAN },
  { nama: D.bunuhDiri, ambang_batas: 2, urutan: 12, tes_nama: null,
    deskripsi: "Pernah membicarakan keinginan bunuh diri atau pernah mencoba bunuh diri.",
    rekomendasi: "Segera hubungi orang tua dan tenaga profesional. Jangan biarkan anak sendirian bila ada risiko." }
];

const PENGANTAR_ZAT_L1 = "Dalam DUA (2) MINGGU terakhir, apakah anak Anda …";

const LEVEL_1 = {
  nama: NAMA_LEVEL_1,
  level: 1,
  jenjang: "SD",
  deskripsi: "Selama DUA (2) MINGGU terakhir, seberapa banyak (atau seberapa sering) anak Anda…",
  metode_skoring: "total",
  pertanyaan: [
    butir(1, D.somatik, "Mengeluh sakit perut, sakit kepala, atau nyeri dan rasa sakit lainnya?", OPSI_LEVEL1),
    butir(2, D.somatik, "Mengatakan bahwa ia khawatir tentang kesehatannya atau takut sakit?", OPSI_LEVEL1),
    butir(3, D.tidur, "Mengalami masalah tidur, yaitu kesulitan tertidur, sulit mempertahankan tidur, atau bangun terlalu pagi?", OPSI_LEVEL1),
    butir(4, D.inatensi, "Mengalami kesulitan berkonsentrasi saat berada di kelas, mengerjakan pekerjaan rumah, membaca buku, atau bermain game?", OPSI_LEVEL1),
    butir(5, D.depresi, "Kurang menikmati aktivitas yang biasanya ia lakukan?", OPSI_LEVEL1),
    butir(6, D.depresi, "Terlihat sedih atau tertekan selama beberapa jam?", OPSI_LEVEL1),
    butir(7, D.iritabilitas, "Terlihat lebih mudah tersinggung atau mudah marah daripada biasanya?", OPSI_LEVEL1),
    butir(8, D.kemarahan, "Terlihat marah atau kehilangan kesabaran?", OPSI_LEVEL1),
    butir(9, D.mania, "Memulai lebih banyak proyek daripada biasanya atau melakukan hal-hal yang lebih berisiko daripada biasanya?", OPSI_LEVEL1),
    butir(10, D.mania, "Tidur lebih sedikit dari biasanya, tetapi masih memiliki banyak energi?", OPSI_LEVEL1),
    butir(11, D.kecemasan, "Mengatakan bahwa ia merasa gugup, cemas, atau takut?", OPSI_LEVEL1),
    butir(12, D.kecemasan, "Tidak bisa berhenti merasa khawatir?", OPSI_LEVEL1),
    butir(13, D.kecemasan, "Mengatakan bahwa dia tidak bisa melakukan hal-hal yang ingin atau seharusnya dia lakukan, karena hal-hal itu membuatnya merasa gugup?", OPSI_LEVEL1),
    butir(14, D.psikosis, "Mengatakan bahwa dia mendengar suara-suara, padahal tidak ada siapa-siapa di sana, yang berbicara tentang dirinya atau memerintahkannya apa yang harus dilakukan atau mengatakan hal-hal buruk kepadanya?", OPSI_LEVEL1),
    butir(15, D.psikosis, "Mengatakan bahwa dia mengalami penglihatan saat dia benar-benar terjaga, yaitu melihat sesuatu atau seseorang yang tidak dapat dilihat oleh orang lain?", OPSI_LEVEL1),
    butir(16, D.berulang, "Mengatakan bahwa ia memiliki pikiran yang terus muncul di benaknya bahwa ia akan melakukan sesuatu yang buruk atau bahwa sesuatu yang buruk akan terjadi padanya atau pada orang lain?", OPSI_LEVEL1),
    butir(17, D.berulang, "Mengatakan bahwa ia merasa perlu memeriksa hal-hal tertentu berulang kali, seperti apakah pintu sudah terkunci atau apakah kompor sudah dimatikan?", OPSI_LEVEL1),
    butir(18, D.berulang, "Tampak sangat khawatir bahwa benda-benda yang disentuhnya kotor, mengandung kuman, atau diracuni?", OPSI_LEVEL1),
    butir(19, D.berulang, "Mengatakan bahwa ia harus melakukan sesuatu dengan cara tertentu, seperti menghitung atau mengucapkan kalimat-kalimat khusus dengan suara keras, agar hal buruk tidak terjadi?", OPSI_LEVEL1),
    butir(20, D.zat, "Pernah mengonsumsi minuman beralkohol (bir, anggur, minuman keras, dll.)?", OPSI_YA_TIDAK,
      { tipe_jawaban: "ya_tidak", kalimat_pengantar: PENGANTAR_ZAT_L1 }),
    butir(21, D.zat, "Pernah merokok rokok, cerutu, atau pipa, atau menggunakan tembakau hidung atau tembakau kunyah?", OPSI_YA_TIDAK,
      { tipe_jawaban: "ya_tidak" }),
    butir(22, D.zat, "Menggunakan narkoba seperti mariyuana, kokain atau crack, obat-obatan klub (seperti ekstasi), halusinogen (seperti LSD), heroin, inhalan atau pelarut (seperti lem), atau metamfetamin (seperti speed)?", OPSI_YA_TIDAK,
      { tipe_jawaban: "ya_tidak" }),
    butir(23, D.zat, "Pernahkah menggunakan obat apa pun tanpa resep dokter (misalnya, obat penghilang rasa sakit [seperti Vicodin], stimulan [seperti Ritalin atau Adderall], obat penenang [seperti obat tidur atau Valium], atau steroid)?", OPSI_YA_TIDAK,
      { tipe_jawaban: "ya_tidak" }),
    butir(24, D.bunuhDiri, "Dalam DUA (2) MINGGU terakhir, apakah dia pernah berbicara tentang keinginan untuk bunuh diri atau tentang keinginan untuk melakukan bunuh diri?", OPSI_YA_TIDAK,
      { tipe_jawaban: "ya_tidak" }),
    butir(25, D.bunuhDiri, "Apakah dia PERNAH mencoba bunuh diri?", OPSI_YA_TIDAK, { tipe_jawaban: "ya_tidak" })
  ]
};

/** @param {string} domain @param {string[]} daftar @param {Array<object>} opsi */
const butirSama = (domain, daftar, opsi) => daftar.map((teks, i) => butir(i + 1, domain, teks, opsi));

const MANIA_OPSI = [
  ["Ia tidak merasa lebih bahagia atau lebih ceria daripada biasanya",
    "Ia kadang-kadang merasa lebih bahagia atau lebih ceria daripada biasanya",
    "Ia sering merasa lebih bahagia atau lebih ceria daripada biasanya",
    "Ia merasa lebih bahagia atau lebih ceria daripada biasanya hampir sepanjang waktu",
    "Ia merasa lebih bahagia atau lebih ceria daripada biasanya sepanjang waktu"],
  ["Ia tidak merasa lebih percaya diri daripada biasanya",
    "Ia kadang-kadang merasa lebih percaya diri daripada biasanya",
    "Ia sering merasa lebih percaya diri daripada biasanya",
    "Ia sering sekali merasa lebih percaya diri daripada biasanya",
    "Ia merasa sangat percaya diri sepanjang waktu"],
  ["Ia tidak membutuhkan waktu tidur yang lebih sedikit daripada biasanya",
    "Ia kadang-kadang membutuhkan waktu tidur yang lebih sedikit daripada biasanya",
    "Ia sering membutuhkan waktu tidur yang lebih sedikit daripada biasanya",
    "Ia sering sekali membutuhkan waktu tidur yang lebih sedikit daripada biasanya",
    "Ia bisa beraktivitas sepanjang hari dan sepanjang malam tanpa tidur sama sekali dan tetap tidak merasa lelah"],
  ["Ia tidak berbicara lebih banyak daripada biasanya",
    "Ia sesekali berbicara lebih banyak daripada biasanya",
    "Dia sering berbicara lebih banyak daripada biasanya",
    "Dia sering sekali berbicara lebih banyak daripada biasanya",
    "Dia berbicara tanpa henti dan tidak bisa dihentikan"],
  ["Ia tidak lebih aktif (baik secara sosial, seksual, di tempat kerja, di rumah, maupun di sekolah) daripada biasanya",
    "Dia kadang-kadang lebih aktif daripada biasanya",
    "Dia sering lebih aktif daripada biasanya",
    "Dia sering sekali lebih aktif daripada biasanya",
    "Dia selalu lebih aktif atau terus-menerus sibuk sepanjang waktu"]
];

const DESKRIPSI_7_HARI = "Pilih jawaban yang paling menggambarkan kondisi anak Anda selama TUJUH (7) HARI terakhir.";

/** @param {string} domain @param {object} kolom */
const tesLanjutan = (domain, { rentang = [], ...kolom }) => ({
  nama: lanjutan(domain),
  level: 2,
  jenjang: "SD",
  konversi: [],
  ...kolom,
  rentang: beriTeks(domain, rentang)
});

const LEVEL_2 = [
  tesLanjutan(D.somatik, {
    deskripsi: "Selama 7 hari terakhir, seberapa parah anak Anda terganggu oleh salah satu masalah berikut ini?",
    metode_skoring: "prorata",
    // Adaptasi PHQ-15: 13 item, skor diskalakan ke 15 item (rentang 0–30).
    jumlah_item_acuan: 15,
    pertanyaan: butirSama(D.somatik, [
      "Sakit perut", "Sakit punggung", "Nyeri pada lengan, kaki, atau sendi (lutut, pinggul, dll.)", "Sakit kepala",
      "Nyeri dada", "Pusing", "Pingsan", "Merasa jantung berdebar-debar atau berdetak kencang", "Sesak napas",
      "Sembelit, buang air besar encer, atau diare", "Mual, kembung, atau gangguan pencernaan",
      "Merasa lelah atau kurang energi", "Kesulitan tidur"
    ], OPSI_SOMATIK),
    rentang: [
      { kategori: "Minimal", skor_min: 0, skor_max: 4, urutan: 1 },
      { kategori: "Rendah", skor_min: 5, skor_max: 9, urutan: 2 },
      { kategori: "Sedang", skor_min: 10, skor_max: 14, urutan: 3 },
      { kategori: "Tinggi", skor_min: 15, skor_max: 30, urutan: 4 }
    ]
  }),
  tesLanjutan(D.tidur, {
    deskripsi: "Dalam TUJUH (7) hari terakhir....",
    metode_skoring: "total",
    // Soal 2, 3, 7, 8 skornya dibalik (PDF APA). Interpretasi belum tersedia karena belum divalidasi untuk anak.
    pertanyaan: [
      butir(1, D.tidur, "Tidurnya tidak nyenyak", skala(TEKS_TIDUR_A, NAIK_1_5)),
      butir(2, D.tidur, "Dia merasa puas dengan tidurnya", skala(TEKS_TIDUR_A, TURUN_5_1)),
      butir(3, D.tidur, "Tidurnya menyegarkan", skala(TEKS_TIDUR_A, TURUN_5_1)),
      butir(4, D.tidur, "Dia mengalami kesulitan untuk tertidur", skala(TEKS_TIDUR_A, NAIK_1_5)),
      butir(5, D.tidur, "Dia mengalami kesulitan untuk tetap tertidur", skala(TEKS_TIDUR_B, NAIK_1_5)),
      butir(6, D.tidur, "Dia mengalami kesulitan tidur", skala(TEKS_TIDUR_B, NAIK_1_5)),
      butir(7, D.tidur, "Dia mendapatkan tidur yang cukup", skala(TEKS_TIDUR_B, TURUN_5_1)),
      butir(8, D.tidur, "Kualitas tidurnya adalah..", skala(TEKS_TIDUR_C, TURUN_5_1))
    ]
  }),
  tesLanjutan(D.inatensi, {
    deskripsi: "Untuk setiap pertanyaan, pilihlah jawaban yang paling tepat menggambarkan anak Anda selama TUJUH (7) hari terakhir:",
    metode_skoring: "rata_rata",
    pertanyaan: butirSama(D.inatensi, [
      "Sering kali kurang memperhatikan detail atau melakukan kesalahan karena kecerobohan dalam tugas sekolah, pekerjaan, atau kegiatan lainnya",
      "Sering mengalami kesulitan mempertahankan perhatian saat mengerjakan tugas atau bermain",
      "Sering tampak tidak mendengarkan ketika diajak bicara secara langsung",
      "Sering tidak menindaklanjuti instruksi dan gagal menyelesaikan tugas sekolah, pekerjaan rumah, atau kewajiban",
      "Sering mengalami kesulitan dalam mengatur tugas dan kegiatan",
      "Sering menghindari, tidak menyukai, atau enggan melakukan tugas yang membutuhkan usaha mental yang berkelanjutan (misalnya, tugas sekolah atau pekerjaan rumah)",
      "Sering kehilangan barang-barang yang diperlukan untuk tugas atau kegiatan (misalnya, mainan, tugas sekolah, pensil, buku, atau alat)",
      "Sering teralihkan oleh rangsangan yang tidak relevan"
    ], OPSI_INATENSI),
    // Dicocokkan dengan rata-rata yang sudah dibulatkan ke bilangan bulat terdekat (K4).
    rentang: [
      { kategori: "Tidak ada", skor_min: 0, skor_max: 0, urutan: 1 },
      { kategori: "Ringan", skor_min: 1, skor_max: 1, urutan: 2 },
      { kategori: "Sedang", skor_min: 2, skor_max: 2, urutan: 3 },
      { kategori: "Berat", skor_min: 3, skor_max: 3, urutan: 4 }
    ]
  }),
  tesLanjutan(D.depresi, {
    deskripsi: "Dalam Tujuh (7) hari terakhir, anak saya mengatakan bahwa dia …",
    metode_skoring: "t_score",
    pertanyaan: butirSama(D.depresi, [
      "Tidak bisa berhenti merasa sedih", "Merasa sendirian", "Merasa seolah-olah tidak bisa melakukan apa pun dengan benar",
      "Merasa kesepian", "Merasa sedih", "Merasa tidak bahagia", "Berpikir bahwa hidupnya buruk", "Tidak peduli dengan apa pun",
      "Merasa stres", "Merasa terlalu sedih untuk makan", "Ingin menyendiri"
    ], OPSI_PROMIS),
    rentang: RENTANG_T_SCORE,
    konversi: konversi(KONVERSI_DEPRESI)
  }),
  tesLanjutan(D.kemarahan, {
    deskripsi: "Dalam TUJUH (7) hari terakhir…",
    metode_skoring: "t_score",
    pertanyaan: butirSama(D.kemarahan, [
      "Anak saya merasa marah", "Anak saya begitu marah hingga ia merasa ingin berteriak kepada seseorang",
      "Anak saya sangat marah hingga merasa ingin melempar sesuatu", "Anak saya merasa kesal",
      "Ketika anak saya marah, dia tetap marah"
    ], OPSI_PROMIS),
    rentang: RENTANG_T_SCORE,
    konversi: konversi(KONVERSI_KEMARAHAN)
  }),
  tesLanjutan(D.iritabilitas, {
    deskripsi: "Dalam TUJUH (7) HARI terakhir dan jika dibandingkan dengan anak-anak seusianya, sejauh mana masing-masing pernyataan berikut ini menggambarkan perilaku/perasaan anak Anda?",
    metode_skoring: "rata_rata",
    pertanyaan: [
      ...butirSama(D.iritabilitas, [
        "Mudah tersinggung oleh orang lain", "Sering kehilangan kesabaran", "Tetap marah dalam waktu lama",
        "Marah hampir sepanjang waktu", "Sering marah", "Mudah kehilangan kesabaran"
      ], OPSI_IRITABILITAS),
      // Soal 7 ditanyakan tetapi tidak dijumlahkan (PDF: rata-rata hanya dari 6 soal pertama).
      butir(7, D.iritabilitas, "Sifat mudah tersinggung secara keseluruhan menimbulkan masalah baginya", OPSI_IRITABILITAS,
        { dihitung: false })
    ],
    rentang: [
      { kategori: "Tidak ada", skor_min: 0, skor_max: 0, urutan: 1 },
      { kategori: "Ringan - Sedang", skor_min: 1, skor_max: 1, urutan: 2 },
      { kategori: "Sedang - Berat", skor_min: 2, skor_max: 2, urutan: 3 }
    ]
  }),
  tesLanjutan(D.mania, {
    deskripsi: "Dalam TUJUH (7) HARI terakhir…",
    metode_skoring: "total",
    // ASRM tidak punya kalimat soal; tiap soal berupa kelompok pernyataan. Teks soal di sini hanya judul kelompoknya.
    pertanyaan: ["Rasa bahagia atau ceria", "Rasa percaya diri", "Kebutuhan tidur", "Banyak bicara", "Tingkat aktivitas"].map(
      (judul, i) => butir(i + 1, D.mania, judul, skala(MANIA_OPSI[i], NAIK_0_4))
    ),
    rentang: [
      { kategori: "Tidak signifikan", skor_min: 0, skor_max: 5, urutan: 1 },
      { kategori: "Kemungkinan tinggi", skor_min: 6, skor_max: null, urutan: 2 }
    ]
  }),
  tesLanjutan(D.kecemasan, {
    deskripsi: "Dalam TUJUH (7) HARI terakhir, anak saya mengatakan bahwa ia …",
    metode_skoring: "t_score",
    pertanyaan: butirSama(D.kecemasan, [
      "Merasa seolah-olah sesuatu yang buruk akan terjadi", "Merasa gugup", "Merasa takut", "Merasa cemas",
      "Khawatir tentang apa yang mungkin terjadi padanya", "Merasa cemas saat dia tidur di malam hari",
      "Sangat mudah merasa takut", "Takut pergi ke sekolah", "Merasa cemas saat berada di rumah",
      "Merasa cemas saat berada jauh dari rumah"
    ], OPSI_PROMIS),
    rentang: RENTANG_T_SCORE,
    konversi: konversi(KONVERSI_KECEMASAN)
  }),
  tesLanjutan(D.zat, {
    deskripsi: "Selama DUA (2) MINGGU terakhir, kira-kira seberapa sering anak Anda …",
    metode_skoring: "per_item",
    pertanyaan: [
      butir(1, D.zat, "Meminum minuman beralkohol (bir, anggur, minuman keras, dll.)?", OPSI_ZAT,
        { kalimat_pengantar: "Selama DUA (2) MINGGU terakhir, kira-kira seberapa sering anak Anda …" }),
      butir(2, D.zat, "Apakah Anda mengonsumsi 4 gelas atau lebih dalam satu hari?", OPSI_ZAT),
      butir(3, D.zat, "Apakah Anda merokok rokok, cerutu, atau pipa, atau menggunakan tembakau hidung atau tembakau kunyah?", OPSI_ZAT),
      ...[
        "Obat pereda nyeri (seperti Vicodin)", "Stimulan (seperti Ritalin, Adderall)",
        "Obat penenang (seperti pil tidur atau Valium)", "Steroid", "Obat-obatan lain", "Ganja", "Kokain atau crack",
        "Obat-obatan klub (seperti ekstasi)", "Halusinogen (seperti LSD)", "Heroin",
        "Zat yang dihirup atau pelarut (seperti lem)", "Metamfetamin (seperti speed)"
      ].map((teks, i) =>
        butir(i + 4, D.zat, teks, OPSI_ZAT,
          i === 0
            ? { kalimat_pengantar: "Selama DUA (2) MINGGU terakhir, kira-kira seberapa sering anak Anda menggunakan salah satu obat berikut ini tanpa resep dokter atau dalam dosis yang lebih besar atau untuk jangka waktu yang lebih lama daripada yang diresepkan?" }
            : {})
      )
    ]
  })
];

const TES = [LEVEL_1, ...LEVEL_2];

/**
 * Menyiapkan data seed dari environment.
 * @param {Record<string, string|undefined>} env
 */
export async function buatDataSeed(env) {
  if (env.NODE_ENV === "production") {
    throw new Error("Seed tidak boleh dijalankan saat NODE_ENV=production.");
  }
  const password = env.SEED_PASSWORD;
  if (password === undefined || password.trim() === "") {
    throw new Error("SEED_PASSWORD belum diisi. Tambahkan SEED_PASSWORD di .env (minimal 8 karakter).");
  }
  if (password.trim() === "ganti_password_seed_ini") {
    throw new Error("SEED_PASSWORD masih memakai contoh dari .env.example. Ganti dengan password sendiri.");
  }
  if (password.length < 8) {
    throw new Error("SEED_PASSWORD minimal 8 karakter.");
  }

  const password_hash = await bcrypt.hash(password, 10);

  return {
    superAdmin: { nama: "Super Admin Demo", email: "superadmin@demo.test", password_hash },
    sekolah: {
      npsn: "00000001",
      nama: "SD Demo",
      alamat: "Jl. Contoh No. 1",
      email: "sekolah@demo.test",
      username: "sd_demo",
      password_hash,
      kontak_telepon: "0274-000001"
    },
    kelas: { nama: "4A", tingkat: 4, tahun_ajaran: "2026/2027" },
    siswa: [
      { nisn: "0000000001", nama: "Siswa Demo Satu", tanggal_lahir: new Date("2017-03-14"), jenis_kelamin: "L" },
      { nisn: "0000000002", nama: "Siswa Demo Dua", tanggal_lahir: new Date("2017-08-02"), jenis_kelamin: "P" }
    ],
    kategori: KATEGORI,
    tes: TES,
    sesi: {
      nama: "Skrining Kelas 4 TA 2026/2027",
      kode: "ABC123",
      tanggal_pelaksanaan: new Date("2026-11-10"),
      status: "aktif"
    }
  };
}

/**
 * Menyimpan data seed. Aman dijalankan berulang: baris yang sudah ada tidak diubah.
 * @param {object} db Prisma client atau transaction client
 * @param {Awaited<ReturnType<typeof buatDataSeed>>} data
 * @returns {Promise<void>}
 */
export async function jalankanSeed(db, data) {
  const superAdmin = await db.super_admin.upsert({
    where: { email: data.superAdmin.email },
    update: {},
    create: data.superAdmin
  });

  const sekolah = await db.sekolah.upsert({ where: { npsn: data.sekolah.npsn }, update: {}, create: data.sekolah });

  const kelas = await db.kelas.upsert({
    where: {
      sekolah_id_tahun_ajaran_nama: {
        sekolah_id: sekolah.id,
        tahun_ajaran: data.kelas.tahun_ajaran,
        nama: data.kelas.nama
      }
    },
    update: {},
    create: { ...data.kelas, sekolah_id: sekolah.id }
  });

  for (const siswa of data.siswa) {
    await db.siswa.upsert({
      where: { nisn: siswa.nisn },
      update: {},
      create: { ...siswa, sekolah_id: sekolah.id, kelas_id: kelas.id }
    });
  }

  // Instrumen lebih dulu: kategori_asesmen menunjuk instrumen Level 2-nya.
  // shortcut: nama instrumen tidak unik di skema (nama yang sama boleh beda jenjang), jadi
  // idempotensi seed dicek manual. Ganti ke upsert bila nanti ada kunci unik yang tepat.
  const idTes = new Map();
  for (const tes of data.tes) {
    const { pertanyaan, rentang, konversi: tabel, ...kolom } = tes;
    const ada = await db.tes_skrining.findFirst({ where: { nama: tes.nama, jenjang: tes.jenjang } });
    const tersimpan =
      ada ?? (await db.tes_skrining.create({ data: { ...kolom, super_admin_id: superAdmin.id } }));
    idTes.set(tes.nama, tersimpan.id);
  }

  const idKategori = new Map();
  for (const kategori of data.kategori) {
    const { tes_nama, ...kolom } = kategori;
    const tersimpan = await db.kategori_asesmen.upsert({
      where: { urutan: kategori.urutan },
      update: {},
      create: { ...kolom, tes_skrining_id: tes_nama ? idTes.get(tes_nama) : null }
    });
    idKategori.set(kategori.nama, tersimpan.id);
  }

  for (const tes of data.tes) {
    const tes_skrining_id = idTes.get(tes.nama);

    for (const p of tes.pertanyaan) {
      const { kategori_nama, opsi, ...kolom } = p;
      const pertanyaan = await db.pertanyaan.upsert({
        where: { tes_skrining_id_nomor_urut: { tes_skrining_id, nomor_urut: p.nomor_urut } },
        update: {},
        create: { ...kolom, tes_skrining_id, kategori_asesmen_id: idKategori.get(kategori_nama) }
      });

      for (const o of opsi) {
        await db.opsi_jawaban.upsert({
          where: { pertanyaan_id_urutan: { pertanyaan_id: pertanyaan.id, urutan: o.urutan } },
          update: {},
          create: { ...o, pertanyaan_id: pertanyaan.id }
        });
      }
    }

    // Rentang kategori hanya dibuat sekali; setelah itu milik Super Admin.
    if (tes.rentang?.length && (await db.rentang_penilaian.count({ where: { tes_skrining_id } })) === 0) {
      await db.rentang_penilaian.createMany({ data: tes.rentang.map((r) => ({ ...r, tes_skrining_id })) });
    } else {
      // DB lama: isi deskripsi/rekomendasi yang masih kosong, per field. Teks yang sudah terisi tidak ditimpa.
      for (const r of tes.rentang ?? []) {
        for (const kolom of ["deskripsi", "rekomendasi"]) {
          await db.rentang_penilaian.updateMany({
            where: { tes_skrining_id, kategori: r.kategori, [kolom]: null },
            data: { [kolom]: r[kolom] }
          });
        }
      }
    }

    // Dicek dulu, bukan skipDuplicates: INSERT IGNORE pada baris yang sudah ada mengunci indeks
    // dan membuat transaksi test yang berjalan paralel saling deadlock.
    if (tes.konversi?.length && (await db.konversi_t_score.count({ where: { tes_skrining_id } })) === 0) {
      await db.konversi_t_score.createMany({ data: tes.konversi.map((k) => ({ ...k, tes_skrining_id })) });
    }
  }

  const tesLevel1 = data.tes.find((t) => t.level === 1);
  await db.sesi_skrining.upsert({
    where: { kode: data.sesi.kode },
    update: {},
    create: { ...data.sesi, sekolah_id: sekolah.id, tes_skrining_id: idTes.get(tesLevel1.nama) }
  });
}
