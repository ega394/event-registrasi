// Inti aplikasi: semua aturan bisnis ada di sini.
// Tidak bergantung pada Vercel atau Supabase secara langsung, supaya bisa diuji.
import crypto from 'node:crypto';
import QRCode from 'qrcode';

// Tanpa huruf/angka yang mirip (0/O, 1/I/L) agar tamu tidak salah ketik.
const ALFABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export const rapikanKode = (s) => {
  const k = String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return k.length === 8 ? `${k.slice(0, 4)}-${k.slice(4)}` : null;
};
export const buatKode = () => {
  let k = '';
  for (const b of crypto.randomBytes(8)) k += ALFABET[b % ALFABET.length];
  return `${k.slice(0, 4)}-${k.slice(4)}`;
};
// Isi QR: 24 karakter acak, tidak bisa ditebak dan berbeda dari kode undangan.
export const buatToken = () => crypto.randomBytes(18).toString('base64url');

const cocok = (a, b) =>
  crypto.timingSafeEqual(
    crypto.createHash('sha256').update(String(a)).digest(),
    crypto.createHash('sha256').update(String(b)).digest(),
  );

export function buatAplikasi({ store, adminPassword, gatePassword }) {
  const percobaan = new Map();

  const json = (status, body) => ({ status, body });
  const galat = (status, error, extra = {}) => json(status, { error, ...extra });

  const peranDari = (headers) => {
    const k = headers['x-kunci'] || '';
    if (!k) return null;
    if (adminPassword && cocok(k, adminPassword)) return 'admin';
    if (gatePassword && cocok(k, gatePassword)) return 'gate';
    return null;
  };

  // Batas percobaan kode per alamat IP (pengaman tambahan dari tebak-tebakan kode).
  const kebanyakan = (ip) => {
    const now = Date.now();
    const rec = (percobaan.get(ip) || []).filter((t) => now - t < 60_000);
    rec.push(now);
    percobaan.set(ip, rec);
    if (percobaan.size > 5000) percobaan.clear();
    return rec.length > 30;
  };

  async function tampilanTamu(g) {
    const acara = await store.acara(g.event_id);
    const out = {
      name: g.name,
      category: g.category,
      event: acara ? { name: acara.name, date: acara.date } : null,
      rsvp: g.rsvp,
      registered: !!g.registered_at,
    };
    if (g.rsvp === 'yes' && g.token) {
      out.qrPng = await QRCode.toDataURL(g.token, { width: 600, margin: 2, errorCorrectionLevel: 'M' });
      out.used = !!g.entered_at;
    }
    return out;
  }

  const tamuDariKode = async (kode) => {
    const k = rapikanKode(kode);
    return k ? store.tamuByKode(k) : null;
  };
  // Gerbang: cari dari isi QR, atau (cadangan) dari kode undangan.
  const tamuGerbang = async (body) => {
    let g = null;
    if (body.token) g = await store.tamuByToken(String(body.token).trim());
    else if (body.code) g = await tamuDariKode(body.code);
    return g && g.rsvp === 'yes' && g.token ? g : null;
  };

  // ---------------- Daftar alamat (route) ----------------
  const rute = {
    // Cek kesiapan pemasangan. Hanya berisi ya/tidak, tidak membuka rahasia.
    'GET /api/status': async () => {
      const hasil = {
        ADMIN_PASSWORD: !!adminPassword,
        GATE_PASSWORD: !!gatePassword,
        ...(await store.cekKoneksi()),
      };
      hasil.siap = hasil.ADMIN_PASSWORD && hasil.GATE_PASSWORD && hasil.database === 'ok' && hasil.storage === 'ok';
      return json(200, hasil);
    },

    'POST /api/login': async ({ peran }) =>
      peran ? json(200, { peran }) : galat(401, 'Kata sandi salah.'),

    // ----- Tamu -----
    'POST /api/guest/lookup': async ({ body, ip }) => {
      if (kebanyakan(ip)) return galat(429, 'Terlalu banyak percobaan. Tunggu 1 menit.');
      const g = await tamuDariKode(body.code);
      if (!g) return galat(404, 'Kode undangan tidak ditemukan. Periksa kembali kodenya.');
      return json(200, await tampilanTamu(g));
    },

    'POST /api/guest/register': async ({ body, ip }) => {
      if (kebanyakan(ip)) return galat(429, 'Terlalu banyak percobaan. Tunggu 1 menit.');
      const g = await tamuDariKode(body.code);
      if (!g) return galat(404, 'Kode undangan tidak ditemukan.');
      if (g.registered_at) return galat(409, 'Kode ini sudah dipakai untuk registrasi.', await tampilanTamu(g));
      const rsvp = body.rsvp;
      if (rsvp !== 'yes' && rsvp !== 'no') return galat(400, 'Pilih hadir atau tidak hadir.');
      const phone = String(body.phone || '').replace(/[^0-9+ -]/g, '').slice(0, 20);
      if (rsvp === 'yes' && phone.replace(/\D/g, '').length < 9) return galat(400, 'Nomor HP wajib diisi dengan benar.');

      let photo_file = null;
      if (rsvp === 'yes') {
        const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(body.photo || '');
        const buf = m && Buffer.from(m[1], 'base64');
        if (!buf || buf.length < 2000 || buf.length > 2_000_000 || buf[0] !== 0xff || buf[1] !== 0xd8)
          return galat(400, 'Foto wajah wajib diambil.');
        photo_file = `${g.event_id}/${g.id}-${crypto.randomBytes(8).toString('hex')}.jpg`;
        await store.simpanFoto(photo_file, buf);
      }

      const hasil = await store.registrasi(g.id, {
        phone,
        rsvp,
        photo_file,
        token: rsvp === 'yes' ? buatToken() : null,
        registered_at: new Date().toISOString(),
      });
      if (!hasil) {
        // Kalah cepat dengan registrasi lain atas kode yang sama.
        if (photo_file) await store.hapusFoto(photo_file);
        return galat(409, 'Kode ini sudah dipakai untuk registrasi.', await tampilanTamu(await store.tamuByKode(g.code)));
      }
      return json(200, await tampilanTamu(hasil));
    },

    // ----- Admin -----
    'GET /api/admin/events': async () => json(200, await store.daftarAcara()),

    'POST /api/admin/events': async ({ body }) => {
      const name = String(body.name || '').trim().slice(0, 120);
      if (!name) return galat(400, 'Nama event wajib diisi.');
      const id = await store.buatAcara(name, String(body.date || '').trim().slice(0, 120));
      return json(200, { id });
    },

    // Satu baris = satu tamu. Format "Nama" atau "Nama, Kategori".
    'POST /api/admin/guests': async ({ body }) => {
      const eventId = Number(body.event_id);
      if (!(await store.acara(eventId))) return galat(400, 'Pilih event terlebih dahulu.');
      const baris = String(body.list || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      if (baris.length > 5000) return galat(400, 'Maksimal 5.000 nama sekali tambah.');
      const data = baris
        .map((b) => {
          const [nama, ...kat] = b.split(',');
          return { name: nama.trim().slice(0, 120), category: (kat.join(',').trim() || 'VIP').slice(0, 30) };
        })
        .filter((r) => r.name);
      for (let i = 0; i < 5; i++) {
        try {
          await store.tambahTamu(data.map((r) => ({ ...r, event_id: eventId, code: buatKode() })));
          return json(200, { added: data.length });
        } catch (e) {
          if (e.code !== '23505' || i === 4) throw e; // 23505 = kode kembar (sangat jarang), ulangi
        }
      }
    },

    'GET /api/admin/guests': async ({ query }) => {
      const list = await store.daftarTamu(Number(query.event_id));
      const stat = {
        total: list.length,
        terdaftar: list.filter((g) => g.registered_at).length,
        hadir: list.filter((g) => g.rsvp === 'yes').length,
        tidak: list.filter((g) => g.rsvp === 'no').length,
        masuk: list.filter((g) => g.entered_at).length,
      };
      return json(200, { stat, list });
    },

    'GET /api/admin/export': async ({ query }) => {
      const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const base = String(query.base || '').replace(/\/+$/, '');
      const baris = (await store.daftarTamu(Number(query.event_id))).map((g) =>
        [g.name, g.category, g.code, `${base}/?kode=${g.code}`, g.phone,
          g.rsvp === 'yes' ? 'Hadir' : g.rsvp === 'no' ? 'Tidak hadir' : 'Belum',
          g.registered_at, g.entered_at].map(q).join(','));
      const csv = '﻿' + ['Nama,Kategori,Kode,Link Registrasi,No HP,Konfirmasi,Waktu Registrasi,Waktu Masuk', ...baris].join('\r\n');
      return { status: 200, body: csv, type: 'text/csv; charset=utf-8' };
    },

    // Reset: tamu bisa registrasi ulang (misal salah foto). Hapus: tamu dihapus.
    'POST /api/admin/guest-action': async ({ body }) => {
      const id = Number(body.id);
      const file = body.action === 'reset' ? await store.reset(id) : body.action === 'hapus' ? await store.hapus(id) : undefined;
      if (file === undefined) return galat(400, 'Aksi tidak dikenal.');
      if (file) await store.hapusFoto(file);
      return json(200, { ok: true });
    },

    // ----- Gerbang VIP -----
    // Periksa saja, QR BELUM dianggap terpakai. Petugas mencocokkan wajah dulu.
    'POST /api/gate/check': async ({ body }) => {
      const g = await tamuGerbang(body);
      if (!g) return json(200, { result: 'invalid' });
      const acara = await store.acara(g.event_id);
      return json(200, {
        result: g.entered_at ? 'used' : 'ok',
        guest: { name: g.name, category: g.category, event: acara?.name || '' },
        entered_at: g.entered_at,
        entered_by: g.entered_by,
        photo: !g.entered_at && g.photo_file ? await store.urlFoto(g.photo_file) : null,
      });
    },

    // Izinkan masuk. Hanya bisa berhasil SATU KALI, walau dua petugas menekan bersamaan.
    'POST /api/gate/admit': async ({ body }) => {
      const g = await tamuGerbang(body);
      if (!g) return json(200, { result: 'invalid' });
      const pos = String(body.gate || 'Gerbang VIP').slice(0, 40);
      if (await store.masuk(g.id, pos, new Date().toISOString())) {
        return json(200, { result: 'ok', guest: { name: g.name, category: g.category } });
      }
      const lagi = await store.tamuByToken(g.token);
      return json(200, { result: 'used', guest: { name: g.name }, entered_at: lagi?.entered_at, entered_by: lagi?.entered_by });
    },
  };

  const wajibPeran = (path) =>
    path.startsWith('/api/admin/') ? ['admin'] : path.startsWith('/api/gate/') ? ['admin', 'gate'] : null;

  return async function tangani({ method, path, query = {}, body, headers = {}, ip = '' }) {
    const fn = rute[`${method} ${path.replace(/\/+$/, '')}`];
    if (!fn) return galat(404, 'Alamat tidak ditemukan.');
    const peran = peranDari(headers);
    const boleh = wajibPeran(path);
    if (boleh && !boleh.includes(peran)) return galat(401, 'Perlu login. Kata sandi salah atau belum diisi.');
    try {
      return await fn({ body: body && typeof body === 'object' ? body : {}, query, peran, ip });
    } catch (e) {
      console.error(e);
      return galat(500, `Gangguan server: ${e.message}`);
    }
  };
}
