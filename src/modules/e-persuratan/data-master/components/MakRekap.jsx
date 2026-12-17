import React from 'react';
import { FaChevronRight, FaPen, FaPlus } from 'react-icons/fa';
import { ROW } from '@/components/StrukturHierarki/hierarkiKelas';
import {
  formatRupiah,
  indentKelas,
  tipeBerikut,
} from '@/components/StrukturHierarki/hierarkiUtils';
import { ADMIN, FONT, GOLD, STATUS, T } from '@/utils/uiTokens';
import { AngkaBerjalan } from '@/components/animasi';

// Dibulatkan supaya angka yang sedang berjalan tidak menampilkan desimal
const rupiahBulat = (n) => formatRupiah(Math.round(n));
const persen = (n) => `${n.toLocaleString('id-ID', { maximumFractionDigits: 1 })}%`;

const NUM = `${FONT.mono} text-xs text-right min-w-[100px]`;
const PCT = `text-[11px] font-bold w-[46px] text-right shrink-0 ${T.inkMuted}`;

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

function RekapBaris({ node, depth, ctx }) {
  const { indeks, hierarchy, agregat, tertutup, onToggle, sorotId } = ctx;
  const { bolehUbah, aksi, kolom } = ctx;
  const anak = indeks.anakDari(node.id);
  const punyaAnak = anak.length > 0;
  const tutup = tertutup.has(node.id);
  const tipeAnak = tipeBerikut(hierarchy, node.type);
  const agg = agregat(node.id);
  // Persentase seperti kolom % laporan SAKTI: realisasi s.d. periode ÷ pagu
  const pct = agg.pagu > 0 ? (agg.sampai / agg.pagu) * 100 : 0;

  return (
    <>
      <div
        data-node-id={node.id}
        className={`${ROW.row} ${indentKelas(depth)} ${sorotId === node.id ? GOLD.tintBg : ''}`}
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
          {kolom.map((k) =>
            k.key === 'persen' ? (
              <AngkaBerjalan key={k.key} nilai={pct} format={persen} className={PCT} />
            ) : (
              <AngkaBerjalan
                key={k.key}
                nilai={agg[k.key]}
                format={rupiahBulat}
                className={`${NUM} ${k.key === 'sisa' && agg.sisa < 0 ? STATUS.critInk : k.tinta}`}
              />
            ),
          )}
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
            <TombolAksi
              judul={`Edit ${node.type}`}
              icon={FaPen}
              onClick={() => aksi.ubah(node.id)}
            />
          </span>
        )}
      </div>
      {punyaAnak &&
        !tutup &&
        anak.map((c) => <RekapBaris key={c.id} node={c} depth={depth + 1} ctx={ctx} />)}
    </>
  );
}

/**
 * Tampilan Rekap MAK Setup (satu-satunya tampilan halaman itu): angka laporan SAKTI per node (Pagu,
 * realisasi Periode Lalu/Ini/s.d. Periode, persentase, Sisa; tingkat atas = jumlah Item-nya), dengan
 * aksi per baris: tambah tingkat di bawahnya, dan edit (jendelanya memuat Hapus, dan untuk Item juga
 * Pagu & realisasi). Baris pertama = versi MAK-nya dengan jumlah seluruhnya.
 * @param {{ versiId: string, agregat: Function, bolehUbah: boolean }} props
 *   selebihnya = konteks dari StrukturHierarki (indeks, hierarchy, aksi, tertutup, sorotId, …)
 */
export default function MakRekap({ wadahRef, versiId, ...lain }) {
  const { indeks, bolehUbah, agregat } = lain;
  const akar = indeks.anakDari(null);
  const denganLock = agregat(versiId).lock !== 0;
  const kolom = KOLOM.filter((k) => k.key !== 'lock' || denganLock);
  const ctx = { ...lain, kolom };
  return (
    <div className={ROW.wrap} ref={wadahRef}>
      <div className={denganLock ? 'min-w-[1310px]' : 'min-w-[1198px]'}>
        {/* Layar lebar: tabel mengisi sisa tinggi layar di bawah judul, DIPA, dan toolbar (satu baris
            mulai lg, dua baris di bawahnya) */}
        <div className="max-h-[594px] md:max-h-[max(394px,calc(100dvh-278px))] lg:max-h-[max(394px,calc(100dvh-231px))] overflow-y-auto">
          <div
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
          {akar.map((n) => (
            <RekapBaris key={n.id} node={n} depth={0} ctx={ctx} />
          ))}
        </div>
      </div>
    </div>
  );
}
