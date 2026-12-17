/**
 * Rekapan perubahan unggahan SAKTI terhadap versi pembanding: ringkasan angka per kelompok yang
 * bisa dibuka untuk melihat data lama → baru. Dipakai jendela Unggah Excel SAKTI.
 */
import React, { useState } from 'react';
import { FaChevronRight } from 'react-icons/fa';
import { Lipat } from '@/components/animasi';
import { formatRupiah } from '@/components/StrukturHierarki/hierarkiUtils';
import { ADMIN, FONT, STATUS, T } from '@/utils/uiTokens';
import { LABEL_TINGKAT } from '../../makPohon';

export const rupiah = (n) => `${n < 0 ? '−' : ''}Rp ${formatRupiah(Math.abs(n))}`;

const KELOMPOK = [
  ['baru', 'Data baru', STATUS.goodBg, STATUS.goodInk, true],
  ['hilang', 'Tidak ada lagi di SAKTI', STATUS.critBg, STATUS.critInk, true],
  ['pagu', 'Pagu berubah', STATUS.warnBg, STATUS.warnInk, true],
  ['nama', 'Keterangan berubah', STATUS.warnBg, STATUS.warnInk, false],
  ['realisasi', 'Hanya realisasi berubah', STATUS.infoBg, STATUS.infoInk, true],
  ['turun', 'Realisasi berkurang', STATUS.warnBg, STATUS.warnInk, true],
  ['manual', 'Hasil edit manual yang akan terganti', STATUS.critBg, STATUS.critInk, false],
];

/** Satu kelompok berlipat berisi daftar baris; `isi(baris)` = tampilan nilai di kanan. */
export function KelompokLipat({ judul, jumlah, latar, tinta, children }) {
  const [buka, setBuka] = useState(false);
  return (
    <div className={`border rounded-[10px] ${T.border}`}>
      <button
        type="button"
        className="w-full flex items-center gap-2.5 px-3 py-2.5 text-left cursor-pointer"
        aria-expanded={buka}
        onClick={() => setBuka(!buka)}
      >
        <FaChevronRight
          size={10}
          className={`shrink-0 motion-safe:transition-transform motion-safe:duration-200 ${T.inkMuted} ${buka ? 'rotate-90' : ''}`}
        />
        <span className={`flex-1 text-[13px] font-semibold ${T.ink}`}>{judul}</span>
        <span
          className={`${FONT.mono} text-[12px] font-bold px-2 py-0.5 rounded-full ${latar} ${tinta}`}
        >
          {jumlah}
        </span>
      </button>
      <Lipat buka={buka}>
        <ul className={`max-h-[260px] overflow-y-auto border-t ${T.border}`}>{buka && children}</ul>
      </Lipat>
    </div>
  );
}

function Baris({ b, uang }) {
  const nilai = (v) => (uang ? rupiah(v) : v);
  const ada = (v) => v !== undefined;
  return (
    <li className={`px-3 py-2 border-b last:border-b-0 text-[12.5px] ${T.border}`}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <span className={`flex-1 min-w-[180px] ${T.ink}`}>
          <span className={`${FONT.mono} text-[11.5px] font-semibold ${T.ink2}`}>{b.kode}</span>{' '}
          {uang || b.lama === undefined ? b.nama : ''}
          <span className={`block text-[11px] ${T.inkMuted}`}>
            {LABEL_TINGKAT[b.tingkat]} · {b.jalur}
          </span>
        </span>
        {(ada(b.lama) || ada(b.baru)) && (
          <span className={`${uang ? `${FONT.mono} text-[12px] text-right` : 'basis-full'}`}>
            {ada(b.lama) && <span className={T.inkMuted}>{nilai(b.lama)}</span>}
            {ada(b.lama) && ada(b.baru) && ' → '}
            {ada(b.baru) && <strong className={T.ink}>{nilai(b.baru)}</strong>}
          </span>
        )}
      </div>
    </li>
  );
}

/** @param {{ beda: object, namaVersi: string }} props  beda = hasil `bandingkan` */
export default function RekapanPerubahan({ beda, namaVersi }) {
  const ada = KELOMPOK.filter(([k]) => beda[k].length > 0);
  return (
    <div className="flex flex-col gap-2">
      <p className={`text-[12.5px] ${T.inkMuted}`}>
        {ada.length === 0
          ? `Semua ${beda.sama} Item sama persis dengan ${namaVersi}.`
          : `Dibandingkan dengan ${namaVersi}; ${beda.sama} Item lainnya tidak berubah. Klik untuk melihat rinciannya.`}
      </p>
      {ada.map(([k, judul, latar, tinta, uang]) => (
        <KelompokLipat key={k} judul={judul} jumlah={beda[k].length} latar={latar} tinta={tinta}>
          {beda[k].map((b) => (
            <Baris key={b.id} b={b} uang={uang} />
          ))}
        </KelompokLipat>
      ))}
      {ada.length > 0 && (
        <p className={ADMIN.hint}>
          Data yang tidak ada lagi di SAKTI dinonaktifkan bila versi ditimpa, bukan dihapus.
        </p>
      )}
    </div>
  );
}
