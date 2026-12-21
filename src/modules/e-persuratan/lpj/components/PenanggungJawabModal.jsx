import React, { useState } from 'react';
import { FaCheck, FaSearch, FaTimes } from 'react-icons/fa';
import Modal from '@/components/Modal';
import { keOrang } from '@/context/usePegawaiRingkas';
import { FONT, FORM, NAVY, T } from '@/utils/uiTokens';
import { labelIdentitas } from '../utils/supplier';

/**
 * Jendela memilih satu penanggung jawab yang menandatangani Laporan Kegiatan: pelaksana kegiatan
 * di atas, lalu pegawai lain.
 * @param {{ pelaksana: object[], pegawai: object[], loading?: boolean, terpilih: object|null,
 *   onPilih: (orang: object) => void, onClose: () => void }} props
 *   pelaksana/terpilih = salinan beku Orang; pegawai = pegawai ringkas aktif
 */
export default function PenanggungJawabModal({
  pelaksana,
  pegawai,
  loading,
  terpilih,
  onPilih,
  onClose,
}) {
  const [q, setQ] = useState('');
  const kata = q.trim().toLowerCase();
  const cocok = (o) =>
    [o.nama, o.nip, o.jabatan].some((x) =>
      String(x || '')
        .toLowerCase()
        .includes(kata),
    );
  const idPelaksana = new Set(pelaksana.map((p) => p.pegawaiId));
  const kelompok = [
    ['Pelaksana kegiatan', pelaksana.filter(cocok)],
    [
      'Pegawai lain',
      pegawai
        .filter((p) => !idPelaksana.has(p.id))
        .map(keOrang)
        .filter(cocok),
    ],
  ].filter(([, isi]) => isi.length);

  return (
    <Modal widthClass="max-w-[480px]" onClose={onClose} labelledBy="judul-pj" lembar tinggiTetap>
      <div className={`sticky top-0 z-10 px-5 pt-5 pb-3 border-b ${T.surface} ${T.border}`}>
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="min-w-0">
            <h3 id="judul-pj" className={`${FONT.head} font-bold text-base ${T.ink}`}>
              Pilih Penanggung Jawab
            </h3>
            <p className={`text-[12.5px] ${T.inkMuted}`}>
              Namanya dicetak di tanda tangan Laporan Kegiatan.
            </p>
          </div>
          <button
            type="button"
            aria-label="Tutup"
            onClick={onClose}
            className={`p-1 leading-none rounded-lg ${T.inkMuted} ${T.hoverSurface2}`}
          >
            <FaTimes size={17} />
          </button>
        </div>
        <div className="relative">
          <FaSearch
            size={13}
            className={`absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${T.inkMuted}`}
          />
          <input
            autoFocus
            value={q}
            aria-label="Cari penanggung jawab"
            placeholder="Cari nama, NIP, atau jabatan…"
            autoComplete="off"
            onChange={(e) => setQ(e.target.value)}
            className={`${FORM.input} pl-9 ${FORM.borderOk}`}
          />
        </div>
      </div>
      <div className="px-3 py-3 min-h-[200px]">
        {kelompok.map(([judul, isi]) => (
          <div key={judul} className="mb-2">
            <div className={`px-2 py-1 text-[11px] font-bold ${T.inkMuted}`}>{judul}</div>
            {isi.map((o) => {
              const aktif = o.pegawaiId === terpilih?.pegawaiId;
              return (
                <button
                  key={o.pegawaiId}
                  type="button"
                  aria-pressed={aktif}
                  onClick={() => onPilih(o)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left transition-colors duration-150 ${
                    aktif ? `${NAVY.bg} text-white` : `${T.ink} ${T.hoverSurface2}`
                  }`}
                >
                  <span className="flex-1 min-w-0">
                    <span className="block text-[13px] font-semibold">{o.nama}</span>
                    <span
                      className={`block text-[11.5px] mt-0.5 ${aktif ? 'text-white/70' : T.ink2}`}
                    >
                      {labelIdentitas(o)} {o.nip || '-'} · {o.jabatan || '-'}
                    </span>
                  </span>
                  {aktif && <FaCheck size={12} className="shrink-0" />}
                </button>
              );
            })}
          </div>
        ))}
        {!kelompok.length && (
          <p className={`px-2 py-6 text-center text-[13px] ${T.inkMuted}`}>
            {loading ? 'Memuat daftar pegawai…' : 'Tidak ada pegawai yang cocok.'}
          </p>
        )}
      </div>
    </Modal>
  );
}
