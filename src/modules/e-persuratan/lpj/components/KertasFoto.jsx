import React, { useCallback, useEffect, useRef, useState } from 'react';
import { bukaBerkas, pesanGagalUnggah } from '@/utils/berkasStorage';
import { JARAK_FOTO, KERTAS_FOTO, KET_FOTO, tataFoto, tinggiHalamanFoto } from '@/utils/tataFoto';
import { showToast } from '@/utils/toastStore';
import { useUrlBerkas } from '@/utils/useUrlBerkas';

/*
 * Lembar "Lampiran Dokumentasi Kegiatan" di atas kertas form Laporan Kegiatan: foto tampil di
 * posisi & ukuran yang sama dengan PDF (@/utils/tataFoto), dan kotak bertanda + di sisa ruang
 * halaman terakhir untuk mengunggah (klik, atau seret foto ke kertas). Kotak itu tidak ikut
 * tercetak dan tidak memengaruhi susunan foto. Foto & kotak digambar dalam SVG
 * berskala satuan pt PDF, jadi ukurannya ikut lebar kertas tanpa gaya inline.
 */

const LEBAR = {
  A4: '@min-[860px]:w-[794px] @min-[860px]:min-h-[1123px]',
  F4: '@min-[860px]:w-[813px] @min-[860px]:min-h-[1247px]',
};
// Tinggi kotak unggah (pt): tanpa foto, paling pendek, dan paling tinggi di sisa ruang halaman
const KOTAK = { kosong: 300, min: 70, maks: 150 };

/** Satu foto: gambar dari Storage (getBlob), rasio aslinya dilaporkan untuk menyusun kertas. */
function FotoSvg({ foto, x, y, lebar, tinggi, onRasio }) {
  const { url, galat } = useUrlBerkas(foto.path);
  useEffect(() => {
    if (!url) return undefined;
    let aktif = true;
    const img = new Image();
    img.onload = () => {
      if (aktif && img.naturalHeight) onRasio(foto.path, img.naturalWidth / img.naturalHeight);
    };
    img.src = url;
    return () => {
      aktif = false;
    };
  }, [url, foto.path, onRasio]);

  const buka = () =>
    bukaBerkas(foto).catch((err) =>
      showToast(pesanGagalUnggah(err, 'Foto gagal dibuka.'), 'error'),
    );
  if (!url) {
    return (
      <g>
        <rect
          x={x}
          y={y}
          width={lebar}
          height={tinggi}
          className={galat ? 'fill-[#fef2f2]' : 'fill-[#E3E8EF] motion-safe:animate-pulse'}
        />
        {galat && (
          <text
            x={x + lebar / 2}
            y={y + tinggi / 2}
            textAnchor="middle"
            className="fill-[#A62D2D] text-[9px]"
          >
            [Foto tidak dapat dimuat]
          </text>
        )}
      </g>
    );
  }
  return (
    <image
      href={url}
      x={x}
      y={y}
      width={lebar}
      height={tinggi}
      preserveAspectRatio="xMidYMid slice"
      role="button"
      tabIndex={0}
      aria-label={`Buka ${foto.nama || 'foto'} di tab baru`}
      onClick={buka}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), buka())}
      className="cursor-zoom-in outline-none focus-visible:opacity-90"
    >
      <title>{foto.nama}</title>
    </image>
  );
}

/** Tombol bulat kecil di sudut foto (hanya di layar). */
function TombolHapus({ cx, cy, label, onClick }) {
  return (
    <g
      role="button"
      tabIndex={0}
      aria-label={label}
      onClick={onClick}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onClick())}
      className="cursor-pointer outline-none opacity-85 hover:opacity-100 focus-visible:opacity-100 transition-opacity duration-150"
    >
      <title>{label}</title>
      <circle cx={cx} cy={cy} r={9} className="fill-[#0f2040]/75 hover:fill-[#A62D2D]" />
      <path
        d={`M${cx - 3.5} ${cy - 3.5} L${cx + 3.5} ${cy + 3.5} M${cx + 3.5} ${cy - 3.5} L${cx - 3.5} ${cy + 3.5}`}
        className="stroke-white"
        strokeWidth={1.6}
        strokeLinecap="round"
      />
    </g>
  );
}

/** Kotak unggah (hanya di layar). */
function KotakUnggah({ x, y, lebar, tinggi, sisa, uploading, onClick }) {
  const cx = x + lebar / 2;
  const cy = y + tinggi / 2;
  return (
    <g
      role="button"
      tabIndex={uploading ? -1 : 0}
      aria-label="Tambah foto kegiatan"
      aria-disabled={uploading || undefined}
      onClick={uploading ? undefined : onClick}
      onKeyDown={(e) =>
        !uploading && (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onClick())
      }
      className={`group outline-none ${uploading ? 'cursor-progress' : 'cursor-pointer'}`}
    >
      <rect
        x={x}
        y={y}
        width={lebar}
        height={tinggi}
        rx={4}
        strokeDasharray="5 4"
        strokeWidth={1}
        className="fill-[#F3F5F8] stroke-[#94a3b8] group-hover:fill-[#eff6ff] group-hover:stroke-[#2A78D6] group-focus-visible:stroke-[#2A78D6] transition-colors duration-150"
      />
      <circle
        cx={cx}
        cy={cy - 14}
        r={13}
        className={`fill-white stroke-[#94a3b8] group-hover:stroke-[#2A78D6] ${uploading ? 'motion-safe:animate-pulse' : ''}`}
        strokeWidth={1}
      />
      <path
        d={`M${cx - 6} ${cy - 14} H${cx + 6} M${cx} ${cy - 20} V${cy - 8}`}
        className="stroke-[#55627A] group-hover:stroke-[#2A78D6]"
        strokeWidth={1.6}
        strokeLinecap="round"
      />
      <text
        x={cx}
        y={cy + 12}
        textAnchor="middle"
        className="fill-[#101A2C] text-[10px] font-semibold"
      >
        {uploading ? 'Mengunggah foto…' : 'Tambah foto'}
      </text>
      <text x={cx} y={cy + 25} textAnchor="middle" className="fill-[#687588] text-[8px]">
        JPG/PNG · klik atau seret ke sini · sisa {sisa}
      </text>
    </g>
  );
}

/**
 * @param {{
 *   fotos: Array<{ path: string, nama: string }>, ukuran: 'A4'|'F4', judul: string,
 *   sisa: number, uploading: boolean, onFiles: (files: FileList) => void,
 *   onHapus: (foto: object) => void
 * }} props
 */
export default function KertasFoto({ fotos, ukuran, judul, sisa, uploading, onFiles, onHapus }) {
  const [rasio, setRasio] = useState({}); // path → lebar/tinggi asli
  const [seret, setSeret] = useState(false);
  const masukan = useRef(null);
  const catatRasio = useCallback(
    (path, r) => setRasio((lama) => (lama[path] === r ? lama : { ...lama, [path]: r })),
    [],
  );

  const kotak = sisa > 0;
  const { halaman: isi } = tataFoto(
    fotos.map((f) => rasio[f.path]),
    ukuran,
  );
  const halaman = isi.length ? isi : [[]];
  const { lebar, tinggi, kepala } = KERTAS_FOTO[ukuran] || KERTAS_FOTO.A4;

  // Kotak unggah menempati sisa ruang halaman terakhir; bila tidak muat, diletakkan di bawah kertas
  const akhir = halaman.length - 1;
  const terpakai = tinggiHalamanFoto(halaman[akhir]);
  const ruang = tinggi - (akhir === 0 ? kepala : 0) - terpakai - JARAK_FOTO;
  const tinggiKotak = !fotos.length
    ? KOTAK.kosong
    : ruang >= KOTAK.min
      ? Math.min(ruang, KOTAK.maks)
      : 0;
  const yKotak = fotos.length ? terpakai + JARAK_FOTO : 0;
  const pilih = () => masukan.current?.click();
  const kotakUnggah = (y, t) => (
    <KotakUnggah
      x={0}
      y={y}
      lebar={lebar}
      tinggi={t}
      sisa={sisa}
      uploading={uploading}
      onClick={pilih}
    />
  );

  return (
    <div
      onDragOver={(e) => {
        if (!kotak || uploading) return;
        e.preventDefault();
        setSeret(true);
      }}
      onDragLeave={() => setSeret(false)}
      onDrop={(e) => {
        setSeret(false);
        if (!kotak || uploading) return;
        e.preventDefault();
        onFiles(e.dataTransfer.files);
      }}
    >
      <input
        ref={masukan}
        type="file"
        accept="image/jpeg,image/png"
        multiple
        hidden
        disabled={uploading}
        onChange={(e) => {
          onFiles(e.target.files);
          e.target.value = '';
        }}
      />
      {halaman.map((baris, h) => (
        <div
          key={h}
          className={`relative mx-auto mt-5 w-full ${LEBAR[ukuran] || LEBAR.A4} bg-white text-[#111] shadow-[0_6px_24px_rgba(15,23,42,.14)] px-4 py-6 @min-[860px]:pl-20 @min-[860px]:pr-[73px] @min-[860px]:pt-[53px] @min-[860px]:pb-[60px] font-[Helvetica,Arial,sans-serif] text-[14px] leading-[1.4] transition-shadow duration-150 ${
            seret ? 'ring-2 ring-[#2A78D6] ring-offset-2' : ''
          }`}
        >
          <div className="absolute right-2 top-1.5 font-sans text-[9.5px] text-[#94a3b8] select-none">
            Lampiran · hal. {h + 1}
          </div>
          {h === 0 && (
            <>
              <div className="text-center font-bold underline text-[15px]">
                LAMPIRAN DOKUMENTASI KEGIATAN
              </div>
              <div className="text-center font-bold text-[14.5px] mt-0.5 mb-4 px-0 @min-[860px]:px-6">
                {judul || '[Judul Kegiatan]'}
              </div>
            </>
          )}
          <svg
            viewBox={`0 0 ${lebar} ${kotak && h === akhir && tinggiKotak ? yKotak + tinggiKotak : tinggiHalamanFoto(baris) || 1}`}
            width="100%"
            className="block overflow-visible"
            role="group"
            aria-label={`Lampiran foto halaman ${h + 1}`}
          >
            {baris.map((b) =>
              b.foto.map((f) => {
                const foto = fotos[f.indeks];
                return (
                  <g
                    key={foto.path}
                    className="motion-safe:transition-opacity motion-safe:duration-300 motion-safe:starting:opacity-0"
                  >
                    <FotoSvg
                      foto={foto}
                      x={f.x}
                      y={b.y}
                      lebar={f.lebar}
                      tinggi={b.tinggi}
                      onRasio={catatRasio}
                    />
                    <rect
                      x={f.x}
                      y={b.y}
                      width={f.lebar}
                      height={b.tinggi}
                      fill="none"
                      className="stroke-[#9CA3AF] pointer-events-none"
                      strokeWidth={0.6}
                    />
                    <text
                      x={f.x + f.lebar / 2}
                      y={b.y + b.tinggi + KET_FOTO - 3.5}
                      textAnchor="middle"
                      className="fill-[#111] text-[9.5px]"
                    >
                      Foto {f.indeks + 1}
                    </text>
                    <TombolHapus
                      cx={f.x + f.lebar - 13}
                      cy={b.y + 13}
                      label={`Hapus ${foto.nama || `foto ${f.indeks + 1}`}`}
                      onClick={() => onHapus(foto)}
                    />
                  </g>
                );
              }),
            )}
            {kotak && h === akhir && tinggiKotak > 0 && kotakUnggah(yKotak, tinggiKotak)}
          </svg>
        </div>
      ))}
      {kotak && !tinggiKotak && (
        <div className="mx-auto mt-3 w-full @min-[860px]:max-w-[640px] font-[Helvetica,Arial,sans-serif]">
          <svg
            viewBox={`0 0 ${lebar} ${KOTAK.min}`}
            width="100%"
            className="block overflow-visible"
          >
            {kotakUnggah(0, KOTAK.min)}
          </svg>
        </div>
      )}
    </div>
  );
}
