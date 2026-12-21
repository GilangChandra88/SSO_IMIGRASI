/**
 * Virtualisasi daftar baris di dalam wadah bergulir: hanya baris di sekitar layar yang dirender,
 * sisanya diganti ruang kosong setinggi baris-baris itu (tabel MAK bisa berisi ribuan baris).
 * Tinggi baris boleh beragam: setiap baris yang pernah tampil diukur (ResizeObserver) dan diingat
 * per id; yang belum pernah tampil memakai taksiran.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

/** Indeks pertama i dengan atas[i + 1] > y (baris yang memuat posisi y). */
function cariBaris(atas, y) {
  let lo = 0;
  let hi = atas.length - 2;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (atas[mid + 1] > y) hi = mid;
    else lo = mid + 1;
  }
  return Math.max(0, lo);
}

/**
 * @param {{ ids: string[], wadahRef: object, kepalaRef?: object, taksiran?: number, lebih?: number }} opsi
 *   ids: urutan id baris yang tampil; wadahRef: elemen yang bergulir (overflow-y-auto); kepalaRef:
 *   kepala tabel lengket di dalam wadah; taksiran: tinggi baris yang belum diukur (px); lebih: jumlah
 *   baris cadangan di atas & bawah layar.
 * @returns {{ mulai: number, akhir: number, atas: Float64Array, gulirKe: (id: string) => boolean }}
 *   baris [mulai, akhir) dirender; atas[i] = jarak baris i dari baris pertama (px).
 */
export function useJendelaBaris({ ids, wadahRef, kepalaRef, taksiran = 39, lebih = 12 }) {
  const tinggi = useRef(new Map()); // id → tinggi terukur (px)
  const [versiUkur, setVersiUkur] = useState(0);
  const [pandang, setPandang] = useState({ y: 0, h: 900 });

  const posisi = useMemo(() => new Map(ids.map((id, i) => [id, i])), [ids]);
  const atas = useMemo(() => {
    const a = new Float64Array(ids.length + 1);
    for (let i = 0; i < ids.length; i += 1) {
      a[i + 1] = a[i] + (tinggi.current.get(ids[i]) ?? taksiran);
    }
    return a;
    // versiUkur: dihitung ulang setelah ada baris yang tingginya berubah
  }, [ids, taksiran, versiUkur]); // eslint-disable-line react-hooks/exhaustive-deps

  const kepala = () => kepalaRef?.current?.offsetHeight || 0;

  // Posisi gulir & tinggi wadah → baris yang perlu dirender. Wadah bisa baru muncul setelah data
  // dimuat (atau dipasang ulang saat tahun/versi berganti), jadi diperiksa setiap render dan
  // pemantaunya dipasang ulang bila elemennya berganti.
  const pasang = useRef({ el: null, lepas: null });
  useEffect(() => {
    const el = wadahRef.current;
    if (el === pasang.current.el) return;
    pasang.current.lepas?.();
    pasang.current = { el, lepas: null };
    if (!el) return;
    let f = 0;
    const baca = () => {
      f = 0;
      const y = el.scrollTop - kepala();
      const h = el.clientHeight;
      setPandang((p) => (p.y === y && p.h === h ? p : { y, h }));
    };
    const jadwal = () => {
      if (!f) f = requestAnimationFrame(baca);
    };
    baca();
    el.addEventListener('scroll', jadwal, { passive: true });
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(jadwal);
    ro?.observe(el);
    pasang.current.lepas = () => {
      cancelAnimationFrame(f);
      el.removeEventListener('scroll', jadwal);
      ro?.disconnect();
    };
  });
  useEffect(() => () => pasang.current.lepas?.(), []);

  const n = ids.length;
  const mulai = n ? Math.max(0, cariBaris(atas, pandang.y) - lebih) : 0;
  const akhir = n ? Math.min(n, cariBaris(atas, pandang.y + pandang.h) + 1 + lebih) : 0;

  // Ukur baris yang tampil; bila baris di atas layar berubah tinggi, geser gulir sebesar selisihnya
  // supaya isi yang sedang dilihat tidak meloncat.
  const pengamat = useRef(null);
  const terbaru = useRef({ posisi, mulaiLayar: 0 });
  terbaru.current = { posisi, mulaiLayar: n ? cariBaris(atas, pandang.y) : 0 };
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver((entri) => {
      let berubah = false;
      let geser = 0;
      entri.forEach((e) => {
        const id = e.target.dataset.nodeId;
        const h = e.borderBoxSize?.[0]?.blockSize ?? e.target.offsetHeight;
        if (!id || !e.target.isConnected || !h) return;
        const lama = tinggi.current.get(id) ?? taksiran;
        if (Math.abs(lama - h) < 0.5) return;
        tinggi.current.set(id, h);
        berubah = true;
        const i = terbaru.current.posisi.get(id);
        if (i !== undefined && i < terbaru.current.mulaiLayar) geser += h - lama;
      });
      if (!berubah) return;
      if (geser && wadahRef.current) wadahRef.current.scrollTop += geser;
      setVersiUkur((v) => v + 1);
    });
    pengamat.current = ro;
    return () => ro.disconnect();
  }, [taksiran, wadahRef]);
  useEffect(() => {
    const el = wadahRef.current;
    const ro = pengamat.current;
    if (!el || !ro) return;
    el.querySelectorAll('[data-node-id]').forEach((b) => ro.observe(b));
  });

  /** Gulir wadah sampai baris `id` di tengah; false bila baris itu tidak ada di daftar. */
  const gulirKe = useCallback(
    (id) => {
      const el = wadahRef.current;
      const i = posisi.get(id);
      if (!el || i === undefined) return false;
      const h = atas[i + 1] - atas[i];
      el.scrollTop = Math.max(0, kepala() + atas[i] - (el.clientHeight - kepala() - h) / 2);
      setPandang({ y: el.scrollTop - kepala(), h: el.clientHeight });
      return true;
    },
    [posisi, atas], // eslint-disable-line react-hooks/exhaustive-deps
  );

  return { mulai, akhir, atas, gulirKe };
}
