import React, { useMemo } from 'react';
import { FaExclamationTriangle, FaSitemap } from 'react-icons/fa';
import { useUnitKerja } from '@/context/useUnitKerja';
import { FORM, STATUS, T } from '@/utils/uiTokens';
import { unitPilihan } from '../../../alokasiPagu';
import { XLBL } from './tahapTampil';

/**
 * "Bagian" Lembar Verifikasi untuk berkas Non-Perjadin yang pelaksana utamanya supplier (supplier
 * tidak punya unit kerja). Bawaan: unit Alokasi Pagu MAK berkas; Keuangan boleh memilih unit lain,
 * dan wajib memilih bila MAK-nya belum dialokasikan.
 * @param {{ otomatis: object|null, nilai: string, memuat: boolean, kunci: boolean,
 *   sibuk: boolean, onUbah: (nama: string) => void }} props
 *   otomatis = unit dari Alokasi Pagu; nilai = `verifikasi.bagian` yang tersimpan ('' = otomatis)
 */
export default function BagianLembar({ otomatis, nilai, memuat, kunci, sibuk, onUbah }) {
  const { aktif } = useUnitKerja();
  const pilihan = useMemo(() => unitPilihan(aktif), [aktif]);
  const kelompok = useMemo(() => {
    const grup = new Map();
    pilihan.forEach(({ unit, induk }) => {
      const label = induk ? induk.nama : 'Subbagian / Seksi';
      if (!grup.has(label)) grup.set(label, []);
      grup.get(label).push(unit);
    });
    return [...grup.entries()];
  }, [pilihan]);
  const kosong = !memuat && !nilai && !otomatis;
  const namaLain = nilai && !pilihan.some((p) => p.unit.nama === nilai);

  return (
    <div
      data-galat={kosong ? '' : undefined}
      className={`rounded-xl border px-3.5 py-3 ${kosong ? `${STATUS.warnBg} ${STATUS.warnBorder}` : `${T.surface} ${T.border}`}`}
    >
      <div className={`${XLBL} flex items-center gap-2 mb-1.5`}>
        <FaSitemap size={11} /> Bagian di Lembar Verifikasi
      </div>
      <p className={`text-[12.5px] leading-[1.55] mb-2.5 ${T.ink2}`}>
        Pelaksana utama berkas ini supplier, jadi bagiannya diambil dari Alokasi Pagu MAK (Item
        transaksi terbesar).
      </p>
      {kunci ? (
        <p className={`text-[13.5px] font-bold ${T.ink}`}>{nilai || otomatis?.nama || '—'}</p>
      ) : (
        <>
          <select
            aria-label="Bagian di Lembar Verifikasi"
            aria-invalid={kosong || undefined}
            className={`${FORM.select} ${kosong ? FORM.borderErr : FORM.borderOk}`}
            value={nilai}
            disabled={sibuk || memuat}
            onChange={(e) => onUbah(e.target.value)}
          >
            <option value="">
              {memuat
                ? 'Memuat alokasi pagu…'
                : otomatis
                  ? `Otomatis: ${otomatis.nama} (Alokasi Pagu)`
                  : '— Pilih bagian —'}
            </option>
            {namaLain && <option value={nilai}>{nilai}</option>}
            {kelompok.map(([label, units]) => (
              <optgroup key={label} label={label}>
                {units.map((u) => (
                  <option key={u.id} value={u.nama}>
                    {u.nama}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          {kosong && (
            <p
              className={`flex gap-1.5 items-start mt-2 text-[12px] font-semibold ${STATUS.warnInk}`}
            >
              <FaExclamationTriangle size={11} className="shrink-0 mt-[3px]" />
              MAK berkas ini belum dialokasikan ke urusan/subseksi mana pun. Pilih bagiannya, atau
              atur dulu di MAK Setup → Alokasi Pagu.
            </p>
          )}
        </>
      )}
    </div>
  );
}
