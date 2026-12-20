import React, { useState } from 'react';
import { FaCircleNotch, FaImages, FaRegTrashAlt, FaUpload } from 'react-icons/fa';
import { formatUkuran } from '@/utils/berkasStorage';
import {
  ATURAN_UNGGAHAN,
  DAFTAR_GAMBAR,
  hapusGambar,
  pesanUnggah,
  tambahGambar,
} from '../services/unggahan';
import FotoBerkas from './FotoBerkas';
import TombolKamera from './TombolKamera';
import { BTN, STATUS, T } from '@/utils/uiTokens';
import { ANIM, hapusBaris } from '@/utils/animasi';

const MAKS_FOTO = DAFTAR_GAMBAR.laporan.maks;
const UKURAN_FOTO = formatUkuran(ATURAN_UNGGAHAN.laporan.maksByte);
const KODE = `text-[10px] font-extrabold tracking-[.02em] px-[7px] py-[3px] rounded-md border shrink-0 whitespace-nowrap ${T.surface2} ${T.ink2} ${T.border}`;

/**
 * Lampiran foto kegiatan di Fase 4 Detail LPJ, di bawah Laporan Kegiatan (tampil setelah laporan
 * selesai). Daftarnya sama dengan foto di form Laporan Kegiatan (`laporan.foto`), jadi foto yang
 * ditambah/dihapus di sini langsung ikut di halaman lampiran PDF Laporan Kegiatan. Bisa diubah
 * selama berkas belum diarsip (`bisaEdit`; rules yang menegakkan).
 */
export default function FotoKegiatan({ pack, user, bisaEdit, showToast }) {
  const fotos = pack.laporan?.foto || [];
  const sisa = MAKS_FOTO - fotos.length;
  const [mengunggah, setMengunggah] = useState(false);

  async function tambah(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length || mengunggah) return;
    if (sisa <= 0) {
      showToast?.(`Sudah mencapai batas maksimal ${MAKS_FOTO} foto.`, 'error');
      return;
    }
    const gambar = files.filter((f) => ATURAN_UNGGAHAN.laporan.tipe.includes(f.type));
    const ambil = gambar.slice(0, sisa);
    if (!ambil.length) {
      showToast?.('File harus berupa gambar (JPG/PNG).', 'error');
      return;
    }
    setMengunggah(true);
    let gagal = '';
    let masuk = 0;
    // Satu foto per simpan (rules memeriksa satu Meta baru per penulisan)
    for (const f of ambil) {
      try {
        await tambahGambar(pack.id, 'laporan', f, user.uid);
        masuk++;
      } catch (err) {
        gagal = pesanUnggah(err);
      }
    }
    setMengunggah(false);
    if (gagal) showToast?.(gagal, 'error');
    else if (ambil.length < files.length) {
      showToast?.(
        `${masuk} foto ditambahkan; sebagian dilewati (bukan JPG/PNG atau melebihi slot).`,
      );
    } else showToast?.(`${masuk} foto ditambahkan ke lampiran Laporan Kegiatan.`);
  }

  async function hapus(foto) {
    try {
      await hapusGambar(pack.id, 'laporan', foto, user.uid);
    } catch (err) {
      showToast?.(pesanUnggah(err), 'error');
    }
  }

  return (
    <div>
      {/* Baris kepala (gaya baris dokumen Detail LPJ) */}
      <div
        data-bertahap
        className={`flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-[13px] border-t ${T.border}`}
      >
        <div className="flex items-center gap-2.5 flex-1 min-w-[220px]">
          <div
            key={fotos.length ? 'ada' : 'kosong'}
            className={`w-8 h-8 shrink-0 rounded-lg border flex items-center justify-center ${ANIM.meletup} ${
              fotos.length ? STATUS.doneOn : `border-transparent ${T.surface2} ${T.inkMuted}`
            }`}
          >
            <FaImages size={13} />
          </div>
          <span className={KODE}>FOTO</span>
          <div className="flex-1 min-w-0">
            <div className={`text-[13px] font-semibold ${T.ink}`}>Lampiran Foto Kegiatan</div>
            <div className={`text-[11px] mt-px ${T.inkMuted}`}>
              Ikut tercetak di halaman lampiran Laporan Kegiatan · JPG/PNG, diperkecil otomatis ke
              maks. {UKURAN_FOTO}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span className={`text-[11.5px] ${T.inkMuted}`}>
            {fotos.length}/{MAKS_FOTO} foto
          </span>
          {bisaEdit && sisa > 0 && (
            <>
              <TombolKamera label="Kamera" disabled={mengunggah} onFiles={tambah} />
              <label
                className={`${BTN.sm} cursor-pointer ${mengunggah ? 'opacity-60 pointer-events-none' : ''}`}
              >
                {mengunggah ? (
                  <FaCircleNotch size={11} className="animate-spin" />
                ) : (
                  <FaUpload size={11} />
                )}
                {mengunggah ? 'Mengunggah…' : 'Tambah Foto'}
                <input
                  type="file"
                  accept="image/jpeg,image/png"
                  multiple
                  hidden
                  disabled={mengunggah}
                  onChange={(e) => {
                    tambah(e.target.files);
                    e.target.value = '';
                  }}
                />
              </label>
            </>
          )}
        </div>
      </div>

      <div data-bertahap className={`py-2.5 pl-6 sm:pl-[52px] pr-4 sm:pr-5 border-t ${T.border}`}>
        {fotos.length === 0 ? (
          <p className={`text-[12px] ${T.inkMuted}`}>
            Belum ada foto kegiatan.{bisaEdit ? ' Tambahkan lewat tombol Tambah Foto.' : ''}
          </p>
        ) : (
          <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2.5">
            {fotos.map((f, i) => (
              <div
                key={f.path}
                className={`relative rounded-[10px] border overflow-hidden ${ANIM.meletup} ${T.border} ${T.surface}`}
              >
                <FotoBerkas foto={f} />
                <div className={`px-1.5 py-[5px] text-[10.5px] truncate ${T.ink2}`} title={f.nama}>
                  Foto {i + 1}
                </div>
                {bisaEdit && (
                  <button
                    type="button"
                    title="Hapus foto"
                    aria-label={`Hapus foto ${i + 1}`}
                    onClick={(e) =>
                      hapusBaris(e.currentTarget.parentElement, () => hapus(f), { geser: false })
                    }
                    className="absolute top-[5px] right-[5px] w-[26px] h-[26px] rounded-full bg-[rgba(15,20,30,.65)] text-white flex items-center justify-center"
                  >
                    <FaRegTrashAlt size={12} />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
