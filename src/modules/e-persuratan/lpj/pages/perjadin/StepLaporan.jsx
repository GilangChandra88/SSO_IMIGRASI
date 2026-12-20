import React, { useState } from 'react';
import {
  FaCheck,
  FaChevronLeft,
  FaCircleNotch,
  FaEye,
  FaRegSave,
  FaRegTrashAlt,
  FaUpload,
} from 'react-icons/fa';
import { formatUkuran } from '@/utils/berkasStorage';
import { PANJANG } from '@/utils/batas';
import { teksKosong } from '@/utils/teksBerformat';
import BannerEditFase from '../../components/BannerEditFase';
import KertasLaporan from '../../components/KertasLaporan';
import { LAP_SECTIONS } from '../../data/masterLpj';
import { teksDipa } from '../../../useDipa';
import {
  ATURAN_UNGGAHAN,
  DAFTAR_GAMBAR,
  hapusGambar,
  pesanUnggah,
  tambahGambar,
} from '../../services/unggahan';
import FotoBerkas from '../../components/FotoBerkas';
import TombolKamera from '../../components/TombolKamera';
import { pelaksanaTransaksi, pelaksanaUtamaOf } from '../../utils/lpjLogic';
import {
  UKURAN_KERTAS,
  dasarOtomatis,
  laporanFormatBaru,
  waktuTempatOtomatis,
} from '../../utils/laporanKegiatan';
import { ADMIN, BTN, FORM, T } from '@/utils/uiTokens';
import { ANIM, hapusBaris } from '@/utils/animasi';

const MAKS_FOTO = DAFTAR_GAMBAR.laporan.maks;
const UKURAN_FOTO = formatUkuran(ATURAN_UNGGAHAN.laporan.maksByte);

// Isian teks laporan yang dibatasi panjangnya (sama dengan rules)
const ISIAN_TEKS = [...LAP_SECTIONS.map(([key]) => key), 'dasar', 'waktuTempat'];

/**
 * Fase 4 — Laporan Kegiatan diketik langsung di atas kertas (purwarupa "Laporan Kegiatan") +
 * foto dokumentasi, lalu berkas diselesaikan. Foto langsung tersimpan begitu terunggah
 * (diperkecil otomatis); teks laporan ikut simpan otomatis form. Isian lama (teks biasa) diubah
 * ke teks bertanda saat pertama kali disunting (laporanFormatBaru).
 */
export default function StepLaporan({ ctx }) {
  const {
    pack,
    packView,
    pf,
    setPf,
    errors,
    setErrors,
    tandaiGalat,
    persist,
    askConfirm,
    closeConfirm,
    showToast,
    user,
    dok,
  } = ctx;
  const judulAwal = pack.uraian || '';
  const lap = laporanFormatBaru(pf.laporan, { judul: judulAwal });
  const fotos = pack.laporan?.foto || [];
  const fotoRoom = MAKS_FOTO - fotos.length;
  const [uploading, setUploading] = useState(false);
  const setLap = (patch) => {
    setPf((prev) => ({
      ...prev,
      laporan: { ...laporanFormatBaru(prev.laporan, { judul: judulAwal }), ...patch },
    }));
    // Galat isian yang disunting hilang begitu diisi
    const key = Object.keys(patch)[0];
    if (errors[key]) setErrors({ ...errors, [key]: undefined });
  };

  // Isi otomatis A.4 Dasar (SP + DIPA) & B.2 Waktu dan Tempat (SPD); penanda tangan dari SPBy
  const sp = packView.sp || {};
  const dasarAuto = dasarOtomatis([
    ...(sp.dasar || []).filter(Boolean),
    teksDipa(dok.konteks?.dipa),
  ]);
  const waktuAuto = waktuTempatOtomatis(packView.spd || {});

  async function handleFotoFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    if (fotoRoom <= 0) {
      setErrors({ ...errors, fotoData: `Sudah mencapai batas maksimal ${MAKS_FOTO} foto.` });
      return;
    }
    const gambar = files.filter((f) => ATURAN_UNGGAHAN.laporan.tipe.includes(f.type));
    const toAdd = gambar.slice(0, fotoRoom);
    if (!toAdd.length) {
      setErrors({ ...errors, fotoData: 'File harus berupa gambar (JPG/PNG).' });
      return;
    }

    setUploading(true);
    let gagal = '';
    for (const f of toAdd) {
      try {
        await tambahGambar(pack.id, 'laporan', f, user.uid);
      } catch (err) {
        gagal = pesanUnggah(err);
      }
    }
    setUploading(false);
    const dilewati = toAdd.length < files.length;
    setErrors({
      ...errors,
      fotoData:
        gagal ||
        (dilewati ? 'Sebagian file dilewati (bukan JPG/PNG atau melebihi slot).' : undefined),
    });
  }

  async function hapusFoto(foto) {
    try {
      await hapusGambar(pack.id, 'laporan', foto, user.uid);
    } catch (err) {
      showToast(pesanUnggah(err), 'error');
    }
  }

  const sudahSelesai = ctx.sudahSelesai('laporan');

  function handleSelesai() {
    const e = {};
    if (!lap.tanggalLaporan) e.tanggalLaporan = 'Wajib diisi';
    if (!String(lap.judul || '').trim()) e.judul = 'Judul laporan wajib diisi';
    LAP_SECTIONS.forEach(([key, , required]) => {
      if (required && teksKosong(lap[key])) e[key] = 'Wajib diisi';
    });
    ISIAN_TEKS.forEach((key) => {
      if (String(lap[key] || '').length > PANJANG.teksLaporan) {
        e[key] = `Maksimal ${PANJANG.teksLaporan.toLocaleString('id-ID')} karakter`;
      }
    });
    if (tandaiGalat(e)) return;
    if (sudahSelesai) {
      ctx.simpanPerubahan(ctx.pfRef.current, 'Perubahan Laporan Kegiatan tersimpan.');
      return;
    }
    askConfirm({
      label: 'Laporan Kegiatan',
      onYes: async () => {
        // Bagian terakhir dikunci → status berkas "selesai" ditulis Function
        const ok = await persist(ctx.pfRef.current, {
          quiet: true,
          kunci: 'laporan',
          tahanLangkah: true, // tetap di form ini sampai pindah ke Detail LPJ
        });
        closeConfirm();
        if (ok) {
          showToast('Berkas LPJ berhasil diselesaikan.');
          ctx.keDetail(); // berkas final: tampilkan Detail-nya
        }
      },
      onNo: async () => {
        await persist(ctx.pfRef.current, { quiet: true });
        closeConfirm();
        ctx.keDetail();
      },
    });
  }

  const ukuran = lap.ukuranKertas === 'F4' ? 'F4' : 'A4';

  return (
    <>
      {sudahSelesai && <BannerEditFase label="Laporan Kegiatan" />}

      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <p className={`text-[13px] ${T.inkMuted} max-w-[520px]`}>
          Klik langsung pada kertas untuk mengisi laporan. Bagian bertanda{' '}
          <span className="text-[#ef4444]">*</span> wajib diisi; A.4 Dasar, B.1 Pelaksana, dan B.2
          Waktu &amp; Tempat terisi otomatis dari Surat Perintah &amp; SPD.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <span className={`text-[12.5px] font-semibold ${T.ink2}`}>Ukuran kertas</span>
          <div className={ADMIN.seg} role="radiogroup" aria-label="Ukuran kertas">
            {Object.entries(UKURAN_KERTAS).map(([kode, u]) => (
              <button
                key={kode}
                type="button"
                role="radio"
                aria-checked={ukuran === kode}
                title={u.keterangan}
                onClick={() => setLap({ ukuranKertas: kode })}
                className={ukuran === kode ? ADMIN.segActive : ADMIN.segBtn}
              >
                {u.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className={BTN.sm}
            onClick={() => dok.lihat({ key: 'laporan', label: 'Laporan Kegiatan' })}
          >
            <FaEye size={12} /> Lihat PDF
          </button>
        </div>
      </div>

      <div className="mb-3.5">
        <KertasLaporan
          lap={lap}
          ubah={setLap}
          errors={errors}
          uraian={judulAwal}
          pelaksana={sp.kepada || []}
          penandaTangan={pelaksanaTransaksi(packView)}
          utama={pelaksanaUtamaOf(packView)}
          dasarAuto={dasarAuto}
          waktuAuto={waktuAuto}
        />
        {Object.values(errors).some(Boolean) && (
          <p className={FORM.err}>Masih ada bagian wajib yang kosong (ditandai merah di kertas).</p>
        )}
      </div>

      <div className={FORM.card}>
        <h3 className={`${FORM.cardTitle} mb-1`}>Lampiran Foto Kegiatan</h3>
        <p className={`text-xs mb-3.5 ${T.ink2}`}>
          Unggah foto dokumentasi kegiatan · JPG/PNG · diperkecil otomatis ke maks. {UKURAN_FOTO}{' '}
          per foto · maksimal {MAKS_FOTO} foto ({fotos.length}/{MAKS_FOTO})
        </p>
        {fotos.length > 0 && (
          <div
            className={`grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-2.5 ${fotoRoom > 0 ? 'mb-2.5' : ''}`}
          >
            {fotos.map((f) => (
              <div
                key={f.path}
                className={`relative rounded-[10px] border overflow-hidden ${ANIM.meletup} ${T.border} ${T.surface2}`}
              >
                <FotoBerkas foto={f} />
                <div className={`px-1.5 py-[5px] text-[10.5px] truncate ${T.ink2}`} title={f.nama}>
                  {f.nama}
                </div>
                <button
                  type="button"
                  title="Hapus foto"
                  aria-label={`Hapus foto ${f.nama}`}
                  onClick={(e) =>
                    hapusBaris(e.currentTarget.parentElement, () => hapusFoto(f), { geser: false })
                  }
                  className="absolute top-[5px] right-[5px] w-[26px] h-[26px] rounded-full bg-[rgba(15,20,30,.65)] text-white flex items-center justify-center"
                >
                  <FaRegTrashAlt size={12} />
                </button>
              </div>
            ))}
          </div>
        )}
        {fotoRoom > 0 && (
          <label
            className={`block rounded-[10px] border-2 border-dashed text-center cursor-pointer ${
              fotos.length ? 'p-4' : 'p-[26px]'
            } ${T.borderStrong} ${T.surface2} ${uploading ? 'opacity-60 pointer-events-none' : ''}`}
          >
            <input
              type="file"
              accept="image/jpeg,image/png"
              multiple
              hidden
              disabled={uploading}
              onChange={(e) => {
                handleFotoFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <div className={`flex justify-center mb-2 ${T.inkMuted}`}>
              {uploading ? (
                <FaCircleNotch className="animate-spin" size={16} />
              ) : (
                <FaUpload size={16} />
              )}
            </div>
            <div className={`text-[13.5px] font-semibold ${T.ink}`}>
              {uploading
                ? 'Mengunggah foto…'
                : fotos.length
                  ? `Tambah foto lagi (${fotoRoom} slot tersisa)`
                  : 'Klik untuk upload foto kegiatan'}
            </div>
            <div className={`text-xs mt-1 ${T.inkMuted}`}>
              JPG atau PNG, diperkecil otomatis — bisa pilih beberapa sekaligus
            </div>
          </label>
        )}
        {fotoRoom > 0 ? (
          <TombolKamera
            lebar
            label="Ambil Foto dengan Kamera"
            disabled={uploading}
            onFiles={handleFotoFiles}
          />
        ) : (
          <p className={`text-[11.5px] ${T.inkMuted}`}>
            Sudah mencapai batas maksimal {MAKS_FOTO} foto.
          </p>
        )}
        {errors.fotoData && <p className={FORM.err}>{errors.fotoData}</p>}
      </div>

      <div className="flex flex-wrap justify-end items-center gap-2 pb-6">
        {/* Isian sudah tersimpan otomatis; tombol ini menyimpan sisa perubahan lalu kembali */}
        <button type="button" className={BTN.ghost} onClick={ctx.backToDetail}>
          <FaChevronLeft size={12} /> Simpan &amp; Kembali ke Detail LPJ
        </button>
        <button
          type="button"
          className={BTN.primaryDark}
          onClick={handleSelesai}
          disabled={uploading}
        >
          {sudahSelesai ? (
            <>
              <FaCheck size={12} /> Simpan Perubahan
            </>
          ) : (
            <>
              <FaRegSave size={13} /> Simpan &amp; Selesaikan Berkas
            </>
          )}
        </button>
      </div>
    </>
  );
}
