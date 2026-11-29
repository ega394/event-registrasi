import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createApp } from '../server.js';

const FOTO = 'data:image/jpeg;base64,' + Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.alloc(3000, 1)]).toString('base64');
const auth = { Authorization: 'Basic ' + Buffer.from('x:rahasia').toString('base64') };

test('alur lengkap: undang -> registrasi -> scan sekali pakai', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ev-'));
  const app = createApp({ dataDir: dir, adminPassword: 'rahasia' });
  const srv = app.listen(0); const base = `http://localhost:${srv.address().port}`;
  const j = async (u, body, h = {}) => {
    const r = await fetch(base + u, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...h }, body: body && JSON.stringify(body) });
    return { status: r.status, data: r.headers.get('content-type')?.includes('json') ? await r.json() : null };
  };
  try {
    assert.equal((await j('/api/admin/events')).status, 401);
    assert.equal((await fetch(base + '/gate/')).status, 401);
    assert.equal((await fetch(base + '/gate/', { headers: auth })).status, 200);
    const ev = (await j('/api/admin/events', { name: 'Konser', date: '1 Des' }, auth)).data;
    await j('/api/admin/guests', { event_id: ev.id, list: 'Budi, VIP\nSiti' }, auth);
    const { list } = (await j('/api/admin/guests?event_id=' + ev.id, null, auth)).data;
    assert.equal(list.length, 2);
    const kode = list[0].code;

    assert.equal((await j('/api/guest/lookup', { code: 'SALAH-123' })).status, 404);
    assert.equal((await j('/api/guest/register', { code: kode, rsvp: 'yes' })).status, 400);
    const reg = await j('/api/guest/register', { code: kode.toLowerCase(), rsvp: 'yes', phone: '08', photo: FOTO });
    assert.equal(reg.status, 200); assert.match(reg.data.qrSvg, /<svg/);
    assert.equal((await j('/api/guest/register', { code: kode, rsvp: 'yes', photo: FOTO })).status, 409);

    const token = new DatabaseSync(path.join(dir, 'event.db')).prepare('SELECT token FROM guests WHERE code=?').get(kode).token;
    assert.equal((await j('/api/gate/check', { token: 'ngawur' }, auth)).data.result, 'invalid');
    assert.equal((await j('/api/gate/check', { token }, auth)).data.result, 'ok');
    assert.equal((await j('/api/gate/check', { token }, auth)).data.result, 'ok');
    const [a, b] = await Promise.all([j('/api/gate/admit', { token }, auth), j('/api/gate/admit', { token }, auth)]);
    assert.deepEqual([a.data.result, b.data.result].sort(), ['ok', 'used']);
    assert.equal((await j('/api/gate/check', { token }, auth)).data.result, 'used');
    assert.equal((await fetch(`${base}/api/gate/photo/${list[0].id}`, { headers: auth })).status, 200);
    assert.equal((await fetch(`${base}/api/gate/photo/${list[0].id}`)).status, 401);

    const tdk = await j('/api/guest/register', { code: list[1].code, rsvp: 'no' });
    assert.equal(tdk.data.qrSvg, undefined);
  } finally { srv.close(); app.close(); }
});
