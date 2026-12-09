/**
 * Percabangan Pertanyaan (kondisi pemicu).
 * Pertanyaan yang punya pemicu hanya ditanyakan bila pertanyaan pemicunya ditanyakan juga
 * dan jawabannya memenuhi kondisi. Fungsi di sini murni (tanpa database) agar mudah diuji.
 */

/**
 * @typedef {{
 *   id: number,
 *   pemicu_pertanyaan_id?: number|null,
 *   pemicu_opsi_id?: number|null,
 *   pemicu_operator?: string|null,
 *   pemicu_nilai?: number|null,
 *   opsi_jawaban?: Array<{ id: number, skor: number|null }>
 * }} ButirBercabang
 */

/**
 * Apakah jawaban pemicu memenuhi kondisi satu pertanyaan.
 * - Dengan opsi: `eq`/`in` = opsi yang dipilih harus opsi itu; `gte` = skor jawaban ≥ skor opsi itu.
 * - Dengan nilai: `eq`/`in` = skor jawaban sama dengan nilai; `gte` = skor jawaban ≥ nilai.
 * - Tanpa opsi dan nilai: cukup pertanyaan pemicu sudah dijawab.
 * @param {ButirBercabang} butir
 * @param {ButirBercabang} pemicu
 * @param {number} opsiTerpilihId
 */
function kondisiTerpenuhi(butir, pemicu, opsiTerpilihId) {
  const operator = butir.pemicu_operator ?? "eq";
  const skorDari = (opsiId) => pemicu.opsi_jawaban?.find((o) => o.id === opsiId)?.skor ?? null;

  if (butir.pemicu_opsi_id) {
    if (operator !== "gte") return opsiTerpilihId === butir.pemicu_opsi_id;
    const skor = skorDari(opsiTerpilihId);
    const acuan = skorDari(butir.pemicu_opsi_id);
    return skor !== null && acuan !== null && skor >= acuan;
  }

  if (butir.pemicu_nilai !== null && butir.pemicu_nilai !== undefined) {
    const skor = skorDari(opsiTerpilihId);
    if (skor === null) return false;
    return operator === "gte" ? skor >= butir.pemicu_nilai : skor === butir.pemicu_nilai;
  }

  return true;
}

/**
 * Menentukan pertanyaan mana yang ditanyakan berdasarkan jawaban yang sudah ada.
 * Pemicu yang tidak ada di daftar (nonaktif / instrumen lain) atau rantai pemicu yang melingkar
 * membuat pertanyaan itu tidak ditanyakan.
 * @param {ButirBercabang[]} pertanyaan pertanyaan aktif satu instrumen
 * @param {Map<number, number>} terpilih pertanyaan_id -> opsi_jawaban_id
 * @returns {Set<number>} id pertanyaan yang ditanyakan
 */
export function hitungTampil(pertanyaan, terpilih) {
  const byId = new Map(pertanyaan.map((p) => [p.id, p]));
  /** @type {Map<number, boolean>} */
  const memo = new Map();
  const sedangDicek = new Set();

  const tampil = (id) => {
    if (memo.has(id)) return memo.get(id);
    const butir = byId.get(id);
    if (!butir) return false;
    if (!butir.pemicu_pertanyaan_id) {
      memo.set(id, true);
      return true;
    }
    if (sedangDicek.has(id)) return false; // rantai melingkar
    sedangDicek.add(id);

    const pemicu = byId.get(butir.pemicu_pertanyaan_id);
    const opsiTerpilih = terpilih.get(butir.pemicu_pertanyaan_id);
    const hasil =
      pemicu !== undefined &&
      tampil(pemicu.id) &&
      opsiTerpilih !== undefined &&
      kondisiTerpenuhi(butir, pemicu, opsiTerpilih);

    sedangDicek.delete(id);
    memo.set(id, hasil);
    return hasil;
  };

  return new Set(pertanyaan.filter((p) => tampil(p.id)).map((p) => p.id));
}
