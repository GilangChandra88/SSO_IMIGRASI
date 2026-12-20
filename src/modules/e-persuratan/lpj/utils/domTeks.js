/**
 * Jembatan isi editor `contentEditable` ↔ teks bertanda (`@/utils/teksBerformat`). Isi editor
 * selalu dibangun dengan createElement/textContent (tanpa innerHTML), lalu dibaca kembali dengan
 * menelusuri pohon DOM, jadi tag apa pun yang tertempel di editor tidak pernah ikut tersimpan.
 */

const TAG_BLOK = new Set([
  'DIV',
  'P',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'BLOCKQUOTE',
  'PRE',
  'TABLE',
  'TR',
]);

/** Gaya dari elemen bergaya inline (mis. hasil tempel atau styleWithCSS). */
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

/** Isi editor → daftar blok { jenis, tingkat, penanda, isi }. */
export function domKeBlok(akar) {
  const blok = [];
  let kini = null;
  const tutup = () => {
    kini = null;
  };

  function teks(nilai, ctx) {
    const isi = nilai.replace(/[\n\r\t\u00a0]/g, ' ');
    if (!kini && !isi.trim()) return;
    if (!kini) {
      kini = ctx.daftar
        ? { jenis: 'li', tingkat: ctx.daftar.tingkat, penanda: ctx.daftar.penanda, isi: [] }
        : { jenis: 'p', tingkat: 0, isi: [] };
      blok.push(kini);
    }
    const akhir = kini.isi[kini.isi.length - 1];
    const sama = (a, b) => !!a.b === !!b.b && !!a.i === !!b.i && !!a.u === !!b.u;
    if (akhir && sama(akhir, ctx.gaya)) akhir.teks += isi;
    else kini.isi.push({ teks: isi, b: !!ctx.gaya.b, i: !!ctx.gaya.i, u: !!ctx.gaya.u });
  }

  function telusur(node, ctx) {
    if (node.nodeType === 3) {
      teks(node.nodeValue || '', ctx);
      return;
    }
    if (node.nodeType !== 1) return;
    const tag = node.tagName;
    if (tag === 'BR') {
      tutup();
      return;
    }
    if (tag === 'UL' || tag === 'OL') {
      tutup();
      const daftar = {
        tingkat: ctx.daftar ? Math.min(ctx.daftar.tingkat + 1, 4) : 0,
        penanda: tag === 'UL' ? 'butir' : node.getAttribute('type') === 'a' ? 'huruf' : 'angka',
      };
      node.childNodes.forEach((anak) => {
        tutup();
        telusur(anak, { ...ctx, daftar });
      });
      tutup();
      return;
    }
    if (tag === 'LI' || TAG_BLOK.has(tag)) {
      tutup();
      node.childNodes.forEach((anak) => telusur(anak, ctx));
      tutup();
      return;
    }
    const gaya = gayaElemen(node, ctx.gaya);
    node.childNodes.forEach((anak) => telusur(anak, { ...ctx, gaya }));
  }

  akar.childNodes.forEach((anak) => telusur(anak, { gaya: {}, daftar: null }));
  // Rapikan spasi di awal & akhir setiap blok
  blok.forEach((b) => {
    if (b.isi.length) {
      b.isi[0].teks = b.isi[0].teks.replace(/^\s+/, '');
      const z = b.isi[b.isi.length - 1];
      z.teks = z.teks.replace(/\s+$/, '');
    }
  });
  return blok.filter((b) => b.isi.some((p) => p.teks));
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

/** Daftar blok → isi editor (isi lama diganti seluruhnya). */
export function blokKeDom(akar, blok) {
  akar.replaceChildren();
  const tumpuk = []; // { tingkat, penanda, el, liAkhir }
  blok.forEach((b) => {
    if (b.jenis !== 'li') {
      tumpuk.length = 0;
      const div = document.createElement('div');
      b.isi.forEach((p) => div.appendChild(nodePotongan(p)));
      akar.appendChild(div);
      return;
    }
    let atas = tumpuk[tumpuk.length - 1];
    while (
      atas &&
      (atas.tingkat > b.tingkat || (atas.tingkat === b.tingkat && atas.penanda !== b.penanda))
    ) {
      tumpuk.pop();
      atas = tumpuk[tumpuk.length - 1];
    }
    if (!atas || atas.tingkat < b.tingkat) {
      const tingkat = atas ? atas.tingkat + 1 : 0;
      const el = document.createElement(b.penanda === 'butir' ? 'ul' : 'ol');
      if (b.penanda === 'huruf') el.setAttribute('type', 'a');
      (atas?.liAkhir || akar).appendChild(el);
      atas = { tingkat, penanda: b.penanda, el, liAkhir: null };
      tumpuk.push(atas);
    }
    const li = document.createElement('li');
    b.isi.forEach((p) => li.appendChild(nodePotongan(p)));
    atas.el.appendChild(li);
    atas.liAkhir = li;
  });
}
