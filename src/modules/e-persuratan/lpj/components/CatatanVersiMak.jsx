import React from 'react';
import { FaExclamationTriangle, FaInfoCircle } from 'react-icons/fa';
import { STATUS } from '@/utils/uiTokens';
import { formatTanggal } from '../utils/formatTanggal';

const KOTAK = 'flex items-start gap-2 px-3 py-2 mb-3 rounded-lg border text-xs';
const INFO = `${KOTAK} ${STATUS.infoBg} ${STATUS.infoBorder} ${STATUS.infoInk}`;
const PERINGATAN = `${KOTAK} ${STATUS.warnBg} ${STATUS.warnBorder} ${STATUS.warnInk}`;

/**
 * Versi MAK yang dipakai form (otomatis menurut tanggal surat) + peringatan bila versi belum ada,
 * tanggal surat di luar tahun anggaran, atau kode lama tidak ada di versi itu.
 * @param {{ data: object }} props  data = hasil useMakForm
 */
export default function CatatanVersiMak({ data }) {
  const { versi, memuat, galat, tetap, acuan, tahunAnggaran, makHilang, itemHilang } = data;
  if (memuat || galat) return null;
  const peringatan = [];
  if (!versi) {
    peringatan.push(
      `Belum ada versi MAK yang aktif untuk tahun anggaran ${tahunAnggaran}. Minta Keuangan mengaktifkannya di menu MAK Setup.`,
    );
  }
  if (acuan.tanggal && Number(acuan.tanggal.slice(0, 4)) !== tahunAnggaran) {
    peringatan.push(
      `Tanggal ${acuan.dokumen} (${formatTanggal(acuan.tanggal)}) berbeda tahun dengan tahun anggaran berkas (${tahunAnggaran}). MAK tetap diambil dari tahun anggaran ${tahunAnggaran}.`,
    );
  }
  if (versi && makHilang) {
    peringatan.push(
      `Kode MAK ${makHilang} yang dipilih sebelumnya tidak ada di ${versi.nama}. Pilih ulang MAK-nya.`,
    );
  } else if (versi && itemHilang > 0) {
    peringatan.push(
      `${itemHilang} item transaksi tidak ada di ${versi.nama}. Pilih ulang item pada baris yang kosong.`,
    );
  }
  return (
    <>
      {versi && (
        <div className={INFO}>
          <FaInfoCircle size={13} className="shrink-0 mt-px" />
          <span>
            Memakai MAK <strong>{versi.nama}</strong>{' '}
            {tetap
              ? '· tetap, karena nomor LPJ sudah terbit'
              : acuan.tanggal
                ? `· berlaku pada tanggal ${acuan.dokumen} (${formatTanggal(acuan.tanggal)})`
                : `· berlaku hari ini, karena tanggal ${acuan.dokumen} belum diisi`}
          </span>
        </div>
      )}
      {peringatan.map((pesan) => (
        <div key={pesan} role="status" className={PERINGATAN}>
          <FaExclamationTriangle size={12} className="shrink-0 mt-0.5" />
          <span>{pesan}</span>
        </div>
      ))}
    </>
  );
}
