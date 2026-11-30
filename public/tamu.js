const $ = (id) => document.getElementById(id);
let kode = '';
let foto = null;
let stream = null;

async function kirim(url, data) {
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
    return { ok: r.ok, status: r.status, data: await r.json() };
  } catch {
    return { ok: false, status: 0, data: { error: 'Tidak ada koneksi internet. Coba lagi.' } };
  }
}
const langkah = (n) => ['l1', 'l2', 'l3'].forEach((id, i) => $(id).classList.toggle('tersembunyi', i !== n - 1));
const pasangJudul = (d) => {
  if (d.event?.name) $('judul').textContent = d.event.name;
  $('subjudul').textContent = d.event?.date || '';
};

function tampilHasil(d) {
  pasangJudul(d);
  langkah(3);
  if (d.rsvp === 'no') {
    $('hasilJudul').textContent = 'Terima kasih atas konfirmasinya 🙏';
    $('hasilCatatan').textContent = 'Anda tercatat tidak dapat hadir. Hubungi panitia bila ada perubahan.';
    return;
  }
  $('hasilJudul').textContent = d.used ? 'QR sudah dipakai masuk' : 'Registrasi berhasil ✅';
  $('namaQr').textContent = d.name;
  $('katQr').textContent = d.category;
  $('hasilNama').classList.remove('tersembunyi');
  $('gambarQr').src = d.qrPng;
  $('kotakQr').classList.remove('tersembunyi');
  $('unduhQr').href = d.qrPng;
  $('unduhQr').classList.toggle('tersembunyi', !!d.used);
  $('hasilCatatan').textContent = d.used
    ? 'QR ini sudah digunakan untuk masuk dan tidak berlaku lagi.'
    : 'Tunjukkan QR ini kepada petugas di gerbang VIP. QR hanya berlaku untuk SATU KALI masuk. Simpan ke galeri atau screenshot. Jika hilang, buka lagi halaman ini dan masukkan kode undangan Anda.';
}

async function cekKode() {
  $('galat1').textContent = '';
  kode = $('kode').value.trim();
  if (!kode) { $('galat1').textContent = 'Kode undangan belum diisi.'; return; }
  $('tombolCek').disabled = true;
  const r = await kirim('/api/guest/lookup', { code: kode });
  $('tombolCek').disabled = false;
  if (!r.ok) { $('galat1').textContent = r.data.error; return; }
  if (r.data.registered) return tampilHasil(r.data);
  pasangJudul(r.data);
  $('nama').textContent = r.data.name;
  $('kategori').textContent = r.data.category;
  langkah(2);
  nyalakanKamera();
}

async function nyalakanKamera() {
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 720 } }, audio: false });
    $('video').srcObject = stream;
  } catch {
    // Kamera ditolak / tidak tersedia: pakai pilihan berkas (di HP langsung membuka kamera).
    $('video').classList.add('tersembunyi');
    $('fileFoto').classList.remove('tersembunyi');
    $('tombolFoto').classList.add('tersembunyi');
  }
}
function matikanKamera() { if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; }

function simpanFoto(sumber, w, h, cermin) {
  const k = $('kanvas');
  const skala = Math.min(1, 640 / Math.max(w, h));
  k.width = Math.round(w * skala);
  k.height = Math.round(h * skala);
  const c = k.getContext('2d');
  if (cermin) { c.translate(k.width, 0); c.scale(-1, 1); }
  c.drawImage(sumber, 0, 0, k.width, k.height);
  foto = k.toDataURL('image/jpeg', 0.85);
  k.classList.remove('tersembunyi');
  $('video').classList.add('tersembunyi');
  $('tombolFoto').textContent = '🔄 Ulangi foto';
}

$('tombolFoto').onclick = () => {
  if (foto) {
    foto = null;
    $('kanvas').classList.add('tersembunyi');
    $('video').classList.remove('tersembunyi');
    $('tombolFoto').textContent = '📸 Ambil foto';
    return;
  }
  const v = $('video');
  if (!v.videoWidth) { $('galat2').textContent = 'Kamera belum siap, tunggu sebentar.'; return; }
  $('galat2').textContent = '';
  simpanFoto(v, v.videoWidth, v.videoHeight, true);
};
$('fileFoto').onchange = (e) => {
  const f = e.target.files[0];
  if (!f) return;
  const img = new Image();
  img.onload = () => simpanFoto(img, img.naturalWidth, img.naturalHeight, false);
  img.src = URL.createObjectURL(f);
};
$('rsvp').onchange = () => $('blokHadir').classList.toggle('tersembunyi', $('rsvp').value === 'no');

async function kirimRegistrasi() {
  $('galat2').textContent = '';
  const rsvp = $('rsvp').value;
  if (rsvp === 'yes') {
    if ($('hp').value.replace(/\D/g, '').length < 9) { $('galat2').textContent = 'Isi nomor HP dengan benar.'; return; }
    if (!foto) { $('galat2').textContent = 'Ambil foto wajah terlebih dahulu.'; return; }
  } else if (!confirm('Yakin tidak bisa hadir? Pilihan ini tidak bisa diubah sendiri.')) return;
  $('tombolKirim').disabled = true;
  $('tombolKirim').textContent = 'Mengirim…';
  const r = await kirim('/api/guest/register', { code: kode, phone: $('hp').value, rsvp, photo: rsvp === 'yes' ? foto : null });
  $('tombolKirim').disabled = false;
  $('tombolKirim').textContent = 'Kirim registrasi';
  if (!r.ok && r.status !== 409) { $('galat2').textContent = r.data.error; return; }
  matikanKamera();
  tampilHasil(r.data);
}

$('tombolCek').onclick = cekKode;
$('kode').onkeydown = (e) => { if (e.key === 'Enter') cekKode(); };
$('tombolKirim').onclick = kirimRegistrasi;

const dariLink = new URLSearchParams(location.search).get('kode');
if (dariLink) { $('kode').value = dariLink; cekKode(); }
