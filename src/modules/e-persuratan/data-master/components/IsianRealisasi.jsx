import React from 'react';
import InputRupiah from '@/components/StrukturHierarki/InputRupiah';
import { formatRupiah } from '@/components/StrukturHierarki/hierarkiUtils';
import { ADMIN, FONT, STATUS, T } from '@/utils/uiTokens';
import { bacaRealisasi } from '../utils/makUtils';

const rp = (n) => `${n < 0 ? '−' : ''}Rp ${formatRupiah(Math.abs(n))}`;

const ISIAN = [
  ['realisasiLalu', 'Realisasi Periode Lalu'],
  ['realisasiIni', 'Realisasi Periode Ini'],
];

/**
 * Isian realisasi di jendela Tambah/Edit Item MAK, untuk membetulkan angka SAKTI tanpa mengunggah
 * ulang. Sisa dihitung dari Pagu − Lock Pagu − realisasi.
 * @param {object} data  isian jendela { pagu, realisasiLalu?, realisasiIni? } (kosong = belum disentuh)
 * @param {(patch: object) => void} ubah
 * @param {object} [lama]  Item saat ini { realisasiLalu, realisasiIni, lockPagu }
 */
export default function IsianRealisasi({ data, ubah, lama = {} }) {
  const nilai = ISIAN.map(([k]) => bacaRealisasi(data[k], lama[k] || 0));
  const sah = nilai.every((n) => n !== null);
  const sampai = sah ? nilai[0] + nilai[1] : 0;
  const lock = lama.lockPagu || 0;
  const sisa = (Number(data.pagu) || 0) - lock - sampai;

  const baris = [
    ...(lock ? [['Lock Pagu (dari SAKTI)', rp(lock), T.ink2]] : []),
    ['Realisasi s.d. periode', sah ? rp(sampai) : '—', STATUS.warnInk],
    ['Sisa anggaran', sah ? rp(sisa) : '—', sah && sisa < 0 ? STATUS.critInk : STATUS.goodInk],
  ];

  return (
    <div className="flex flex-col gap-[18px]">
      {ISIAN.map(([kunci, label], i) => (
        <div key={kunci}>
          <label className={ADMIN.label} htmlFor={`node-${kunci}`}>
            {label}
          </label>
          <InputRupiah
            id={`node-${kunci}`}
            className={nilai[i] === null ? ADMIN.inputErr : ADMIN.input}
            bolehMinus
            value={data[kunci] ?? String(lama[kunci] || 0)}
            aria-invalid={nilai[i] === null || undefined}
            onChange={(v) => ubah({ [kunci]: v })}
          />
        </div>
      ))}
      <div className="-mt-2">
        {baris.map(([label, isi, warna]) => (
          <div className={ADMIN.viewRow} key={label}>
            <span className={T.inkMuted}>{label}</span>
            <span className={`${FONT.mono} font-semibold text-right ${warna}`}>{isi}</span>
          </div>
        ))}
        <p className={ADMIN.hint}>
          Item yang diubah di sini diberi tanda Manual dan disebut saat unggahan SAKTI berikutnya
          akan menggantinya.
        </p>
      </div>
    </div>
  );
}
