import React from 'react';
import { FaTimes, FaUserCheck } from 'react-icons/fa';
import { BTN, GOLD, STATUS, T } from '@/utils/uiTokens';
import { ANIM, hapusBaris } from '@/utils/animasi';

/**
 * Kartu data pelaksana: Nama · NIP · Pangkat/Gol · Jabatan. Dengan `onHapus(p)` tiap kartu punya
 * tombol hapus (pegawai terpilih di `PegawaiPicker` hanya tampil di sini); tanpa itu hanya-baca.
 * Kartu `penanggungJawabId` berwarna kuning dan berlabel; `onPenanggungJawab(p)` menampilkan
 * tombol untuk memindahkan label itu ke kartu lain.
 */
export default function PegawaiCards({ list, onHapus, penanggungJawabId, onPenanggungJawab }) {
  return (
    <>
      {list.map((p) => {
        const pj = !!penanggungJawabId && p.pegawaiId === penanggungJawabId;
        return (
          <div
            key={p.pegawaiId}
            className={`flex items-start gap-2 p-3 mb-2 rounded-lg border text-[12.5px] font-semibold ${T.ink} ${
              pj ? `${STATUS.warnBg} ${GOLD.strongBorder}` : `${T.surface2} ${T.border}`
            } ${onHapus ? ANIM.muncul : ''}`}
          >
            <div className="flex-1 min-w-0">
              {pj && (
                <span
                  className={`inline-flex items-center gap-1.5 mb-2 px-2.5 py-1 rounded-full text-[11px] font-bold text-white ${STATUS.warnSolid} ${ANIM.meletup}`}
                >
                  <FaUserCheck size={11} /> Penanggung Jawab
                </span>
              )}
              <div className="grid grid-cols-1 min-[420px]:grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[
                  ['Nama', p.nama],
                  ['NIP', p.nip],
                  ['Pangkat/Gol', p.pangkat],
                  ['Jabatan', p.jabatan],
                ].map(([label, val]) => (
                  <div key={label} className="min-w-0 break-words">
                    <span className={`block text-[11px] font-medium ${pj ? T.ink2 : T.inkMuted}`}>
                      {label}
                    </span>
                    {val || '-'}
                  </div>
                ))}
              </div>
              {!pj && onPenanggungJawab && (
                <button
                  type="button"
                  aria-label={`Jadikan ${p.nama} penanggung jawab`}
                  onClick={() => onPenanggungJawab(p)}
                  className={`${BTN.xs} mt-2.5`}
                >
                  <FaUserCheck size={11} /> Jadikan Penanggung Jawab
                </button>
              )}
            </div>
            {onHapus && (
              <button
                type="button"
                title="Hapus pegawai"
                aria-label={`Hapus ${p.nama}`}
                onClick={(e) => hapusBaris(e.currentTarget.parentElement, () => onHapus(p))}
                className={`shrink-0 w-7 h-7 -mt-0.5 -mr-0.5 rounded-md grid place-items-center ${T.inkMuted} hover:text-[#ef4444] hover:bg-[#ef4444]/10 ${ANIM.tekan}`}
              >
                <FaTimes size={12} />
              </button>
            )}
          </div>
        );
      })}
    </>
  );
}
