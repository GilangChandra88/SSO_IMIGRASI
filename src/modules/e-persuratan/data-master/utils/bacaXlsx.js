/**
 * Pembaca .xlsx kecil tanpa library: ZIP dibongkar dengan DecompressionStream bawaan browser, lalu
 * isi sel diambil dari XML lembar kerja. Cukup untuk laporan SAKTI (teks & angka; rumus dibaca dari
 * nilai tersimpannya). Murni JavaScript tanpa DOM, jadi bisa diuji di Node.
 */

const MAKS_BONGKAR = 60 * 1024 * 1024; // satu bagian ZIP; laporan SAKTI ±1 MB
const galat = (pesan) => Object.assign(new Error(pesan), { pesan });

/** Direktori pusat ZIP → Map nama → { mulai, ukuran, metode, waktu }. */
function daftarZip(dv) {
  const min = Math.max(0, dv.byteLength - 22 - 65535);
  let p = dv.byteLength - 22;
  while (p >= min && dv.getUint32(p, true) !== 0x06054b50) p -= 1;
  if (p < min || p < 0) throw galat('Berkas rusak atau bukan Excel (.xlsx).');
  const jumlah = dv.getUint16(p + 10, true);
  let q = dv.getUint32(p + 16, true);
  const teks = new TextDecoder();
  const isi = new Map();
  for (let i = 0; i < jumlah; i += 1) {
    if (dv.getUint32(q, true) !== 0x02014b50) throw galat('Berkas Excel rusak.');
    const [pNama, pLain, pCatatan] = [28, 30, 32].map((o) => dv.getUint16(q + o, true));
    const lokal = dv.getUint32(q + 42, true);
    const nama = teks.decode(new Uint8Array(dv.buffer, dv.byteOffset + q + 46, pNama));
    isi.set(nama.replace(/^\//, ''), {
      mulai: lokal + 30 + dv.getUint16(lokal + 26, true) + dv.getUint16(lokal + 28, true),
      ukuran: dv.getUint32(q + 20, true),
      metode: dv.getUint16(q + 10, true),
      jam: dv.getUint16(q + 12, true),
      tanggal: dv.getUint16(q + 14, true),
    });
    q += 46 + pNama + pLain + pCatatan;
  }
  return isi;
}

async function bongkar(dv, e) {
  const data = new Uint8Array(dv.buffer, dv.byteOffset + e.mulai, e.ukuran);
  if (e.metode === 0) return new TextDecoder().decode(data);
  if (e.metode !== 8) throw galat('Berkas Excel memakai kompresi yang tidak dikenal.');
  const pembaca = new Blob([data])
    .stream()
    .pipeThrough(new DecompressionStream('deflate-raw'))
    .getReader();
  const teks = new TextDecoder();
  let hasil = '';
  let total = 0;
  for (;;) {
    const { done, value } = await pembaca.read();
    if (done) return hasil + teks.decode();
    total += value.length;
    if (total > MAKS_BONGKAR) {
      pembaca.cancel();
      throw galat('Isi berkas Excel terlalu besar.');
    }
    hasil += teks.decode(value, { stream: true });
  }
}

const ENTITAS = { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' };
const teksXml = (s) =>
  s.replace(/&(?:#x([\da-f]+)|#(\d+)|(lt|gt|quot|apos|amp));/gi, (_, hex, des, nama) =>
    nama ? ENTITAS[nama.toLowerCase()] : String.fromCodePoint(hex ? parseInt(hex, 16) : +des),
  );
/** Gabungan semua <t> di dalam satu sel/teks bersama (panduan ucapan <rPh> dilewati). */
const isiTeks = (xml) =>
  [...xml.replace(/<rPh[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)]
    .map((m) => teksXml(m[1]))
    .join('');
const atribut = (s, nama) => new RegExp(`(?:^|\\s)${nama}="([^"]*)"`).exec(s)?.[1];

/** XML lembar → [{ r: nomor baris, sel: [{ kolom: 'A', nilai: string|number }] }] (sel kosong dilewati). */
function barisLembar(xml, bersama) {
  const hasil = [];
  let r = 0;
  for (const m of xml.matchAll(/<row(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    r = Number(atribut(m[1] || '', 'r')) || r + 1;
    const sel = [];
    for (const c of (m[2] || '').matchAll(/<c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const tipe = atribut(c[1] || '', 't') || 'n';
      const v = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/.exec(c[2] || '')?.[1];
      let nilai;
      if (tipe === 'inlineStr') nilai = isiTeks(c[2] || '');
      else if (v === undefined) continue;
      else if (tipe === 's') nilai = bersama[Number(v)] ?? '';
      else nilai = tipe === 'n' ? Number(v) : teksXml(v);
      if (nilai === '' || Number.isNaN(nilai)) continue;
      sel.push({ kolom: /^[A-Z]+/.exec(atribut(c[1] || '', 'r') || '')?.[0] || '', nilai });
    }
    hasil.push({ r, sel });
  }
  return hasil;
}

/** Waktu simpan satu bagian ZIP → 'YYYY-MM-DD HH:mm'; '' bila tidak dicatat (penanda 1980). */
function waktuZip({ jam, tanggal }) {
  const tahun = 1980 + (tanggal >> 9);
  if (tahun === 1980) return '';
  const dua = (n) => String(n).padStart(2, '0');
  return `${tahun}-${dua((tanggal >> 5) & 15)}-${dua(tanggal & 31)} ${dua(jam >> 11)}:${dua((jam >> 5) & 63)}`;
}

/**
 * @param {ArrayBuffer} buffer  isi berkas .xlsx
 * @returns {Promise<{ lembar: { r: number, sel: { kolom: string, nilai: string|number }[] }[][], waktu: string }>}
 *   lembar = baris tiap lembar kerja; waktu = kapan berkas dibuat program pembuatnya
 */
export async function bacaXlsx(buffer) {
  const dv = new DataView(buffer);
  if (dv.byteLength >= 8 && dv.getUint32(0) === 0xd0cf11e0) {
    throw galat('Ini Excel format lama (.xls). Unduh laporannya dalam bentuk .xlsx.');
  }
  if (dv.byteLength < 22 || dv.getUint32(0, true) !== 0x04034b50) {
    throw galat('Berkas ini bukan Excel (.xlsx).');
  }
  const zip = daftarZip(dv);
  const nama = [...zip.keys()]
    .filter((n) => /^xl\/worksheets\/[^/]+\.xml$/.test(n))
    .sort((a, b) => a.localeCompare(b, 'id', { numeric: true }));
  if (!nama.length) throw galat('Berkas ini bukan Excel (.xlsx) atau tidak berisi lembar kerja.');
  const bersama = zip.has('xl/sharedStrings.xml')
    ? [
        ...(await bongkar(dv, zip.get('xl/sharedStrings.xml'))).matchAll(
          /<si(?:\s[^>]*)?(?:\/>|>([\s\S]*?)<\/si>)/g,
        ),
      ].map((m) => isiTeks(m[1] || ''))
    : [];
  const lembar = [];
  for (const n of nama) lembar.push(barisLembar(await bongkar(dv, zip.get(n)), bersama));
  return { lembar, waktu: waktuZip(zip.get(nama[0])) };
}
