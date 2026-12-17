/**
 * Isi halaman Unggah Excel SAKTI setelah berkas terbaca: identitas laporan, pemeriksaan hitungan,
 * perbandingan total & rekapan perubahan terhadap satu versi, lalu Keuangan memilih menimpa versi itu
 * atau membuat versi baru. Penyimpanan lewat Function `simpanVersiMak`.
 */
import React, { useMemo, useState } from 'react';
import {
  FaCheckCircle,
  FaChevronRight,
  FaCircleNotch,
  FaExclamationTriangle,
  FaFileExcel,
} from 'react-icons/fa';
import { Lipat } from '@/components/animasi';
import { formatRupiah } from '@/components/StrukturHierarki/hierarkiUtils';
import { ANIM } from '@/utils/animasi';
import { tanggalIso } from '@/utils/nilai';
import { pesanGalat } from '@/utils/pesanGalat';
import { ADMIN, BTN, FONT, STATUS, T } from '@/utils/uiTokens';
import { LABEL_TINGKAT, versiPada } from '../../makPohon';
import { useDaftarVersiMak, useNodeVersi } from '../../useVersiMak';
import { simpanVersiMak } from '../services/makDb';
import { bandingkan, peringatanSumber } from '../utils/bandingMak';
import { nodesUntukSimpan } from '../utils/faDetail';
import { formatTanggalID, namaPeriode, statusVersi } from '../utils/makUtils';
import IsianVersi, { galatVersi, versiBaru } from './IsianVersi';
import RekapanPerubahan, { TotalAnggaran } from './RekapanPerubahan';

const SUBJUDUL = `${FONT.head} text-[15px] font-bold ${T.ink}`;
const JENIS = {
  ketersediaan: 'Ketersediaan Dana Detail',
  realisasi: 'Realisasi SP2D',
  lain: 'laporan lain',
};
const rupiah = (n) => `${n < 0 ? '−' : ''}Rp ${formatRupiah(Math.abs(n))}`;
const waktu = (dicetak) =>
  dicetak ? `${formatTanggalID(dicetak.slice(0, 10))} ${dicetak.slice(11)}` : 'tidak tercatat';

function Peringatan({ children }) {
  return (
    <div className={`${ADMIN.warnBanner} mb-0`}>
      <FaExclamationTriangle size={12} className="shrink-0 mt-0.5" />
      <span>{children}</span>
    </div>
  );
}

/** Satu kelompok berlipat berisi daftar baris. */
function KelompokLipat({ judul, jumlah, latar, tinta, terbuka = false, children }) {
  const [buka, setBuka] = useState(terbuka);
  return (
    <div className={`border rounded-[10px] ${T.border}`}>
      <button
        type="button"
        className="w-full flex items-center gap-2.5 px-3 py-2.5 text-left cursor-pointer"
        aria-expanded={buka}
        onClick={() => setBuka(!buka)}
      >
        <FaChevronRight
          size={10}
          className={`shrink-0 motion-safe:transition-transform motion-safe:duration-200 ${T.inkMuted} ${buka ? 'rotate-90' : ''}`}
        />
        <span className={`flex-1 text-[13px] font-semibold ${T.ink}`}>{judul}</span>
        <span
          className={`${FONT.mono} text-[12px] font-bold px-2 py-0.5 rounded-full ${latar} ${tinta}`}
        >
          {jumlah}
        </span>
      </button>
      <Lipat buka={buka}>
        <ul className={`max-h-[320px] overflow-y-auto border-t ${T.border}`}>{buka && children}</ul>
      </Lipat>
    </div>
  );
}

const BARIS = `px-3 py-2 border-b last:border-b-0 text-[12.5px] ${T.border}`;

/** Identitas laporan + tombol ganti berkas. */
function InfoLaporan({ laporan, namaBerkas, onGantiBerkas, sibuk }) {
  const baris = [
    ['Laporan', laporan.judul],
    ['Tahun anggaran', String(laporan.tahunAnggaran)],
    ['Periode', namaPeriode(laporan.periode)],
    ['Dibuat SAKTI', waktu(laporan.dicetak)],
  ];
  return (
    <section className={`rounded-[14px] border px-4 py-3.5 ${T.border} ${T.surface2}`}>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
        <p className={`flex items-center gap-2 min-w-0 text-[13.5px] font-bold ${T.ink}`}>
          <FaFileExcel size={15} className={`shrink-0 ${STATUS.goodInk}`} />
          <span className="break-all">{namaBerkas}</span>
        </p>
        <button type="button" className={BTN.sm} onClick={onGantiBerkas} disabled={sibuk}>
          Ganti Berkas
        </button>
      </div>
      <dl className="flex flex-wrap gap-x-8 gap-y-2">
        {baris.map(([label, isi]) => (
          <div key={label} className="text-[12.5px]">
            <dt className={T.inkMuted}>{label}</dt>
            <dd className={`font-semibold ${T.ink}`}>{isi}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Hasil pencocokan hitungan + persetujuan bila ada yang salah. */
function HasilPeriksa({ periksa, setuju, setSetuju }) {
  const { salah, lewatPagu, berkunci } = periksa;
  const persen = (n) => `${n.toLocaleString('id-ID', { maximumFractionDigits: 2 })}%`;
  return (
    <section className="flex flex-col gap-2">
      <h2 className={SUBJUDUL}>Pemeriksaan hitungan</h2>
      {salah.length === 0 ? (
        <p className={`flex items-center gap-2 text-[13px] font-semibold ${STATUS.goodInk}`}>
          <FaCheckCircle size={13} className="shrink-0" />
          Semua jumlah di berkas ini cocok dengan penjumlahan Item-nya.
        </p>
      ) : (
        <>
          <KelompokLipat
            judul="Angka yang tidak cocok dengan penjumlahannya"
            jumlah={salah.length}
            latar={STATUS.critBg}
            tinta={STATUS.critInk}
            terbuka
          >
            {salah.map((s, i) => {
              const tampil = s.uang ? rupiah : persen;
              return (
                <li key={`${s.baris}-${i}`} className={BARIS}>
                  <strong className={T.ink}>Baris {s.baris}</strong> · {LABEL_TINGKAT[s.tingkat]}{' '}
                  {s.kode} {s.nama}
                  <span className={`block ${T.inkMuted}`}>
                    {s.kolom}: tertulis{' '}
                    <span className={`${FONT.mono} ${STATUS.critInk}`}>{tampil(s.tertulis)}</span>,
                    seharusnya <span className={FONT.mono}>{tampil(s.seharusnya)}</span> (selisih{' '}
                    {tampil(s.tertulis - s.seharusnya)})
                  </span>
                </li>
              );
            })}
          </KelompokLipat>
          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              className="mt-[3px] w-4 h-4 shrink-0 accent-[#0f2040] dark:accent-[#7DB6F3]"
              checked={setuju}
              onChange={(e) => setSetuju(e.target.checked)}
            />
            <span className={`text-[12.5px] ${T.ink}`}>
              Saya sudah memeriksa. Lanjutkan dengan Pagu, Lock Pagu, dan realisasi per Item dari
              berkas ini; jumlah di tingkat atasnya dihitung dari Item.
            </span>
          </label>
        </>
      )}
      {berkunci.length > 0 && (
        <KelompokLipat
          judul="Item dengan Lock Pagu (sisanya berkurang)"
          jumlah={berkunci.length}
          latar={STATUS.warnBg}
          tinta={STATUS.warnInk}
        >
          {berkunci.map((n) => (
            <li key={n.baris} className={BARIS}>
              {n.kode} {n.nama} · Lock {rupiah(n.angka.lockPagu)}
            </li>
          ))}
        </KelompokLipat>
      )}
      {lewatPagu.length > 0 && (
        <KelompokLipat
          judul="Catatan: realisasi Item melebihi pagunya"
          jumlah={lewatPagu.length}
          latar={STATUS.infoBg}
          tinta={STATUS.infoInk}
        >
          {lewatPagu.map((n) => (
            <li key={n.baris} className={BARIS}>
              {n.kode} {n.nama} · sisa {rupiah(n.angka.sisa)}
            </li>
          ))}
        </KelompokLipat>
      )}
    </section>
  );
}

function Pilihan({ nilai, pilih, judul, ket, saran, cara }) {
  const aktif = pilih === nilai;
  return (
    <label
      className={`flex items-start gap-2.5 rounded-[10px] border px-3.5 py-3 cursor-pointer ${ANIM.pilih} ${
        aktif ? `${STATUS.infoBorder} ${STATUS.infoBg}` : `${T.border} ${T.hoverSurface2}`
      }`}
    >
      <input
        type="radio"
        name="cara-simpan"
        className="mt-[3px] w-4 h-4 shrink-0 accent-[#0f2040] dark:accent-[#7DB6F3]"
        checked={aktif}
        onChange={() => cara(nilai)}
      />
      <span>
        <span className={`text-[13px] font-bold ${T.ink}`}>{judul}</span>
        {saran && <span className={`${ADMIN.tag} ml-2`}>Disarankan</span>}
        <span className={`block text-[12px] mt-0.5 ${T.inkMuted}`}>{ket}</span>
      </span>
    </label>
  );
}

/**
 * @param {{ laporan: object, namaBerkas: string, versiAwalId: string, sibuk: boolean,
 *   setSibuk: (v: boolean) => void, onGantiBerkas: () => void, onBatal: () => void,
 *   onSelesai: (hasil: { tahun: number, versiId: string, pesan: string }) => void }} props
 *   versiAwalId = versi yang dibuka di MAK Setup (pembanding awal bila tahunnya sama)
 */
export default function TinjauUnggahan({
  laporan,
  namaBerkas,
  versiAwalId,
  onGantiBerkas,
  onBatal,
  onSelesai,
  sibuk,
  setSibuk,
}) {
  const { tahunAnggaran: tahun } = laporan;
  const { daftar, memuat: memuatDaftar, galat: galatDaftar } = useDaftarVersiMak(tahun);
  const [bandingId, setBandingId] = useState(null);
  const [cara, setCara] = useState(null);
  const [isian, setIsian] = useState(null);
  const [setuju, setSetuju] = useState(false);
  const [galat, setGalat] = useState('');

  const berlaku = versiPada(daftar, tanggalIso());
  const banding =
    daftar.find((v) => v.id === bandingId) ||
    daftar.find((v) => v.id === versiAwalId) ||
    berlaku ||
    daftar[0] ||
    null;
  const isiBanding = useNodeVersi(banding?.id);
  const memuat = memuatDaftar || isiBanding.memuat;
  const gagalMuat = galatDaftar || isiBanding.galat;
  const beda = useMemo(
    () => (memuat || gagalMuat ? null : bandingkan(laporan, isiBanding.nodes)),
    [memuat, gagalMuat, laporan, isiBanding.nodes],
  );
  const ingat = peringatanSumber(laporan, banding?.sumber);
  const pilih = banding ? cara || beda?.saran || 'baru' : 'baru';
  const versiIsi = isian || versiBaru(tahun, daftar);
  const galatIsian = pilih === 'baru' ? galatVersi(versiIsi, tahun) : '';
  const perluSetuju = laporan.periksa.salah.length > 0 && !setuju;
  const siap = !!beda && !galatIsian && !perluSetuju;

  const simpan = async () => {
    setSibuk(true);
    setGalat('');
    try {
      const { laporan: jenis, judul, periode, dicetak } = laporan;
      const hasil = await simpanVersiMak({
        mode: pilih,
        tahunAnggaran: tahun,
        sumber: { laporan: jenis, judul, periode, dicetak, namaBerkas: namaBerkas.slice(0, 200) },
        nodes: nodesUntukSimpan(laporan),
        ...(pilih === 'timpa'
          ? { versiId: banding.id }
          : {
              nama: versiIsi.nama.trim(),
              berlakuMulai: versiIsi.aktif ? versiIsi.berlakuMulai : '',
            }),
      });
      onSelesai({
        tahun,
        versiId: hasil.versiId,
        pesan:
          pilih === 'timpa'
            ? `${banding.nama} diperbarui: ${hasil.baru} data baru, ${hasil.ubah} berubah, ${hasil.nonaktif} dinonaktifkan.`
            : `${versiIsi.nama.trim()} tersimpan (${hasil.dibuat} data).`,
      });
    } catch (err) {
      setGalat(pesanGalat(err, 'Gagal menyimpan unggahan. Coba lagi.'));
      setSibuk(false);
    }
  };

  const pesanSimpan =
    galat ||
    galatIsian ||
    (beda && perluSetuju && 'Centang persetujuan di Pemeriksaan hitungan sebelum menyimpan.');

  return (
    <div className={`flex flex-col gap-7 ${ANIM.muncul}`}>
      <InfoLaporan
        laporan={laporan}
        namaBerkas={namaBerkas}
        onGantiBerkas={onGantiBerkas}
        sibuk={sibuk}
      />
      <HasilPeriksa periksa={laporan.periksa} setuju={setuju} setSetuju={setSetuju} />

      {gagalMuat ? (
        <p className={`text-[13px] ${STATUS.critInk}`} role="alert">
          Versi MAK yang ada gagal dimuat, jadi rekapan belum bisa dibuat. Muat ulang halaman lalu
          coba lagi.
        </p>
      ) : !beda ? (
        <p className={`flex items-center gap-2 text-[13px] ${T.inkMuted}`}>
          <FaCircleNotch size={13} className="animate-spin" /> Membandingkan dengan versi yang ada…
        </p>
      ) : (
        <>
          <section className="flex flex-col gap-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className={SUBJUDUL}>Rekapan perubahan</h2>
              {daftar.length > 1 && (
                <label
                  className={`flex items-center gap-2 min-w-0 max-w-full text-[12.5px] font-semibold ${T.ink2}`}
                >
                  <span className="whitespace-nowrap">Bandingkan dengan</span>
                  <select
                    className={`${ADMIN.control} min-w-0 flex-1`}
                    value={banding.id}
                    disabled={sibuk}
                    onChange={(e) => {
                      setBandingId(e.target.value);
                      setCara(null);
                    }}
                  >
                    {daftar.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.nama} · {statusVersi(v, berlaku?.id).teks}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            <p className={`text-[13px] ${T.inkMuted}`}>
              {banding
                ? `Dibandingkan dengan ${banding.nama}: ${beda.jumlah.sama} Item tidak berubah.`
                : `Belum ada versi MAK ${tahun}. Unggahan ini menjadi versi pertama.`}
            </p>
            {ingat.includes('lama') && (
              <Peringatan>
                Data di berkas ini <strong>lebih lama</strong> dari unggahan terakhir {banding.nama}{' '}
                (periode {namaPeriode(banding.sumber.periode)}, dibuat{' '}
                {waktu(banding.sumber.dicetak)}).
              </Peringatan>
            )}
            {ingat.includes('jenis') && (
              <Peringatan>
                Jenis laporannya berbeda: unggahan terakhir {banding.nama} memakai{' '}
                <strong>{JENIS[banding.sumber.laporan]}</strong>, berkas ini{' '}
                <strong>{JENIS[laporan.laporan]}</strong>. Dasar realisasinya bisa berbeda.
              </Peringatan>
            )}
            <TotalAnggaran beda={beda} namaVersi={banding?.nama || ''} />
            <RekapanPerubahan key={banding?.id || 'pertama'} beda={beda} />
          </section>

          <section className="flex flex-col gap-3">
            <h2 className={SUBJUDUL}>Simpan sebagai</h2>
            <div className="grid lg:grid-cols-2 gap-5 items-start">
              {banding && (
                <div
                  className="flex flex-col gap-2.5"
                  role="radiogroup"
                  aria-label="Simpan sebagai"
                >
                  <Pilihan
                    nilai="timpa"
                    pilih={pilih}
                    cara={setCara}
                    judul={`Timpa ${banding.nama}`}
                    ket="Versinya tetap sama, isinya diperbarui. Bisa diurungkan dari History MAK."
                    saran={beda.saran === 'timpa'}
                  />
                  <Pilihan
                    nilai="baru"
                    pilih={pilih}
                    cara={setCara}
                    judul="Buat versi baru"
                    ket="Versi lama tetap tersimpan dan tetap dipakai sampai tanggal berlaku versi baru."
                    saran={beda.saran === 'baru'}
                  />
                </div>
              )}
              {pilih === 'baru' && (
                <div className={ANIM.muncul}>
                  <IsianVersi nilai={versiIsi} ubah={setIsian} tahun={tahun} />
                </div>
              )}
            </div>
          </section>
        </>
      )}

      <div>
        {pesanSimpan && (
          <p className={`text-[12.5px] sm:text-right ${STATUS.critInk}`} role="alert">
            {pesanSimpan}
          </p>
        )}
        <div className={`${ADMIN.modalActions} sm:max-w-[420px] sm:ml-auto`}>
          <button type="button" className={ADMIN.btnGhost} onClick={onBatal} disabled={sibuk}>
            Batal
          </button>
          <button
            type="button"
            className={ADMIN.btnSolid}
            onClick={simpan}
            disabled={sibuk || !siap}
          >
            {sibuk ? 'Menyimpan...' : pilih === 'timpa' ? 'Timpa Versi' : 'Simpan Versi Baru'}
          </button>
        </div>
      </div>
    </div>
  );
}
