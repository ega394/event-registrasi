// Pintu masuk untuk Vercel. Semua alamat /api/... diarahkan ke sini (lihat vercel.json).
import { buatAplikasi } from '../lib/inti.js';
import { storeSupabase } from '../lib/store-supabase.js';

let aplikasi;

export default async function handler(req, res) {
  aplikasi ||= buatAplikasi({
    store: storeSupabase({ url: process.env.SUPABASE_URL, key: process.env.SUPABASE_SERVICE_KEY }),
    adminPassword: process.env.ADMIN_PASSWORD,
    gatePassword: process.env.GATE_PASSWORD,
  });
  const url = new URL(req.url, 'http://localhost');
  const hasil = await aplikasi({
    method: req.method,
    path: url.pathname,
    query: Object.fromEntries(url.searchParams),
    body: req.body,
    headers: req.headers,
    ip: String(req.headers['x-forwarded-for'] || '').split(',')[0].trim(),
  });
  res.setHeader('Cache-Control', 'no-store');
  if (hasil.type) {
    res.setHeader('Content-Type', hasil.type);
    return res.status(hasil.status).send(hasil.body);
  }
  return res.status(hasil.status).json(hasil.body);
}
