import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Bell,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Database,
  GraduationCap,
  Megaphone,
  MessageSquarePlus,
  NotebookPen,
  RefreshCw,
  Settings,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { ROLE_LABELS } from '../lib/constants';
import {
  checkDemoSeedStatus,
  daysUntilDeadline,
  deleteMonitoringNote,
  fetchAbsensiForRecap,
  fetchAllAnnouncements,
  fetchAllUsers,
  fetchJadwalPelajaran,
  fetchJurnalMengajar,
  fetchMonitoringNotes,
  fetchPengingatAdministrasi,
  fetchSemester,
  fetchTahunAjaran,
  saveMonitoringNote,
  seedDemoShowcaseData,
} from '../services/firestoreService';
import { fetchGuruScoped, fetchSantriScoped } from '../services/peopleService';
import {
  MAX_LEN,
  type AbsensiSantri,
  type Announcement,
  type Guru,
  type HariKerja,
  type JadwalPelajaran,
  type JurnalMengajar,
  type MasterTabKey,
  type MenuKey,
  type MonitoringNote,
  type PengingatAdministrasi,
} from '../types';
import {
  AttendanceChart30Days,
  type AttendanceDayPoint,
} from './AttendanceChart30Days';
import { Modal } from './Modal';

interface DashboardOverviewProps {
  onNavigate: (menu: MenuKey, masterTab?: MasterTabKey) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

const JS_DAY_TO_HARI: Record<number, HariKerja | null> = {
  0: null,
  1: 'Senin',
  2: 'Selasa',
  3: 'Rabu',
  4: 'Kamis',
  5: 'Jumat',
  6: 'Sabtu',
};

function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function DashboardOverview({
  onNavigate,
  onNotify,
}: DashboardOverviewProps) {
  const { profile, isAdmin, isKepalaSekolah, user } = useAuth();
  const isLeaderOrAdmin = isAdmin || isKepalaSekolah;

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [santriAktif, setSantriAktif] = useState(0);
  const [guruAktif, setGuruAktif] = useState(0);
  const [pendingUsers, setPendingUsers] = useState(0);
  const [activeTA, setActiveTA] = useState('Belum diatur');
  const [activeSem, setActiveSem] = useState('Belum diatur');

  const [jurnalList, setJurnalList] = useState<JurnalMengajar[]>([]);
  const [absensiList, setAbsensiList] = useState<AbsensiSantri[]>([]);
  const [jadwalList, setJadwalList] = useState<JadwalPelajaran[]>([]);
  const [guruRecords, setGuruRecords] = useState<Guru[]>([]);
  const [notes, setNotes] = useState<MonitoringNote[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [reminders, setReminders] = useState<PengingatAdministrasi[]>([]);
  const [incompleteGuruList, setIncompleteGuruList] = useState<
    Array<{ id: string; nama: string; missing: string[] }>
  >([]);

  const [demoSeeded, setDemoSeeded] = useState(true);
  const [seeding, setSeeding] = useState(false);

  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [noteForm, setNoteForm] = useState({
    judul: '',
    sasaran: 'Umum / Kurikulum',
    isi: '',
  });
  const [savingNote, setSavingNote] = useState(false);
  const [deleteNoteTarget, setDeleteNoteTarget] = useState<MonitoringNote | null>(null);
  const [deletingNote, setDeletingNote] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const uid = user?.uid || '';
      const [ta, sem, guru, santri, ann, mon, peng, jurnal, absensi, jadwal] =
        await Promise.all([
          fetchTahunAjaran(),
          fetchSemester(),
          fetchGuruScoped({ isLeaderOrAdmin, includePii: isLeaderOrAdmin }),
          fetchSantriScoped({
            isLeaderOrAdmin,
            assignedKelasIds: profile?.assignedKelasIds,
          }),
          fetchAllAnnouncements(),
          fetchMonitoringNotes(),
          fetchPengingatAdministrasi(),
          fetchJurnalMengajar({ isLeaderOrAdmin, uid }),
          fetchAbsensiForRecap(),
          fetchJadwalPelajaran(),
        ]);

      let pendingCount = 0;
      if (isLeaderOrAdmin) {
        const users = await fetchAllUsers();
        pendingCount = users.filter(
          (u) => u.role === 'pending' || u.status === 'pending',
        ).length;
      }

      if (isAdmin) {
        const alreadyDemo = await checkDemoSeedStatus();
        setDemoSeeded(alreadyDemo);
        const incomplete = guru
          .filter((g) => g.status === 'aktif')
          .map((g) => {
            const missing: string[] = [];
            if (!g.foto) missing.push('Foto');
            if (!g.nuptk) missing.push('NUPTK');
            if (!g.pendidikanTerakhir) missing.push('Pendidikan');
            return { id: g.id, nama: g.nama, missing };
          })
          .filter((item) => item.missing.length > 0);
        setIncompleteGuruList(incomplete);
      } else {
        setIncompleteGuruList([]);
      }

      setSantriAktif(santri.filter((s) => s.status === 'aktif').length);
      setGuruAktif(guru.filter((g) => g.status === 'aktif').length);
      setGuruRecords(guru);
      setPendingUsers(pendingCount);

      setActiveTA(ta.find((x) => x.status === 'aktif')?.nama || 'Belum diatur');
      setActiveSem(sem.find((x) => x.status === 'aktif')?.nama || 'Belum diatur');

      setJurnalList(jurnal);
      setAbsensiList(
        isLeaderOrAdmin
          ? absensi
          : absensi.filter((a) => a.ownerId === uid || a.guruUid === uid),
      );
      setJadwalList(jadwal);
      setAnnouncements(ann.slice(0, 4));
      setNotes(mon);

      const relevantReminders = peng.filter((p) => {
        if (p.selesai) return false;
        return (
          isLeaderOrAdmin ||
          !p.targetGuruUid ||
          p.targetGuruUid === uid
        );
      });
      setReminders(relevantReminders);
    } catch {
      setLoadError(
        'Maaf, data dashboard belum dapat dimuat saat ini. Periksa koneksi internet Anda lalu coba lagi.',
      );
    } finally {
      setLoading(false);
    }
  }, [isAdmin, isLeaderOrAdmin, profile?.assignedKelasIds, user?.uid]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Jurnal bulan berjalan (role-scoped otomatis dari fetchJurnalMengajar)
  const currentMonth = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }, []);

  const currentMonthLabel = useMemo(
    () =>
      new Date().toLocaleDateString('id-ID', {
        month: 'long',
        year: 'numeric',
      }),
    [],
  );

  const jurnalBulanIni = useMemo(
    () => jurnalList.filter((j) => (j.tanggal || '').startsWith(currentMonth)).length,
    [jurnalList, currentMonth],
  );

  // Titik data grafik kehadiran 30 hari terakhir
  const attendance30Days = useMemo<{
    points: AttendanceDayPoint[];
    percentage: number | null;
    totalHadir: number;
    totalEntries: number;
  }>(() => {
    const today = new Date();
    const bucket = new Map<
      string,
      { hadir: number; izin: number; sakit: number; alpa: number; total: number }
    >();

    absensiList.forEach((a) => {
      if (!a.tanggal) return;
      const cur = bucket.get(a.tanggal) || {
        hadir: 0,
        izin: 0,
        sakit: 0,
        alpa: 0,
        total: 0,
      };
      cur.total += 1;
      if (a.status === 'H') cur.hadir += 1;
      else if (a.status === 'I') cur.izin += 1;
      else if (a.status === 'S') cur.sakit += 1;
      else if (a.status === 'A') cur.alpa += 1;
      bucket.set(a.tanggal, cur);
    });

    const points: AttendanceDayPoint[] = [];
    let totalHadir = 0;
    let totalEntries = 0;

    for (let offset = 29; offset >= 0; offset -= 1) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate());
      d.setDate(d.getDate() - offset);
      const iso = toIsoDate(d);
      const data = bucket.get(iso) || {
        hadir: 0,
        izin: 0,
        sakit: 0,
        alpa: 0,
        total: 0,
      };
      totalHadir += data.hadir;
      totalEntries += data.total;
      points.push({
        isoDate: iso,
        label: d.toLocaleDateString('id-ID', {
          day: 'numeric',
          month: 'short',
        }),
        shortDay: String(d.getDate()),
        ...data,
        pct: data.total > 0 ? Math.round((data.hadir / data.total) * 100) : null,
      });
    }

    return {
      points,
      percentage:
        totalEntries > 0 ? Math.round((totalHadir / totalEntries) * 1000) / 10 : null,
      totalHadir,
      totalEntries,
    };
  }, [absensiList]);

  // Jadwal hari ini (role-scoped untuk Guru)
  const todayInfo = useMemo(() => {
    const now = new Date();
    const hari = JS_DAY_TO_HARI[now.getDay()];
    const tanggalLengkap = now.toLocaleDateString('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    return { hari, tanggalLengkap };
  }, []);

  const matchedGuruId = useMemo(() => {
    if (profile?.guruId) return profile.guruId;
    const email = (profile?.email || user?.email || '').toLowerCase();
    const name = (profile?.displayName || user?.displayName || '').toLowerCase();
    const byUid = guruRecords.find((g) => g.userUid && g.userUid === user?.uid);
    if (byUid) return byUid.id;
    const byEmail = guruRecords.find((g) => email && (g.email || '').toLowerCase() === email);
    if (byEmail) return byEmail.id;
    const byName = guruRecords.find((g) => name && g.nama.toLowerCase().includes(name));
    return byName?.id || '';
  }, [profile, user, guruRecords]);

  const jadwalHariIni = useMemo(() => {
    if (!todayInfo.hari) return [];
    const todaySlots = jadwalList.filter((j) => j.hari === todayInfo.hari);
    const scoped = isLeaderOrAdmin
      ? todaySlots
      : todaySlots.filter(
          (j) =>
            (matchedGuruId && j.guruId === matchedGuruId) ||
            (profile?.displayName &&
              j.guruNama.toLowerCase().includes(profile.displayName.toLowerCase())),
        );
    return scoped.sort((a, b) => a.jamKe - b.jamKe);
  }, [jadwalList, todayInfo.hari, isLeaderOrAdmin, matchedGuruId, profile?.displayName]);

  const urgentReminders = useMemo(
    () => reminders.filter((r) => daysUntilDeadline(r.tenggat) < 3),
    [reminders],
  );

  const handleSeedDemo = async () => {
    setSeeding(true);
    try {
      const ok = await seedDemoShowcaseData(
        profile?.displayName || user?.displayName || 'Admin',
      );
      if (ok) {
        onNotify(
          'success',
          'Data contoh lengkap berhasil dimuat. Semua menu dan grafik siap dicoba!',
        );
        setDemoSeeded(true);
        await loadData();
      } else {
        onNotify('error', 'Data contoh lengkap sudah pernah dimuat sebelumnya.');
        setDemoSeeded(true);
      }
    } catch {
      onNotify(
        'error',
        'Data contoh belum berhasil dimuat. Pastikan Anda masuk sebagai Admin.',
      );
    } finally {
      setSeeding(false);
    }
  };

  const handleSaveNote = async (e: FormEvent) => {
    e.preventDefault();
    if (!isLeaderOrAdmin) return;
    setSavingNote(true);
    try {
      await saveMonitoringNote(
        noteForm,
        profile?.displayName || user?.displayName || 'Pimpinan',
        isAdmin ? 'admin' : 'kepala_sekolah',
      );
      setNoteForm({ judul: '', sasaran: 'Umum / Kurikulum', isi: '' });
      setNoteModalOpen(false);
      onNotify('success', 'Catatan monitoring berhasil disimpan.');
      await loadData();
    } catch {
      onNotify('error', 'Gagal menyimpan catatan monitoring. Silakan coba kembali.');
    } finally {
      setSavingNote(false);
    }
  };

  const handleConfirmDeleteNote = async () => {
    if (!deleteNoteTarget) return;
    setDeletingNote(true);
    try {
      await deleteMonitoringNote(deleteNoteTarget.id);
      onNotify('success', 'Catatan monitoring berhasil dihapus.');
      setDeleteNoteTarget(null);
      await loadData();
    } catch {
      onNotify('error', 'Gagal menghapus catatan. Silakan coba kembali.');
    } finally {
      setDeletingNote(false);
    }
  };

  const kpiCards = [
    {
      label: 'Jumlah Santri Aktif',
      value: santriAktif,
      hint: isLeaderOrAdmin ? 'Seluruh santri terdaftar' : 'Total santri sekolah',
      icon: GraduationCap,
      onClick: () => onNavigate('data-santri'),
      accent: 'text-[#14532d]',
    },
    {
      label: 'Jumlah Guru & Asatidz',
      value: guruAktif,
      hint: 'Tenaga pendidik aktif',
      icon: Users,
      onClick: () => onNavigate(isLeaderOrAdmin ? 'data-guru' : 'profil-saya'),
      accent: 'text-[#14532d]',
    },
    {
      label: isLeaderOrAdmin ? 'Jurnal Bulan Ini' : 'Jurnal Saya Bulan Ini',
      value: jurnalBulanIni,
      hint: currentMonthLabel,
      icon: NotebookPen,
      onClick: () => onNavigate('jurnal-mengajar'),
      accent: 'text-[#16a34a]',
    },
    {
      label: isLeaderOrAdmin ? 'Kehadiran (30 Hari)' : 'Kehadiran Kelas Saya',
      value:
        attendance30Days.percentage !== null
          ? `${attendance30Days.percentage}%`
          : '-',
      hint:
        attendance30Days.totalEntries > 0
          ? `${attendance30Days.totalHadir} hadir dari ${attendance30Days.totalEntries} catatan`
          : 'Belum ada data 30 hari terakhir',
      icon: ClipboardCheck,
      onClick: () => onNavigate('absensi-santri'),
      accent:
        attendance30Days.percentage === null
          ? 'text-[#14532d]'
          : attendance30Days.percentage >= 90
            ? 'text-[#16a34a]'
            : attendance30Days.percentage >= 75
              ? 'text-[#ca8a04]'
              : 'text-red-600',
    },
  ];

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Greeting Banner */}
      <section className="rounded-2xl bg-[#14532d] text-white p-5 sm:p-7 islamic-pattern shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#fde68a] tracking-wide">
              Tahun Ajaran {activeTA} &middot; Semester {activeSem}
            </p>
            <h2 className="mt-1.5 font-display text-xl sm:text-2xl font-bold text-white">
              Assalamu&apos;alaikum, {profile?.displayName || 'Pengguna'}
            </h2>
            <p className="mt-1.5 text-sm text-[#dcfce7]">
              {isLeaderOrAdmin
                ? `Ringkasan seluruh sekolah (${profile?.role ? ROLE_LABELS[profile.role] : 'Pimpinan'}).`
                : 'Ringkasan aktivitas mengajar, jadwal, dan kehadiran santri Anda.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate(isLeaderOrAdmin ? 'monitoring-administrasi' : 'jurnal-mengajar')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <Settings className="h-4 w-4" />
              {isLeaderOrAdmin ? 'Monitoring Guru' : 'Isi Jurnal Mengajar'}
            </button>
            {isAdmin && pendingUsers > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('pengaturan', 'pengguna')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#ca8a04] hover:bg-[#a16207] text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                <UserCheck className="h-4 w-4" />
                {pendingUsers} Akun Menunggu
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Friendly Error Banner */}
      {loadError && (
        <section className="rounded-2xl bg-red-50 border border-red-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-sm text-[#991b1b]">
            <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
            <p>{loadError}</p>
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-red-200 text-xs font-semibold text-[#991b1b] hover:bg-red-100 cursor-pointer shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Coba Lagi
          </button>
        </section>
      )}

      {/* Admin Demo Showcase Seed Banner */}
      {isAdmin && !loading && !demoSeeded && (
        <section className="rounded-2xl bg-[#fef9c3]/65 border border-[#ca8a04]/35 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Database className="h-5 w-5 text-[#ca8a04] shrink-0 mt-0.5" />
            <div>
              <h3 className="font-display text-sm font-semibold text-[#14532d]">
                Muat Data Contoh Lengkap untuk Uji Coba
              </h3>
              <p className="text-xs sm:text-sm text-[#526358] mt-0.5">
                Isi otomatis contoh data santri, guru, jadwal hari ini, jurnal bulan ini,
                absensi 30 hari terakhir, pengingat, program kurikulum, database modul, dan data kelas 6.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleSeedDemo()}
            disabled={seeding}
            className="px-4 py-2.5 rounded-xl bg-[#14532d] hover:bg-[#0f3f22] disabled:opacity-60 text-white text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            {seeding ? 'Memuat Data Contoh...' : 'Muat Data Contoh'}
          </button>
        </section>
      )}

      {/* Urgent Deadlines Alert Banner (< 3 hari atau terlewat) */}
      {!loading && urgentReminders.length > 0 && (
        <section className="rounded-2xl bg-amber-50 border border-[#ca8a04]/40 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-5 w-5 text-[#ca8a04] shrink-0 mt-0.5" />
            <div>
              <p className="font-display text-sm font-bold text-[#14532d]">
                {urgentReminders.length} pengingat tenggat mendekat atau terlewat
              </p>
              <p className="text-xs text-[#526358] mt-0.5">
                Segera selesaikan administrasi yang jatuh tempo kurang dari 3 hari.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('administrasi-guru')}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#ca8a04] hover:bg-[#a16207] text-white text-xs font-semibold cursor-pointer shrink-0"
          >
            <Bell className="h-3.5 w-3.5" />
            Lihat Semua Pengingat
          </button>
        </section>
      )}

      {/* Admin Reminder: Data Guru Belum Lengkap */}
      {isAdmin && !loading && incompleteGuruList.length > 0 && (
        <section className="rounded-2xl bg-[#eefbf3] border border-[#16a34a]/30 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Users className="h-5 w-5 text-[#15803d] shrink-0 mt-0.5" />
            <div>
              <p className="font-display text-sm font-bold text-[#14532d]">
                {incompleteGuruList.length} data guru belum lengkap (foto, NUPTK, atau pendidikan kosong)
              </p>
              <p className="text-xs text-[#526358] mt-0.5">
                {incompleteGuruList
                  .slice(0, 3)
                  .map((g) => `${g.nama} (${g.missing.join(', ')})`)
                  .join(' · ')}
                {incompleteGuruList.length > 3
                  ? ` · +${incompleteGuruList.length - 3} lainnya`
                  : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('data-guru')}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#14532d] hover:bg-[#0f3f22] text-white text-xs font-semibold cursor-pointer shrink-0"
          >
            Lengkapi Data Guru
          </button>
        </section>
      )}

      {/* 4 Kartu Statistik Utama */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={card.onClick}
              className="group text-left bg-white rounded-2xl shadow-sm border border-[#14532d]/10 p-5 hover:border-[#16a34a]/45 hover:shadow-md transition-all cursor-pointer"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#526358] truncate">
                    {card.label}
                  </p>
                  {loading ? (
                    <div className="mt-2 h-8 w-20 rounded-lg bg-[#eefbf3] animate-pulse" />
                  ) : (
                    <p className={`mt-2 font-display text-3xl font-bold tabular-nums ${card.accent}`}>
                      {card.value}
                    </p>
                  )}
                </div>
                <div className="h-10 w-10 rounded-xl bg-[#dcfce7] text-[#14532d] flex items-center justify-center group-hover:bg-[#16a34a] group-hover:text-white transition-colors shrink-0">
                  <Icon className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-3 text-xs text-[#526358] truncate">{card.hint}</p>
            </button>
          );
        })}
      </section>

      {/* Grafik Kehadiran 30 Hari + Jadwal Hari Ini */}
      <section className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7">
          <AttendanceChart30Days
            points={attendance30Days.points}
            loading={loading}
            scopeLabel={
              isLeaderOrAdmin
                ? 'Persentase kehadiran santri seluruh sekolah (Hadir ÷ total catatan harian)'
                : 'Persentase kehadiran santri pada kelas yang Anda catat'
            }
          />
        </div>

        {/* Jadwal Hari Ini */}
        <div className="lg:col-span-5 bg-white rounded-2xl shadow-sm border border-[#14532d]/10 overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-[#14532d]/10 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h3 className="font-display text-base font-semibold text-[#14532d] flex items-center gap-2">
                <CalendarClock className="h-4 w-4 text-[#16a34a]" />
                Jadwal Hari Ini
              </h3>
              <p className="text-xs text-[#526358] mt-0.5 truncate">
                {todayInfo.tanggalLengkap}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('jadwal-pengganti')}
              className="text-xs font-semibold text-[#16a34a] hover:text-[#14532d] cursor-pointer whitespace-nowrap"
            >
              Lihat Semua
            </button>
          </div>
          <div className="p-5 flex-1">
            {loading ? (
              <div className="space-y-3">
                <div className="h-14 rounded-xl bg-[#eefbf3] animate-pulse" />
                <div className="h-14 rounded-xl bg-[#eefbf3] animate-pulse" />
                <div className="h-14 rounded-xl bg-[#eefbf3] animate-pulse" />
              </div>
            ) : !todayInfo.hari ? (
              <div className="py-8 text-center">
                <CalendarDays className="h-8 w-8 text-[#16a34a]/50 mx-auto" />
                <p className="mt-2 text-sm font-medium text-[#14532d]">
                  Hari Ahad — Libur Kegiatan Belajar
                </p>
                <p className="text-xs text-[#526358] mt-1">
                  Jadwal pelajaran aktif kembali pada hari Senin.
                </p>
              </div>
            ) : jadwalHariIni.length === 0 ? (
              <div className="py-8 text-center">
                <CalendarClock className="h-8 w-8 text-[#14532d]/35 mx-auto" />
                <p className="mt-2 text-sm font-medium text-[#14532d]">
                  Belum ada jadwal hari {todayInfo.hari}
                </p>
                <p className="text-xs text-[#526358] mt-1">
                  {isLeaderOrAdmin
                    ? 'Atur jadwal mingguan di menu Jadwal & Guru Pengganti.'
                    : 'Tidak ada jadwal mengajar yang tercatat untuk akun Anda hari ini.'}
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {jadwalHariIni.slice(0, 6).map((j) => (
                  <div
                    key={j.id}
                    className="flex items-start gap-3 p-3 rounded-xl bg-[#f8faf5] border border-[#14532d]/10"
                  >
                    <div className="px-2.5 py-1.5 rounded-lg bg-[#dcfce7] text-[#14532d] text-xs font-bold tabular-nums shrink-0 text-center">
                      Jam {j.jamKe}
                      {(j.waktuMulai || j.waktuSelesai) && (
                        <span className="block text-[10px] font-medium text-[#15803d]">
                          {j.waktuMulai || ''}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#14532d] truncate">
                        {j.mapelNama}
                      </p>
                      <p className="text-xs text-[#526358] truncate mt-0.5">
                        {j.kelasNama}
                        {j.ruangan ? ` · ${j.ruangan}` : ''}
                      </p>
                      {isLeaderOrAdmin && (
                        <p className="text-[11px] text-[#15803d] truncate mt-0.5">
                          {j.guruNama}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
                {jadwalHariIni.length > 6 && (
                  <p className="text-xs text-center text-[#526358] pt-1">
                    +{jadwalHariIni.length - 6} sesi lainnya hari ini
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Daftar Pengingat Tenggat + Catatan Monitoring + Pengumuman */}
      <section className="grid lg:grid-cols-12 gap-6">
        {/* Daftar Pengingat Tenggat */}
        <div className="lg:col-span-5 bg-white rounded-2xl shadow-sm border border-[#14532d]/10 overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-[#14532d]/10 flex items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold text-[#14532d] flex items-center gap-2">
                <Bell className="h-4 w-4 text-[#ca8a04]" />
                Daftar Pengingat Tenggat
              </h3>
              <p className="text-xs text-[#526358] mt-0.5">
                Batas pengumpulan administrasi yang aktif
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('administrasi-guru')}
              className="text-xs font-semibold text-[#16a34a] hover:text-[#14532d] cursor-pointer whitespace-nowrap"
            >
              Kelola
            </button>
          </div>
          <div className="p-5 flex-1">
            {loading ? (
              <div className="space-y-3">
                <div className="h-14 rounded-xl bg-[#eefbf3] animate-pulse" />
                <div className="h-14 rounded-xl bg-[#eefbf3] animate-pulse" />
              </div>
            ) : reminders.length === 0 ? (
              <div className="py-8 text-center">
                <CheckCircle2 className="h-8 w-8 text-[#16a34a]/50 mx-auto" />
                <p className="mt-2 text-sm font-medium text-[#14532d]">
                  Tidak ada tenggat aktif
                </p>
                <p className="text-xs text-[#526358] mt-1">
                  Semua pengingat administrasi telah terselesaikan.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {reminders.slice(0, 5).map((rem) => {
                  const diff = daysUntilDeadline(rem.tenggat);
                  const isOverdue = diff < 0;
                  const isUrgent = diff >= 0 && diff < 3;
                  const statusTxt = isOverdue
                    ? `Terlewat ${Math.abs(diff)} hr`
                    : diff === 0
                      ? 'Hari ini'
                      : `Sisa ${diff} hr`;
                  return (
                    <div
                      key={rem.id}
                      className={`rounded-xl border px-3.5 py-3 text-xs ${
                        isOverdue
                          ? 'bg-red-50/70 border-red-200'
                          : isUrgent
                            ? 'bg-amber-50/80 border-[#ca8a04]/40'
                            : 'bg-[#f8faf5] border-[#14532d]/10'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-semibold text-[#14532d] leading-snug">
                          {rem.judul}
                        </p>
                        <span
                          className={`inline-flex items-center gap-1 font-bold shrink-0 tabular-nums ${
                            isOverdue
                              ? 'text-red-700'
                              : isUrgent
                                ? 'text-[#a16207]'
                                : 'text-[#15803d]'
                          }`}
                        >
                          <Clock className="h-3 w-3" />
                          {statusTxt}
                        </span>
                      </div>
                      <p className="text-[#526358] mt-1">
                        {rem.kategori} &middot; {rem.targetGuruNama || 'Semua Guru'} &middot;{' '}
                        <span className="tabular-nums">{rem.tenggat}</span>
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Catatan Monitoring Kurikulum */}
        <div className="lg:col-span-7 bg-white rounded-2xl shadow-sm border border-[#14532d]/10 overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-[#14532d]/10 flex items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold text-[#14532d]">
                Catatan Monitoring Kurikulum
              </h3>
              <p className="text-xs text-[#526358] mt-0.5">
                Arahan dan evaluasi dari Kepala Sekolah / Waka Kurikulum &amp; Admin
              </p>
            </div>
            {isLeaderOrAdmin && (
              <button
                type="button"
                onClick={() => setNoteModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <MessageSquarePlus className="h-3.5 w-3.5" />
                Tambah Catatan
              </button>
            )}
          </div>

          <div className="p-5 flex-1">
            {loading ? (
              <div className="space-y-3">
                <div className="h-16 rounded-xl bg-[#eefbf3] animate-pulse" />
                <div className="h-16 rounded-xl bg-[#eefbf3] animate-pulse" />
              </div>
            ) : notes.length === 0 ? (
              <div className="py-8 text-center">
                <CalendarDays className="h-8 w-8 text-[#14532d]/35 mx-auto" />
                <p className="mt-2 text-sm font-medium text-[#14532d]">
                  Belum ada catatan monitoring
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#14532d]/10">
                {notes.slice(0, 5).map((n) => (
                  <div key={n.id} className="py-3.5 first:pt-0 last:pb-0">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h4 className="font-display text-sm font-semibold text-[#14532d]">
                          {n.judul}
                        </h4>
                        <p className="text-xs text-[#526358] mt-0.5">
                          Sasaran: {n.sasaran} &middot; {n.authorName}
                        </p>
                      </div>
                      {(isAdmin || (isKepalaSekolah && n.authorId === user?.uid)) && (
                        <button
                          type="button"
                          onClick={() => setDeleteNoteTarget(n)}
                          aria-label="Hapus catatan"
                          className="p-1.5 rounded-lg text-[#526358] hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer shrink-0"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                    <p className="mt-1.5 text-sm text-[#3b4d42] leading-relaxed">
                      {n.isi}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Pengumuman Sekolah Terbaru */}
      <section className="bg-white rounded-2xl shadow-sm border border-[#14532d]/10 overflow-hidden">
        <div className="px-5 py-4 border-b border-[#14532d]/10 flex items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-semibold text-[#14532d] flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-[#16a34a]" />
              Pengumuman Sekolah Terbaru
            </h3>
          </div>
          {isLeaderOrAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('pengaturan', 'pengumuman')}
              className="text-xs font-semibold text-[#16a34a] hover:text-[#14532d] cursor-pointer whitespace-nowrap"
            >
              Kelola Pengumuman
            </button>
          )}
        </div>
        <div className="p-5">
          {loading ? (
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="h-20 rounded-xl bg-[#eefbf3] animate-pulse" />
              <div className="h-20 rounded-xl bg-[#eefbf3] animate-pulse" />
            </div>
          ) : announcements.length === 0 ? (
            <p className="py-6 text-center text-sm text-[#526358]">
              Belum ada pengumuman sekolah.
            </p>
          ) : (
            <div className="grid sm:grid-cols-2 gap-4">
              {announcements.map((a) => (
                <div
                  key={a.id}
                  className="rounded-xl bg-[#f8faf5] border border-[#14532d]/10 p-4"
                >
                  <div className="flex items-center gap-2 text-xs text-[#526358]">
                    <span className="font-semibold text-[#ca8a04]">{a.kategori}</span>
                    <span aria-hidden="true">&middot;</span>
                    <span className="tabular-nums">{a.tanggal}</span>
                    {!a.aktif && (
                      <>
                        <span aria-hidden="true">&middot;</span>
                        <span className="text-amber-700 font-medium">Draf</span>
                      </>
                    )}
                  </div>
                  <p className="mt-1 font-display text-sm font-semibold text-[#14532d]">
                    {a.judul}
                  </p>
                  <p className="mt-1 text-xs text-[#3b4d42] line-clamp-2">{a.isi}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Modal Tambah Catatan Monitoring */}
      <Modal
        open={noteModalOpen}
        onClose={() => !savingNote && setNoteModalOpen(false)}
        title="Tambah Catatan Monitoring"
        subtitle="Catatan ini dapat dibaca oleh seluruh staf yang telah disetujui."
      >
        <form onSubmit={handleSaveNote} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#3b4d42] mb-1">
              Judul Catatan
            </label>
            <input
              type="text"
              required
              minLength={3}
              maxLength={MAX_LEN.noteJudul}
              value={noteForm.judul}
              onChange={(e) => setNoteForm((p) => ({ ...p, judul: e.target.value }))}
              placeholder="Contoh: Pemeriksaan Data Kelas 6"
              className="w-full px-3.5 py-2 rounded-xl border border-[#14532d]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 focus:border-[#16a34a]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#3b4d42] mb-1">
              Sasaran Monitoring
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={MAX_LEN.noteSasaran}
              value={noteForm.sasaran}
              onChange={(e) => setNoteForm((p) => ({ ...p, sasaran: e.target.value }))}
              className="w-full px-3.5 py-2 rounded-xl border border-[#14532d]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 focus:border-[#16a34a]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#3b4d42] mb-1">
              Isi Catatan
            </label>
            <textarea
              required
              minLength={5}
              maxLength={MAX_LEN.noteIsi}
              rows={4}
              value={noteForm.isi}
              onChange={(e) => setNoteForm((p) => ({ ...p, isi: e.target.value }))}
              placeholder="Tuliskan arahan, temuan, atau evaluasi..."
              className="w-full px-3.5 py-2 rounded-xl border border-[#14532d]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 focus:border-[#16a34a]"
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              disabled={savingNote}
              onClick={() => setNoteModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-[#14532d]/20 text-sm font-medium text-[#14532d] hover:bg-[#dcfce7]/50 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingNote}
              className="px-5 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
            >
              {savingNote ? 'Menyimpan...' : 'Simpan Catatan'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Konfirmasi Hapus Catatan Monitoring */}
      <Modal
        open={Boolean(deleteNoteTarget)}
        onClose={() => !deletingNote && setDeleteNoteTarget(null)}
        title="Hapus Catatan Monitoring"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-[#526358]">
            Apakah Anda yakin ingin menghapus catatan{' '}
            <span className="font-semibold text-[#14532d]">
              {deleteNoteTarget?.judul}
            </span>
            ? Tindakan ini tidak dapat dibatalkan.
          </p>
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              disabled={deletingNote}
              onClick={() => setDeleteNoteTarget(null)}
              className="px-4 py-2 rounded-xl border border-[#14532d]/20 text-sm font-medium text-[#526358] hover:bg-[#f8faf5] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={deletingNote}
              onClick={() => void handleConfirmDeleteNote()}
              className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
            >
              {deletingNote ? 'Menghapus...' : 'Ya, Hapus'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
