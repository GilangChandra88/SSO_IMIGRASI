/**
 * Bandingkan laporan SAKTI yang diunggah dengan isi satu versi MAK (rekapan perubahan sebelum
 * disimpan). Data dicocokkan lewat jalur kode baku, jadi 'A' lama = '0A' SAKTI.
 */
import { bagianKunci, indeksKunci } from '../../makPohon.js';

const rapi = (s) =>
  String(s ?? '')
    .replace(/\s+/g, ' ')
    .trim();
const realisasi = (n) => (n.realisasiLalu || 0) + (n.realisasiIni || 0);

/**
 * @param {{ simpul: object[] }} laporan  hasil uraiFaDetail
 * @param {object[]} nodes  node versi pembanding (termasuk akar & yang nonaktif)
 * @returns {{ baru, hilang, pagu, nama, realisasi, turun, manual: object[], sama: number,
 *   saran: 'timpa'|'baru' }}
 *   Baris: { id, tingkat, kode, jalur, nama, lama?, baru? }. `realisasi` = Item yang HANYA berubah
 *   realisasi s.d. periodenya (angka yang sekadar pindah dari Periode Ini ke Periode Lalu = sama); `turun` = Item yang realisasi s.d. periodenya berkurang; `manual` = data hasil edit
 *   manual yang nilainya akan diganti unggahan.
 */
export function bandingkan({ simpul }, nodes) {
  const aktif = nodes.filter((n) => n.tingkat !== 'tahun' && n.aktif !== false);
  const { kunci, cari } = indeksKunci(nodes);
  const hasil = { baru: [], hilang: [], pagu: [], nama: [], realisasi: [], turun: [], manual: [] };
  const kunciBaru = [];
  const terpakai = new Set();
  let sama = 0;

  simpul.forEach((n, i) => {
    const k = (n.induk >= 0 ? `${kunciBaru[n.induk]}/` : '') + bagianKunci(n);
    kunciBaru.push(k);
    const info = {
      id: k,
      tingkat: n.tingkat,
      kode: n.kode,
      jalur: k.split('/').join(' '),
      nama: n.nama,
    };
    const item = n.tingkat === 'item';
    const ada = cari(k);
    if (!ada || ada.aktif === false) {
      hasil.baru.push({ ...info, baru: item ? n.angka.pagu : undefined, urut: i });
      if (ada) terpakai.add(ada.id);
      return;
    }
    terpakai.add(ada.id);
    let beda = false;
    if (rapi(ada.nama) !== n.nama) {
      hasil.nama.push({ ...info, lama: rapi(ada.nama), baru: n.nama });
      beda = true;
    }
    if (item) {
      const a = n.angka;
      const [rLama, rBaru] = [realisasi(ada), a.realisasiLalu + a.realisasiIni];
      const bedaPagu = (ada.pagu || 0) !== a.pagu || (ada.lockPagu || 0) !== a.lockPagu;
      if (bedaPagu) hasil.pagu.push({ ...info, lama: ada.pagu || 0, baru: a.pagu });
      if (rBaru < rLama) hasil.turun.push({ ...info, lama: rLama, baru: rBaru });
      const bedaReal =
        (ada.realisasiLalu || 0) !== a.realisasiLalu || (ada.realisasiIni || 0) !== a.realisasiIni;
      if (rLama !== rBaru && !bedaPagu) hasil.realisasi.push({ ...info, lama: rLama, baru: rBaru });
      if (!beda && !bedaPagu && rLama === rBaru) sama += 1;
      beda = beda || bedaPagu || bedaReal;
    }
    if (ada.diubahManual && beda) hasil.manual.push(info);
  });
  aktif.forEach((n) => {
    if (terpakai.has(n.id)) return;
    const k = kunci(n.id);
    const info = {
      id: k,
      tingkat: n.tingkat,
      kode: n.kode,
      jalur: k.split('/').join(' '),
      nama: n.nama,
    };
    hasil.hilang.push({ ...info, lama: n.tingkat === 'item' ? n.pagu || 0 : undefined });
    if (n.diubahManual) hasil.manual.push(info);
  });
  const strukturSama = !['baru', 'hilang', 'pagu', 'nama'].some((k) => hasil[k].length);
  return { ...hasil, sama, saran: strukturSama ? 'timpa' : 'baru' };
}

/**
 * Peringatan bila laporan tidak sejenis atau lebih lama dari unggahan terakhir versi pembanding.
 * @param {{ laporan, periode, dicetak }} laporan
 * @param {{ laporan, periode, dicetak } | null} sumber  `sumber` akar versi
 * @returns {string[]}
 */
export function peringatanSumber(laporan, sumber) {
  if (!sumber) return [];
  const hasil = [];
  if (
    laporan.periode < sumber.periode ||
    (laporan.periode === sumber.periode &&
      laporan.dicetak &&
      sumber.dicetak &&
      laporan.dicetak < sumber.dicetak)
  ) {
    hasil.push('lama');
  }
  if (laporan.laporan !== sumber.laporan) hasil.push('jenis');
  return hasil;
}
