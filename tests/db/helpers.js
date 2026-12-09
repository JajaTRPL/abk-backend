/**
 * Helper Test Database.
 * Setiap test berjalan di dalam transaksi yang selalu dibatalkan, sehingga database dev tidak berubah.
 */

import { prisma } from "../../src/lib/prisma.js";

class Batal extends Error {}

/**
 * Siswa baru di sekolah dan kelas yang sama dengan `contoh`. Dipakai test alur orang tua, karena siswa seed
 * bisa sudah punya percobaan dari uji Postman di DB dev dan mulaiSkrining akan melanjutkannya.
 * @param {object} tx
 * @param {{ sekolah_id: number, kelas_id: number, jenis_kelamin: "L" | "P" }} contoh
 * @param {string} nisn 10 digit, unik dalam satu test
 */
export function buatSiswaUji(tx, contoh, nisn) {
  return tx.siswa.create({
    data: {
      nisn,
      nama: `Siswa Uji ${nisn.slice(-2)}`,
      jenis_kelamin: contoh.jenis_kelamin,
      sekolah_id: contoh.sekolah_id,
      kelas_id: contoh.kelas_id
    }
  });
}

/**
 * Menjalankan fn di dalam transaksi Prisma lalu selalu membatalkannya (rollback).
 * Error lain dari fn diteruskan apa adanya.
 * @param {(tx: object) => Promise<void>} fn
 * @returns {Promise<void>}
 */
export async function dalamTransaksiBatal(fn) {
  try {
    await prisma.$transaction(
      async (tx) => {
        await fn(tx);
        throw new Batal();
      },
      { timeout: 20_000 }
    );
  } catch (err) {
    if (!(err instanceof Batal)) throw err;
  }
}
