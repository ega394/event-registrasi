// Dipakai halaman admin & gerbang: login dengan kata sandi, lalu memanggil server.
const KUNCI_SESI = 'kunci-staf';
const Staf = {
  kunci: (() => { try { return sessionStorage.getItem(KUNCI_SESI) || ''; } catch { return ''; } })(),
  async api(url, data) {
    let r;
    try {
      r = await fetch(url, {
        method: data === undefined ? 'GET' : 'POST',
        headers: { 'Content-Type': 'application/json', 'x-kunci': Staf.kunci },
        body: data === undefined ? undefined : JSON.stringify(data),
      });
    } catch {
      throw new Error('Tidak ada koneksi internet.');
    }
    if (r.status === 401) {
      if (url !== '/api/login') Staf.keluar();
      throw new Error('Kata sandi salah.');
    }
    const isi = (r.headers.get('content-type') || '').includes('json') ? await r.json() : await r.text();
    if (!r.ok) throw new Error(isi.error || 'Gagal');
    return isi;
  },
  keluar() { try { sessionStorage.removeItem(KUNCI_SESI); } catch { /* abaikan */ } location.reload(); },
  // Tampilkan layar login sampai sandi benar, lalu jalankan mulai().
  async login(peranBoleh, mulai) {
    const layar = document.getElementById('layarLogin');
    const isi = document.getElementById('isiHalaman');
    const coba = async () => {
      try {
        const r = await Staf.api('/api/login', {});
        if (!peranBoleh.includes(r.peran)) throw new Error('Sandi ini tidak punya akses ke halaman ini.');
        layar.classList.add('tersembunyi');
        isi.classList.remove('tersembunyi');
        mulai(r.peran);
        return true;
      } catch (e) {
        return e.message;
      }
    };
    if (Staf.kunci && (await coba()) === true) return;
    layar.classList.remove('tersembunyi');
    const form = document.getElementById('formLogin');
    form.onsubmit = async (e) => {
      e.preventDefault();
      Staf.kunci = document.getElementById('sandi').value;
      const hasil = await coba();
      if (hasil === true) { try { sessionStorage.setItem(KUNCI_SESI, Staf.kunci); } catch { /* abaikan */ } }
      else document.getElementById('galatLogin').textContent = hasil;
    };
  },
};
