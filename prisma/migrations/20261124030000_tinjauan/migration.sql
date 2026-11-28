-- Tinjauan sekolah atas hasil skrining. Tidak ada baris berarti belum_ditinjau.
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
