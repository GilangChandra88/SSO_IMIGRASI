/**
 * Halaman Alokasi Pagu (`/e-persuratan/mak-setup/alokasi`), dibuka dari tombol di MAK Setup (tanpa
 * menu): Keuangan memilih urusan/subseksi pemilik anggaran di bagian MAK mana pun (Program s.d.
 * Item). Setelan **turun ke bawah**: semua bagian di bawahnya ikut unit itu, kecuali yang disetel
 * sendiri (mis. KRO BAA = Urusan Umum, Komponen 051 di dalamnya = Subseksi Izin Tinggal). Disimpan
 * per tahun anggaran (`mak_alokasi_pagu`) menurut jalur kode, jadi tetap berlaku saat versi MAK
 * berganti, dan menjadi dasar Ringkasan Pagu serta "Bagian" Lembar Verifikasi bila pelaksana
 * utamanya supplier.
 */
import React, { useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  FaArrowLeft,
  FaCheckCircle,
  FaChevronRight,
  FaCopy,
  FaExclamationTriangle,
  FaSave,
  FaSearch,
} from 'react-icons/fa';
import ToastViewport from '@/components/ToastViewport';
import { indentKelas } from '@/components/StrukturHierarki/hierarkiUtils';
import { useAuth } from '@/context/AuthContext';
import { useUnitKerja } from '@/context/useUnitKerja';
import { ANIM } from '@/utils/animasi';
import { tahunIni, tanggalIso } from '@/utils/nilai';
import { pesanGalat } from '@/utils/pesanGalat';
import { showToast } from '@/utils/toastStore';
import { ADMIN, FONT, GOLD, STATUS, T } from '@/utils/uiTokens';
import { simpanAlokasiPagu, useAlokasiPagu } from '../../alokasiPagu';
import { LABEL_TINGKAT, TINGKAT_MAK, indeksKunci, versiPada } from '../../makPohon';
import { useDaftarVersiMak, useNodeVersi } from '../../useVersiMak';
import { useJendelaBaris } from '../hooks/useJendelaBaris';
import { useKroUnitLama } from '../hooks/useRingkasanPagu';
import { HALAMAN } from '../kelas';
import { statusVersi } from '../utils/makUtils';
import { pohonVersi, rupiah, unitPilihan } from '../utils/ringkasanPagu';

const TAHUN_MIN = 2024;
const TAHUN_MAKS = 2100;
const TINGKAT = TINGKAT_MAK.filter((t) => t !== 'tahun'); // Program … Item
const TINGKAT_AWAL = 'kro'; // tampil sampai KRO saat halaman dibuka
const TINGGI_BARIS = 52;
const GRID = 'sm:grid-cols-[minmax(0,1fr)_140px_minmax(220px,300px)]';

/** Node yang ditutup supaya pohon tampil sampai tingkat `sampai` ('' = semua terbuka). */
const tutupSampai = (nodes, sampai) => {
  const batas = TINGKAT.indexOf(sampai);
  if (batas < 0) return new Set();
  return new Set(nodes.filter((n) => TINGKAT.indexOf(n.tingkat) >= batas).map((n) => n.id));
};

export default function AlokasiPagu() {
  const { currentUser, isSuperAdmin } = useAuth();
  const navigate = useNavigate();
  const { state: asal } = useLocation(); // { tahun, versiId } dari MAK Setup / Ringkasan Pagu
  const [tahun, setTahun] = useState(() => asal?.tahun || tahunIni());
  const [tahunTeks, setTahunTeks] = useState(() => String(tahun));
  const [versiPilihan, setVersiPilihan] = useState(asal?.versiId || '');
  const [ubahan, setUbahan] = useState({}); // jalur kode → unitId ('' = hapus setelan)
  const [cari, setCari] = useState('');
  const [sampai, setSampai] = useState(TINGKAT_AWAL);
  const [tertutup, setTertutup] = useState(null); // null = belum dihitung untuk versi ini
  const [hanyaBelum, setHanyaBelum] = useState(false); // tampilkan cabang berisi Item tanpa unit saja
  const [sibuk, setSibuk] = useState(false);

  const { daftar, memuat: memuatVersi } = useDaftarVersiMak(tahun);
  const berlaku = versiPada(daftar, tanggalIso());
  const versi = daftar.find((v) => v.id === versiPilihan) || berlaku || daftar[0] || null;
  const { nodes, memuat: memuatIsi } = useNodeVersi(versi?.id);
  const simpanan = useAlokasiPagu(tahun);
  const lalu = useAlokasiPagu(tahun - 1);
  const lama = useKroUnitLama(simpanan.memuat ? null : tahun);
  const { aktif: unitAktif, byId: unitById, memuat: memuatUnit } = useUnitKerja();
  const memuat = memuatVersi || memuatIsi || simpanan.memuat || memuatUnit;
  // Sama dengan rules: anggaran lebih dari setahun lalu hanya diubah Super Admin
  const terbuka = tahun >= tahunIni() - 1 || isSuperAdmin;

  const pohon = useMemo(() => pohonVersi(nodes), [nodes]);
  const { kunci, cari: cariKunci } = useMemo(() => indeksKunci(nodes), [nodes]);
  const akar = useMemo(() => nodes.filter((n) => n.tingkat === 'tahun'), [nodes]);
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

  // Setelan gabungan (tersimpan + belum disimpan)
  const setelan = useMemo(() => {
    const g = { ...simpanan.alokasi, ...ubahan };
    Object.keys(g).forEach((k) => {
      if (!g[k]) delete g[k];
    });
    return g;
  }, [simpanan.alokasi, ubahan]);

  // Per node: unit sendiri, unit warisan (dari setelan leluhur terdekat), jumlah setelan di
  // bawahnya, dan jumlah Item di bawahnya yang belum punya unit aktif. Acuan "aman" = Item: setiap
  // Item harus punya urusan/subseksi (disetel sendiri atau ikut induknya).
  const info = useMemo(() => {
    const peta = new Map();
    let teralokasi = 0;
    let totalPagu = 0;
    let item = 0;
    let itemBelum = 0;
    const jalan = (n, warisan, dalam) => {
      const k = kunci(n.id);
      const sendiri = (k && setelan[k]) || '';
      const efektif = sendiri ? { unitId: sendiri, dari: n } : warisan;
      let diDalam = 0;
      let belum = 0;
      if (dalam < 9) {
        (pohon.anak.get(n.id) || []).forEach((c) => {
          const h = jalan(c, efektif, dalam + 1);
          diDalam += h.setelan;
          belum += h.belum;
        });
      }
      if (n.tingkat === 'item') {
        item += 1;
        totalPagu += n.pagu || 0;
        if (efektif && bolehDipilih.has(efektif.unitId)) teralokasi += n.pagu || 0;
        else belum = 1;
      }
      if (n.tingkat === 'item' && belum) itemBelum += 1;
      peta.set(n.id, { kunci: k, sendiri, warisan, diDalam, belum });
      return { setelan: diDalam + (sendiri ? 1 : 0), belum };
    };
    akar.forEach((a) => jalan(a, null, 0));
    return { peta, teralokasi, totalPagu, item, itemBelum };
  }, [akar, pohon, kunci, setelan, bolehDipilih]);
  const semuaAman = info.item > 0 && info.itemBelum === 0;
  const saringBelum = hanyaBelum && !semuaAman;

  // Buka/tutup: dihitung ulang setiap versi berganti
  const tutup = useMemo(
    () => (tertutup && tertutup.versiId === versi?.id ? tertutup.ids : tutupSampai(nodes, sampai)),
    [tertutup, versi?.id, nodes, sampai],
  );
  const aturTutup = (ids) => setTertutup({ versiId: versi?.id, ids });
  const tampilkanSampai = (t) => {
    setSampai(t);
    aturTutup(tutupSampai(nodes, t));
  };
  const toggle = (id) => {
    const next = new Set(tutup);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    aturTutup(next);
  };

  // Baris yang tampil: pohon dengan cabang tertutup dilewati; saat mencari = yang cocok + leluhurnya
  const q = cari.trim().toLowerCase();
  const daftarBaris = useMemo(() => {
    const hasil = [];
    const cocok = (n) => `${n.kode || ''} ${n.nama || ''}`.toLowerCase().includes(q);
    const jalan = (n, depth) => {
      if (saringBelum && !info.peta.get(n.id)?.belum) return false;
      const anak = pohon.anak.get(n.id) || [];
      if (q || saringBelum) {
        const mulai = hasil.length;
        hasil.push({ node: n, depth });
        let ada = !q || cocok(n);
        anak.forEach((c) => {
          if (jalan(c, depth + 1)) ada = true;
        });
        if (!ada) hasil.length = mulai;
        return ada;
      }
      hasil.push({ node: n, depth });
      if (!tutup.has(n.id)) anak.forEach((c) => jalan(c, depth + 1));
      return true;
    };
    akar.forEach((a) => (pohon.anak.get(a.id) || []).forEach((c) => jalan(c, 0)));
    return hasil;
  }, [akar, pohon, tutup, q, saringBelum, info]);
  const ids = useMemo(() => daftarBaris.map((b) => b.node.id), [daftarBaris]);

  const gulirRef = useRef(null);
  const kepalaRef = useRef(null);
  const { mulai, akhir, atas } = useJendelaBaris({
    ids,
    wadahRef: gulirRef,
    kepalaRef,
    taksiran: TINGGI_BARIS,
  });

  const jumlahUbahan = Object.keys(ubahan).length;
  const jumlahSetelan = Object.keys(simpanan.alokasi).length;
  const diLuarVersi = Object.keys(simpanan.alokasi).filter((k) => !cariKunci(k)).length;
  const persenAlokasi = info.totalPagu ? (info.teralokasi / info.totalPagu) * 100 : 0;

  const ubahTahun = (teks) => {
    setTahunTeks(teks);
    const t = Number(teks);
    if (/^\d{4}$/.test(teks) && t >= TAHUN_MIN && t <= TAHUN_MAKS) {
      setTahun(t);
      setVersiPilihan('');
      setUbahan({});
    }
  };

  const atur = (k, unitId) =>
    setUbahan((u) => {
      const salin = { ...u };
      if ((simpanan.alokasi[k] || '') === unitId) delete salin[k];
      else salin[k] = unitId;
      return salin;
    });

  // Salin setelan lain (tahun lalu / pasangan Atur KRO lama) untuk bagian MAK yang ada di versi ini
  const salinDari = (sumber, ket) => {
    const baru = {};
    Object.entries(sumber).forEach(([k, unitId]) => {
      if (unitId && bolehDipilih.has(unitId) && cariKunci(k) && !setelan[k]) baru[k] = unitId;
    });
    const n = Object.keys(baru).length;
    if (!n) {
      showToast(`Tidak ada setelan ${ket} yang cocok dengan MAK versi ini.`, 'error');
      return;
    }
    setUbahan((u) => ({ ...u, ...baru }));
    showToast(`${n} setelan ${ket} disalin. Periksa, lalu tekan Simpan.`);
  };

  const simpan = async () => {
    setSibuk(true);
    try {
      const jumlah = await simpanAlokasiPagu(tahun, ubahan, currentUser?.uid || '');
      setUbahan({});
      showToast(`Alokasi pagu ${tahun} tersimpan (${jumlah} setelan).`);
    } catch (err) {
      showToast(err?.pesan || pesanGalat(err, 'Gagal menyimpan alokasi pagu.'), 'error');
    } finally {
      setSibuk(false);
    }
  };

  const kembali = () => navigate('/e-persuratan/mak-setup', { state: asal });

  const namaUnit = (id) => unitById[id]?.nama || 'Unit tidak ditemukan';

  const baris = (b) => {
    const { node, depth } = b;
    const d = info.peta.get(node.id) || {};
    const k = d.kunci;
    const nilai = k in ubahan ? ubahan[k] : d.sendiri;
    const diubah = k in ubahan;
    const punyaAnak = (pohon.anak.get(node.id) || []).length > 0;
    const terbukaCabang = q || saringBelum || !tutup.has(node.id);
    const nonaktif = nilai && !bolehDipilih.has(nilai);
    const warisan = d.warisan;
    const labelWarisan = warisan
      ? `Ikut ${LABEL_TINGKAT[warisan.dari.tingkat]} ${warisan.dari.kode || ''}: ${namaUnit(warisan.unitId)}`
      : 'Belum dialokasikan';
    const pengecualian = nilai && warisan && warisan.unitId !== nilai;
    return (
      <div
        key={node.id}
        data-node-id={node.id}
        className={`grid gap-x-4 gap-y-1.5 px-3 py-2 border-b ${GRID} sm:items-center ${T.border} ${
          diubah ? GOLD.tintBg : ''
        }`}
      >
        <div className={`flex items-start gap-1.5 min-w-0 ${indentKelas(depth)}`}>
          {punyaAnak && !q && !saringBelum ? (
            <button
              type="button"
              className={`w-5 h-5 mt-px rounded-md grid place-items-center shrink-0 cursor-pointer ${T.inkMuted} ${T.hoverSurface2}`}
              aria-label={terbukaCabang ? 'Tutup cabang' : 'Buka cabang'}
              aria-expanded={!!terbukaCabang}
              onClick={() => toggle(node.id)}
            >
              <FaChevronRight
                size={10}
                className={`motion-safe:transition-transform motion-safe:duration-200 ${terbukaCabang ? 'rotate-90' : ''}`}
              />
            </button>
          ) : (
            <span className="w-5 shrink-0" />
          )}
          <div className="min-w-0">
            <p className={`text-[13px] leading-[1.45] ${T.ink}`}>
              <span
                className={`text-[10px] font-bold uppercase tracking-[.04em] mr-1.5 ${T.inkMuted}`}
              >
                {LABEL_TINGKAT[node.tingkat]}
              </span>
              {node.kode && (
                <span className={`${FONT.mono} text-[12px] font-bold mr-1.5 ${T.ink2}`}>
                  {node.kode}
                </span>
              )}
              <span className="font-semibold">{node.nama}</span>
            </p>
            {node.tingkat === 'item' && d.belum > 0 && (
              <p className={`text-[11px] mt-0.5 font-bold ${STATUS.warnInk}`}>
                Belum punya urusan/subseksi
              </p>
            )}
            {node.tingkat !== 'item' && !terbukaCabang && d.belum > 0 && (
              <p className={`text-[11px] mt-0.5 font-bold ${STATUS.warnInk}`}>
                {d.belum.toLocaleString('id-ID')} Item di dalamnya belum punya urusan/subseksi
              </p>
            )}
            {(diubah || pengecualian || (!terbukaCabang && d.diDalam > 0)) && (
              <p className={`text-[11px] mt-0.5 ${T.inkMuted}`}>
                {pengecualian && (
                  <span className={`font-bold ${STATUS.infoInk}`}>pengecualian dari induk</span>
                )}
                {!terbukaCabang && d.diDalam > 0 && (
                  <span>
                    {pengecualian && ' · '}
                    {d.diDalam} setelan di dalamnya
                  </span>
                )}
                {diubah && (
                  <span className={`font-bold ${GOLD.strongText}`}>
                    {(pengecualian || (!terbukaCabang && d.diDalam > 0)) && ' · '}belum disimpan
                  </span>
                )}
              </p>
            )}
          </div>
        </div>
        <p className={`${FONT.mono} text-[12px] pl-[26px] sm:pl-0 sm:text-right ${T.ink2}`}>
          <span className={`sm:hidden ${FONT.body} ${T.inkMuted}`}>Pagu </span>
          {rupiah(pohon.pagu.get(node.id) || 0)}
        </p>
        <div className="min-w-0 pl-[26px] sm:pl-0">
          <select
            aria-label={`Unit untuk ${LABEL_TINGKAT[node.tingkat]} ${node.kode || node.nama}`}
            className={`${ADMIN.control} w-full ${nilai ? 'font-semibold' : T.inkMuted}`}
            value={nilai}
            disabled={!terbuka || sibuk || !k}
            onChange={(e) => atur(k, e.target.value)}
          >
            <option value="">{labelWarisan}</option>
            {nonaktif && <option value={nilai}>{namaUnit(nilai)} (nonaktif)</option>}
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
            <p className={`text-[11px] mt-1 ${STATUS.warnInk}`}>
              Unit ini sudah nonaktif; pilih unit lain.
            </p>
          )}
        </div>
      </div>
    );
  };

  // Pasangan Atur KRO lama yang masih bisa mengisi bagian MAK tanpa setelan di versi ini
  const jumlahLama = Object.entries(lama.kroUnit).filter(
    ([k, unitId]) => unitId && bolehDipilih.has(unitId) && cariKunci(k) && !setelan[k],
  ).length;

  return (
    <div className={HALAMAN}>
      <button type="button" className={ADMIN.crumb} onClick={kembali}>
        <FaArrowLeft size={11} />
        MAK Setup
      </button>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className={ADMIN.h1}>Alokasi Pagu</h1>
          <p className={`${ADMIN.sub} max-w-[760px]`}>
            Pilih urusan/subseksi pemilik anggaran di bagian MAK mana pun. Setelan berlaku untuk
            semua bagian di bawahnya, kecuali yang disetel sendiri. Berlaku untuk semua versi MAK{' '}
            {tahun} dan menjadi dasar Ringkasan Pagu.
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
              <label htmlFor="versi-alokasi" className="whitespace-nowrap">
                Versi MAK
              </label>
              <select
                id="versi-alokasi"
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
            Anggaran {tahun} sudah ditutup: alokasi hanya bisa dilihat. Perubahan hanya oleh Super
            Admin.
          </span>
        </div>
      )}

      {memuat ? (
        <p className={ADMIN.empty}>Memuat MAK...</p>
      ) : !versi || !akar.length ? (
        <div className={`border rounded-[14px] ${T.border} ${ADMIN.empty}`}>
          {!versi
            ? `Belum ada versi MAK ${tahun}. Unggah Excel SAKTI di MAK Setup lebih dulu.`
            : `Versi ${versi.nama} belum berisi data.`}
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
          {info.item > 0 &&
            (semuaAman ? (
              <div
                className={`flex gap-2.5 items-start rounded-[10px] px-3.5 py-3 text-[12.5px] leading-[1.5] mb-3.5 ${STATUS.goodBg} ${STATUS.goodInk}`}
              >
                <FaCheckCircle size={13} className="shrink-0 mt-0.5" />
                <span>
                  Aman: semua {info.item.toLocaleString('id-ID')} Item sudah punya urusan/subseksi
                  {jumlahUbahan > 0 && ' (setelah perubahan ini disimpan)'}.
                </span>
              </div>
            ) : (
              <div className={`${ADMIN.warnBanner} flex-wrap items-center`}>
                <FaExclamationTriangle size={12} className="shrink-0" />
                <span className="flex-1 min-w-[220px]">
                  <b>
                    {info.itemBelum.toLocaleString('id-ID')} dari{' '}
                    {info.item.toLocaleString('id-ID')} Item belum punya urusan/subseksi
                  </b>{' '}
                  ({rupiah(info.totalPagu - info.teralokasi)}). Pagunya masuk "Belum dialokasikan"
                  di Ringkasan Pagu, dan LPJ supplier di Item itu harus dipilih bagiannya manual
                  saat verifikasi.
                  {terbuka && jumlahLama > 0 && (
                    <> Ada {jumlahLama} pasangan KRO dari Atur KRO sebelumnya yang bisa dimuat.</>
                  )}
                </span>
                <span className="flex flex-wrap gap-2">
                  {terbuka && jumlahLama > 0 && (
                    <button
                      type="button"
                      className={`${ADMIN.btnGhost} flex-none px-4`}
                      onClick={() => salinDari(lama.kroUnit, 'Atur KRO')}
                    >
                      Muat pasangan KRO
                    </button>
                  )}
                  <button
                    type="button"
                    aria-pressed={hanyaBelum}
                    className={`${ADMIN.btnGhost} flex-none px-4`}
                    onClick={() => setHanyaBelum((v) => !v)}
                  >
                    {hanyaBelum ? 'Tampilkan semua' : 'Tampilkan yang belum'}
                  </button>
                </span>
              </div>
            ))}

          <div className="flex flex-wrap items-center gap-2.5 mb-3">
            <label className={`${ADMIN.search} max-w-[360px]`}>
              <FaSearch size={12} className="shrink-0" />
              <input
                type="search"
                className={ADMIN.searchInput}
                placeholder="Cari kode atau uraian MAK"
                value={cari}
                onChange={(e) => setCari(e.target.value)}
              />
            </label>
            {!q && !saringBelum && (
              <label className="flex items-center gap-2 shrink-0">
                <span className={`text-[12px] font-semibold whitespace-nowrap ${T.inkMuted}`}>
                  Tampilkan sampai
                </span>
                <select
                  className={`${ADMIN.control} h-9 cursor-pointer`}
                  value={sampai}
                  onChange={(e) => tampilkanSampai(e.target.value)}
                  aria-label="Tampilkan sampai tingkat"
                >
                  {TINGKAT.slice(0, -1).map((t) => (
                    <option key={t} value={t}>
                      {LABEL_TINGKAT[t]}
                    </option>
                  ))}
                  <option value="">Semua (Item)</option>
                </select>
              </label>
            )}
            {terbuka && !jumlahSetelan && !jumlahUbahan && Object.keys(lalu.alokasi).length > 0 && (
              <button
                type="button"
                className={`inline-flex items-center gap-[7px] px-[13px] py-2 rounded-[9px] text-[12.5px] font-bold border cursor-pointer hover:brightness-95 ${GOLD.tintBg} ${GOLD.strongText} ${GOLD.strongBorder}`}
                onClick={() => salinDari(lalu.alokasi, String(tahun - 1))}
              >
                <FaCopy size={11} />
                Salin alokasi {tahun - 1}
              </button>
            )}
            <span className={`text-[12.5px] ${T.inkMuted}`}>
              {rupiah(info.teralokasi)} dari {rupiah(info.totalPagu)} sudah dialokasikan (
              {persenAlokasi.toLocaleString('id-ID', { maximumFractionDigits: 1 })}%)
            </span>
          </div>

          <div className={`border rounded-[14px] overflow-hidden ${T.border}`}>
            <div
              ref={gulirRef}
              className="max-h-[70dvh] lg:max-h-[max(394px,calc(100dvh-260px))] overflow-y-auto"
            >
              <div
                ref={kepalaRef}
                className={`sticky top-0 z-10 hidden sm:grid gap-4 px-3 py-2.5 text-[11px] font-bold uppercase tracking-[.05em] border-b ${GRID} ${T.border} ${T.surface2} ${T.inkMuted}`}
              >
                <span className="pl-[26px]">Bagian MAK</span>
                <span className="text-right">Pagu</span>
                <span>Urusan / Subseksi</span>
              </div>
              {daftarBaris.length === 0 ? (
                <p className={ADMIN.emptyRow}>
                  {saringBelum && !q
                    ? 'Semua Item sudah punya urusan/subseksi.'
                    : 'Tidak ada bagian MAK yang cocok.'}
                </p>
              ) : (
                <>
                  {atas[mulai] > 0 && (
                    <svg aria-hidden="true" width="1" height={atas[mulai]} className="block" />
                  )}
                  {daftarBaris.slice(mulai, akhir).map(baris)}
                  {atas[daftarBaris.length] - atas[akhir] > 0 && (
                    <svg
                      aria-hidden="true"
                      width="1"
                      height={atas[daftarBaris.length] - atas[akhir]}
                      className="block"
                    />
                  )}
                </>
              )}
            </div>
          </div>

          {diLuarVersi > 0 && (
            <p className={`${ADMIN.hint} mt-3`}>
              {diLuarVersi} setelan lain untuk bagian MAK yang tidak ada di {versi.nama} tetap
              disimpan.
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
