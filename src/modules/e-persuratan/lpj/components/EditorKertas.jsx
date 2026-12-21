import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { penandaManual, teksKosong, tulisTeks, uraiTeks } from '@/utils/teksBerformat';
import {
  API_EDITOR,
  bacaBlok,
  bacaDenganKursor,
  blokBersih,
  blokKeDom,
  elemenBlok,
  kanonik,
  kursorKini,
  nomori,
  pasangKursor,
} from '../utils/domTeks';
import {
  aturDaftar,
  aturInden,
  aturRata,
  enter,
  geserTingkat,
  hapusMaju,
  hapusMundur,
  jadikanButir,
  tempel,
} from '../utils/editorBlok';

// Isi editor meniru PDF Laporan Kegiatan (skala layar 4/3). Susunan tiap baris (inden paragraf,
// kolom nomor butir, tingkat) diatur kelas pada baris itu sendiri (domTeks.js kelasBlok).
const KELAS_ISI =
  'relative min-h-[1.4em] outline-none text-justify whitespace-pre-wrap break-words [&>div+div]:mt-[3px]';

// Ctrl+Shift+huruf → perataan paragraf
const PINTASAN_RATA = { l: 'kiri', e: 'tengah', r: 'kanan', j: 'penuh' };

const MAKS_RIWAYAT = 100;
const JEDA_KETIK = 1200; // ketikan beruntun dalam jeda ini = satu langkah Urungkan

/**
 * Satu isian teks berformat di atas kertas Laporan Kegiatan. `value` = teks bertanda
 * (`@/utils/teksBerformat`). Struktur (Enter, Backspace di tepi baris, daftar, tingkat, tempel,
 * Urungkan/Ulangi) diatur editor ini sendiri lewat editorBlok.js, bukan perintah daftar browser,
 * supaya hasilnya selalu rapi dan sama dengan PDF; tebal/miring/garis bawah memakai perintah
 * browser. Bingkai putus-putus = isian kosong, biru = sedang diketik, merah = galat.
 */
export default function EditorKertas({
  id,
  label,
  value,
  onChange,
  placeholder,
  galat,
  maks,
  awal = 'angka',
}) {
  const ref = useRef(null);
  const terakhir = useRef(null); // nilai terakhir yang dikirim editor ini
  const ubahRef = useRef(onChange);
  const awalRef = useRef(awal);
  useLayoutEffect(() => {
    ubahRef.current = onChange;
    awalRef.current = awal;
  });
  const riwayat = useRef({ daftar: [], pos: -1 });
  const [fokus, setFokus] = useState(false);

  // Bangun ulang isi hanya bila nilai datang dari luar (mis. tombol "Sunting teks otomatis")
  useLayoutEffect(() => {
    const akar = ref.current;
    if (!akar || value === terakhir.current) return;
    blokKeDom(akar, uraiTeks(value, { awal }));
    terakhir.current = value;
    riwayat.current = {
      daftar: [{ blok: bacaBlok(akar), kursor: null, jenis: 'awal', waktu: 0 }],
      pos: 0,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- awal tetap per isian
  }, [value]);

  useEffect(() => {
    const akar = ref.current;
    let menyusun = false; // IME (mis. papan ketik ponsel) sedang menyusun kata

    const kirim = () => {
      const teks = tulisTeks(blokBersih(bacaBlok(akar)));
      if (teks === terakhir.current) return;
      terakhir.current = teks;
      ubahRef.current(teks);
    };

    const catat = (jenis) => {
      const r = riwayat.current;
      const kini = { blok: bacaBlok(akar), kursor: kursorKini(akar), jenis, waktu: Date.now() };
      r.daftar.length = r.pos + 1;
      const atas = r.daftar[r.pos];
      if (
        atas &&
        jenis === 'ketik' &&
        atas.jenis === 'ketik' &&
        kini.waktu - atas.waktu < JEDA_KETIK
      ) {
        r.daftar[r.pos] = kini;
      } else {
        r.daftar.push(kini);
        if (r.daftar.length > MAKS_RIWAYAT) r.daftar.shift();
        r.pos = r.daftar.length - 1;
      }
    };

    /** Terapkan operasi struktur pada model, lalu bangun ulang isi & pasang kursor. */
    const ubahModel = (op, jenis = 'struktur') => {
      const { blok, awal, akhir } = bacaDenganKursor(akar);
      const hasil = awal ? op(blok, awal, akhir) : null;
      blokKeDom(akar, hasil?.blok || blok);
      if (awal) pasangKursor(akar, hasil?.awal || awal, hasil?.awal || akhir);
      kirim();
      catat(jenis);
      return !!hasil;
    };

    const terapkan = (snap) => {
      blokKeDom(akar, snap.blok);
      if (snap.kursor) pasangKursor(akar, snap.kursor.awal, snap.kursor.akhir);
      kirim();
    };
    const urung = () => {
      const r = riwayat.current;
      if (r.pos <= 0) return;
      r.pos--;
      terapkan(r.daftar[r.pos]);
    };
    const ulang = () => {
      const r = riwayat.current;
      if (r.pos >= r.daftar.length - 1) return;
      r.pos++;
      terapkan(r.daftar[r.pos]);
    };

    /** Kursor tanpa pilihan di awal/akhir baris? → indeks baris, selain itu null. */
    const diTepi = (ujung) => {
      const sel = window.getSelection();
      if (!sel?.isCollapsed || !kanonik(akar)) return null;
      const pos = kursorKini(akar);
      if (!pos) return null;
      const el = akar.children[pos.awal.blok];
      const pjg = el.textContent.length;
      if (ujung === 'awal' ? pos.awal.offset === 0 : pos.awal.offset >= pjg) return pos.awal.blok;
      return null;
    };

    const hapusPilihan = () => {
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed) document.execCommand('delete');
    };

    const sebelumMasukan = (e) => {
      if (e.isComposing || menyusun) return;
      switch (e.inputType) {
        case 'insertParagraph':
        case 'insertLineBreak': {
          e.preventDefault();
          hapusPilihan();
          const baris = e.inputType === 'insertLineBreak';
          ubahModel((blok, awal) => enter(blok, awal, { baris }));
          break;
        }
        case 'insertText': {
          // "1. ", "a. ", "- " diketik di awal paragraf → langsung jadi butir daftar
          if (e.data !== ' ') return;
          const sel = window.getSelection();
          if (!sel?.isCollapsed || !kanonik(akar)) return;
          const pos = kursorKini(akar);
          const el = pos && akar.children[pos.awal.blok];
          if (!el || el.dataset.jenis === 'li') return;
          const depan = el.textContent.slice(0, pos.awal.offset);
          const t = penandaManual(`${depan} x`);
          if (!t || t.panjang !== depan.length + 1) return;
          e.preventDefault();
          ubahModel((blok) => jadikanButir(blok, pos.awal.blok, t.penanda, depan.length));
          break;
        }
        case 'historyUndo':
          e.preventDefault();
          urung();
          break;
        case 'historyRedo':
          e.preventDefault();
          ulang();
          break;
        case 'deleteContentBackward': {
          const k = diTepi('awal');
          if (k === null) return;
          e.preventDefault();
          ubahModel((blok) => hapusMundur(blok, k));
          break;
        }
        case 'deleteContentForward': {
          const k = diTepi('akhir');
          if (k === null) return;
          e.preventDefault();
          ubahModel((blok) => hapusMaju(blok, k));
          break;
        }
        default:
      }
    };

    // Setelah browser mengubah isi: rapikan bentuk yang tidak baku, perbarui nomor, simpan
    const masukan = (e) => {
      if (e.isComposing || menyusun) return;
      if (!kanonik(akar)) ubahModel(() => null, 'ketik');
      else {
        nomori(akar);
        kirim();
        catat(String(e.inputType || '').startsWith('format') ? 'format' : 'ketik');
      }
    };

    const tombol = (e) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && !e.altKey && (e.key === 'z' || e.key === 'Z')) {
        e.preventDefault();
        if (e.shiftKey) ulang();
        else urung();
        return;
      }
      if (mod && !e.altKey && (e.key === 'y' || e.key === 'Y')) {
        e.preventDefault();
        ulang();
        return;
      }
      const rata = mod && e.shiftKey && !e.altKey && PINTASAN_RATA[e.key.toLowerCase()];
      if (rata) {
        e.preventDefault();
        ubahModel((blok, awal, akhir) => aturRata(blok, awal.blok, akhir.blok, rata));
        return;
      }
      if (e.key !== 'Tab' || mod || e.altKey) return;
      // Tab mengatur tingkat di dalam daftar, dan memasang inden di awal paragraf yang tidak
      // menjorok; selain itu di paragraf biasa tetap berpindah isian
      const sel = window.getSelection();
      const el = sel?.anchorNode && elemenBlok(akar, sel.anchorNode);
      if (!el) return;
      if (el.dataset.jenis === 'p') {
        if (e.shiftKey || el.dataset.inden !== '0' || diTepi('awal') === null) return;
      }
      e.preventDefault();
      ubahModel((blok, awal, akhir) =>
        geserTingkat(blok, awal.blok, akhir.blok, e.shiftKey ? -1 : 1),
      );
    };

    // Tempel selalu sebagai teks biasa: format dari aplikasi lain tidak ikut masuk
    const tempelTeks = (e) => {
      e.preventDefault();
      const teks = e.clipboardData?.getData('text/plain') || '';
      if (!/[\r\n]/.test(teks.trim())) {
        document.execCommand('insertText', false, teks.replace(/\s+/g, ' '));
        return;
      }
      hapusPilihan();
      ubahModel((blok, kursor) => tempel(blok, kursor, teks, { awal: awalRef.current }));
    };

    const mulaiSusun = () => {
      menyusun = true;
    };
    const akhirSusun = () => {
      menyusun = false;
      masukan({});
    };

    // Isian kosong: pastikan ada satu baris baku tempat kursor mendarat
    const saatFokus = () => {
      if (!akar.firstChild) blokKeDom(akar, []);
    };

    akar.addEventListener('beforeinput', sebelumMasukan);
    akar.addEventListener('input', masukan);
    akar.addEventListener('keydown', tombol);
    akar.addEventListener('paste', tempelTeks);
    akar.addEventListener('compositionstart', mulaiSusun);
    akar.addEventListener('compositionend', akhirSusun);
    akar.addEventListener('focus', saatFokus);

    // Dipanggil BilahFormat untuk isian yang sedang difokus
    API_EDITOR.set(akar, {
      daftar: (jenis) =>
        ubahModel((blok, awal, akhir) => aturDaftar(blok, awal.blok, akhir.blok, jenis)),
      tingkat: (arah) =>
        ubahModel((blok, awal, akhir) => geserTingkat(blok, awal.blok, akhir.blok, arah)),
      rata: (rata) => ubahModel((blok, awal, akhir) => aturRata(blok, awal.blok, akhir.blok, rata)),
      inden: () => ubahModel((blok, awal, akhir) => aturInden(blok, awal.blok, akhir.blok)),
      urung,
      ulang,
      bisaUrung: () => riwayat.current.pos > 0,
      bisaUlang: () => riwayat.current.pos < riwayat.current.daftar.length - 1,
    });

    return () => {
      akar.removeEventListener('beforeinput', sebelumMasukan);
      akar.removeEventListener('input', masukan);
      akar.removeEventListener('keydown', tombol);
      akar.removeEventListener('paste', tempelTeks);
      akar.removeEventListener('compositionstart', mulaiSusun);
      akar.removeEventListener('compositionend', akhirSusun);
      akar.removeEventListener('focus', saatFokus);
      API_EDITOR.delete(akar);
    };
  }, []);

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
        className={`grid grid-cols-[minmax(0,1fr)] -mx-2 px-2 py-1 rounded border border-dashed transition-[border-color,background-color,box-shadow] duration-150 ease-out ${bingkai}`}
      >
        {/* Teks contoh & editor di sel yang sama: kotak setinggi teks contohnya, tidak meluber */}
        {kosong && (
          <div
            aria-hidden="true"
            className={`[grid-area:1/1] italic pointer-events-none ${fokus ? 'invisible' : ''} ${galat ? 'text-[#A62D2D]' : 'text-[#687588]'}`}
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
          onFocus={() => setFokus(true)}
          onBlur={() => setFokus(false)}
          className={`${KELAS_ISI} [grid-area:1/1] scroll-mt-40`}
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
