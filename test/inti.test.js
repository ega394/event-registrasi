import test from 'node:test';
import assert from 'node:assert/strict';
import { buatAplikasi, rapikanKode } from '../lib/inti.js';
import { storeMemori } from '../lib/store-memori.js';

const FOTO = 'data:image/jpeg;base64,' + Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.alloc(3000, 7)]).toString('base64');
const ADMIN = { 'x-kunci': 'sandi-admin' };
const GERBANG = { 'x-kunci': 'sandi-gerbang' };

function siapkan() {
  const store = storeMemori();
  const app = buatAplikasi({ store, adminPassword: 'sandi-admin', gatePassword: 'sandi-gerbang' });
  const panggil = (method, path, body, headers = {}, query = {}) => app({ method, path, body, headers, query, ip: '1.1.1.1' });
  return { store, panggil };
}

async function eventDenganTamu(panggil, list = 'Budi Santoso, VVIP\nSiti Aminah') {
  const { body: ev } = await panggil('POST', '/api/admin/events', { name: 'Konser Amal', date: '12 Des' }, ADMIN);
  await panggil('POST', '/api/admin/guests', { event_id: ev.id, list }, ADMIN);
  const { body } = await panggil('GET', '/api/admin/guests', undefined, ADMIN, { event_id: String(ev.id) });
  return { ev, list: body.list, stat: body.stat };
}

test('kode undangan dirapikan dari berbagai cara ketik', () => {
  assert.equal(rapikanKode(' k7m2 qx9p '), 'K7M2-QX9P');
  assert.equal(rapikanKode('k7m2-qx9p'), 'K7M2-QX9P');
  assert.equal(rapikanKode('ABC'), null);
});

test('hak akses: admin, gerbang, dan publik terpisah', async () => {
  const { panggil } = siapkan();
  assert.equal((await panggil('GET', '/api/admin/events')).status, 401);
  assert.equal((await panggil('GET', '/api/admin/events', undefined, GERBANG)).status, 401); // petugas gerbang tak bisa lihat daftar kode
  assert.equal((await panggil('GET', '/api/admin/events', undefined, ADMIN)).status, 200);
  assert.equal((await panggil('POST', '/api/gate/check', { token: 'x' })).status, 401);
  assert.equal((await panggil('POST', '/api/gate/check', { token: 'x' }, GERBANG)).status, 200);
  assert.equal((await panggil('POST', '/api/login', {}, GERBANG)).body.peran, 'gate');
  assert.equal((await panggil('POST', '/api/login', {}, { 'x-kunci': 'salah' })).status, 401);
});

test('alur lengkap: undangan → registrasi + foto → QR → masuk sekali saja', async () => {
  const { panggil, store } = siapkan();
  const { list, stat } = await eventDenganTamu(panggil);
  assert.equal(stat.total, 2);
  assert.equal(list[0].category, 'VVIP');
  assert.equal(list[1].category, 'VIP');
  const kode = list[0].code;
  assert.match(kode, /^[A-Z2-9]{4}-[A-Z2-9]{4}$/);

  assert.equal((await panggil('POST', '/api/guest/lookup', { code: 'AAAA-BBBB' })).status, 404);
  const cek = await panggil('POST', '/api/guest/lookup', { code: kode.toLowerCase().replace('-', ' ') });
  assert.equal(cek.body.name, 'Budi Santoso');
  assert.equal(cek.body.registered, false);
  assert.equal(cek.body.qrPng, undefined);

  // Wajib foto & nomor HP bila hadir
  assert.equal((await panggil('POST', '/api/guest/register', { code: kode, rsvp: 'yes', phone: '081234567890' })).status, 400);
  assert.equal((await panggil('POST', '/api/guest/register', { code: kode, rsvp: 'yes', photo: FOTO })).status, 400);
  assert.equal((await panggil('POST', '/api/guest/register', { code: kode, rsvp: 'yes', phone: '0812345678', photo: 'data:image/png;base64,AAAA' })).status, 400);

  const reg = await panggil('POST', '/api/guest/register', { code: kode, rsvp: 'yes', phone: '0812-3456-7890', photo: FOTO });
  assert.equal(reg.status, 200);
  assert.match(reg.body.qrPng, /^data:image\/png;base64,/);
  assert.equal(store._foto.size, 1);

  // Kode hanya bisa registrasi sekali; buka lagi = QR yang sama tampil
  const ulang = await panggil('POST', '/api/guest/register', { code: kode, rsvp: 'yes', phone: '0812345678', photo: FOTO });
  assert.equal(ulang.status, 409);
  assert.equal(ulang.body.qrPng, reg.body.qrPng);
  assert.equal(store._foto.size, 1);

  const token = (await store.tamuByKode(kode)).token;
  assert.notEqual(token, kode);

  // Gerbang
  assert.equal((await panggil('POST', '/api/gate/check', { token: 'palsu' }, GERBANG)).body.result, 'invalid');
  const c1 = await panggil('POST', '/api/gate/check', { token }, GERBANG);
  assert.equal(c1.body.result, 'ok');
  assert.match(c1.body.photo, /^data:image\/jpeg/);
  assert.equal((await panggil('POST', '/api/gate/check', { token }, GERBANG)).body.result, 'ok'); // periksa ≠ memakai

  // Dua petugas menekan "izinkan" bersamaan: hanya satu yang berhasil
  const [a, b] = await Promise.all([
    panggil('POST', '/api/gate/admit', { token, gate: 'Pintu 1' }, GERBANG),
    panggil('POST', '/api/gate/admit', { token, gate: 'Pintu 2' }, GERBANG),
  ]);
  assert.deepEqual([a.body.result, b.body.result].sort(), ['ok', 'used']);

  const c2 = await panggil('POST', '/api/gate/check', { token }, GERBANG);
  assert.equal(c2.body.result, 'used');
  assert.ok(c2.body.entered_at);
  assert.equal(c2.body.photo, null);
  assert.equal((await panggil('POST', '/api/gate/check', { code: kode }, GERBANG)).body.result, 'used'); // cadangan via kode
  assert.equal((await panggil('POST', '/api/guest/lookup', { code: kode })).body.used, true);
});

test('tamu tidak hadir tidak mendapat QR dan tidak bisa masuk gerbang', async () => {
  const { panggil } = siapkan();
  const { list } = await eventDenganTamu(panggil);
  const r = await panggil('POST', '/api/guest/register', { code: list[1].code, rsvp: 'no' });
  assert.equal(r.status, 200);
  assert.equal(r.body.qrPng, undefined);
  assert.equal((await panggil('POST', '/api/gate/check', { code: list[1].code }, GERBANG)).body.result, 'invalid');
  assert.equal((await panggil('POST', '/api/gate/admit', { code: list[1].code }, GERBANG)).body.result, 'invalid');
});

test('cadangan manual dengan kode undangan tetap sekali masuk', async () => {
  const { panggil } = siapkan();
  const { list } = await eventDenganTamu(panggil);
  const kode = list[0].code;
  assert.equal((await panggil('POST', '/api/gate/check', { code: kode }, GERBANG)).body.result, 'invalid'); // belum registrasi
  await panggil('POST', '/api/guest/register', { code: kode, rsvp: 'yes', phone: '081234567890', photo: FOTO });
  assert.equal((await panggil('POST', '/api/gate/admit', { code: kode }, GERBANG)).body.result, 'ok');
  assert.equal((await panggil('POST', '/api/gate/admit', { code: kode }, GERBANG)).body.result, 'used');
});

test('admin reset: QR lama mati, tamu bisa registrasi ulang; hapus: kode mati', async () => {
  const { panggil, store } = siapkan();
  const { list } = await eventDenganTamu(panggil);
  const kode = list[0].code;
  await panggil('POST', '/api/guest/register', { code: kode, rsvp: 'yes', phone: '081234567890', photo: FOTO });
  const tokenLama = (await store.tamuByKode(kode)).token;
  await panggil('POST', '/api/gate/admit', { token: tokenLama }, GERBANG);

  await panggil('POST', '/api/admin/guest-action', { id: list[0].id, action: 'reset' }, ADMIN);
  assert.equal(store._foto.size, 0);
  assert.equal((await panggil('POST', '/api/gate/check', { token: tokenLama }, GERBANG)).body.result, 'invalid');
  assert.equal((await panggil('POST', '/api/guest/register', { code: kode, rsvp: 'yes', phone: '081234567890', photo: FOTO })).status, 200);
  const tokenBaru = (await store.tamuByKode(kode)).token;
  assert.notEqual(tokenBaru, tokenLama);
  assert.equal((await panggil('POST', '/api/gate/check', { token: tokenBaru }, GERBANG)).body.result, 'ok');

  await panggil('POST', '/api/admin/guest-action', { id: list[0].id, action: 'hapus' }, ADMIN);
  assert.equal((await panggil('POST', '/api/guest/lookup', { code: kode })).status, 404);
  assert.equal(store._foto.size, 0);
});

test('ekspor CSV berisi kode dan link registrasi', async () => {
  const { panggil } = siapkan();
  const { ev, list } = await eventDenganTamu(panggil, 'Andi "Bos" Wijaya, VIP');
  const r = await panggil('GET', '/api/admin/export', undefined, ADMIN, { event_id: String(ev.id), base: 'https://contoh.app/' });
  assert.match(r.type, /text\/csv/);
  assert.ok(r.body.includes(`"https://contoh.app/?kode=${list[0].code}"`));
  assert.ok(r.body.includes('"Andi ""Bos"" Wijaya"'));
});

test('status pemasangan & batas percobaan kode', async () => {
  const { panggil } = siapkan();
  const s = await panggil('GET', '/api/status');
  assert.equal(s.body.siap, true);
  let terakhir;
  for (let i = 0; i < 31; i++) terakhir = await panggil('POST', '/api/guest/lookup', { code: 'AAAA-BBBB' });
  assert.equal(terakhir.status, 429);
});
