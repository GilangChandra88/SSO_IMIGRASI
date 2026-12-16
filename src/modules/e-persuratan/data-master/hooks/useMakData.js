import { useState } from 'react';
import { LIMIT_KUERI } from '@/utils/batas';
import { showToast } from '@/utils/toastStore';
import { usePantauBersama } from '@/utils/usePantauBersama';
import { ambilHalaman, kueriPerubahan, kueriRealisasi } from '../services/makDb';

// Rekap realisasi dipakai juga verifikasi LPJ: satu listener bersama di tingkat e-Persuratan
export { useRekapMak } from '../../useRekapMak';

const LANJUTAN_KOSONG = { kunci: null, baris: [], habis: false, memuat: false };

/**
 * Daftar berhalaman urut `dibuatPada` terbaru dulu. Halaman pertama mengikuti listener; halaman
 * berikutnya dimuat lewat `muatLagi` (startAfter).
 * @param {string|null} kunci  kunci listener bersama (null = tidak membaca)
 * @param {(setelah?: object) => object} kueri  pembuat kueri Firestore
 * @returns {{ baris: object[], memuat: boolean, bisaLagi: boolean, memuatLagi: boolean,
 *   muatLagi: () => Promise<void>, ubahBaris: (id: string, patch: object) => void }}
 */
function useHalaman(kunci, kueri, batas, pesan) {
  const { data, memuat } = usePantauBersama(kunci, () => kueri(), { pesan });
  const [lanjutan, setLanjutan] = useState(LANJUTAN_KOSONG);
  const tambahan = lanjutan.kunci === kunci ? lanjutan : LANJUTAN_KOSONG;
  const pertama = data || [];
  const baris = [...pertama, ...tambahan.baris];

  const muatLagi = async () => {
    const terakhir = baris[baris.length - 1];
    if (!terakhir?.dibuatPada) return;
    setLanjutan({ ...tambahan, kunci, memuat: true });
    try {
      const baru = await ambilHalaman(kueri(terakhir.dibuatPada));
      setLanjutan({
        kunci,
        baris: [...tambahan.baris, ...baru],
        habis: baru.length < batas,
        memuat: false,
      });
    } catch {
      showToast('Tidak punya akses atau gagal memuat data berikutnya.', 'error');
      setLanjutan({ ...tambahan, kunci, memuat: false });
    }
  };

  /** Perbarui satu baris halaman lanjutan (halaman pertama sudah mengikuti listener). */
  const ubahBaris = (id, patch) =>
    setLanjutan((l) =>
      l.kunci === kunci
        ? { ...l, baris: l.baris.map((b) => (b.id === id ? { ...b, ...patch } : b)) }
        : l,
    );

  return {
    baris,
    memuat,
    bisaLagi: pertama.length === batas && !tambahan.habis,
    memuatLagi: tambahan.memuat,
    muatLagi,
    ubahBaris,
  };
}

/** Realisasi (`mak_realisasi`) satu tahun anggaran (+ bulan); lihat `useHalaman`. */
export function useRealisasi({ tahunAnggaran, bulan = 0 }) {
  const { baris, ...lain } = useHalaman(
    Number.isInteger(tahunAnggaran) ? `mak_realisasi:${tahunAnggaran}:${bulan}` : null,
    (setelah) => kueriRealisasi({ tahunAnggaran, bulan, setelah }),
    LIMIT_KUERI.realisasi,
    'Gagal memuat history MAK.',
  );
  return { realisasi: baris, ...lain };
}

/** Perubahan MAK Setup (`mak_perubahan`) satu tahun anggaran; lihat `useHalaman`. */
export function usePerubahanMak(tahunAnggaran) {
  const { baris, ...lain } = useHalaman(
    Number.isInteger(tahunAnggaran) ? `mak_perubahan:${tahunAnggaran}` : null,
    (setelah) => kueriPerubahan({ tahunAnggaran, setelah }),
    LIMIT_KUERI.perubahanMak,
    'Tidak punya akses atau gagal memuat riwayat perubahan MAK.',
  );
  return { perubahan: baris, ...lain };
}
