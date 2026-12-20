/**
 * Halaman Atur KRO (`/e-persuratan/mak-setup/kro`), dibuka dari tombol di MAK Setup (tanpa menu):
 * Keuangan memasangkan setiap KRO dengan satu urusan/subseksi. Pasangan disimpan per tahun anggaran
 * (`mak_kro_unit`) menurut jalur kode KRO, jadi tetap berlaku saat versi MAK berganti, dan dipakai
 * halaman Ringkasan Pagu.
 */
import React, { useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { FaArrowLeft, FaCopy, FaExclamationTriangle, FaSave, FaSearch } from 'react-icons/fa';
import ToastViewport from '@/components/ToastViewport';
import { useAuth } from '@/context/AuthContext';
import { useUnitKerja } from '@/context/useUnitKerja';
import { ANIM } from '@/utils/animasi';
import { tahunIni, tanggalIso } from '@/utils/nilai';
import { pesanGalat } from '@/utils/pesanGalat';
import { showToast } from '@/utils/toastStore';
import { ADMIN, FONT, GOLD, STATUS, T } from '@/utils/uiTokens';
import { versiPada } from '../../makPohon';
import { useDaftarVersiMak, useNodeVersi } from '../../useVersiMak';
import { useKroUnit } from '../hooks/useRingkasanPagu';
import { HALAMAN } from '../kelas';
import { simpanKroUnit } from '../services/kroUnitDb';
import { statusVersi } from '../utils/makUtils';
import { daftarKro, rupiah, susunRingkasan, unitPilihan } from '../utils/ringkasanPagu';

const TAHUN_MIN = 2024;
const TAHUN_MAKS = 2100;
const SARING = [
  { id: 'semua', label: 'Semua KRO' },
  { id: 'belum', label: 'Belum dipasangkan' },
];

export default function MakKroUnit() {
  const { currentUser, isSuperAdmin } = useAuth();
  const navigate = useNavigate();
  const { state: asal } = useLocation(); // { tahun, versiId } dari MAK Setup
  const [tahun, setTahun] = useState(() => asal?.tahun || tahunIni());
  const [tahunTeks, setTahunTeks] = useState(() => String(tahun));
  const [versiPilihan, setVersiPilihan] = useState(asal?.versiId || '');
  const [ubahan, setUbahan] = useState({}); // kunciKro → unitId ('' = lepaskan)
  const [saring, setSaring] = useState('semua');
  const [cari, setCari] = useState('');
  const [sibuk, setSibuk] = useState(false);

  const { daftar, memuat: memuatVersi } = useDaftarVersiMak(tahun);
  const berlaku = versiPada(daftar, tanggalIso());
  const versi = daftar.find((v) => v.id === versiPilihan) || berlaku || daftar[0] || null;
  const { nodes, memuat: memuatIsi } = useNodeVersi(versi?.id);
  const simpanan = useKroUnit(tahun);
  const lalu = useKroUnit(tahun - 1);
  const { aktif: unitAktif, byId: unitById, memuat: memuatUnit } = useUnitKerja();
  const memuat = memuatVersi || memuatIsi || simpanan.memuat || memuatUnit;
  // Sama dengan rules: anggaran lebih dari setahun lalu hanya diubah Super Admin
  const terbuka = tahun >= tahunIni() - 1 || isSuperAdmin;

  const kro = useMemo(() => daftarKro(nodes), [nodes]);
  const pagu = useMemo(
    () =>
      new Map(susunRingkasan({ nodes, unitAktif: [] }).belum.baris.map((b) => [b.kunci, b.pagu])),
    [nodes],
  );
  const pilihan = useMemo(() => unitPilihan(unitAktif), [unitAktif]);
  const bolehDipilih = useMemo(() => new Set(pilihan.map((p) => p.unit.id)), [pilihan]);
  const kelompokPilihan = useMemo(() => {
    const grup = new Map();
    pilihan.forEach(({ unit, induk }) => {
      const label = induk ? induk.nama : 'Subbagian / Seksi';
      if (!grup.has(label)) grup.set(label, []);
      grup.get(label).push(unit);
    });
    return [...grup.entries()];
  }, [pilihan]);

  const nilai = (kunci) => (kunci in ubahan ? ubahan[kunci] : simpanan.kroUnit[kunci] || '');
  const kunciVersi = useMemo(() => new Set(kro.map((k) => k.kunci)), [kro]);
  const terpasang = kro.filter((k) => nilai(k.kunci)).length;
  const diLuarVersi = Object.keys(simpanan.kroUnit).filter((k) => !kunciVersi.has(k)).length;
  const jumlahUbahan = Object.keys(ubahan).length;

  const q = cari.trim().toLowerCase();
  const tampil = kro.filter(
    (k) =>
      (saring === 'semua' || !nilai(k.kunci)) &&
      (!q || `${k.kro.kode} ${k.kro.nama}`.toLowerCase().includes(q)),
  );

  const ubahTahun = (teks) => {
    setTahunTeks(teks);
    const t = Number(teks);
    if (/^\d{4}$/.test(teks) && t >= TAHUN_MIN && t <= TAHUN_MAKS) {
      setTahun(t);
      setVersiPilihan('');
      setUbahan({});
    }
  };

  const pasang = (kunci, unitId) =>
    setUbahan((u) => {
      const salin = { ...u };
      if ((simpanan.kroUnit[kunci] || '') === unitId) delete salin[kunci];
      else salin[kunci] = unitId;
      return salin;
    });

  const salinLalu = () => {
    const baru = {};
    kro.forEach(({ kunci }) => {
      const unitId = lalu.kroUnit[kunci];
      if (unitId && bolehDipilih.has(unitId) && !nilai(kunci)) baru[kunci] = unitId;
    });
    const n = Object.keys(baru).length;
    if (!n) {
      showToast(`Tidak ada pasangan ${tahun - 1} yang cocok dengan KRO versi ini.`, 'error');
      return;
    }
    setUbahan((u) => ({ ...u, ...baru }));
    showToast(`${n} pasangan dari ${tahun - 1} disalin. Periksa, lalu tekan Simpan.`);
  };

  const simpan = async () => {
    setSibuk(true);
    try {
      const jumlah = await simpanKroUnit(tahun, ubahan, currentUser?.uid || '');
      setUbahan({});
      showToast(`Pasangan KRO ${tahun} tersimpan (${jumlah} KRO).`);
    } catch (err) {
      showToast(err?.pesan || pesanGalat(err, 'Gagal menyimpan pasangan KRO.'), 'error');
    } finally {
      setSibuk(false);
    }
  };

  const kembali = () => navigate('/e-persuratan/mak-setup', { state: asal });

  return (
    <div className={HALAMAN}>
      <button type="button" className={ADMIN.crumb} onClick={kembali}>
        <FaArrowLeft size={11} />
        MAK Setup
      </button>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className={ADMIN.h1}>Atur KRO</h1>
          <p className={ADMIN.sub}>
            Pasangkan setiap KRO dengan urusan/subseksi pemiliknya. Pasangan berlaku untuk semua
            versi MAK {tahun} dan menjadi dasar halaman Ringkasan Pagu.
          </p>
        </div>
        <div
          className={`flex flex-wrap items-center gap-x-4 gap-y-2 min-w-0 max-w-full text-[12.5px] font-semibold ${T.ink2}`}
        >
          <label className="flex items-center gap-2">
            Tahun Anggaran
            <input
              type="number"
              min={TAHUN_MIN}
              max={TAHUN_MAKS}
              className={`${ADMIN.control} w-[86px]`}
              value={tahunTeks}
              onChange={(e) => ubahTahun(e.target.value)}
            />
          </label>
          {daftar.length > 1 && versi && (
            <span className="flex items-center gap-2 min-w-0 max-w-full">
              <label htmlFor="versi-kro" className="whitespace-nowrap">
                Versi MAK
              </label>
              <select
                id="versi-kro"
                className={`${ADMIN.control} max-w-[260px] min-w-0 flex-1`}
                value={versi.id}
                onChange={(e) => setVersiPilihan(e.target.value)}
              >
                {daftar.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.nama} · {statusVersi(v, berlaku?.id).teks}
                  </option>
                ))}
              </select>
            </span>
          )}
        </div>
      </div>

      {!terbuka && (
        <div className={ADMIN.warnBanner}>
          <FaExclamationTriangle size={12} className="shrink-0 mt-0.5" />
          <span>
            Anggaran {tahun} sudah ditutup: pasangan hanya bisa dilihat. Perubahan hanya oleh Super
            Admin.
          </span>
        </div>
      )}

      {memuat ? (
        <p className={ADMIN.empty}>Memuat KRO...</p>
      ) : !versi || !kro.length ? (
        <div className={`border rounded-[14px] ${T.border} ${ADMIN.empty}`}>
          {!versi
            ? `Belum ada versi MAK ${tahun}. Unggah Excel SAKTI di MAK Setup lebih dulu.`
            : `Versi ${versi.nama} belum berisi KRO.`}
        </div>
      ) : (
        <>
          {!pilihan.length && (
            <div className={ADMIN.warnBanner}>
              <FaExclamationTriangle size={12} className="shrink-0 mt-0.5" />
              <span>
                Belum ada urusan/subseksi aktif. Unit kerja diatur Kepegawaian di tab Unit Kerja.
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5 mb-3">
            <div className={ADMIN.seg} role="tablist" aria-label="Saring KRO">
              {SARING.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={saring === s.id}
                  className={saring === s.id ? ADMIN.segActive : ADMIN.segBtn}
                  onClick={() => setSaring(s.id)}
                >
                  {s.label}
                  {s.id === 'belum' && ` (${kro.length - terpasang})`}
                </button>
              ))}
            </div>
            <label className={`${ADMIN.search} max-w-[360px]`}>
              <FaSearch size={12} className="shrink-0" />
              <input
                type="search"
                className={ADMIN.searchInput}
                placeholder="Cari kode atau nama KRO"
                value={cari}
                onChange={(e) => setCari(e.target.value)}
              />
            </label>
            <span className={`text-[12.5px] ${T.inkMuted}`}>
              {terpasang} dari {kro.length} KRO sudah dipasangkan
            </span>
            {terbuka && !simpanan.ada && lalu.ada && (
              <button
                type="button"
                className={`inline-flex items-center gap-[7px] px-[13px] py-2 rounded-[9px] text-[12.5px] font-bold border cursor-pointer hover:brightness-95 ${GOLD.tintBg} ${GOLD.strongText} ${GOLD.strongBorder}`}
                onClick={salinLalu}
              >
                <FaCopy size={11} />
                Salin pasangan {tahun - 1}
              </button>
            )}
          </div>

          <div className={`border rounded-[14px] overflow-hidden ${T.border}`}>
            <div
              className={`hidden sm:grid grid-cols-[minmax(0,1fr)_150px_minmax(220px,300px)] gap-4 px-4 py-2.5 text-[11px] font-bold uppercase tracking-[.05em] border-b ${T.border} ${T.surface2} ${T.inkMuted}`}
            >
              <span>KRO</span>
              <span className="text-right">Pagu</span>
              <span>Urusan / Subseksi</span>
            </div>
            {tampil.length === 0 ? (
              <p className={ADMIN.emptyRow}>
                {q ? 'Tidak ada KRO yang cocok.' : 'Semua KRO sudah dipasangkan.'}
              </p>
            ) : (
              tampil.map((k) => {
                const unitId = nilai(k.kunci);
                const diubah = k.kunci in ubahan;
                const nonaktif = unitId && !bolehDipilih.has(unitId);
                return (
                  <div
                    key={k.kunci}
                    className={`grid gap-x-4 gap-y-2 px-4 py-3 border-b last:border-b-0 sm:grid-cols-[minmax(0,1fr)_150px_minmax(220px,300px)] sm:items-center ${T.border} ${diubah ? GOLD.tintBg : ''}`}
                  >
                    <div className="min-w-0">
                      <p className={`text-[13.5px] font-semibold ${T.ink}`}>
                        <span className={`${FONT.mono} text-[12.5px] ${T.ink2} mr-2`}>
                          {k.kro.kode}
                        </span>
                        {k.kro.nama}
                      </p>
                      <p className={`text-[11.5px] mt-0.5 ${T.inkMuted}`}>
                        {[k.program?.kode, k.kegiatan?.kode].filter(Boolean).join(' · ')}
                        {diubah && (
                          <span className={`ml-2 font-bold ${GOLD.strongText}`}>
                            · belum disimpan
                          </span>
                        )}
                      </p>
                    </div>
                    <p className={`${FONT.mono} text-[12.5px] sm:text-right ${T.ink2}`}>
                      <span className={`sm:hidden ${FONT.body} ${T.inkMuted}`}>Pagu </span>
                      {rupiah(pagu.get(k.kunci) || 0)}
                    </p>
                    <div className="min-w-0">
                      <select
                        aria-label={`Urusan/subseksi untuk KRO ${k.kro.kode}`}
                        className={`${ADMIN.control} w-full`}
                        value={unitId}
                        disabled={!terbuka || sibuk}
                        onChange={(e) => pasang(k.kunci, e.target.value)}
                      >
                        <option value="">— Belum dipasangkan —</option>
                        {nonaktif && (
                          <option value={unitId}>
                            {unitById[unitId]?.nama || 'Unit tidak ditemukan'} (nonaktif)
                          </option>
                        )}
                        {kelompokPilihan.map(([label, units]) => (
                          <optgroup key={label} label={label}>
                            {units.map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.nama}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                      {nonaktif && (
                        <p className={`text-[11.5px] mt-1 ${STATUS.warnInk}`}>
                          Unit ini sudah nonaktif; pilih unit lain.
                        </p>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {diLuarVersi > 0 && (
            <p className={`${ADMIN.hint} mt-3`}>
              {diLuarVersi} pasangan lain untuk KRO yang tidak ada di {versi.nama} tetap disimpan.
            </p>
          )}

          {terbuka && jumlahUbahan > 0 && (
            <div
              className={`sticky bottom-3 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[14px] border px-4 py-3 ${T.surface} ${T.border} ${T.shadowSm} ${ANIM.muncul}`}
            >
              <span className={`text-[13px] font-semibold ${T.ink}`}>
                {jumlahUbahan} perubahan belum disimpan
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  className={`${ADMIN.btnGhost} flex-none px-5`}
                  disabled={sibuk}
                  onClick={() => setUbahan({})}
                >
                  Batal
                </button>
                <button type="button" className={ADMIN.btnSubmit} disabled={sibuk} onClick={simpan}>
                  <FaSave size={12} />
                  {sibuk ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </div>
          )}
        </>
      )}
      <ToastViewport />
    </div>
  );
}
