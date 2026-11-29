import express from 'express';
import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';

const ALFABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // tanpa 0/O/1/I/L agar tidak salah baca

const bersihkanKode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const buatKode = () => {
  let k = '';
  for (const b of crypto.randomBytes(8)) k += ALFABET[b % ALFABET.length];
  return k.slice(0, 4) + '-' + k.slice(4);
};
const buatToken = () => crypto.randomBytes(18).toString('base64url');

export function createApp({ dataDir = 'data', adminPassword = process.env.ADMIN_PASSWORD } = {}) {
  if (!adminPassword) throw new Error('ADMIN_PASSWORD belum diatur');
  fs.mkdirSync(path.join(dataDir, 'photos'), { recursive: true });
  const db = new DatabaseSync(path.join(dataDir, 'event.db'));
  db.exec(`
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL, date TEXT
    );
    CREATE TABLE IF NOT EXISTS guests (
      id INTEGER PRIMARY KEY,
      event_id INTEGER NOT NULL REFERENCES events(id),
      name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'VIP',
      code TEXT NOT NULL UNIQUE,        -- kode undangan (dibagikan ke tamu)
      phone TEXT,
      rsvp TEXT,                        -- 'yes' / 'no' / NULL (belum)
      photo_file TEXT,
      token TEXT UNIQUE,                -- isi QR (rahasia, dibuat setelah registrasi)
      registered_at TEXT,
      entered_at TEXT,                  -- terisi = QR sudah terpakai
      entered_by TEXT
    );
  `);

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '3mb' }));

  // ---------- Login staf (admin & petugas gerbang) ----------
  const sama = (a, b) => {
    const x = crypto.createHash('sha256').update(a).digest();
    const y = crypto.createHash('sha256').update(b).digest();
    return crypto.timingSafeEqual(x, y);
  };
  const staf = (req, res, next) => {
    const h = req.headers.authorization || '';
    if (h.startsWith('Basic ')) {
      const pass = Buffer.from(h.slice(6), 'base64').toString().split(':').slice(1).join(':');
      if (sama(pass, adminPassword)) return next();
    }
    res.set('WWW-Authenticate', 'Basic realm="Staf Event"');
    res.status(401).send('Perlu login staf');
  };

  // ---------- Pembatas percobaan kode (cegah tebak-tebakan) ----------
  const percobaan = new Map();
  const batasi = (req, res, next) => {
    const now = Date.now();
    const rec = (percobaan.get(req.ip) || []).filter((t) => now - t < 60_000);
    if (rec.length >= 30) return res.status(429).json({ error: 'Terlalu banyak percobaan, tunggu 1 menit.' });
    rec.push(now);
    percobaan.set(req.ip, rec);
    next();
  };

  const cariTamu = (kode) => db.prepare('SELECT * FROM guests WHERE code = ?').get(bersihkanKode(kode).replace(/^(.{4})(.{4})$/, '$1-$2'));
  const acara = (id) => db.prepare('SELECT name, date FROM events WHERE id = ?').get(id);

  async function tampilanTamu(g) {
    const out = {
      name: g.name, category: g.category,
      event: acara(g.event_id),
      rsvp: g.rsvp, registered: !!g.registered_at,
    };
    if (g.rsvp === 'yes' && g.token) {
      out.qrSvg = await QRCode.toString(g.token, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
      out.used = !!g.entered_at;
    }
    return out;
  }

  // ---------- Sisi tamu ----------
  app.post('/api/guest/lookup', batasi, async (req, res) => {
    const g = cariTamu(req.body?.code);
    if (!g) return res.status(404).json({ error: 'Kode undangan tidak ditemukan.' });
    res.json(await tampilanTamu(g));
  });

  app.post('/api/guest/register', batasi, async (req, res) => {
    const { code, phone, rsvp, photo } = req.body || {};
    const g = cariTamu(code);
    if (!g) return res.status(404).json({ error: 'Kode undangan tidak ditemukan.' });
    if (g.registered_at) return res.status(409).json({ error: 'Kode ini sudah dipakai untuk registrasi.', ...(await tampilanTamu(g)) });
    if (rsvp !== 'yes' && rsvp !== 'no') return res.status(400).json({ error: 'Pilih hadir atau tidak hadir.' });

    let file = null;
    if (rsvp === 'yes') {
      const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(photo || '');
      const buf = m && Buffer.from(m[1], 'base64');
      if (!buf || buf.length < 2000 || buf.length > 2_000_000 || buf[0] !== 0xff || buf[1] !== 0xd8)
        return res.status(400).json({ error: 'Foto wajah wajib diambil.' });
      file = `${g.id}-${crypto.randomBytes(6).toString('hex')}.jpg`;
      fs.writeFileSync(path.join(dataDir, 'photos', file), buf);
    }
    const token = rsvp === 'yes' ? buatToken() : null;
    const r = db.prepare(
      `UPDATE guests SET phone=?, rsvp=?, photo_file=?, token=?, registered_at=? WHERE id=? AND registered_at IS NULL`
    ).run(String(phone || '').slice(0, 30), rsvp, file, token, new Date().toISOString(), g.id);
    if (r.changes !== 1) return res.status(409).json({ error: 'Kode ini sudah dipakai untuk registrasi.' });
    res.json(await tampilanTamu(cariTamu(code)));
  });

  // ---------- Admin ----------
  const publik = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
  app.use('/admin', staf, express.static(path.join(publik, 'admin')));
  app.use('/gate', staf, express.static(path.join(publik, 'gate')));
  app.use('/api/admin', staf);
  app.use('/api/gate', staf);

  app.get('/api/admin/events', (_req, res) =>
    res.json(db.prepare(`SELECT e.*, (SELECT COUNT(*) FROM guests WHERE event_id=e.id) AS total FROM events e ORDER BY id DESC`).all()));

  app.post('/api/admin/events', (req, res) => {
    const name = String(req.body?.name || '').trim();
    if (!name) return res.status(400).json({ error: 'Nama event wajib.' });
    const r = db.prepare('INSERT INTO events(name,date) VALUES(?,?)').run(name, String(req.body?.date || ''));
    res.json({ id: Number(r.lastInsertRowid) });
  });

  // Satu baris = satu tamu. Format: "Nama" atau "Nama, Kategori"
  app.post('/api/admin/guests', (req, res) => {
    const eventId = Number(req.body?.event_id);
    if (!acara(eventId)) return res.status(400).json({ error: 'Event tidak ditemukan.' });
    const baris = String(req.body?.list || '').split('\n').map((s) => s.trim()).filter(Boolean);
    const ins = db.prepare('INSERT INTO guests(event_id,name,category,code) VALUES(?,?,?,?)');
    let n = 0;
    for (const b of baris) {
      const [nama, kat] = b.split(',').map((s) => s.trim());
      if (!nama) continue;
      for (let i = 0; i < 5; i++) {
        try { ins.run(eventId, nama, kat || 'VIP', buatKode()); n++; break; } catch (e) { if (i === 4) throw e; }
      }
    }
    res.json({ added: n });
  });

  const daftarTamu = (eventId) =>
    db.prepare(`SELECT id,name,category,code,phone,rsvp,registered_at,entered_at,(photo_file IS NOT NULL) AS has_photo
                FROM guests WHERE event_id=? ORDER BY id`).all(eventId);

  app.get('/api/admin/guests', (req, res) => {
    const list = daftarTamu(Number(req.query.event_id));
    const stat = {
      total: list.length,
      terdaftar: list.filter((g) => g.registered_at).length,
      hadir: list.filter((g) => g.rsvp === 'yes').length,
      tidak: list.filter((g) => g.rsvp === 'no').length,
      masuk: list.filter((g) => g.entered_at).length,
    };
    res.json({ stat, list });
  });

  app.get('/api/admin/export.csv', (req, res) => {
    const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = daftarTamu(Number(req.query.event_id)).map((g) =>
      [g.name, g.category, g.code, g.phone, g.rsvp, g.registered_at, g.entered_at].map(q).join(','));
    res.type('text/csv').attachment('tamu.csv').send(['Nama,Kategori,Kode,HP,Hadir,Registrasi,Masuk', ...rows].join('\n'));
  });

  // ---------- Gerbang VIP ----------
  const cariToken = (t) => (t ? db.prepare('SELECT * FROM guests WHERE token = ?').get(String(t).trim()) : undefined);

  // Periksa saja (belum "membakar" QR). Petugas lihat foto, lalu putuskan.
  app.post('/api/gate/check', (req, res) => {
    const g = cariToken(req.body?.token);
    if (!g) return res.json({ result: 'invalid' });
    res.json({
      result: g.entered_at ? 'used' : 'ok',
      guest: { id: g.id, name: g.name, category: g.category },
      entered_at: g.entered_at,
    });
  });

  // Izinkan masuk: hanya berhasil SEKALI. Atomik, aman walau dua petugas scan bersamaan.
  app.post('/api/gate/admit', (req, res) => {
    const g = cariToken(req.body?.token);
    if (!g) return res.json({ result: 'invalid' });
    const r = db.prepare('UPDATE guests SET entered_at=?, entered_by=? WHERE id=? AND entered_at IS NULL')
      .run(new Date().toISOString(), String(req.body?.gate || 'gerbang').slice(0, 40), g.id);
    if (r.changes === 1) return res.json({ result: 'ok', guest: { name: g.name, category: g.category } });
    const lagi = db.prepare('SELECT entered_at FROM guests WHERE id=?').get(g.id);
    res.json({ result: 'used', guest: { name: g.name }, entered_at: lagi.entered_at });
  });

  app.get('/api/gate/photo/:id', (req, res) => {
    const g = db.prepare('SELECT photo_file FROM guests WHERE id=?').get(Number(req.params.id));
    if (!g?.photo_file) return res.status(404).end();
    res.set('Cache-Control', 'private, no-store').type('jpeg').sendFile(path.resolve(dataDir, 'photos', g.photo_file));
  });

  app.use(express.static(publik, { index: 'index.html' }));
  app.close = () => db.close();
  return app;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = process.env.PORT || 3000;
  createApp({ dataDir: process.env.DATA_DIR || 'data' }).listen(port, () => console.log(`Berjalan di http://localhost:${port}`));
}
