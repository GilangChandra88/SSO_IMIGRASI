/**
 * Rekapan perubahan unggahan SAKTI terhadap versi pembanding: satu baris per data dengan angka lama,
 * baru, dan selisihnya. Baris bisa disaring per kelompok perubahan dan dicari; jumlah di bawah
 * mengikuti Item yang sedang ditampilkan. Dipakai halaman Unggah Excel SAKTI.
 */
import React, { useMemo, useState } from 'react';
import { FaSearch } from 'react-icons/fa';
import { formatRupiah } from '@/components/StrukturHierarki/hierarkiUtils';
import { ADMIN, FONT, STATUS, T } from '@/utils/uiTokens';
import { LABEL_TINGKAT } from '../../makPohon';
import { jumlahkan } from '../utils/bandingMak';

/** Angka rupiah tanpa "Rp" (kolom tabel); minus memakai tanda −. */
const angka = (n) => `${n < 0 ? '−' : ''}${formatRupiah(Math.abs(n))}`;

/** Selisih baru − lama: hijau bila naik, merah bila turun, tanda hubung bila tetap. */
function Selisih({ n }) {
  if (!n) return <span className={T.inkMuted}>–</span>;
  return (
    <span className={`font-semibold ${n > 0 ? STATUS.goodInk : STATUS.critInk}`}>
      {n > 0 ? '+' : ''}
      {angka(n)}
    </span>
  );
}

const JENIS = {
  baru: ['Data baru', STATUS.goodBg, STATUS.goodInk],
  hilang: ['Tidak ada lagi di SAKTI', STATUS.critBg, STATUS.critInk],
  pagu: ['Pagu berubah', STATUS.warnBg, STATUS.warnInk],
  nama: ['Keterangan berubah', STATUS.warnBg, STATUS.warnInk],
  realisasi: ['Realisasi berubah', STATUS.infoBg, STATUS.infoInk],
  turun: ['Realisasi berkurang', STATUS.warnBg, STATUS.warnInk],
  manual: ['Edit manual akan terganti', STATUS.critBg, STATUS.critInk],
  sama: ['Tidak berubah', T.surface2, T.ink2],
};
const berubah = (b) => !b.kelompok.includes('sama');
const PILL = 'inline-block text-[10.5px] font-bold px-2 py-[2px] rounded-full whitespace-nowrap';
const KANAN = `${ADMIN.td} text-right ${FONT.mono} text-[12px] whitespace-nowrap`;
const TH_ANGKA = `${ADMIN.thBase} text-right`;
// Tabel rincian: 7 kolom angka dirapatkan supaya muat tanpa digeser di layar laptop
const RAPAT = `${T.border} ${T.ink} text-right ${FONT.mono} text-[11.5px] whitespace-nowrap px-1.5 py-3`;
const SEL_RAPAT = `${RAPAT} border-b align-top`;
const TOTAL_RAPAT = `${RAPAT} ${T.surface2} border-t font-bold`;
const TH_RAPAT = `${T.surface2} ${T.ink2} ${T.border} px-1.5 py-[9px] text-[11px] font-bold uppercase tracking-[.04em] whitespace-nowrap border-b`;
const PEMISAH = `border-l ${T.border}`;
const TOTAL = `${T.surface2} ${T.border} ${T.ink} px-3.5 py-3 border-t font-bold`;

/** Total versi pembanding vs berkas. `namaVersi` '' = belum ada versi, hanya kolom berkas. */
export function TotalAnggaran({ beda, namaVersi }) {
  const lama = jumlahkan(beda.baris, 'lama');
  const baru = jumlahkan(beda.baris, 'baru');
  const hitung = (sisi) => beda.baris.filter((b) => b[sisi]).length;
  const baris = [
    ['Pagu', lama.pagu, baru.pagu],
    ['Lock Pagu', lama.lock, baru.lock],
    ['Realisasi s.d. periode', lama.realisasi, baru.realisasi],
    ['Sisa', lama.sisa, baru.sisa],
    ['Jumlah Item', hitung('lama'), hitung('baru')],
  ];
  return (
    <div className={ADMIN.tableWrap}>
      <table className={ADMIN.table}>
        <thead>
          <tr>
            <th className={ADMIN.th}>Total</th>
            {namaVersi && <th className={TH_ANGKA}>{namaVersi}</th>}
            <th className={TH_ANGKA}>Berkas Excel</th>
            {namaVersi && <th className={TH_ANGKA}>Selisih</th>}
          </tr>
        </thead>
        <tbody>
          {baris.map(([label, a, b]) => (
            <tr key={label} className={ADMIN.tr}>
              <td className={`${ADMIN.td} font-semibold`}>{label}</td>
              {namaVersi && (
                <td className={KANAN}>
                  <span className={T.inkMuted}>{angka(a)}</span>
                </td>
              )}
              <td className={`${KANAN} font-bold`}>{angka(b)}</td>
              {namaVersi && (
                <td className={KANAN}>
                  <Selisih n={b - a} />
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Penanda({ b }) {
  const tampil = b.kelompok.filter(
    (k) => k !== 'sama' && !(k === 'realisasi' && b.kelompok.includes('turun')),
  );
  if (!tampil.length) return null;
  return (
    <span className="flex flex-wrap gap-1 mt-1.5">
      {tampil.map((k) => (
        <span key={k} className={`${PILL} ${JENIS[k][1]} ${JENIS[k][2]}`}>
          {JENIS[k][0]}
        </span>
      ))}
    </span>
  );
}

/** Tingkat, kode lengkap, keterangan (lama → baru bila berganti), Lock Pagu, dan penanda. */
function Uraian({ b }) {
  const lama = b.lama?.lock || 0;
  const baru = b.baru?.lock || 0;
  return (
    <>
      <span className={`block text-[11px] ${T.inkMuted}`}>
        {LABEL_TINGKAT[b.tingkat]} · <span className={`${FONT.mono} break-all`}>{b.jalur}</span>
      </span>
      {b.namaLama && (
        <span className={`block text-[12.5px] line-through ${T.inkMuted}`}>{b.namaLama}</span>
      )}
      <span className={`block text-[13px] font-semibold ${T.ink}`}>{b.nama}</span>
      {(lama !== 0 || baru !== 0) && (
        <span className={`block text-[11.5px] ${T.ink2}`}>
          Lock Pagu {lama === baru ? angka(baru) : `${angka(lama)} → ${angka(baru)}`}
        </span>
      )}
      <Penanda b={b} />
    </>
  );
}

/** Tiga sel Lama | Baru | Selisih untuk satu jenis angka. */
function SelAngka({ lama, baru, bidang, kelas = SEL_RAPAT }) {
  const selisih = (baru?.[bidang] || 0) - (lama?.[bidang] || 0);
  return (
    <>
      <td className={`${kelas} ${PEMISAH}`}>
        {lama && <span className={T.inkMuted}>{angka(lama[bidang])}</span>}
      </td>
      <td className={kelas}>
        {baru && <span className={selisih ? 'font-bold' : T.inkMuted}>{angka(baru[bidang])}</span>}
      </td>
      <td className={kelas}>{(lama || baru) && <Selisih n={selisih} />}</td>
    </>
  );
}

/** Tampilan layar sempit: satu kartu per data. */
function Kartu({ b }) {
  return (
    <li className={`px-3 py-3 border-b last:border-b-0 ${T.border}`}>
      <Uraian b={b} />
      {(b.lama || b.baru) && (
        <dl className="mt-2 flex flex-col gap-1 text-[12px]">
          {[
            ['Pagu', 'pagu'],
            ['Realisasi', 'realisasi'],
            ['Sisa', 'sisa'],
          ].map(([label, k]) => (
            <div key={k} className="flex flex-wrap justify-between gap-x-3">
              <dt className={T.inkMuted}>{label}</dt>
              <dd className={`${FONT.mono} text-right`}>
                {b.lama && <span className={T.inkMuted}>{angka(b.lama[k])}</span>}
                {b.lama && b.baru && ' → '}
                {b.baru && <strong>{angka(b.baru[k])}</strong>}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </li>
  );
}

/** @param {{ beda: object }} props  beda = hasil `bandingkan` */
export default function RekapanPerubahan({ beda }) {
  const { baris, jumlah } = beda;
  const nBerubah = baris.length - jumlah.sama;
  const [saring, setSaring] = useState(nBerubah ? 'berubah' : 'semua');
  const [cari, setCari] = useState('');

  const tampil = useMemo(() => {
    const q = cari.trim().toLowerCase();
    return baris.filter(
      (b) =>
        (saring === 'semua' || (saring === 'berubah' ? berubah(b) : b.kelompok.includes(saring))) &&
        (!q || `${b.jalur} ${b.nama} ${b.namaLama}`.toLowerCase().includes(q)),
    );
  }, [baris, saring, cari]);
  const total = { lama: jumlahkan(tampil, 'lama'), baru: jumlahkan(tampil, 'baru') };
  const nItem = tampil.filter((b) => b.tingkat === 'item').length;
  const pilihan = [
    ['berubah', 'Semua perubahan', nBerubah],
    ...Object.entries(JENIS)
      .filter(([k]) => jumlah[k] > 0)
      .map(([k, [label]]) => [k, label, jumlah[k]]),
    ['semua', 'Semua data', baris.length],
  ];
  const kosong = cari.trim() ? 'Tidak ada data yang cocok.' : 'Tidak ada perubahan.';

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Saring perubahan">
        {pilihan.map(([k, label, n]) => (
          <button
            type="button"
            key={k}
            aria-pressed={saring === k}
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-[12.5px] font-semibold cursor-pointer ${
              saring === k ? STATUS.doneOn : `${T.surface} ${T.border} ${T.ink2} ${T.hoverSurface2}`
            }`}
            onClick={() => setSaring(k)}
          >
            {label}
            <span className={`${FONT.mono} text-[11.5px]`}>{n}</span>
          </button>
        ))}
      </div>
      <div className="flex">
        <div className={ADMIN.search}>
          <FaSearch size={12} className="shrink-0" />
          <input
            type="search"
            className={ADMIN.searchInput}
            placeholder="Cari kode atau keterangan..."
            aria-label="Cari data rekapan"
            value={cari}
            onChange={(e) => setCari(e.target.value)}
          />
        </div>
      </div>

      {/* Layar lebar: tabel bergulir sendiri supaya kepala kolom & jumlahnya selalu terlihat */}
      <div
        className={`hidden lg:block overflow-auto max-h-[70dvh] border rounded-[14px] ${T.border}`}
      >
        <table className={`${ADMIN.table} min-w-[1020px]`}>
          <thead className="sticky top-0 z-10">
            <tr>
              <th rowSpan={2} className={`${ADMIN.th} align-bottom`}>
                Data MAK
              </th>
              <th colSpan={3} className={`${TH_RAPAT} text-center ${PEMISAH}`}>
                Pagu
              </th>
              <th colSpan={3} className={`${TH_RAPAT} text-center ${PEMISAH}`}>
                Realisasi s.d. Periode
              </th>
              <th rowSpan={2} className={`${TH_RAPAT} text-right align-bottom ${PEMISAH}`}>
                Sisa Baru
              </th>
            </tr>
            <tr>
              {['pagu', 'realisasi'].map((k) => (
                <React.Fragment key={k}>
                  <th className={`${TH_RAPAT} text-right ${PEMISAH}`}>Lama</th>
                  <th className={`${TH_RAPAT} text-right`}>Baru</th>
                  <th className={`${TH_RAPAT} text-right`}>Selisih</th>
                </React.Fragment>
              ))}
            </tr>
          </thead>
          <tbody>
            {tampil.length === 0 ? (
              <tr>
                <td colSpan={8} className={ADMIN.emptyRow}>
                  {kosong}
                </td>
              </tr>
            ) : (
              tampil.map((b, i) => (
                <tr key={`${b.kunci}-${i}`} className={ADMIN.tr}>
                  <td className={`${ADMIN.td} min-w-[250px]`}>
                    <Uraian b={b} />
                  </td>
                  <SelAngka lama={b.lama} baru={b.baru} bidang="pagu" />
                  <SelAngka lama={b.lama} baru={b.baru} bidang="realisasi" />
                  <td className={`${SEL_RAPAT} ${PEMISAH}`}>
                    {b.baru && (
                      <span className={b.baru.sisa < 0 ? STATUS.critInk : ''}>
                        {angka(b.baru.sisa)}
                      </span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
          <tfoot className="sticky bottom-0 z-10">
            <tr>
              <td className={TOTAL}>Jumlah {nItem} Item yang ditampilkan</td>
              <SelAngka {...total} bidang="pagu" kelas={TOTAL_RAPAT} />
              <SelAngka {...total} bidang="realisasi" kelas={TOTAL_RAPAT} />
              <td className={`${TOTAL_RAPAT} ${PEMISAH}`}>{angka(total.baru.sisa)}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      <div className={`lg:hidden border rounded-[14px] ${T.border}`}>
        {tampil.length === 0 ? (
          <p className={ADMIN.emptyRow}>{kosong}</p>
        ) : (
          <ul className="max-h-[70dvh] overflow-y-auto">
            {tampil.map((b, i) => (
              <Kartu key={`${b.kunci}-${i}`} b={b} />
            ))}
          </ul>
        )}
      </div>
      <p className={`text-xs ${T.inkMuted}`}>
        Semua angka dalam rupiah. Data yang tidak ada lagi di SAKTI dinonaktifkan bila versi
        ditimpa, bukan dihapus.
      </p>
    </div>
  );
}
