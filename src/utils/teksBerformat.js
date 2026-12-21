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
 * Penanda dalam baris (boleh bertumpuk): `**tebal**`, `*miring*`, `__garis bawah__`. Karakter
 * `*`, `_`, dan `\` di dalam teks ditulis dengan `\` di depannya.
 */

/** @typedef {{ teks: string, b?: boolean, i?: boolean, u?: boolean }} Potongan */
/**
 * @typedef {{ jenis: 'p'|'li'|'lanjut', tingkat: number, penanda?: 'butir'|'angka'|'huruf',
 *   isi: Potongan[] }} Blok  lanjut = paragraf lanjutan butir tingkat `tingkat`
 */

/** Tingkat daftar terdalam (0–4). */
export const TINGKAT_MAKS = 4;

const POLA_BUTIR = /^( *)(?:([-•])|(\d{1,3})[.)]|([a-z])[.)])\s+(.*)$/;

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

/** Teks bertanda → daftar blok (baris kosong dilewati). */
export function uraiTeks(teks) {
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
              isi: uraiBaris(baris.trim()),
            }
          : { jenis: 'p', tingkat: 0, isi: uraiBaris(baris.trim()) };
      }
      return {
        jenis: 'li',
        tingkat: Math.min(Math.floor(m[1].length / 2), TINGKAT_MAKS),
        penanda: m[2] ? 'butir' : m[3] ? 'angka' : 'huruf',
        isi: uraiBaris(m[5].trim()),
      };
    });
}

const lolos = (s) => s.replace(/[\\*_]/g, (c) => `\\${c}`);

// Paragraf yang kebetulan diawali "1. "/"a. "/"- " tidak boleh terbaca sebagai butir daftar
const paragrafAman = (s) => (POLA_BUTIR.test(s) ? `\\${s}` : s);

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
      if (b.jenis === 'lanjut') return `${'  '.repeat(b.tingkat + 1)}${paragrafAman(teks)}`;
      if (b.jenis !== 'li') return paragrafAman(teks);
      return `${'  '.repeat(b.tingkat)}${b.penanda === 'butir' ? '-' : nomor[k]} ${teks}`;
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
