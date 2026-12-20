import React, { useLayoutEffect, useRef, useState } from 'react';
import { teksKosong, tulisTeks, uraiTeks } from '@/utils/teksBerformat';
import { blokKeDom, domKeBlok } from '../utils/domTeks';

// Isi editor meniru PDF Laporan Kegiatan (skala layar 4/3): paragraf rata kanan-kiri dengan
// inden baris pertama, daftar dengan penanda di kiri.
const KELAS_ISI = [
  'relative min-h-[1.4em] outline-none text-justify whitespace-pre-wrap break-words',
  '[&>div]:indent-12',
  '[&_ul]:list-disc [&_ul]:pl-6 [&_ul_ul]:list-[circle]',
  '[&_ol]:list-decimal [&_ol]:pl-6 [&_ol[type=a]]:list-[lower-alpha]',
  '[&_li]:pl-1',
].join(' ');

/**
 * Satu isian teks berformat di atas kertas Laporan Kegiatan. `value` = teks bertanda
 * (`@/utils/teksBerformat`); format diatur lewat BilahFormat (perintah browser pada isian yang
 * sedang difokus). Bingkai putus-putus = isian kosong, biru = sedang diketik, merah = galat.
 */
export default function EditorKertas({ id, label, value, onChange, placeholder, galat, maks }) {
  const ref = useRef(null);
  const terakhir = useRef(null); // nilai terakhir yang dikirim editor ini
  const [fokus, setFokus] = useState(false);

  // Bangun ulang isi hanya bila nilai datang dari luar (mis. tombol "Sunting teks otomatis")
  useLayoutEffect(() => {
    if (!ref.current || value === terakhir.current) return;
    blokKeDom(ref.current, uraiTeks(value));
    terakhir.current = value;
  }, [value]);

  const kirim = () => {
    const teks = tulisTeks(domKeBlok(ref.current));
    terakhir.current = teks;
    onChange(teks);
  };

  // Tempel selalu sebagai teks biasa: format dari aplikasi lain tidak ikut masuk
  const tempel = (e) => {
    e.preventDefault();
    const teks = e.clipboardData?.getData('text/plain') || '';
    document.execCommand('insertText', false, teks);
  };

  // Tab di dalam daftar = naik/turun tingkat butir
  const tombol = (e) => {
    if (e.key !== 'Tab') return;
    const sel = window.getSelection();
    const node = sel?.anchorNode;
    const el = node?.nodeType === 1 ? node : node?.parentElement;
    if (!el?.closest('li')) return;
    e.preventDefault();
    document.execCommand(e.shiftKey ? 'outdent' : 'indent');
  };

  const kosong = teksKosong(value);
  const panjang = String(value || '').length;
  const kepanjangan = maks && panjang > maks;
  // Kertas tetap putih di mode gelap (lembar cetak), jadi warna bingkai tidak berganti
  const bingkai =
    galat || kepanjangan
      ? 'border-[#ef4444] bg-[#fef2f2]'
      : fokus
        ? 'border-solid border-[#2A78D6] bg-[#eff6ff] shadow-[0_0_0_3px_rgba(42,120,214,.18)]'
        : kosong
          ? 'border-[#CBD3DE]'
          : 'border-transparent hover:border-[#CBD3DE]';

  return (
    <div className="mb-2">
      <div
        className={`relative -mx-2 px-2 py-1 rounded border border-dashed transition-[border-color,background-color,box-shadow] duration-150 ease-out ${bingkai}`}
      >
        {kosong && !fokus && (
          <div
            aria-hidden="true"
            className={`absolute inset-x-2 top-1 italic pointer-events-none ${galat ? 'text-[#A62D2D]' : 'text-[#687588]'}`}
          >
            {placeholder || 'Klik untuk menulis…'}
          </div>
        )}
        <div
          ref={ref}
          id={id}
          role="textbox"
          aria-multiline="true"
          aria-label={label}
          aria-invalid={galat || kepanjangan ? 'true' : undefined}
          contentEditable
          suppressContentEditableWarning
          spellCheck
          data-editor-kertas=""
          onInput={kirim}
          onPaste={tempel}
          onKeyDown={tombol}
          onFocus={() => setFokus(true)}
          onBlur={() => setFokus(false)}
          className={`${KELAS_ISI} scroll-mt-40`}
        />
      </div>
      {(galat || kepanjangan || (maks && panjang > maks * 0.9)) && (
        <div className="flex justify-between gap-3 mt-0.5 font-sans not-italic text-[11px]">
          <span className="text-[#A62D2D]">
            {kepanjangan
              ? `Terlalu panjang, maksimal ${maks.toLocaleString('id-ID')} karakter`
              : galat}
          </span>
          {maks && panjang > maks * 0.9 && (
            <span className={kepanjangan ? 'text-[#A62D2D] font-bold' : 'text-[#687588]'}>
              {panjang.toLocaleString('id-ID')}/{maks.toLocaleString('id-ID')}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
