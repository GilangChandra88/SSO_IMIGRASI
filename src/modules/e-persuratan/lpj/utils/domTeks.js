/**
 * Jembatan isi editor `contentEditable` ↔ blok teks bertanda (`@/utils/teksBerformat`).
 *
 * Isi editor selalu berbentuk BAKU: setiap anak langsung akar = satu blok
 * `<div data-jenis="p|li|lanjut" data-tingkat data-penanda data-nomor data-rata data-inden class>`
 * (data-rata/data-inden = format paragraf itu sendiri, hanya bila bukan bawaan) berisi teks dan
 * `<b>`/`<i>`/`<u>` (plus `<br>` di akhir sebagai pengganjal baris kosong). Nomor butir (a., 1., •)
 * digambar CSS dari `data-nomor`, bukan elemen daftar browser, sehingga susunan di layar sama
 * dengan PDF. Isi dibangun dengan createElement/textContent (tanpa innerHTML); bila browser
 * mengubahnya ke bentuk lain (tempel, gabung baris, perintah format), isi dibaca ulang dengan
 * bacaBlok lalu dibangun ulang, jadi tag apa pun dari luar tidak pernah ikut tersimpan.
 */
import { TINGKAT_MAKS, menjorok, nomorButir } from '@/utils/teksBerformat';

/** Karakter penanda posisi kursor sementara (awal & akhir pilihan) saat isi dibaca ulang. */
const KURSOR_AWAL = '';
const KURSOR_AKHIR = '';

// Susunan sama dengan PDF (skala layar 4/3): nomor di kolom 18 pt (24 px), tiap tingkat menjorok
// 18 pt, paragraf berinden baris pertama 36 pt (48 px), paragraf lanjutan sejajar teks butir.
const INDEN = ['', 'ml-6', 'ml-12', 'ml-18', 'ml-24'];
const KELAS_JENIS = {
  li: 'relative pl-6 before:absolute before:left-0 before:content-[attr(data-nomor)]',
  lanjut: 'pl-6',
};

// Tanpa kelas = rata kiri-kanan dari wadahnya (text-justify)
const KELAS_RATA = { kiri: 'text-left', tengah: 'text-center', kanan: 'text-right' };

/** Kelas satu blok (dipakai juga tampilan baca-saja). */
export const kelasBlok = (b) =>
  [menjorok(b) ? 'indent-12' : '', KELAS_JENIS[b.jenis], INDEN[b.tingkat], KELAS_RATA[b.rata]]
    .filter(Boolean)
    .join(' ');

const JENIS = new Set(['p', 'li', 'lanjut']);
const PENANDA = new Set(['butir', 'angka', 'huruf']);
const TAG_BLOK = new Set([
  'DIV',
  'P',
  'LI',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'BLOCKQUOTE',
  'PRE',
  'TR',
]);

const batasTingkat = (n) => Math.max(0, Math.min(Number(n) || 0, TINGKAT_MAKS));

/** Jenis blok dari elemen baku (`data-jenis`), atau null. */
function descElemen(el) {
  const jenis = el.dataset?.jenis;
  if (!JENIS.has(jenis)) return null;
  const d = { jenis, tingkat: jenis === 'p' ? 0 : batasTingkat(el.dataset.tingkat) };
  if (jenis === 'li') d.penanda = PENANDA.has(el.dataset.penanda) ? el.dataset.penanda : 'angka';
  if (KELAS_RATA[el.dataset.rata]) d.rata = el.dataset.rata;
  if (jenis === 'p' && el.dataset.inden === '0') d.inden = false;
  return d;
}

/** Gaya dari elemen bergaya inline (mis. hasil tempel atau gabung baris). */
function gayaElemen(el, gaya) {
  const g = { ...gaya };
  const tag = el.tagName;
  if (tag === 'B' || tag === 'STRONG') g.b = true;
  if (tag === 'I' || tag === 'EM') g.i = true;
  if (tag === 'U' || tag === 'INS') g.u = true;
  const s = el.style;
  if (s) {
    const tebal = s.fontWeight;
    if (tebal === 'bold' || Number(tebal) >= 600) g.b = true;
    if (tebal === 'normal' || (Number(tebal) > 0 && Number(tebal) < 600)) g.b = false;
    if (s.fontStyle === 'italic') g.i = true;
    if (s.fontStyle === 'normal') g.i = false;
    if (String(s.textDecorationLine || s.textDecoration || '').includes('underline')) g.u = true;
  }
  return g;
}

/**
 * Isi editor (bentuk apa pun) → daftar blok MENTAH: spasi tepi dibiarkan dan blok kosong dari
 * elemen kosong tetap ada (supaya baris yang baru dibuat tidak hilang saat diketik). Untuk
 * disimpan, rapikan dulu dengan blokBersih.
 */
export function bacaBlok(akar) {
  const blok = [];
  let kini = null;
  let sesudahBr = false; // teks sesudah <br> di dalam butir = paragraf lanjutan butir itu

  const mulai = (desc) => {
    const jenis = sesudahBr && desc.jenis !== 'p' ? 'lanjut' : desc.jenis;
    kini = { jenis, tingkat: desc.tingkat, isi: [] };
    if (jenis === 'li') kini.penanda = desc.penanda;
    if (desc.rata) kini.rata = desc.rata;
    if (jenis === 'p' && desc.inden === false) kini.inden = false;
    blok.push(kini);
  };

  function teks(nilai, ctx) {
    const isi = nilai.replace(/[\n\r\t\u00a0]/g, ' ');
    if (!isi) return;
    if (!kini) mulai(ctx.desc);
    const akhir = kini.isi[kini.isi.length - 1];
    const g = ctx.gaya;
    if (akhir && !!akhir.b === !!g.b && !!akhir.i === !!g.i && !!akhir.u === !!g.u) {
      akhir.teks += isi;
    } else {
      const p = { teks: isi };
      if (g.b) p.b = true;
      if (g.i) p.i = true;
      if (g.u) p.u = true;
      kini.isi.push(p);
    }
  }

  function blokBaru(node, desc, ctx) {
    kini = null;
    sesudahBr = false;
    if (!node.textContent) {
      mulai(desc); // elemen kosong (mis. butir baru) tetap satu baris
      kini = null;
      return;
    }
    node.childNodes.forEach((anak) => telusur(anak, { ...ctx, desc }));
    kini = null;
    sesudahBr = false;
  }

  function telusur(node, ctx) {
    if (node.nodeType === 3) {
      teks(node.nodeValue || '', ctx);
      return;
    }
    if (node.nodeType !== 1) return;
    const tag = node.tagName;
    if (tag === 'BR') {
      if (kini) {
        kini = null;
        sesudahBr = true;
      }
      return;
    }
    if (tag === 'UL' || tag === 'OL') {
      const atas = ctx.desc.jenis === 'li' ? ctx.desc.tingkat + 1 : 0;
      const daftar = {
        jenis: 'li',
        tingkat: batasTingkat(atas),
        penanda: tag === 'UL' ? 'butir' : node.getAttribute('type') === 'a' ? 'huruf' : 'angka',
      };
      kini = null;
      node.childNodes.forEach((anak) => telusur(anak, { ...ctx, desc: daftar, diDaftar: true }));
      kini = null;
      return;
    }
    if (TAG_BLOK.has(tag)) {
      const desc =
        descElemen(node) || (tag === 'LI' || ctx.diDaftar ? ctx.desc : { jenis: 'p', tingkat: 0 });
      blokBaru(node, desc, { ...ctx, diDaftar: false });
      return;
    }
    const gaya = gayaElemen(node, ctx.gaya);
    node.childNodes.forEach((anak) => telusur(anak, { ...ctx, gaya }));
  }

  akar.childNodes.forEach((anak) => telusur(anak, { gaya: {}, desc: { jenis: 'p', tingkat: 0 } }));
  return blok;
}

/** Blok mentah → blok siap simpan: spasi tepi dibuang, blok tanpa tulisan dilewati. */
export function blokBersih(blok) {
  return blok
    .map((b) => {
      const isi = b.isi.map((p) => ({ ...p }));
      if (isi.length) {
        isi[0].teks = isi[0].teks.replace(/^\s+/, '');
        const z = isi[isi.length - 1];
        z.teks = z.teks.replace(/\s+$/, '');
      }
      return { ...b, isi: isi.filter((p) => p.teks) };
    })
    .filter((b) => b.isi.some((p) => p.teks.trim()));
}

const INLINE_SAH = new Set(['B', 'I', 'U']);

function inlineSah(el) {
  for (const n of el.childNodes) {
    if (n.nodeType === 3) {
      if (/[\n\r\t]/.test(n.nodeValue)) return false;
      continue;
    }
    if (n.nodeType !== 1 || !INLINE_SAH.has(n.tagName) || n.attributes.length) return false;
    if (!inlineSah(n)) return false;
  }
  return true;
}

/** true bila isi editor sudah berbentuk baku (tidak perlu dibangun ulang). */
export function kanonik(akar) {
  if (!akar.firstChild) return false;
  for (const el of akar.childNodes) {
    if (el.nodeType !== 1 || el.tagName !== 'DIV' || !descElemen(el)) return false;
    for (const n of el.childNodes) {
      if (n.nodeType === 1 && n.tagName === 'BR') {
        if (n !== el.lastChild) return false;
      } else if (n.nodeType === 1 && (!INLINE_SAH.has(n.tagName) || n.attributes.length)) {
        return false;
      } else if (n.nodeType === 1 && !inlineSah(n)) {
        return false;
      } else if (n.nodeType === 3 && /[\n\r\t]/.test(n.nodeValue)) {
        return false;
      } else if (n.nodeType !== 1 && n.nodeType !== 3) {
        return false;
      }
    }
  }
  return true;
}

/** Potongan teks berformat → node (garis bawah di luar, lalu tebal, lalu miring). */
function nodePotongan(p) {
  let node = document.createTextNode(p.teks);
  [
    ['i', 'I'],
    ['b', 'B'],
    ['u', 'U'],
  ].forEach(([g, tag]) => {
    if (!p[g]) return;
    const el = document.createElement(tag);
    el.appendChild(node);
    node = el;
  });
  return node;
}

/** Tulis atribut & kelas satu elemen blok menurut desc-nya. */
function pasangDesc(div, b) {
  div.dataset.jenis = b.jenis;
  div.dataset.tingkat = String(b.jenis === 'p' ? 0 : b.tingkat);
  if (b.jenis === 'li') div.dataset.penanda = b.penanda || 'angka';
  else delete div.dataset.penanda;
  if (b.rata) div.dataset.rata = b.rata;
  else delete div.dataset.rata;
  if (b.jenis === 'p' && b.inden === false) div.dataset.inden = '0';
  else delete div.dataset.inden;
  div.className = kelasBlok(b);
}

/** Daftar blok → isi editor baku (isi lama diganti seluruhnya); minimal satu baris kosong. */
export function blokKeDom(akar, blok) {
  const daftar = blok.length ? blok : [{ jenis: 'p', tingkat: 0, isi: [] }];
  akar.replaceChildren(
    ...daftar.map((b) => {
      const div = document.createElement('div');
      pasangDesc(div, b);
      b.isi.forEach((p) => p.teks && div.appendChild(nodePotongan(p)));
      if (!div.textContent) div.appendChild(document.createElement('br'));
      return div;
    }),
  );
  nomori(akar);
}

/** Perbarui nomor butir (`data-nomor`) sesuai urutan blok saat ini. */
export function nomori(akar) {
  const els = Array.from(akar.children);
  const desc = els.map((el) => descElemen(el) || { jenis: 'p', tingkat: 0 });
  const nomor = nomorButir(desc);
  els.forEach((el, k) => {
    if (desc[k].jenis !== 'li') {
      if (el.dataset.nomor !== undefined) delete el.dataset.nomor;
    } else if (el.dataset.nomor !== nomor[k]) {
      el.dataset.nomor = nomor[k];
    }
  });
}

// ─── Kursor ──────────────────────────────────────────────────────────────────
// Posisi kursor = { blok: indeks blok, offset: jumlah karakter dari awal blok }.

/** Elemen blok (anak langsung akar) yang memuat `node`. */
export function elemenBlok(akar, node) {
  let el = node?.nodeType === 1 ? node : node?.parentElement;
  while (el && el.parentElement !== akar) el = el.parentElement;
  return el && el.parentElement === akar ? el : null;
}

function titikKe(akar, node, offset) {
  if (node === akar) {
    const n = akar.children.length;
    return { blok: Math.max(0, Math.min(offset, n - 1)), offset: offset >= n ? Infinity : 0 };
  }
  const el = elemenBlok(akar, node);
  if (!el) return null;
  const r = document.createRange();
  r.setStart(el, 0);
  r.setEnd(node, offset);
  return { blok: Array.prototype.indexOf.call(akar.children, el), offset: r.toString().length };
}

/** Posisi pilihan saat ini di akar (pada isi baku), atau null bila kursor di luar akar. */
export function kursorKini(akar) {
  const sel = window.getSelection();
  if (!sel?.rangeCount) return null;
  const r = sel.getRangeAt(0);
  if (!akar.contains(r.startContainer) || !akar.contains(r.endContainer)) return null;
  const awal = titikKe(akar, r.startContainer, r.startOffset);
  const akhir = titikKe(akar, r.endContainer, r.endOffset);
  return awal && akhir ? { awal, akhir } : null;
}

function titikDom(akar, { blok, offset }) {
  const el = akar.children[Math.max(0, Math.min(blok, akar.children.length - 1))];
  if (!el) return [akar, 0];
  const jalan = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let sisa = offset;
  let akhir = null;
  for (let t = jalan.nextNode(); t; t = jalan.nextNode()) {
    if (sisa <= t.length) return [t, sisa];
    sisa -= t.length;
    akhir = t;
  }
  return akhir ? [akhir, akhir.length] : [el, 0];
}

/** Pasang pilihan (kursor) pada posisi blok/offset. */
export function pasangKursor(akar, awal, akhir = awal) {
  const sel = window.getSelection();
  if (!sel || !awal) return;
  const r = document.createRange();
  r.setStart(...titikDom(akar, awal));
  r.setEnd(...titikDom(akar, akhir));
  sel.removeAllRanges();
  sel.addRange(r);
}

/**
 * Baca isi editor (bentuk apa pun) beserta posisi kursornya: penanda kursor disisipkan sebagai
 * karakter sementara, isi dibaca, lalu penandanya dicari & dibuang dari blok. DOM ikut berubah
 * (penanda), jadi pemanggil WAJIB membangun ulang isi (blokKeDom) sesudahnya.
 * @returns {{ blok: object[], awal: object|null, akhir: object|null }}
 */
export function bacaDenganKursor(akar) {
  const sel = window.getSelection();
  let ada = false;
  if (sel?.rangeCount) {
    const r = sel.getRangeAt(0);
    if (akar.contains(r.startContainer) && akar.contains(r.endContainer)) {
      // Titik di akar sendiri (di antara baris) dipindah ke dalam baris terdekat, supaya
      // penanda tidak membentuk baris baru
      // Titik sesudah <br> penutup baris dipindah ke depannya (<br> itu hanya pengganjal)
      const sebelumBr = (el, off) =>
        off > 0 && off === el.childNodes.length && el.lastChild?.nodeName === 'BR'
          ? [el, off - 1]
          : [el, off];
      const keBlok = (node, off) => {
        if (node.nodeType !== 1) return [node, off];
        if (node !== akar) return sebelumBr(node, off);
        const anak = akar.childNodes[Math.min(off, akar.childNodes.length - 1)];
        if (!anak) return [akar, 0];
        const diAkhir = off >= akar.childNodes.length;
        if (anak.nodeType !== 1) return [anak, diAkhir ? anak.length : 0];
        return diAkhir ? sebelumBr(anak, anak.childNodes.length) : [anak, 0];
      };
      const a = document.createRange();
      a.setStart(...keBlok(r.startContainer, r.startOffset));
      const z = document.createRange();
      z.setStart(...keBlok(r.endContainer, r.endOffset));
      z.insertNode(document.createTextNode(KURSOR_AKHIR));
      a.insertNode(document.createTextNode(KURSOR_AWAL));
      ada = true;
    }
  }
  const blok = bacaBlok(akar);
  let awal = null;
  let akhir = null;
  if (ada) {
    blok.forEach((b, k) => {
      let n = 0;
      b.isi.forEach((p) => {
        let teks = '';
        for (const c of p.teks) {
          if (c === KURSOR_AWAL) awal = { blok: k, offset: n };
          else if (c === KURSOR_AKHIR) akhir = { blok: k, offset: n };
          else {
            teks += c;
            n++;
          }
        }
        p.teks = teks;
      });
      b.isi = b.isi.filter((p) => p.teks);
    });
  }
  return { blok, awal, akhir: akhir || awal };
}

/** Panggilan bilah format ke editor yang sedang difokus (elemen editor → API). */
export const API_EDITOR = new WeakMap();
