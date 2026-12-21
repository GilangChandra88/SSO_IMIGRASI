import React, { useState } from 'react';
import { FaCheck, FaChevronLeft, FaRegSave } from 'react-icons/fa';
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
import KertasFoto from '../../components/KertasFoto';
import TombolKamera from '../../components/TombolKamera';
import { pelaksanaTransaksi, pelaksanaUtamaOf } from '../../utils/lpjLogic';
import {
  dasarOtomatis,
  laporanFormatBaru,
  penanggungJawabLaporan,
  waktuTempatOtomatis,
} from '../../utils/laporanKegiatan';
import { BTN, FORM, T } from '@/utils/uiTokens';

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
    const kunci = Object.keys(patch).filter((k) => errors[k]);
    if (kunci.length) {
      setErrors({ ...errors, ...Object.fromEntries(kunci.map((k) => [k, undefined])) });
    }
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
  const penanggungJawab = penanggungJawabLaporan(
    { ...lap, terkunci: sudahSelesai },
    pelaksanaUtamaOf(packView),
  );

  function handleSelesai() {
    const e = {};
    if (!lap.tanggalLaporan) e.tanggalLaporan = 'Wajib diisi';
    if (!String(lap.judul || '').trim()) e.judul = 'Judul laporan wajib diisi';
    LAP_SECTIONS.forEach(([key, , required]) => {
      if (required && teksKosong(lap[key])) e[key] = 'Wajib diisi';
    });
    if (['utama', 'keduanya'].includes(lap.ttd) && !penanggungJawab) {
      e.penanggungJawab = 'Pilih penanggung jawabnya';
    }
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

      <p className={`text-[13px] ${T.inkMuted} mb-2.5`}>
        Klik langsung pada kertas untuk mengisi laporan. Bagian bertanda{' '}
        <span className="text-[#ef4444]">*</span> wajib diisi; A.4 Dasar, B.1 Pelaksana, dan B.2
        Waktu &amp; Tempat terisi otomatis dari Surat Perintah &amp; SPD.
      </p>

      <div className="mb-3.5">
        <KertasLaporan
          lap={lap}
          ubah={setLap}
          errors={errors}
          uraian={judulAwal}
          pelaksana={sp.kepada || []}
          penandaTangan={pelaksanaTransaksi(packView)}
          penanggungJawab={penanggungJawab}
          pegawai={ctx.pegawai || []}
          loadingPegawai={ctx.loadingPeg}
          dasarAuto={dasarAuto}
          waktuAuto={waktuAuto}
          onLihatPdf={() => dok.lihat({ key: 'laporan', label: 'Laporan Kegiatan' })}
        >
          <KertasFoto
            fotos={fotos}
            ukuran={ukuran}
            judul={lap.judul || judulAwal}
            sisa={fotoRoom}
            uploading={uploading}
            onFiles={handleFotoFiles}
            onHapus={hapusFoto}
          />
        </KertasLaporan>
        {Object.values(errors).some(Boolean) && (
          <p className={FORM.err}>Masih ada bagian wajib yang kosong (ditandai merah di kertas).</p>
        )}
      </div>

      {/* Foto dokumentasi diunggah langsung di lembar lampiran (kertas di atas); di sini hanya
          kamera & keterangan */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
        <p className={`text-[11.5px] ${T.inkMuted}`}>
          Lampiran foto: {fotos.length}/{MAKS_FOTO} · JPG/PNG, diperkecil otomatis ke maks.{' '}
          {UKURAN_FOTO} per foto · susunan di kertas sama dengan PDF.
        </p>
        {fotoRoom > 0 ? (
          <TombolKamera
            label="Ambil Foto dengan Kamera"
            disabled={uploading}
            onFiles={handleFotoFiles}
          />
        ) : (
          <p className={`text-[11.5px] ${T.inkMuted}`}>
            Sudah mencapai batas maksimal {MAKS_FOTO} foto.
          </p>
        )}
        {errors.fotoData && <p className={`${FORM.err} basis-full`}>{errors.fotoData}</p>}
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
