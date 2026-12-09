import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { FaSun, FaMoon, FaBars, FaUserShield, FaThLarge } from 'react-icons/fa';
import { useAuth } from '@/context/AuthContext';
import { APP_ACCENTS } from '@/utils/appAccents';
import { ANIM } from '@/utils/animasi';
import { LABEL_PERAN } from '@/utils/peran';

const LABEL_SINGKAT = { superadmin: 'Super', kepegawaian: 'Kepeg.' };

// Menu tetap bisa digulir, tetapi bilah gulirnya disembunyikan (tidak mengganggu)
const TANPA_BILAH_GULIR = '[scrollbar-width:none] [&::-webkit-scrollbar]:hidden';

/**
 * Sidebar bersama untuk semua aplikasi (e-Persuratan, Inventory, Kepegawaian, Koperasi, Log
 * Developer). Bingkainya sama untuk semua aplikasi: kepala (merek, tombol lipat), menu yang bisa
 * digulir tanpa bilah gulir terlihat, dan kaki ringkas satu baris (profil, mode gelap/terang,
 * kembali ke Portal SSO; ditambah pengalih peran untuk Super Admin). Keluar akun ada di Portal.
 * Isi menu diberikan tiap aplikasi lewat `renderNav` (tanpa tautan Portal; itu sudah ada di kaki).
 *
 * Props:
 *  - isCollapsed, setIsCollapsed : status sidebar (dikelola AppLayout)
 *  - brand                        : { code, title, subtitle }
 *  - accent                       : kunci di APP_ACCENTS ('blue' | 'amber' | 'rose')
 *  - navClassName                 : kelas Tailwind untuk pembungkus menu
 *  - renderNav({ isCollapsed, navItemClass, isActive, path }) : isi menu
 */
export default function Sidebar({
  isCollapsed,
  setIsCollapsed,
  brand,
  accent = 'blue',
  navClassName = 'flex-1 flex flex-col px-3 py-4 space-y-6',
  renderNav,
}) {
  const location = useLocation();
  const path = location.pathname;
  const {
    currentUser,
    userData,
    userRole,
    isRealSuperAdmin,
    viewAsRole,
    setViewAsRole,
    roles,
    isDark,
    toggleDarkMode,
  } = useAuth();
  const accentClasses = APP_ACCENTS[accent];
  // Saat dilipat (desktop) isi teks disembunyikan; di ponsel sidebar selalu tampil penuh
  const sembunyiLipat = isCollapsed ? 'md:hidden' : '';

  const isActive = (prefix) => path === prefix || path.startsWith(prefix + '/');

  const navItemClass = (active) => `
    flex items-center gap-3 py-2.5 px-4 rounded-xl font-medium transition-all text-sm motion-safe:active:scale-[.98]
    ${active ? accentClasses.navActive : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'}
    ${isCollapsed ? 'md:justify-center px-4 md:px-0' : ''}
  `;

  const tombolIkon =
    'shrink-0 w-9 h-9 flex items-center justify-center rounded-lg text-slate-400 transition-colors motion-safe:active:scale-95';

  return (
    <nav
      className={`print:hidden bg-[#1e293b] border-r border-slate-800 flex flex-col h-screen shrink-0 transition-all duration-300 z-50 fixed inset-y-0 left-0 md:sticky md:top-0 ${isCollapsed ? '-translate-x-full md:translate-x-0 md:w-20' : 'translate-x-0 w-64'}`}
    >
      {/* Kepala: merek dan tombol lipat */}
      <div className="shrink-0 px-3 pt-4 pb-3 border-b border-slate-800">
        <div className={`flex items-center gap-3 ${isCollapsed ? 'md:flex-col md:gap-2' : ''}`}>
          <div
            className={`w-9 h-9 rounded-lg ${accentClasses.badge} flex items-center justify-center font-bold text-sm shrink-0`}
          >
            {brand.code}
          </div>
          <div className={`flex-1 min-w-0 flex flex-col ${sembunyiLipat}`}>
            <span className="font-bold text-slate-100 text-sm tracking-wide truncate">
              {brand.title}
            </span>
            <span className="text-[10px] text-slate-400 truncate">{brand.subtitle}</span>
          </div>
          <button
            type="button"
            onClick={() => setIsCollapsed(!isCollapsed)}
            title={isCollapsed ? 'Lebarkan menu' : 'Lipat menu'}
            aria-label={isCollapsed ? 'Lebarkan menu' : 'Lipat menu'}
            className={`${tombolIkon} hover:text-slate-200 hover:bg-slate-800`}
          >
            <FaBars size={15} />
          </button>
        </div>
      </div>

      {/* Menu (diisi tiap aplikasi); bisa digulir tanpa bilah gulir terlihat */}
      <div
        className={`${navClassName} min-h-0 overflow-y-auto overscroll-contain ${TANPA_BILAH_GULIR}`}
      >
        {renderNav({ isCollapsed, navItemClass, isActive, path })}
      </div>

      {/* Kaki ringkas: pengalih peran (Super Admin), lalu profil + mode tema + keluar */}
      <div className="shrink-0 p-3 border-t border-slate-800 bg-slate-900/40">
        {isRealSuperAdmin && (
          <div className="mb-3">
            <div className={sembunyiLipat}>
              <div
                role="radiogroup"
                aria-label="Tampilan peran"
                title="Tampilan peran (Super Admin)"
                className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-900/80 border border-slate-700/50"
              >
                {roles.map((r) => {
                  const aktif = (viewAsRole || 'superadmin') === r;
                  return (
                    <button
                      key={r}
                      type="button"
                      role="radio"
                      aria-checked={aktif}
                      title={`Lihat sebagai ${LABEL_PERAN[r]}`}
                      aria-label={LABEL_PERAN[r]}
                      onClick={() => setViewAsRole(r)}
                      className={`min-w-0 truncate px-1.5 py-1 rounded-md text-[10px] font-bold motion-safe:transition-[color,background-color,scale] motion-safe:duration-200 motion-safe:active:scale-90 ${
                        aktif
                          ? r === 'superadmin'
                            ? 'bg-slate-700 text-white'
                            : 'bg-amber-500 text-slate-900'
                          : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                      }`}
                    >
                      {LABEL_SINGKAT[r] || LABEL_PERAN[r]}
                    </button>
                  );
                })}
              </div>
              {viewAsRole && (
                <button
                  type="button"
                  onClick={() => setViewAsRole(null)}
                  className={`${ANIM.muncul} mt-1.5 w-full text-[10px] font-semibold text-amber-400 hover:text-amber-300 underline`}
                >
                  Kembali ke Super Admin
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                const urut = roles.indexOf(viewAsRole || 'superadmin');
                setViewAsRole(roles[(urut + 1) % roles.length]);
              }}
              title={`Tampilan peran: ${userRole} (klik untuk ganti)`}
              aria-label={`Ganti tampilan peran, saat ini ${userRole}`}
              className={`${isCollapsed ? 'hidden md:flex' : 'hidden'} w-full justify-center p-2.5 rounded-lg transition-colors ${
                viewAsRole
                  ? 'text-amber-400 bg-amber-500/10'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <FaUserShield size={15} />
            </button>
          </div>
        )}

        <div className={`flex items-center gap-2 ${isCollapsed ? 'md:flex-col' : ''}`}>
          <div
            className="w-9 h-9 rounded-full bg-slate-700 text-slate-300 flex items-center justify-center font-bold text-sm shrink-0"
            title={userData?.nama || currentUser?.email || ''}
          >
            {(userData?.nama || currentUser?.email || 'U')[0].toUpperCase()}
          </div>
          <div className={`flex-1 min-w-0 ${sembunyiLipat}`}>
            <p className="text-xs font-bold text-slate-200 truncate">
              {userData?.nama || currentUser?.email}
            </p>
            <p
              className={`text-[10px] truncate ${viewAsRole ? 'text-amber-400 font-semibold' : 'text-slate-500'}`}
            >
              {userRole || 'Pegawai'}
              {viewAsRole ? ' · mode jelajah' : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={toggleDarkMode}
            title={isDark ? 'Ganti ke mode terang' : 'Ganti ke mode gelap'}
            aria-label={isDark ? 'Ganti ke mode terang' : 'Ganti ke mode gelap'}
            className={`${tombolIkon} hover:text-amber-300 hover:bg-slate-800`}
          >
            {isDark ? <FaSun size={14} /> : <FaMoon size={14} />}
          </button>
          {/* Kembali ke Portal SSO (keluar akun ada di Portal) */}
          <Link
            to="/"
            title="Kembali ke Portal SSO"
            aria-label="Kembali ke Portal SSO"
            className={`${tombolIkon} hover:text-white hover:bg-slate-800`}
          >
            <FaThLarge size={14} />
          </Link>
        </div>
      </div>
    </nav>
  );
}
