import React, { useEffect, useState } from 'react';
import {
  FaBold,
  FaIndent,
  FaItalic,
  FaListOl,
  FaListUl,
  FaOutdent,
  FaRedo,
  FaRemoveFormat,
  FaUnderline,
  FaUndo,
} from 'react-icons/fa';
import { T } from '@/utils/uiTokens';

/** Elemen tempat kursor berada, bila di dalam salah satu EditorKertas. */
function posisiKursor() {
  const sel = window.getSelection();
  let node = sel?.anchorNode;
  // Kursor bisa menunjuk "di antara anak" sebuah elemen (mis. sesudah daftar dibuat di isian
  // kosong, kursor ada di wadah editor): pakai anak di posisi itu.
  if (node?.nodeType === 1 && node.childNodes[sel.anchorOffset]) {
    node = node.childNodes[sel.anchorOffset];
  }
  const el = node?.nodeType === 1 ? node : node?.parentElement;
  const editor = el?.closest('[data-editor-kertas]');
  return editor ? { el, editor } : null;
}

/** Elemen <ol>/<ul> tempat kursor berada. */
const wadahDaftar = (el) => el.closest('li')?.parentElement || (el.matches('ol, ul') ? el : null);

/** Jenis daftar di posisi kursor: 'butir' | 'angka' | 'huruf' | null. */
function daftarDi(el) {
  const daftar = wadahDaftar(el);
  if (!daftar) return null;
  if (daftar.tagName === 'UL') return 'butir';
  return daftar.getAttribute('type') === 'a' ? 'huruf' : 'angka';
}

const KOSONG = { aktif: false, b: false, i: false, u: false, daftar: null };

function bacaStatus() {
  const pos = posisiKursor();
  if (!pos) return KOSONG;
  return {
    aktif: true,
    b: document.queryCommandState('bold'),
    i: document.queryCommandState('italic'),
    u: document.queryCommandState('underline'),
    daftar: daftarDi(pos.el),
  };
}

/** Kabari editor bahwa isinya berubah di luar perintah browser (atribut jenis daftar). */
const kabari = (editor) => editor.dispatchEvent(new Event('input', { bubbles: true }));

/** Atur jenis daftar di posisi kursor; klik jenis yang sama = kembali jadi paragraf. */
function aturDaftar(jenis) {
  const pos = posisiKursor();
  if (!pos) return;
  const kini = daftarDi(pos.el);
  if (kini === jenis) {
    document.execCommand(jenis === 'butir' ? 'insertUnorderedList' : 'insertOrderedList');
    return;
  }
  if (jenis === 'butir') {
    document.execCommand('insertUnorderedList');
    return;
  }
  if (kini !== 'angka' && kini !== 'huruf') document.execCommand('insertOrderedList');
  const baru = posisiKursor();
  const ol = baru && wadahDaftar(baru.el);
  if (ol?.tagName !== 'OL') return;
  if (jenis === 'huruf') ol.setAttribute('type', 'a');
  else ol.removeAttribute('type');
  kabari(baru.editor);
}

/**
 * Bilah format untuk semua EditorKertas di halaman (menempel di atas saat digulir). Tombol
 * memakai onMouseDown + preventDefault supaya kursor tetap di isian yang sedang diketik.
 */
export default function BilahFormat() {
  const [st, setSt] = useState(KOSONG);

  useEffect(() => {
    const perbarui = () => setSt(bacaStatus());
    document.addEventListener('selectionchange', perbarui);
    return () => document.removeEventListener('selectionchange', perbarui);
  }, []);

  const jalankan = (aksi) => (e) => {
    e.preventDefault();
    if (!posisiKursor()) return;
    aksi();
    setSt(bacaStatus());
  };

  const tombol = (judul, Ikon, aksi, aktif = false, mati = false) => (
    <button
      key={judul}
      type="button"
      title={judul}
      aria-label={judul}
      aria-pressed={aktif}
      disabled={!st.aktif || mati}
      onMouseDown={jalankan(aksi)}
      className={`w-9 h-8 inline-flex items-center justify-center shrink-0 border-l first:border-l-0 ${T.border} disabled:opacity-40 disabled:cursor-not-allowed transition-colors duration-150 ${
        aktif ? `${T.surface2} text-[#0f2040] dark:text-[#7DB6F3]` : `${T.surface} ${T.ink2}`
      } enabled:hover:bg-[#F3F5F8] dark:enabled:hover:bg-[#16243A]`}
    >
      {typeof Ikon === 'string' ? (
        <span className="text-[12.5px] font-bold">{Ikon}</span>
      ) : (
        <Ikon size={13} />
      )}
    </button>
  );

  const grup = (isi) => (
    <div className={`inline-flex rounded-lg border overflow-hidden ${T.border}`}>{isi}</div>
  );
  const perintah = (cmd) => () => document.execCommand(cmd);
  const diDaftar = !!st.daftar;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {grup([
        tombol('Tebal (Ctrl+B)', FaBold, perintah('bold'), st.b),
        tombol('Miring (Ctrl+I)', FaItalic, perintah('italic'), st.i),
        tombol('Garis bawah (Ctrl+U)', FaUnderline, perintah('underline'), st.u),
      ])}
      {grup([
        tombol('Daftar butir', FaListUl, () => aturDaftar('butir'), st.daftar === 'butir'),
        tombol(
          'Daftar bernomor 1, 2, 3',
          FaListOl,
          () => aturDaftar('angka'),
          st.daftar === 'angka',
        ),
        tombol('Daftar huruf a, b, c', 'a.', () => aturDaftar('huruf'), st.daftar === 'huruf'),
      ])}
      {grup([
        tombol(
          'Turunkan tingkat butir (Shift+Tab)',
          FaOutdent,
          perintah('outdent'),
          false,
          !diDaftar,
        ),
        tombol('Naikkan tingkat butir (Tab)', FaIndent, perintah('indent'), false, !diDaftar),
      ])}
      {grup([
        tombol('Urungkan (Ctrl+Z)', FaUndo, perintah('undo')),
        tombol('Ulangi (Ctrl+Y)', FaRedo, perintah('redo')),
        tombol('Hapus format', FaRemoveFormat, perintah('removeFormat')),
      ])}
      {!st.aktif && (
        <span className={`text-[11.5px] ${T.inkMuted}`}>
          Klik salah satu bagian kertas untuk mulai menulis
        </span>
      )}
    </div>
  );
}
