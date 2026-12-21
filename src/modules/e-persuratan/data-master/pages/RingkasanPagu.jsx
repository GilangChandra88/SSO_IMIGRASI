/**
 * Ringkasan Pagu (`/e-persuratan/ringkasan-pagu`), terbuka untuk semua pegawai: pagu, realisasi, dan
 * sisa SAKTI per urusan/subseksi menurut Alokasi Pagu (MAK Setup), dari versi MAK yang
 * berlaku hari ini. Kolom LPJ di Aplikasi = realisasi LPJ bernomor (`mak_rekap`) sebagai informasi;
 * sisa tetap mengikuti SAKTI.
 */
import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FaExclamationTriangle, FaInfoCircle, FaUsersCog } from 'react-icons/fa';
import ToastViewport from '@/components/ToastViewport';
import { useAuth } from '@/context/AuthContext';
import { useUnitKerja } from '@/context/useUnitKerja';
import { ANIM, jedaKe } from '@/utils/animasi';
import { tahunIni, tanggalIso } from '@/utils/nilai';
import { ADMIN, FONT, STATUS, T } from '@/utils/uiTokens';
import { namaPeriode } from '../../makPohon';
import { useRekapMak } from '../../useRekapMak';
import { useMakBerlaku } from '../../useVersiMak';
import { useAlokasiPagu } from '../../alokasiPagu';
import { useNodeLuarVersi } from '../hooks/useRingkasanPagu';
import { HALAMAN } from '../kelas';
import { persenSerap, rupiah, susunRingkasan } from '../utils/ringkasanPagu';

const TAHUN_MIN = 2024;
const TAHUN_MAKS = 2100;
const BELUM = '__belum__';

const persen = (n) => `${n.toLocaleString('id-ID', { maximumFractionDigits: 1 })}%`;

// Kolom angka tiap baris alokasi (label tampil di ponsel, judul kolom di layar lebar)
const KOLOM = [
  { key: 'pagu', label: 'Pagu' },
  { key: 'realisasi', label: 'Realisasi SAKTI', tinta: STATUS.warnInk },
  { key: 'persen', label: '%' },
  { key: 'sisa', label: 'Sisa SAKTI', tinta: STATUS.goodInk },
  { key: 'lpj', label: 'LPJ di Aplikasi', tinta: STATUS.infoInk },
];
// Kartu unit tanpa bantalan: kepala & baris KRO mengatur bantalannya sendiri
const KARTU = `${T.surface} ${T.border} ${T.shadowSm} ${T.ink} border rounded-[20px] overflow-hidden`;
const GRID = 'sm:grid-cols-[minmax(0,1fr)_130px_130px_56px_130px_130px]';

const isiKolom = (key, a) => (key === 'persen' ? persen(persenSerap(a)) : rupiah(a[key]));

function BilahSerap({ angka, label }) {
  const v = Math.max(0, Math.min(100, Math.round(persenSerap(angka))));
  return (
    <progress
      value={v}
      max={100}
      aria-label={`${label}: realisasi ${v}% dari pagu`}
      className={`${ANIM.tumbuhX} block w-full h-1.5 rounded-full appearance-none border-0 overflow-hidden bg-[#E9ECF1] dark:bg-[#1C2C45] [&::-webkit-progress-bar]:bg-[#E9ECF1] dark:[&::-webkit-progress-bar]:bg-[#1C2C45] [&::-webkit-progress-value]:bg-[#C9973B] [&::-moz-progress-bar]:bg-[#C9973B] [&::-webkit-progress-value]:rounded-full`}
    />
  );
}

function Statistik({ label, nilai, ket, tinta = T.ink, i }) {
  return (
    <div className={`${ADMIN.card} ${ANIM.muncul} ${jedaKe(i)}`}>
      <p className={`text-[11.5px] font-bold uppercase tracking-[.05em] ${T.inkMuted}`}>{label}</p>
      <p
        className={`${FONT.head} text-[15px] sm:text-[clamp(17px,2.4vw,21px)] font-extrabold mt-1.5 whitespace-nowrap ${tinta}`}
      >
        {nilai}
      </p>
      {ket && <p className={`text-[12px] mt-1 ${T.inkMuted}`}>{ket}</p>}
    </div>
  );
}

function BarisAlokasi({ b }) {
  return (
    <div
      className={`grid grid-cols-2 gap-x-4 gap-y-1.5 px-4 py-3 border-b last:border-b-0 sm:items-center ${GRID} ${T.border}`}
    >
      <div className="col-span-2 sm:col-span-1 min-w-0">
        <p className={`text-[13.3px] font-semibold ${T.ink}`}>
          <span className={`text-[10px] font-bold uppercase tracking-[.04em] mr-1.5 ${T.inkMuted}`}>
            {b.tingkat}
          </span>
          <span className={`${FONT.mono} text-[12.5px] ${T.ink2} mr-2`}>{b.kode}</span>
          {b.nama}
        </p>
        <p className={`text-[11.5px] mt-0.5 ${T.inkMuted}`}>
          {b.jalur && `dalam ${b.jalur}`}
          {b.diluarVersi && ' · ada LPJ dari versi MAK lain'}
          {b.unitHilang && ' · unitnya sudah nonaktif'}
        </p>
        {b.pengecualian.length > 0 && (
          <ul className={`text-[11.5px] mt-1 space-y-0.5 ${STATUS.infoInk}`}>
            {b.pengecualian.map((p) => (
              <li key={p.kunci}>
                kecuali {p.tingkat} <span className={FONT.mono}>{p.kode}</span>
                {p.nama ? ` ${p.nama}` : ''} → {p.unitNama}
              </li>
            ))}
          </ul>
        )}
      </div>
      {KOLOM.map((k) => (
        <p key={k.key} className={`text-[12.5px] sm:text-right ${FONT.mono} ${k.tinta || T.ink}`}>
          <span className={`block sm:hidden ${FONT.body} text-[11px] ${T.inkMuted}`}>
            {k.label}
          </span>
          {isiKolom(k.key, b)}
        </p>
      ))}
    </div>
  );
}

function KartuUnit({ judul, sub, baris, total, i, redup = false, catatan }) {
  return (
    <section className={`${KARTU} ${ANIM.muncul} ${jedaKe(i)}`} aria-label={judul}>
      <header className={`px-4 pt-4 pb-3 border-b ${T.border} ${redup ? T.surface2 : ''}`}>
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
          <div className="min-w-0">
            <h2 className={`${FONT.head} text-[15px] font-bold ${T.ink}`}>{judul}</h2>
            {sub && <p className={`text-[12px] mt-0.5 ${T.inkMuted}`}>{sub}</p>}
          </div>
          <p className={`text-[12.5px] ${T.ink2}`}>
            <span className={`${FONT.mono} font-bold ${T.ink}`}>{rupiah(total.pagu)}</span>
            {' · '}terserap {persen(persenSerap(total))}
          </p>
        </div>
        <div className="mt-2.5">
          <BilahSerap angka={total} label={judul} />
        </div>
        <div className={`flex flex-wrap gap-x-5 gap-y-1 mt-2 text-[12px] ${T.inkMuted}`}>
          <span>
            Realisasi SAKTI{' '}
            <b className={`${FONT.mono} ${STATUS.warnInk}`}>{rupiah(total.realisasi)}</b>
          </span>
          <span>
            Sisa <b className={`${FONT.mono} ${STATUS.goodInk}`}>{rupiah(total.sisa)}</b>
          </span>
          <span>
            LPJ di Aplikasi <b className={`${FONT.mono} ${STATUS.infoInk}`}>{rupiah(total.lpj)}</b>
          </span>
        </div>
        {catatan}
      </header>
      <div
        className={`hidden sm:grid gap-x-4 px-4 py-2 text-[10.5px] font-bold uppercase tracking-[.05em] border-b ${GRID} ${T.border} ${T.surface2} ${T.inkMuted}`}
      >
        <span>Bagian MAK</span>
        {KOLOM.map((k) => (
          <span key={k.key} className="text-right">
            {k.label}
          </span>
        ))}
      </div>
      {baris.map((b) => (
        <BarisAlokasi key={b.kunci} b={b} />
      ))}
    </section>
  );
}

export default function RingkasanPagu() {
  const { isKeuangan, isSuperAdmin } = useAuth();
  const navigate = useNavigate();
  const bolehAtur = isKeuangan || isSuperAdmin;
  const [tahun, setTahun] = useState(tahunIni);
  const [tahunTeks, setTahunTeks] = useState(() => String(tahunIni()));
  const [unitDipilih, setUnitDipilih] = useState('');

  const hariIni = tanggalIso();
  const { versi, nodes, memuat: memuatMak } = useMakBerlaku(tahun, hariIni);
  const { rekap, memuat: memuatRekap } = useRekapMak(tahun);
  const rekapItem = rekap?.item;
  const idLpj = useMemo(() => Object.keys(rekapItem || {}), [rekapItem]);
  const luar = useNodeLuarVersi(idLpj, nodes);
  const { alokasi, memuat: memuatPasangan } = useAlokasiPagu(tahun);
  const { aktif: unitAktif, memuat: memuatUnit } = useUnitKerja();
  const memuat = memuatMak || memuatRekap || memuatPasangan || memuatUnit || luar.memuatAwal;

  const ringkasan = useMemo(
    () => susunRingkasan({ nodes, nodesLain: luar.nodes, rekapItem, alokasi, unitAktif }),
    [nodes, luar.nodes, rekapItem, alokasi, unitAktif],
  );
  const { kelompok, belum, total, lpjTakDikenal } = ringkasan;
  const kelompokTampil = kelompok.filter(
    (k) => !unitDipilih || (unitDipilih !== BELUM && k.unit.id === unitDipilih),
  );
  const tampilBelum = belum.baris.length > 0 && (!unitDipilih || unitDipilih === BELUM);

  const ubahTahun = (teks) => {
    setTahunTeks(teks);
    const t = Number(teks);
    if (/^\d{4}$/.test(teks) && t >= TAHUN_MIN && t <= TAHUN_MAKS) {
      setTahun(t);
      setUnitDipilih('');
    }
  };

  const keAlokasi = () =>
    navigate('/e-persuratan/mak-setup/alokasi', { state: { tahun, versiId: versi?.id || '' } });

  const periode = versi?.sumber?.periode ? namaPeriode(versi.sumber.periode) : '';

  return (
    <div className={HALAMAN}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className={ADMIN.h1}>Ringkasan Pagu</h1>
          <p className={ADMIN.sub}>
            {versi
              ? `Pagu dan serapan anggaran per urusan/subseksi menurut ${versi.nama}${
                  periode ? ` (data SAKTI ${periode})` : ''
                }.`
              : 'Pagu dan serapan anggaran per urusan/subseksi.'}
          </p>
        </div>
        <div
          className={`flex flex-wrap items-center gap-x-4 gap-y-2 min-w-0 max-w-full text-[12.5px] font-semibold ${T.ink2}`}
        >
          <label className="flex items-center gap-2">
            Tahun Anggaran
            <input
              type="number"
              min={TAHUN_MIN}
              max={TAHUN_MAKS}
              className={`${ADMIN.control} w-[86px]`}
              value={tahunTeks}
              onChange={(e) => ubahTahun(e.target.value)}
            />
          </label>
          {kelompok.length > 0 && (
            <label className="flex items-center gap-2 min-w-0 max-w-full">
              Unit
              <select
                className={`${ADMIN.control} max-w-[260px] min-w-0 flex-1`}
                value={unitDipilih}
                onChange={(e) => setUnitDipilih(e.target.value)}
              >
                <option value="">Semua unit</option>
                {kelompok.map((k) => (
                  <option key={k.unit.id} value={k.unit.id}>
                    {k.unit.nama}
                  </option>
                ))}
                {belum.baris.length > 0 && <option value={BELUM}>Belum dialokasikan</option>}
              </select>
            </label>
          )}
          {bolehAtur && (
            <button
              type="button"
              className={`inline-flex items-center gap-[7px] px-[13px] py-2 rounded-[9px] text-[12.5px] font-bold border cursor-pointer ${T.borderStrong} ${T.ink} ${T.hoverSurface2}`}
              onClick={keAlokasi}
            >
              <FaUsersCog size={12} />
              Alokasi Pagu
            </button>
          )}
        </div>
      </div>

      {memuat ? (
        <p className={ADMIN.empty}>Memuat ringkasan pagu...</p>
      ) : !versi ? (
        <div className={`border rounded-[14px] ${T.border} ${ADMIN.empty}`}>
          Belum ada versi MAK {tahun} yang berlaku.
        </div>
      ) : (
        <div key={`${tahun}-${unitDipilih}`} className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Statistik i={0} label="Total Pagu" nilai={rupiah(total.pagu)} />
            <Statistik
              i={1}
              label="Realisasi SAKTI"
              nilai={rupiah(total.realisasi)}
              ket={`${persen(persenSerap(total))} dari pagu`}
              tinta={STATUS.warnInk}
            />
            <Statistik
              i={2}
              label="Sisa SAKTI"
              nilai={rupiah(total.sisa)}
              ket={total.lock ? `setelah Lock Pagu ${rupiah(total.lock)}` : ''}
              tinta={STATUS.goodInk}
            />
            <Statistik
              i={3}
              label="LPJ di Aplikasi"
              nilai={rupiah(total.lpj)}
              ket="LPJ bernomor tahun ini"
              tinta={STATUS.infoInk}
            />
          </div>

          {kelompok.length === 0 && (
            <div className={ADMIN.warnBanner}>
              <FaExclamationTriangle size={12} className="shrink-0 mt-0.5" />
              <span>
                Pagu {tahun} belum dialokasikan ke urusan/subseksi.
                {bolehAtur
                  ? ' Tekan Alokasi Pagu untuk mengaturnya.'
                  : ' Alokasi diatur oleh Keuangan.'}
              </span>
            </div>
          )}

          {kelompokTampil.map((k, i) => (
            <KartuUnit
              key={k.unit.id}
              i={i + 1}
              judul={k.unit.nama}
              sub={k.induk?.nama}
              baris={k.baris}
              total={k.total}
            />
          ))}

          {tampilBelum && (
            <KartuUnit
              i={kelompokTampil.length + 1}
              judul="Belum dialokasikan"
              sub="Bagian MAK yang belum punya urusan/subseksi, per KRO"
              baris={belum.baris}
              total={belum.total}
              redup
            />
          )}

          <p className={`flex gap-2 items-start text-[12px] leading-[1.6] ${T.inkMuted}`}>
            <FaInfoCircle size={12} className="shrink-0 mt-[3px]" />
            <span>
              Sisa SAKTI = pagu − lock pagu − realisasi SAKTI (sama dengan MAK Setup). LPJ di
              Aplikasi = total LPJ yang sudah bernomor di aplikasi; sebagian mungkin sudah termasuk
              di realisasi SAKTI, jadi tidak mengurangi sisa.
              {lpjTakDikenal > 0 &&
                ` LPJ senilai ${rupiah(lpjTakDikenal)} tidak bisa dikaitkan ke bagian MAK mana pun.`}
            </span>
          </p>
        </div>
      )}
      <ToastViewport />
    </div>
  );
}
