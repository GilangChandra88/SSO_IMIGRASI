import React, { useEffect, useState } from 'react';
import { FaExclamationTriangle, FaInfoCircle } from 'react-icons/fa';
import { keDate } from '@/utils/nilai';
import { STATUS } from '@/utils/uiTokens';
import { namaPeriode } from '../../../makPohon';
import { lpjLainBelumDibayar } from '../../services/realisasiDb';
import { formatTanggalDate } from '../../utils/formatTanggal';
import { rupiah } from '../../utils/lpjLogic';

const KOTAK = 'flex items-start gap-2 px-3 py-2 rounded-lg border text-xs';
const INFO = `${KOTAK} ${STATUS.infoBg} ${STATUS.infoBorder} ${STATUS.infoInk}`;
const PERINGATAN = `${KOTAK} ${STATUS.warnBg} ${STATUS.warnBorder} ${STATUS.warnInk}`;

/**
 * Asal POK Terakhir (versi MAK & periode data SAKTI) + peringatan sebelum verifikasi selesai: Item
 * yang tidak ada di versi yang berlaku, dan LPJ lain di Item yang sama yang belum dibayar.
 * @param {{ pack: object, nom: object, versi: object|null }} props  nom = nominalBerkas()
 */
export default function CatatanSakti({ pack, nom, versi }) {
  const [lain, setLain] = useState([]);
  const kode = nom.lines.map((l) => l.kode).join('|');
  useEffect(() => {
    let batal = false;
    lpjLainBelumDibayar(pack, kode.split('|'))
      .then((daftar) => !batal && setLain(daftar))
      // Hanya catatan tambahan: verifikasi tetap bisa dilanjutkan tanpa daftar ini
      .catch(() => !batal && setLain([]));
    return () => {
      batal = true;
    };
    // Cukup diperiksa ulang bila Item-nya berganti
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pack.id, kode]);

  const sumber = versi?.sumber;
  const diunggah = keDate(sumber?.diunggahPada);
  const tanpaPok = nom.lines.filter((l) => l.pok == null).length;
  return (
    <div className="flex flex-col gap-2">
      {versi && (
        <div className={INFO}>
          <FaInfoCircle size={13} className="shrink-0 mt-px" />
          <span>
            POK Terakhir dari MAK <strong>{versi.nama}</strong>
            {sumber
              ? ` · data SAKTI periode ${namaPeriode(sumber.periode)}${diunggah ? `, diunggah ${formatTanggalDate(diunggah)}` : ''}`
              : ' · angka diisi manual di MAK Setup'}
          </span>
        </div>
      )}
      {!versi && (
        <div role="status" className={PERINGATAN}>
          <FaExclamationTriangle size={12} className="shrink-0 mt-0.5" />
          <span>
            Belum ada versi MAK yang aktif untuk tahun anggaran {pack.tahunAnggaran}, jadi POK
            Terakhir kosong. Aktifkan versinya di MAK Setup.
          </span>
        </div>
      )}
      {versi && tanpaPok > 0 && (
        <div role="status" className={PERINGATAN}>
          <FaExclamationTriangle size={12} className="shrink-0 mt-0.5" />
          <span>
            {tanpaPok} item tidak ada di {versi.nama}, jadi POK Terakhirnya kosong. Ganti itemnya
            atau isi POK lewat tombol Edit.
          </span>
        </div>
      )}
      {lain.length > 0 && (
        <div role="status" className={PERINGATAN}>
          <FaExclamationTriangle size={12} className="shrink-0 mt-0.5" />
          <span>
            Ada {lain.length} LPJ lain di item yang sama yang belum dibayar, jadi mungkin belum
            mengurangi POK Terakhir:{' '}
            {lain.map((l) => `${l.nomorLpj} (${rupiah(l.jumlah)})`).join(', ')}.
          </span>
        </div>
      )}
    </div>
  );
}
