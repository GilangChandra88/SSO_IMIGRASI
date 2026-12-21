import { useMemo } from 'react';
import { useUnitKerja } from '@/context/useUnitKerja';
import { unitAlokasiTransaksi, useAlokasiPagu } from '../../alokasiPagu';
import { useNodeVersi } from '../../useVersiMak';
import { isPerjadin, makOf, pelaksanaUtamaOf } from '../utils/lpjLogic';
import { adalahSupplier } from '../utils/supplier';

/**
 * "Bagian" Lembar Verifikasi Non-Perjadin bila pelaksana utamanya supplier (tidak punya unit kerja):
 * unit Alokasi Pagu untuk Item MAK transaksi terbesar berkas. Hanya dihitung selama verifikasi
 * belum selesai; sesudahnya bagian sudah dibekukan di `keuangan/status.verifikasi.bagian`.
 * @returns {{ perlu: boolean, otomatis: object|null, memuat: boolean }}  perlu = berkas ini butuh
 *   bagian dari alokasi/pilihan Keuangan; otomatis = unit dari Alokasi Pagu (null bila belum diatur)
 */
export function useBagianLembar(pack, keuangan) {
  const perlu =
    !!pack &&
    !isPerjadin(pack) &&
    adalahSupplier(pelaksanaUtamaOf(pack)) &&
    keuangan?.verifikasi?.selesai !== true;
  const mak = makOf(pack);
  const versi = useNodeVersi(perlu ? mak?.tahunNodeId : null);
  const { alokasi, memuat: memuatAlokasi } = useAlokasiPagu(perlu ? pack.tahunAnggaran : null);
  const { byId: unitById } = useUnitKerja();
  const transaksi = pack?.spby?.transaksi;

  const otomatis = useMemo(
    () => (perlu ? unitAlokasiTransaksi(transaksi, versi.nodes, alokasi, unitById) : null),
    [perlu, transaksi, versi.nodes, alokasi, unitById],
  );
  return { perlu, otomatis, memuat: perlu && (versi.memuat || memuatAlokasi) };
}
