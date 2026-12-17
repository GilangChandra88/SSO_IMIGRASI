import React, { useState } from 'react';
import { FaExclamationTriangle, FaTimes, FaTrashAlt } from 'react-icons/fa';
import Modal from '@/components/Modal';
import KonfirmasiHapus from '@/components/StrukturHierarki/KonfirmasiHapus';
import { tanggalIso } from '@/utils/nilai';
import { ADMIN, STATUS, T } from '@/utils/uiTokens';
import IsianVersi, { galatVersi, versiBaru } from './IsianVersi';

/**
 * Jendela "Atur Versi MAK" (nama, aktif, tanggal berlaku, hapus), atau "Versi MAK Baru" yang kosong
 * bila `versi` null.
 * @param {{ versi: object|null, tahun: number, daftar: object[], sibuk: boolean, onClose: () => void,
 *   onSimpan: (isian: { nama: string, berlakuMulai: string }) => void, onHapus: () => void }} props
 */
export default function ModalVersi({ versi, tahun, daftar, sibuk, onClose, onSimpan, onHapus }) {
  const [isian, setIsian] = useState(() =>
    versi
      ? {
          nama: versi.nama,
          aktif: !!versi.berlakuMulai,
          berlakuMulai: versi.berlakuMulai || versiBaru(tahun, daftar).berlakuMulai || tanggalIso(),
        }
      : versiBaru(tahun, daftar),
  );
  const [tanyaHapus, setTanyaHapus] = useState(false);
  const galat = galatVersi(isian, tahun);
  const aktifLain = daftar.some((v) => v.id !== versi?.id && v.berlakuMulai);

  return (
    <Modal onClose={sibuk ? undefined : onClose} labelledBy="judul-versi">
      <form
        className={ADMIN.modalBody}
        onSubmit={(e) => {
          e.preventDefault();
          if (galat) return;
          onSimpan({
            nama: isian.nama.trim(),
            berlakuMulai: isian.aktif ? isian.berlakuMulai : '',
          });
        }}
      >
        <div className="flex justify-between items-start gap-3 mb-0.5">
          <h3 id="judul-versi" className={ADMIN.modalTitle}>
            {versi ? 'Atur Versi MAK' : 'Versi MAK Baru (kosong)'}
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
          Tahun anggaran {tahun}.
          {!versi && ' Isinya ditambahkan manual atau lewat Import CSV setelah versi dibuat.'}
        </p>
        <IsianVersi nilai={isian} ubah={setIsian} tahun={tahun} fokus={!versi} />
        {versi?.berlakuMulai && !isian.aktif && !aktifLain && (
          <div className={`${ADMIN.warnBanner} mt-4 mb-0`}>
            <FaExclamationTriangle size={12} className="shrink-0 mt-0.5" />
            <span>
              Ini satu-satunya versi aktif {tahun}. Bila dinonaktifkan, LPJ {tahun} belum bisa
              memilih MAK sampai ada versi lain yang aktif.
            </span>
          </div>
        )}
        {galat && <p className={`text-xs mt-3 ${STATUS.critInk}`}>{galat}</p>}
        {versi && (
          <div className={`mt-5 pt-4 border-t ${T.border}`}>
            {versi.berlakuMulai ? (
              <p className={`text-xs ${T.inkMuted}`}>
                Untuk menghapus versi ini, nonaktifkan dan simpan dulu.
              </p>
            ) : tanyaHapus ? (
              <KonfirmasiHapus
                teks="Hapus versi ini beserta isinya?"
                onYa={onHapus}
                onBatal={() => setTanyaHapus(false)}
                busy={sibuk}
              />
            ) : (
              <button
                type="button"
                className={`inline-flex items-center gap-2 text-[12.5px] font-bold cursor-pointer hover:underline ${STATUS.critInk}`}
                onClick={() => setTanyaHapus(true)}
                disabled={sibuk}
              >
                <FaTrashAlt size={11} />
                Hapus Versi
              </button>
            )}
          </div>
        )}
        <div className={ADMIN.modalActions}>
          <button type="button" className={ADMIN.btnGhost} onClick={onClose} disabled={sibuk}>
            Batal
          </button>
          <button type="submit" className={ADMIN.btnSolid} disabled={sibuk || !!galat}>
            {sibuk ? 'Menyimpan...' : versi ? 'Simpan' : 'Buat Versi'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
