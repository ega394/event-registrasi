# Buku Petunjuk Sistem Registrasi Tamu Event

Setiap tamu undangan mendapat kode unik, registrasi sendiri dengan foto wajah, lalu menerima QR yang hanya berlaku untuk satu kali masuk ke area VIP. Buku ini memandu pemasangan (sekali saja, sekitar 30 menit) dan penggunaan oleh admin, tamu, dan petugas gerbang.

## Cara kerja singkat

```
Admin buat undangan  ──►  Tamu registrasi  ──►  QR terbit
(kode unik, via WA)       (hadir + foto wajah)   (hanya untuk tamu yang hadir)
                                                        │
                                                        ▼
                                                 Petugas scan QR
                                                  (HP, /gerbang)
                                                        │
                                                        ▼
  TOLAK MASUK  ◄── tidak ──  QR sah dan belum dipakai?
  (SUDAH DIPAKAI /                                      │ ya
   QR TIDAK VALID)                                      ▼
  TOLAK MASUK  ◄── tidak ──  Wajah cocok dengan foto?
  (QR tetap berlaku,                                    │ ya
   panggil koordinator)                                 ▼
                                                 SILAKAN MASUK
                                     (QR langsung mati: scan berikutnya ditolak)
```

QR yang sudah dipakai atau tidak sah langsung ditolak. QR yang sah baru dianggap terpakai setelah petugas menyatakan wajah cocok dan menekan Izinkan masuk, sehingga penolakan karena wajah tidak membuat QR tamu asli hangus.

## Yang perlu disiapkan

Tiga layanan online di bawah semuanya punya paket gratis. Paket gratis cukup untuk satu event dengan ribuan tamu.

| Kebutuhan | Untuk apa | Catatan |
| --- | --- | --- |
| GitHub | Menyimpan kode aplikasi | Buat repo baru, pilih Private |
| Supabase | Database tamu dan tempat foto wajah | Gratis: 500 MB database, 1 GB foto (sekitar 10.000 foto) |
| Vercel | Menjalankan aplikasi online dengan alamat https | Paket Hobby gratis untuk acara non-komersial; acara berbayar/komersial sebaiknya paket Pro |
| Berkas `event-registrasi.zip` | Isi aplikasi | Ekstrak dulu sebelum diunggah |
| HP petugas gerbang | Scan QR dan melihat foto tamu | Kamera belakang berfungsi, Chrome (Android) atau Safari (iPhone), baterai penuh + powerbank |
| Internet di gerbang | Setiap scan dicek ke server | Sinyal stabil, sebaiknya WiFi khusus panitia |
| Dua kata sandi | Satu untuk admin, satu untuk petugas gerbang | Harus berbeda, minimal 10 karakter |

## Pemasangan (sekali saja)

Pemasangan cukup dilakukan sekali, sekitar 30 menit, dan bisa dipakai untuk banyak event. Kerjakan berurutan dari Langkah 1 sampai 4.

### Langkah 1 — Simpan kode ke GitHub

1. Ekstrak `event-registrasi.zip` di komputer. Muncul folder `event-registrasi` berisi folder `api`, `lib`, `public`, `supabase`, `test` dan beberapa berkas.
2. Buka github.com, klik **New** untuk membuat repository baru. Nama: `event-registrasi`, pilih **Private**, klik **Create repository**.
3. Di halaman repo yang masih kosong, klik tautan **uploading an existing file**.
4. Buka folder `event-registrasi`, pilih **semua isinya** (bukan foldernya), lalu seret ke halaman GitHub. Tunggu sampai semua berkas terunggah.
5. Klik **Commit changes**.

Alternatif: setelah repo kosong dibuat, beri tahu Claude namanya, dan Claude yang mengisinya.

### Langkah 2 — Siapkan database di Supabase

1. Buka supabase.com, klik **New project**. Nama bebas (misal `event-registrasi`), buat kata sandi database lalu simpan, Region: **Southeast Asia (Singapore)**. Klik **Create** dan tunggu sekitar 2 menit.
2. Di menu kiri pilih **SQL Editor**, lalu **New query**.
3. Buka berkas `supabase/schema.sql` dengan Notepad atau TextEdit, salin semua isinya, tempel ke SQL Editor, klik **Run**. Harus muncul tulisan **Success**.
4. Catat dua data penghubung dari **Project Settings**:
   - **Project URL**, contoh `https://abcdxyz.supabase.co` (menu Data API, atau tombol **Connect** di atas).
   - **Kunci rahasia**: di menu **API Keys**, salin `service_role` (tab Legacy, klik Reveal) atau **Secret key** yang berawalan `sb_secret_`. Keduanya bisa dipakai.

Jangan pakai kunci `anon` atau `publishable`: aplikasi tidak akan bisa membaca data. Kunci rahasia adalah kunci utama database, jangan dibagikan ke siapa pun.

### Langkah 3 — Pasang di Vercel

1. Buka vercel.com, klik **Add New… → Project**.
2. Pilih repo `event-registrasi`, klik **Import**. Jika repo tidak muncul, klik **Adjust GitHub App Permissions** dan beri akses ke repo tersebut.
3. Framework Preset: **Other**. Build Command dan Output Directory dibiarkan bawaan.
4. Buka bagian **Environment Variables** dan isi empat baris berikut:

| Name | Value |
| --- | --- |
| `SUPABASE_URL` | Project URL dari Langkah 2 |
| `SUPABASE_SERVICE_KEY` | Kunci rahasia dari Langkah 2 |
| `ADMIN_PASSWORD` | Sandi admin pilihan Anda |
| `GATE_PASSWORD` | Sandi petugas gerbang, berbeda dari sandi admin |

5. Klik **Deploy** dan tunggu sekitar 1 menit sampai muncul halaman ucapan selamat. Alamat aplikasi Anda berbentuk `https://event-registrasi-xxxx.vercel.app`.

### Langkah 4 — Cek kesiapan

Buka `https://alamat-anda.vercel.app/api/status`. Aplikasi siap dipakai bila tertulis `"siap":true`. Jika tidak, lihat baris yang salah:

| Tertulis | Artinya | Perbaikan |
| --- | --- | --- |
| `"ADMIN_PASSWORD":false` atau `"GATE_PASSWORD":false` | Sandi belum diisi | Isi di Vercel → Settings → Environment Variables, lalu Redeploy |
| `"SUPABASE_URL":false` | URL/kunci Supabase belum diisi | Sama seperti di atas |
| `"database":"galat: …"` | Tabel belum dibuat atau kunci salah | Jalankan ulang `schema.sql`; pastikan memakai kunci rahasia, bukan `anon` |
| `"storage":"galat: …"` | Tempat foto belum ada | Jalankan ulang `schema.sql` |

Setiap kali Environment Variables diubah, lakukan **Redeploy** agar berlaku: Vercel → Deployments → titik tiga pada baris teratas → Redeploy.

Setelah `"siap":true`, lakukan satu uji coba lengkap: buat event uji, tambahkan diri Anda sebagai tamu, registrasi dari HP, lalu scan dari HP lain. Hapus tamu uji setelah selesai.

## Sebelum acara: tugas admin

Admin bekerja di `https://alamat-anda.vercel.app/admin` dengan `ADMIN_PASSWORD`. Kirim undangan H-7 sampai H-3, dan minta tamu registrasi paling lambat H-1 agar antrean di gerbang cepat.

1. **Login.** Buka halaman admin, masukkan sandi admin, klik Masuk.
2. **Buat event.** Klik **Buat event baru**, isi nama event serta tanggal dan tempat, lalu Simpan. Satu aplikasi bisa menampung banyak event.
3. **Tambah tamu.** Tempel daftar nama di kotak, satu baris satu tamu. Tulis kategori setelah koma, misalnya `Budi Santoso, VVIP`; tanpa kategori otomatis VIP. Dari Excel, salin kolom Nama dan Kategori lalu tempel langsung. Klik **Buatkan kode undangan**: setiap tamu langsung punya kode unik seperti `K7M2-QX9P`.
4. **Kirim undangan.** Setiap baris tamu punya tombol:
   - **WA**: membuka WhatsApp dengan pesan undangan siap kirim (nama, event, link, kode). Tinggal pilih kontak tamu.
   - **Salin**: menyalin pesan yang sama untuk ditempel di SMS atau email.
   - **Unduh Excel (CSV)** di atas tabel: semua nama, kode, dan link registrasi sekaligus, untuk kirim massal atau cetak undangan.
5. **Pantau.** Angka Diundang, Registrasi, Hadir, Tidak hadir, dan Sudah masuk diperbarui otomatis setiap 15 detik. Kotak cari membantu menemukan tamu.

Dua tombol lain untuk keadaan khusus:

| Tombol | Kapan dipakai | Akibatnya |
| --- | --- | --- |
| **Reset** | Tamu salah foto, salah pilih tidak hadir, atau berubah rencana | Foto dan QR lama dihapus; QR lama langsung tidak berlaku. Tamu registrasi ulang dengan kode yang sama. |
| **Hapus** (tempat sampah) | Undangan dibatalkan | Tamu dan fotonya dihapus; kode undangannya mati. |

Petugas gerbang tidak bisa membuka halaman admin, jadi daftar tamu dan kode undangan hanya terlihat oleh admin.

## Petunjuk untuk tamu

Teks di bawah bisa diteruskan ke tamu bersama undangan.

> **Cara registrasi tamu undangan**
>
> 1. Buka link undangan Anda. Atau buka alamat registrasi dan ketik kode undangan Anda.
> 2. Pilih **Ya, saya akan hadir** dan isi nomor HP.
> 3. Izinkan akses kamera, lalu ambil foto wajah: lurus ke kamera, cahaya cukup, tanpa masker, kacamata hitam, atau topi.
> 4. Klik **Kirim registrasi**. QR masuk VIP akan muncul. Tekan **Simpan QR ke galeri** atau ambil screenshot.
> 5. Di hari acara, tunjukkan QR di gerbang VIP. Petugas akan mencocokkan wajah Anda dengan foto. QR hanya berlaku untuk **satu kali masuk**, jadi jangan dibagikan.
>
> QR hilang atau ganti HP? Buka lagi link undangan Anda, QR yang sama akan tampil.
> Kamera tidak mau menyala? Buka link di Chrome atau Safari, bukan langsung di dalam WhatsApp.

## Hari H: tugas petugas gerbang

Aturan utamanya satu: izinkan tamu masuk hanya setelah layar menampilkan **SILAKAN MASUK**. Beberapa HP boleh dipakai di beberapa pintu sekaligus; sistem menjamin satu QR hanya lolos satu kali, di pintu mana pun.

**Persiapan, 30 menit sebelum gerbang dibuka**

1. HP terisi penuh, kecerahan layar maksimal, internet stabil.
2. Buka `https://alamat-anda.vercel.app/gerbang` di Chrome atau Safari, masukkan `GATE_PASSWORD`.
3. Izinkan akses kamera bila diminta.
4. Isi nama pos, misalnya `Pintu VIP 1`. Nama ini tercatat di laporan.
5. Uji dengan QR tamu uji.

**Untuk setiap tamu**

1. Arahkan kamera ke QR di layar HP tamu, jarak 15–25 cm. Terdengar bunyi saat QR terbaca.
2. Baca hasil di layar dan lakukan tindakannya (tabel di bawah).
3. Tekan **Scan berikutnya**.

| Layar | Artinya | Tindakan petugas |
| --- | --- | --- |
| Hijau: **QR VALID — COCOKKAN WAJAH**, dengan foto | QR sah dan belum pernah dipakai | Bandingkan foto dengan wajah tamu. Cocok: tekan **Wajah COCOK — Izinkan masuk**. Tidak cocok: tekan **Tolak** (QR tetap belum terpakai) dan panggil koordinator. |
| Hijau: **SILAKAN MASUK** | Kehadiran tercatat, QR sekarang mati | Persilakan tamu masuk. |
| Merah: **SUDAH DIPAKAI** (dengan jam dan nama pos) | QR ini sudah dipakai masuk sebelumnya | Jangan izinkan. Arahkan ke meja panitia. |
| Merah: **QR TIDAK VALID** | QR palsu, tidak dikenal, atau tamu memilih tidak hadir | Jangan izinkan. Arahkan ke meja panitia. |
| Merah: **GAGAL MEMERIKSA / MENYIMPAN** | Internet putus | Ulangi scan setelah sinyal kembali. |

**Jika kamera rusak atau QR tidak terbaca:** buka **Periksa manual** di bawah layar kamera, ketik kode undangan tamu, lalu ikuti hasil yang sama seperti tabel di atas, termasuk mencocokkan wajah.

Nada tinggi pendek berarti hasil hijau; nada rendah panjang disertai getar berarti hasil merah.

## Masalah umum dan solusinya

| Masalah | Solusi |
| --- | --- |
| Tamu: "Kode undangan tidak ditemukan" | Periksa ketikan. Kode tidak memakai huruf O, I, L atau angka 0, 1. Cek di halaman admin apakah tamu masih terdaftar. |
| Tamu: kamera tidak menyala | Izinkan kamera di browser. Buka link di Chrome/Safari, bukan di dalam WhatsApp atau Instagram. Jika tetap gagal, muncul tombol pilih foto untuk mengambil selfie. |
| Tamu: "Terlalu banyak percobaan" | Tunggu 1 menit, lalu coba lagi. |
| Tamu salah foto atau salah pilih "tidak hadir" | Admin menekan **Reset** pada tamu tersebut; tamu registrasi ulang. |
| Tamu ganti HP atau QR hilang | Buka lagi link undangan di HP mana pun; QR yang sama tampil. |
| Gerbang: kamera tidak terbuka | Izinkan kamera di pengaturan browser, muat ulang halaman, atau pakai **Periksa manual**. |
| Gerbang: QR susah terbaca | Minta tamu menaikkan kecerahan layar, ubah jarak, hindari pantulan lampu. |
| Gerbang: petugas terlanjur mengizinkan orang yang salah | Catat dan lapor admin. Admin bisa **Reset** tamu asli agar ia registrasi ulang dan mendapat QR baru. |
| Semua halaman error atau "Gangguan server" | Buka `/api/status`. Cek dashboard Supabase: proyek gratis dijeda otomatis setelah 7 hari tidak dipakai; klik **Restore**. Buka Supabase sehari sebelum acara untuk memastikan proyek aktif. |
| Lupa sandi | Ganti di Vercel → Settings → Environment Variables, lalu Redeploy. |

## Keamanan, privasi, dan setelah acara

Foto wajah adalah data pribadi yang dilindungi UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi, jadi simpan seperlunya dan hapus setelah acara.

- **Dua sandi terpisah.** Sandi admin membuka semua data dan kode undangan. Sandi gerbang hanya untuk scan dan tidak bisa membuka daftar tamu.
- **Foto tersimpan privat.** Foto tidak bisa dibuka publik. Petugas gerbang melihatnya lewat tautan sementara yang kedaluwarsa dalam 5 menit.
- **Isi QR tidak bisa ditebak.** QR berisi 24 karakter acak yang berbeda dari kode undangan, dan hanya terbit setelah tamu registrasi dengan foto.
- **Kunci Supabase.** `SUPABASE_SERVICE_KEY` adalah kunci utama database. Jangan dikirim lewat grup atau chat.
- **Ganti sandi** bila bocor, dan setelah acara: Vercel → Settings → Environment Variables → ubah → Redeploy.

**Setelah acara selesai:**

1. Di halaman admin, klik **Unduh Excel (CSV)** sebagai laporan kehadiran, lengkap dengan jam dan pos masuk.
2. Hapus foto wajah: Supabase → Storage → `foto-tamu` → pilih folder event → Delete.
3. Ganti kedua sandi, atau hapus proyek di Vercel bila tidak akan dipakai lagi.

## Batasan yang perlu diketahui

- **Wajah dicocokkan oleh petugas**, bukan otomatis oleh komputer. Sistem menampilkan foto registrasi; keputusan ada di petugas.
- **Gerbang butuh internet.** Tanpa sinyal, scan tidak bisa diperiksa. Siapkan WiFi atau paket data cadangan.
- **Satu kode untuk satu orang.** Tamu yang membawa pendamping perlu kode undangan sendiri untuk pendampingnya.
- **Kode undangan seperti kunci.** Siapa pun yang memegang kode bisa membuka QR-nya, tetapi tetap tertahan saat pencocokan wajah.
- **Proyek Supabase gratis bisa dijeda** setelah 7 hari tidak dipakai. Cek H-1 dan klik Restore bila perlu.
