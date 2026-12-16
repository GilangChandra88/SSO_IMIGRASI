import React, { useLayoutEffect, useRef, useState } from 'react';
import { FONT, T } from '@/utils/uiTokens';
import { formatRupiah } from './hierarkiUtils';

const MAKS_DIGIT = 13;

/** Teks apa pun → angka mentah '2626770' / '-634' / '' ('-' saja = minus yang belum diisi angkanya). */
function keMentah(teks, bolehMinus) {
  const digit = teks
    .replace(/\D/g, '')
    .replace(/^0+(?=\d)/, '')
    .slice(0, MAKS_DIGIT);
  return (bolehMinus && /^\s*[-−]/.test(teks) ? '-' : '') + digit;
}

const keTampil = (mentah) => {
  const digit = mentah.replace('-', '');
  return (mentah.startsWith('-') ? '-' : '') + (digit && formatRupiah(digit));
};

/**
 * Isian rupiah: awalan "Rp" dan titik ribuan muncul sambil mengetik ('2626770' → Rp 2.626.770).
 * Kursor dijaga di belakang angka yang sama, jadi angka di tengah bisa diubah. Hasil salinan
 * berdesimal ('2.626.770,00') dibaca tanpa desimalnya.
 * @param {string|number} value  angka mentah tanpa titik
 * @param {(mentah: string) => void} onChange
 * @param {boolean} [bolehMinus]
 */
export default function InputRupiah({ value, onChange, bolehMinus = false, className, ...lain }) {
  const ref = useRef(null);
  const digitKiri = useRef(null); // banyaknya angka di kiri kursor setelah perubahan terakhir
  const [, gambarUlang] = useState(0);

  useLayoutEffect(() => {
    if (digitKiri.current === null || !ref.current) return;
    const teks = ref.current.value;
    let sisa = digitKiri.current;
    let i = 0;
    while (i < teks.length && (sisa > 0 || teks[i] === '-')) {
      if (/\d/.test(teks[i])) sisa--;
      i++;
    }
    digitKiri.current = null;
    ref.current.setSelectionRange(i, i);
  });

  const terapkan = (teks, kursor) => {
    digitKiri.current = teks.slice(0, kursor).replace(/\D/g, '').length;
    gambarUlang((n) => n + 1); // menghapus titik tidak mengubah nilai, tetapi kursor tetap pindah
    onChange(keMentah(teks, bolehMinus));
  };

  const tempel = (e) => {
    const asli = e.clipboardData.getData('text').trim();
    const bulat = asli.replace(/[.,]\d{1,2}$/, '');
    if (bulat === asli) return;
    e.preventDefault();
    const { value: kini, selectionStart, selectionEnd } = e.currentTarget;
    const kiri = kini.slice(0, selectionStart) + bulat;
    terapkan(kiri + kini.slice(selectionEnd), kiri.length);
  };

  return (
    <div className="relative">
      <span
        className={`absolute left-[13px] inset-y-0 flex items-center pointer-events-none text-sm ${FONT.mono} ${T.inkMuted}`}
        aria-hidden="true"
      >
        Rp
      </span>
      <input
        {...lain}
        ref={ref}
        type="text"
        // Papan angka iPhone tidak punya tanda minus
        inputMode={bolehMinus ? 'text' : 'numeric'}
        autoComplete="off"
        className={`${className} ${FONT.mono} pl-[42px]`}
        value={keTampil(keMentah(String(value ?? ''), bolehMinus))}
        onChange={(e) => terapkan(e.target.value, e.target.selectionStart)}
        onPaste={tempel}
      />
    </div>
  );
}
