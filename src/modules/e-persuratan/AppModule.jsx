import React from 'react';
import { Routes, Route, Link, Navigate } from 'react-router-dom';
import {
  FaHome,
  FaSitemap,
  FaFileAlt,
  FaFolderOpen,
  FaHistory,
  FaArchive,
  FaPrint,
  FaClipboardCheck,
  FaChartPie,
  FaTruck,
} from 'react-icons/fa';
import { useAuth } from '@/context/AuthContext';
import AppLayout from '@/layouts/AppLayout';
import TransisiHalaman from './TransisiHalaman';
import { Dashboard } from './dashboard';
import { NomorSuratKanim } from './surat-keluar';
import { LPJPage, ArsipPage, VerifikasiPage, SupplierPage } from './lpj';
import { MakSetup, MakUnggah, MakHistory, AlokasiPagu, RingkasanPagu } from './data-master';
import { ScannerPage } from './scanner';

const BRAND = {
  code: 'KI',
  title: 'e-Persuratan',
  subtitle: 'Arsip Pribadi',
  mobileTitle: 'e-Persuratan',
};

function ProtectedRoute({ children, requireRole }) {
  const { currentUser, isSuperAdmin, isKeuangan } = useAuth();
  if (!currentUser) return <Navigate to="/login" />;

  if (requireRole === 'superadmin' && !isSuperAdmin) return <Navigate to="/e-persuratan" />;
  if (requireRole === 'keuangan' && !isKeuangan) return <Navigate to="/e-persuratan" />;

  return children;
}

export default function AppModule() {
  const { isSuperAdmin, isKeuangan } = useAuth();

  const renderNav = ({ isCollapsed, navItemClass, isActive, path }) => (
    <>
      {/* Menu UTAMA */}
      <div>
        {(!isCollapsed || window.innerWidth < 768) && (
          <p
            className={`px-4 text-[10px] font-bold text-slate-500 mb-2 uppercase tracking-widest ${isCollapsed ? 'md:hidden' : ''}`}
          >
            Utama
          </p>
        )}
        <div className="space-y-1">
          <Link
            to="/e-persuratan"
            title="Dashboard"
            className={navItemClass(path === '/e-persuratan' || path === '/e-persuratan/')}
          >
            <FaHome size={16} className="shrink-0" />
            <span className={`truncate ${isCollapsed ? 'md:hidden' : ''}`}>Dashboard</span>
          </Link>
          {/* Semua pegawai bisa meminta nomor surat; tab Hierarki & Pengaturan khusus Keuangan */}
          <Link
            to="/e-persuratan/nomor-surat-kanim"
            title="Nomor Surat"
            className={navItemClass(path === '/e-persuratan/nomor-surat-kanim')}
          >
            <FaFileAlt size={16} className="shrink-0" />
            <span className={`truncate ${isCollapsed ? 'md:hidden' : ''}`}>Nomor Surat</span>
          </Link>
          {/* Semua pegawai melihat pagu & serapan per urusan/subseksi; pasangan KRO diatur Keuangan */}
          <Link
            to="/e-persuratan/ringkasan-pagu"
            title="Ringkasan Pagu"
            className={navItemClass(path === '/e-persuratan/ringkasan-pagu')}
          >
            <FaChartPie size={16} className="shrink-0" />
            <span className={`truncate ${isCollapsed ? 'md:hidden' : ''}`}>Ringkasan Pagu</span>
          </Link>
        </div>
      </div>

      {/* Menu LPJ (urutan menu: Utama → LPJ → Pengaturan → Pengembangan) */}
      <div>
        {(!isCollapsed || window.innerWidth < 768) && (
          <p
            className={`px-4 text-[10px] font-bold text-slate-500 mb-2 uppercase tracking-widest ${isCollapsed ? 'md:hidden' : ''}`}
          >
            LPJ
          </p>
        )}
        <div className="space-y-1">
          <Link
            to="/e-persuratan/lpj"
            title="LPJ"
            className={navItemClass(isActive('/e-persuratan/lpj'))}
          >
            <FaFolderOpen size={16} className="shrink-0" />
            <span className={`truncate ${isCollapsed ? 'md:hidden' : ''}`}>Berkas LPJ</span>
          </Link>
          {(isSuperAdmin || isKeuangan) && (
            <Link
              to="/e-persuratan/verifikasi"
              title="Berkas Verifikasi"
              className={navItemClass(isActive('/e-persuratan/verifikasi'))}
            >
              <FaClipboardCheck size={16} className="shrink-0" />
              <span className={`truncate ${isCollapsed ? 'md:hidden' : ''}`}>
                Berkas Verifikasi
              </span>
            </Link>
          )}
          <Link
            to="/e-persuratan/arsip"
            title="Arsip"
            className={navItemClass(isActive('/e-persuratan/arsip'))}
          >
            <FaArchive size={16} className="shrink-0" />
            <span className={`truncate ${isCollapsed ? 'md:hidden' : ''}`}>Arsip</span>
          </Link>
          {/* Semua pegawai boleh menambah supplier; ubah oleh pembuatnya atau Keuangan */}
          <Link
            to="/e-persuratan/supplier"
            title="Supplier"
            className={navItemClass(isActive('/e-persuratan/supplier'))}
          >
            <FaTruck size={16} className="shrink-0" />
            <span className={`truncate ${isCollapsed ? 'md:hidden' : ''}`}>Supplier</span>
          </Link>
        </div>
      </div>

      {/* Menu PENGATURAN: MAK khusus Keuangan */}
      {(isSuperAdmin || isKeuangan) && (
        <div>
          {(!isCollapsed || window.innerWidth < 768) && (
            <p
              className={`px-4 text-[10px] font-bold text-slate-500 mb-2 uppercase tracking-widest ${isCollapsed ? 'md:hidden' : ''}`}
            >
              Pengaturan
            </p>
          )}
          <div className="space-y-1">
            <Link
              to="/e-persuratan/mak-setup"
              title="MAK Setup"
              className={navItemClass(isActive('/e-persuratan/mak-setup'))}
            >
              <FaSitemap size={16} className="shrink-0" />
              <span className={`truncate ${isCollapsed ? 'md:hidden' : ''}`}>MAK Setup</span>
            </Link>
            <Link
              to="/e-persuratan/mak-history"
              title="History MAK"
              className={navItemClass(path === '/e-persuratan/mak-history')}
            >
              <FaHistory size={16} className="shrink-0" />
              <span className={`truncate ${isCollapsed ? 'md:hidden' : ''}`}>History MAK</span>
            </Link>
          </div>
        </div>
      )}

      {/* Menu PENGEMBANGAN (fitur yang masih dikembangkan) */}
      {(isSuperAdmin || isKeuangan) && (
        <div>
          {(!isCollapsed || window.innerWidth < 768) && (
            <p
              className={`px-4 text-[10px] font-bold text-slate-500 mb-2 uppercase tracking-widest ${isCollapsed ? 'md:hidden' : ''}`}
            >
              Pengembangan
            </p>
          )}
          <div className="space-y-1">
            <Link
              to="/e-persuratan/scanner"
              title="Scanner"
              className={navItemClass(path === '/e-persuratan/scanner')}
            >
              <FaPrint size={16} className="shrink-0" />
              <span className={`truncate ${isCollapsed ? 'md:hidden' : ''}`}>Scanner</span>
            </Link>
          </div>
        </div>
      )}
    </>
  );

  return (
    <AppLayout
      brand={BRAND}
      accent="blue"
      sidebar={{
        renderNav,
      }}
    >
      <TransisiHalaman>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          {/* Halaman Persuratan sudah dihapus; tautan lama diarahkan ke Nomor Surat */}
          <Route
            path="/persuratan/*"
            element={<Navigate to="/e-persuratan/nomor-surat-kanim" replace />}
          />
          <Route path="/lpj" element={<LPJPage />} />
          <Route path="/lpj/:packId" element={<LPJPage />} />
          <Route path="/arsip/*" element={<ArsipPage />} />
          <Route
            path="/verifikasi"
            element={
              <ProtectedRoute requireRole="keuangan">
                <VerifikasiPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/verifikasi/:packId"
            element={
              <ProtectedRoute requireRole="keuangan">
                <VerifikasiPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/mak-setup"
            element={
              <ProtectedRoute requireRole="keuangan">
                <MakSetup />
              </ProtectedRoute>
            }
          />
          {/* Tanpa menu sendiri: dibuka dari tombol Unggah Excel SAKTI di MAK Setup */}
          <Route
            path="/mak-setup/unggah"
            element={
              <ProtectedRoute requireRole="keuangan">
                <MakUnggah />
              </ProtectedRoute>
            }
          />
          {/* Tanpa menu sendiri: dibuka dari tombol Alokasi Pagu di MAK Setup & Ringkasan Pagu */}
          <Route
            path="/mak-setup/alokasi"
            element={
              <ProtectedRoute requireRole="keuangan">
                <AlokasiPagu />
              </ProtectedRoute>
            }
          />
          <Route
            path="/mak-history"
            element={
              <ProtectedRoute requireRole="keuangan">
                <MakHistory />
              </ProtectedRoute>
            }
          />
          <Route
            path="/scanner"
            element={
              <ProtectedRoute requireRole="keuangan">
                <ScannerPage />
              </ProtectedRoute>
            }
          />
          <Route path="/nomor-surat-kanim" element={<NomorSuratKanim />} />
          <Route path="/ringkasan-pagu" element={<RingkasanPagu />} />
          <Route path="/supplier" element={<SupplierPage />} />
        </Routes>
      </TransisiHalaman>
    </AppLayout>
  );
}
