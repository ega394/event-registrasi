const $ = (id) => document.getElementById(id);
const api = async (u, b) => (await fetch(u, b && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) })).json();
const status = (g) => g.entered_at ? '✅ sudah masuk' : g.rsvp === 'yes' ? '🎟 siap (QR terbit)' : g.rsvp === 'no' ? '— tidak hadir' : '⏳ belum registrasi';

async function events() {
  const l = await api('/api/admin/events');
  $('ev').replaceChildren(...l.map((e) => new Option(`${e.name} (${e.total} tamu)`, e.id)));
  muat();
}
async function muat() {
  const id = $('ev').value; if (!id) return;
  $('csv').href = '/api/admin/export.csv?event_id=' + id;
  const { stat, list } = await api('/api/admin/guests?event_id=' + id);
  $('stat').replaceChildren(...Object.entries({ Total: stat.total, Daftar: stat.terdaftar, Hadir: stat.hadir, Tidak: stat.tidak, Masuk: stat.masuk })
    .map(([k, v]) => { const d = document.createElement('div'); d.innerHTML = '<b></b><span></span>'; d.firstChild.textContent = v; d.lastChild.textContent = k; return d; }));
  $('tb').replaceChildren(...list.map((g) => {
    const tr = document.createElement('tr');
    [`${g.name} (${g.category})`, `${g.code}`, status(g)].forEach((t) => { const td = document.createElement('td'); td.textContent = t; tr.append(td); });
    return tr;
  }));
}
$('ev').onchange = muat;
$('btnEv').onclick = async () => { if (!$('evNama').value.trim()) return; await api('/api/admin/events', { name: $('evNama').value, date: $('evTgl').value }); $('evNama').value = ''; events(); };
$('btnTamu').onclick = async () => { await api('/api/admin/guests', { event_id: $('ev').value, list: $('daftar').value }); $('daftar').value = ''; events(); };
events(); setInterval(muat, 10000);
