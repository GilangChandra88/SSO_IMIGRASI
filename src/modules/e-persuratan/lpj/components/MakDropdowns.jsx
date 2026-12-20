import React, { useRef } from 'react';
import { FaCircleNotch } from 'react-icons/fa';
import {
  LABEL_TINGKAT,
  TINGKAT_PILIHAN,
  labelNode,
  makDariAkun,
  pilihanTingkat,
} from '../../makPohon';
import { gulirDanSorot, gulirKe, tungguElemen } from '../../gulirPintar';
import { ANIM } from '@/utils/animasi';
import { FONT, FORM, STATUS, T } from '@/utils/uiTokens';
import CatatanVersiMak from './CatatanVersiMak';

/**
 * Dropdown MAK bertingkat (Program → … → Akun) dari versi MAK yang berlaku (`data` = hasil
 * useMakForm; versinya otomatis menurut tanggal surat, bukan dipilih di sini). Tiap tingkat terkunci sampai tingkat sebelumnya dipilih; dengan `bertahap`, tingkat yang belum bisa
 * dipilih disembunyikan (baru muncul setelah tingkat sebelumnya diisi). Node nonaktif tidak tampil.
 * Nilai (`Mak`, skema §3): { kode, akunNodeId, tahunNodeId, pilihan: { <tingkat>: nodeId } }.
 */
export default function MakDropdowns({ data, onChange, bertahap = false }) {
  const { nodes, byId, memuat, versi, mak } = data;
  const akarRef = useRef(null);
  // Pilihan yang belum sampai Akun bisa berasal dari versi sebelumnya: yang tidak dikenal dilewati
  const pilihan = Object.fromEntries(
    Object.entries(mak?.pilihan || {}).filter(([, nodeId]) => byId[nodeId]),
  );

  if (memuat) {
    return (
      <p className={`flex items-center gap-2 text-[13px] ${T.inkMuted}`}>
        <FaCircleNotch size={13} className="animate-spin" /> Memuat data MAK…
      </p>
    );
  }
  if (!versi) return <CatatanVersiMak data={data} />;

  function handleChange(levelIndex, nodeId) {
    const node = byId[nodeId];
    if (node?.tingkat === 'akun') {
      onChange(makDariAkun(byId, nodeId));
      lanjutKe('[data-kode-mak]', true);
      return;
    }
    const next = {};
    TINGKAT_PILIHAN.forEach((t, i) => {
      if (i < levelIndex && pilihan[t]) next[t] = pilihan[t];
    });
    if (nodeId) next[TINGKAT_PILIHAN[levelIndex]] = nodeId;
    onChange({ pilihan: next, akunNodeId: '', kode: '', tahunNodeId: '' });
    if (nodeId && TINGKAT_PILIHAN[levelIndex + 1]) {
      lanjutKe(`#mak-${TINGKAT_PILIHAN[levelIndex + 1]}:not([disabled])`);
    }
  }

  /**
   * Gulir pintar: setelah satu tingkat dipilih, bawa tingkat berikutnya ke tengah layar (dan
   * fokuskan di perangkat bertetikus) agar pengguna tidak perlu menggulir sendiri; setelah Akun
   * dipilih, menuju kotak Kode MAK.
   */
  async function lanjutKe(pemilih, akhir = false) {
    const cari = () => akarRef.current?.querySelector(pemilih);
    if (akhir) {
      gulirDanSorot(cari, { posisi: 'tengah', batas: 800 });
      return;
    }
    const el = await tungguElemen(cari, { batas: 800 });
    if (!el) return;
    let tetikus = false;
    try {
      tetikus = window.matchMedia('(pointer: fine)').matches;
    } catch {
      // abaikan
    }
    if (tetikus) el.focus({ preventScroll: true });
    await gulirKe(el.parentElement, { posisi: 'tengah', paksa: true });
  }

  return (
    <div ref={akarRef}>
      <CatatanVersiMak data={data} />
      {TINGKAT_PILIHAN.map((tingkat, i) => {
        const indukId = i === 0 ? versi.id : pilihan[TINGKAT_PILIHAN[i - 1]];
        // Tingkat setelah Akun tidak perlu dipilih lagi
        const sesudahAkun = TINGKAT_PILIHAN.slice(0, i).some(
          (t) => byId[pilihan[t]]?.tingkat === 'akun',
        );
        const disabled = sesudahAkun || !indukId;
        if (bertahap && disabled) return null;
        const opts = disabled ? [] : pilihanTingkat(nodes, indukId);
        return (
          // bertahap: tingkat yang baru terbuka muncul halus di bawah tingkat sebelumnya
          <div key={tingkat} className={`mb-2.5 ${bertahap ? ANIM.muncul : ''}`}>
            <label
              htmlFor={`mak-${tingkat}`}
              className={
                disabled ? `block text-[12.5px] font-semibold mb-1.5 ${T.inkMuted}` : FORM.label
              }
            >
              {LABEL_TINGKAT[tingkat]}
            </label>
            <select
              id={`mak-${tingkat}`}
              disabled={disabled}
              value={pilihan[tingkat] || ''}
              onChange={(e) => handleChange(i, e.target.value)}
              className={`${FORM.select} ${FORM.borderOk}`}
            >
              <option value="">— Pilih —</option>
              {opts.map((o) => (
                <option key={o.id} value={o.id}>
                  {labelNode(o)}
                </option>
              ))}
            </select>
          </div>
        );
      })}
      {mak?.akunNodeId && (
        <div
          data-kode-mak
          className={`relative mt-1 px-3.5 py-3 rounded-lg border ${STATUS.infoBg} ${STATUS.infoBorder}`}
        >
          <div className={`text-[11px] font-semibold mb-1 ${STATUS.infoInk}`}>Kode MAK</div>
          <div className={`${FONT.mono} text-sm font-bold tracking-[.03em] ${T.ink}`}>
            {mak.kode}
          </div>
        </div>
      )}
    </div>
  );
}
