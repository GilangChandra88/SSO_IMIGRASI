import React, { useState } from 'react';
import { FaPlus, FaSearch } from 'react-icons/fa';
import { keOrang } from '@/context/usePegawaiRingkas';
import { showToast } from '@/utils/toastStore';
import { FORM, STATUS, T } from '@/utils/uiTokens';
import { ANIM } from '@/utils/animasi';
import { useSupplier } from '../hooks/useSupplier';
import { AWALAN_SUPPLIER, JENIS_IDENTITAS, keOrangSupplier } from '../utils/supplier';
import SupplierModal from './SupplierModal';

const LABEL_ID = Object.fromEntries(JENIS_IDENTITAS.map((j) => [j.id, j.label]));

/**
 * Cari & pilih beberapa pelaksana (Kepada Surat Perintah, pelaksana SPBy): pegawai dan supplier
 * (`lpj_penyedia`), ditambah tombol "+ Supplier baru" yang langsung memilih supplier yang baru
 * dibuat. Hanya kolom cari + daftar pilihan; yang terpilih ditampilkan (dan dihapus) lewat
 * `PegawaiCards` di bawahnya.
 * @param {{ pegawai: object[], selected: object[], onChange: (orang) => void, err?: boolean, loading?: boolean }} props
 *   pegawai = pegawai ringkas aktif; selected/onChange = salinan beku Orang
 */
export default function PegawaiPicker({ pegawai, selected, onChange, err, loading }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [tambah, setTambah] = useState(null); // { nama } saat jendela supplier baru terbuka
  const { aktif: supplier } = useSupplier();

  const kata = q.toLowerCase();
  const terpilih = new Set(selected.map((s) => s.pegawaiId));
  const cocok = (nama, nomor) =>
    String(nama || '')
      .toLowerCase()
      .includes(kata) || String(nomor || '').includes(q);
  const filtered = pegawai.filter((p) => !terpilih.has(p.id) && cocok(p.nama, p.nip));
  const supplierCocok = supplier.filter(
    (s) => !terpilih.has(`${AWALAN_SUPPLIER}${s.id}`) && cocok(s.nama, s.nomorIdentitas),
  );

  const pilih = (orang) => {
    onChange([...selected, orang]);
    setQ('');
  };

  const pilihan = `px-3.5 py-2.5 cursor-pointer border-b last:border-b-0 ${T.border} ${T.hoverSurface2}`;

  return (
    <div className="relative">
      <div className="relative">
        <FaSearch
          size={13}
          className={`absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${T.inkMuted}`}
        />
        <input
          value={q}
          placeholder={
            loading ? 'Memuat daftar pegawai…' : 'Cari NIP, NIK, atau nama pegawai/supplier...'
          }
          autoComplete="off"
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          className={`${FORM.input} pl-9 ${err ? FORM.borderErr : FORM.borderOk}`}
        />
      </div>
      {open && (
        <div
          className={`absolute top-[calc(100%+4px)] left-0 right-0 z-[100] max-h-[260px] overflow-y-auto rounded-[10px] border ${ANIM.popover} ${T.surface} ${T.border} shadow-[0_8px_24px_rgba(0,0,0,.1)]`}
        >
          {filtered.map((p) => (
            <div key={p.id} onMouseDown={() => pilih(keOrang(p))} className={pilihan}>
              <div className={`text-[13px] font-medium ${T.ink}`}>{p.nama}</div>
              <div className={`text-[11.5px] mt-0.5 ${T.ink2}`}>
                {p.nip || '-'} · {p.pangkatNama || '-'} · {p.jabatanNama || '-'}
              </div>
            </div>
          ))}
          {supplierCocok.map((s) => (
            <div key={s.id} onMouseDown={() => pilih(keOrangSupplier(s))} className={pilihan}>
              <div className={`flex items-center gap-2 text-[13px] font-medium ${T.ink}`}>
                <span className="min-w-0 truncate">{s.nama}</span>
                <span
                  className={`shrink-0 px-1.5 py-px rounded text-[10px] font-bold uppercase tracking-[.04em] ${STATUS.infoBg} ${STATUS.infoInk}`}
                >
                  Supplier
                </span>
              </div>
              <div className={`text-[11.5px] mt-0.5 ${T.ink2}`}>
                {LABEL_ID[s.jenisIdentitas] || 'NIK'} {s.nomorIdentitas || '-'} · {s.jabatan || '-'}
              </div>
            </div>
          ))}
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              setOpen(false);
              setTambah({ nama: q });
            }}
            className={`w-full flex items-center gap-2 px-3.5 py-2.5 text-left text-[12.5px] font-semibold cursor-pointer ${STATUS.infoInk} ${T.hoverSurface2}`}
          >
            <FaPlus size={11} /> Supplier baru{q.trim() ? ` "${q.trim()}"` : ''}
          </button>
        </div>
      )}
      {tambah && (
        <SupplierModal
          namaAwal={tambah.nama}
          showToast={showToast}
          onClose={() => setTambah(null)}
          onTersimpan={(s) => pilih(keOrangSupplier(s))}
        />
      )}
    </div>
  );
}
