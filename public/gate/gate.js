const $ = (id) => document.getElementById(id);
let jeda = false, tokenAktif = null;
const post = async (u, b) => (await fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) })).json();
const jam = (iso) => new Date(iso).toLocaleTimeString('id-ID');

function kartu(kelas, judul, baris, foto, tombol) {
  const h = $('hasil'); h.replaceChildren();
  const d = document.createElement('div'); d.className = 'hasil ' + kelas;
  const t = document.createElement('h2'); t.textContent = judul; d.append(t);
  baris.forEach((b) => { const p = document.createElement('p'); p.textContent = b; d.append(p); });
  if (foto) { const i = document.createElement('img'); i.src = foto; i.className = 'foto'; d.append(i); }
  tombol.forEach(([teks, kls, fn]) => { const b = document.createElement('button'); b.textContent = teks; b.className = kls; b.onclick = fn; d.append(b); });
  h.append(d);
}
const lanjut = () => { $('hasil').replaceChildren(); jeda = false; tokenAktif = null; };

async function periksa(token) {
  jeda = true; tokenAktif = token;
  const r = await post('/api/gate/check', { token });
  if (r.result === 'invalid') return kartu('merah', 'QR TIDAK VALID', ['Tidak dikenal sistem.'], null, [['Scan berikutnya', 'sek', lanjut]]);
  if (r.result === 'used') return kartu('merah', 'SUDAH DIPAKAI — TOLAK', [r.guest.name, 'Sudah masuk pukul ' + jam(r.entered_at)], null, [['Scan berikutnya', 'sek', lanjut]]);
  kartu('ok', 'QR VALID', [r.guest.name, r.guest.category, 'Cocokkan wajah dengan foto di bawah.'],
    '/api/gate/photo/' + r.guest.id,
    [['✔ Wajah cocok — IZINKAN MASUK', 'ok', admit], ['✖ Wajah tidak cocok — tolak', 'bahaya', lanjut]]);
}
async function admit() {
  const r = await post('/api/gate/admit', { token: tokenAktif, gate: 'gerbang-vip' });
  if (r.result === 'ok') kartu('ok', 'SILAKAN MASUK', [r.guest.name], null, [['Scan berikutnya', 'sek', lanjut]]);
  else kartu('merah', 'SUDAH DIPAKAI — TOLAK', [r.guest?.name || '', 'QR baru saja dipakai' + (r.entered_at ? ' pukul ' + jam(r.entered_at) : '')], null, [['Scan berikutnya', 'sek', lanjut]]);
}
$('btnManual').onclick = () => { const v = $('manual').value.trim(); if (v) periksa(v); };

(async () => {
  try {
    const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    const v = $('vid'); v.srcObject = s;
    const c = $('cv'), x = c.getContext('2d', { willReadFrequently: true });
    const loop = () => {
      if (!jeda && v.videoWidth) {
        c.width = v.videoWidth; c.height = v.videoHeight; x.drawImage(v, 0, 0);
        const q = jsQR(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
        if (q?.data) periksa(q.data);
      }
      setTimeout(loop, 150);
    };
    loop();
  } catch { $('status').textContent = 'Kamera tidak bisa dibuka. Gunakan scan manual.'; }
})();
