const $ = (id) => document.getElementById(id);
let sibuk = false;          // true = sedang menampilkan hasil, kamera berhenti membaca
let terakhir = null;        // { token } atau { code } yang sedang diperiksa

try { $('namaPos').value = localStorage.getItem('nama-pos') || ''; } catch { /* abaikan */ }
$('namaPos').onchange = () => { try { localStorage.setItem('nama-pos', $('namaPos').value); } catch { /* abaikan */ } };
const namaPos = () => $('namaPos').value.trim() || 'Gerbang VIP';
const jam = (iso) => new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

// Bunyi & getar sebagai tanda: nada tinggi = boleh, nada rendah panjang = tolak.
function tanda(ok) {
  try {
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    const o = ac.createOscillator(); const g = ac.createGain();
    o.frequency.value = ok ? 880 : 220; o.connect(g); g.connect(ac.destination);
    g.gain.value = 0.2; o.start(); o.stop(ac.currentTime + (ok ? 0.15 : 0.6));
  } catch { /* abaikan */ }
  if (navigator.vibrate) navigator.vibrate(ok ? 80 : [250, 100, 250]);
}

function kartu(jenis, judul, baris, foto, tombolList) {
  const d = document.createElement('div');
  d.className = 'hasil ' + jenis;
  const h = document.createElement('h2'); h.textContent = judul; d.append(h);
  baris.forEach(([teks, kelas]) => { const p = document.createElement('div'); p.textContent = teks; if (kelas) p.className = kelas; d.append(p); });
  if (foto) { const i = document.createElement('img'); i.src = foto; i.alt = 'Foto wajah terdaftar'; d.append(i); }
  tombolList.forEach(([teks, kelas, fn]) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = teks; b.className = kelas; b.onclick = fn; d.append(b);
  });
  $('hasil').replaceChildren(d);
  $('kotakKamera').classList.add('tersembunyi');
  d.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function berikutnya() {
  $('hasil').replaceChildren();
  $('kotakKamera').classList.remove('tersembunyi');
  terakhir = null;
  setTimeout(() => { sibuk = false; }, 600);
}
const tombolLanjut = ['Scan berikutnya ▶', 'kedua', berikutnya];

function tolak(judul, baris) { tanda(false); kartu('tolak', judul, baris, null, [tombolLanjut]); }

async function periksa(cari) {
  sibuk = true; terakhir = cari;
  let r;
  try { r = await Staf.api('/api/gate/check', cari); }
  catch (e) { return tolak('GAGAL MEMERIKSA', [[e.message], ['Coba scan ulang.']]); }
  if (r.result === 'invalid') return tolak('⛔ QR TIDAK VALID', [['QR tidak dikenal / tamu belum registrasi hadir.'], ['JANGAN izinkan masuk.']]);
  if (r.result === 'used') {
    return tolak('⛔ SUDAH DIPAKAI', [[r.guest.name, 'nama'], [`QR ini sudah masuk pukul ${jam(r.entered_at)}${r.entered_by ? ' di ' + r.entered_by : ''}.`], ['JANGAN izinkan masuk.']]);
  }
  tanda(true);
  kartu('ok', 'QR VALID — COCOKKAN WAJAH', [[r.guest.name, 'nama'], [r.guest.category, 'label-kat'], [r.guest.event, 'redup']],
    r.photo || null,
    [['✔ Wajah COCOK — Izinkan masuk', 'hijau', izinkan], ['✖ Wajah TIDAK cocok — Tolak', 'merah', () => tolak('DITOLAK PETUGAS', [['Wajah tidak cocok dengan foto.'], ['QR tetap belum terpakai.']])]]);
}

async function izinkan() {
  document.querySelectorAll('#hasil button').forEach((b) => { b.disabled = true; });
  let r;
  try { r = await Staf.api('/api/gate/admit', { ...terakhir, gate: namaPos() }); }
  catch (e) { return tolak('GAGAL MENYIMPAN', [[e.message], ['Ulangi scan. Jangan izinkan sebelum berhasil.']]); }
  if (r.result === 'ok') {
    tanda(true);
    return kartu('ok', '✅ SILAKAN MASUK', [[r.guest.name, 'nama'], [r.guest.category, 'label-kat']], null, [tombolLanjut]);
  }
  tolak('⛔ SUDAH DIPAKAI', [[r.guest?.name || '', 'nama'], [`QR baru saja dipakai${r.entered_at ? ' pukul ' + jam(r.entered_at) : ''}${r.entered_by ? ' di ' + r.entered_by : ''}.`]]);
}

$('tombolManual').onclick = () => {
  const v = $('isiManual').value.trim();
  if (!v) return;
  $('isiManual').value = '';
  periksa({ code: v });
};
$('tombolKeluar').onclick = () => Staf.keluar();

async function nyalakanKamera() {
  const v = $('video');
  const k = $('kanvas');
  const ctx = k.getContext('2d', { willReadFrequently: true });
  try {
    v.srcObject = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false });
    $('statusKamera').textContent = 'Arahkan kamera ke QR tamu.';
  } catch {
    $('statusKamera').textContent = '⚠️ Kamera tidak bisa dibuka. Izinkan akses kamera di browser, atau gunakan periksa manual di bawah.';
    return;
  }
  const baca = () => {
    if (!sibuk && v.videoWidth) {
      const s = Math.min(1, 800 / v.videoWidth);
      k.width = Math.round(v.videoWidth * s); k.height = Math.round(v.videoHeight * s);
      ctx.drawImage(v, 0, 0, k.width, k.height);
      const qr = jsQR(ctx.getImageData(0, 0, k.width, k.height).data, k.width, k.height, { inversionAttempts: 'dontInvert' });
      if (qr && qr.data) periksa({ token: qr.data });
    }
    setTimeout(baca, 120);
  };
  baca();
}

Staf.login(['admin', 'gate'], nyalakanKamera);
