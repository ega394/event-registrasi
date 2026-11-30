// Penyimpanan sementara di memori, untuk uji coba di komputer sendiri.
// Semua data HILANG saat program dimatikan. Jangan dipakai untuk event sungguhan.
export function storeMemori() {
  const events = [];
  const guests = [];
  const foto = new Map();
  let eid = 0, gid = 0;
  const salin = (g) => (g ? { ...g } : null);
  const cari = (id) => guests.find((g) => g.id === id);

  return {
    async cekKoneksi() {
      return { SUPABASE_URL: false, SUPABASE_SERVICE_KEY: false, database: 'ok', storage: 'ok', mode: 'UJI COBA (data di memori)' };
    },
    async acara(id) { return salin(events.find((e) => e.id === id)); },
    async daftarAcara() {
      return [...events].reverse().map((e) => ({ ...e, total: guests.filter((g) => g.event_id === e.id).length }));
    },
    async buatAcara(name, date) { events.push({ id: ++eid, name, date }); return eid; },
    async tamuByKode(code) { return salin(guests.find((g) => g.code === code)); },
    async tamuByToken(token) { return salin(guests.find((g) => g.token && g.token === token)); },
    async tambahTamu(rows) {
      const ada = new Set(guests.map((g) => g.code));
      if (rows.some((r) => ada.has(r.code) || rows.filter((x) => x.code === r.code).length > 1)) {
        const e = new Error('kode kembar'); e.code = '23505'; throw e;
      }
      for (const r of rows) guests.push({ id: ++gid, phone: null, rsvp: null, photo_file: null, token: null, registered_at: null, entered_at: null, entered_by: null, ...r });
    },
    async daftarTamu(eventId) {
      return guests.filter((g) => g.event_id === eventId).map(({ photo_file, token, ...g }) => ({ ...g, has_photo: !!photo_file }));
    },
    async registrasi(id, data) {
      const g = cari(id);
      if (!g || g.registered_at) return null;
      Object.assign(g, data);
      return salin(g);
    },
    async masuk(id, pos, waktu) {
      const g = cari(id);
      if (!g || g.entered_at) return false;
      g.entered_at = waktu; g.entered_by = pos;
      return true;
    },
    async reset(id) {
      const g = cari(id);
      if (!g) return null;
      const f = g.photo_file;
      Object.assign(g, { phone: null, rsvp: null, photo_file: null, token: null, registered_at: null, entered_at: null, entered_by: null });
      return f;
    },
    async hapus(id) {
      const i = guests.findIndex((g) => g.id === id);
      return i < 0 ? null : guests.splice(i, 1)[0].photo_file;
    },
    async simpanFoto(file, buf) { foto.set(file, buf); },
    async hapusFoto(file) { foto.delete(file); },
    async urlFoto(file) { return foto.has(file) ? `data:image/jpeg;base64,${foto.get(file).toString('base64')}` : null; },
    _foto: foto,
  };
}
