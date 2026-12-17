import React from 'react';
import { PANJANG } from '@/utils/batas';
import { tanggalIso } from '@/utils/nilai';
import { ADMIN, T } from '@/utils/uiTokens';

/** Nilai awal isian versi baru: nama berurut; aktif mulai hari ini, atau 1 Januari bila versi pertama. */
export function versiBaru(tahun, daftar) {
  const hariIni = tanggalIso();
  return {
    nama: `Versi ${daftar.length + 1}`,
    aktif: true,
    berlakuMulai:
      daftar.length === 0 || !hariIni.startsWith(String(tahun)) ? `${tahun}-01-01` : hariIni,
  };
}

/** Pesan galat isian versi; '' bila sah. */
export function galatVersi({ nama, aktif, berlakuMulai }, tahun) {
  if (!nama.trim()) return 'Nama versi wajib diisi.';
  if (aktif && !(berlakuMulai || '').startsWith(`${tahun}-`)) {
    return `Tanggal berlaku harus di tahun ${tahun}.`;
  }
  return '';
}

/**
 * Isian nama + tanggal berlaku satu versi MAK (unggahan baru, Copy Versi, Atur Versi).
 * @param {{ nama: string, aktif: boolean, berlakuMulai: string }} nilai
 */
export default function IsianVersi({ nilai, ubah, tahun, fokus = false }) {
  return (
    <div className="flex flex-col gap-4">
      <div>
        <label className={ADMIN.label} htmlFor="versi-nama">
          Nama Versi
        </label>
        <input
          id="versi-nama"
          className={ADMIN.input}
          type="text"
          maxLength={PANJANG.namaVersiMak}
          placeholder="misal: Versi 2 (Revisi POK)"
          value={nilai.nama}
          onChange={(e) => ubah({ ...nilai, nama: e.target.value })}
          autoFocus={fokus}
        />
      </div>
      <label className="flex items-start gap-2.5 cursor-pointer">
        <input
          type="checkbox"
          className="mt-[3px] w-4 h-4 shrink-0 accent-[#0f2040] dark:accent-[#7DB6F3]"
          checked={nilai.aktif}
          onChange={(e) => ubah({ ...nilai, aktif: e.target.checked })}
        />
        <span>
          <span className={`block text-[13px] font-semibold ${T.ink}`}>Aktif dipakai LPJ</span>
          <span className={`block ${ADMIN.hint}`}>
            LPJ memakai versi aktif yang berlaku pada tanggal Surat Perintah resmi (Non-Perjadin:
            tanggal SPBy).
          </span>
        </span>
      </label>
      {nilai.aktif && (
        <div>
          <label className={ADMIN.label} htmlFor="versi-berlaku">
            Berlaku Mulai
          </label>
          <input
            id="versi-berlaku"
            className={ADMIN.input}
            type="date"
            min={`${tahun}-01-01`}
            max={`${tahun}-12-31`}
            value={nilai.berlakuMulai}
            onChange={(e) => ubah({ ...nilai, berlakuMulai: e.target.value })}
          />
          <p className={ADMIN.hint}>
            Surat Perintah sebelum tanggal ini tetap memakai versi aktif sebelumnya.
          </p>
        </div>
      )}
    </div>
  );
}
