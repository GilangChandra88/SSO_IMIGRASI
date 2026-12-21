/**
 * Halaman Supplier (`/e-persuratan/supplier`), terbuka untuk semua pegawai: daftar penyedia
 * barang/jasa (`lpj_penyedia`) yang bisa dipilih sebagai pelaksana LPJ Perjadin & Non-Perjadin
 * (juga pelaksana utama). Semua pegawai boleh menambah; supplier diubah atau dinonaktifkan oleh
 * pembuatnya, atau oleh Keuangan/Super Admin (ditegakkan rules). Tidak ada hapus.
 */
import React, { useMemo, useState } from 'react';
import { FaPen, FaPlus, FaSearch, FaToggleOff, FaToggleOn, FaTruck } from 'react-icons/fa';
import ToastViewport from '@/components/ToastViewport';
import { useAuth } from '@/context/AuthContext';
import { usePegawaiRingkas } from '@/context/usePegawaiRingkas';
import { ANIM } from '@/utils/animasi';
import { pesanGalat } from '@/utils/pesanGalat';
import { showToast } from '@/utils/toastStore';
import { ADMIN, FONT, STATUS, T } from '@/utils/uiTokens';
import SupplierModal from '../components/SupplierModal';
import { useSupplier } from '../hooks/useSupplier';
import { aturAktifSupplier } from '../services/supplierDb';
import { JENIS_IDENTITAS } from '../utils/supplier';

const HALAMAN = `${FONT.body} ${T.surface} ${T.ink} min-h-[calc(100dvh-56px)] md:min-h-dvh w-full px-4 py-4 sm:px-5`;
const LABEL_ID = Object.fromEntries(JENIS_IDENTITAS.map((j) => [j.id, j.label]));
const SARING = [
  { id: 'aktif', label: 'Aktif' },
  { id: 'nonaktif', label: 'Nonaktif' },
  { id: 'semua', label: 'Semua' },
];
const GRID = 'md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,.8fr)_minmax(0,.9fr)_150px]';

export default function SupplierPage() {
  const { currentUser, isKeuangan, isSuperAdmin } = useAuth();
  const uid = currentUser?.uid || '';
  const { semua, memuat } = useSupplier();
  const { semua: pegawai } = usePegawaiRingkas();
  const [cari, setCari] = useState('');
  const [saring, setSaring] = useState('aktif');
  const [modal, setModal] = useState(null); // { supplier } | { baru: true }
  const [sibukId, setSibukId] = useState('');

  const namaPembuat = useMemo(
    () => Object.fromEntries(pegawai.filter((p) => p.authUid).map((p) => [p.authUid, p.nama])),
    [pegawai],
  );
  const bolehUbah = (s) => isKeuangan || isSuperAdmin || s.dibuatOleh === uid;

  const q = cari.trim().toLowerCase();
  const tampil = semua.filter(
    (s) =>
      (saring === 'semua' || (saring === 'aktif') === (s.aktif !== false)) &&
      (!q ||
        `${s.nama} ${s.jabatan || ''}`.toLowerCase().includes(q) ||
        String(s.nomorIdentitas || '').includes(q)),
  );
  const jumlah = {
    aktif: semua.filter((s) => s.aktif !== false).length,
    nonaktif: semua.filter((s) => s.aktif === false).length,
    semua: semua.length,
  };

  const aturAktif = async (s) => {
    setSibukId(s.id);
    try {
      await aturAktifSupplier(s.id, s.aktif === false, uid);
      showToast(
        s.aktif === false
          ? `${s.nama} diaktifkan kembali.`
          : `${s.nama} dinonaktifkan dan tidak muncul lagi di pilihan pelaksana.`,
      );
    } catch (err) {
      showToast(pesanGalat(err, 'Gagal mengubah status supplier.'), 'error');
    } finally {
      setSibukId('');
    }
  };

  return (
    <div className={HALAMAN}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className={ADMIN.h1}>Supplier</h1>
          <p className={`${ADMIN.sub} max-w-[720px]`}>
            Penyedia barang/jasa yang bisa dipilih sebagai pelaksana LPJ Perjadin maupun
            Non-Perjadin, termasuk sebagai pelaksana utama. Nomor identitasnya ikut tercetak di
            dokumen LPJ.
          </p>
        </div>
        <button type="button" className={ADMIN.btnSubmit} onClick={() => setModal({ baru: true })}>
          <FaPlus size={11} /> Tambah Supplier
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2.5 mb-3">
        <label className={`${ADMIN.search} max-w-[360px]`}>
          <FaSearch size={12} className="shrink-0" />
          <input
            type="search"
            className={ADMIN.searchInput}
            placeholder="Cari nama, jabatan, atau nomor identitas"
            value={cari}
            onChange={(e) => setCari(e.target.value)}
          />
        </label>
        <div className={ADMIN.seg} role="tablist" aria-label="Saring status supplier">
          {SARING.map((s) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={saring === s.id}
              className={saring === s.id ? ADMIN.segActive : ADMIN.segBtn}
              onClick={() => setSaring(s.id)}
            >
              {s.label} ({jumlah[s.id]})
            </button>
          ))}
        </div>
      </div>

      {memuat ? (
        <p className={ADMIN.empty}>Memuat daftar supplier...</p>
      ) : (
        <div
          key={saring}
          className={`border rounded-[14px] overflow-hidden ${T.border} ${ANIM.muncul}`}
        >
          <div
            className={`hidden md:grid gap-4 px-4 py-2.5 text-[11px] font-bold uppercase tracking-[.05em] border-b ${GRID} ${T.border} ${T.surface2} ${T.inkMuted}`}
          >
            <span>Nama / Jabatan</span>
            <span>Identitas</span>
            <span>Pangkat / Gol.</span>
            <span>Ditambahkan oleh</span>
            <span className="text-right">Aksi</span>
          </div>
          {tampil.length === 0 ? (
            <div className={`${ADMIN.empty} flex flex-col items-center gap-2`}>
              <FaTruck size={20} className={T.inkMuted} />
              {q
                ? 'Tidak ada supplier yang cocok.'
                : saring === 'nonaktif'
                  ? 'Tidak ada supplier nonaktif.'
                  : 'Belum ada supplier. Tekan Tambah Supplier untuk menambahkan.'}
            </div>
          ) : (
            tampil.map((s) => {
              const boleh = bolehUbah(s);
              const nonaktif = s.aktif === false;
              return (
                <div
                  key={s.id}
                  className={`grid grid-cols-1 gap-x-4 gap-y-1 px-4 py-3 border-b last:border-b-0 md:items-center ${GRID} ${T.border}`}
                >
                  <div className="min-w-0">
                    <p className={`text-[13.5px] font-semibold break-words ${T.ink}`}>
                      {s.nama}
                      {nonaktif && (
                        <span
                          className={`ml-2 px-2 py-0.5 rounded-full text-[10.5px] font-bold ${STATUS.critBg} ${STATUS.critInk}`}
                        >
                          Nonaktif
                        </span>
                      )}
                    </p>
                    <p className={`text-[12px] mt-0.5 break-words ${T.inkMuted}`}>
                      {s.jabatan || 'Tanpa jabatan'}
                    </p>
                  </div>
                  <p className={`text-[12.5px] ${T.ink2}`}>
                    <span className={`font-bold mr-1.5 ${T.inkMuted}`}>
                      {LABEL_ID[s.jenisIdentitas] || 'NIK'}
                    </span>
                    <span className={FONT.mono}>{s.nomorIdentitas}</span>
                  </p>
                  <p className={`text-[12.5px] ${T.ink2}`}>
                    <span className={`md:hidden ${T.inkMuted}`}>Pangkat/Gol.: </span>
                    {s.pangkat || '-'}
                  </p>
                  <p className={`text-[12.5px] ${T.inkMuted}`}>
                    <span className="md:hidden">Ditambahkan oleh </span>
                    {s.dibuatOleh === uid ? 'Anda' : namaPembuat[s.dibuatOleh] || 'Pegawai lain'}
                  </p>
                  <div className="flex md:justify-end gap-1.5 mt-1.5 md:mt-0">
                    {boleh ? (
                      <>
                        <button
                          type="button"
                          className={ADMIN.rowBtn}
                          title="Ubah supplier"
                          aria-label={`Ubah ${s.nama}`}
                          onClick={() => setModal({ supplier: s })}
                        >
                          <FaPen size={11} />
                        </button>
                        <button
                          type="button"
                          className={`inline-flex items-center gap-1.5 h-[30px] px-2.5 rounded-lg border text-[11.5px] font-semibold cursor-pointer disabled:opacity-50 ${T.border} ${T.ink2} ${T.hoverSurface2}`}
                          disabled={sibukId === s.id}
                          onClick={() => aturAktif(s)}
                        >
                          {nonaktif ? <FaToggleOn size={12} /> : <FaToggleOff size={12} />}
                          {nonaktif ? 'Aktifkan' : 'Nonaktifkan'}
                        </button>
                      </>
                    ) : (
                      <span className={`text-[11.5px] ${T.inkMuted}`}>Hanya lihat</span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {modal && (
        <SupplierModal
          supplier={modal.supplier || null}
          showToast={showToast}
          onClose={() => setModal(null)}
        />
      )}
      <ToastViewport />
    </div>
  );
}
