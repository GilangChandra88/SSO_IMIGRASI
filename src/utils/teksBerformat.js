/**
 * Teks berformat sederhana untuk isian panjang (Laporan Kegiatan): disimpan sebagai teks biasa
 * bertanda, bukan HTML, sehingga aman ditampilkan tanpa innerHTML dan batas panjang rules tetap
 * berlaku. Dipakai editor di atas kertas (modul LPJ) dan template PDF.
 *
 * Satu baris = satu paragraf atau satu butir daftar:
 *   - paragraf biasa: `teks`
 *   - butir daftar:   `- teks` (butir), `1. teks` (angka), `a. teks` (huruf); setiap tingkat
 *     bersarang diawali dua spasi tambahan
 *   - paragraf lanjutan butir (penjelasan di bawah butir, sejajar teks butir, tanpa nomor):
 *     baris tanpa penanda yang menjorok dua spasi lebih dalam dari butirnya (`  teks` untuk
 *     butir tingkat 0). Penomoran butir sesudahnya tetap berlanjut.
 * Format satu paragraf (perataan, inden baris pertama) ditulis tepat sebelum isinya, sesudah penanda
 * butir: `::` + kode + spasi, mis. `::t teks` atau `1. ::k teks`. Kode: `k` rata kiri, `t` tengah,
 * `n` rata kanan (tanpa kode = rata kiri-kanan), `0` = baris pertama paragraf tidak menjorok
 * (`::0 teks`, `::k0 teks`). Tanpa awalan itu berlaku format bawaan.
 * Penanda dalam baris (boleh bertumpuk): `**tebal**`, `*miring*`, `__garis bawah__`. Karakter
 * `*`, `_`, dan `\` di dalam teks ditulis dengan `\` di depannya.
 */

/** @typedef {{ teks: string, b?: boolean, i?: boolean, u?: boolean }} Potongan */
/**
 * @typedef {{ jenis: 'p'|'li'|'lanjut', tingkat: number, penanda?: 'butir'|'angka'|'huruf',
 *   rata?: 'kiri'|'tengah'|'kanan', inden?: false, isi: Potongan[] }} Blok
 *   lanjut = paragraf lanjutan butir tingkat `tingkat`; tanpa rata = rata kiri-kanan;
 *   inden false = baris pertama paragraf biasa tidak menjorok
 */

/** Tingkat daftar terdalam (0–4). */
export const TINGKAT_MAKS = 4;

const POLA_BUTIR = /^( *)(?:([-•])|(\d{1,3})[.)]|([a-z])[.)])\s+(.*)$/;

const KODE_RATA = { k: 'kiri', t: 'tengah', n: 'kanan' };
const RATA_KODE = { kiri: 'k', tengah: 't', kanan: 'n' };
const POLA_FORMAT = /^::(?=[ktn0])([ktn]?)(0?) /;

/** Isi baris (sesudah penanda butir) → { rata?, inden?, isi }. */
function uraiIsi(teks) {
  const m = POLA_FORMAT.exec(teks);
  if (!m) return { isi: uraiBaris(teks) };
  const b = { isi: uraiBaris(teks.slice(m[0].length).trim()) };
  if (m[1]) b.rata = KODE_RATA[m[1]];
  if (m[2]) b.inden = false;
  return b;
}

/** Awalan format satu blok (`::k0 `), kosong bila formatnya bawaan. */
function awalanFormat(b) {
  const kode = `${RATA_KODE[b.rata] || ''}${b.jenis === 'p' && b.inden === false ? '0' : ''}`;
  return kode && `::${kode} `;
}

/** true bila baris pertama blok menjorok (paragraf biasa rata kiri / kiri-kanan). */
export const menjorok = (b) =>
  b.jenis === 'p' && b.inden !== false && b.rata !== 'tengah' && b.rata !== 'kanan';

/** Satu baris teks bertanda → potongan dengan format tebal/miring/garis bawah. */
export function uraiBaris(baris) {
  const isi = [];
  const gaya = { b: false, i: false, u: false };
  let teks = '';
  const dorong = () => {
    if (!teks) return;
    const p = { teks };
    if (gaya.b) p.b = true;
    if (gaya.i) p.i = true;
    if (gaya.u) p.u = true;
    isi.push(p);
    teks = '';
  };
  for (let k = 0; k < baris.length; k++) {
    const c = baris[k];
    if (c === '\\' && k + 1 < baris.length) {
      teks += baris[++k];
    } else if (c === '*' && baris[k + 1] === '*') {
      dorong();
      gaya.b = !gaya.b;
      k++;
    } else if (c === '_' && baris[k + 1] === '_') {
      dorong();
      gaya.u = !gaya.u;
      k++;
    } else if (c === '*') {
      dorong();
      gaya.i = !gaya.i;
    } else {
      teks += c;
    }
  }
  dorong();
  return isi;
}

// Penanda daftar yang tertulis sebagai teks biasa ("1. ", "a) ", "- ", juga dengan tab) di awal
// paragraf: isian lama, teks tempelan, atau nomor yang diketik sendiri
const POLA_MANUAL = /^[\s\u00a0]*(?:([-•*])|(\d{1,3})[.)]|([a-z])[.)])[\s\u00a0]+(?=\S)/;
const SELANG = { angka: 'huruf', huruf: 'angka' };

/** Penanda daftar tertulis di awal teks → { penanda, panjang } (panjang = jumlah karakternya), atau null. */
export function penandaManual(teks) {
  const m = POLA_MANUAL.exec(teks || '');
  return m ? { penanda: m[1] ? 'butir' : m[2] ? 'angka' : 'huruf', panjang: m[0].length } : null;
}

/** Buang n karakter pertama dari isi berformat. */
function buangAwal(isi, n) {
  const hasil = [];
  let sisa = n;
  isi.forEach((p) => {
    if (sisa >= p.teks.length) sisa -= p.teks.length;
    else {
      hasil.push(sisa ? { ...p, teks: p.teks.slice(sisa) } : p);
      sisa = 0;
    }
  });
  return hasil;
}

/**
 * Paragraf yang diawali nomor tertulis ("1. …", "a. …", "- …") → butir daftar sungguhan, supaya
 * tidak tampil sebagai paragraf menjorok dengan nomor di dalam teksnya. Tingkat dibaca dari
 * pergantian jenis penanda (1. lalu a. = sub-butir; kembali ke 1. = naik lagi); paragraf tanpa
 * nomor yang diapit dua butir menjadi paragraf lanjutan butir di atasnya. Penanda bernomor
 * disusun berselang menurut tingkat mulai dari `awal`: di bawah judul bernomor (mis. "3. Uraian
 * Kegiatan") `awal` = 'huruf', jadi a. → 1. → a.; di bawah judul berhuruf 1. → a. → 1.
 */
export function rapikanDaftarManual(blok, { awal = 'angka' } = {}) {
  const tanda = blok.map((b) =>
    b.jenis === 'p' ? penandaManual(b.isi.map((p) => p.teks).join('')) : null,
  );
  if (!tanda.some(Boolean)) return blok;
  const hasil = [];
  let tumpuk = []; // jenis penanda tertulis per tingkat pada deret yang sedang berjalan
  blok.forEach((b, k) => {
    const t = tanda[k];
    if (!t) {
      if (b.jenis === 'p' && tumpuk.length && tanda[k + 1]) {
        hasil.push({
          jenis: 'lanjut',
          tingkat: tumpuk.length - 1,
          ...(b.rata && { rata: b.rata }),
          isi: b.isi,
        });
        return;
      }
      if (b.jenis === 'p') tumpuk = [];
      hasil.push(b);
      return;
    }
    let tingkat = tumpuk.indexOf(t.penanda);
    if (tingkat < 0) tingkat = Math.min(tumpuk.length, TINGKAT_MAKS);
    tumpuk = tumpuk.slice(0, tingkat);
    tumpuk[tingkat] = t.penanda;
    const penanda = t.penanda === 'butir' ? 'butir' : tingkat % 2 ? SELANG[awal] : awal;
    hasil.push({
      jenis: 'li',
      tingkat,
      penanda,
      ...(b.rata && { rata: b.rata }),
      isi: buangAwal(b.isi, t.panjang),
    });
  });
  return hasil;
}

/**
 * Teks bertanda → daftar blok (baris kosong dilewati). Nomor yang tertulis sebagai teks biasa
 * dirapikan menjadi daftar (`rapikanDaftarManual`, `awal` = penanda tingkat teratasnya).
 */
export function uraiTeks(teks, { awal } = {}) {
  return rapikanDaftarManual(uraiTeksMentah(teks), { awal });
}

function uraiTeksMentah(teks) {
  return String(teks || '')
    .split('\n')
    .filter((baris) => baris.trim())
    .map((baris) => {
      const m = POLA_BUTIR.exec(baris);
      if (!m) {
        const spasi = /^ */.exec(baris)[0].length;
        return spasi >= 2
          ? {
              jenis: 'lanjut',
              tingkat: Math.min(Math.floor(spasi / 2) - 1, TINGKAT_MAKS),
              ...uraiIsi(baris.trim()),
            }
          : { jenis: 'p', tingkat: 0, ...uraiIsi(baris.trim()) };
      }
      return {
        jenis: 'li',
        tingkat: Math.min(Math.floor(m[1].length / 2), TINGKAT_MAKS),
        penanda: m[2] ? 'butir' : m[3] ? 'angka' : 'huruf',
        ...uraiIsi(m[5].trim()),
      };
    });
}

const lolos = (s) => s.replace(/[\\*_]/g, (c) => `\\${c}`);

// Tulisan yang kebetulan diawali "::" tidak boleh terbaca sebagai awalan format paragraf
const formatAman = (s) => (s.startsWith('::') ? `\\${s}` : s);

// Paragraf yang kebetulan diawali "1. "/"a. "/"- " tidak boleh terbaca sebagai butir daftar
const paragrafAman = (s) => (POLA_BUTIR.test(s) ? `\\${s}` : formatAman(s));

/** Potongan → satu baris teks bertanda (format dibuka/ditutup seperlunya). */
export function tulisBaris(isi) {
  // Hanya format yang berganti yang ditulis (urutan tetap u, b, i). Penanda tidak perlu bersarang
  // karena uraiBaris membacanya sebagai sakelar; menutup lalu membuka ulang justru bisa membuat
  // deret `****` yang terbaca lain.
  let hasil = '';
  const aktif = { b: false, i: false, u: false };
  const ubah = (g, mau) => {
    if (aktif[g] === mau) return;
    aktif[g] = mau;
    hasil += g === 'b' ? '**' : g === 'u' ? '__' : '*';
  };
  (isi || []).forEach((p) => {
    if (!p.teks) return;
    ubah('u', !!p.u);
    ubah('b', !!p.b);
    ubah('i', !!p.i);
    hasil += lolos(p.teks);
  });
  ubah('i', false);
  ubah('b', false);
  ubah('u', false);
  return hasil;
}

const HURUF = 'abcdefghijklmnopqrstuvwxyz';

/**
 * Nomor tiap butir daftar (angka/huruf berurutan per tingkat). Paragraf biasa memutus urutan;
 * paragraf lanjutan tidak (butir sesudahnya tetap c., d., …), kecuali lanjutan tingkat yang
 * lebih dangkal, yang menutup daftar di bawahnya.
 */
export function nomorButir(blok) {
  const hitung = [];
  return blok.map((b) => {
    if (b.jenis === 'lanjut') {
      hitung.length = Math.min(hitung.length, b.tingkat + 1);
      return '';
    }
    if (b.jenis !== 'li') {
      hitung.length = 0;
      return '';
    }
    hitung.length = b.tingkat + 1;
    hitung[b.tingkat] = (hitung[b.tingkat] || 0) + 1;
    const n = hitung[b.tingkat];
    if (b.penanda === 'angka') return `${n}.`;
    if (b.penanda === 'huruf') return `${HURUF[(n - 1) % 26]}.`;
    return '•';
  });
}

/** Daftar blok → teks bertanda. */
export function tulisTeks(blok) {
  // Blok kosong (mis. butir yang baru dibuat) tidak disimpan dan tidak ikut dinomori
  const isi = blok
    .map((b) => ({ b, teks: tulisBaris(b.isi).trim() }))
    .filter((x) => x.b.isi.some((p) => p.teks.trim()));
  const nomor = nomorButir(isi.map((x) => x.b));
  return isi
    .map(({ b, teks }, k) => {
      const f = awalanFormat(b);
      if (b.jenis === 'lanjut') return `${'  '.repeat(b.tingkat + 1)}${f}${paragrafAman(teks)}`;
      if (b.jenis !== 'li') return `${f}${paragrafAman(teks)}`;
      const tanda = b.penanda === 'butir' ? '-' : nomor[k];
      return `${'  '.repeat(b.tingkat)}${tanda} ${f}${formatAman(teks)}`;
    })
    .join('\n');
}

/** true bila teks bertanda tidak berisi tulisan apa pun. */
export const teksKosong = (teks) => uraiTeks(teks).every((b) => b.isi.every((p) => !p.teks.trim()));

/**
 * Teks biasa (isian lama tanpa penanda) → teks bertanda: karakter penanda diloloskan, dan
 * `daftar` (mis. 'angka') menjadikan setiap baris butir daftar bila lebih dari satu baris.
 */
export function dariTeksBiasa(teks, { daftar } = {}) {
  const baris = String(teks || '')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
  if (daftar && baris.length > 1) {
    return tulisTeks(
      baris.map((s) => ({
        jenis: 'li',
        tingkat: 0,
        penanda: daftar,
        isi: [{ teks: s.replace(/^(\d+[.)]|[-•*])\s*/, '') }],
      })),
    );
  }
  return baris.map((s) => paragrafAman(lolos(s))).join('\n');
}
