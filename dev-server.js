// Server uji coba di komputer sendiri:  npm run dev  lalu buka http://localhost:3000
// Tanpa pengaturan Supabase, data disimpan di memori (hilang saat dimatikan).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buatAplikasi } from './lib/inti.js';
import { storeSupabase } from './lib/store-supabase.js';
import { storeMemori } from './lib/store-memori.js';

const akar = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const pakaiSupabase = process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_KEY;
const aplikasi = buatAplikasi({
  store: pakaiSupabase
    ? storeSupabase({ url: process.env.SUPABASE_URL, key: process.env.SUPABASE_SERVICE_KEY })
    : storeMemori(),
  adminPassword: process.env.ADMIN_PASSWORD || 'admin123',
  gatePassword: process.env.GATE_PASSWORD || 'gerbang123',
});
const JENIS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' };

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname.startsWith('/api/')) {
    let raw = '';
    for await (const c of req) raw += c;
    let body = {};
    try { body = raw ? JSON.parse(raw) : {}; } catch { /* abaikan */ }
    const h = await aplikasi({ method: req.method, path: url.pathname, query: Object.fromEntries(url.searchParams), body, headers: req.headers, ip: req.socket.remoteAddress });
    res.writeHead(h.status, { 'Content-Type': h.type || 'application/json' });
    return res.end(h.type ? h.body : JSON.stringify(h.body));
  }
  let p = path.normalize(url.pathname).replace(/^(\.\.[/\\])+/, '');
  if (p.endsWith('/')) p += 'index.html';
  let f = path.join(akar, p);
  if (!path.extname(f)) f += '.html';
  if (!f.startsWith(akar) || !fs.existsSync(f)) { res.writeHead(404); return res.end('Tidak ditemukan'); }
  res.writeHead(200, { 'Content-Type': JENIS[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
}).listen(process.env.PORT || 3000, () => {
  console.log(`Berjalan di http://localhost:${process.env.PORT || 3000}`);
  console.log(pakaiSupabase ? 'Memakai database Supabase.' : 'MODE UJI COBA: data di memori. Sandi admin: admin123, sandi gerbang: gerbang123');
});
