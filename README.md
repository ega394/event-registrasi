# Registrasi Tamu Event (QR + Foto Wajah)

Alur:
1. Admin membuat event dan daftar tamu → tiap tamu dapat **kode undangan unik** (XXXX-XXXX).
2. Tamu buka `/` (atau `/?kode=XXXX-XXXX`), konfirmasi hadir, **ambil foto wajah** → muncul **QR**.
3. Di gerbang VIP, petugas buka `/gate/`, scan QR → foto terdaftar tampil untuk dicocokkan → **Izinkan masuk**.
4. QR hanya bisa dipakai **sekali**. Scan kedua = ditolak ("sudah dipakai pukul …").

## Jalankan
```
npm install
ADMIN_PASSWORD=pilih-sandi npm start     # http://localhost:3000
npm test
```
- Admin: `/admin/` — Gerbang: `/gate/` (login: nama bebas, sandi = ADMIN_PASSWORD)
- Kamera HP butuh **HTTPS** (kecuali localhost). Saat dipasang online, pakai host berHTTPS.
- Data tersimpan di folder `data/` (database + foto). Jangan di-commit; backup sebelum event.
- Perlu Node 22.5+.

## Catatan
- Pencocokan wajah dilakukan **petugas secara visual** (foto vs orang di depan). Pencocokan otomatis oleh komputer belum ada.
- Foto wajah adalah data pribadi: hapus folder `data/photos` setelah event selesai.
