const $ = (id) => document.getElementById(id);
let kode = '', foto = null, stream = null;
const post = async (url, body) => {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { ok: r.ok, status: r.status, data: await r.json() };
};
const tampil = (n) => ['langkah1', 'langkah2', 'langkah3'].forEach((s, i) => $(s).classList.toggle('hidden', i !== n - 1));

function hasil(d) {
  tampil(3);
  $('judul').textContent = d.event?.name || 'Registrasi';
  $('sub').textContent = d.event?.date || '';
  if (d.rsvp === 'no') { $('hasilJudul').textContent = 'Terima kasih atas konfirmasinya.'; $('hasilCatatan').textContent = 'Anda tercatat tidak hadir.'; return; }
  $('hasilJudul').textContent = `QR masuk VIP — ${d.name}`;
  $('qrBox').innerHTML = d.qrSvg; // SVG dibuat server dari token, bukan input pengguna
  $('hasilCatatan').textContent = d.used ? 'QR ini SUDAH DIPAKAI untuk masuk.' : 'Tunjukkan QR ini di gerbang VIP. QR hanya berlaku sekali masuk. Simpan/screenshot halaman ini; buka lagi dengan kode undangan bila perlu.';
}

async function cek() {
  $('err1').textContent = '';
  kode = $('kode').value.trim();
  const r = await post('/api/guest/lookup', { code: kode });
  if (!r.ok) { $('err1').textContent = r.data.error; return; }
  if (r.data.registered) return hasil(r.data);
  $('judul').textContent = r.data.event?.name || 'Registrasi';
  $('sub').textContent = r.data.event?.date || '';
  $('nama').textContent = r.data.name;
  tampil(2); mulaiKamera();
}

async function mulaiKamera() {
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 640 } });
    $('vid').srcObject = stream;
  } catch { $('vid').classList.add('hidden'); $('fileFoto').classList.remove('hidden'); $('btnAmbil').classList.add('hidden'); }
}

function simpanKanvas(src, w, h) {
  const c = $('cv'), k = Math.min(1, 640 / w);
  c.width = w * k; c.height = h * k;
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  foto = c.toDataURL('image/jpeg', 0.8);
  c.classList.remove('hidden'); $('vid').classList.add('hidden');
  $('btnAmbil').textContent = 'Ulangi foto';
}
$('btnAmbil').onclick = () => {
  if (foto) { foto = null; $('cv').classList.add('hidden'); $('vid').classList.remove('hidden'); $('btnAmbil').textContent = 'Ambil foto'; return; }
  const v = $('vid'); if (!v.videoWidth) return;
  simpanKanvas(v, v.videoWidth, v.videoHeight);
};
$('fileFoto').onchange = (e) => {
  const f = e.target.files[0]; if (!f) return;
  const img = new Image(); img.onload = () => simpanKanvas(img, img.width, img.height); img.src = URL.createObjectURL(f);
};
$('rsvp').onchange = () => $('blokFoto').classList.toggle('hidden', $('rsvp').value === 'no');

async function daftar() {
  $('err2').textContent = '';
  const rsvp = $('rsvp').value;
  if (rsvp === 'yes' && !foto) { $('err2').textContent = 'Ambil foto wajah dulu.'; return; }
  $('btnDaftar').disabled = true;
  const r = await post('/api/guest/register', { code: kode, phone: $('hp').value, rsvp, photo: rsvp === 'yes' ? foto : null });
  $('btnDaftar').disabled = false;
  if (!r.ok && r.status !== 409) { $('err2').textContent = r.data.error; return; }
  if (stream) stream.getTracks().forEach((t) => t.stop());
  hasil(r.data);
}
$('btnCek').onclick = cek; $('btnDaftar').onclick = daftar;
const q = new URLSearchParams(location.search).get('kode');
if (q) { $('kode').value = q; cek(); }
