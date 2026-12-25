import { useState, type ReactNode } from 'react';
import {
  BookOpen,
  CalendarClock,
  ClipboardCheck,
  Database,
  FileSpreadsheet,
  FolderKanban,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  NotebookPen,
  Settings,
  ShieldCheck,
  Target,
  UserCircle2,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { ROLE_LABELS, SCHOOL_INFO, SIDEBAR_MENUS } from '../lib/constants';
import type { MenuKey } from '../types';
import { BrandLogo } from './BrandLogo';

const MENU_ICONS: Record<MenuKey, typeof LayoutDashboard> = {
  dashboard: LayoutDashboard,
  'data-santri': GraduationCap,
  'data-guru': Users,
  'profil-saya': UserCircle2,
  'jurnal-mengajar': NotebookPen,
  'absensi-santri': ClipboardCheck,
  'input-nilai': FileSpreadsheet,
  'tugas-perangkat': FolderKanban,
  'jadwal-pengganti': CalendarClock,
  'administrasi-guru': BookOpen,
  'monitoring-administrasi': ShieldCheck,
  'program-kurikulum': Target,
  'database-modul': Database,
  'data-kelas-6': GraduationCap,
  pengaturan: Settings,
};

interface DashboardLayoutProps {
  activeMenu: MenuKey;
  onSelectMenu: (key: MenuKey) => void;
  children: ReactNode;
}

export function DashboardLayout({
  activeMenu,
  onSelectMenu,
  children,
}: DashboardLayoutProps) {
  const { profile, user, signOut, isAdmin, isKepalaSekolah } = useAuth();
  const isLeaderOrAdmin = isAdmin || isKepalaSekolah;
  const [drawerOpen, setDrawerOpen] = useState(false);

  const visibleMenus = SIDEBAR_MENUS.filter((m) => {
    if (m.key === 'data-guru' && !isLeaderOrAdmin) return false;
    return true;
  });

  const activeItem =
    visibleMenus.find((m) => m.key === activeMenu) || SIDEBAR_MENUS[0];

  const groups: Array<'Utama' | 'Pembelajaran' | 'Kurikulum' | 'Sistem'> = [
    'Utama',
    'Pembelajaran',
    'Kurikulum',
    'Sistem',
  ];

  const handleSelect = (key: MenuKey) => {
    onSelectMenu(key);
    setDrawerOpen(false);
  };

  const renderNav = () => (
    <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
      {groups.map((groupName) => {
        const items = visibleMenus.filter((m) => m.group === groupName);
        return (
          <div key={groupName}>
            <p className="px-3 mb-2 text-[11px] font-medium tracking-wider text-[#dcfce7]/55 uppercase">
              {groupName}
            </p>
            <div className="space-y-0.5">
              {items.map((item) => {
                const Icon = MENU_ICONS[item.key];
                const isActive = activeMenu === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handleSelect(item.key)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors text-left cursor-pointer ${
                      isActive
                        ? 'bg-[#16a34a] text-white shadow-sm'
                        : 'text-[#dcfce7]/85 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate flex-1">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </nav>
  );

  const roleText = profile?.role ? ROLE_LABELS[profile.role] : 'Staf';
  const displayName = profile?.displayName || user?.displayName || 'Pengguna';

  return (
    <div className="min-h-screen flex bg-[#f8faf5] text-[#17281e]">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#14532d] text-white z-30 border-r border-[#0f3f22]">
        <div className="h-16 px-4 flex items-center gap-3 border-b border-white/10 shrink-0">
          <BrandLogo size="sm" />
          <div className="min-w-0">
            <p className="font-display text-sm font-semibold text-white truncate">
              SIM Kurikulum
            </p>
            <p className="text-[11px] text-[#fde68a] truncate">
              SDIQU Al Bahjah
            </p>
          </div>
        </div>
        {renderNav()}
        <div className="p-3 border-t border-white/10 shrink-0">
          <button
            type="button"
            onClick={() => void signOut()}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-[#dcfce7] hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            Keluar Akun
          </button>
        </div>
      </aside>

      {/* Mobile Drawer Overlay */}
      {drawerOpen && (
        <div
          className="no-print fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-[#0f3f22]/60 backdrop-blur-[1px]"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-[#14532d] text-white flex flex-col shadow-2xl">
            <div className="h-16 px-4 flex items-center justify-between border-b border-white/10">
              <div className="flex items-center gap-2.5 min-w-0">
                <BrandLogo size="sm" />
                <div className="min-w-0">
                  <p className="font-display text-sm font-semibold text-white truncate">
                    SIM Kurikulum
                  </p>
                  <p className="text-[11px] text-[#fde68a] truncate">
                    SDIQU Al Bahjah
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Tutup menu"
                className="p-2 rounded-lg text-[#dcfce7] hover:bg-white/10 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNav()}
            <div className="p-3 border-t border-white/10">
              <button
                type="button"
                onClick={() => void signOut()}
                className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium text-[#dcfce7] hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                Keluar Akun
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 print:pl-0 flex flex-col min-w-0 min-h-screen">
        {/* Topbar */}
        <header className="no-print sticky top-0 z-20 h-16 bg-white/95 backdrop-blur border-b border-[#14532d]/10 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden p-2 -ml-2 rounded-lg text-[#14532d] hover:bg-[#dcfce7]/60 cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-base sm:text-lg font-semibold text-[#14532d] truncate">
                {activeItem.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="text-right hidden sm:block leading-tight">
              <p className="text-sm font-semibold text-[#14532d] truncate max-w-[200px]">
                {displayName}
              </p>
              <p className="text-xs text-[#526358] truncate max-w-[200px]">
                {roleText}
              </p>
            </div>
            <div className="h-9 w-9 rounded-full bg-[#dcfce7] border border-[#14532d]/15 flex items-center justify-center text-sm font-semibold text-[#14532d] overflow-hidden shrink-0">
              {profile?.photoURL ? (
                <img
                  src={profile.photoURL}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                displayName.charAt(0).toUpperCase()
              )}
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          {children}
        </main>

        {/* Official Compact Footer */}
        <footer className="no-print border-t border-[#14532d]/10 bg-white px-4 sm:px-6 lg:px-8 py-4 text-xs text-[#526358] flex flex-col sm:flex-row items-center justify-between gap-2">
          <p className="text-center sm:text-left">
            &copy; {new Date().getFullYear()} {SCHOOL_INFO.name} ·{' '}
            {SCHOOL_INFO.address}
          </p>
          <p className="shrink-0">{SCHOOL_INFO.subtitle}</p>
        </footer>
      </div>
    </div>
  );
}
