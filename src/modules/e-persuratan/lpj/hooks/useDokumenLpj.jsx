import React, { useEffect, useRef, useState } from 'react';
import SuratPreviewModal from '@/components/SuratPreview/SuratPreviewModal';
import { usePegawaiRingkas } from '@/context/usePegawaiRingkas';
import { usePejabat } from '@/context/usePejabat';
import { useUnitKerja } from '@/context/useUnitKerja';
import { useDipa } from '../../useDipa';
import { resolveDokumen, tanggalPejabat } from '../utils/dokumenLpj';
import { cetakBlob, cetakPdf, pdfGabungan, siapkanPdf } from '../utils/cetakPdf';
import { lengkapiFotoLaporan, perluFotoLaporan } from '../utils/fotoLaporan';
import DocPreviewPopup from '../ui/DocPreviewPopup';
import LampiranViewer from '../components/LampiranViewer';
import PdfGabunganModal from '../components/PdfGabunganModal';

/**
 * Tombol Lihat/Print dokumen LPJ.
 * - Dokumen dengan template PDF → pratinjau PDF / cetak di tab baru.
 * - Lampiran unggahan → penampil berkas.
 * - Belum ada template → pratinjau placeholder (seperti purwarupa).
 * - `cetakLangsung(item)` → langsung membuka menu cetak browser (tanpa popup/tab baru); `mencetak`
 *   = key dokumen yang sedang disiapkan (untuk tanda memuat di tombolnya).
 * - `cetakSemua(items, label)` → dokumen ber-template PDF & berkas unggahan digabung jadi satu
 *   PDF dan ditampilkan di popup (Cetak / Unduh).
 * `mak` & `verifikasi` (opsional) mengisi Lembar Verifikasi (POK/Sisa, centang dokumen, koreksi
 * nominal); `pejabat` (opsional, `{ ppk, bendahara }` salinan Orang yang dibekukan saat
 * verifikasi) mengisi tanda tangan PPK/Bendahara; yang kosong diisi pejabat yang berlaku pada
 * tanggal dokumen (`pegawai_pejabat`, lihat tanggalPejabat), dan SPD memakai PPK pada tanggal SPD.
 * "Bagian" Lembar Verifikasi Non-Perjadin = urusan/subseksi pelaksana dari Kepegawaian; bila pelaksana
 * utamanya supplier = `bagianAlokasi` (unit Alokasi Pagu, lihat useBagianLembar) atau yang dicatat Keuangan.
 * Teks DIPA dibaca dari `mak_dipa` tahun anggaran berkas. Render `modal` di halaman pemanggil.
 */
export function useDokumenLpj({ pack, showToast, mak, pejabat, verifikasi, bagianAlokasi }) {
  const [preview, setPreview] = useState(null);
  const [mencetak, setMencetak] = useState(null);
  const urutGabungan = useRef(0); // abaikan hasil penyusunan yang popupnya sudah ditutup
  // Halaman ini untuk melihat/mencetak dokumen: unduh pembuat PDF diam-diam sesudah halaman tampil,
  // supaya klik Lihat/Cetak pertama tidak menunggu (docs/rencana-percepatan.md Tahap 3)
  useEffect(() => {
    const t = setTimeout(siapkanPdf, 1500);
    return () => clearTimeout(t);
  }, []);
  const { dipa } = useDipa(pack?.tahunAnggaran);
  const { pejabatPada } = usePejabat();
  const { byId: pegawaiById } = usePegawaiRingkas();
  const { byId: unitById } = useUnitKerja();
  const tanggal = tanggalPejabat(pack);
  const konteks = {
    dipa,
    pejabat: {
      ppk: pejabat?.ppk || pejabatPada('ppk', tanggal),
      bendahara: pejabat?.bendahara || pejabatPada('bendahara', tanggal),
      ppkSpd: pejabatPada('ppk', pack?.spd?.tanggal || tanggal),
    },
    mak,
    verifikasi,
    unitPegawai: (pegawaiId) => unitById[pegawaiById[pegawaiId]?.unitId],
    bagianAlokasi,
  };

  const urutLihat = useRef(0); // abaikan foto yang selesai dimuat setelah pratinjaunya ditutup
  /** Pratinjau. Laporan Kegiatan tampil dulu, lalu halaman lampiran fotonya menyusul. */
  const lihat = (item) => {
    const r = resolveDokumen(pack, item, konteks);
    const ke = ++urutLihat.current;
    setPreview(r);
    if (perluFotoLaporan(r)) {
      lengkapiFotoLaporan(r).then((l) => urutLihat.current === ke && setPreview(l));
    }
  };

  const cetak = async (item) => {
    const r = resolveDokumen(pack, item, konteks);
    if (r.kind !== 'pdf') {
      setPreview(r);
      return;
    }
    try {
      await cetakPdf(r);
    } catch {
      showToast?.('Gagal menyiapkan dokumen untuk dicetak.', 'error');
    }
  };

  /**
   * Print: susun PDF dokumen (template atau berkas unggahan) lalu langsung buka menu cetak
   * browser lewat bingkai tersembunyi. Dokumen tanpa template tetap dibuka di pratinjau.
   */
  const cetakLangsung = async (item) => {
    const r = resolveDokumen(pack, item, konteks);
    if (r.kind !== 'pdf' && !(r.kind === 'files' && r.files.length > 0)) {
      setPreview(r);
      return;
    }
    setMencetak(item.key);
    try {
      const { blob } = await pdfGabungan([r]);
      await cetakBlob(blob);
    } catch {
      showToast?.(
        'Gagal membuka menu cetak. Buka lewat tombol Lihat lalu cetak dari sana.',
        'error',
      );
    } finally {
      setMencetak(null);
    }
  };

  /**
   * Cetak beberapa dokumen sekaligus (satu PDF di popup): template PDF + berkas unggahan (mis.
   * scan SP ber-TTE). Dokumen tanpa template (placeholder) dilewati.
   * @returns {Promise<boolean>} true bila PDF gabungan berhasil ditampilkan
   */
  const cetakSemua = async (items, label = 'Cetak Semua') => {
    const siap = items
      .map((item) => resolveDokumen(pack, item, konteks))
      .filter((r) => r.kind === 'pdf' || (r.kind === 'files' && r.files.length > 0));
    if (!siap.length) {
      showToast?.('Belum ada dokumen yang bisa dicetak.', 'error');
      return false;
    }
    const ke = ++urutGabungan.current;
    setPreview({ kind: 'gabungan', label, url: null });
    try {
      const { blob, gagal } = await pdfGabungan(siap);
      if (urutGabungan.current !== ke) return false; // popup sudah ditutup / diganti
      setPreview({ kind: 'gabungan', label, url: URL.createObjectURL(blob) });
      if (gagal) {
        showToast?.(
          'Sebagian berkas unggahan tidak bisa digabung ke cetakan; buka lewat tombol Lihat.',
          'error',
        );
      }
      return true;
    } catch {
      if (urutGabungan.current === ke) setPreview(null);
      showToast?.('Gagal menyiapkan dokumen untuk dicetak.', 'error');
      return false;
    }
  };

  // Lepas URL PDF gabungan saat popup ditutup / diganti
  const urlGabungan = preview?.kind === 'gabungan' ? preview.url : null;
  useEffect(() => () => urlGabungan && URL.revokeObjectURL(urlGabungan), [urlGabungan]);

  const close = () => {
    urutGabungan.current++;
    urutLihat.current++;
    setPreview(null);
  };
  let modal = null;
  if (preview?.kind === 'gabungan') {
    modal = (
      <PdfGabunganModal
        label={preview.label}
        url={preview.url}
        namaBerkas={`${preview.label}.pdf`}
        onClose={close}
      />
    );
  } else if (preview?.kind === 'pdf') {
    modal = (
      <SuratPreviewModal
        surat={{ ...preview.surat, instanceData: preview.data, _packItem: preview.packItem }}
        onClose={close}
      />
    );
  } else if (preview?.kind === 'files') {
    modal = <LampiranViewer label={preview.label} files={preview.files} onClose={close} />;
  } else if (preview) {
    modal = <DocPreviewPopup label={preview.label} onClose={close} />;
  }

  return { lihat, cetak, cetakLangsung, mencetak, cetakSemua, modal, konteks };
}
