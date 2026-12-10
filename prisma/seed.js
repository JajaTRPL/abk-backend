/**
 * Titik Masuk Seed (`npm run db:seed`).
 * Membuat akun demo, instrumen, sesi skrining, dan hasil skrining contoh; aman dijalankan berulang.
 */

import { prisma } from "../src/lib/prisma.js";
import { buatDataSeed, jalankanSeed } from "./seedData.js";
import { jalankanSeedContoh, SESI_CONTOH } from "./seedContoh.js";
import logger from "../src/utils/logger.js";

try {
  const data = await buatDataSeed(process.env);
  await jalankanSeed(prisma, data);
  await jalankanSeedContoh(prisma, data);
  logger.success(
    `Seed selesai: akun demo, instrumen, sesi ${data.sesi.kode}, dan sesi hasil contoh ${SESI_CONTOH.kode} siap.`
  );
} catch (err) {
  logger.error(`Seed gagal: ${err.message}`);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
