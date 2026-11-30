const $ = (id) => document.getElementById(id);
let semuaTamu = [];
let acaraAktif = null;
const asal = location.origin;

const statusTamu = (g) =>
  g.entered_at ? '✅ Sudah masuk ' + new Date(g.entered_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
  : g.rsvp === 'yes' ? '🎟️ Hadir — QR terbit'
  : g.rsvp === 'no' ? '➖ Tidak hadir'
  : '⏳ Belum registrasi';

const linkTamu = (g) => `${asal}/?kode=${g.code}`;
const pesanUndangan = (g) =>
  `Yth. ${g.name},\n\nAnda diundang ke *${acaraAktif?.name || 'acara kami'}*` +
  (acaraAktif?.date ? `\n${acaraAktif.date}` : '') +
  `\n\nMohon registrasi & konfirmasi kehadiran melalui tautan berikut:\n${linkTamu(g)}\n\nKode undangan: *${g.code}*\n\n` +
  `Setelah registrasi (termasuk foto wajah), QR masuk VIP akan muncul. QR hanya berlaku untuk satu kali masuk.`;

function tombol(teks, fn, kelas = 'kedua') {
  const b = document.createElement('button');
  b.type = 'button'; b.className = `kecil ${kelas}`; b.textContent = teks; b.onclick = fn;
  return b;
}

async function muatAcara(pilihId) {
  const daftar = await Staf.api('/api/admin/events');
  const sel = $('pilihEvent');
  sel.replaceChildren(...daftar.map((e) => {
    const o = new Option(`${e.name} — ${e.total} tamu`, e.id);
    o.dataset.nama = e.name; o.dataset.tanggal = e.date || '';
    return o;
  }));
  if (!daftar.length) sel.replaceChildren(new Option('Belum ada event — buat dulu di bawah', ''));
  if (pilihId) sel.value = pilihId;
  else { try { const s = localStorage.getItem('event-terakhir'); if (s && daftar.some((e) => String(e.id) === s)) sel.value = s; } catch { /* abaikan */ } }
  if (!daftar.length) document.querySelector('details').open = true;
  await muatTamu();
}

async function muatTamu() {
  const o = $('pilihEvent').selectedOptions[0];
  if (!o || !o.value) { acaraAktif = null; semuaTamu = []; gambar(); return; }
  acaraAktif = { id: o.value, name: o.dataset.nama, date: o.dataset.tanggal };
  try { localStorage.setItem('event-terakhir', o.value); } catch { /* abaikan */ }
  const { stat, list } = await Staf.api('/api/admin/guests?event_id=' + o.value);
  semuaTamu = list;
  $('statistik').replaceChildren(...[
    ['Diundang', stat.total], ['Registrasi', stat.terdaftar], ['Hadir', stat.hadir], ['Tidak hadir', stat.tidak], ['Sudah masuk', stat.masuk],
  ].map(([k, v]) => { const d = document.createElement('div'); const b = document.createElement('b'); b.textContent = v; d.append(b, k); return d; }));
  gambar();
}

function gambar() {
  const q = $('cari').value.trim().toLowerCase();
  const tampil = semuaTamu.filter((g) => !q || g.name.toLowerCase().includes(q) || g.code.toLowerCase().includes(q));
  $('isiTabel').replaceChildren(...tampil.slice(0, 500).map((g) => {
    const tr = document.createElement('tr');
    const tdNama = document.createElement('td');
    tdNama.textContent = g.name + ' ';
    const kat = document.createElement('span'); kat.className = 'label-kat'; kat.textContent = g.category;
    tdNama.append(kat);
    if (g.phone) { const hp = document.createElement('div'); hp.className = 'redup'; hp.textContent = g.phone; tdNama.append(hp); }
    const tdKode = document.createElement('td'); const c = document.createElement('code'); c.textContent = g.code; tdKode.append(c);
    const tdStatus = document.createElement('td'); tdStatus.textContent = statusTamu(g);
    const tdAksi = document.createElement('td');
    tdAksi.append(
      tombol('📲 WA', () => window.open('https://wa.me/?text=' + encodeURIComponent(pesanUndangan(g)), '_blank')),
      tombol('🔗 Salin', async () => {
        try { await navigator.clipboard.writeText(pesanUndangan(g)); alert('Pesan undangan disalin. Tempel di WhatsApp/SMS.'); }
        catch { prompt('Salin pesan ini:', pesanUndangan(g)); }
      }),
    );
    if (g.registered_at) tdAksi.append(tombol('↺ Reset', () => aksi(g, 'reset')));
    tdAksi.append(tombol('🗑', () => aksi(g, 'hapus'), 'merah'));
    tr.append(tdNama, tdKode, tdStatus, tdAksi);
    return tr;
  }));
  if (tampil.length > 500) {
    const tr = document.createElement('tr'); const td = document.createElement('td'); td.colSpan = 4;
    td.className = 'redup'; td.textContent = `Menampilkan 500 dari ${tampil.length}. Gunakan kotak cari.`; tr.append(td);
    $('isiTabel').append(tr);
  }
}

async function aksi(g, jenis) {
  const tanya = jenis === 'reset'
    ? `Reset registrasi "${g.name}"?\nFoto & QR lama dihapus${g.entered_at ? ', status SUDAH MASUK juga dihapus' : ''}. Tamu bisa registrasi ulang dengan kode yang sama.`
    : `Hapus tamu "${g.name}" beserta fotonya? Kode undangannya tidak bisa dipakai lagi.`;
  if (!confirm(tanya)) return;
  try { await Staf.api('/api/admin/guest-action', { id: g.id, action: jenis }); await muatTamu(); }
  catch (e) { alert(e.message); }
}

$('pilihEvent').onchange = () => muatTamu().catch((e) => alert(e.message));
$('cari').oninput = gambar;
$('tombolKeluar').onclick = () => Staf.keluar();

$('tombolBuatEvent').onclick = async () => {
  const name = $('namaEvent').value.trim();
  if (!name) { alert('Nama event wajib diisi.'); return; }
  try {
    const { id } = await Staf.api('/api/admin/events', { name, date: $('tanggalEvent').value });
    $('namaEvent').value = ''; $('tanggalEvent').value = '';
    document.querySelector('details').open = false;
    await muatAcara(id);
  } catch (e) { alert(e.message); }
};

$('tombolTambah').onclick = async () => {
  $('galatTambah').textContent = '';
  if (!acaraAktif) { $('galatTambah').textContent = 'Buat atau pilih event terlebih dahulu.'; return; }
  const list = $('daftarNama').value.replace(/\t/g, ', ');
  if (!list.trim()) { $('galatTambah').textContent = 'Daftar nama masih kosong.'; return; }
  $('tombolTambah').disabled = true;
  try {
    const { added } = await Staf.api('/api/admin/guests', { event_id: acaraAktif.id, list });
    $('daftarNama').value = '';
    await muatAcara(acaraAktif.id);
    alert(`${added} tamu ditambahkan dan sudah punya kode undangan.`);
  } catch (e) { $('galatTambah').textContent = e.message; }
  $('tombolTambah').disabled = false;
};

$('tombolCsv').onclick = async () => {
  if (!acaraAktif) return;
  try {
    const csv = await Staf.api(`/api/admin/export?event_id=${acaraAktif.id}&base=${encodeURIComponent(asal)}`);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = `tamu-${acaraAktif.name.replace(/[^\w-]+/g, '_')}.csv`;
    a.click();
  } catch (e) { alert(e.message); }
};

Staf.login(['admin'], () => {
  $('linkUtama').textContent = asal + '/';
  muatAcara().catch((e) => alert(e.message));
  setInterval(() => { if (!document.hidden && acaraAktif) muatTamu().catch(() => {}); }, 15000);
});
