import { useEffect, useRef } from 'react';
import { wadahGulir } from '../../gulirPintar';

const BARIS_PX = 16; // deltaMode 1 (baris) → piksel

/**
 * Kotak bergulir (mis. pratinjau PDF) yang meneruskan gulir roda ke halaman begitu mentok, dengan
 * kecepatan yang sama. Penerusan bawaan browser dimatikan (`overscroll-contain` pada kotak)
 * karena sisa dorongan gulirnya dilempar ke halaman sekaligus sehingga halaman melompat cepat;
 * di sini setiap gerakan roda yang tidak lagi bisa dipakai kotak diteruskan apa adanya.
 * Pasang ref pada kotak ber-`overflow-y-auto overscroll-contain`.
 */
export function useGulirBersambung() {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const roda = (e) => {
      if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; // zoom / gulir mendatar
      const turun = e.deltaY > 0;
      const mentok = turun
        ? el.scrollTop + el.clientHeight >= el.scrollHeight - 1
        : el.scrollTop <= 0;
      if (!mentok || !e.deltaY) return; // kotak masih bisa digulir: biarkan bawaan
      e.preventDefault();
      const kali = e.deltaMode === 1 ? BARIS_PX : e.deltaMode === 2 ? el.clientHeight : 1;
      wadahGulir(el, { bisaGulir: false }).scrollBy({ top: e.deltaY * kali, behavior: 'auto' });
    };
    el.addEventListener('wheel', roda, { passive: false });
    return () => el.removeEventListener('wheel', roda);
  }, []);
  return ref;
}
