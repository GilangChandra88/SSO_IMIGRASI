import { useMemo } from 'react';
import { tanggalIso } from '@/utils/nilai';
import { indeksKunci, itemDiAkun } from '../../makPohon';
import { useMakBerlaku, useNodeVersi } from '../../useVersiMak';
import { makOf } from '../utils/lpjLogic';

/**
 * Konteks MAK satu berkas untuk nominal & POK Lembar Verifikasi (lihat pokItem):
 * - sebelum verifikasi selesai: `byId` = versi MAK yang dipakai berkas, `setara(itemNodeId)` = Item
 *   berkode sama di versi yang berlaku HARI INI (sumber POK Terakhir), dan `opsiItem` = Item lain
 *   pada Akun yang sama (pilihan ganti item);
 * - sesudahnya: POK yang dibekukan (`keuangan.pokBeku`) — pohon MAK tidak diunduh lagi.
 * @param {object} berkas  dokumen lpj_berkas
 * @param {object|null} keuangan  dokumen keuangan/status
 * @returns {{ mak: object, opsiItem: object[], versi: object|null, loading: boolean }}  versi = versi
 *   yang berlaku hari ini (null bila beku)
 */
export function useMakBerkas(berkas, keuangan) {
  const beku = keuangan?.verifikasi?.selesai === true;
  const makBerkas = makOf(berkas);
  const milik = useNodeVersi(beku ? null : makBerkas?.tahunNodeId);
  const kini = useMakBerlaku(beku ? null : berkas?.tahunAnggaran, tanggalIso());
  const akunId = makBerkas?.akunNodeId;

  const opsiItem = useMemo(
    () => itemDiAkun(milik.nodes, akunId).map((n) => ({ id: n.id, kode: n.kode, nama: n.nama })),
    [milik.nodes, akunId],
  );
  const setara = useMemo(() => {
    const asal = indeksKunci(milik.nodes);
    const tujuan = indeksKunci(kini.nodes);
    return (nodeId) => {
      const node = kini.byId[nodeId] || tujuan.cari(asal.kunci(nodeId));
      return node?.tingkat === 'item' && node.aktif !== false ? node : null;
    };
  }, [milik.nodes, kini.nodes, kini.byId]);
  const mak = useMemo(
    () => (beku ? { pok: keuangan?.pokBeku || {} } : { byId: milik.byId, setara }),
    [beku, keuangan?.pokBeku, milik.byId, setara],
  );
  return {
    mak,
    opsiItem: beku ? [] : opsiItem,
    versi: beku ? null : kini.versi,
    loading: !beku && (milik.memuat || kini.memuat),
  };
}
