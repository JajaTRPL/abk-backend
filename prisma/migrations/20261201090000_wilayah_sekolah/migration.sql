-- Menambah kolom wilayah administratif sekolah (form Informasi Sekolah):
-- provinsi, kabupaten_kota, kecamatan. Nullable agar data lama tetap valid.
ALTER TABLE `sekolah` ADD COLUMN `provinsi` VARCHAR(100) NULL,
    ADD COLUMN `kabupaten_kota` VARCHAR(100) NULL,
    ADD COLUMN `kecamatan` VARCHAR(100) NULL;
