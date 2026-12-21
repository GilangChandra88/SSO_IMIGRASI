import React, { useState } from 'react';
import { FaSave, FaTruck } from 'react-icons/fa';
import Modal from '@/components/Modal';
import { useAuth } from '@/context/AuthContext';
import { pesanGalat } from '@/utils/pesanGalat';
import { BTN, FONT, FORM, STATUS, T } from '@/utils/uiTokens';
import Field from '../ui/Field';
import { tambahSupplier, ubahSupplier } from '../services/supplierDb';
import {
  BATAS_SUPPLIER,
  JENIS_IDENTITAS,
  galatSupplier,
  rapikanSupplier,
  supplierKosong,
} from '../utils/supplier';

/**
 * Jendela tambah/ubah supplier (halaman Supplier & tombol "+ Supplier baru" di pemilih pelaksana).
 * @param {{ supplier?: object|null, namaAwal?: string, onClose: () => void,
 *   onTersimpan?: (s: object) => void, showToast: Function }} props
 *   supplier = dokumen yang diubah (null = tambah); namaAwal = isi awal nama (dari kolom cari);
 *   onTersimpan menerima { id, ...isian } setelah tersimpan
 */
export default function SupplierModal({
  supplier,
  namaAwal = '',
  onClose,
  onTersimpan,
  showToast,
}) {
  const { currentUser } = useAuth();
  const ubah = !!supplier;
  const [isian, setIsian] = useState(() =>
    ubah
      ? { ...supplierKosong(), ...rapikanSupplier(supplier) }
      : { ...supplierKosong(), nama: namaAwal.trim() },
  );
  const [galat, setGalat] = useState({});
  const [sibuk, setSibuk] = useState(false);
  const jenis = JENIS_IDENTITAS.find((j) => j.id === isian.jenisIdentitas) || JENIS_IDENTITAS[0];

  const atur = (kunci) => (e) => {
    setIsian((d) => ({ ...d, [kunci]: e.target.value }));
    setGalat((g) => ({ ...g, [kunci]: undefined }));
  };

  const simpan = async () => {
    const rapi = rapikanSupplier(isian);
    const g = galatSupplier(rapi);
    if (Object.keys(g).length) {
      setGalat(g);
      return;
    }
    setSibuk(true);
    try {
      const uid = currentUser?.uid || '';
      let id = supplier?.id;
      if (ubah) await ubahSupplier(id, rapi, uid);
      else id = await tambahSupplier(rapi, uid);
      showToast?.(ubah ? 'Data supplier diperbarui.' : `Supplier ${rapi.nama} ditambahkan.`);
      onTersimpan?.({ id, ...rapi, aktif: supplier?.aktif ?? true });
      onClose();
    } catch (err) {
      showToast?.(pesanGalat(err, 'Gagal menyimpan supplier.'), 'error');
      setSibuk(false);
    }
  };

  return (
    <Modal
      widthClass="max-w-[480px]"
      onClose={sibuk ? undefined : onClose}
      labelledBy="judul-supplier"
      lembar
    >
      <div className="px-6 pt-6 pb-2">
        <div className="flex items-center gap-3 mb-4">
          <span
            className={`w-10 h-10 shrink-0 rounded-full grid place-items-center ${STATUS.infoBg} ${STATUS.infoInk}`}
          >
            <FaTruck size={16} />
          </span>
          <div className="min-w-0">
            <h3 id="judul-supplier" className={`${FONT.head} font-bold text-base ${T.ink}`}>
              {ubah ? 'Ubah Supplier' : 'Tambah Supplier'}
            </h3>
            <p className={`text-[12.5px] ${T.inkMuted}`}>
              Supplier bisa dipilih sebagai pelaksana LPJ, juga sebagai pelaksana utama.
            </p>
          </div>
        </div>

        <Field label="Nama" htmlFor="sup-nama" required err={galat.nama}>
          <input
            id="sup-nama"
            className={`${FORM.input} ${galat.nama ? FORM.borderErr : FORM.borderOk}`}
            value={isian.nama}
            maxLength={BATAS_SUPPLIER.nama}
            placeholder="Nama orang atau perusahaan"
            onChange={atur('nama')}
            autoFocus
          />
        </Field>
        <div className="grid grid-cols-[110px_minmax(0,1fr)] gap-2.5">
          <Field label="Identitas" htmlFor="sup-jenis" required>
            <select
              id="sup-jenis"
              className={`${FORM.select} ${FORM.borderOk}`}
              value={isian.jenisIdentitas}
              onChange={atur('jenisIdentitas')}
            >
              {JENIS_IDENTITAS.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.label}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label={`Nomor ${jenis.label}`}
            htmlFor="sup-nomor"
            required
            hint={`${jenis.ket}, angka saja`}
            err={galat.nomorIdentitas}
          >
            <input
              id="sup-nomor"
              inputMode="numeric"
              className={`${FORM.input} ${FONT.mono} ${galat.nomorIdentitas ? FORM.borderErr : FORM.borderOk}`}
              value={isian.nomorIdentitas}
              maxLength={24}
              onChange={atur('nomorIdentitas')}
            />
          </Field>
        </div>
        <Field
          label="Jabatan"
          htmlFor="sup-jabatan"
          hint="Mis. Direktur CV Contoh Jaya"
          err={galat.jabatan}
        >
          <input
            id="sup-jabatan"
            className={`${FORM.input} ${galat.jabatan ? FORM.borderErr : FORM.borderOk}`}
            value={isian.jabatan}
            maxLength={BATAS_SUPPLIER.jabatan}
            onChange={atur('jabatan')}
          />
        </Field>
        <Field
          label="Pangkat / Golongan"
          htmlFor="sup-pangkat"
          hint="Opsional, mis. untuk ASN instansi lain"
          err={galat.pangkat}
        >
          <input
            id="sup-pangkat"
            className={`${FORM.input} ${galat.pangkat ? FORM.borderErr : FORM.borderOk}`}
            value={isian.pangkat}
            maxLength={BATAS_SUPPLIER.pangkat}
            onChange={atur('pangkat')}
          />
        </Field>
      </div>
      <div className="flex justify-end gap-2 px-6 pt-2 pb-6">
        <button type="button" className={BTN.ghost} onClick={onClose} disabled={sibuk}>
          Batal
        </button>
        <button type="button" className={BTN.primaryDark} onClick={simpan} disabled={sibuk}>
          <FaSave size={12} /> {sibuk ? 'Menyimpan...' : 'Simpan'}
        </button>
      </div>
    </Modal>
  );
}
