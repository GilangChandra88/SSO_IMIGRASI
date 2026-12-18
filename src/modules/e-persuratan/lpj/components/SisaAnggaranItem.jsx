import React from 'react';
import { rupiah } from '../utils/lpjLogic';
import { STATUS, T } from '@/utils/uiTokens';

const uang = (n) => (n < 0 ? `-${rupiah(-n)}` : rupiah(n));

/**
 * Sisa anggaran Item yang dipilih di satu baris Detail Transaksi + perkiraan sisanya setelah LPJ
 * ini. Hanya informasi: jumlah yang melebihi sisa diberi peringatan, tidak ditolak.
 * @param {{ id: string, anggaran: ReturnType<typeof import('../hooks/useSisaAnggaran').useSisaAnggaran>,
 *   itemNodeId: string, dipakai: number }} props  dipakai = total semua baris form ini untuk Item itu
 */
export default function SisaAnggaranItem({ id, anggaran, itemNodeId, dipakai }) {
  const kelas = 'flex flex-wrap gap-x-3 gap-y-0.5 text-[11.5px]';
  if (anggaran.memuat) {
    return (
      <div id={id} className={`${kelas} ${T.inkMuted}`}>
        Memuat sisa anggaran…
      </div>
    );
  }
  const sisa = anggaran.galat ? null : anggaran.sisa(itemNodeId);
  if (sisa === null) {
    return (
      <div id={id} className={`${kelas} ${T.inkMuted}`}>
        Sisa anggaran tidak tersedia
      </div>
    );
  }
  const setelah = sisa - dipakai;
  return (
    <div id={id} className={`${kelas} ${T.inkMuted}`}>
      <span>
        Sisa anggaran:{' '}
        <strong className={sisa > 0 ? STATUS.infoInk : STATUS.critInk}>{uang(sisa)}</strong>
      </span>
      {dipakai > 0 &&
        (setelah < 0 ? (
          <strong className={STATUS.critInk}>Melebihi sisa {uang(-setelah)}</strong>
        ) : (
          <span>
            Setelah LPJ ini: <strong className={T.ink}>{uang(setelah)}</strong>
          </span>
        ))}
    </div>
  );
}
