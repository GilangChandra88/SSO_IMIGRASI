import React, { useEffect, useRef, useState } from 'react';
import { FaMagic, FaPen, FaUserPlus } from 'react-icons/fa';
import { pangkatBergolongan } from '@/utils/dataPegawai';
import { PANJANG } from '@/utils/batas';
import { nomorButir, teksKosong, uraiTeks } from '@/utils/teksBerformat';
import { T } from '@/utils/uiTokens';
import { LAP_PENUTUP_BAKU } from '../data/masterLpj';
import { TTD_LAPORAN, tanggalPanjang } from '../utils/laporanKegiatan';
import { labelIdentitas } from '../utils/supplier';
import { kelasBlok } from '../utils/domTeks';
import BilahFormat from './BilahFormat';
import PenanggungJawabModal from './PenanggungJawabModal';
import PengaturanKertas from './PengaturanKertas';
import EditorKertas from './EditorKertas';

/*
 * Kertas Laporan Kegiatan: isian diketik langsung di atas lembar yang meniru PDF (skala layar
 * 4/3 dari ukuran pt PDF: huruf 10,5 pt → 14 px, kertas A4 595 pt → 794 px). Di layar lebar
 * kertas selebar A4/F4 asli dengan garis perkiraan batas halaman; di ponsel kertas selebar layar.
 * Kertas tetap putih di mode gelap (lembar cetak).
 */

// Garis perkiraan batas halaman (posisi = tinggi kertas × n), ditulis lengkap agar terbaca Tailwind
const BATAS = {
  A4: [
    'top-[1123px]',
    'top-[2246px]',
    'top-[3369px]',
    'top-[4492px]',
    'top-[5615px]',
    'top-[6738px]',
    'top-[7861px]',
    'top-[8984px]',
  ],
  F4: [
    'top-[1247px]',
    'top-[2494px]',
    'top-[3741px]',
    'top-[4988px]',
    'top-[6235px]',
    'top-[7482px]',
    'top-[8729px]',
    'top-[9976px]',
  ],
};
const TINGGI = { A4: 1123, F4: 1247 };
const HURUF = { awal: 'huruf' };
const LEBAR = {
  A4: '@min-[860px]:w-[794px] @min-[860px]:min-h-[1123px]',
  F4: '@min-[860px]:w-[813px] @min-[860px]:min-h-[1247px]',
};

/** Potongan teks berformat (hanya tampilan). */
const Potongan = ({ isi }) =>
  isi.map((p, k) => (
    <span
      key={k}
      className={`${p.b ? 'font-bold' : ''} ${p.i ? 'italic' : ''} ${p.u ? 'underline' : ''}`}
    >
      {p.teks}
    </span>
  ));

/** Teks bertanda sebagai tampilan baca-saja, susunannya sama dengan editor & PDF. */
function TeksLayar({ teks, awal }) {
  const blok = uraiTeks(teks, { awal });
  const nomor = nomorButir(blok);
  return (
    <div className="text-justify [&>div+div]:mt-[3px]">
      {blok.map((b, k) => (
        <div key={k} data-nomor={nomor[k] || undefined} className={kelasBlok(b)}>
          <Potongan isi={b.isi} />
        </div>
      ))}
    </div>
  );
}

/** Judul bagian bernomor ("A." / "1.") dengan isi menjorok di bawahnya, seperti PDF. */
const Bagian = ({ no, judul, wajib, children, className = 'mt-3' }) => (
  <div className={className}>
    <div className="flex">
      <span className="w-6 shrink-0">{no}.</span>
      <span>
        {judul}
        {wajib && <span className="text-[#ef4444] font-sans"> *</span>}
      </span>
    </div>
    <div className="ml-6">{children}</div>
  </div>
);

/** Tombol kecil di atas kertas (tidak ikut tercetak). */
const TombolKecil = ({ onClick, children, title }) => (
  <button
    type="button"
    title={title}
    onClick={onClick}
    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-dashed border-[#bfdbfe] bg-[#eff6ff] text-[#1d4ed8] font-sans text-[11px] font-semibold hover:brightness-95 transition-[filter] duration-150"
  >
    {children}
  </button>
);

/**
 * Isian yang punya isi otomatis (A.4 Dasar, B.2 Waktu dan Tempat): kosong = isi otomatis dari
 * SP/SPD (baca-saja); "Sunting" menyalin isi otomatis ke isian agar bisa diubah.
 */
function IsianOtomatis({ id, label, value, otomatis, onChange, sumber, awal }) {
  if (teksKosong(value)) {
    return (
      <div className="group relative -mx-2 px-2 py-1 rounded border border-dashed border-transparent hover:border-[#CBD3DE]">
        <TeksLayar teks={otomatis} awal={awal} />
        <div className="mt-0.5 flex flex-wrap items-center gap-2 font-sans not-italic text-[11px] text-[#687588]">
          <span>Otomatis dari {sumber}</span>
          <TombolKecil onClick={() => onChange(otomatis)} title={`Sunting ${label}`}>
            <FaPen size={9} /> Sunting
          </TombolKecil>
        </div>
      </div>
    );
  }
  return (
    <>
      <EditorKertas
        id={id}
        label={label}
        value={value}
        onChange={onChange}
        maks={PANJANG.teksLaporan}
        awal={awal}
      />
      <div className="-mt-1 mb-2 font-sans text-[11px]">
        <TombolKecil onClick={() => onChange('')} title={`Kembalikan ${label} ke isi otomatis`}>
          <FaMagic size={9} /> Kembalikan ke isi otomatis
        </TombolKecil>
      </div>
    </>
  );
}

/** Data pelaksana B.1: Nama / NIP / Pangkat/Gol. / Jabatan. */
const KartuPelaksana = ({ p, no }) => (
  <div className="flex mt-0.5">
    <span className="w-6 shrink-0">{String.fromCharCode(97 + no)}.</span>
    <div className="flex-1 grid grid-cols-[86px_1fr] sm:grid-cols-[110px_1fr]">
      {[
        ['Nama', (p.nama || '-').toUpperCase()],
        [labelIdentitas(p), p.nip || '-'],
        ['Pangkat/Gol.', pangkatBergolongan(p.pangkat || '-')],
        ['Jabatan', p.jabatan || '-'],
      ].map(([k, v]) => (
        <React.Fragment key={k}>
          <span>{k}</span>
          <span>: {v}</span>
        </React.Fragment>
      ))}
    </div>
  </div>
);

/** Blok tanda tangan satu pegawai: ruang TTD, nama, NIP (`kiri` = satu penanda tangan, seperti PDF). */
const TtdNama = ({ p, no, kiri }) => (
  <div className={kiri ? 'text-left' : 'text-center'}>
    <div className="h-14" />
    <div>
      {no ? `${no}. ` : ''}
      {p?.nama || '[Nama Pelaksana]'}
    </div>
    <div>
      {labelIdentitas(p)}. {p?.nip || '[NIP]'}
    </div>
  </div>
);

/** Masukan tempat/tanggal di blok tanda tangan (garis bawah putus-putus seperti isian kertas). */
const KELAS_INLINE =
  'bg-transparent border-0 border-b border-dashed border-[#94a3b8] px-0.5 outline-none focus:border-solid focus:border-[#2A78D6] focus:bg-[#eff6ff] [color-scheme:light]';

/**
 * @param {{
 *   lap: object, ubah: (patch: object) => void, errors: object, uraian: string,
 *   pelaksana: object[], penandaTangan: object[], penanggungJawab: object|null,
 *   pegawai: object[], loadingPegawai?: boolean, dasarAuto: string, waktuAuto: string,
 *   onLihatPdf?: () => void, children?: React.ReactNode
 * }} props  pelaksana = semua pelaksana SP (B.1); penandaTangan = pelaksana yang ada di SPBy;
 *   penanggungJawab = yang dipilih untuk laporan ini (null = belum); pegawai = pilihannya;
 *   children = lembar berikutnya di meja yang sama (Lampiran Dokumentasi Kegiatan)
 */
export default function KertasLaporan({
  lap,
  ubah,
  errors,
  uraian,
  pelaksana,
  penandaTangan,
  penanggungJawab,
  pegawai,
  loadingPegawai,
  dasarAuto,
  waktuAuto,
  onLihatPdf,
  children,
}) {
  const ukuran = lap.ukuranKertas === 'F4' ? 'F4' : 'A4';
  const kertasRef = useRef(null);
  const [halaman, setHalaman] = useState(1);
  const [pilihPj, setPilihPj] = useState(false); // jendela pilih penanggung jawab

  // Jumlah halaman perkiraan dari tinggi kertas di layar (hanya saat kertas selebar aslinya)
  useEffect(() => {
    const el = kertasRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => {
      setHalaman(Math.max(1, Math.ceil((el.offsetHeight - 2) / TINGGI[ukuran])));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ukuran]);

  // awal = penanda daftar tertulis tingkat teratas: 'huruf' di bawah judul bernomor (A.1–A.3,
  // B.3), 'angka' di bawah judul berhuruf (C–E); lihat rapikanDaftarManual
  const isian = (key, label, placeholder, { wajib = true, awal = 'angka' } = {}) => (
    <EditorKertas
      id={`lap-${key}`}
      label={label}
      value={lap[key] || ''}
      onChange={(v) => ubah({ [key]: v })}
      placeholder={placeholder}
      galat={wajib ? errors[key] : undefined}
      maks={PANJANG.teksLaporan}
      awal={awal}
    />
  );

  const mode = TTD_LAPORAN.some(([k]) => k === lap.ttd) ? lap.ttd : 'pelaksana';
  const daftarTtd = penandaTangan.length ? penandaTangan : pelaksana;
  const tempatTanggal = (
    <div className="grid grid-cols-[auto_1fr] gap-x-1 w-fit">
      <span>Dikeluarkan di</span>
      <span>
        :{' '}
        <input
          aria-label="Dikeluarkan di"
          value={lap.tempatTerbit ?? ''}
          maxLength={PANJANG.tempatTerbit}
          onChange={(e) => ubah({ tempatTerbit: e.target.value })}
          className={`${KELAS_INLINE} w-32`}
        />
      </span>
      <span>Pada tanggal</span>
      <span id="lap-tanggalLaporan" className="scroll-mt-40">
        :{' '}
        <input
          type="date"
          aria-label="Tanggal laporan"
          aria-invalid={errors.tanggalLaporan ? 'true' : undefined}
          value={lap.tanggalLaporan || ''}
          onChange={(e) => ubah({ tanggalLaporan: e.target.value })}
          className={`${KELAS_INLINE} ${errors.tanggalLaporan ? 'border-[#ef4444] bg-[#fef2f2]' : ''}`}
        />
        {lap.tanggalLaporan && (
          <span className="hidden @min-[860px]:inline text-[#687588] font-sans text-[11px] ml-1">
            ({tanggalPanjang(lap.tanggalLaporan)})
          </span>
        )}
      </span>
    </div>
  );

  const blokPelaksana = () => {
    if (daftarTtd.length <= 1) {
      return (
        <div className="flex justify-end mt-5">
          <div>
            {tempatTanggal}
            <div className="mt-1.5">Pegawai yang Melaksanakan Tugas,</div>
            <TtdNama p={daftarTtd[0]} kiri />
          </div>
        </div>
      );
    }
    return (
      <div className="mt-5">
        <div className="flex justify-end">{tempatTanggal}</div>
        <div className="text-center mt-2.5">Pegawai yang Melaksanakan Tugas,</div>
        <div className="grid grid-cols-2 gap-x-4">
          {daftarTtd.map((p, i) => (
            <div
              key={p.pegawaiId || i}
              className={
                i === daftarTtd.length - 1 && daftarTtd.length % 2
                  ? 'col-span-2 justify-self-center'
                  : ''
              }
            >
              <TtdNama p={p} no={i + 1} />
            </div>
          ))}
        </div>
      </div>
    );
  };

  // Mode yang memakai penanggung jawab: orangnya selalu dipilih sendiri, jadi jendelanya langsung
  // dibuka selama belum ada yang dipilih
  const ubahTtd = (kode) => {
    if (kode === 'pelaksana') {
      ubah({ ttd: kode });
      return;
    }
    ubah({ ttd: kode, penanggungJawab: lap.penanggungJawab || null });
    if (!lap.penanggungJawab) setPilihPj(true);
  };

  /** Tanda tangan penanggung jawab: klik namanya untuk memilih/mengganti orangnya. */
  const ttdPj = (kiri) => (
    <button
      type="button"
      id="lap-penanggungJawab"
      title={penanggungJawab ? 'Ganti penanggung jawab' : 'Pilih penanggung jawab'}
      aria-invalid={errors.penanggungJawab ? 'true' : undefined}
      onClick={() => setPilihPj(true)}
      className={`block ${kiri ? '-ml-2' : 'mx-auto'} px-2 rounded border border-dashed scroll-mt-40 transition-colors duration-150 ${
        errors.penanggungJawab
          ? 'border-[#ef4444] bg-[#fef2f2]'
          : penanggungJawab
            ? 'border-transparent hover:border-[#CBD3DE]'
            : 'border-[#CBD3DE] hover:border-[#2A78D6] hover:bg-[#eff6ff]'
      }`}
    >
      {penanggungJawab ? (
        <TtdNama p={penanggungJawab} kiri={kiri} />
      ) : (
        <span
          className={`h-24 min-w-[180px] flex flex-col items-center justify-center gap-1.5 italic ${
            errors.penanggungJawab ? 'text-[#A62D2D]' : 'text-[#687588]'
          }`}
        >
          <FaUserPlus size={16} />
          Pilih penanggung jawab
        </span>
      )}
    </button>
  );

  const blokPj = () => (
    <div className="flex justify-end mt-5">
      <div>
        {tempatTanggal}
        <div className="mt-1.5">Penanggung Jawab,</div>
        {ttdPj(true)}
      </div>
    </div>
  );

  // Keduanya (sama dengan PDF): satu pelaksana → Penanggung Jawab kiri & pelaksana kanan dalam satu
  // baris; beberapa pelaksana → kolom pelaksana, lalu Penanggung Jawab di tengah di bawahnya
  const blokKeduanya = () =>
    daftarTtd.length > 1 ? (
      <>
        {blokPelaksana()}
        <div className="mt-6 text-center">
          <div>Penanggung Jawab,</div>
          {ttdPj(false)}
        </div>
      </>
    ) : (
      <div className="mt-5">
        <div className="flex justify-end">{tempatTanggal}</div>
        <div className="grid grid-cols-2 gap-x-4 mt-2.5 text-center">
          <div>
            <div>Penanggung Jawab,</div>
            {ttdPj(false)}
          </div>
          <div>
            <div>Pegawai yang Melaksanakan Tugas,</div>
            <TtdNama p={daftarTtd[0]} />
          </div>
        </div>
      </div>
    );

  return (
    <div className="@container rounded-2xl bg-[#E3E8EF] dark:bg-[#0A121D] px-2 sm:px-4 pb-8">
      {/* Panel alat (format teks + pengaturan laporan) menempel di atas saat kertas digulir;
          di ponsel dua baris yang bisa digeser menyamping */}
      <div className="sticky top-0 z-10 pt-3 pb-2 bg-[#E3E8EF] dark:bg-[#0A121D]">
        <div
          className={`${T.surface} ${T.border} border rounded-xl px-2.5 py-2 shadow-[0_4px_14px_rgba(15,23,42,.08)] mx-auto w-fit max-w-full flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5`}
        >
          <BilahFormat />
          <PengaturanKertas
            ukuran={ukuran}
            ttd={mode}
            jumlahTtd={daftarTtd.length}
            penanggungJawab={penanggungJawab}
            ubah={ubah}
            onTtd={ubahTtd}
            onPilihPj={() => setPilihPj(true)}
            onLihatPdf={onLihatPdf}
          />
        </div>
      </div>

      <div
        ref={kertasRef}
        className={`relative mx-auto mt-2 w-full ${LEBAR[ukuran]} bg-white text-[#111] shadow-[0_6px_24px_rgba(15,23,42,.14)] px-4 py-6 @min-[860px]:pl-20 @min-[860px]:pr-[73px] @min-[860px]:pt-[53px] @min-[860px]:pb-[60px] font-[Helvetica,Arial,sans-serif] text-[13px] @min-[860px]:text-[14px] leading-[1.4]`}
      >
        {/* Perkiraan batas halaman PDF: garis tipis samar, keterangan kecil di margin kanan
            (di luar area tulisan), tidak menutupi teks dan tidak ikut tercetak */}
        {BATAS[ukuran].slice(0, halaman - 1).map((kelas, i) => (
          <div
            key={kelas}
            aria-hidden="true"
            className={`hidden @min-[860px]:block absolute inset-x-0 ${kelas} border-t border-dashed border-[#94a3b8]/35 pointer-events-none`}
          >
            <span className="absolute right-2 top-0.5 font-sans text-[9.5px] leading-none text-[#94a3b8]/80 select-none">
              hal. {i + 2}
            </span>
          </div>
        ))}

        {/* Kop surat */}
        <div className="flex items-center gap-2">
          <img
            src="/logo-imigrasi.png"
            alt="Logo Kementerian Imigrasi dan Pemasyarakatan"
            className="w-14 @min-[860px]:w-[100px] shrink-0"
          />
          <div className="flex-1 text-center leading-[1.25]">
            <div className="uppercase text-[9px] @min-[860px]:text-[12.5px]">
              Kementerian Imigrasi dan Pemasyarakatan Republik Indonesia
            </div>
            <div className="uppercase text-[9px] @min-[860px]:text-[12.5px]">
              Direktorat Jenderal Imigrasi
            </div>
            <div className="uppercase text-[9px] @min-[860px]:text-[12.5px]">
              Kantor Wilayah Bali
            </div>
            <div className="uppercase font-bold tracking-[.03em] text-[11px] @min-[860px]:text-[16.5px]">
              Kantor Imigrasi Kelas II TPI Buleleng
            </div>
            <div className="text-[8px] @min-[860px]:text-[11.3px]">
              Jl. Raya Singaraja Seririt, Pemaron, Buleleng, Bali. Telepon ( 0362 ) 32174
            </div>
            <div className="text-[8px] @min-[860px]:text-[11.3px]">
              Laman: <span className="text-[#0563C1]">www.singaraja.imigrasi.go.id</span> Email:{' '}
              <span className="text-[#0563C1]">kanim_singaraja@imigrasi.go.id</span>
            </div>
          </div>
        </div>
        <div className="border-b-4 border-black mt-1 mb-4" />

        <div className="text-center font-bold underline text-[15px]">LAPORAN KEGIATAN</div>
        <div className="mt-0.5 mb-4 px-0 @min-[860px]:px-6" id="lap-judul">
          <textarea
            aria-label="Judul laporan"
            aria-invalid={errors.judul ? 'true' : undefined}
            value={lap.judul ?? ''}
            rows={1}
            maxLength={PANJANG.judulLaporan}
            placeholder={uraian || 'Klik untuk menulis judul laporan'}
            onChange={(e) => ubah({ judul: e.target.value.replace(/\n/g, ' ') })}
            className={`block w-full resize-none field-sizing-content bg-transparent text-center font-bold text-[14.5px] leading-[1.4] px-1 rounded border border-dashed outline-none placeholder:text-[#687588] placeholder:font-normal placeholder:italic transition-colors duration-150 ${
              errors.judul
                ? 'border-[#ef4444] bg-[#fef2f2]'
                : lap.judul
                  ? 'border-transparent hover:border-[#CBD3DE] focus:border-solid focus:border-[#2A78D6] focus:bg-[#eff6ff]'
                  : 'border-[#CBD3DE] focus:border-solid focus:border-[#2A78D6] focus:bg-[#eff6ff]'
            }`}
          />
          {errors.judul && (
            <div className="text-center font-sans text-[11px] text-[#A62D2D] mt-0.5">
              {errors.judul}
            </div>
          )}
        </div>

        <Bagian no="A" judul="Pendahuluan">
          <Bagian no={1} judul="Umum" wajib className="mt-1">
            {isian('pendahuluan', 'A.1 Umum', 'Klik untuk menulis gambaran umum kegiatan…', HURUF)}
          </Bagian>
          <Bagian no={2} judul="Maksud dan Tujuan" wajib className="mt-1">
            {isian(
              'maksud',
              'A.2 Maksud dan Tujuan',
              'Klik untuk menulis maksud dan tujuan…',
              HURUF,
            )}
          </Bagian>
          <Bagian no={3} judul="Ruang Lingkup" wajib className="mt-1">
            {isian('ruangLingkup', 'A.3 Ruang Lingkup', 'Klik untuk menulis ruang lingkup…', HURUF)}
          </Bagian>
          <Bagian no={4} judul="Dasar" className="mt-1">
            <IsianOtomatis
              id="lap-dasar"
              label="A.4 Dasar"
              value={lap.dasar || ''}
              otomatis={dasarAuto}
              onChange={(v) => ubah({ dasar: v })}
              sumber="Surat Perintah & DIPA"
              awal="huruf"
            />
          </Bagian>
        </Bagian>

        <Bagian no="B" judul="Kegiatan yang dilaksanakan">
          <Bagian no={1} judul="Pelaksana Kegiatan" className="mt-1">
            {pelaksana.length ? (
              pelaksana.map((p, i) => <KartuPelaksana key={p.pegawaiId || i} p={p} no={i} />)
            ) : (
              <div className="italic text-[#687588]">Belum ada pelaksana pada Surat Perintah.</div>
            )}
            <div className="font-sans text-[11px] text-[#687588] mt-0.5 mb-1">
              Otomatis dari Surat Perintah
            </div>
          </Bagian>
          <Bagian no={2} judul="Waktu dan Tempat Kegiatan" className="mt-1">
            <IsianOtomatis
              id="lap-waktuTempat"
              label="B.2 Waktu dan Tempat Kegiatan"
              value={lap.waktuTempat || ''}
              otomatis={waktuAuto}
              onChange={(v) => ubah({ waktuTempat: v })}
              sumber="SPD"
              awal="huruf"
            />
          </Bagian>
          <Bagian no={3} judul="Uraian Kegiatan" wajib className="mt-1">
            {isian(
              'pelaksanaan',
              'B.3 Uraian Kegiatan',
              'Klik untuk menguraikan pelaksanaan kegiatan…',
              HURUF,
            )}
          </Bagian>
        </Bagian>

        <Bagian no="C" judul="Hasil yang dicapai" wajib>
          {isian('hasil', 'C. Hasil yang dicapai', 'Klik untuk menulis hasil yang dicapai…')}
        </Bagian>
        <Bagian no="D" judul="Simpulan dan Saran" wajib>
          {isian('kesimpulan', 'D. Simpulan dan Saran', 'Klik untuk menulis simpulan dan saran…')}
        </Bagian>
        <Bagian no="E" judul="Penutup">
          {isian('penutup', 'E. Penutup', `${LAP_PENUTUP_BAKU} (kalimat baku bila dikosongkan)`, {
            wajib: false,
          })}
        </Bagian>

        {mode === 'utama' ? blokPj() : mode === 'keduanya' ? blokKeduanya() : blokPelaksana()}
      </div>
      {children}
      {pilihPj && (
        <PenanggungJawabModal
          pelaksana={pelaksana}
          pegawai={pegawai}
          loading={loadingPegawai}
          terpilih={penanggungJawab}
          onPilih={(orang) => {
            ubah({ penanggungJawab: orang });
            setPilihPj(false);
          }}
          onClose={() => setPilihPj(false)}
        />
      )}
    </div>
  );
}
