/**
 * MAK Setup (MakSetupPage purwarupa admin) untuk Keuangan: isi satu Versi MAK (`mak_node`) dalam
 * tampilan Rekap. Versi dibuat atau diperbarui dari Excel FA Detail SAKTI (Unggah Excel SAKTI), dan
 * angkanya (pagu, realisasi, sisa) mengikuti SAKTI; realisasi LPJ di web tidak menguranginya.
 * Versi aktif + tanggal berlakunya menentukan MAK yang dipakai LPJ. Isi versi tetap bisa diperbaiki
 * manual (tambah/edit/hapus per baris, Import CSV); hasilnya ditandai Manual.
 * Hapus node lewat Function: node yang sudah dipakai realisasi dinonaktifkan, bukan dihapus.
 */
import React, { useMemo, useRef, useState } from 'react';
import {
  FaCog,
  FaCopy,
  FaDownload,
  FaExclamationTriangle,
  FaFileExcel,
  FaPlus,
  FaTable,
  FaUpload,
} from 'react-icons/fa';
import StrukturHierarki from '@/components/StrukturHierarki/StrukturHierarki';
import { indeksHierarki } from '@/components/StrukturHierarki/hierarkiUtils';
import ToastViewport from '@/components/ToastViewport';
import { useAuth } from '@/context/AuthContext';
import { PANJANG } from '@/utils/batas';
import { keDate, tahunIni, tanggalIso } from '@/utils/nilai';
import { pesanGalat } from '@/utils/pesanGalat';
import { showToast } from '@/utils/toastStore';
import { ADMIN, GOLD, NAVY, STATUS, T } from '@/utils/uiTokens';
import { LABEL_TINGKAT, versiPada } from '../../makPohon';
import { useDipa } from '../../useDipa';
import { useDaftarVersiMak, useNodeVersi } from '../../useVersiMak';
import IsianRealisasi from '../components/IsianRealisasi';
import KartuDipa from '../components/KartuDipa';
import MakCopyModal from '../components/MakCopyModal';
import MakImportModal from '../components/MakImportModal';
import MakRekap from '../components/MakRekap';
import ModalUnggahSakti from '../components/ModalUnggahSakti';
import ModalVersi from '../components/ModalVersi';
import { HALAMAN } from '../kelas';
import {
  aturVersiMak,
  hapusNodeMak,
  idNodeBaru,
  isiVersi,
  simpanDipa,
  simpanImport,
  simpanVersiMak,
  tambahNode,
  ubahNode,
} from '../services/makDb';
import {
  HIERARKI_MAK,
  TINGKAT_DARI_LABEL,
  bacaRealisasi,
  buatAgregat,
  formatTanggalID,
  namaPeriode,
  rencanaImportCsv,
  statusVersi,
  templateCsvMak,
} from '../utils/makUtils';

const MAK_BTN =
  'inline-flex items-center gap-[7px] px-[13px] py-2 rounded-[9px] text-[12.5px] font-bold whitespace-nowrap border';
const TAHUN_MIN = 2024;
const TAHUN_MAKS = 2100;

/** Galat dengan pesan siap tampil (StrukturHierarki menampilkan `pesan` apa adanya). */
const galatPengguna = (pesan) => Object.assign(new Error(pesan), { pesan });

export default function MakSetup() {
  const { currentUser, isSuperAdmin } = useAuth();
  const uid = currentUser?.uid || '';
  const [tahun, setTahun] = useState(tahunIni);
  const [tahunTeks, setTahunTeks] = useState(() => String(tahunIni()));
  const [versiPilihan, setVersiPilihan] = useState(''); // '' = versi yang dipakai hari ini
  const [modalVersi, setModalVersi] = useState(null); // null | 'atur' | 'baru'
  const [copyOpen, setCopyOpen] = useState(false);
  const [unggahOpen, setUnggahOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  const fileInputRef = useRef(null);

  const { daftar, memuat: memuatVersi } = useDaftarVersiMak(tahun);
  const berlaku = versiPada(daftar, tanggalIso());
  const versi = daftar.find((v) => v.id === versiPilihan) || berlaku || daftar[0] || null;
  const { nodes, memuat: memuatIsi } = useNodeVersi(versi?.id);
  const memuat = memuatVersi || memuatIsi;
  const { dipa } = useDipa(tahun);
  // Sama dengan rules: anggaran lebih dari setahun lalu hanya diubah Super Admin
  const terbuka = tahun >= tahunIni() - 1 || isSuperAdmin;

  // Bentuk node untuk StrukturHierarki (nama field tampilan komponen bersama)
  const tampil = useMemo(
    () =>
      nodes.map((n) => ({
        id: n.id,
        kode: n.kode || '',
        name: n.aktif === false ? `${n.nama} · nonaktif` : n.nama,
        nameAsli: n.nama,
        type: LABEL_TINGKAT[n.tingkat],
        parentId: n.indukId ?? null,
        pagu: n.pagu,
        lockPagu: n.lockPagu || 0,
        realisasiLalu: n.realisasiLalu || 0,
        realisasiIni: n.realisasiIni || 0,
        manual: n.diubahManual === true,
        aktif: n.aktif !== false,
      })),
    [nodes],
  );
  const indeks = useMemo(() => indeksHierarki(tampil), [tampil]);
  const agregat = useMemo(() => buatAgregat(indeks), [indeks]);

  const ubahTahun = (teks) => {
    setTahunTeks(teks);
    const t = Number(teks);
    if (/^\d{4}$/.test(teks) && t >= TAHUN_MIN && t <= TAHUN_MAKS) setTahun(t);
  };
  /** Buka versi tertentu (hasil unggah/copy bisa di tahun lain). */
  const bukaVersi = (keTahun, versiId) => {
    setTahun(keTahun);
    setTahunTeks(String(keTahun));
    setVersiPilihan(versiId);
  };

  // ─── Simpan / hapus node (dari StrukturHierarki) ──────────────────────────
  const simpanNode = async (isian) => {
    const { mode, id, parentId, type, kode, name, pagu, aktif } = isian;
    if (!terbuka)
      throw galatPengguna(
        `Anggaran ${tahun} sudah ditutup; hanya Super Admin yang bisa mengubahnya.`,
      );
    const tingkat = TINGKAT_DARI_LABEL[type];
    if (kode.length > PANJANG.kodeMak)
      throw galatPengguna(`Kode maksimal ${PANJANG.kodeMak} karakter.`);
    if (name.length > PANJANG.namaMak)
      throw galatPengguna(`Nama maksimal ${PANJANG.namaMak} karakter.`);
    if (tingkat === 'item' && !(Number.isInteger(pagu) && pagu >= 0 && pagu <= 1e12)) {
      throw galatPengguna('Pagu harus berupa rupiah bulat.');
    }
    const lama = indeks.byId.get(id);
    const realisasiLalu = bacaRealisasi(isian.realisasiLalu, lama?.realisasiLalu);
    const realisasiIni = bacaRealisasi(isian.realisasiIni, lama?.realisasiIni);
    if (tingkat === 'item' && (realisasiLalu === null || realisasiIni === null)) {
      throw galatPengguna('Realisasi harus berupa rupiah bulat.');
    }
    const isi = { tingkat, kode, nama: name, pagu, realisasiLalu, realisasiIni };
    try {
      if (mode === 'edit') await ubahNode(id, { ...isi, aktif }, uid);
      else {
        await tambahNode(
          { ...isi, tahunAnggaran: tahun, versiId: versi.id, indukId: parentId },
          uid,
        );
      }
    } catch (err) {
      throw galatPengguna(pesanGalat(err, 'Gagal menyimpan data.'));
    }
  };

  const hapusNode = async ([akarId]) => {
    if (!terbuka)
      throw galatPengguna(
        `Anggaran ${tahun} sudah ditutup; hanya Super Admin yang bisa mengubahnya.`,
      );
    try {
      const hasil = await hapusNodeMak(akarId);
      return hasil.dinonaktifkan
        ? `Sudah dipakai realisasi, jadi ${hasil.dinonaktifkan} data dinonaktifkan (tidak bisa dipilih lagi).`
        : `${hasil.dihapus} data berhasil dihapus.`;
    } catch (err) {
      throw galatPengguna(pesanGalat(err, 'Gagal menghapus data.'));
    }
  };

  // ─── Versi: buat kosong, copy, atur, hapus ────────────────────────────────
  /** Jalankan aksi versi dengan penanda sibuk; galat tampil sebagai toast. */
  const jalankan = async (aksi, pesanGagal) => {
    setSibuk(true);
    try {
      await aksi();
    } catch (err) {
      showToast(pesanGalat(err, pesanGagal), 'error');
    } finally {
      setSibuk(false);
    }
  };

  const simpanVersi = ({ nama, berlakuMulai }) =>
    jalankan(async () => {
      if (modalVersi === 'baru') {
        const hasil = await simpanVersiMak({
          mode: 'baru',
          tahunAnggaran: tahun,
          nama,
          berlakuMulai,
          nodes: [],
        });
        bukaVersi(tahun, hasil.versiId);
        showToast(`${nama} dibuat.`);
      } else {
        await aturVersiMak(versi.id, nama, berlakuMulai);
        setVersiPilihan(versi.id);
        showToast('Pengaturan versi tersimpan.');
      }
      setModalVersi(null);
    }, 'Gagal menyimpan versi.');

  const hapusVersi = () =>
    jalankan(async () => {
      const { dihapus } = await hapusNodeMak(versi.id);
      setModalVersi(null);
      setVersiPilihan('');
      showToast(`${versi.nama} dihapus (${dihapus} data). Bisa diurungkan dari History MAK.`);
    }, 'Gagal menghapus versi.');

  const copyVersi = ({ tahun: ke, nama, berlakuMulai }) =>
    jalankan(async () => {
      const isi = isiVersi(nodes, versi.id, { denganRealisasi: ke === tahun });
      const hasil = await simpanVersiMak({
        mode: 'baru',
        tahunAnggaran: ke,
        nama,
        berlakuMulai,
        nodes: isi,
      });
      setCopyOpen(false);
      bukaVersi(ke, hasil.versiId);
      showToast(`${isi.length} data disalin ke ${nama} (${ke}).`);
    }, 'Gagal menyalin versi.');

  // ─── Import CSV ───────────────────────────────────────────────────────────
  const downloadTemplate = () => {
    const url = URL.createObjectURL(
      new Blob([templateCsvMak(tahun)], { type: 'text/csv;charset=utf-8;' }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = `Template_Import_MAK_${tahun}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Template CSV berhasil diunduh.');
  };

  const prosesImport = async () => {
    const file = fileInputRef.current?.files?.[0];
    if (!file) {
      showToast('Pilih file CSV terlebih dahulu.', 'error');
      return;
    }
    setSibuk(true);
    try {
      let rencana;
      try {
        rencana = rencanaImportCsv(nodes, await file.text(), idNodeBaru, versi);
      } catch (err) {
        showToast(`Gagal import: ${err.message}`, 'error');
        return;
      }
      await simpanImport(rencana, uid);
      setImportOpen(false);
      showToast(
        `Import CSV berhasil: ${rencana.baru.length} data baru, ${rencana.ubah.length} Item diperbarui (pagu/realisasi).`,
      );
    } catch (err) {
      showToast(pesanGalat(err, 'Gagal menyimpan hasil import.'), 'error');
    } finally {
      setSibuk(false);
    }
  };

  const simpanDataDipa = async (data) => {
    try {
      await simpanDipa(tahun, data, uid, !!dipa);
      showToast(`DIPA ${tahun} tersimpan.`);
    } catch (err) {
      showToast(pesanGalat(err, 'Gagal menyimpan DIPA.'), 'error');
      throw err;
    }
  };

  // ─── Tampilan ─────────────────────────────────────────────────────────────
  const tombolUnggah = (
    <button
      type="button"
      className={`${MAK_BTN} border-transparent cursor-pointer text-white disabled:opacity-55 disabled:cursor-not-allowed ${NAVY.bg} ${NAVY.hoverBg}`}
      onClick={() => setUnggahOpen(true)}
    >
      <FaFileExcel size={11} />
      Unggah Excel SAKTI
    </button>
  );
  const slotToolbar = () => (
    <div className="flex flex-wrap items-center gap-2 min-w-0 sm:shrink-0">
      {tombolUnggah}
      <button
        type="button"
        className={`${MAK_BTN} cursor-pointer hover:brightness-95 disabled:opacity-55 disabled:cursor-not-allowed ${STATUS.infoBg} ${STATUS.infoInk} ${STATUS.infoBorder}`}
        onClick={() => setImportOpen(true)}
        disabled={!terbuka}
      >
        <FaUpload size={11} />
        Import CSV
      </button>
      <button
        type="button"
        className={`${MAK_BTN} cursor-pointer hover:brightness-95 ${GOLD.tintBg} ${GOLD.strongText} ${GOLD.strongBorder}`}
        onClick={() => setCopyOpen(true)}
      >
        <FaCopy size={11} />
        Copy Versi
      </button>
      <button
        type="button"
        className={`${MAK_BTN} opacity-55 cursor-not-allowed ${T.surface2} ${T.inkMuted} ${T.border}`}
        disabled
        title="Segera hadir"
      >
        <FaDownload size={11} />
        Export
      </button>
    </div>
  );

  // Jendela Tambah/Edit: tingkat Item punya isian realisasi di bawah Pagu
  const isianItem = (data, ubah) =>
    data.type === LABEL_TINGKAT.item && (
      <IsianRealisasi data={data} ubah={ubah} lama={indeks.byId.get(data.id)} />
    );

  const sumber = versi?.sumber;
  const diunggah = keDate(sumber?.diunggahPada);
  const ketVersi = !versi
    ? 'Versi MAK → Program → Kegiatan → KRO → Output → Komponen → Sub Komponen → Akun → Item'
    : sumber
      ? `Data SAKTI periode ${namaPeriode(sumber.periode)}${
          diunggah ? `, diunggah ${formatTanggalID(tanggalIso(diunggah))}` : ''
        } · ${sumber.judul}`
      : 'Versi ini belum pernah diisi dari Excel SAKTI; angkanya dari isian sebelumnya.';

  const viewRekap = {
    key: 'rekap',
    label: 'Rekap',
    icon: FaTable,
    render: (ctx) => (
      <MakRekap
        {...ctx}
        // Baris versi diatur lewat jendela Atur Versi (nama, aktif, tanggal berlaku)
        aksi={{
          ...ctx.aksi,
          ubah: (id) => (id === versi?.id ? setModalVersi('atur') : ctx.aksi.ubah(id)),
        }}
        versiId={versi?.id}
        agregat={agregat}
        bolehUbah={terbuka}
      />
    ),
  };

  return (
    <div className={HALAMAN}>
      <section>
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className={ADMIN.h1}>Struktur MAK</h1>
            <p className={ADMIN.sub}>{ketVersi}</p>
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
            {versi && (
              <span className="flex items-center gap-2 min-w-0 max-w-full">
                <label htmlFor="versi-mak" className="whitespace-nowrap">
                  Versi MAK
                </label>
                <select
                  id="versi-mak"
                  className={`${ADMIN.control} max-w-[280px] min-w-0 flex-1`}
                  value={versi.id}
                  onChange={(e) => setVersiPilihan(e.target.value)}
                >
                  {daftar.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.nama} · {statusVersi(v, berlaku?.id).teks}
                    </option>
                  ))}
                </select>
                {terbuka && (
                  <>
                    <button
                      type="button"
                      className={ADMIN.rowBtn}
                      title="Atur versi ini (nama, aktif, tanggal berlaku)"
                      aria-label="Atur versi MAK"
                      onClick={() => setModalVersi('atur')}
                    >
                      <FaCog size={13} />
                    </button>
                    <button
                      type="button"
                      className={ADMIN.rowBtn}
                      title="Buat versi kosong"
                      aria-label="Buat versi MAK kosong"
                      onClick={() => setModalVersi('baru')}
                    >
                      <FaPlus size={12} />
                    </button>
                  </>
                )}
              </span>
            )}
          </div>
        </div>

        {!terbuka && (
          <div className={`${ADMIN.warnBanner} mb-4`}>
            <FaExclamationTriangle size={12} className="shrink-0 mt-0.5" />
            <span>
              Anggaran {tahun} sudah ditutup: struktur hanya bisa dilihat. Perubahan hanya oleh
              Super Admin.
            </span>
          </div>
        )}

        {!memuatVersi && versi && !berlaku && (
          <div className={`${ADMIN.warnBanner} mb-4`}>
            <FaExclamationTriangle size={12} className="shrink-0 mt-0.5" />
            <span>
              Belum ada versi MAK {tahun} yang aktif, jadi LPJ {tahun} belum bisa memilih MAK. Buka
              Atur Versi lalu isi tanggal berlakunya.
            </span>
          </div>
        )}

        {/* Kunci harus beda dengan StrukturHierarki di bawah: kunci kembar dalam satu induk
              membuat kartu lama tidak dibuang React sehingga menumpuk setiap ganti tahun. */}
        <KartuDipa
          key={`dipa-${tahun}`}
          tahun={tahun}
          tahunNodeId={dipa?.tahunNodeId || versi?.id || ''}
          dipa={dipa}
          bolehUbah={terbuka}
          onSimpan={simpanDataDipa}
        />

        {memuat ? (
          <p className={ADMIN.empty}>Memuat struktur MAK...</p>
        ) : !versi ? (
          <div className={`border rounded-[14px] ${T.border} ${ADMIN.empty}`}>
            <p>
              Belum ada versi MAK {tahun}.
              {terbuka && ' Unggah laporan FA Detail (16 Segmen) dari SAKTI untuk membuatnya.'}
            </p>
            {terbuka && (
              <div className="flex flex-wrap justify-center gap-2 mt-4">
                {tombolUnggah}
                <button
                  type="button"
                  className={`${MAK_BTN} cursor-pointer ${T.borderStrong} ${T.ink} ${T.hoverSurface2}`}
                  onClick={() => setModalVersi('baru')}
                >
                  <FaPlus size={11} />
                  Buat Versi Kosong
                </button>
              </div>
            )}
          </div>
        ) : (
          <StrukturHierarki
            key={`struktur-${versi.id}`}
            nodes={tampil}
            hierarchy={HIERARKI_MAK}
            denganPagu
            denganStatus
            hanyaTambahan
            viewTambahan={[viewRekap]}
            slotToolbar={slotToolbar}
            isianTambahan={isianItem}
            onSimpan={simpanNode}
            onHapus={hapusNode}
          />
        )}
      </section>

      {unggahOpen && (
        <ModalUnggahSakti
          versiAwalId={versi?.id || ''}
          isSuperAdmin={isSuperAdmin}
          onClose={() => setUnggahOpen(false)}
          onSelesai={(hasil) => {
            setUnggahOpen(false);
            bukaVersi(hasil.tahun, hasil.versiId);
            showToast(hasil.pesan);
          }}
        />
      )}
      {modalVersi && (
        <ModalVersi
          versi={modalVersi === 'atur' ? versi : null}
          tahun={tahun}
          daftar={daftar}
          sibuk={sibuk}
          onClose={() => setModalVersi(null)}
          onSimpan={simpanVersi}
          onHapus={hapusVersi}
        />
      )}
      {copyOpen && versi && (
        <MakCopyModal
          versi={versi}
          tahunMin={TAHUN_MIN}
          tahunMaks={TAHUN_MAKS}
          onClose={() => setCopyOpen(false)}
          onSubmit={copyVersi}
          sibuk={sibuk}
        />
      )}
      {importOpen && (
        <MakImportModal
          namaVersi={versi?.nama || ''}
          fileInputRef={fileInputRef}
          onClose={() => setImportOpen(false)}
          onDownloadTemplate={downloadTemplate}
          onSubmit={prosesImport}
          sibuk={sibuk}
        />
      )}
      <ToastViewport />
    </div>
  );
}
