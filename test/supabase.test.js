// Memastikan perintah ke Supabase memakai syarat "belum pernah" (atomik),
// tanpa perlu database sungguhan: permintaan HTTP-nya dicegat dan diperiksa.
import test from 'node:test';
import assert from 'node:assert/strict';
import { storeSupabase } from '../lib/store-supabase.js';

function palsu(jawaban = []) {
  const catatan = [];
  const fetch = async (url, init = {}) => {
    catatan.push({ url: decodeURIComponent(String(url)), method: init.method || 'GET', body: init.body });
    return new Response(JSON.stringify(jawaban), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  return { fetch, catatan };
}

test('registrasi hanya mengubah baris yang registered_at masih kosong', async () => {
  const { fetch, catatan } = palsu([{ id: 5, name: 'Budi' }]);
  const s = storeSupabase({ url: 'https://contoh.supabase.co', key: 'kunci', fetch });
  const g = await s.registrasi(5, { rsvp: 'yes' });
  assert.equal(g.id, 5);
  assert.equal(catatan[0].method, 'PATCH');
  assert.match(catatan[0].url, /\/rest\/v1\/guests\?/);
  assert.match(catatan[0].url, /id=eq\.5/);
  assert.match(catatan[0].url, /registered_at=is\.null/);
});

test('izinkan masuk hanya mengubah baris yang entered_at masih kosong', async () => {
  const kosong = palsu([]);
  const s1 = storeSupabase({ url: 'https://contoh.supabase.co', key: 'kunci', fetch: kosong.fetch });
  assert.equal(await s1.masuk(7, 'Pintu 1', '2026-12-12T10:00:00Z'), false); // sudah terpakai → 0 baris
  assert.equal(kosong.catatan[0].method, 'PATCH');
  assert.match(kosong.catatan[0].url, /id=eq\.7/);
  assert.match(kosong.catatan[0].url, /entered_at=is\.null/);

  const ada = palsu([{ id: 7 }]);
  const s2 = storeSupabase({ url: 'https://contoh.supabase.co', key: 'kunci', fetch: ada.fetch });
  assert.equal(await s2.masuk(7, 'Pintu 1', '2026-12-12T10:00:00Z'), true);
});

test('daftar tamu diambil per 1000 baris agar event besar tidak terpotong', async () => {
  let panggilan = 0;
  const fetch = async () => {
    panggilan++;
    const n = panggilan === 1 ? 1000 : 3;
    const rows = Array.from({ length: n }, (_, i) => ({ id: i, name: 'x', photo_file: i % 2 ? 'a.jpg' : null }));
    return new Response(JSON.stringify(rows), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  const s = storeSupabase({ url: 'https://contoh.supabase.co', key: 'kunci', fetch });
  const list = await s.daftarTamu(1);
  assert.equal(list.length, 1003);
  assert.equal(panggilan, 2);
  assert.equal(list[1].has_photo, true);
  assert.equal(list[1].photo_file, undefined);
});

test('tanpa pengaturan Supabase, status memberi tahu dengan jelas', async () => {
  const s = storeSupabase({});
  const st = await s.cekKoneksi();
  assert.equal(st.SUPABASE_URL, false);
  await assert.rejects(() => s.acara(1), /belum diatur/);
});
