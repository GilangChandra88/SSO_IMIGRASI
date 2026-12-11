import React, { useState } from 'react';
import {
  FaCheckCircle,
  FaDownload,
  FaExclamationTriangle,
  FaFileCsv,
  FaTimes,
  FaTimesCircle,
} from 'react-icons/fa';
import Modal from '@/components/Modal';
import { pesanGalat } from '@/utils/pesanGalat';
import { showToast } from '@/utils/toastStore';
import { ADMIN, FONT, STATUS, T } from '@/utils/uiTokens';
import { ANIM, jedaKe } from '@/utils/animasi';
import { HIERARKI_KODE } from '../../data/nomorSuratConfig';
import { idKodeSuratBaru, imporKodeSurat } from '../../services/nomorSurat';
import { rencanaImporKode, templateCsvKodeSurat } from '../../utils/imporKodeSurat';

const BATAS_BERKAS = 2 * 1024 * 1024; // CSV kode surat wajarnya hanya puluhan KB

function unduhTemplate() {
  const url = URL.createObjectURL(
    new Blob([templateCsvKodeSurat()], { type: 'text/csv;charset=utf-8;' }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = 'Template_Kode_Surat.csv';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**
 * Impor CSV hierarki kode surat (Umum/Super Admin): pilih berkas → pratinjau (kode baru per tingkat,
 * perubahan nama/status, baris bermasalah) → simpan bertahap dengan bilah progres.
 * @param {{ nodes: object[], uid: string, onClose: () => void }} props  nodes = useKodeSurat().nodes
 */
export default function ImporKodeSuratModal({ nodes, uid, onClose }) {
  const [namaBerkas, setNamaBerkas] = useState('');
  const [rencana, setRencana] = useState(null);
  const [galatBerkas, setGalatBerkas] = useState('');
  const [progres, setProgres] = useState(null); // { selesai, total } saat menyimpan
  const sibuk = !!progres;

  async function pilihBerkas(e) {
    const file = e.target.files?.[0];
    e.target.value = ''; // berkas yang sama boleh dipilih lagi
    if (!file) return;
    setRencana(null);
    setGalatBerkas('');
    setNamaBerkas(file.name);
    if (file.size > BATAS_BERKAS) {
      setGalatBerkas('Berkas terlalu besar (maks. 2 MB). Pastikan yang dipilih berkas CSV.');
      return;
    }
    try {
      const nodesDb = nodes.map((n) => ({
        id: n.id,
        kode: n.kode,
        nama: n.nameAsli ?? n.name,
        tingkat: HIERARKI_KODE.indexOf(n.type),
        indukId: n.parentId ?? null,
        aktif: n.aktif !== false,
      }));
      const hasil = rencanaImporKode(await file.text(), nodesDb, idKodeSuratBaru);
      if (hasil.galatUmum) setGalatBerkas(hasil.galatUmum);
      else setRencana(hasil);
    } catch {
      setGalatBerkas('Berkas tidak bisa dibaca. Simpan ulang sebagai CSV (UTF-8) lalu coba lagi.');
    }
  }

  async function simpan() {
    setProgres({ selesai: 0, total: rencana.baru.length + rencana.ubah.length });
    try {
      await imporKodeSurat(rencana, uid, (selesai, total) => setProgres({ selesai, total }));
      showToast(
        `Impor selesai: ${rencana.baru.length} kode baru, ${rencana.ubah.length} kode diperbarui.`,
      );
      onClose();
    } catch (err) {
      setProgres(null);
      showToast(
        pesanGalat(
          err,
          'Gagal menyimpan hasil impor. Sebagian mungkin sudah tersimpan; impor ulang berkas yang sama untuk melanjutkan.',
        ),
        'error',
      );
    }
  }

  const jumlahTulis = rencana ? rencana.baru.length + rencana.ubah.length : 0;

  return (
    <Modal
      widthClass="max-w-[600px]"
      onClose={sibuk ? undefined : onClose}
      labelledBy="judul-impor-kode"
    >
      <div className={ADMIN.modalBody}>
        <div className="flex justify-between items-start gap-3 mb-0.5">
          <h3 id="judul-impor-kode" className={ADMIN.modalTitle}>
            Impor Kode Surat (CSV)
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
          Tambahkan hierarki {HIERARKI_KODE.join(' → ')} sekaligus. Kode yang sudah ada dicocokkan
          menurut induk dan kodenya, jadi berkas yang sama aman diimpor berulang kali (tidak membuat
          kode ganda).
        </p>

        {!rencana && (
          <div className={ADMIN.warnBanner}>
            <FaExclamationTriangle size={12} className="shrink-0 mt-0.5" />
            <span>
              Kolom:{' '}
              <strong>
                KOP, KODE 1, KETERANGAN KODE 1, KODE 2, KETERANGAN KODE 2, KODE 3, KETERANGAN KODE 3
              </strong>
              . Satu baris = satu jalur kode; kosongkan Kode 2/3 bila jalurnya berhenti lebih awal.
              Pemisah koma atau titik koma (Excel) sama-sama bisa.
              <button
                type="button"
                onClick={unduhTemplate}
                className="flex items-center gap-[5px] font-bold mt-2 underline cursor-pointer"
              >
                <FaDownload size={11} />
                Unduh Template
              </button>
            </span>
          </div>
        )}

        {!sibuk && (
          <label
            className={`flex items-center gap-3 px-4 py-3.5 rounded-xl border border-dashed cursor-pointer ${T.borderStrong} ${T.hoverSurface2} ${ANIM.tekan}`}
          >
            <FaFileCsv size={22} className={`shrink-0 ${STATUS.infoInk}`} />
            <span className="min-w-0 flex-1">
              <span className={`block text-[13px] font-bold ${T.ink}`}>
                {namaBerkas ? 'Pilih berkas lain' : 'Pilih berkas CSV'}
              </span>
              <span className={`block text-xs truncate ${T.inkMuted}`}>
                {namaBerkas || 'Belum ada berkas dipilih'}
              </span>
            </span>
            <input type="file" accept=".csv,text/csv" className="sr-only" onChange={pilihBerkas} />
          </label>
        )}

        {galatBerkas && (
          <p
            role="alert"
            className={`mt-3 flex gap-2 items-start rounded-[10px] px-3.5 py-3 text-[12.5px] ${STATUS.critBg} ${STATUS.critInk}`}
          >
            <FaTimesCircle size={13} className="shrink-0 mt-0.5" />
            {galatBerkas}
          </p>
        )}

        {rencana && <Pratinjau rencana={rencana} />}

        {sibuk && (
          <div className="mt-4" aria-live="polite">
            <div className={`flex justify-between text-[12.5px] font-semibold mb-1.5 ${T.ink2}`}>
              <span>Menyimpan kode surat…</span>
              <span className={FONT.mono}>
                {progres.selesai}/{progres.total}
              </span>
            </div>
            <progress
              max={progres.total || 1}
              value={progres.selesai}
              aria-label="Progres impor"
              className="w-full h-2 rounded-full overflow-hidden appearance-none bg-[#E6EBF2] dark:bg-[#16243A] [&::-webkit-progress-bar]:bg-[#E6EBF2] dark:[&::-webkit-progress-bar]:bg-[#16243A] [&::-webkit-progress-value]:bg-[#0f2040] [&::-moz-progress-bar]:bg-[#0f2040] dark:[&::-webkit-progress-value]:bg-[#7DB6F3] dark:[&::-moz-progress-bar]:bg-[#7DB6F3]"
            />
          </div>
        )}

        <div className={ADMIN.modalActions}>
          <button type="button" className={ADMIN.btnGhost} onClick={onClose} disabled={sibuk}>
            {rencana ? 'Batal' : 'Tutup'}
          </button>
          {rencana && (
            <button
              type="button"
              className={ADMIN.btnSolid}
              onClick={simpan}
              disabled={sibuk || jumlahTulis === 0}
            >
              {sibuk
                ? 'Menyimpan…'
                : jumlahTulis === 0
                  ? 'Tidak ada perubahan'
                  : `Impor ${jumlahTulis} perubahan`}
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}

/** Ringkasan rencana impor: kode baru per tingkat, perubahan, peringatan, dan baris dilewati. */
function Pratinjau({ rencana }) {
  const { ringkas, peringatan, galat, jumlahPeringatan, jumlahGalat } = rencana;
  const info = [
    ringkas.namaBerubah > 0 && `${ringkas.namaBerubah} keterangan kode diperbarui`,
    ringkas.diaktifkan > 0 && `${ringkas.diaktifkan} kode nonaktif diaktifkan kembali`,
    ringkas.sama > 0 && `${ringkas.sama} kode sudah ada dan sama (dilewati)`,
    ringkas.dipadatkan > 0 &&
      `${ringkas.dipadatkan} kode satu digit dibaca dua digit (mis. 1 → 01; nol di depan biasanya hilang bila CSV dibuka di Excel)`,
  ].filter(Boolean);

  return (
    <div className={`mt-4 ${ANIM.muncul}`}>
      <p className={`text-[12.5px] mb-2.5 ${T.inkMuted}`}>
        {ringkas.barisData} baris data dibaca. Kode baru yang akan ditambahkan:
      </p>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {HIERARKI_KODE.map((label, t) => (
          <div
            key={label}
            className={`rounded-xl border px-3 py-2.5 ${T.border} ${T.surface2} ${ANIM.muncul} ${jedaKe(t)}`}
          >
            <div className={`text-[11px] font-semibold ${T.inkMuted}`}>{label}</div>
            <div className={`${FONT.head} text-xl font-extrabold ${T.ink}`}>
              {ringkas.baruPerTingkat[t]}
            </div>
          </div>
        ))}
      </div>

      {info.length > 0 && (
        <ul className={`mt-3 space-y-1 text-[12.5px] ${T.ink2}`}>
          {info.map((t) => (
            <li key={t} className="flex gap-2 items-start">
              <FaCheckCircle size={11} className={`shrink-0 mt-[3px] ${STATUS.goodInk}`} />
              {t}
            </li>
          ))}
        </ul>
      )}

      {jumlahPeringatan > 0 && (
        <DaftarCatatan
          judul={`${jumlahPeringatan} peringatan (baris dilewati sebagian)`}
          isi={peringatan}
          sisa={jumlahPeringatan - peringatan.length}
          kelas={`${STATUS.warnBg} ${STATUS.warnInk}`}
        />
      )}
      {jumlahGalat > 0 && (
        <DaftarCatatan
          judul={`${jumlahGalat} baris tidak sah (dilewati)`}
          isi={galat}
          sisa={jumlahGalat - galat.length}
          kelas={`${STATUS.critBg} ${STATUS.critInk}`}
        />
      )}
    </div>
  );
}

function DaftarCatatan({ judul, isi, sisa, kelas }) {
  return (
    <div className={`mt-3 rounded-[10px] px-3.5 py-3 text-[12.5px] ${kelas}`}>
      <div className="font-bold mb-1.5">{judul}</div>
      <ul className="max-h-40 overflow-y-auto space-y-1 pr-1">
        {isi.map((c, i) => (
          <li key={i} className="leading-[1.45]">
            <span className={`${FONT.mono} font-semibold`}>Baris {c.baris}:</span> {c.pesan}
          </li>
        ))}
        {sisa > 0 && <li className="italic">…dan {sisa} lainnya.</li>}
      </ul>
    </div>
  );
}
