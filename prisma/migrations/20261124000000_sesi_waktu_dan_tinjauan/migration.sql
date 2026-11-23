-- Sesi skrining memakai jendela waktu (waktu_mulai, waktu_selesai); status dihitung, tidak disimpan.
-- Spec: docs/superpowers/specs/2026-11-22-sekolah-api-design.md

-- 1. Kolom baru, sementara boleh NULL untuk backfill.
ALTER TABLE `sesi_skrining`
    ADD COLUMN `waktu_mulai` DATETIME(3) NULL,
    ADD COLUMN `waktu_selesai` DATETIME(3) NULL;

-- 2. Backfill: mulai pukul 00:00 WIB pada tanggal pelaksanaan (17:00 UTC hari sebelumnya), lama 1 hari.
--    Sesi yang sudah selesai ditutup paling lambat pada updated_at-nya.
UPDATE `sesi_skrining`
SET `waktu_mulai` = TIMESTAMP(`tanggal_pelaksanaan`) - INTERVAL 7 HOUR,
    `waktu_selesai` = TIMESTAMP(`tanggal_pelaksanaan`) - INTERVAL 7 HOUR + INTERVAL 1 DAY;

UPDATE `sesi_skrining`
SET `waktu_selesai` = LEAST(`waktu_selesai`, `updated_at`)
WHERE `status` = 'selesai';

-- Sesi yang berstatus aktif tetap terbuka (dibuka sampai 30 hari dari sekarang), agar tidak
-- tiba-tiba tertutup hanya karena tanggal pelaksanaannya sudah lewat.
UPDATE `sesi_skrining`
SET `waktu_selesai` = GREATEST(`waktu_selesai`, UTC_TIMESTAMP(3) + INTERVAL 30 DAY),
    `waktu_mulai` = LEAST(`waktu_mulai`, UTC_TIMESTAMP(3))
WHERE `status` = 'aktif';

-- 3. Wajib diisi dan diindeks.
ALTER TABLE `sesi_skrining`
    MODIFY `waktu_mulai` DATETIME(3) NOT NULL,
    MODIFY `waktu_selesai` DATETIME(3) NOT NULL;

CREATE INDEX `sesi_skrining_sekolah_id_waktu_mulai_idx` ON `sesi_skrining`(`sekolah_id`, `waktu_mulai`);

-- 4. Kolom lama dihapus (enum status_sesi ikut hilang bersama kolomnya di MySQL).
ALTER TABLE `sesi_skrining`
    DROP COLUMN `status`,
    DROP COLUMN `tanggal_pelaksanaan`;

-- 5. Tinjauan sekolah atas hasil skrining.
CREATE TABLE `tinjauan` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `hasil_skrining_id` INTEGER NOT NULL,
    `status` ENUM('belum_ditinjau', 'sudah_ditinjau', 'dirujuk') NOT NULL,
    `catatan` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `tinjauan_hasil_skrining_id_key`(`hasil_skrining_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `tinjauan` ADD CONSTRAINT `tinjauan_hasil_skrining_id_fkey` FOREIGN KEY (`hasil_skrining_id`) REFERENCES `hasil_skrining`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
