import React, { useEffect, useRef, useState } from 'react';
import {
  FaBolt,
  FaCheck,
  FaCircleNotch,
  FaExternalLinkAlt,
  FaFilePdf,
  FaMagic,
  FaTrashAlt,
  FaRegEye,
  FaRegFileAlt,
  FaChevronLeft,
  FaChevronRight,
} from 'react-icons/fa';
import { ambilBlob, bukaBerkas, formatUkuran, pesanGagalUnggah } from '@/utils/berkasStorage';
import { bacaNomorSurat } from '../../utils/bacaNomorSurat';
import { useGulirBersambung } from '../../hooks/useGulirBersambung';
import { tanggalIso } from '@/utils/nilai';
import { PEJABAT_KATEGORI } from '../../data/masterLpj';
import {
  ATURAN_UNGGAHAN,
  cekBerkasDipilih,
  hapusScanTte,
  pesanUnggah,
  simpanScanTte,
} from '../../services/unggahan';
import Field from '../../ui/Field';
import { PratinjauBerkas } from '../../components/LampiranViewer';
import BannerEditFase from '../../components/BannerEditFase';
import { BTN, FORM, NAVY, STATUS, T } from '@/utils/uiTokens';
import { ANIM } from '@/utils/animasi';
import ProgressBar from '../../ui/ProgressBar';

/**
 * Fase 2 (awal) — TTE Srikandi: unggah scan Surat Perintah ber-TTE, lalu isi nomor & tanggal
 * surat resmi (semuanya wajib), lalu "Lanjut Buat SPD": bagian TTE dikunci, form SPD terbuka dan
 * nomor SPD mengikuti nomor SP. Scan langsung tersimpan begitu terunggah (unggahan.js).
 */
export default function StepTTE({ ctx }) {
  const {
    pack,
    pf,
    setPf,
    errors,
    setErrors,
    tandaiGalat,
    persist,
    goStep,
    backToDetail,
    showToast,
    user,
    dok,
  } = ctx;
  const tte = pf.tte;
  const sp = pf.sp;
  const scan = pack.tte?.scan || null; // berkas unggahan selalu dari berkas live
  const nomor = tte.nomorSurat || '';
  const [uploading, setUploading] = useState(false);
  const [persen, setPersen] = useState(0); // progres unggah scan (0–100)
  // Tanggal surat resmi bawaan hari ini (bisa disesuaikan dengan tanggal di Srikandi)
  const tanggal = tte.tanggalSurat || tanggalIso();

  const pejabatLabel = sp.pejabat
    ? `${sp.pejabat.nama} (${PEJABAT_KATEGORI.find((k) => k.id === sp.pejabat.kategori)?.label || 'Pejabat'})`
    : '—';

  const setTte = (patch) => setPf((prev) => ({ ...prev, tte: { ...prev.tte, ...patch } }));

  // Deteksi nomor surat dari berkas: { status: 'baca'|'isi'|'saran'|'draft'|'gagal', nomor, ocr }
  const [deteksi, setDeteksi] = useState(null);
  const nomorRef = useRef(nomor); // nomor terkini untuk hasil deteksi yang datang belakangan
  const otomatisRef = useRef(''); // nomor terakhir yang diisi otomatis (boleh ditimpa lagi)
  const urutDeteksi = useRef(0); // abaikan hasil deteksi lama bila berkas sudah diganti
  useEffect(() => {
    nomorRef.current = nomor;
  }, [nomor]);
  useEffect(() => () => void (urutDeteksi.current += 1), []);

  /** Baca nomor dari berkas; isi kolom bila kosong/terisi otomatis, selain itu tawarkan saran. */
  async function deteksiNomor(blob) {
    const ke = ++urutDeteksi.current;
    const ocr = blob.type !== 'application/pdf';
    setDeteksi({ status: 'baca', ocr });
    let hasil;
    try {
      hasil = await bacaNomorSurat(blob);
    } catch {
      hasil = { nomor: null, draft: false };
    }
    if (ke !== urutDeteksi.current) return;
    if (!hasil.nomor) {
      setDeteksi({ status: hasil.draft ? 'draft' : 'gagal', ocr });
      return;
    }
    const sekarang = nomorRef.current.trim();
    if (!sekarang || sekarang === otomatisRef.current || sekarang === hasil.nomor) {
      otomatisRef.current = hasil.nomor;
      setTte({ nomorSurat: hasil.nomor });
      setErrors((e) => ({ ...e, nomorSurat: undefined }));
      setDeteksi({ status: 'isi', nomor: hasil.nomor, ocr });
    } else {
      setDeteksi({ status: 'saran', nomor: hasil.nomor, ocr });
    }
  }

  function pakaiSaran() {
    otomatisRef.current = deteksi.nomor;
    setTte({ nomorSurat: deteksi.nomor });
    setErrors((e) => ({ ...e, nomorSurat: undefined }));
    setDeteksi({ ...deteksi, status: 'isi' });
  }

  /** Baca ulang nomor dari scan yang sudah tersimpan (mis. diunggah sebelum fitur ini ada). */
  async function deteksiDariScan() {
    try {
      const blob = await ambilBlob(scan.path);
      await deteksiNomor(new Blob([blob], { type: scan.tipe || blob.type }));
    } catch (err) {
      setDeteksi(null);
      showToast(pesanGagalUnggah(err, 'Scan gagal dibuka untuk dibaca.'), 'error');
    }
  }

  /** Unggah satu PDF. Hanya bila belum ada berkas: mengganti = hapus dulu, lalu unggah ulang. */
  async function handleFile(files) {
    const daftar = Array.from(files || []);
    if (!daftar.length || uploading || scan) return;
    const file = daftar[0];
    const galat =
      daftar.length > 1
        ? 'Pilih satu berkas saja.'
        : file.type !== 'application/pdf'
          ? 'Hanya berkas PDF yang bisa diunggah.'
          : cekBerkasDipilih('tte', file);
    if (galat) {
      setErrors((e) => ({ ...e, scan: galat }));
      return;
    }
    deteksiNomor(file); // berjalan bersamaan dengan unggah, dari berkas lokal
    setErrors((e) => ({ ...e, scan: undefined }));
    setPersen(0);
    setUploading(true);
    try {
      await simpanScanTte(pack, file, user.uid, { onProgress: setPersen });
      showToast('Surat Perintah ber-TTE terunggah.');
    } catch (err) {
      setErrors((e) => ({ ...e, scan: pesanUnggah(err) }));
    } finally {
      setUploading(false);
    }
  }

  /** Hapus berkas yang terunggah agar bisa diganti; nomor yang terisi otomatis ikut dikosongkan. */
  async function hapusScan() {
    try {
      await hapusScanTte(pack, user.uid);
      urutDeteksi.current += 1; // abaikan deteksi yang masih berjalan untuk berkas ini
      setDeteksi(null);
      if (otomatisRef.current && nomorRef.current.trim() === otomatisRef.current) {
        setTte({ nomorSurat: '' });
      }
      otomatisRef.current = '';
      showToast('Berkas dihapus. Silakan unggah ulang.');
      return true;
    } catch (err) {
      showToast(pesanUnggah(err), 'error');
      return false;
    }
  }

  /** "Lanjut Buat SPD": scan, nomor, dan tanggal wajib; lalu TTE dikunci dan form SPD terbuka. */
  async function handleSubmit() {
    if (uploading) return;
    const e = {};
    if (!scan) e.scan = 'Unggah scan Surat Perintah ber-TTE';
    if (!nomor.trim()) e.nomorSurat = 'Wajib diisi';
    if (!tanggal) e.tanggalSurat = 'Wajib diisi';
    if (tandaiGalat(e)) return;
    const nomorResmi = nomor.trim();
    if (ctx.sudahSelesai('tte')) {
      // Edit TTE yang sudah selesai: nomor SPD yang mengikuti nomor SP lama ikut berganti
      const nomorLama = pack.tte?.nomorSurat || '';
      await ctx.simpanPerubahan(
        (prev) => ({
          ...prev,
          tte: { ...prev.tte, nomorSurat: nomorResmi, tanggalSurat: tanggal },
          spd: prev.spd.nomorSpd === nomorLama ? { ...prev.spd, nomorSpd: nomorResmi } : prev.spd,
        }),
        'Perubahan SP ber-TTE tersimpan.',
      );
      return;
    }
    const ok = await persist(
      (prev) => ({
        ...prev,
        tte: { ...prev.tte, nomorSurat: nomorResmi, tanggalSurat: tanggal },
        // Nomor SPD mengikuti nomor SP; tersimpan begitu bagian SPD terbuka (setelah TTE terkunci)
        spd: { ...prev.spd, nomorSpd: prev.spd.nomorSpd || nomorResmi },
      }),
      { quiet: true, kunci: 'tte' },
    );
    if (ok) {
      showToast('Surat Perintah ditandai selesai.');
      goStep('spd');
    }
  }

  const lihatScan = () =>
    bukaBerkas(scan).catch((err) =>
      showToast(pesanGagalUnggah(err, 'Berkas gagal dibuka.'), 'error'),
    );

  return (
    <>
      {ctx.sudahSelesai('tte') && (
        <BannerEditFase
          label="SP ber-TTE & nomor surat"
          catatan="Nomor surat di register Nomor Surat (Riwayat Surat) ikut diperbarui."
        />
      )}
      <div className={`rounded-xl border p-[22px] mb-3.5 ${STATUS.warnBg} ${STATUS.warnBorder}`}>
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 shrink-0 rounded-[10px] bg-[rgba(237,161,0,.2)] flex items-center justify-center text-[#A97C24] dark:text-[#F0B93E]">
            <FaBolt size={18} />
          </div>
          <div className={STATUS.warnInk}>
            <div className="font-bold text-sm mb-1">
              Upload Scan &amp; Nomor Surat (TTE Srikandi)
            </div>
            <div className="text-[13px] leading-relaxed">
              Draft Surat Perintah telah dibuat. Langkah selanjutnya:
            </div>
            <ol className="mt-2 pl-[18px] text-[12.5px] leading-[1.8] list-decimal">
              <li>
                Proses TTE (tanda tangan elektronik) di Aplikasi Srikandi oleh pejabat{' '}
                <strong>{pejabatLabel}</strong>
              </li>
              <li>Upload hasil scan Surat Perintah yang sudah ber-TTE</li>
              <li>
                Periksa nomor surat resmi (terbaca otomatis dari berkas) dan isi tanggalnya di bawah
                ini
              </li>
            </ol>
          </div>
        </div>
      </div>

      <div className={FORM.card}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-8 h-8 shrink-0 rounded-lg flex items-center justify-center text-white ${NAVY.bg}`}
            >
              <FaRegFileAlt size={14} />
            </div>
            <div>
              <div className={`text-[13.5px] font-semibold ${T.ink}`}>Surat Perintah</div>
              <div className={`text-[11.5px] mt-px ${T.inkMuted}`}>
                Sudah selesai — ubah lewat langkah Surat Perintah
              </div>
            </div>
          </div>
          <button
            type="button"
            className={BTN.sm}
            onClick={() => dok.lihat({ key: 'sp', label: 'Surat Perintah' })}
          >
            <FaRegEye size={12} /> Lihat
          </button>
        </div>
      </div>

      <div className={FORM.card}>
        <h3 className={`${FORM.cardTitle} mb-1`}>Upload Scan &amp; Nomor Surat dari TTE</h3>
        <p className={`text-xs mb-4 ${T.ink2}`}>
          Unggah satu berkas PDF Surat Perintah ber-TTE (maks.{' '}
          {formatUkuran(ATURAN_UNGGAHAN.tte.maksByte)}), lalu periksa nomor & tanggal surat resmi
        </p>
        <Field
          label="File Surat Perintah ber-TTE (PDF)"
          htmlFor="scan-sp"
          required
          err={errors.scan}
        >
          <KotakScan
            scan={scan}
            uploading={uploading}
            persen={persen}
            onPilih={handleFile}
            onBuka={lihatScan}
            onHapus={hapusScan}
          />
        </Field>
        <Field label="Nomor Surat Resmi" htmlFor="nomor-tte" required err={errors.nomorSurat}>
          <input
            id="nomor-tte"
            value={nomor}
            placeholder="Contoh: W26.IMI.2.GR.02.01-140"
            onChange={(e) => {
              setTte({ nomorSurat: e.target.value });
              setErrors({ ...errors, nomorSurat: undefined });
              if (deteksi?.status === 'isi') setDeteksi(null);
            }}
            className={`${FORM.input} ${errors.nomorSurat ? FORM.borderErr : FORM.borderOk}`}
          />
          <InfoDeteksi
            deteksi={deteksi}
            onPakai={pakaiSaran}
            onBacaScan={scan && !uploading && !nomor.trim() ? deteksiDariScan : null}
          />
        </Field>
        <Field
          label="Tanggal Surat Resmi"
          htmlFor="tanggal-tte"
          required
          hint="Sesuai tanggal surat di Srikandi"
          err={errors.tanggalSurat}
        >
          <input
            id="tanggal-tte"
            type="date"
            value={tanggal}
            onChange={(e) => {
              setTte({ tanggalSurat: e.target.value });
              setErrors({ ...errors, tanggalSurat: undefined });
            }}
            className={`${FORM.input} ${errors.tanggalSurat ? FORM.borderErr : FORM.borderOk}`}
          />
        </Field>
      </div>

      <div className="flex flex-wrap justify-end items-center gap-2 pb-6">
        <button type="button" className={BTN.ghost} onClick={backToDetail}>
          <FaChevronLeft size={12} /> Simpan &amp; Kembali ke Detail LPJ
        </button>
        <button
          type="button"
          className={BTN.primaryDark}
          disabled={uploading}
          onClick={handleSubmit}
        >
          {ctx.sudahSelesai('tte') ? (
            <>
              <FaCheck size={12} /> Simpan Perubahan
            </>
          ) : (
            <>
              Lanjut Buat SPD <FaChevronRight size={12} />
            </>
          )}
        </button>
      </div>
    </>
  );
}

/**
 * Unggah + pratinjau dalam satu kotak, satu berkas PDF saja.
 * Kosong → area pilih/seret PDF; mengunggah → progres; ada berkas → nama + Buka/Hapus di atas
 * pratinjau. Tidak ada "ganti": berkas harus dihapus dulu (dengan konfirmasi) lalu unggah ulang.
 */
function KotakScan({ scan, uploading, persen, onPilih, onBuka, onHapus }) {
  const [seret, setSeret] = useState(false);
  const [tanyaHapus, setTanyaHapus] = useState(false);
  const [menghapus, setMenghapus] = useState(false);
  const bingkai = `rounded-xl border overflow-hidden ${T.border} ${T.surface2}`;

  async function hapus() {
    setMenghapus(true);
    const ok = await onHapus();
    setMenghapus(false);
    if (ok) setTanyaHapus(false);
  }

  if (uploading) {
    return (
      <div className={`${bingkai} px-4 py-6 ${ANIM.muncul}`}>
        <div className={`flex items-center justify-between gap-2 mb-2 text-[12.5px] ${T.inkMuted}`}>
          <span className="flex items-center gap-1.5">
            <FaCircleNotch className="animate-spin" size={12} />
            {persen < 100 ? 'Mengunggah PDF…' : 'Menyimpan…'}
          </span>
          <span className="font-semibold tabular-nums">{Math.round(persen)}%</span>
        </div>
        <ProgressBar
          value={persen}
          className="h-1.5 w-full rounded-full bg-[#E0E5EC] dark:bg-[#233450] [&::-webkit-progress-bar]:bg-[#E0E5EC] dark:[&::-webkit-progress-bar]:bg-[#233450] [&::-webkit-progress-value]:rounded-full [&::-moz-progress-bar]:rounded-full [&::-webkit-progress-value]:bg-[#2A78D6] [&::-moz-progress-bar]:bg-[#2A78D6] dark:[&::-webkit-progress-value]:bg-[#7DB6F3] dark:[&::-moz-progress-bar]:bg-[#7DB6F3]"
        />
      </div>
    );
  }

  if (!scan) {
    return (
      <label
        htmlFor="scan-sp"
        onDragOver={(e) => {
          e.preventDefault();
          setSeret(true);
        }}
        onDragLeave={() => setSeret(false)}
        onDrop={(e) => {
          e.preventDefault();
          setSeret(false);
          onPilih(e.dataTransfer.files);
        }}
        className={`flex flex-col items-center justify-center gap-2 px-4 py-9 text-center rounded-xl border-2 border-dashed cursor-pointer transition-colors duration-200 ease-out ${
          seret
            ? `${STATUS.doneBorder} ${STATUS.doneBg}`
            : `${T.border} ${T.surface2} hover:border-[#2A78D6] dark:hover:border-[#7DB6F3]`
        } ${ANIM.muncul}`}
      >
        <input
          id="scan-sp"
          type="file"
          accept="application/pdf"
          className="sr-only"
          onChange={(e) => {
            onPilih(e.target.files);
            e.target.value = '';
          }}
        />
        <span
          className={`w-11 h-11 rounded-full flex items-center justify-center ${STATUS.critBg} ${STATUS.critInk}`}
        >
          <FaFilePdf size={20} />
        </span>
        <span className={`text-[13px] font-semibold ${T.ink}`}>
          Pilih PDF Surat Perintah ber-TTE
        </span>
        <span className={`text-[11.5px] ${T.inkMuted}`}>
          atau seret berkasnya ke sini · hanya PDF, 1 berkas
        </span>
      </label>
    );
  }

  return (
    <div key={scan.path} className={`${bingkai} ${ANIM.muncul}`}>
      <div
        className={`flex flex-wrap items-center gap-2.5 px-3 py-2.5 border-b ${T.border} ${T.surface}`}
      >
        <span
          className={`w-8 h-8 shrink-0 rounded-lg flex items-center justify-center ${STATUS.critBg} ${STATUS.critInk}`}
        >
          <FaFilePdf size={15} />
        </span>
        <div className="min-w-0 flex-1">
          <div className={`text-[12.5px] font-semibold truncate ${T.ink}`} title={scan.nama}>
            {scan.nama}
          </div>
          <div className={`text-[11px] ${T.inkMuted}`}>
            {scan.ukuran ? `${formatUkuran(scan.ukuran)} · ` : ''}tersimpan
          </div>
        </div>
        {tanyaHapus ? (
          <div className={`flex flex-wrap items-center gap-2 ${ANIM.muncul}`}>
            <span className={`text-[12px] font-semibold ${STATUS.critInk}`}>Hapus berkas ini?</span>
            <button
              type="button"
              className={BTN.xs}
              disabled={menghapus}
              onClick={() => setTanyaHapus(false)}
            >
              Batal
            </button>
            <button type="button" className={BTN.danger} disabled={menghapus} onClick={hapus}>
              {menghapus ? (
                <FaCircleNotch size={11} className="animate-spin" />
              ) : (
                <FaTrashAlt size={11} />
              )}
              {menghapus ? 'Menghapus…' : 'Ya, Hapus'}
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <button type="button" className={BTN.xs} onClick={onBuka}>
              <FaExternalLinkAlt size={10} /> Buka
            </button>
            <button
              type="button"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11.5px] font-medium hover:brightness-95${STATUS.critBorder} ${STATUS.critBg} ${STATUS.critInk} ${ANIM.tekan}`}
              onClick={() => setTanyaHapus(true)}
            >
              <FaTrashAlt size={10} /> Hapus
            </button>
          </div>
        )}
      </div>
      <KotakPratinjau file={scan} />
    </div>
  );
}

/**
 * Pratinjau PDF bergulir sendiri (tinggi tetap). Kursor di sini → dokumen yang digulir; setelah
 * mentok, gulir diteruskan ke halaman dengan kecepatan yang sama (tanpa lompatan).
 */
function KotakPratinjau({ file }) {
  const ref = useGulirBersambung();
  return (
    <div ref={ref} className="max-h-[560px] overflow-y-auto overscroll-contain p-3">
      <PratinjauBerkas file={file} />
    </div>
  );
}

/** Keterangan hasil deteksi nomor surat dari berkas, di bawah kolom Nomor Surat Resmi. */
function InfoDeteksi({ deteksi, onPakai, onBacaScan }) {
  const kelas = `mt-1.5 text-[11.5px] leading-relaxed ${ANIM.muncul}`;
  const tombolTeks = 'underline font-semibold inline-flex items-center gap-1';
  if (!deteksi) {
    if (!onBacaScan) return null;
    return (
      <p className={`${kelas} ${T.inkMuted}`}>
        <button type="button" onClick={onBacaScan} className={tombolTeks}>
          <FaMagic size={10} /> Baca nomor dari scan
        </button>
      </p>
    );
  }
  switch (deteksi.status) {
    case 'baca':
      return (
        <p key="baca" className={`${kelas} flex items-center gap-1.5 ${T.inkMuted}`}>
          <FaCircleNotch className="animate-spin" size={11} />
          Membaca nomor surat dari berkas…
          {deteksi.ocr && ' (pembacaan gambar pertama kali bisa memakan waktu ±30 detik)'}
        </p>
      );
    case 'isi':
      return (
        <p key="isi" className={`${kelas} flex items-center gap-1.5 ${STATUS.doneInk}`}>
          <FaMagic size={10} className="shrink-0" />
          Terisi otomatis dari berkas{deteksi.ocr ? ' (hasil baca gambar)' : ''}. Periksa kembali
          sebelum lanjut.
        </p>
      );
    case 'saran':
      return (
        <p key="saran" className={`${kelas} ${STATUS.warnInk}`}>
          Nomor di berkas: <strong className="break-all">{deteksi.nomor}</strong>{' '}
          <button type="button" onClick={onPakai} className={tombolTeks}>
            Pakai nomor ini
          </button>
        </p>
      );
    case 'draft':
      return (
        <p key="draft" className={`${kelas} ${STATUS.warnInk}`}>
          Berkas masih memuat kode isian {'${nomor_naskah}'}: pastikan yang diunggah Surat Perintah
          yang sudah di-TTE di Srikandi.
        </p>
      );
    default:
      return (
        <p key="gagal" className={`${kelas} ${T.inkMuted}`}>
          Nomor tidak terbaca otomatis dari berkas. Silakan ketik manual.
        </p>
      );
  }
}
