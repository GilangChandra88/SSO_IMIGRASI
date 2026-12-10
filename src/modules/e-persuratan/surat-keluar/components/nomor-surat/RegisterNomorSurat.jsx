import React, { useState } from 'react';
import { FaEye, FaPen, FaSearch } from 'react-icons/fa';
import { useAuth } from '@/context/AuthContext';
import { tahunIni } from '@/utils/nilai';
import { ADMIN, FONT, STATUS, T } from '@/utils/uiTokens';
import { ANIM, jedaKe } from '@/utils/animasi';
import { daftarTahun } from '../../../tahunAnggaran';
import { useDaftarNomor } from '../../hooks/useNomorSurat';
import EditNomorSuratModal from './EditNomorSuratModal';
import NomorSuratDetailModal from './NomorSuratDetailModal';
import { bolehUbahNomor, formatTanggalNomor } from './nomorSuratTampil';

/**
 * Daftar nomor surat (tabel NomorSuratPage purwarupa): register satu tahun (`surat_nomor`, sumber
 * register), cari, Lihat/Edit. Edit untuk pemohon nomor atau Keuangan selama nomor belum batal.
 */
export default function RegisterNomorSurat() {
  const { currentUser, isKeuangan } = useAuth();
  const uid = currentUser?.uid || '';
  const [search, setSearch] = useState('');
  const [tahun, setTahun] = useState(tahunIni);
  const [lihat, setLihat] = useState(null);
  const [edit, setEdit] = useState(null);
  const { rows, loading, bisaLagi, memuatLagi, muatLagi } = useDaftarNomor({
    tahun,
    sumber: 'register',
  });

  const q = search.trim().toLowerCase();
  const filtered = q
    ? rows.filter((r) => `${r.perihal} ${r.tujuan} ${r.nomor} ${r.seksi}`.toLowerCase().includes(q))
    : rows;
  // Baris dibuka dari data terbaru supaya jendela ikut berubah bila datanya berubah
  const lihatRow = lihat ? rows.find((r) => r.id === lihat.id) || lihat : null;

  return (
    <>
      <div className="flex flex-wrap gap-2.5 items-center justify-between mb-3.5">
        <div className={`${ADMIN.search} max-sm:min-w-0`}>
          <FaSearch size={12} className="shrink-0" />
          <input
            type="search"
            className={ADMIN.searchInput}
            placeholder="Masukkan Pencarian"
            aria-label="Cari nomor surat"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          className={`${ADMIN.input} ${FONT.mono} max-w-[160px] max-sm:w-[104px] shrink-0`}
          aria-label="Pilih tahun"
          value={tahun}
          onChange={(e) => setTahun(Number(e.target.value))}
        >
          {daftarTahun().map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
      </div>

      {loading || filtered.length === 0 ? (
        <p className={`${ADMIN.empty} border ${T.border} rounded-[14px]`}>
          {loading
            ? 'Memuat data...'
            : rows.length === 0
              ? `Belum ada nomor surat tahun ${tahun}. Klik "Tambah Nomor Surat" untuk membuat.`
              : 'Tidak ada data yang cocok.'}
        </p>
      ) : (
        <>
          {/* Ponsel & tablet: kartu bertumpuk, tanpa geser ke samping */}
          <ul className="xl:hidden flex flex-col gap-2.5">
            {filtered.map((r, i) => (
              <li
                key={r.id}
                data-nomor={r.nomor}
                className={`border ${T.border} rounded-[14px] p-3.5 ${ANIM.muncul} ${jedaKe(i)}`}
              >
                <div className="flex items-start gap-2">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 min-w-0 flex-1">
                    <span className={`${ADMIN.mono} font-bold`}>#{r.nomorUrut || '-'}</span>
                    <span className={ADMIN.mono}>{formatTanggalNomor(r.tanggal)}</span>
                    {r.seksi && <span className={ADMIN.tag}>{r.seksi}</span>}
                  </div>
                  <AksiBaris
                    r={r}
                    uid={uid}
                    isKeuangan={isKeuangan}
                    onLihat={setLihat}
                    onEdit={setEdit}
                  />
                </div>
                <NomorTampil r={r} className="mt-2 text-[13px]" />
                <p
                  className={`mt-1.5 text-[13.5px] font-medium leading-[1.5] break-words ${T.ink}`}
                >
                  {r.perihal}
                </p>
                {r.tujuan && (
                  <p className={`mt-1 text-[12.5px] leading-[1.5] break-words ${T.ink2}`}>
                    <span className={T.inkMuted}>Tujuan: </span>
                    {r.tujuan}
                  </p>
                )}
              </li>
            ))}
          </ul>

          {/* Layar lebar: tabel dengan lebar kolom tetap; perihal & tujuan tampil utuh (turun baris) */}
          <div className={`hidden xl:block ${ADMIN.tableWrap}`}>
            <table className={`${ADMIN.table} table-fixed`}>
              <colgroup>
                <col className="w-[52px]" />
                <col className="w-[128px]" />
                <col className="w-[268px]" />
                <col />
                <col className="w-[24%]" />
                <col className="w-[88px]" />
              </colgroup>
              <thead>
                <tr>
                  {['No.', 'Tgl / Seksi', 'No Surat', 'Perihal', 'Tujuan', 'Aksi'].map((h) => (
                    <th key={h} className={ADMIN.th}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((r, i) => (
                  <tr
                    key={r.id}
                    data-nomor={r.nomor}
                    className={`${ADMIN.tr} ${ANIM.muncul} ${jedaKe(i)}`}
                  >
                    <td className={ADMIN.td}>{r.nomorUrut || '-'}</td>
                    <td className={ADMIN.td}>
                      <span className={`${ADMIN.mono} block`}>{formatTanggalNomor(r.tanggal)}</span>
                      {r.seksi && <span className={`${TAG_TURUN} mt-1.5`}>{r.seksi}</span>}
                    </td>
                    <td className={ADMIN.td}>
                      <NomorTampil r={r} className="text-[12.5px]" />
                    </td>
                    <td className={ADMIN.td}>
                      <span className="block break-words leading-[1.55]">{r.perihal}</span>
                    </td>
                    <td className={ADMIN.td}>
                      <span className={`block break-words leading-[1.55] ${T.ink2}`}>
                        {r.tujuan || '-'}
                      </span>
                    </td>
                    <td className={ADMIN.td}>
                      <AksiBaris
                        r={r}
                        uid={uid}
                        isKeuangan={isKeuangan}
                        onLihat={setLihat}
                        onEdit={setEdit}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {bisaLagi && (
        <div className="flex justify-center mt-3">
          <button type="button" className={ADMIN.btnGhost} onClick={muatLagi} disabled={memuatLagi}>
            {memuatLagi ? 'Memuat…' : 'Muat lebih banyak'}
          </button>
        </div>
      )}

      {lihatRow && <NomorSuratDetailModal row={lihatRow} onClose={() => setLihat(null)} />}
      {edit && <EditNomorSuratModal row={edit} onClose={() => setEdit(null)} />}
    </>
  );
}

// Label seksi (gaya ADMIN.tag) yang boleh turun baris bila namanya panjang
const TAG_TURUN = `inline-block max-w-full break-words text-[10.5px] font-bold tracking-[.02em] px-[9px] py-[3px] rounded-md ${STATUS.infoBg} ${STATUS.infoInk}`;

/** Nomor surat; boleh patah setelah "/" atau "." supaya tidak melebar di layar sempit. */
function NomorTampil({ r, className = '' }) {
  const batal = r.status === 'batal';
  const bagian = String(r.nomor || '').split(/(?<=[/.])/);
  return (
    <span className={`block ${className}`}>
      <span
        className={`${FONT.mono} font-semibold break-words ${batal ? `line-through ${T.inkMuted}` : T.ink2}`}
      >
        {bagian.map((b, i) => (
          <React.Fragment key={i}>
            {b}
            {i < bagian.length - 1 && <wbr />}
          </React.Fragment>
        ))}
      </span>
      {batal && (
        <span
          className={`ml-1.5 text-[10.5px] font-bold px-1.5 py-0.5 rounded ${STATUS.critBg} ${STATUS.critInk}`}
        >
          Batal
        </span>
      )}
    </span>
  );
}

/** Tombol Lihat & Edit satu nomor. */
function AksiBaris({ r, uid, isKeuangan, onLihat, onEdit }) {
  return (
    <div className="flex gap-1.5 shrink-0">
      <button
        type="button"
        className={ADMIN.rowBtn}
        title="Lihat"
        aria-label="Lihat"
        onClick={() => onLihat(r)}
      >
        <FaEye size={13} />
      </button>
      {bolehUbahNomor(r, { uid, isKeuangan }) && (
        <button
          type="button"
          className={ADMIN.rowBtn}
          title="Edit"
          aria-label="Edit"
          onClick={() => onEdit(r)}
        >
          <FaPen size={11} />
        </button>
      )}
    </div>
  );
}
