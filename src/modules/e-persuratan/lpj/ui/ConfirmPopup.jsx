import React, { useState } from 'react';
import { FaCheck, FaCircleNotch, FaExclamationTriangle } from 'react-icons/fa';
import Modal from '@/components/Modal';
import { BTN, FONT, T } from '@/utils/uiTokens';
import { ANIM } from '@/utils/animasi';

/**
 * "Tandai X selesai?" — konfirmasi sebelum sebuah fase ditandai selesai. Fase yang selesai masih
 * bisa diedit sampai berkas diarsip Keuangan. `pesan` (opsional) menggantikan keterangan bawaan.
 * Selama `busy`, tombol yang ditekan memutar ikon memuat; `teksProses` = tulisannya untuk "Ya".
 */
export default function ConfirmPopup({
  docLabel = 'Surat Perintah',
  pesan,
  teksProses = 'Menyimpan…',
  onYes,
  onNo,
  busy,
}) {
  const [ditekan, setDitekan] = useState(''); // 'ya' | 'tidak'
  const prosesYa = busy && ditekan === 'ya';
  const prosesTidak = busy && ditekan === 'tidak';

  function ya() {
    setDitekan('ya');
    onYes();
  }
  function tidak() {
    setDitekan('tidak');
    onNo();
  }

  return (
    <Modal
      widthClass="max-w-[420px]"
      onClose={busy ? undefined : tidak}
      labelledBy="judul-konfirmasi"
    >
      <div className="flex gap-3.5 px-6 pt-6">
        <div
          className={`w-[42px] h-[42px] shrink-0 rounded-full bg-[#fef9c3] text-[#92400e] flex items-center justify-center ${ANIM.meletup} motion-safe:delay-100`}
        >
          <FaExclamationTriangle size={18} />
        </div>
        <div>
          <h3
            id="judul-konfirmasi"
            className={`${FONT.head} font-bold text-base text-[#0a1628] dark:text-[#EAF0F8]`}
          >
            Tandai {docLabel} selesai?
          </h3>
          <p className={`mt-1.5 text-[13px] leading-[1.55] ${T.inkMuted}`}>
            {pesan || (
              <>
                Fase berikutnya akan terbuka. {docLabel} masih bisa diedit lewat tombol{' '}
                <strong>Edit</strong> di Detail LPJ sampai berkas diarsip Keuangan.
              </>
            )}
          </p>
        </div>
      </div>
      <div className="flex justify-end gap-2 px-6 pt-5 pb-6">
        <button type="button" className={BTN.ghost} onClick={tidak} disabled={busy}>
          {prosesTidak && <FaCircleNotch size={12} className="animate-spin" />}
          {prosesTidak ? 'Menyimpan…' : 'Tidak'}
        </button>
        <button type="button" className={BTN.primaryDark} onClick={ya} disabled={busy}>
          {prosesYa ? <FaCircleNotch size={12} className="animate-spin" /> : <FaCheck size={12} />}
          {prosesYa ? teksProses : 'Ya, Tandai Selesai'}
        </button>
      </div>
    </Modal>
  );
}
