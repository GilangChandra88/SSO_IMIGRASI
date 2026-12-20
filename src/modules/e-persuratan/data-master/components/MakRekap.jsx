import React, { useEffect, useMemo, useRef } from 'react';
import { FaChevronRight, FaPen, FaPlus } from 'react-icons/fa';
import { ROW } from '@/components/StrukturHierarki/hierarkiKelas';
import {
  formatRupiah,
  indentKelas,
  tipeBerikut,
} from '@/components/StrukturHierarki/hierarkiUtils';
import { ADMIN, FONT, GOLD, STATUS, T } from '@/utils/uiTokens';
import { AngkaBerjalan } from '@/components/animasi';
import { useJendelaBaris } from '../hooks/useJendelaBaris';

// Dibulatkan supaya angka yang sedang berjalan tidak menampilkan desimal
const rupiahBulat = (n) => formatRupiah(Math.round(n));
const PERSEN = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });
const persen = (n) => `${PERSEN.format(n)}%`;

const NUM = `${FONT.mono} text-xs text-right min-w-[100px]`;
const PCT = `text-[11px] font-bold w-[46px] text-right shrink-0 ${T.inkMuted}`;
// Tinggi baris satu-baris (px), taksiran untuk baris yang belum pernah tampil
const TINGGI_BARIS = 39;
// Baris tanpa animasi masuk: baris yang tampil bersama tabelnya atau karena digulir. Animasi masuk
// hanya untuk baris yang benar-benar baru (cabang dibuka, node ditambah).
const ROW_DIAM = ROW.row
  .split(' ')
  .filter((k) => !k.includes('starting:'))
  .join(' ');

// Kolom angka laporan SAKTI; Lock Pagu hanya tampil bila ada isinya
const KOLOM = [
  { key: 'pagu', label: 'Pagu', tinta: T.ink },
  { key: 'lock', label: 'Lock Pagu', tinta: STATUS.warnInk },
  { key: 'lalu', label: 'Periode Lalu', tinta: STATUS.warnInk, ket: 'Realisasi periode lalu' },
  { key: 'ini', label: 'Periode Ini', tinta: STATUS.warnInk, ket: 'Realisasi periode ini' },
  {
    key: 'sampai',
    label: 's.d. Periode',
    tinta: STATUS.warnInk,
    ket: 'Realisasi s.d. periode (Periode Lalu + Periode Ini)',
  },
  { key: 'persen', label: '%', ket: 'Realisasi s.d. periode ÷ Pagu' },
  { key: 'sisa', label: 'Sisa', tinta: STATUS.goodInk, ket: 'Pagu − Lock Pagu − realisasi' },
];

// Lebar kolom aksi = 2 tombol; margin minus supaya tombol tidak meninggikan baris
const LEBAR_AKSI = 'w-16';

function TombolAksi({ judul, icon: Icon, onClick }) {
  return (
    <button
      type="button"
      className={ADMIN.rowBtn}
      title={judul}
      aria-label={judul}
      onClick={onClick}
    >
      <Icon size={11} />
    </button>
  );
}

/**
 * Angka satu sel. Hanya baris versi (paling atas) yang beranimasi: tabel bisa berisi ribuan baris,
 * dan animasi per sel membuat MAK Setup berat (ribuan requestAnimationFrame sekaligus).
 */
function Angka({ berjalan, nilai, format, className }) {
  if (berjalan) return <AngkaBerjalan nilai={nilai} format={format} className={className} />;
  return <span className={`tabular-nums ${className}`}>{format(nilai)}</span>;
}

function RekapBaris({ node, depth, animasi, ctx }) {
  const { indeks, hierarchy, agregat, tertutup, onToggle, sorotId } = ctx;
  const { bolehUbah, aksi, kolom } = ctx;
  const punyaAnak = indeks.anakDari(node.id).length > 0;
  const tutup = tertutup.has(node.id);
  const tipeAnak = tipeBerikut(hierarchy, node.type);
  const agg = agregat(node.id);
  // Persentase seperti kolom % laporan SAKTI: realisasi s.d. periode ÷ pagu
  const pct = agg.pagu > 0 ? (agg.sampai / agg.pagu) * 100 : 0;

  return (
    <div
      data-node-id={node.id}
      className={`${animasi ? ROW.row : ROW_DIAM} ${indentKelas(depth)} ${sorotId === node.id ? GOLD.tintBg : ''}`}
    >
      <button
        type="button"
        aria-label={tutup ? 'Buka cabang' : 'Tutup cabang'}
        className={`${ROW.toggle} ${punyaAnak ? 'cursor-pointer' : 'invisible'} ${punyaAnak && !tutup ? 'rotate-90' : ''}`}
        onClick={() => punyaAnak && onToggle(node.id)}
      >
        <FaChevronRight size={10} />
      </button>
      <span className={ROW.kode}>{node.kode || '-'}</span>
      <span className={node.type === 'Item' ? ROW.nameItem : ROW.name}>{node.name}</span>
      {node.manual && (
        <span
          className={`text-[9.5px] font-bold px-[7px] py-0.5 rounded-md shrink-0 ${GOLD.tintBg} ${GOLD.strongText}`}
          title="Hasil edit manual di MAK Setup, bukan dari unggahan SAKTI"
        >
          Manual
        </span>
      )}
      <span className={ROW.type}>{node.type}</span>
      <span className="flex gap-3 shrink-0">
        {kolom.map((k) => (
          <Angka
            key={k.key}
            berjalan={depth === 0}
            nilai={k.key === 'persen' ? pct : agg[k.key]}
            format={k.key === 'persen' ? persen : rupiahBulat}
            className={
              k.key === 'persen'
                ? PCT
                : `${NUM} ${k.key === 'sisa' && agg.sisa < 0 ? STATUS.critInk : k.tinta}`
            }
          />
        ))}
      </span>
      {bolehUbah && (
        <span className={`${ROW.actionsShow} ${LEBAR_AKSI} -my-1.5 justify-end`}>
          {tipeAnak && (
            <TombolAksi
              judul={`Tambah ${tipeAnak}`}
              icon={FaPlus}
              onClick={() => aksi.tambah(node.id, tipeAnak)}
            />
          )}
          <TombolAksi judul={`Edit ${node.type}`} icon={FaPen} onClick={() => aksi.ubah(node.id)} />
        </span>
      )}
    </div>
  );
}

/** Ruang kosong pengganti baris yang tidak dirender (tinggi lewat atribut SVG, tanpa style). */
const Ruang = ({ tinggi }) =>
  tinggi > 0 ? <svg aria-hidden="true" width="1" height={tinggi} className="block" /> : null;

/**
 * Tampilan Rekap MAK Setup (satu-satunya tampilan halaman itu): angka laporan SAKTI per node (Pagu,
 * realisasi Periode Lalu/Ini/s.d. Periode, persentase, Sisa; tingkat atas = jumlah Item-nya), dengan
 * aksi per baris: tambah tingkat di bawahnya, dan edit (jendelanya memuat Hapus, dan untuk Item juga
 * Pagu & realisasi). Baris pertama = versi MAK-nya dengan jumlah seluruhnya.
 * @param {{ versiId: string, agregat: Function, bolehUbah: boolean }} props
 *   selebihnya = konteks dari StrukturHierarki (indeks, hierarchy, aksi, tertutup, sorotId, …)
 */
export default function MakRekap({ wadahRef, versiId, ...lain }) {
  const { indeks, hierarchy, agregat, tertutup, sorotId, bolehUbah } = lain;
  const akar = indeks.anakDari(null);
  const denganLock = agregat(versiId).lock !== 0;
  const kolom = useMemo(() => KOLOM.filter((k) => k.key !== 'lock' || denganLock), [denganLock]);
  // Baris yang tampil (urutan pohon, cabang tertutup dilewati)
  const daftar = useMemo(() => {
    const hasil = [];
    const jalan = (n, depth) => {
      hasil.push({ node: n, depth });
      if (!tertutup.has(n.id)) indeks.anakDari(n.id).forEach((c) => jalan(c, depth + 1));
    };
    akar.forEach((n) => jalan(n, 0));
    return hasil;
  }, [akar, indeks, tertutup]);
  const ids = useMemo(() => daftar.map((d) => d.node.id), [daftar]);

  const gulirRef = useRef(null);
  const kepalaRef = useRef(null);
  const { mulai, akhir, atas, gulirKe } = useJendelaBaris({
    ids,
    wadahRef: gulirRef,
    kepalaRef,
    taksiran: TINGGI_BARIS,
  });

  // Id yang sudah pernah ada di daftar versi ini: baris yang muncul karena digulir tidak beranimasi
  // masuk, baris yang baru masuk daftar (cabang dibuka, node ditambah) beranimasi. Ref, supaya
  // pergantiannya tidak menggambar ulang tabel.
  const dikenal = useRef({ versiId: null, ids: null });
  useEffect(() => {
    if (ids.length) dikenal.current = { versiId, ids: new Set(ids) };
  }, [ids, versiId]);

  // Hasil cari dipilih: gulir ke barisnya (mungkin belum dirender), lalu pastikan terlihat di layar
  const menuju = useRef(null);
  useEffect(() => {
    if (sorotId && gulirKe(sorotId)) menuju.current = sorotId;
  }, [sorotId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!menuju.current) return;
    const el = gulirRef.current?.querySelector(`[data-node-id="${CSS.escape(menuju.current)}"]`);
    if (!el) return;
    menuju.current = null;
    el.scrollIntoView({ block: 'center' });
  });

  // Aksi & buka-tutup dari induk berganti tiap render; baris memanggil versi terbarunya lewat ref
  const terbaru = useRef(lain);
  useEffect(() => {
    terbaru.current = lain;
  });
  const aksi = useMemo(
    () => ({
      tambah: (...a) => terbaru.current.aksi.tambah(...a),
      ubah: (...a) => terbaru.current.aksi.ubah(...a),
    }),
    [],
  );
  const onToggle = useMemo(() => (id) => terbaru.current.onToggle(id), []);

  // Hanya baris di sekitar layar yang dibuat (ditambah baris versi yang selalu ada di atas); mengetik
  // di jendela Edit, membuka jendela, atau status sibuk di induk tidak menggambar ulang tabel.
  const baris = useMemo(() => {
    const ctx = { indeks, hierarchy, agregat, tertutup, sorotId, bolehUbah, kolom, aksi, onToggle };
    const kenal = dikenal.current.versiId === versiId ? dikenal.current.ids : null;
    const buat = ({ node, depth }) => (
      <RekapBaris
        key={node.id}
        node={node}
        depth={depth}
        animasi={!!kenal && !kenal.has(node.id)}
        ctx={ctx}
      />
    );
    // Baris versi (total) selalu dirender supaya angkanya tidak beranimasi ulang saat digulir kembali
    const tetap = mulai > 0 && daftar.length ? [buat(daftar[0])] : [];
    const dari = mulai > 0 ? 1 : 0;
    return [
      ...tetap,
      <Ruang key="ruang-atas" tinggi={Math.round(atas[mulai] - atas[dari])} />,
      ...daftar.slice(mulai, akhir).map(buat),
      <Ruang key="ruang-bawah" tinggi={Math.round(atas[daftar.length] - atas[akhir])} />,
    ];
  }, [
    daftar,
    mulai,
    akhir,
    atas,
    indeks,
    hierarchy,
    agregat,
    tertutup,
    sorotId,
    bolehUbah,
    kolom,
    versiId,
    aksi,
    onToggle,
  ]);
  return (
    <div className={ROW.wrap} ref={wadahRef}>
      <div className={denganLock ? 'min-w-[1310px]' : 'min-w-[1198px]'}>
        {/* Layar lebar: tabel mengisi sisa tinggi layar di bawah judul, DIPA, dan toolbar (satu baris
            mulai lg, dua baris di bawahnya) */}
        <div
          ref={gulirRef}
          className="max-h-[594px] md:max-h-[max(394px,calc(100dvh-278px))] lg:max-h-[max(394px,calc(100dvh-231px))] overflow-y-auto"
        >
          <div
            ref={kepalaRef}
            className={`sticky top-0 z-10 flex items-center gap-2 px-2 py-[9px] text-[10.5px] font-bold uppercase tracking-[.04em] border-b ${T.inkMuted} ${T.border} ${T.surface2}`}
          >
            <span className="w-5 shrink-0" />
            <span className="min-w-16 shrink-0">Kode</span>
            <span className="flex-1 min-w-[120px]">Uraian</span>
            <span className="w-[52px] shrink-0" />
            <span className="flex gap-3 shrink-0">
              {kolom.map((k) => (
                <span
                  key={k.key}
                  className={`text-right ${k.key === 'persen' ? 'w-[46px]' : 'min-w-[100px]'}`}
                  title={k.ket}
                >
                  {k.label}
                </span>
              ))}
            </span>
            {bolehUbah && <span className={`${LEBAR_AKSI} shrink-0 text-right`}>Aksi</span>}
          </div>
          {baris}
        </div>
      </div>
    </div>
  );
}
