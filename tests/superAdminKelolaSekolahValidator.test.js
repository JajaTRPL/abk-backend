import { test } from "node:test";
import assert from "node:assert/strict";
import {
  validasiIdSekolah,
  validasiQueryDaftarSekolah,
  validasiTambahSekolah,
  validasiUpdateSekolah
} from "../src/validators/superAdmin/superAdminKelolaSekolah.js";

test("validasiIdSekolah menerima angka positif dan menolak selainnya", () => {
  assert.equal(validasiIdSekolah("1"), 1);
  assert.equal(validasiIdSekolah(42), 42);

  assert.throws(() => validasiIdSekolah("0"), /ID sekolah tidak valid/);
  assert.throws(() => validasiIdSekolah("-5"), /ID sekolah tidak valid/);
  assert.throws(() => validasiIdSekolah("abc"), /ID sekolah tidak valid/);
  assert.throws(() => validasiIdSekolah(null), /ID sekolah tidak valid/);
});

test("validasiQueryDaftarSekolah mengatur nilai default dan batas dengan benar", () => {
  const def = validasiQueryDaftarSekolah({});
  assert.equal(def.page, 1);
  assert.equal(def.limit, 10);
  assert.equal(def.search, undefined);
  assert.equal(def.status, undefined);
  assert.equal(def.sortBy, "created_at");
  assert.equal(def.sortOrder, "desc");

  // Batas limit maksimal 100
  const maks = validasiQueryDaftarSekolah({ limit: "500", page: "2" });
  assert.equal(maks.limit, 100);
  assert.equal(maks.page, 2);

  // Status parsing
  assert.equal(validasiQueryDaftarSekolah({ status: "aktif" }).status, true);
  assert.equal(validasiQueryDaftarSekolah({ status: "true" }).status, true);
  assert.equal(validasiQueryDaftarSekolah({ status: "nonaktif" }).status, false);
  assert.equal(validasiQueryDaftarSekolah({ status: "false" }).status, false);
  assert.equal(validasiQueryDaftarSekolah({ status: "all" }).status, undefined);

  // Sorting
  assert.equal(validasiQueryDaftarSekolah({ sortBy: "nama" }).sortBy, "nama");
  assert.equal(validasiQueryDaftarSekolah({ sortBy: "nama" }).sortOrder, "asc");
  assert.equal(validasiQueryDaftarSekolah({ sortBy: "total_sesi", sortOrder: "desc" }).sortBy, "total_sesi");
  assert.equal(validasiQueryDaftarSekolah({ sortBy: "total_sesi", sortOrder: "desc" }).sortOrder, "desc");
});

test("validasiTambahSekolah memvalidasi input wajib", () => {
  // Sukses dengan field form Informasi Sekolah + Informasi Akun Sekolah
  const valid = validasiTambahSekolah({
    nama: "  SDN Sukamaju 01  ",
    npsn: " 20104567 ",
    alamat: "  Jl. Pendidikan No. 1  ",
    provinsi: " Jawa Barat ",
    kabupaten_kota: " Kota Bandung ",
    kecamatan: " Coblong ",
    email: " Admin@Sukamaju.sch.id ",
    password: "Password123!",
    aktif: true
  });

  assert.equal(valid.nama, "SDN Sukamaju 01");
  assert.equal(valid.npsn, "20104567");
  assert.equal(valid.alamat, "Jl. Pendidikan No. 1");
  assert.equal(valid.provinsi, "Jawa Barat");
  assert.equal(valid.kabupaten_kota, "Kota Bandung");
  assert.equal(valid.kecamatan, "Coblong");
  assert.equal(valid.email, "admin@sukamaju.sch.id");
  assert.equal(valid.password, "Password123!");
  assert.equal(valid.aktif, true);

  // Gagal jika nama kosong atau terlalu pendek
  assert.throws(() => validasiTambahSekolah({}), /Nama sekolah wajib diisi/);
  assert.throws(() => validasiTambahSekolah({ nama: "SD" }), /Nama sekolah minimal 3 karakter/);

  // Gagal jika NPSN kosong atau bukan 8 digit angka
  const dasar = {
    nama: "SD Test",
    npsn: "20104567",
    alamat: "Jl. Test No. 1",
    provinsi: "Jawa Barat",
    kabupaten_kota: "Kota Bandung",
    kecamatan: "Coblong",
    email: "admin@test.com",
    password: "password123"
  };
  assert.throws(() => validasiTambahSekolah({ ...dasar, npsn: undefined }), /NPSN harus terdiri dari 8 digit angka/);
  assert.throws(() => validasiTambahSekolah({ ...dasar, npsn: "123" }), /NPSN harus terdiri dari 8 digit angka/);
  assert.throws(() => validasiTambahSekolah({ ...dasar, npsn: "ABCD-123" }), /NPSN harus terdiri dari 8 digit angka/);

  // Gagal jika alamat kosong
  assert.throws(() => validasiTambahSekolah({ ...dasar, alamat: "   " }), /Alamat lengkap wajib diisi/);
  assert.throws(() => validasiTambahSekolah({ ...dasar, alamat: undefined }), /Alamat lengkap wajib diisi/);

  // Gagal jika wilayah kosong
  assert.throws(() => validasiTambahSekolah({ ...dasar, provinsi: "" }), /Provinsi wajib diisi/);
  assert.throws(() => validasiTambahSekolah({ ...dasar, kabupaten_kota: "" }), /Kabupaten\/Kota wajib diisi/);
  assert.throws(() => validasiTambahSekolah({ ...dasar, kecamatan: "" }), /Kecamatan wajib diisi/);
  assert.throws(() => validasiTambahSekolah({ ...dasar, provinsi: "x".repeat(101) }), /Provinsi maksimal 100 karakter/);

  // Gagal jika email kosong atau format tidak valid
  assert.throws(
    () => validasiTambahSekolah({ ...dasar, email: "bukan-email" }),
    /Format email sekolah tidak valid/
  );

  // Gagal jika password kosong atau terlalu pendek
  assert.throws(
    () => validasiTambahSekolah({ ...dasar, password: "123" }),
    /Password minimal 6 karakter/
  );

  // Status aktif: default true, string true/false/1/0 diterima, nilai lain ditolak
  assert.equal(validasiTambahSekolah(dasar).aktif, true);
  assert.equal(validasiTambahSekolah({ ...dasar, aktif: "false" }).aktif, false);
  assert.equal(validasiTambahSekolah({ ...dasar, aktif: "1" }).aktif, true);
  assert.throws(() => validasiTambahSekolah({ ...dasar, aktif: "aktif" }), /harus bernilai true atau false/);
  assert.throws(() => validasiTambahSekolah({ ...dasar, aktif: 1 }), /harus bernilai true atau false/);

  // Gagal jika username mengandung @
  assert.throws(
    () =>
      validasiTambahSekolah({
        ...dasar,
        username: "user@invalid"
      }),
    /Username tidak boleh mengandung karakter '@'/
  );
});

test("validasiUpdateSekolah memvalidasi pembaruan parsial", () => {
  // Hanya ubah status aktif
  const hanyaStatus = validasiUpdateSekolah({ aktif: false });
  assert.equal(hanyaStatus.aktif, false);
  assert.equal(hanyaStatus.nama, undefined);
  assert.equal(hanyaStatus.password, undefined);

  // Ubah nama dan email
  const ubahNamaEmail = validasiUpdateSekolah({
    nama: "SDN Sukamaju Baru",
    email: "NEW_ADMIN@sekolah.sch.id"
  });
  assert.equal(ubahNamaEmail.nama, "SDN Sukamaju Baru");
  assert.equal(ubahNamaEmail.email, "new_admin@sekolah.sch.id");

  // Password kosong diabaikan (kosongkan jika tidak ingin mengubah password)
  const passwordKosong = validasiUpdateSekolah({ password: "" });
  assert.equal(passwordKosong.password, undefined);

  // Password baru yang valid diproses
  const passwordBaru = validasiUpdateSekolah({ password: "NewPassword123!" });
  assert.equal(passwordBaru.password, "NewPassword123!");

  // Password disimpan apa adanya (login tidak men-trim), spasi saja tetap dianggap kosong
  assert.equal(validasiUpdateSekolah({ password: " Rahasia123 " }).password, " Rahasia123 ");
  assert.equal(validasiUpdateSekolah({ password: "   " }).password, undefined);
  assert.equal(
    validasiTambahSekolah({
      nama: "SD Test",
      npsn: "20104567",
      alamat: "Jl. Test No. 1",
      provinsi: "Jawa Barat",
      kabupaten_kota: "Kota Bandung",
      kecamatan: "Coblong",
      email: "a@test.com",
      password: " Rahasia123 "
    }).password,
    " Rahasia123 "
  );
  assert.throws(
    () =>
      validasiTambahSekolah({
        nama: "SD Test",
        npsn: "20104567",
        alamat: "Jl. Test No. 1",
        provinsi: "Jawa Barat",
        kabupaten_kota: "Kota Bandung",
        kecamatan: "Coblong",
        email: "a@test.com",
        password: "   "
      }),
    /Password admin sekolah wajib diisi/
  );

  // Password terlalu pendek ditolak
  assert.throws(() => validasiUpdateSekolah({ password: "123" }), /Password baru minimal 6 karakter/);

  // Email tidak valid ditolak
  assert.throws(() => validasiUpdateSekolah({ email: "invalid-email" }), /Format email sekolah tidak valid/);

  // Typo status tidak boleh diam-diam menonaktifkan sekolah
  assert.throws(() => validasiUpdateSekolah({ aktif: "yes" }), /harus bernilai true atau false/);
  assert.equal(validasiUpdateSekolah({ aktif: "0" }).aktif, false);
  assert.equal(validasiUpdateSekolah({ aktif: null }).aktif, undefined);

  // NPSN harus angka
  assert.throws(() => validasiUpdateSekolah({ npsn: "1234567a" }), /NPSN harus terdiri dari 8 digit angka/);
  assert.equal(validasiUpdateSekolah({ npsn: "20104567" }).npsn, "20104567");

  // Wilayah administratif
  const wilayah = validasiUpdateSekolah({
    alamat: "Jl. Baru No. 2",
    provinsi: "Jawa Timur",
    kabupatenKota: "Kota Surabaya",
    kecamatan: "Gubeng"
  });
  assert.equal(wilayah.alamat, "Jl. Baru No. 2");
  assert.equal(wilayah.provinsi, "Jawa Timur");
  assert.equal(wilayah.kabupaten_kota, "Kota Surabaya");
  assert.equal(wilayah.kecamatan, "Gubeng");

  assert.throws(() => validasiUpdateSekolah({ alamat: "  " }), /Alamat lengkap wajib diisi/);
  assert.throws(() => validasiUpdateSekolah({ provinsi: "" }), /Provinsi wajib diisi/);
  assert.throws(() => validasiUpdateSekolah({ kabupaten_kota: "" }), /Kabupaten\/Kota wajib diisi/);
  assert.throws(() => validasiUpdateSekolah({ kecamatan: "" }), /Kecamatan wajib diisi/);
});
