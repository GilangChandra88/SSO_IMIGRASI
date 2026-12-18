import { useMemo } from 'react';
import { tanggalIso } from '@/utils/nilai';
import { pencariSetara, sisaItem } from '../../makPohon';
import { useMakBerlaku } from '../../useVersiMak';

/**
 * Sisa anggaran per Item MAK untuk form Detail Transaksi = sisa SAKTI di versi yang berlaku HARI INI
 * (sama dengan POK Terakhir di Lembar Verifikasi). LPJ lain di aplikasi tidak menguranginya.
 * @param {number} tahunAnggaran  tahun anggaran berkas
 * @param {{ nodes: object[], memuat: boolean }} mak  versi yang dipakai form (useMakForm)
 * @returns {{ memuat: boolean, galat: boolean, sisa: (itemNodeId: string) => number|null }}  null =
 *   Item tidak ada di versi yang berlaku hari ini
 */
export function useSisaAnggaran(tahunAnggaran, { nodes, memuat }) {
  const kini = useMakBerlaku(tahunAnggaran, tanggalIso());
  return useMemo(() => {
    const setara = pencariSetara(nodes, kini);
    return {
      memuat: memuat || kini.memuat,
      galat: !!kini.galat,
      sisa: (id) => {
        const node = setara(id);
        return node ? sisaItem(node) : null;
      },
    };
  }, [nodes, memuat, kini]);
}
