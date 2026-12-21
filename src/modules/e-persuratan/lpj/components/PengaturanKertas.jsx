import React from 'react';
import { FaEye, FaSignature, FaUserCheck } from 'react-icons/fa';
import { STATUS, T } from '@/utils/uiTokens';
import { TTD_LAPORAN, UKURAN_KERTAS } from '../utils/laporanKegiatan';

const KOTAK = `inline-flex h-[34px] shrink-0 rounded-lg border overflow-hidden ${T.border}`;
const HOVER = 'hover:bg-[#F3F5F8] dark:hover:bg-[#16243A]';
const TERPILIH =
  'bg-[#0f2040] text-white dark:bg-[#16243A] dark:text-[#7DB6F3] font-bold cursor-default';

// Klik pengaturan tidak memindahkan kursor dari isian yang sedang diketik
const tahanKursor = (e) => e.preventDefault();

/** Pilihan berdampingan (radio) seukuran tombol BilahFormat. */
const Pilihan = ({ label, nilai, opsi, onPilih }) => (
  <div className={KOTAK} role="radiogroup" aria-label={label}>
    {opsi.map(([kode, teks, ket]) => (
      <button
        key={String(kode)}
        type="button"
        role="radio"
        aria-checked={nilai === kode}
        title={ket}
        onMouseDown={tahanKursor}
        onClick={() => onPilih(kode)}
        className={`px-2.5 text-[12px] whitespace-nowrap border-l first:border-l-0 ${T.border} transition-colors duration-150 ${
          nilai === kode ? TERPILIH : `${T.surface} ${T.ink2} font-semibold ${HOVER}`
        }`}
      >
        {teks}
      </button>
    ))}
  </div>
);

/**
 * Pengaturan seluruh Laporan Kegiatan di panel alat (di samping BilahFormat): ukuran kertas,
 * penanda tangan (beserta penanggung jawab yang wajib dipilih), dan Lihat PDF. Format per
 * paragraf ada di BilahFormat.
 * @param {{
 *   ukuran: 'A4'|'F4', ttd: string, jumlahTtd: number, penanggungJawab: object|null,
 *   ubah: (patch: object) => void, onTtd: (kode: string) => void, onPilihPj: () => void,
 *   onLihatPdf?: () => void
 * }} props
 */
export default function PengaturanKertas({
  ukuran,
  ttd,
  jumlahTtd,
  penanggungJawab,
  ubah,
  onTtd,
  onPilihPj,
  onLihatPdf,
}) {
  return (
    <div className="flex items-center gap-1.5 min-w-0 max-w-full overflow-x-auto">
      <Pilihan
        label="Ukuran kertas"
        nilai={ukuran}
        opsi={Object.entries(UKURAN_KERTAS).map(([kode, u]) => [kode, u.label, u.keterangan])}
        onPilih={(kode) => ubah({ ukuranKertas: kode })}
      />
      <label
        title={`Penanda tangan laporan: ${TTD_LAPORAN.find(([k]) => k === ttd)[2]}`}
        className={`${KOTAK} items-center gap-1.5 pl-2.5 text-[12px] font-semibold cursor-pointer ${T.surface} ${T.ink2} ${HOVER} focus-within:border-[#2A78D6]`}
      >
        <FaSignature size={14} aria-hidden="true" />
        <span>TTD</span>
        <select
          aria-label="Penanda tangan laporan"
          value={ttd}
          onChange={(e) => onTtd(e.target.value)}
          className={`h-full pr-1.5 outline-none cursor-pointer font-bold ${T.surface} ${T.ink}`}
        >
          {TTD_LAPORAN.map(([kode, label]) => (
            <option key={kode} value={kode}>
              {label}
              {kode === 'pelaksana' ? ` (${jumlahTtd})` : ''}
            </option>
          ))}
        </select>
      </label>
      {ttd !== 'pelaksana' && (
        <button
          type="button"
          title={
            penanggungJawab
              ? `Penanggung jawab: ${penanggungJawab.nama} (klik untuk mengganti)`
              : 'Pilih siapa penanggung jawabnya'
          }
          onClick={onPilihPj}
          className={`${KOTAK} items-center gap-1.5 px-2.5 text-[12px] font-bold whitespace-nowrap transition-colors duration-150 ${
            penanggungJawab
              ? `${T.surface} ${T.ink} ${HOVER}`
              : `${STATUS.warnBg} ${STATUS.warnInk} ${STATUS.warnBorder} hover:brightness-95`
          }`}
        >
          <FaUserCheck size={13} aria-hidden="true" className="shrink-0" />
          <span className="max-w-[170px] truncate">
            {penanggungJawab?.nama || 'Pilih penanggung jawab'}
          </span>
        </button>
      )}
      {onLihatPdf && (
        <button
          type="button"
          title="Lihat hasil cetak (PDF)"
          onMouseDown={tahanKursor}
          onClick={onLihatPdf}
          className={`${KOTAK} items-center gap-1.5 px-2.5 text-[12px] font-semibold whitespace-nowrap ${T.surface} ${T.ink} ${HOVER} transition-colors duration-150`}
        >
          <FaEye size={13} /> Lihat PDF
        </button>
      )}
    </div>
  );
}
