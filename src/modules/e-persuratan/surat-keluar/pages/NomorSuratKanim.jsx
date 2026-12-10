/**
 * Penomoran Surat Kanim Buleleng (NomorSuratPage purwarupa admin): tab Daftar Nomor (register),
 * Hierarki Kode, dan Pengaturan nomor urut.
 * Semua pegawai bisa meminta nomor (Function terbitkanNomorSurat); Hierarki Kode dan Pengaturan
 * hanya untuk Keuangan/Super Admin (ditegakkan rules & Function).
 */
import React, { useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { FaCog, FaListOl, FaPlus, FaSitemap, FaUpload } from 'react-icons/fa';
import StrukturHierarki from '@/components/StrukturHierarki/StrukturHierarki';
import ToastViewport from '@/components/ToastViewport';
import { useAuth } from '@/context/AuthContext';
import { PANJANG } from '@/utils/batas';
import { pesanGalat } from '@/utils/pesanGalat';
import { ADMIN, GOLD, STATUS, T } from '@/utils/uiTokens';
import { ANIM } from '@/utils/animasi';
import { gulirDanSorot, gulirKeAtas } from '../../gulirPintar';
import ImporKodeSuratModal from '../components/nomor-surat/ImporKodeSuratModal';
import PengaturanNomor from '../components/nomor-surat/PengaturanNomor';
import RegisterNomorSurat from '../components/nomor-surat/RegisterNomorSurat';
import TambahNomorSurat from '../components/nomor-surat/TambahNomorSurat';
import { HIERARKI_KODE } from '../data/nomorSuratConfig';
import { useKodeSurat } from '../hooks/useNomorSurat';
import { nonaktifkanKodeSurat, tambahKodeSurat, ubahKodeSurat } from '../services/nomorSurat';

const TABS = [
  { key: 'daftar', label: 'Daftar Nomor', icon: FaListOl },
  { key: 'hierarki', label: 'Hierarki Kode', icon: FaSitemap, keuangan: true },
  { key: 'pengaturan', label: 'Pengaturan', icon: FaCog, keuangan: true },
];

const KODE_SAH = /^[A-Za-z0-9./-]+$/;
const galatPengguna = (pesan) => Object.assign(new Error(pesan), { pesan });

export default function NomorSuratKanim() {
  const location = useLocation();
  const { currentUser, isKeuangan } = useAuth();
  const uid = currentUser?.uid || '';
  const tabs = TABS.filter((t) => !t.keuangan || isKeuangan);
  const tabAwal = tabs.some((t) => t.key === location.state?.tab) ? location.state.tab : 'daftar';
  const [tab, setTab] = useState(tabAwal);
  const [formTambah, setFormTambah] = useState(false);
  const [imporBuka, setImporBuka] = useState(false);

  const kode = useKodeSurat();
  const kartuRef = useRef(null);

  // Kembali dari form Tambah: bila nomor baru terbit, gulir ke barisnya di Daftar Nomor lalu sorot
  function tutupForm(nomor) {
    setFormTambah(false);
    if (!nomor) return gulirKeAtas(kartuRef.current);
    setTab('daftar');
    const pilih = `[data-nomor="${CSS.escape(nomor)}"]`;
    // Kartu (ponsel) dan tabel (layar lebar) sama-sama ada di DOM: pilih yang sedang tampil
    const tampil = () =>
      [...(kartuRef.current?.querySelectorAll(pilih) || [])].find((el) => el.offsetParent !== null);
    gulirDanSorot(tampil, { posisi: 'tengah' });
  }

  // ─── Hierarki kode (Keuangan) ─────────────────────────────────────────────
  const simpanKode = async ({ mode, id, parentId, type, kode: kodeBaru, name, aktif }) => {
    const k = String(kodeBaru || '').trim();
    const nama = String(name || '').trim();
    if (!k || k.length > PANJANG.kodeSurat || !KODE_SAH.test(k)) {
      throw galatPengguna(
        `Kode wajib diisi (maks. ${PANJANG.kodeSurat} karakter: huruf, angka, titik, garis miring, atau tanda hubung).`,
      );
    }
    if (!nama || nama.length > PANJANG.namaKodeSurat) {
      throw galatPengguna(`Nama wajib diisi (maks. ${PANJANG.namaKodeSurat} karakter).`);
    }
    try {
      if (mode === 'edit') await ubahKodeSurat(id, { kode: k, nama, aktif: aktif !== false }, uid);
      else {
        await tambahKodeSurat(
          { kode: k, nama, tingkat: HIERARKI_KODE.indexOf(type), indukId: parentId ?? null },
          uid,
        );
      }
    } catch (err) {
      throw galatPengguna(pesanGalat(err, 'Gagal menyimpan kode surat.'));
    }
  };

  // Kode surat tidak dihapus (nomor lama tetap memakainya): kode & turunannya dinonaktifkan
  const nonaktifkanKode = async (ids) => {
    const aktif = ids.filter((id) => kode.nodes.find((n) => n.id === id)?.aktif);
    if (!aktif.length) return 'Kode ini sudah nonaktif.';
    try {
      await nonaktifkanKodeSurat(aktif, uid);
    } catch (err) {
      throw galatPengguna(pesanGalat(err, 'Gagal menonaktifkan kode surat.'));
    }
    return `${aktif.length} kode dinonaktifkan (tidak bisa dipilih lagi; nomor lama tetap tercatat).`;
  };

  return (
    <div className={`min-h-full ${T.ground}`}>
      <div className={ADMIN.page}>
        <section ref={kartuRef} className={ADMIN.card}>
          {formTambah ? (
            <TambahNomorSurat indeks={kode.indeksAktif} onKembali={tutupForm} />
          ) : (
            <>
              <div className="flex flex-wrap gap-2.5 items-center justify-between mb-[18px]">
                <h1 className={ADMIN.h1}>Penomoran Surat Kanim Buleleng</h1>
                {tab === 'daftar' && (
                  <button
                    type="button"
                    className={ADMIN.btnAdd}
                    data-mekar
                    onClick={(e) => {
                      gulirKeAtas(e.currentTarget); // form dibuka dari atas
                      setFormTambah(true);
                    }}
                  >
                    <FaPlus size={11} className={GOLD.text} />
                    Tambah Nomor Surat
                  </button>
                )}
              </div>

              <div
                className={`${ADMIN.seg} w-fit max-sm:w-full mb-[18px]`}
                role="tablist"
                aria-label="Menu nomor surat"
              >
                {tabs.map(({ key, label, icon: Icon }) => (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === key}
                    key={key}
                    className={`${tab === key ? ADMIN.segActive : ADMIN.segBtn} max-sm:flex-1 max-sm:justify-center max-sm:px-2 max-sm:[&>svg]:hidden`}
                    onClick={() => setTab(key)}
                  >
                    <Icon size={12} />
                    {label}
                  </button>
                ))}
              </div>

              {/* Isi tab dipasang ulang (key) agar memudar naik setiap ganti tab */}
              <div key={tab} className={ANIM.muncul}>
                {tab === 'daftar' && <RegisterNomorSurat />}
                {tab === 'hierarki' && (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2.5 mb-3.5">
                      <p
                        className={`text-[12.5px] leading-[1.6] min-w-0 flex-[1_1_260px] ${T.inkMuted}`}
                      >
                        {HIERARKI_KODE.join(' → ')}. Kode yang sudah dipakai tidak dihapus, hanya
                        dinonaktifkan.
                      </p>
                      <button
                        type="button"
                        className={`inline-flex items-center gap-[7px] px-[13px] py-2 rounded-[9px] text-[12.5px] font-bold whitespace-nowrap border cursor-pointer hover:brightness-95 disabled:opacity-55 disabled:cursor-not-allowed ${STATUS.infoBg} ${STATUS.infoInk} ${STATUS.infoBorder} ${ANIM.tekan}`}
                        onClick={() => setImporBuka(true)}
                        disabled={kode.memuat}
                      >
                        <FaUpload size={11} />
                        Impor CSV
                      </button>
                    </div>
                    {kode.memuat ? (
                      <p className={ADMIN.empty}>Memuat hierarki kode...</p>
                    ) : (
                      <StrukturHierarki
                        nodes={kode.nodes}
                        hierarchy={HIERARKI_KODE}
                        denganStatus
                        onSimpan={simpanKode}
                        onHapus={nonaktifkanKode}
                        pesanPohonKosong="Belum ada kode surat. Tambahkan KOP lewat tampilan Explorer."
                      />
                    )}
                  </>
                )}
                {tab === 'pengaturan' && <PengaturanNomor />}
              </div>
            </>
          )}
        </section>
      </div>
      {imporBuka && (
        <ImporKodeSuratModal nodes={kode.nodes} uid={uid} onClose={() => setImporBuka(false)} />
      )}
      <ToastViewport />
    </div>
  );
}
