import { useEffect, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  ChevronRight,
  LogIn,
  Mail,
  MapPin,
  Megaphone,
  Phone,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { SCHOOL_INFO } from '../lib/constants';
import {
  fetchPublicAnnouncements,
  fetchPublicStats,
} from '../services/firestoreService';
import type { Announcement, PublicStats } from '../types';
import { BrandLogo } from './BrandLogo';

export function LandingPage() {
  const { signInWithGoogle, signingIn, authError } = useAuth();
  const [stats, setStats] = useState<PublicStats | null>(null);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loadingPublic, setLoadingPublic] = useState(true);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [studyImgFailed, setStudyImgFailed] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      const [s, a] = await Promise.all([
        fetchPublicStats(),
        fetchPublicAnnouncements(),
      ]);
      if (!active) return;
      setStats(s);
      setAnnouncements(a);
      setLoadingPublic(false);
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const formatDate = (iso: string) => {
    if (!iso) return '-';
    const d = new Date(`${iso}T00:00:00`);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#f8faf5] text-[#17281e]">
      {/* Top Bar: Clean 3-Zone Header */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-[#14532d]/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          <a
            href="#beranda"
            className="flex items-center gap-3 whitespace-nowrap shrink-0"
          >
            <BrandLogo size="sm" />
            <span className="font-display text-base sm:text-lg font-semibold text-[#14532d] tracking-tight">
              SDIQU Al Bahjah Cirebon
            </span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#375142]">
            <a
              href="#beranda"
              className="hover:text-[#14532d] transition-colors whitespace-nowrap shrink-0"
            >
              Beranda
            </a>
            <a
              href="#statistik"
              className="hover:text-[#14532d] transition-colors whitespace-nowrap shrink-0"
            >
              Statistik
            </a>
            <a
              href="#profil"
              className="hover:text-[#14532d] transition-colors whitespace-nowrap shrink-0"
            >
              Profil
            </a>
            <a
              href="#pengumuman"
              className="hover:text-[#14532d] transition-colors whitespace-nowrap shrink-0"
            >
              Pengumuman
            </a>
          </nav>

          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            disabled={signingIn}
            className="inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-lg bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-60 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
          >
            <LogIn className="h-4 w-4" />
            {signingIn ? 'Memproses...' : 'Masuk'}
          </button>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Banner */}
        <section
          id="beranda"
          className="relative bg-[#14532d] text-white overflow-hidden islamic-pattern"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-20">
            <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
              <div className="lg:col-span-7 flex flex-col justify-center animate-fade-up">
                <p className="text-sm font-medium text-[#fde68a] tracking-wide mb-3">
                  Portal Resmi Kurikulum & Administrasi Madrasah
                </p>
                <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold leading-tight text-white [text-wrap:balance]">
                  SIM Kurikulum SDIQU Al Bahjah Cirebon
                </h1>
                <p className="mt-5 text-base sm:text-lg text-[#dcfce7] leading-relaxed max-w-2xl">
                  Sistem Informasi Kurikulum dan Administrasi Guru terpadu untuk
                  mendukung pengelolaan data master santri, guru, kelas, mata
                  pelajaran, serta pemantauan mutu pembelajaran di lingkungan
                  pondok pesantren.
                </p>

                {authError && (
                  <div className="mt-5 rounded-xl bg-red-950/60 border border-red-300/40 px-4 py-3 text-sm text-red-100 max-w-xl">
                    {authError}
                  </div>
                )}

                <div className="mt-8 flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={() => void signInWithGoogle()}
                    disabled={signingIn}
                    className="inline-flex items-center gap-2.5 px-6 py-3 rounded-lg bg-[#ca8a04] hover:bg-[#a16207] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer shadow-md"
                  >
                    <LogIn className="h-4 w-4" />
                    {signingIn ? 'Menghubungkan...' : 'Masuk dengan Google'}
                  </button>
                  <a
                    href="#pengumuman"
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-white/10 hover:bg-white/20 text-white text-sm font-medium border border-white/25 transition-colors"
                  >
                    Lihat Pengumuman
                    <ChevronRight className="h-4 w-4" />
                  </a>
                </div>

                <div className="mt-8 pt-6 border-t border-white/15 flex flex-wrap gap-x-6 gap-y-2 text-xs sm:text-sm text-[#dcfce7]/90">
                  <span>{SCHOOL_INFO.subtitle}</span>
                  <span aria-hidden="true">·</span>
                  <span>Cirebon, Jawa Barat</span>
                </div>
              </div>

              <div className="lg:col-span-5 flex">
                <div className="relative w-full min-h-[260px] lg:min-h-[360px] rounded-2xl overflow-hidden shadow-2xl ring-1 ring-white/20 bg-[#0f3f22]">
                  {!heroImgFailed ? (
                    <img
                      src={SCHOOL_INFO.heroImage}
                      alt="Lingkungan gedung dan halaman SDIQU Al Bahjah Cirebon"
                      referrerPolicy="no-referrer"
                      onError={() => setHeroImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center islamic-pattern">
                      <BrandLogo size="lg" />
                      <p className="mt-4 font-display text-lg font-semibold text-white">
                        {SCHOOL_INFO.name}
                      </p>
                      <p className="mt-1 text-sm text-[#dcfce7]">
                        {SCHOOL_INFO.motto}
                      </p>
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#0f3f22]/85 via-[#0f3f22]/40 to-transparent flex items-end p-5">
                    <p className="text-sm text-white/95 font-medium">
                      {SCHOOL_INFO.motto}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Concise School Statistics Strip (Public Aggregate Only - No Santri PII) */}
        <section
          id="statistik"
          className="relative z-10 -mt-8 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8"
        >
          <div className="bg-white rounded-2xl shadow-md border border-[#14532d]/10 grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#14532d]/10">
            {[
              {
                label: 'Santri Aktif',
                value: loadingPublic ? '...' : stats ? String(stats.totalSantri) : '0',
                meta: stats ? 'Data terverifikasi' : 'Belum disinkronkan',
              },
              {
                label: 'Guru & Asatidz',
                value: loadingPublic ? '...' : stats ? String(stats.totalGuru) : '0',
                meta: 'Pendidik & wali kelas',
              },
              {
                label: 'Rombongan Belajar',
                value: loadingPublic ? '...' : stats ? String(stats.totalKelas) : '0',
                meta: 'Tingkat kelas 1 – 6',
              },
              {
                label: 'Tahun Ajaran Aktif',
                value: loadingPublic ? '...' : stats?.tahunAjaranAktif || '2025/2026',
                meta: stats ? `Semester ${stats.semesterAktif}` : 'Kalender akademik',
              },
            ].map((item) => (
              <div key={item.label} className="p-6 text-center sm:text-left">
                <p className="text-xs font-medium text-[#526358] tracking-wide">
                  {item.label}
                </p>
                <p className="mt-2 font-display text-2xl sm:text-3xl font-bold text-[#14532d] tabular-nums">
                  {item.value}
                </p>
                <p className="mt-1 text-xs text-[#526358]">{item.meta}</p>
              </div>
            ))}
          </div>
        </section>

        {/* School Profile & Curriculum Governance */}
        <section
          id="profil"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20"
        >
          <div className="grid lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            <div className="lg:col-span-5">
              <div className="rounded-2xl overflow-hidden shadow-sm border border-[#14532d]/10 aspect-[4/3] bg-[#dcfce7]/40">
                {!studyImgFailed ? (
                  <img
                    src={SCHOOL_INFO.studyHallImage}
                    alt="Ruang belajar dan halaqah tahfidz SDIQU Al Bahjah Cirebon"
                    referrerPolicy="no-referrer"
                    onError={() => setStudyImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center islamic-pattern-light">
                    <BookOpen className="h-10 w-10 text-[#14532d]" />
                    <p className="mt-3 text-sm font-medium text-[#14532d]">
                      Ruang Halaqah & Literasi Quran
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-7">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#14532d] [text-wrap:balance]">
                Tata Kelola Kurikulum & Administrasi yang Tertib
              </h2>
              <p className="mt-4 text-[15px] sm:text-base text-[#3b4d42] leading-relaxed">
                Platform ini dirancang khusus untuk mendukung aktivitas akademik
                di SDIQU Al Bahjah Cirebon—memadukan kurikulum nasional, diniyah,
                serta program tahfidzul Quran dalam satu ruang kerja digital
                yang rapi dan mudah diakses melalui laptop maupun ponsel.
              </p>

              <div className="mt-8 grid sm:grid-cols-3 gap-6 border-t border-[#14532d]/10 pt-7">
                <div>
                  <Users className="h-5 w-5 text-[#16a34a]" />
                  <h3 className="mt-3 font-display text-sm font-semibold text-[#14532d]">
                    Akses Berbasis Peran
                  </h3>
                  <p className="mt-1.5 text-sm text-[#526358] leading-relaxed">
                    Pemisahan hak akses jelas bagi Admin, Kepala Sekolah/Waka
                    Kurikulum, dan Guru.
                  </p>
                </div>
                <div>
                  <ShieldCheck className="h-5 w-5 text-[#16a34a]" />
                  <h3 className="mt-3 font-display text-sm font-semibold text-[#14532d]">
                    Privasi Data Santri
                  </h3>
                  <p className="mt-1.5 text-sm text-[#526358] leading-relaxed">
                    Akun baru berstatus menunggu persetujuan dan tidak dapat
                    melihat data santri sebelum diaktifkan Admin.
                  </p>
                </div>
                <div>
                  <CalendarDays className="h-5 w-5 text-[#16a34a]" />
                  <h3 className="mt-3 font-display text-sm font-semibold text-[#14532d]">
                    Data Master Terpusat
                  </h3>
                  <p className="mt-1.5 text-sm text-[#526358] leading-relaxed">
                    Tahun ajaran, semester, kelas, mata pelajaran, guru, dan
                    santri dikelola secara sinkron.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Latest Announcements */}
        <section
          id="pengumuman"
          className="bg-white border-y border-[#14532d]/10 py-16 lg:py-20 islamic-pattern-light"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
              <div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#14532d]">
                  Pengumuman Terbaru
                </h2>
                <p className="mt-2 text-sm sm:text-base text-[#526358]">
                  Informasi resmi terkait jadwal kurikulum, administrasi guru,
                  dan agenda sekolah.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="inline-flex items-center gap-2 text-sm font-semibold text-[#16a34a] hover:text-[#14532d] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Masuk untuk melihat arsip lengkap
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {loadingPublic ? (
              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-44 rounded-2xl bg-[#eefbf3] animate-pulse"
                  />
                ))}
              </div>
            ) : announcements.length === 0 ? (
              <div className="rounded-2xl bg-[#f8faf5] border border-[#14532d]/10 p-10 text-center">
                <Megaphone className="h-8 w-8 text-[#14532d]/60 mx-auto" />
                <h3 className="mt-3 font-display text-base font-semibold text-[#14532d]">
                  Belum Ada Pengumuman Terbit
                </h3>
                <p className="mt-1.5 text-sm text-[#526358] max-w-md mx-auto">
                  Pengumuman resmi dari Admin atau Kepala Sekolah akan
                  ditampilkan pada halaman ini setelah dipublikasikan.
                </p>
              </div>
            ) : (
              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                {announcements.slice(0, 6).map((item) => (
                  <article
                    key={item.id}
                    className="flex flex-col bg-[#f8faf5] rounded-2xl border border-[#14532d]/10 p-6 hover:border-[#16a34a]/40 hover:shadow-sm transition-all"
                  >
                    <div className="flex items-center gap-2 text-xs text-[#526358]">
                      <span className="font-semibold text-[#ca8a04]">
                        {item.kategori}
                      </span>
                      <span aria-hidden="true">·</span>
                      <time className="tabular-nums">
                        {formatDate(item.tanggal)}
                      </time>
                    </div>
                    <h3 className="mt-3 font-display text-base font-semibold text-[#14532d] leading-snug">
                      {item.judul}
                    </h3>
                    <p className="mt-2.5 text-sm text-[#3b4d42] leading-relaxed line-clamp-4 flex-1">
                      {item.isi}
                    </p>
                    <p className="mt-4 pt-3 border-t border-[#14532d]/10 text-xs text-[#526358]">
                      Oleh {item.authorName}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Official School Footer */}
      <footer className="bg-[#14532d] text-[#dcfce7]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="grid md:grid-cols-12 gap-8 items-start">
            <div className="md:col-span-6">
              <div className="flex items-center gap-3">
                <BrandLogo size="md" />
                <div>
                  <h2 className="font-display text-base font-semibold text-white">
                    {SCHOOL_INFO.name}
                  </h2>
                  <p className="text-xs text-[#dcfce7]/80">
                    {SCHOOL_INFO.subtitle}
                  </p>
                </div>
              </div>
              <p className="mt-4 text-sm text-[#dcfce7]/85 max-w-md leading-relaxed">
                {SCHOOL_INFO.motto}.
              </p>
            </div>

            <div className="md:col-span-6 space-y-2.5 text-sm text-[#dcfce7]/90">
              <div className="flex items-start gap-2.5">
                <MapPin className="h-4 w-4 text-[#fde68a] shrink-0 mt-1" />
                <span>{SCHOOL_INFO.address}</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Phone className="h-4 w-4 text-[#fde68a] shrink-0" />
                <span className="tabular-nums">{SCHOOL_INFO.phone}</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Mail className="h-4 w-4 text-[#fde68a] shrink-0" />
                <span>{SCHOOL_INFO.email}</span>
              </div>
            </div>
          </div>

          <div className="mt-10 pt-6 border-t border-white/15 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#dcfce7]/75">
            <p>
              &copy; {new Date().getFullYear()} {SCHOOL_INFO.name}. Seluruh hak
              cipta dilindungi.
            </p>
            <p>Pondok Pesantren Al Bahjah · Cirebon</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
