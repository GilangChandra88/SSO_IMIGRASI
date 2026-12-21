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
import { API_EDITOR } from '../utils/domTeks';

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

const KOSONG = {
  aktif: false,
  b: false,
  i: false,
  u: false,
  daftar: null,
  jenis: null,
  urung: false,
  ulang: false,
};

/** Baris (blok) tempat kursor berada di editor. */
const barisDi = (pos) => {
  let el = pos.el;
  while (el && el.parentElement !== pos.editor) el = el.parentElement;
  return el && el.parentElement === pos.editor ? el : null;
};

function bacaStatus() {
  const pos = posisiKursor();
  if (!pos) return KOSONG;
  const baris = barisDi(pos);
  const jenis = baris?.dataset.jenis || null;
  const api = API_EDITOR.get(pos.editor);
  return {
    aktif: true,
    b: document.queryCommandState('bold'),
    i: document.queryCommandState('italic'),
    u: document.queryCommandState('underline'),
    daftar: jenis === 'li' ? baris.dataset.penanda : null,
    jenis,
    urung: !!api?.bisaUrung(),
    ulang: !!api?.bisaUlang(),
  };
}

/** API editor yang sedang difokus (lihat EditorKertas). */
const apiKini = () => {
  const pos = posisiKursor();
  return pos ? API_EDITOR.get(pos.editor) : null;
};

/**
 * Bilah format untuk semua EditorKertas di halaman (menempel di atas saat digulir). Tombol
 * memakai onMouseDown + preventDefault supaya kursor tetap di isian yang sedang diketik. Daftar,
 * tingkat, dan Urungkan/Ulangi dijalankan editor sendiri (editorBlok.js); tebal/miring/garis
 * bawah memakai perintah browser.
 */
export default function BilahFormat() {
  const [st, setSt] = useState(KOSONG);

  useEffect(() => {
    const perbarui = () => setSt(bacaStatus());
    document.addEventListener('selectionchange', perbarui);
    document.addEventListener('input', perbarui); // mis. Urungkan jadi bisa dipakai
    return () => {
      document.removeEventListener('selectionchange', perbarui);
      document.removeEventListener('input', perbarui);
    };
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
  const lewatApi = (fn) => () => {
    const api = apiKini();
    if (api) fn(api);
  };
  const daftar = (jenis) => lewatApi((api) => api.daftar(jenis));
  // Butir & paragraf lanjutan bisa digeser tingkatnya
  const diDaftar = st.jenis === 'li' || st.jenis === 'lanjut';

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {grup([
        tombol('Tebal (Ctrl+B)', FaBold, perintah('bold'), st.b),
        tombol('Miring (Ctrl+I)', FaItalic, perintah('italic'), st.i),
        tombol('Garis bawah (Ctrl+U)', FaUnderline, perintah('underline'), st.u),
      ])}
      {grup([
        tombol('Daftar butir', FaListUl, daftar('butir'), st.daftar === 'butir'),
        tombol('Daftar bernomor 1, 2, 3', FaListOl, daftar('angka'), st.daftar === 'angka'),
        tombol('Daftar huruf a, b, c', 'a.', daftar('huruf'), st.daftar === 'huruf'),
      ])}
      {grup([
        tombol(
          'Turunkan tingkat butir (Shift+Tab)',
          FaOutdent,
          lewatApi((api) => api.tingkat(-1)),
          false,
          !diDaftar,
        ),
        tombol(
          'Naikkan tingkat butir (Tab)',
          FaIndent,
          lewatApi((api) => api.tingkat(1)),
          false,
          !diDaftar,
        ),
      ])}
      {grup([
        tombol(
          'Urungkan (Ctrl+Z)',
          FaUndo,
          lewatApi((api) => api.urung()),
          false,
          !st.urung,
        ),
        tombol(
          'Ulangi (Ctrl+Y)',
          FaRedo,
          lewatApi((api) => api.ulang()),
          false,
          !st.ulang,
        ),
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
