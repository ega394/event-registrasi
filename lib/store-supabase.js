// Penyimpanan data di Supabase (database + tempat foto).
import { createClient } from '@supabase/supabase-js';

export const BUCKET = 'foto-tamu';
const KOLOM_DAFTAR = 'id,name,category,code,phone,rsvp,registered_at,entered_at,entered_by,photo_file';

export function storeSupabase({ url, key, fetch } = {}) {
  if (!url || !key) {
    const kurang = async () => { throw new Error('SUPABASE_URL / SUPABASE_SERVICE_KEY belum diatur di Vercel.'); };
    return new Proxy({}, {
      get: (_t, nama) => nama === 'cekKoneksi'
        ? async () => ({ SUPABASE_URL: !!url, SUPABASE_SERVICE_KEY: !!key, database: 'belum diatur', storage: 'belum diatur' })
        : kurang,
    });
  }
  const sb = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    ...(fetch ? { global: { fetch } } : {}),
  });
  const ok = ({ data, error }) => {
    if (error) { const e = new Error(error.message); e.code = error.code; throw e; }
    return data;
  };

  return {
    async cekKoneksi() {
      const db = await sb.from('guests').select('id', { head: true, count: 'exact' });
      const st = await sb.storage.from(BUCKET).list('', { limit: 1 });
      return {
        SUPABASE_URL: true,
        SUPABASE_SERVICE_KEY: true,
        database: db.error ? `galat: ${db.error.message || db.status} (sudahkan menjalankan supabase/schema.sql?)` : 'ok',
        storage: st.error ? `galat: ${st.error.message} (bucket "${BUCKET}" belum ada?)` : 'ok',
      };
    },

    async acara(id) {
      if (!id) return null;
      return ok(await sb.from('events').select('id,name,date').eq('id', id).maybeSingle());
    },
    async daftarAcara() {
      const d = ok(await sb.from('events').select('id,name,date,guests(count)').order('id', { ascending: false }));
      return d.map((e) => ({ id: e.id, name: e.name, date: e.date, total: e.guests?.[0]?.count ?? 0 }));
    },
    async buatAcara(name, date) {
      return ok(await sb.from('events').insert({ name, date }).select('id').single()).id;
    },

    async tamuByKode(code) {
      return ok(await sb.from('guests').select('*').eq('code', code).maybeSingle());
    },
    async tamuByToken(token) {
      return ok(await sb.from('guests').select('*').eq('token', token).maybeSingle());
    },
    async tambahTamu(rows) {
      for (let i = 0; i < rows.length; i += 500) ok(await sb.from('guests').insert(rows.slice(i, i + 500)));
    },
    async daftarTamu(eventId) {
      const semua = [];
      for (let dari = 0; ; dari += 1000) {
        const d = ok(await sb.from('guests').select(KOLOM_DAFTAR).eq('event_id', eventId).order('id').range(dari, dari + 999));
        semua.push(...d);
        if (d.length < 1000) break;
      }
      return semua.map(({ photo_file, ...g }) => ({ ...g, has_photo: !!photo_file }));
    },

    // Atomik: hanya berhasil bila belum pernah registrasi.
    async registrasi(id, data) {
      const d = ok(await sb.from('guests').update(data).eq('id', id).is('registered_at', null).select());
      return d[0] || null;
    },
    // Atomik: hanya berhasil bila QR belum pernah dipakai masuk.
    async masuk(id, pos, waktu) {
      const d = ok(await sb.from('guests').update({ entered_at: waktu, entered_by: pos }).eq('id', id).is('entered_at', null).select('id'));
      return d.length === 1;
    },
    async reset(id) {
      const g = ok(await sb.from('guests').select('photo_file').eq('id', id).maybeSingle());
      if (!g) return null;
      ok(await sb.from('guests').update({
        phone: null, rsvp: null, photo_file: null, token: null, registered_at: null, entered_at: null, entered_by: null,
      }).eq('id', id));
      return g.photo_file;
    },
    async hapus(id) {
      const d = ok(await sb.from('guests').delete().eq('id', id).select('photo_file'));
      return d[0]?.photo_file ?? null;
    },

    async simpanFoto(file, buf) {
      ok(await sb.storage.from(BUCKET).upload(file, buf, { contentType: 'image/jpeg', upsert: false }));
    },
    async hapusFoto(file) {
      await sb.storage.from(BUCKET).remove([file]);
    },
    async urlFoto(file) {
      return ok(await sb.storage.from(BUCKET).createSignedUrl(file, 300)).signedUrl; // berlaku 5 menit
    },
  };
}
