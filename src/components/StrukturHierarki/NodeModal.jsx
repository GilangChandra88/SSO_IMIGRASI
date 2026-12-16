import React, { useState } from 'react';
import { FaTimes, FaTrashAlt } from 'react-icons/fa';
import Modal from '@/components/Modal';
import { ANIM } from '@/utils/animasi';
import { ADMIN, FONT, STATUS, T } from '@/utils/uiTokens';

/**
 * Jendela Tambah/Edit node (MakNodeModal purwarupa): Kode, Nama / Uraian, Pagu (hanya tingkat
 * terakhir bila `denganPagu`), isian tambahan halaman (`isianTambahan(data, ubah)`), dan pilihan
 * Aktif (bila `denganStatus`).
 * `onHapus` (opsional, hanya mode edit) memunculkan tombol Hapus dengan konfirmasi; `jumlahIsi` =
 * banyaknya data di bawah node ini, disebut di konfirmasi.
 * @param {{ mode: 'add'|'edit', type: string, kode: string, name: string, pagu: string|number, aktif?: boolean, error: boolean }} data
 */
export default function NodeModal({
  data,
  setData,
  denganPagu,
  denganStatus = false,
  isianTambahan,
  onHapus,
  jumlahIsi = 0,
  onTutup,
  onSimpan,
  sibuk,
}) {
  const [tanyaHapus, setTanyaHapus] = useState(false);
  const ubah = (patch) => setData({ ...data, ...patch });
  return (
    <Modal onClose={sibuk ? undefined : onTutup} labelledBy="judul-node">
      <form
        className={ADMIN.modalBody}
        onSubmit={(e) => {
          e.preventDefault();
          onSimpan();
        }}
      >
        <div className="flex justify-between items-start gap-3 mb-0.5">
          <h3 id="judul-node" className={ADMIN.modalTitle}>
            {data.mode === 'edit' ? `Edit ${data.type}` : `Tambah ${data.type}`}
          </h3>
          <button
            type="button"
            className={ADMIN.modalClose}
            aria-label="Tutup"
            onClick={onTutup}
            disabled={sibuk}
          >
            <FaTimes size={15} />
          </button>
        </div>
        <p className={ADMIN.modalSub}>
          {data.mode === 'edit'
            ? `Mengubah data pada level ${data.type}.`
            : `Menambahkan data baru pada level ${data.type}.`}
        </p>
        <div className="flex flex-col gap-[18px]">
          <div>
            <label className={ADMIN.label} htmlFor="node-kode">
              Kode
            </label>
            <input
              id="node-kode"
              className={ADMIN.input}
              type="text"
              placeholder="misal: 000001"
              value={data.kode}
              onChange={(e) => ubah({ kode: e.target.value })}
            />
          </div>
          <div>
            <label className={ADMIN.label} htmlFor="node-nama">
              Nama / Uraian
            </label>
            <input
              id="node-nama"
              className={data.error ? ADMIN.inputErr : ADMIN.input}
              type="text"
              placeholder="Nama item"
              value={data.name}
              aria-invalid={data.error || undefined}
              onChange={(e) => ubah({ name: e.target.value, error: false })}
              autoFocus
            />
          </div>
          {denganPagu && (
            <div>
              <label className={ADMIN.label} htmlFor="node-pagu">
                Pagu (Rp)
              </label>
              <input
                id="node-pagu"
                className={`${ADMIN.input} ${FONT.mono}`}
                type="number"
                min="0"
                placeholder="0"
                value={data.pagu}
                onChange={(e) => ubah({ pagu: e.target.value })}
              />
            </div>
          )}
          {isianTambahan?.(data, ubah)}
          {denganStatus && (
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                className="mt-[3px] w-4 h-4 shrink-0 accent-[#0f2040] dark:accent-[#7DB6F3]"
                checked={data.aktif !== false}
                onChange={(e) => ubah({ aktif: e.target.checked })}
              />
              <span>
                <span className={`block text-[13px] font-semibold ${T.ink}`}>Aktif</span>
                <span className={`block ${ADMIN.hint}`}>
                  Data nonaktif tidak bisa dipilih lagi di form; riwayatnya tetap tersimpan.
                </span>
              </span>
            </label>
          )}
        </div>
        {onHapus && data.mode === 'edit' && (
          <div className={`mt-5 pt-4 border-t ${T.border}`}>
            {tanyaHapus ? (
              <div className={`flex flex-wrap items-center gap-2 ${ANIM.muncul}`} role="alert">
                <span
                  className={`flex-1 min-w-[180px] text-[12.5px] font-semibold ${STATUS.critInk}`}
                >
                  Hapus {data.type} ini{jumlahIsi > 0 && ` beserta ${jumlahIsi} data di bawahnya`}?
                </span>
                <button type="button" className={ADMIN.miniYes} onClick={onHapus} disabled={sibuk}>
                  Ya, hapus
                </button>
                <button
                  type="button"
                  className={ADMIN.miniNo}
                  onClick={() => setTanyaHapus(false)}
                  disabled={sibuk}
                >
                  Tidak
                </button>
              </div>
            ) : (
              <button
                type="button"
                className={`inline-flex items-center gap-2 text-[12.5px] font-bold cursor-pointer hover:underline ${STATUS.critInk}`}
                onClick={() => setTanyaHapus(true)}
                disabled={sibuk}
              >
                <FaTrashAlt size={11} />
                Hapus {data.type}
              </button>
            )}
          </div>
        )}
        <div className={ADMIN.modalActions}>
          <button type="button" className={ADMIN.btnGhost} onClick={onTutup} disabled={sibuk}>
            Batal
          </button>
          <button type="submit" className={ADMIN.btnSolid} disabled={sibuk}>
            {sibuk ? 'Menyimpan...' : 'Simpan'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
