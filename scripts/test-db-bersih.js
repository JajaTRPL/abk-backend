/**
 * Menjalankan test di database sementara yang bersih (`npm run test:db:bersih`).
 *
 * Test DB (tests/db/*) mengandaikan isi DB sama persis dengan seed, sedangkan DB pengembangan biasanya
 * sudah berisi data tambahan dari UI. Script ini membuat database `<DB_NAME>_uji`, menjalankan migrasi
 * dan seed di sana, menjalankan test, lalu menghapus database itu lagi. DB pengembangan tidak disentuh.
 *
 * Butuh DB_ROOT_PASSWORD di .env (sama dengan docker-compose) untuk membuat dan menghapus database.
 *
 * Pemakaian:
 *   npm run test:db:bersih                      semua test unit + test DB
 *   npm run test:db:bersih -- tests/db/x.js     hanya file tertentu
 *   npm run test:db:bersih -- --simpan          database uji tidak dihapus setelah selesai
 */

import { spawnSync } from "node:child_process";
import mariadb from "mariadb";

try {
  process.loadEnvFile();
} catch (e) {
  if (e.code !== "ENOENT") throw e;
}

const env = process.env;
const argumen = process.argv.slice(2);
const simpan = argumen.includes("--simpan");
const berkasTest = argumen.filter((a) => a !== "--simpan");

if (!env.DB_NAME || !env.DB_USER) {
  console.error("DB_NAME dan DB_USER wajib diisi di .env.");
  process.exit(1);
}
if (!env.DB_ROOT_PASSWORD) {
  console.error("DB_ROOT_PASSWORD wajib diisi di .env untuk membuat database uji.");
  process.exit(1);
}

const namaUji = `${env.DB_NAME}_uji`;
if (!/^[A-Za-z0-9_]+$/.test(namaUji)) {
  console.error(`Nama database uji tidak valid: ${namaUji}`);
  process.exit(1);
}

const koneksiRoot = {
  host: env.DB_HOST || "127.0.0.1",
  port: Number(env.DB_PORT || 3306),
  user: "root",
  password: env.DB_ROOT_PASSWORD,
  allowPublicKeyRetrieval: true
};

/** @param {string[]} perintah */
async function sql(perintah) {
  const conn = await mariadb.createConnection(koneksiRoot);
  try {
    for (const q of perintah) await conn.query(q);
  } finally {
    await conn.end();
  }
}

/**
 * Menjalankan perintah dengan DB_NAME diarahkan ke database uji.
 * @param {string} judul
 * @param {string[]} args argumen untuk npx
 * @returns {number} kode keluar
 */
function jalankan(judul, args) {
  console.log(`\n> ${judul}`);
  const hasil = spawnSync("npx", args, {
    stdio: "inherit",
    shell: process.platform === "win32",
    env: { ...env, DB_NAME: namaUji }
  });
  return hasil.status ?? 1;
}

const userDb = env.DB_USER.replace(/'/g, "''");
let kode = 1;

try {
  console.log(`Menyiapkan database uji ${namaUji}...`);
  await sql([
    `DROP DATABASE IF EXISTS \`${namaUji}\``,
    `CREATE DATABASE \`${namaUji}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
    `GRANT ALL PRIVILEGES ON \`${namaUji}\`.* TO '${userDb}'@'%'`
  ]);

  kode = jalankan("Migrasi", ["prisma", "migrate", "deploy"]);
  if (kode === 0) kode = jalankan("Seed", ["tsx", "prisma/seed.js"]);
  if (kode === 0) {
    // Tanpa argumen: test unit + test DB. scripts/test-e2e-live.js tidak ikut karena butuh server jalan.
    const pola = berkasTest.length > 0 ? berkasTest : ["tests/**/*.test.js", "tests/db/*.dbtest.js"];
    // Berurutan: test DB berbagi satu database, bila paralel transaksi saling menunggu lalu timeout.
    kode = jalankan("Test", ["tsx", "--test", "--test-concurrency=1", ...pola]);
  }
} catch (err) {
  console.error(`Gagal menyiapkan database uji: ${err.message}`);
  kode = 1;
} finally {
  if (simpan) {
    console.log(`\nDatabase uji ${namaUji} disimpan (--simpan).`);
  } else {
    try {
      await sql([`DROP DATABASE IF EXISTS \`${namaUji}\``]);
      console.log(`\nDatabase uji ${namaUji} dihapus.`);
    } catch (err) {
      console.error(`Database uji ${namaUji} gagal dihapus: ${err.message}`);
    }
  }
}

process.exit(kode);
