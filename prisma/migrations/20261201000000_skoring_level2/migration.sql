-- AlterTable
ALTER TABLE `tes_skrining` ADD COLUMN `jumlah_item_acuan` TINYINT UNSIGNED NULL,
    ADD COLUMN `metode_skoring` ENUM('total', 'rata_rata', 'prorata', 't_score', 'per_item') NOT NULL DEFAULT 'total';

-- AlterTable
ALTER TABLE `pertanyaan` ADD COLUMN `dihitung` BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE `opsi_jawaban` MODIFY `skor` TINYINT UNSIGNED NULL;

-- AlterTable
ALTER TABLE `hasil_tes` ADD COLUMN `metode_skoring` ENUM('total', 'rata_rata', 'prorata', 't_score', 'per_item') NULL,
    ADD COLUMN `rata_rata` DECIMAL(4, 2) NULL,
    ADD COLUMN `skor_prorata` SMALLINT UNSIGNED NULL,
    ADD COLUMN `t_score` DECIMAL(4, 1) NULL;

-- CreateTable
CREATE TABLE `konversi_t_score` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `tes_skrining_id` INTEGER NOT NULL,
    `skor_mentah` TINYINT UNSIGNED NOT NULL,
    `t_score` DECIMAL(4, 1) NOT NULL,
    `se` DECIMAL(3, 1) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `konversi_t_score_tes_skrining_id_skor_mentah_key`(`tes_skrining_id`, `skor_mentah`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `konversi_t_score` ADD CONSTRAINT `konversi_t_score_tes_skrining_id_fkey` FOREIGN KEY (`tes_skrining_id`) REFERENCES `tes_skrining`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

