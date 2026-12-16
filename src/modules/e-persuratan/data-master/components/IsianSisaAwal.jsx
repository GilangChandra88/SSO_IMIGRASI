import React from 'react';
import InputRupiah from '@/components/StrukturHierarki/InputRupiah';
import { formatRupiah } from '@/components/StrukturHierarki/hierarkiUtils';
import { ADMIN, FONT, STATUS, T } from '@/utils/uiTokens';
import { bacaSisaAwal } from '../utils/makUtils';

const rp = (n) => `${n < 0 ? '−' : ''}Rp ${formatRupiah(Math.abs(n))}`;

/**
 * Isian "Sisa Awal" di jendela Tambah/Edit Item MAK: sisa anggaran sebelum ada realisasi yang
 * tercatat di aplikasi (mis. sisa per SAKTI saat aplikasi mulai dipakai). Selama isian ini tidak
 * disentuh, nilainya mengikuti Pagu, sehingga revisi pagu tetap menambah sisa.
 * @param {object} data  isian jendela { pagu, sisaAwal? } (sisaAwal kosong = belum disentuh)
 * @param {(patch: object) => void} ubah
 * @param {number} awalLama  `realisasiAwal` Item saat ini (0 untuk Item baru)
 * @param {number} realisasiAplikasi  total realisasi Item ini setahun (`mak_rekap`)
 */
export default function IsianSisaAwal({ data, ubah, awalLama, realisasiAplikasi }) {
  const pagu = Number(data.pagu) || 0;
  const { sah, realisasiAwal } = bacaSisaAwal(data.sisaAwal, pagu, awalLama);
  const sisaKini = pagu - realisasiAwal - realisasiAplikasi;

  const baris = [
    ['Terpakai di luar aplikasi', sah ? rp(realisasiAwal) : '—', STATUS.warnInk],
    ['Realisasi tercatat di aplikasi', rp(realisasiAplikasi), STATUS.warnInk],
    [
      'Sisa anggaran saat ini',
      sah ? rp(sisaKini) : '—',
      sah && sisaKini < 0 ? STATUS.critInk : STATUS.goodInk,
    ],
  ];

  return (
    <div>
      <label className={ADMIN.label} htmlFor="node-sisa-awal">
        Sisa Awal
      </label>
      <InputRupiah
        id="node-sisa-awal"
        className={sah ? ADMIN.input : ADMIN.inputErr}
        bolehMinus
        value={data.sisaAwal ?? String(pagu - awalLama)}
        aria-invalid={!sah || undefined}
        onChange={(sisaAwal) => ubah({ sisaAwal })}
      />
      <p className={sah ? ADMIN.hint : `${ADMIN.hint} ${STATUS.critInk}`}>
        {sah
          ? 'Sisa sebelum ada realisasi yang tercatat di aplikasi, mis. sisa per SAKTI. Sama dengan pagu bila belum ada yang terpakai.'
          : `Isi rupiah bulat, paling besar ${rp(pagu)} (boleh minus).`}
      </p>
      <div className="mt-2">
        {baris.map(([label, nilai, warna]) => (
          <div className={ADMIN.viewRow} key={label}>
            <span className={T.inkMuted}>{label}</span>
            <span className={`${FONT.mono} font-semibold text-right ${warna}`}>{nilai}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
