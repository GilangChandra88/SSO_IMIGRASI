import { useMemo } from 'react';
import { usePantauBersama } from '@/utils/usePantauBersama';
import { kueriSupplier } from '../services/supplierDb';

const urutNama = (a, b) => (a.nama || '').localeCompare(b.nama || '', 'id');

/**
 * Daftar supplier (`lpj_penyedia`), satu listener bersama untuk halaman Supplier dan pemilih
 * pelaksana di form LPJ.
 * @returns {{ semua: object[], aktif: object[], memuat: boolean, galat: any }}  urut nama
 */
export function useSupplier() {
  const { data, memuat, galat } = usePantauBersama('lpj_penyedia', kueriSupplier, {
    tahanMs: 5 * 60_000,
    pesan: 'Tidak punya akses atau gagal memuat daftar supplier.',
  });
  return useMemo(() => {
    const semua = [...(data || [])].sort(urutNama);
    return { semua, aktif: semua.filter((s) => s.aktif !== false), memuat, galat };
  }, [data, memuat, galat]);
}
