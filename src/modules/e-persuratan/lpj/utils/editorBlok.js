/**
 * Operasi struktur editor Laporan Kegiatan pada daftar blok (`@/utils/teksBerformat`), tanpa
 * DOM: Enter, Backspace/Delete di tepi baris, daftar butir/angka/huruf, tingkat, dan tempel.
 * Perilakunya meniru pengolah kata:
 * - Enter di butir → butir baru; Enter di butir kosong → naik satu tingkat / keluar dari daftar.
 * - Shift+Enter di butir → paragraf lanjutan (penjelasan di bawah butir, sejajar teksnya,
 *   penomoran tetap berlanjut). Enter di paragraf lanjutan → butir berikutnya.
 * - Backspace di awal butir → nomornya dilepas (jadi paragraf lanjutan), berikutnya menyambung
 *   ke baris di atasnya.
 * - Tombol daftar pada butir berjenis sama → nomor dimatikan; pada jenis lain → seluruh daftar
 *   setingkat ikut berganti jenis, supaya penomorannya seragam.
 * Posisi kursor = { blok, offset } (offset = jumlah karakter dari awal blok).
 */
import { TINGKAT_MAKS } from '@/utils/teksBerformat';

const panjang = (b) => b.isi.reduce((n, p) => n + p.teks.length, 0);
const kosong = (b) => !b.isi.some((p) => p.teks.trim());
const salin = (b) => ({ ...b, isi: b.isi.map((p) => ({ ...p })) });
const sejenis = (a, b) => !!a.b === !!b.b && !!a.i === !!b.i && !!a.u === !!b.u;

/** Jenis daftar anak bawaan saat butir diturunkan satu tingkat. */
const ANAK = { angka: 'huruf', huruf: 'angka', butir: 'butir' };

function blokBaru(jenis, tingkat, penanda, isi = []) {
  const b = { jenis, tingkat: jenis === 'p' ? 0 : tingkat, isi };
  if (jenis === 'li') b.penanda = penanda || 'angka';
  return b;
}
const desc = (b) => blokBaru(b.jenis, b.tingkat, b.penanda);

/** Potong isi berformat pada karakter ke-n → [kiri, kanan]. */
export function potongIsi(isi, n) {
  const kiri = [];
  const kanan = [];
  let sisa = n;
  isi.forEach((p) => {
    if (sisa >= p.teks.length) {
      kiri.push({ ...p });
      sisa -= p.teks.length;
    } else if (sisa <= 0) {
      kanan.push({ ...p });
    } else {
      kiri.push({ ...p, teks: p.teks.slice(0, sisa) });
      kanan.push({ ...p, teks: p.teks.slice(sisa) });
      sisa = 0;
    }
  });
  return [kiri.filter((p) => p.teks), kanan.filter((p) => p.teks)];
}

/** Sambung dua isi berformat (potongan bergaya sama di sambungan digabung). */
export function gabungIsi(a, b) {
  const hasil = a.map((p) => ({ ...p }));
  b.forEach((p) => {
    const z = hasil[hasil.length - 1];
    if (z && sejenis(z, p)) z.teks += p.teks;
    else hasil.push({ ...p });
  });
  return hasil.filter((p) => p.teks);
}

/**
 * Jenis butir tingkat `t` yang sedang berjalan sebelum blok `k` (null bila tidak ada): dicari
 * mundur sampai paragraf biasa atau blok yang lebih dangkal.
 */
export function penandaDi(blok, k, t) {
  for (let i = k - 1; i >= 0; i--) {
    const b = blok[i];
    if (b.jenis === 'p') return null;
    if (b.jenis === 'li' && b.tingkat === t) return b.penanda;
    if (b.tingkat < t) return null;
  }
  return null;
}

/** Enter (`baris` = Shift+Enter) pada kursor tanpa pilihan. */
export function enter(blok, { blok: k, offset: n }, { baris = false } = {}) {
  const b = blok[k];
  const hasil = blok.map(salin);
  if (!baris && kosong(b)) {
    if (b.jenis === 'li') {
      hasil[k] =
        b.tingkat > 0
          ? blokBaru('li', b.tingkat - 1, penandaDi(blok, k, b.tingkat - 1) || b.penanda, b.isi)
          : blokBaru('p', 0, null, b.isi);
      return { blok: hasil, awal: { blok: k, offset: 0 } };
    }
    if (b.jenis === 'lanjut') {
      hasil[k] = blokBaru('li', b.tingkat, penandaDi(blok, k, b.tingkat), b.isi);
      return { blok: hasil, awal: { blok: k, offset: 0 } };
    }
  }
  // Kursor di awal baris berisi: baris kosong sejenis disisipkan di atasnya
  if (n === 0 && !kosong(b)) {
    hasil.splice(k, 0, baris && b.jenis !== 'p' ? blokBaru('lanjut', b.tingkat) : desc(b));
    return { blok: hasil, awal: { blok: k + 1, offset: 0 } };
  }
  let baru;
  if (b.jenis === 'p') baru = blokBaru('p', 0);
  else if (baris) baru = blokBaru('lanjut', b.tingkat);
  else {
    const penanda = b.jenis === 'li' ? b.penanda : penandaDi(blok, k, b.tingkat);
    baru = blokBaru('li', b.tingkat, penanda);
  }
  const [kiri, kanan] = potongIsi(b.isi, n);
  hasil.splice(k, 1, { ...desc(b), isi: kiri }, { ...baru, isi: kanan });
  return { blok: hasil, awal: { blok: k + 1, offset: 0 } };
}

/** Backspace di awal blok `k` (tanpa pilihan); null = biarkan browser. */
export function hapusMundur(blok, k) {
  const b = blok[k];
  const hasil = blok.map(salin);
  if (b.jenis === 'li') {
    const diDaftar = k > 0 && blok[k - 1].jenis !== 'p';
    hasil[k] = diDaftar
      ? blokBaru('lanjut', b.tingkat, null, b.isi)
      : blokBaru('p', 0, null, b.isi);
    return { blok: hasil, awal: { blok: k, offset: 0 } };
  }
  if (k === 0) {
    if (b.jenis !== 'lanjut') return null;
    hasil[0] = blokBaru('p', 0, null, b.isi);
    return { blok: hasil, awal: { blok: 0, offset: 0 } };
  }
  const offset = panjang(blok[k - 1]);
  hasil[k - 1].isi = gabungIsi(hasil[k - 1].isi, hasil[k].isi);
  hasil.splice(k, 1);
  return { blok: hasil, awal: { blok: k - 1, offset } };
}

/** Delete di akhir blok `k` (tanpa pilihan): baris berikutnya disambung; null = tidak ada. */
export function hapusMaju(blok, k) {
  if (k >= blok.length - 1) return null;
  const hasil = blok.map(salin);
  const offset = panjang(blok[k]);
  hasil[k].isi = gabungIsi(hasil[k].isi, hasil[k + 1].isi);
  hasil.splice(k + 1, 1);
  return { blok: hasil, awal: { blok: k, offset } };
}

/** Samakan jenis seluruh butir tingkat `t` yang sedaftar dengan blok a..z. */
function seragamkan(hasil, a, z, t, jenis) {
  const ikut = (b) => b.jenis !== 'p' && b.tingkat >= t;
  for (let i = a - 1; i >= 0 && ikut(hasil[i]); i--) {
    if (hasil[i].jenis === 'li' && hasil[i].tingkat === t) hasil[i].penanda = jenis;
  }
  for (let i = z + 1; i < hasil.length && ikut(hasil[i]); i++) {
    if (hasil[i].jenis === 'li' && hasil[i].tingkat === t) hasil[i].penanda = jenis;
  }
}

/**
 * Tombol daftar (`jenis` = 'butir' | 'angka' | 'huruf') pada blok a..z. Semua sudah butir
 * berjenis itu → nomor dimatikan (jadi paragraf lanjutan bila masih di dalam daftar, selain itu
 * paragraf biasa); selain itu semuanya dijadikan butir berjenis itu.
 */
export function aturDaftar(blok, a, z, jenis) {
  const hasil = blok.map(salin);
  const rentang = hasil.slice(a, z + 1);
  const matikan =
    rentang.some((b) => b.jenis === 'li') &&
    rentang.every((b) => b.jenis === 'lanjut' || (b.jenis === 'li' && b.penanda === jenis));
  if (matikan) {
    for (let i = a; i <= z; i++) {
      const b = hasil[i];
      if (b.jenis === 'p') continue;
      const diDaftar = i > 0 && hasil[i - 1].jenis !== 'p';
      hasil[i] = diDaftar
        ? blokBaru('lanjut', b.tingkat, null, b.isi)
        : blokBaru('p', 0, null, b.isi);
    }
    return { blok: hasil };
  }
  const tingkat = new Set();
  for (let i = a; i <= z; i++) {
    const b = hasil[i];
    hasil[i] = blokBaru('li', b.jenis === 'p' ? 0 : b.tingkat, jenis, b.isi);
    tingkat.add(hasil[i].tingkat);
  }
  tingkat.forEach((t) => seragamkan(hasil, a, z, t, jenis));
  return { blok: hasil };
}

/**
 * Naik/turun tingkat (`arah` +1 = Tab, −1 = Shift+Tab) blok a..z. Butir paling banyak satu
 * tingkat lebih dalam dari baris di atasnya; paragraf lanjutan tingkat 0 yang diturunkan menjadi
 * paragraf biasa. Paragraf biasa tidak berubah.
 */
export function geserTingkat(blok, a, z, arah) {
  const hasil = blok.map(salin);
  let berubah = false;
  for (let i = a; i <= z; i++) {
    const b = hasil[i];
    if (b.jenis === 'p') continue;
    if (arah > 0) {
      const atas = hasil[i - 1];
      if (!atas || atas.jenis === 'p') continue;
      const t = Math.min(b.tingkat + 1, atas.tingkat + 1, TINGKAT_MAKS);
      if (t <= b.tingkat) continue;
      const penanda =
        b.jenis === 'li' ? penandaDi(hasil, i, t) || ANAK[b.penanda] || 'huruf' : undefined;
      hasil[i] = blokBaru(b.jenis, t, penanda, b.isi);
      berubah = true;
    } else if (b.tingkat > 0) {
      const t = b.tingkat - 1;
      const penanda = b.jenis === 'li' ? penandaDi(hasil, i, t) || b.penanda : undefined;
      hasil[i] = blokBaru(b.jenis, t, penanda, b.isi);
      berubah = true;
    } else if (b.jenis === 'lanjut') {
      hasil[i] = blokBaru('p', 0, null, b.isi);
      berubah = true;
    }
  }
  return berubah ? { blok: hasil } : null;
}

const POLA_TEMPEL = /^\s*(?:([-•*])|(\d{1,3})[.)]|([a-z])[.)])\s+(.*)$/;

/**
 * Tempel teks biasa beberapa baris pada kursor: baris berpenanda ("1.", "a.", "-") menjadi butir,
 * baris lain menjadi paragraf (atau paragraf lanjutan bila ditempel di dalam daftar). Baris
 * kosong dilewati. null bila tidak ada tulisan.
 */
export function tempel(blok, { blok: k, offset: n }, teks) {
  const baris = String(teks || '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((s) => s.replace(/[\t\u00a0]/g, ' ').trim())
    .filter(Boolean);
  if (!baris.length) return null;
  const b = blok[k];
  const diDaftar = b.jenis !== 'p';
  const susun = baris.map((s) => {
    const m = POLA_TEMPEL.exec(s);
    if (m) {
      const penanda = m[1] ? 'butir' : m[2] ? 'angka' : 'huruf';
      return blokBaru('li', diDaftar ? b.tingkat : 0, penanda, [{ teks: m[4].trim() }]);
    }
    return diDaftar
      ? blokBaru('lanjut', b.tingkat, null, [{ teks: s }])
      : blokBaru('p', 0, null, [{ teks: s }]);
  });
  const [kiri, kanan] = potongIsi(b.isi, n);
  const pertama = susun[0];
  // Baris pertama menyambung ke baris kursor; ikut jenis yang ditempel bila baris itu masih kosong
  const awalBlok = kosong({ isi: kiri }) && pertama.jenis === 'li' ? desc(pertama) : desc(b);
  const baru = [{ ...awalBlok, isi: gabungIsi(kiri, pertama.isi) }, ...susun.slice(1)];
  const akhir = baru[baru.length - 1];
  const offset = panjang(akhir);
  akhir.isi = gabungIsi(akhir.isi, kanan);
  const hasil = blok.map(salin);
  hasil.splice(k, 1, ...baru);
  return { blok: hasil, awal: { blok: k + baru.length - 1, offset } };
}
