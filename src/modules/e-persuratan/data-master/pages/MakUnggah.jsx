/**
 * Halaman Unggah Excel SAKTI (`/e-persuratan/mak-setup/unggah`), dibuka dari tombol di MAK Setup dan
 * tidak punya menu sendiri. Laporan FA Detail (16 Segmen) dibaca apa adanya di browser; peninjauan
 * dan penyimpanannya ada di `TinjauUnggahan`.
 */
import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { FaArrowLeft, FaCircleNotch, FaExclamationTriangle, FaFileExcel } from 'react-icons/fa';
import ToastViewport from '@/components/ToastViewport';
import { useAuth } from '@/context/AuthContext';
import { tahunIni } from '@/utils/nilai';
import { showToast } from '@/utils/toastStore';
import { ADMIN, STATUS, T } from '@/utils/uiTokens';
import TinjauUnggahan from '../components/TinjauUnggahan';
import { HALAMAN } from '../kelas';
import { bacaFaDetail } from '../utils/faDetail';

const MAKS_BERKAS = 10 * 1024 * 1024;

export default function MakUnggah() {
  const { isSuperAdmin } = useAuth();
  const navigate = useNavigate();
  const { state: asal } = useLocation(); // { tahun, versiId } yang sedang dibuka di MAK Setup
  const [berkas, setBerkas] = useState(null); // { laporan, nama }
  const [membaca, setMembaca] = useState(false);
  const [galat, setGalat] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const urutan = useRef(0);
  const terpasang = useRef(false);
  useEffect(() => {
    terpasang.current = true;
    return () => {
      terpasang.current = false;
    };
  }, []);

  const kembali = () => navigate('/e-persuratan/mak-setup', { state: asal });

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

  const selesai = ({ tahun, versiId, pesan }) => {
    showToast(pesan);
    // Pengguna yang sudah pindah halaman selagi menyimpan tidak ditarik kembali
    if (terpasang.current) navigate('/e-persuratan/mak-setup', { state: { tahun, versiId } });
  };

  return (
    <div className={HALAMAN}>
      <button type="button" className={ADMIN.crumb} onClick={kembali} disabled={sibuk}>
        <FaArrowLeft size={11} />
        MAK Setup
      </button>
      <h1 className={ADMIN.h1}>Unggah Excel SAKTI</h1>
      <p className={`${ADMIN.sub} mb-5`}>
        {berkas
          ? 'Periksa rekapannya dulu. Belum ada yang disimpan sampai Anda menekan tombol simpan di bawah.'
          : 'Pilih laporan FA Detail (16 Segmen) .xlsx dari SAKTI apa adanya, tanpa mengubah formatnya. Tahun anggaran dan periodenya dibaca dari berkas.'}
      </p>

      {berkas ? (
        <TinjauUnggahan
          laporan={berkas.laporan}
          namaBerkas={berkas.nama}
          versiAwalId={asal?.versiId || ''}
          onGantiBerkas={() => setBerkas(null)}
          onBatal={kembali}
          onSelesai={selesai}
          sibuk={sibuk}
          setSibuk={setSibuk}
        />
      ) : (
        <>
          <label
            className={`flex flex-col items-center justify-center gap-2.5 text-center min-h-[300px] rounded-[14px] border-2 border-dashed px-4 py-10 cursor-pointer ${T.borderStrong} ${T.hoverSurface2}`}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (!membaca) baca(e.dataTransfer.files?.[0]);
            }}
          >
            {membaca ? (
              <FaCircleNotch size={30} className={`animate-spin ${T.inkMuted}`} />
            ) : (
              <FaFileExcel size={34} className={STATUS.goodInk} />
            )}
            <span className={`text-[15px] font-bold ${T.ink}`}>
              {membaca ? 'Membaca berkas…' : 'Pilih atau seret berkas Excel ke sini'}
            </span>
            <span className={`text-[12.5px] ${T.inkMuted}`}>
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
        </>
      )}
      <ToastViewport />
    </div>
  );
}
