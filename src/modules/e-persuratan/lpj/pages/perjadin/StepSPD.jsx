import React from 'react';
import { FaCheck, FaChevronLeft } from 'react-icons/fa';
import { opsiSeksiDengan, useUnitKerja } from '@/context/useUnitKerja';
import { ALAT_ANGKUT } from '../../data/masterLpj';
import MakDropdowns from '../../components/MakDropdowns';
import PegawaiCards from '../../components/PegawaiCards';
import Field from '../../ui/Field';
import BannerEditFase from '../../components/BannerEditFase';
import { BTN, FORM, STATUS, T } from '@/utils/uiTokens';

function validateSpd(spd) {
  const e = {};
  if (!String(spd.nomorSpd || '').trim()) e.nomorSpd = 'Wajib diisi';
  if (!spd.tanggal) e.tanggal = 'Wajib diisi';
  if (!spd.seksi) e.seksi = 'Wajib dipilih';
  if (!spd.tujuan.trim()) e.tujuan = 'Wajib diisi';
  if (!spd.berangkat) e.berangkat = 'Wajib diisi';
  if (!spd.kembali) e.kembali = 'Wajib diisi';
  else if (spd.berangkat && spd.kembali < spd.berangkat)
    e.kembali = 'Tidak boleh sebelum tanggal berangkat';
  if (!spd.mak?.akunNodeId) e.mak = 'Pilih sampai level Akun';
  return e;
}

/** Fase 2 — Surat Perjalanan Dinas (satu form untuk semua pelaksana). */
export default function StepSPD({ ctx }) {
  const { pilihanSeksi } = useUnitKerja();
  const {
    pf,
    setPf,
    errors,
    tandaiGalat,
    persist,
    goStep,
    askConfirm,
    closeConfirm,
    showToast,
    mak,
  } = ctx;
  // Pilihan MAK mengikuti versi yang berlaku di tanggal Surat Perintah (lihat useMakForm)
  const spd = { ...pf.spd, mak: mak.mak };
  const denganMak = (prev) => ({ ...prev, spd: { ...prev.spd, mak: mak.mak } });
  const setSpd = (patch) => setPf((prev) => ({ ...prev, spd: { ...prev.spd, ...patch } }));
  const border = (key) => (errors[key] ? FORM.borderErr : FORM.borderOk);

  const sudahSelesai = ctx.sudahSelesai('spd');

  function handleSelesai() {
    const e = validateSpd(spd);
    if (tandaiGalat(e)) return;
    if (sudahSelesai) {
      ctx.simpanPerubahan(denganMak(ctx.pfRef.current), 'Perubahan SPD tersimpan.');
      return;
    }
    askConfirm({
      label: 'SPD (Surat Perjalanan Dinas)',
      onYes: async () => {
        const ok = await persist(denganMak(ctx.pfRef.current), { quiet: true, kunci: 'spd' });
        closeConfirm();
        if (ok) {
          showToast('SPD ditandai selesai.');
          goStep('cetak-spd');
        }
      },
      onNo: async () => {
        await persist(ctx.pfRef.current, { quiet: true });
        closeConfirm();
        ctx.keDetail();
      },
    });
  }

  return (
    <>
      {sudahSelesai && (
        <BannerEditFase
          label="SPD"
          catatan={
            ctx.sudahSelesai('lpj')
              ? 'Mengganti Akun MAK di sini ikut mengubah realisasi MAK bila item transaksi LPJ masih di bawah Akun itu; sesuaikan juga item transaksi di langkah LPJ & SPBy.'
              : ''
          }
        />
      )}
      <div
        className={`flex items-center gap-2 px-3.5 py-2.5 mb-3.5 rounded-[10px] border text-[13px] ${STATUS.doneBg} ${STATUS.doneBorder} ${STATUS.doneInk}`}
      >
        <FaCheck size={12} className="shrink-0" />
        <span>
          Nomor Surat <strong>{ctx.pack.tte?.nomorSurat}</strong> otomatis mengikuti Surat Perintah
          yang sudah selesai
        </span>
      </div>

      <div className={FORM.card}>
        <h3 className={`${FORM.cardTitle} mb-4`}>Surat Perjalanan Dinas (SPD)</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4">
          <Field label="Lembar Ke" htmlFor="spd-lembar">
            <input
              id="spd-lembar"
              type="number"
              min={1}
              value={spd.lembarKe}
              onChange={(e) => setSpd({ lembarKe: e.target.value })}
              className={`${FORM.input} ${FORM.borderOk}`}
            />
          </Field>
          <Field
            label="Nomor SPD"
            required
            hint="Otomatis mengikuti nomor Surat Perintah"
            err={errors.nomorSpd}
          >
            <div
              className={`flex items-center gap-2 h-[38px] px-3 rounded-lg border ${STATUS.doneBg} ${STATUS.doneBorder}`}
            >
              <FaCheck size={12} className={STATUS.doneInk} />
              <span
                className={`flex-1 min-w-0 truncate text-[13.5px] font-semibold ${STATUS.doneInk}`}
              >
                {spd.nomorSpd || '—'}
              </span>
              <span
                className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-[10px] whitespace-nowrap ${STATUS.doneBg} ${STATUS.doneInk}`}
              >
                Otomatis
              </span>
            </div>
          </Field>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4">
          <Field label="Tanggal SPD" htmlFor="spd-tanggal" required err={errors.tanggal}>
            <input
              id="spd-tanggal"
              type="date"
              value={spd.tanggal}
              onChange={(e) => setSpd({ tanggal: e.target.value })}
              className={`${FORM.input} ${border('tanggal')}`}
            />
          </Field>
          <Field label="Seksi / Bagian" htmlFor="spd-seksi" required err={errors.seksi}>
            <select
              id="spd-seksi"
              value={spd.seksi}
              onChange={(e) => setSpd({ seksi: e.target.value })}
              className={`${FORM.select} ${border('seksi')}`}
            >
              <option value="">— Pilih Seksi —</option>
              {opsiSeksiDengan(pilihanSeksi, spd.seksi).map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </div>

      <div className={FORM.card}>
        <h3 className={`${FORM.cardTitle} mb-1`}>Pelaksana</h3>
        <p className={`text-xs mb-3 ${T.ink2}`}>Data otomatis dari Surat Perintah · read-only</p>
        <PegawaiCards list={pf.sp.kepada} />
      </div>

      <div className={FORM.card}>
        <h3 className={`${FORM.cardTitle} mb-4`}>Detail Perjalanan</h3>
        <Field label="Maksud" htmlFor="spd-maksud">
          <textarea
            id="spd-maksud"
            value={spd.maksud}
            placeholder="Koordinasi teknis keimigrasian ke..."
            onChange={(e) => setSpd({ maksud: e.target.value })}
            className={`${FORM.textarea} ${FORM.borderOk}`}
          />
        </Field>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4">
          <Field label="Alat Angkut" htmlFor="spd-alat">
            <select
              id="spd-alat"
              value={spd.alatAngkut}
              onChange={(e) => setSpd({ alatAngkut: e.target.value })}
              className={`${FORM.select} ${FORM.borderOk}`}
            >
              <option value="">— Pilih —</option>
              {ALAT_ANGKUT.map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
          </Field>
          <Field label="Tujuan" htmlFor="spd-tujuan" required err={errors.tujuan}>
            <input
              id="spd-tujuan"
              value={spd.tujuan}
              placeholder="Jakarta"
              onChange={(e) => setSpd({ tujuan: e.target.value })}
              className={`${FORM.input} ${border('tujuan')}`}
            />
          </Field>
          <Field label="Tanggal Berangkat" htmlFor="spd-berangkat" required err={errors.berangkat}>
            <input
              id="spd-berangkat"
              type="date"
              value={spd.berangkat}
              onChange={(e) => setSpd({ berangkat: e.target.value })}
              className={`${FORM.input} ${border('berangkat')}`}
            />
          </Field>
          <Field label="Tanggal Kembali" htmlFor="spd-kembali" required err={errors.kembali}>
            <input
              id="spd-kembali"
              type="date"
              min={spd.berangkat || undefined}
              value={spd.kembali}
              onChange={(e) => setSpd({ kembali: e.target.value })}
              className={`${FORM.input} ${border('kembali')}`}
            />
          </Field>
        </div>
      </div>

      <div className={FORM.card}>
        <h3 className={`${FORM.cardTitle} mb-1`}>Kode Program / MAK</h3>
        <p className={`text-xs mb-4 ${T.ink2}`}>
          Pilih bertahap — setiap pilihan menyesuaikan opsi berikutnya
        </p>
        <MakDropdowns
          data={mak}
          bertahap
          onChange={(m) =>
            setPf((prev) => ({
              ...prev,
              spd: { ...prev.spd, mak: { ...spd.mak, ...m } },
              // Item transaksi ikut dipindahkan ke versi ini selagi Akun asalnya masih diketahui
              lpj: { ...prev.lpj, transaksi: mak.transaksi },
            }))
          }
        />
        {errors.mak && (
          <p data-galat className={FORM.err}>
            {errors.mak}
          </p>
        )}
      </div>

      <div className="flex flex-wrap justify-end items-center gap-2 pb-6">
        {/* Isian sudah tersimpan otomatis; tombol ini menyimpan sisa perubahan lalu kembali */}
        <button type="button" className={BTN.ghost} onClick={ctx.backToDetail}>
          <FaChevronLeft size={12} /> Simpan &amp; Kembali ke Detail LPJ
        </button>
        <button type="button" className={BTN.primaryDark} onClick={handleSelesai}>
          <FaCheck size={12} /> {sudahSelesai ? 'Simpan Perubahan' : 'Selesai'}
        </button>
      </div>
    </>
  );
}
