/**
 * Tab "Perubahan MAK" History MAK: perubahan yang dilakukan di MAK Setup (`mak_perubahan`, ditulis
 * Cloud Function) dengan nilai lama → baru, pelaku, dan tombol Urungkan. Server menolak mengurungkan
 * perubahan yang datanya sudah diubah lagi setelahnya.
 */
import React, { useMemo, useState } from 'react';
import { FaSearch, FaUndo } from 'react-icons/fa';
import KonfirmasiHapus from '@/components/StrukturHierarki/KonfirmasiHapus';
import { formatRupiah } from '@/components/StrukturHierarki/hierarkiUtils';
import { useAuth } from '@/context/AuthContext';
import { usePegawaiRingkas } from '@/context/usePegawaiRingkas';
import { keDate, tahunIni } from '@/utils/nilai';
import { pesanGalat } from '@/utils/pesanGalat';
import { showToast } from '@/utils/toastStore';
import { ADMIN, FONT, STATUS, T } from '@/utils/uiTokens';
import { ANIM, jedaKe } from '@/utils/animasi';
import { LABEL_TINGKAT } from '../../makPohon';
import { usePerubahanMak } from '../hooks/useMakData';
import { urungkanPerubahan } from '../services/makDb';
import { rincianPerubahan } from '../utils/makUtils';

const PILL =
  'inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-[.03em] px-[9px] py-[3px] rounded-full whitespace-nowrap';
const WAKTU = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Makassar',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});
const waktu = (v) => {
  const d = keDate(v);
  return d ? WAKTU.format(d).replace(',', '') : '-';
};
const KALIMAT = {
  hapus: 'Dihapus',
  nonaktif: 'Dinonaktifkan (sudah dipakai realisasi)',
  pulih: 'Dikembalikan',
};
const rupiah = (n) => `${n < 0 ? '−' : ''}Rp ${formatRupiah(Math.abs(n))}`;
const tampil = (r, v) => (r.uang ? rupiah(v) : v || '(kosong)');

function IsiPerubahan({ c }) {
  if (c.jenis === 'unggah') {
    const { baru = 0, ubah = 0, nonaktif = 0 } = c.rincian || {};
    return (
      <span className={`font-semibold ${STATUS.infoInk}`}>
        Ditimpa unggahan SAKTI: {baru} data baru, {ubah} berubah, {nonaktif} dinonaktifkan
      </span>
    );
  }
  if (c.jenis !== 'ubah') {
    const anak = c.jumlahNode - 1;
    return (
      <span className={`font-semibold ${c.jenis === 'pulih' ? STATUS.goodInk : STATUS.critInk}`}>
        {KALIMAT[c.jenis]}
        {anak > 0 && ` beserta ${anak} data di bawahnya`}
      </span>
    );
  }
  return (
    <div className="flex flex-col gap-1">
      {rincianPerubahan(c).map((r) => (
        <div key={r.label} className="flex flex-wrap items-baseline gap-x-2">
          <span className={`w-[132px] shrink-0 text-[11.5px] ${T.inkMuted}`}>{r.label}</span>
          <span className={r.uang ? `${FONT.mono} text-[12px]` : ''}>
            <span className={T.inkMuted}>{tampil(r, r.lama)}</span>
            {' → '}
            <strong>{tampil(r, r.baru)}</strong>
          </span>
        </div>
      ))}
    </div>
  );
}

export default function RiwayatPerubahan({ tahun }) {
  const { isSuperAdmin } = useAuth();
  const { semua } = usePegawaiRingkas();
  const [search, setSearch] = useState('');
  const [tanyaId, setTanyaId] = useState(null);
  const [prosesId, setProsesId] = useState(null);
  const { perubahan, memuat, bisaLagi, memuatLagi, muatLagi, ubahBaris } = usePerubahanMak(tahun);
  // Sama dengan server: anggaran lebih dari setahun lalu hanya diubah Super Admin
  const terbuka = tahun >= tahunIni() - 1 || isSuperAdmin;

  const namaAkun = useMemo(() => {
    const peta = new Map(semua.filter((p) => p.authUid).map((p) => [p.authUid, p.nama]));
    return (uid) => peta.get(uid) || '-';
  }, [semua]);

  const q = search.trim().toLowerCase();
  const filtered = q
    ? perubahan.filter((c) => {
        const s = c.salinan || {};
        return `${s.kode} ${s.nama} ${s.indukKode} ${s.indukNama} ${namaAkun(c.dibuatOleh)}`
          .toLowerCase()
          .includes(q);
      })
    : perubahan;

  const urungkan = async (c) => {
    setProsesId(c.id);
    try {
      await urungkanPerubahan(c.id);
      ubahBaris(c.id, { status: 'diurungkan' });
      showToast('Perubahan diurungkan.');
    } catch (err) {
      showToast(pesanGalat(err, 'Gagal mengurungkan perubahan.'), 'error');
    } finally {
      setProsesId(null);
      setTanyaId(null);
    }
  };

  return (
    <>
      <div className={ADMIN.toolbar}>
        <div className={ADMIN.search}>
          <FaSearch size={12} className="shrink-0" />
          <input
            type="search"
            className={ADMIN.searchInput}
            placeholder="Cari kode, nama MAK, atau pengubah..."
            aria-label="Cari perubahan MAK"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <div className={ADMIN.tableWrap}>
        <table className={`${ADMIN.table} min-w-[840px]`}>
          <thead>
            <tr>
              <th className={ADMIN.th}>Waktu / Diubah oleh</th>
              <th className={ADMIN.th}>Data MAK</th>
              <th className={ADMIN.th}>Perubahan</th>
              <th className={`${ADMIN.thBase} text-center w-[150px]`}>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {memuat || filtered.length === 0 ? (
              <tr>
                <td colSpan={4} className={ADMIN.emptyRow}>
                  {memuat
                    ? 'Memuat riwayat perubahan...'
                    : q
                      ? 'Tidak ada perubahan yang cocok.'
                      : `Belum ada perubahan MAK ${tahun} yang tercatat.`}
                </td>
              </tr>
            ) : (
              filtered.map((c, i) => {
                const s = c.salinan || {};
                const diurungkan = c.status === 'diurungkan';
                return (
                  <tr
                    key={c.id}
                    className={`${ADMIN.tr} ${ANIM.muncul} ${jedaKe(i)} ${diurungkan ? 'opacity-55' : ''}`}
                  >
                    <td className={ADMIN.td}>
                      <span className={ADMIN.mono}>{waktu(c.dibuatPada)}</span>
                      <div className={`text-[11.5px] mt-0.5 ${T.inkMuted}`}>
                        {namaAkun(c.dibuatOleh)}
                      </div>
                    </td>
                    <td className={`${ADMIN.td} max-w-[320px]`}>
                      {s.indukNama && (
                        <div
                          className={`text-[11px] mb-0.5 truncate ${T.inkMuted}`}
                          title={`${s.indukKode} ${s.indukNama}`}
                        >
                          {s.indukKode} {s.indukNama}
                        </div>
                      )}
                      <span className={`${FONT.mono} text-[12px] font-semibold`}>{s.kode}</span>{' '}
                      {s.nama}
                      <div className={`text-[11px] mt-0.5 ${T.inkMuted}`}>
                        {LABEL_TINGKAT[c.tingkat]}
                      </div>
                    </td>
                    <td className={ADMIN.td}>
                      <IsiPerubahan c={c} />
                      {c.dariPerubahan && (
                        <div className={`text-[11px] mt-1 ${T.inkMuted}`}>Hasil urungkan</div>
                      )}
                    </td>
                    <td className={`${ADMIN.td} text-center`}>
                      {diurungkan ? (
                        <span
                          className={`${PILL} ${ANIM.meletup} ${T.surface2} ${T.inkMuted}`}
                          title={`Oleh ${namaAkun(c.diurungkanOleh)}, ${waktu(c.diurungkanPada)}`}
                        >
                          Diurungkan
                        </span>
                      ) : c.jenis === 'pulih' || !terbuka ? null : tanyaId === c.id ? (
                        <span className="inline-flex">
                          <KonfirmasiHapus
                            teks="Urungkan?"
                            onYa={() => urungkan(c)}
                            onBatal={() => setTanyaId(null)}
                            busy={prosesId === c.id}
                          />
                        </span>
                      ) : (
                        <button
                          type="button"
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-bold cursor-pointer disabled:opacity-45 ${STATUS.infoInk} ${T.hoverSurface2}`}
                          onClick={() => setTanyaId(c.id)}
                          disabled={!!prosesId}
                        >
                          <FaUndo size={10} />
                          Urungkan
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      {bisaLagi && (
        <div className="flex justify-center mt-4">
          <button type="button" className={ADMIN.btnGhost} onClick={muatLagi} disabled={memuatLagi}>
            {memuatLagi ? 'Memuat...' : 'Muat lebih banyak'}
          </button>
        </div>
      )}
    </>
  );
}
