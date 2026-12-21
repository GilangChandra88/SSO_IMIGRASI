/**
 * Susunan foto lampiran dokumentasi (Laporan Kegiatan) di kertas: dipakai template PDF dan
 * pratinjau kertas di layar supaya posisi & ukuran foto sama persis. Satuan pt (PDF).
 *
 * Foto disusun per baris dengan tinggi baris sama (rasio asli tiap foto dipertahankan, tanpa
 * terpotong) dan lebar baris memenuhi area tulisan. Beberapa susunan dicoba (1–3 foto per baris,
 * beberapa batas tinggi); yang dipilih = foto terbesar dengan halaman sesedikit mungkin dan tidak
 * ada foto yang terlalu kecil: 1–3 foto tampil besar, foto mendatar berdua sebaris, dan kertas
 * tidak banyak tersisa kosong.
 */

// Area tulisan halaman lampiran (kertas dikurangi margin halaman Laporan Kegiatan: kiri 60,
// kanan 55, atas 40, bawah 45 pt); halaman pertama dikurangi judul lampiran
export const KERTAS_FOTO = {
  A4: { lebar: 480, tinggi: 756, kepala: 62 },
  F4: { lebar: 494, tinggi: 850, kepala: 62 },
};
export const JARAK_FOTO = 10; // jarak antarfoto & antarbaris
export const KET_FOTO = 15; // tinggi keterangan "Foto N" di bawah foto
const RASIO_BAWAAN = 4 / 3; // rasio sebelum ukuran asli foto diketahui
const PER_BARIS = [1, 2, 3];
const TINGGI_MAKS = [420, 360, 320, 280, 250, 220, 200, 180, 160];
const TINGGI_MIN = 140; // foto lebih pendek dari ini terlalu kecil di kertas

/**
 * @param {Array<number|null|undefined>} rasio  lebar/tinggi tiap foto, urut tampil
 * @param {'A4'|'F4'} [ukuran]
 * @returns {{ halaman: Array<Array<{ y: number, tinggi: number,
 *   foto: Array<{ indeks: number, x: number, lebar: number }> }>> }}
 *   per halaman, baris-barisnya (y = jarak dari atas area foto halaman itu)
 */
export function tataFoto(rasio, ukuran = 'A4') {
  const kertas = KERTAS_FOTO[ukuran] || KERTAS_FOTO.A4;
  const r = rasio.map((x) => (x > 0.2 && x < 5 ? x : RASIO_BAWAAN));
  if (!r.length) return { halaman: [] };
  let terbaik = null;
  PER_BARIS.forEach((n) => {
    TINGGI_MAKS.forEach((maks) => {
      const hasil = susun(r, n, maks, kertas);
      // Utamakan foto yang tidak terlalu kecil, lalu skor terbesar (seri: susunan lebih awal)
      const lebihBaik =
        !terbaik ||
        (hasil.cukup && !terbaik.cukup) ||
        (hasil.cukup === terbaik.cukup && hasil.skor > terbaik.skor + 0.5);
      if (lebihBaik) terbaik = hasil;
    });
  });
  return { halaman: terbaik.halaman };
}

function susun(r, n, maks, { lebar, tinggi, kepala }) {
  const halaman = [[]];
  let y = 0;
  let luas = 0;
  let tAtas = maks;
  let tMin = Infinity;
  for (let i = 0; i < r.length; i += n) {
    const isi = r.slice(i, i + n);
    const ruang = lebar - JARAK_FOTO * (isi.length - 1);
    // Baris terakhir yang tidak penuh tidak lebih tinggi dari baris di atasnya
    const atas = isi.length < n && i ? tAtas : maks;
    const t = Math.min(ruang / isi.reduce((a, b) => a + b, 0), maks, atas);
    tAtas = t;
    tMin = Math.min(tMin, t);
    const lebarFoto = isi.map((x) => x * t);
    const lebarBaris = lebarFoto.reduce((a, b) => a + b, 0) + JARAK_FOTO * (isi.length - 1);
    const muat = tinggi - (halaman.length === 1 ? kepala : 0);
    if (y && y + t + KET_FOTO > muat) {
      halaman.push([]);
      y = 0;
    }
    // Baris yang tidak selebar area (foto tegak / dibatasi tinggi) diletakkan di tengah
    let x = (lebar - lebarBaris) / 2;
    halaman[halaman.length - 1].push({
      y,
      tinggi: t,
      foto: lebarFoto.map((l, k) => {
        const f = { indeks: i + k, x, lebar: l };
        x += l + JARAK_FOTO;
        return f;
      }),
    });
    y += t + KET_FOTO + JARAK_FOTO;
    luas += lebarFoto.reduce((a, l) => a + l * t, 0);
  }
  // Skor = luas foto, dibagi kuadrat jumlah halaman: foto besar, tetapi halaman tambahan harus
  // sepadan dengan pembesarannya
  return {
    halaman,
    skor: luas / halaman.length ** 2 / 1000,
    cukup: tMin >= TINGGI_MIN,
  };
}

/** Tinggi area foto yang terpakai pada satu halaman hasil tataFoto (pt). */
export const tinggiHalamanFoto = (baris) =>
  baris.length ? baris[baris.length - 1].y + baris[baris.length - 1].tinggi + KET_FOTO : 0;
