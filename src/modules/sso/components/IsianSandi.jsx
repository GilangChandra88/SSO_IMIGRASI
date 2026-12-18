import React, { useState } from 'react';
import { FaEye, FaEyeSlash } from 'react-icons/fa';

/**
 * Isian kata sandi dengan tombol mata untuk menampilkan/menyembunyikan isinya.
 * Dipasang di dalam wadah `relative`; `className` isian perlu ruang kanan (pr-12).
 * Ikon mata bawaan Microsoft Edge disembunyikan agar tidak muncul dua kali.
 */
export default function IsianSandi({ className = '', ...atribut }) {
  const [tampil, setTampil] = useState(false);
  const label = tampil ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi';
  const Ikon = tampil ? FaEyeSlash : FaEye;

  return (
    <>
      <input
        {...atribut}
        type={tampil ? 'text' : 'password'}
        className={`${className} [&::-ms-reveal]:hidden`}
      />
      <button
        type="button"
        onClick={() => setTampil((v) => !v)}
        aria-label={label}
        title={label}
        className="absolute inset-y-0 right-0 w-12 flex items-center justify-center rounded-r-2xl text-cyan-400/60 hover:text-cyan-300 focus-visible:text-cyan-300 outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/40 transition-colors"
      >
        <Ikon size={17} />
      </button>
    </>
  );
}
