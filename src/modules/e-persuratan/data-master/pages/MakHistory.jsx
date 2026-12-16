/**
 * History MAK untuk Keuangan, dua tab: realisasi LPJ (`mak_realisasi`) dan perubahan yang dilakukan
 * di MAK Setup (`mak_perubahan`: pagu, Sisa Awal, kode/nama, hapus) yang bisa diurungkan.
 */
import React, { useState } from 'react';
import { FaExchangeAlt, FaHistory, FaReceipt } from 'react-icons/fa';
import ToastViewport from '@/components/ToastViewport';
import { tahunIni } from '@/utils/nilai';
import { ADMIN, STATUS, T } from '@/utils/uiTokens';
import { ANIM } from '@/utils/animasi';
import RiwayatPerubahan from '../components/RiwayatPerubahan';
import RiwayatRealisasi from '../components/RiwayatRealisasi';
import { HALAMAN } from '../kelas';

const TAB = [
  {
    key: 'realisasi',
    label: 'Realisasi LPJ',
    icon: FaReceipt,
    ket: 'Log realisasi anggaran yang tercatat saat SPBy berkas LPJ selesai.',
    Isi: RiwayatRealisasi,
  },
  {
    key: 'perubahan',
    label: 'Perubahan MAK',
    icon: FaExchangeAlt,
    ket: 'Perubahan pagu, Sisa Awal, kode/nama, dan penghapusan di MAK Setup. Bisa diurungkan.',
    Isi: RiwayatPerubahan,
  },
];

export default function MakHistory() {
  const [tab, setTab] = useState(TAB[0].key);
  const [tahun, setTahun] = useState(tahunIni);
  const [tahunTeks, setTahunTeks] = useState(() => String(tahunIni()));
  const { ket, Isi } = TAB.find((t) => t.key === tab);

  const ubahTahun = (teks) => {
    setTahunTeks(teks);
    if (/^\d{4}$/.test(teks) && Number(teks) >= 2024) setTahun(Number(teks));
  };

  return (
    <div className={HALAMAN}>
      <section>
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className={`${ADMIN.h1} flex items-center gap-[9px]`}>
              <FaHistory size={18} className={STATUS.infoInk} />
              History MAK
            </h1>
            <p className={`text-[13.5px] mt-[5px] ${T.inkMuted}`}>{ket}</p>
          </div>
          <label className={`flex items-center gap-2 text-[12.5px] font-semibold ${T.ink2}`}>
            Tahun Anggaran
            <input
              type="number"
              min={2024}
              className={`${ADMIN.control} w-[86px]`}
              value={tahunTeks}
              onChange={(e) => ubahTahun(e.target.value)}
            />
          </label>
        </div>

        <div className={`${ADMIN.seg} w-fit mb-4`} role="tablist" aria-label="Jenis riwayat">
          {TAB.map(({ key, label, icon: Icon }) => (
            <button
              type="button"
              role="tab"
              aria-selected={tab === key}
              key={key}
              className={tab === key ? ADMIN.segActive : ADMIN.segBtn}
              onClick={() => setTab(key)}
            >
              <Icon size={12} />
              {label}
            </button>
          ))}
        </div>

        <div key={`${tab}-${tahun}`} className={ANIM.muncul}>
          <Isi tahun={tahun} />
        </div>
      </section>
      <ToastViewport />
    </div>
  );
}
