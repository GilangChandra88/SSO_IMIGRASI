import React, { useState } from 'react';
import { FaTimes } from 'react-icons/fa';
import Modal from '@/components/Modal';
import { ADMIN, STATUS } from '@/utils/uiTokens';
import { useDaftarVersiMak } from '../../useVersiMak';
import IsianVersi, { galatVersi, versiBaru } from './IsianVersi';

/**
 * Jendela "Copy Versi" (MakCopyModal purwarupa): salin isi versi terpilih menjadi versi baru, di
 * tahun yang sama (dasar revisi manual, realisasi ikut) atau di tahun lain (realisasi mulai dari 0).
 * @param {{ versi: object, tahunMin: number, tahunMaks: number, sibuk: boolean, onClose: () => void,
 *   onSubmit: (isian: { tahun: number, nama: string, berlakuMulai: string }) => void }} props
 */
export default function MakCopyModal({ versi, tahunMin, tahunMaks, onClose, onSubmit, sibuk }) {
  const dari = versi.tahunAnggaran;
  const [ke, setKe] = useState(String(dari + 1));
  const tahun = /^\d{4}$/.test(ke) && +ke >= tahunMin && +ke <= tahunMaks ? Number(ke) : null;
  const { daftar, memuat } = useDaftarVersiMak(tahun);
  // Isian mengikuti tahun tujuan sampai disentuh pengguna
  const [sentuh, setSentuh] = useState(null);
  const isian = sentuh?.tahun === tahun ? sentuh.isian : versiBaru(tahun || dari + 1, daftar);
  const galat = !tahun
    ? `Isi tahun tujuan ${tahunMin}–${tahunMaks}, mis. ${dari + 1}.`
    : galatVersi(isian, tahun);

  return (
    <Modal onClose={sibuk ? undefined : onClose} labelledBy="judul-copy-tahun">
      <form
        className={ADMIN.modalBody}
        onSubmit={(e) => {
          e.preventDefault();
          if (galat || memuat) return;
          onSubmit({
            tahun,
            nama: isian.nama.trim(),
            berlakuMulai: isian.aktif ? isian.berlakuMulai : '',
          });
        }}
      >
        <div className="flex justify-between items-start gap-3 mb-0.5">
          <h3 id="judul-copy-tahun" className={ADMIN.modalTitle}>
            Copy Versi MAK
          </h3>
          <button
            type="button"
            className={ADMIN.modalClose}
            aria-label="Tutup"
            onClick={onClose}
            disabled={sibuk}
          >
            <FaTimes size={15} />
          </button>
        </div>
        <p className={ADMIN.modalSub}>
          Salin seluruh isi yang aktif (Program sampai Item beserta Pagu) menjadi versi baru.
          Realisasi ikut hanya bila tahunnya sama.
        </p>
        <div className="flex flex-col gap-[18px]">
          <div>
            <span className={ADMIN.label}>Versi Sumber</span>
            <div className={ADMIN.kodeFixed}>
              {dari} · {versi.nama}
            </div>
          </div>
          <div>
            <label className={ADMIN.label} htmlFor="copy-ke">
              Tahun Anggaran Tujuan
            </label>
            <input
              id="copy-ke"
              className={ADMIN.input}
              type="text"
              inputMode="numeric"
              maxLength={4}
              value={ke}
              onChange={(e) => setKe(e.target.value.replace(/\D/g, ''))}
              autoFocus
            />
          </div>
          {tahun && (
            <IsianVersi
              nilai={isian}
              ubah={(baru) => setSentuh({ tahun, isian: baru })}
              tahun={tahun}
            />
          )}
          {galat && <p className={`text-xs ${STATUS.critInk}`}>{galat}</p>}
        </div>
        <div className={ADMIN.modalActions}>
          <button type="button" className={ADMIN.btnGhost} onClick={onClose} disabled={sibuk}>
            Batal
          </button>
          <button type="submit" className={ADMIN.btnSolid} disabled={sibuk || memuat || !!galat}>
            {sibuk ? 'Menyalin...' : 'Copy Sekarang'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
