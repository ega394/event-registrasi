# Registrasi Tamu Event

Sistem registrasi tamu undangan untuk event (konser, gala, dsb.):

1. Admin membuat daftar tamu → tiap tamu mendapat **kode undangan unik**.
2. Tamu registrasi lewat link, konfirmasi hadir, dan **memotret wajah** → muncul **QR**.
3. Di gerbang VIP petugas men-scan QR → foto terdaftar tampil → petugas mencocokkan wajah → **Izinkan masuk**.
4. QR hanya berlaku **sekali**. Scan berikutnya ditolak ("sudah dipakai pukul …").

**Petunjuk lengkap pemasangan dan penggunaan: [PANDUAN.md](PANDUAN.md).**

## Halaman

| Alamat | Untuk | Login |
| --- | --- | --- |
| `/` | Tamu (registrasi, lihat QR) | kode undangan |
| `/admin` | Panitia: event, daftar tamu, kirim undangan, laporan | `ADMIN_PASSWORD` |
| `/gerbang` | Petugas gerbang VIP: scan QR | `GATE_PASSWORD` (atau sandi admin) |
| `/api/status` | Cek kesiapan pemasangan | — |

## Teknologi

- Vercel (halaman statis di `public/`, satu fungsi server `api/index.js`)
- Supabase (database Postgres + Storage privat `foto-tamu`), struktur di `supabase/schema.sql`
- Logika inti di `lib/inti.js`; tidak bergantung pada Vercel/Supabase sehingga bisa diuji

Pengaturan (Environment Variables di Vercel):

```
SUPABASE_URL=https://xxxx.supabase.co
SUPABASE_SERVICE_KEY=kunci service_role / secret
ADMIN_PASSWORD=...
GATE_PASSWORD=...
```

## Uji coba di komputer (opsional, butuh Node.js 20+)

```
npm install
npm run dev      # http://localhost:3000 — data di memori, sandi admin123 / gerbang123
npm test         # 12 tes otomatis
```

Dengan `SUPABASE_URL` dan `SUPABASE_SERVICE_KEY` diisi, `npm run dev` memakai database Supabase sungguhan.

## Lisensi pihak ketiga

`public/jsqr.js` — [jsQR](https://github.com/cozmo/jsQR), Apache License 2.0.
