import { useMemo } from 'react';
import { tanggalIso } from '@/utils/nilai';
import { pindahVersi } from '../../makPohon';
import { useMakBerlaku } from '../../useVersiMak';

const MAK_KOSONG = { kode: '', akunNodeId: '', tahunNodeId: '', pilihan: {} };
const TANPA_BARIS = [];

/**
 * MAK untuk form LPJ: versinya dipilih otomatis menurut tanggal Surat Perintah (Perjadin) atau SPBy
 * (Non-Perjadin), sama dengan Function selesaikanSpby. Berkas yang sudah bernomor tetap memakai versi
 * yang tercatat di berkasnya. Bila versi berganti setelah MAK dipilih, pilihan Akun & Item
 * dipindahkan ke kode yang sama di versi yang berlaku (`mak`, `transaksi`); form menyimpannya saat
 * pengguna menyimpan langkah itu.
 * @param {object} pack  berkas live
 * @param {{ mak: object, transaksi: object[], tanggal: string, dokumen: string }} isian  isian lokal
 *   form; dokumen = nama surat penentu tanggal (untuk keterangan)
 * @returns {{ versi, nodes, byId, memuat, galat, mak, transaksi, tetap: boolean, acuan: { dokumen,
 *   tanggal }, tahunAnggaran: number, makHilang: string, itemHilang: number }}  makHilang = kode MAK
 *   lama yang tidak ada di versi ini ('' bila ada); itemHilang = baris yang Item-nya harus dipilih ulang
 */
export function useMakForm(pack, { mak, transaksi = TANPA_BARIS, tanggal, dokumen }) {
  const tetap = !!pack.nomorLpj && !!mak?.tahunNodeId;
  const { versi, nodes, byId, memuat, galat } = useMakBerlaku(
    pack.tahunAnggaran,
    tanggal || tanggalIso(),
    tetap ? mak.tahunNodeId : '',
  );

  const sesuai = useMemo(() => {
    const apaAdanya = { mak, transaksi, makHilang: '', itemHilang: 0 };
    if (memuat || galat || !versi || !mak?.akunNodeId) return apaAdanya;
    const diVersiIni = (id) => !id || !!byId[id];
    if (diVersiIni(mak.akunNodeId) && transaksi.every((t) => diVersiIni(t?.itemNodeId))) {
      return apaAdanya;
    }
    const hasil = pindahVersi(nodes, mak, transaksi);
    return {
      mak: hasil.mak || MAK_KOSONG,
      transaksi: hasil.transaksi,
      makHilang: hasil.mak ? '' : mak.kode || '(tanpa kode)',
      itemHilang: hasil.hilang,
    };
  }, [memuat, galat, versi, nodes, byId, mak, transaksi]);

  return {
    versi,
    nodes,
    byId,
    memuat,
    galat,
    tetap,
    acuan: { dokumen, tanggal: tanggal || '' },
    tahunAnggaran: pack.tahunAnggaran,
    ...sesuai,
  };
}
