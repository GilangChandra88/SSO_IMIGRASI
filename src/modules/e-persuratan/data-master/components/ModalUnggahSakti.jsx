/**
 * Jendela "Unggah Excel SAKTI" MAK Setup: membaca laporan FA Detail (16 Segmen) apa adanya di
 * browser, memeriksa hitungannya, menampilkan rekapan perubahan terhadap versi yang ada, lalu Keuangan
 * memilih menimpa versi itu atau membuat versi baru. Penyimpanan lewat Function `simpanVersiMak`.
 */
import React, { useMemo, useRef, useState } from 'react';
import {
  FaCheckCircle,
  FaCircleNotch,
  FaExclamationTriangle,
  FaFileExcel,
  FaTimes,
} from 'react-icons/fa';
import Modal from '@/components/Modal';
import { ANIM } from '@/utils/animasi';
import { tahunIni, tanggalIso } from '@/utils/nilai';
import { pesanGalat } from '@/utils/pesanGalat';
import { ADMIN, FONT, STATUS, T } from '@/utils/uiTokens';
import { LABEL_TINGKAT, versiPada } from '../../makPohon';
import { useDaftarVersiMak, useNodeVersi } from '../../useVersiMak';
import { simpanVersiMak } from '../services/makDb';
import { bandingkan, peringatanSumber } from '../utils/bandingMak';
import { bacaFaDetail, nodesUntukSimpan } from '../utils/faDetail';
import { formatTanggalID, namaPeriode, statusVersi } from '../utils/makUtils';
import IsianVersi, { galatVersi, versiBaru } from './IsianVersi';
import RekapanPerubahan, { KelompokLipat, rupiah } from './RekapanPerubahan';

const MAKS_BERKAS = 10 * 1024 * 1024;
const SUBJUDUL = `${FONT.head} text-[13.5px] font-bold mb-2 ${T.ink}`;
const JENIS = {
  ketersediaan: 'Ketersediaan Dana Detail',
  realisasi: 'Realisasi SP2D',
  lain: 'laporan lain',
};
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

/** Identitas laporan + jumlah seluruh Item. */
function InfoLaporan({ laporan, namaBerkas }) {
  const item = laporan.simpul.filter((n) => n.tingkat === 'item');
  const jumlah = (f) => item.reduce((t, n) => t + f(n.angka), 0);
  const baris = [
    ['Laporan', laporan.judul],
    ['Periode', namaPeriode(laporan.periode)],
    ['Dibuat SAKTI', waktu(laporan.dicetak)],
    ['Jumlah Item', String(item.length)],
    ['Pagu', rupiah(jumlah((a) => a.pagu))],
    ['Realisasi', rupiah(jumlah((a) => a.realisasiLalu + a.realisasiIni))],
    ['Sisa', rupiah(jumlah((a) => a.sisa))],
  ];
  return (
    <div className={`rounded-[10px] border px-3.5 py-1 ${T.border} ${T.surface2}`}>
      <p className={`flex items-center gap-2 pt-2 pb-1 text-[12.5px] font-semibold ${T.ink}`}>
        <FaFileExcel size={13} className={`shrink-0 ${STATUS.goodInk}`} />
        <span className="break-all">{namaBerkas}</span>
      </p>
      <dl className="grid sm:grid-cols-2 gap-x-6">
        {baris.map(([label, isi]) => (
          <div key={label} className="flex justify-between gap-3 py-1.5 text-[12.5px]">
            <dt className={`shrink-0 ${T.inkMuted}`}>{label}</dt>
            <dd className={`text-right font-semibold ${T.ink}`}>{isi}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Hasil pencocokan hitungan + persetujuan bila ada yang salah. */
function HasilPeriksa({ periksa, setuju, setSetuju }) {
  const { salah, lewatPagu, berkunci } = periksa;
  const persen = (n) => `${n.toLocaleString('id-ID', { maximumFractionDigits: 2 })}%`;
  return (
    <section className="flex flex-col gap-2">
      <h4 className={`${SUBJUDUL} mb-0`}>Pemeriksaan hitungan</h4>
      {salah.length === 0 ? (
        <p className={`flex items-center gap-2 text-[12.5px] font-semibold ${STATUS.goodInk}`}>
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
          >
            {salah.map((s, i) => {
              const tampil = s.uang ? rupiah : persen;
              return (
                <li
                  key={`${s.baris}-${i}`}
                  className={`px-3 py-2 border-b last:border-b-0 text-[12.5px] ${T.border}`}
                >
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
            <li
              key={n.baris}
              className={`px-3 py-2 border-b last:border-b-0 text-[12.5px] ${T.border}`}
            >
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
            <li
              key={n.baris}
              className={`px-3 py-2 border-b last:border-b-0 text-[12.5px] ${T.border}`}
            >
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

/** Langkah kedua: rekapan, pilihan Timpa / Versi baru, lalu simpan. */
function TinjauUnggahan({
  laporan,
  namaBerkas,
  versiAwalId,
  onGantiBerkas,
  onClose,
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
  const beda = useMemo(
    () => (banding && !memuat ? bandingkan(laporan, isiBanding.nodes) : null),
    [banding, memuat, laporan, isiBanding.nodes],
  );
  const ingat = peringatanSumber(laporan, banding?.sumber);
  const pilih = banding ? cara || beda?.saran || 'baru' : 'baru';
  const versiIsi = isian || versiBaru(tahun, daftar);
  const galatIsian = pilih === 'baru' ? galatVersi(versiIsi, tahun) : '';
  const gagalMuat = galatDaftar || isiBanding.galat;
  const siap =
    !memuat && !gagalMuat && !galatIsian && (setuju || laporan.periksa.salah.length === 0);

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

  return (
    <>
      <div className={`flex flex-col gap-5 ${ANIM.muncul}`}>
        <InfoLaporan laporan={laporan} namaBerkas={namaBerkas} />
        <HasilPeriksa periksa={laporan.periksa} setuju={setuju} setSetuju={setSetuju} />

        <section>
          <h4 className={SUBJUDUL}>Rekapan perubahan</h4>
          {memuat ? (
            <p className={`flex items-center gap-2 text-[12.5px] ${T.inkMuted}`}>
              <FaCircleNotch size={12} className="animate-spin" /> Membandingkan dengan versi yang
              ada…
            </p>
          ) : gagalMuat ? (
            <p className={`text-[12.5px] ${STATUS.critInk}`}>
              Versi MAK yang ada gagal dimuat, jadi rekapan belum bisa dibuat. Tutup lalu coba lagi.
            </p>
          ) : !banding ? (
            <p className={`text-[12.5px] ${T.inkMuted}`}>
              Belum ada versi MAK {tahun}. Unggahan ini menjadi versi pertama.
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              {daftar.length > 1 && (
                <label
                  className={`flex flex-wrap items-center gap-2 text-[12.5px] font-semibold ${T.ink2}`}
                >
                  Bandingkan dengan
                  <select
                    className={`${ADMIN.control} flex-1 min-w-[200px]`}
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
              {ingat.includes('lama') && (
                <Peringatan>
                  Data di berkas ini <strong>lebih lama</strong> dari unggahan terakhir{' '}
                  {banding.nama} (periode {namaPeriode(banding.sumber.periode)}, dibuat{' '}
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
              <RekapanPerubahan key={banding.id} beda={beda} namaVersi={banding.nama} />
            </div>
          )}
        </section>

        {!memuat && !gagalMuat && (
          <section>
            <h4 className={SUBJUDUL}>Simpan sebagai</h4>
            {banding && (
              <div className="grid sm:grid-cols-2 gap-2.5 mb-4" role="radiogroup">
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
          </section>
        )}
        {(galat || galatIsian) && (
          <p className={`text-[12.5px] ${STATUS.critInk}`} role="alert">
            {galat || galatIsian}
          </p>
        )}
      </div>
      <div className={ADMIN.modalActions}>
        <button type="button" className={ADMIN.btnGhost} onClick={onGantiBerkas} disabled={sibuk}>
          Ganti Berkas
        </button>
        <button type="button" className={ADMIN.btnGhost} onClick={onClose} disabled={sibuk}>
          Batal
        </button>
        <button type="button" className={ADMIN.btnSolid} onClick={simpan} disabled={sibuk || !siap}>
          {sibuk ? 'Menyimpan...' : pilih === 'timpa' ? 'Timpa Versi' : 'Simpan Versi Baru'}
        </button>
      </div>
    </>
  );
}

/**
 * @param {{ versiAwalId: string, isSuperAdmin: boolean, onClose: () => void,
 *   onSelesai: (hasil: { tahun: number, versiId: string, pesan: string }) => void }} props
 *   versiAwalId = versi yang sedang dibuka (pembanding awal bila tahunnya sama)
 */
export default function ModalUnggahSakti({ versiAwalId, isSuperAdmin, onClose, onSelesai }) {
  const [berkas, setBerkas] = useState(null); // { laporan, nama }
  const [membaca, setMembaca] = useState(false);
  const [galat, setGalat] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const urutan = useRef(0);

  const baca = async (file) => {
    if (!file) return;
    const ini = ++urutan.current;
    setGalat('');
    setMembaca(true);
    try {
      if (file.size > MAKS_BERKAS) {
        throw Object.assign(new Error('besar'), { pesan: 'Ukuran berkas maksimal 10 MB.' });
      }
      const laporan = await bacaFaDetail(await file.arrayBuffer());
      if (ini !== urutan.current) return;
      // Sama dengan Function & rules: anggaran lebih dari setahun lalu hanya diubah Super Admin
      if (laporan.tahunAnggaran < tahunIni() - 1 && !isSuperAdmin) {
        throw Object.assign(new Error('tutup'), {
          pesan: `Anggaran ${laporan.tahunAnggaran} sudah ditutup; hanya Super Admin yang bisa mengubahnya.`,
        });
      }
      setBerkas({ laporan, nama: file.name });
    } catch (err) {
      if (ini !== urutan.current) return;
      setGalat(err?.pesan || 'Berkas tidak bisa dibaca. Unduh ulang laporannya dari SAKTI.');
    } finally {
      if (ini === urutan.current) setMembaca(false);
    }
  };

  return (
    <Modal
      widthClass="max-w-[720px]"
      onClose={sibuk ? undefined : onClose}
      labelledBy="judul-unggah-sakti"
      lembar
    >
      <div className={ADMIN.modalBody}>
        <div className="flex justify-between items-start gap-3 mb-0.5">
          <h3 id="judul-unggah-sakti" className={ADMIN.modalTitle}>
            Unggah Excel SAKTI
          </h3>
          <button
            type="button"
            className={ADMIN.modalClose}
            aria-label="Tutup"
            onClick={onClose}
            disabled={sibuk}
          >
            <FaTimes size={15} />
          </button>
        </div>
        <p className={ADMIN.modalSub}>
          {berkas
            ? `Tahun anggaran ${berkas.laporan.tahunAnggaran}. Belum ada yang disimpan sampai Anda menekan tombol simpan.`
            : 'Pilih laporan FA Detail (16 Segmen) .xlsx dari SAKTI apa adanya, tanpa mengubah formatnya. Tahun anggaran dan periodenya dibaca dari berkas.'}
        </p>
        {berkas ? (
          <TinjauUnggahan
            laporan={berkas.laporan}
            namaBerkas={berkas.nama}
            versiAwalId={versiAwalId}
            onGantiBerkas={() => setBerkas(null)}
            onClose={onClose}
            onSelesai={onSelesai}
            sibuk={sibuk}
            setSibuk={setSibuk}
          />
        ) : (
          <>
            <label
              className={`flex flex-col items-center gap-2 text-center rounded-xl border-2 border-dashed px-4 py-8 cursor-pointer ${T.borderStrong} ${T.hoverSurface2}`}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                baca(e.dataTransfer.files?.[0]);
              }}
            >
              {membaca ? (
                <FaCircleNotch size={22} className={`animate-spin ${T.inkMuted}`} />
              ) : (
                <FaFileExcel size={24} className={STATUS.goodInk} />
              )}
              <span className={`text-[13.5px] font-bold ${T.ink}`}>
                {membaca ? 'Membaca berkas…' : 'Pilih atau seret berkas Excel ke sini'}
              </span>
              <span className={`text-xs ${T.inkMuted}`}>
                Laporan Ketersediaan Dana Detail atau Realisasi SP2D, maks. 10 MB
              </span>
              <input
                type="file"
                className="sr-only"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                disabled={membaca}
                onChange={(e) => {
                  baca(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
            {galat && (
              <div className={`${ADMIN.errorBanner} mt-4 mb-0`} role="alert">
                <FaExclamationTriangle size={12} className="shrink-0 mt-0.5" />
                <span>{galat}</span>
              </div>
            )}
            <div className={ADMIN.modalActions}>
              <button type="button" className={ADMIN.btnGhost} onClick={onClose}>
                Batal
              </button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
