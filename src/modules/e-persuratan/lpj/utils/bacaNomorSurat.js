/**
 * Baca nomor surat resmi dari scan Surat Perintah ber-TTE (Srikandi), agar kolom "Nomor Surat
 * Resmi" terisi otomatis. PDF dari Srikandi biasanya punya lapisan teks → dibaca langsung dengan
 * PDF.js (cepat). Gambar, atau PDF hasil scan tanpa teks, dibaca dengan OCR di browser
 * (`../../ocrWeb`; mesinnya dimuat hanya bila perlu). Hasilnya hanya saran: pengguna tetap memeriksa.
 */
import { bacaTeksWeb } from '../../ocrWeb'; // ringan; mesin OCR (tesseract) baru dimuat saat dipakai
import { muatPdfjs } from './halamanBerkas';

const TOLERANSI_Y = 3; // potongan teks PDF dengan selisih tinggi ≤ ini dianggap satu baris
const SKALA_OCR = 200 / 72; // halaman PDF tanpa teks dirender ±200 dpi untuk OCR

/** Susun potongan teks PDF.js menjadi baris (atas → bawah, kiri → kanan). */
function susunBaris(items) {
  const baris = [];
  for (const it of items) {
    if (!it.str?.trim()) continue;
    const [, , , , x, y] = it.transform;
    let b = baris.find((r) => Math.abs(r.y - y) <= TOLERANSI_Y);
    if (!b) baris.push((b = { y, isi: [] }));
    b.isi.push({ x, str: it.str });
  }
  return baris
    .sort((a, b) => b.y - a.y)
    .map((b) =>
      b.isi
        .sort((p, q) => p.x - q.x)
        .map((p) => p.str)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .join('\n');
}

/** Teks halaman pertama PDF; bila tanpa lapisan teks (hasil scan) → OCR gambar halaman itu. */
async function teksPdf(blob) {
  const lib = await muatPdfjs();
  const tugas = lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) });
  try {
    const doc = await tugas.promise;
    const hal = await doc.getPage(1);
    const teks = susunBaris((await hal.getTextContent()).items);
    if (teks.replace(/\s/g, '').length >= 20) return teks;
    // PDF hasil scan: render halaman pertama lalu OCR
    const vp = hal.getViewport({ scale: SKALA_OCR });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(vp.width);
    canvas.height = Math.round(vp.height);
    await hal.render({ canvas, viewport: vp }).promise;
    const gambar = await new Promise((ok, gagal) =>
      canvas.toBlob((b) => (b ? ok(b) : gagal(new Error('Halaman gagal dirender.'))), 'image/png'),
    );
    canvas.width = 0;
    canvas.height = 0;
    hal.cleanup();
    return teksOcr(gambar);
  } finally {
    tugas.destroy();
  }
}

async function teksOcr(gambar) {
  return (await bacaTeksWeb(gambar, { mode: 'halaman' })).teks;
}

/** Nomor wajar: ada huruf, angka, dan pemisah (titik/strip/garis miring); tanpa kode isian. */
function nomorWajar(nilai) {
  return (
    nilai.length >= 6 &&
    nilai.length <= 80 &&
    !nilai.includes('$') &&
    !nilai.includes('{') &&
    /[A-Z]/i.test(nilai) &&
    /\d/.test(nilai) &&
    /[.\-/]/.test(nilai)
  );
}

/** Rapikan nilai hasil baca: buang spasi di sekitar pemisah (sering muncul di hasil OCR). */
const rapikan = (nilai) =>
  nilai
    .replace(/\s*([.\-/])\s*/g, '$1')
    .replace(/[\s,;]+$/, '')
    .trim();

/**
 * Cari nomor surat di teks. Utama: baris "Nomor : …" (judul SP & Lampiran); cadangan: kode
 * berbentuk nomor naskah (mis. W26.IMI.2.GR.02.01-140) di mana pun.
 * Mengembalikan { nomor } atau { nomor: null, draft } (draft = kode isian ${nomor_naskah} masih ada).
 */
export function cariNomorSurat(teks) {
  const draft = /\$\s*\{\s*nomor_naskah\s*\}/i.test(teks);
  for (const baris of teks.split('\n')) {
    const m = baris.match(/\bno(?:mor)?\s*\.?\s*[:;]\s*(.+)$/i);
    if (!m) continue;
    const nilai = rapikan(m[1].split(/\s{2,}|\s+tanggal\b/i)[0]);
    if (nomorWajar(nilai)) return { nomor: nilai, draft };
  }
  const cadangan = teks.match(/\b[A-Z][A-Z0-9]{0,5}(?:\.[A-Z0-9]+){2,}[-/][A-Z0-9.\-/]*\d\b/);
  if (cadangan && nomorWajar(cadangan[0])) return { nomor: cadangan[0], draft };
  return { nomor: null, draft };
}

/**
 * Baca nomor surat dari berkas (File/Blob JPEG/PNG/PDF).
 * @returns {Promise<{ nomor: string|null, draft: boolean, ocr: boolean }>}
 */
export async function bacaNomorSurat(blob) {
  const pdf = blob.type === 'application/pdf';
  const teks = pdf ? await teksPdf(blob) : await teksOcr(blob);
  return { ...cariNomorSurat(teks || ''), ocr: !pdf };
}
