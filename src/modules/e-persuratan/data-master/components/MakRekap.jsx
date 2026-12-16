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
const persen = (n) => `${Math.round(n)}%`;

const NUM = `${FONT.mono} text-xs text-right min-w-[108px]`;
const PCT = `text-[11px] font-bold min-w-[38px] text-right shrink-0 ${T.inkMuted}`;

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
  const { bolehUbah, aksi } = ctx;
  const anak = indeks.anakDari(node.id);
  const punyaAnak = anak.length > 0;
  const tutup = tertutup.has(node.id);
  const tipeAnak = tipeBerikut(hierarchy, node.type);
  const agg = agregat(node.id);
  const sisa = agg.sisa;
  // Persentase terpakai, selaras dengan kolom Pagu & Sisa (lebih dari 100% bila sisa minus)
  const pct = agg.pagu > 0 ? Math.round(((agg.pagu - sisa) / agg.pagu) * 100) : 0;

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
        <span className={ROW.type}>{node.type}</span>
        <span className="flex gap-4 shrink-0">
          <AngkaBerjalan nilai={agg.pagu} format={rupiahBulat} className={`${NUM} ${T.ink}`} />
          <AngkaBerjalan
            nilai={agg.realisasi}
            format={rupiahBulat}
            className={`${NUM} ${STATUS.warnInk}`}
          />
          <AngkaBerjalan
            nilai={sisa}
            format={rupiahBulat}
            className={`${NUM} ${sisa < 0 ? STATUS.critInk : STATUS.goodInk}`}
          />
        </span>
        <AngkaBerjalan nilai={pct} format={persen} className={PCT} />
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
 * Tampilan Rekap MAK Setup (satu-satunya tampilan halaman itu): Pagu, Realisasi pada bulan terpilih,
 * Sisa (pagu − terpakai di luar aplikasi − realisasi s.d. bulan terpilih), dan persentase terpakai
 * ((pagu − sisa) ÷ pagu) per node, dengan aksi per baris: tambah tingkat di bawahnya, dan edit
 * (jendelanya memuat Hapus, dan untuk Item juga Pagu & Sisa Awal).
 * @param {{ tahun: number, agregat: Function, bolehUbah: boolean }} props
 *   selebihnya = konteks dari StrukturHierarki (indeks, hierarchy, aksi, tertutup, sorotId, …)
 */
export default function MakRekap({ wadahRef, tahun, ...ctx }) {
  const { indeks, hierarchy, bolehUbah, aksi } = ctx;
  const akar = indeks.anakDari(null);
  return (
    <div className={ROW.wrap} ref={wadahRef}>
      <div className="min-w-[858px]">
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
            <span className="flex gap-4 shrink-0">
              <span className="min-w-[108px] text-right">Pagu</span>
              <span className="min-w-[108px] text-right">Realisasi</span>
              <span className="min-w-[108px] text-right">Sisa</span>
            </span>
            <span
              className="min-w-[38px] shrink-0 text-right"
              title="Persentase terpakai: (Pagu − Sisa) ÷ Pagu"
            >
              %
            </span>
            {bolehUbah && <span className={`${LEBAR_AKSI} shrink-0 text-right`}>Aksi</span>}
          </div>
          {akar.length === 0 ? (
            <div className={ADMIN.empty}>
              <p>
                Belum ada struktur MAK {tahun}.
                {bolehUbah &&
                  ' Mulai dari Tahun, Import CSV, atau Copy Tahun dari tahun sebelumnya.'}
              </p>
              {bolehUbah && (
                <button
                  type="button"
                  className={`${ADMIN.btnAdd} mt-4`}
                  onClick={() => aksi.tambah(null, hierarchy[0], { name: String(tahun) })}
                >
                  <FaPlus size={11} />
                  Tambah Tahun {tahun}
                </button>
              )}
            </div>
          ) : (
            akar.map((n) => <RekapBaris key={n.id} node={n} depth={0} ctx={ctx} />)
          )}
        </div>
      </div>
    </div>
  );
}
