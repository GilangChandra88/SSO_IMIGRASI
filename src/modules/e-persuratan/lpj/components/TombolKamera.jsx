import React from 'react';
import { FaCamera } from 'react-icons/fa';
import { T } from '@/utils/uiTokens';
import { ANIM } from '@/utils/animasi';

/**
 * Tombol "Ambil Foto": membuka kamera langsung (atribut `capture`). Perlu karena Android membuka
 * galeri saja bila isian unggah memakai tipe spesifik (image/jpeg,image/png), sedangkan iPhone
 * menawarkan Kamera/Galeri. Hanya tampil di layar sentuh (`pointer-coarse`); di komputer tidak
 * ada kamera belakang. Hasil kamera berupa JPEG, jadi lolos aturan unggahan yang sama.
 */
export default function TombolKamera({
  onFiles,
  disabled = false,
  lebar = false,
  label = 'Ambil Foto',
}) {
  return (
    <label
      className={`hidden items-center justify-center gap-1.5 px-3.5 py-[7px] rounded-lg border text-[12.5px] font-semibold cursor-pointer ${ANIM.tekan} ${T.surface} ${T.ink2} ${T.border} ${lebar ? 'pointer-coarse:flex w-full mt-2' : 'pointer-coarse:inline-flex'} ${disabled ? 'opacity-60 pointer-events-none' : ''}`}
    >
      <FaCamera size={12} /> {label}
      <input
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        disabled={disabled}
        onChange={(e) => {
          onFiles(e.target.files);
          e.target.value = '';
        }}
      />
    </label>
  );
}
