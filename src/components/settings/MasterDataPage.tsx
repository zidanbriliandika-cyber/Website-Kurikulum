import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Clock,
  GraduationCap,
  History,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import {
  deleteKelas,
  deleteMataPelajaran,
  deleteSemester,
  deleteTahunAjaran,
  DEFAULT_BOBOT_NILAI,
  fetchAllAnnouncements,
  fetchAllUsers,
  fetchBobotNilai,
  fetchKelas,
  fetchMataPelajaran,
  fetchSemester,
  fetchTahunAjaran,
  saveKelas,
  saveMataPelajaran,
  saveSemester,
  saveTahunAjaran,
  seedMissingKelas1To6,
} from '../../services/firestoreService';
import {
  DEFAULT_BEBAN_MENGAJAR,
  fetchActivityLogs,
  fetchBebanMengajarSettings,
  fetchGuruScoped,
  formatTimestampId,
  saveBebanMengajarSettings,
} from '../../services/peopleService';
import {
  MAX_LEN,
  type AcademicStatus,
  type ActivityLog,
  type Announcement,
  type BebanMengajarSettings,
  type BobotNilai,
  type Guru,
  type Kelas,
  type MasterTabKey,
  type MataPelajaran,
  type MenuKey,
  type Semester,
  type SemesterName,
  type SubjectGroup,
  type TahunAjaran,
  type UserProfile,
} from '../../types';
import { Modal } from '../Modal';
import {
  AnnouncementsManagementTab,
  BobotNilaiSettingsTab,
  ProfileSettingsTab,
  UsersManagementTab,
} from './ManagementTabs';

interface MasterDataPageProps {
  initialTab?: MasterTabKey;
  onNavigate?: (menu: MenuKey, tab?: MasterTabKey) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function MasterDataPage({
  initialTab = 'tahun-ajaran',
  onNavigate,
  onNotify,
}: MasterDataPageProps) {
  const { isAdmin, isKepalaSekolah, actor } = useAuth();
  const canAccessSensitive = isAdmin || isKepalaSekolah;
  const [activeTab, setActiveTab] = useState<MasterTabKey>(initialTab);
  const [loading, setLoading] = useState(true);
  const [seedingKelas, setSeedingKelas] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [tahunAjaranList, setTahunAjaranList] = useState<TahunAjaran[]>([]);
  const [semesterList, setSemesterList] = useState<Semester[]>([]);
  const [kelasList, setKelasList] = useState<Kelas[]>([]);
  const [mapelList, setMapelList] = useState<MataPelajaran[]>([]);
  const [guruList, setGuruList] = useState<Guru[]>([]);
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [announcementsList, setAnnouncementsList] = useState<Announcement[]>([]);
  const [bebanSettings, setBebanSettings] = useState<BebanMengajarSettings>({
    ...DEFAULT_BEBAN_MENGAJAR,
  });
  const [savingBeban, setSavingBeban] = useState(false);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [logSearch, setLogSearch] = useState('');
  const [logEntityFilter, setLogEntityFilter] = useState('semua');

  // Modal & form states
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteDialog, setDeleteDialog] = useState<{ label: string; onConfirm: () => Promise<void> } | null>(null);

  const [taForm, setTaForm] = useState({
    nama: '',
    status: 'aktif' as AcademicStatus,
    tanggalMulai: '',
    tanggalSelesai: '',
    keterangan: '',
  });
  const [semForm, setSemForm] = useState({
    nama: 'Ganjil' as SemesterName,
    tahunAjaranId: '',
    status: 'aktif' as AcademicStatus,
    tanggalMulai: '',
    tanggalSelesai: '',
  });
  const [kelasForm, setKelasForm] = useState({
    nama: '',
    tingkat: 1,
    waliKelasId: '',
    tahunAjaranId: '',
    kapasitas: 28,
    ruangan: '',
  });
  const [mapelForm, setMapelForm] = useState({
    kode: '',
    nama: '',
    kelompok: 'Diniyah' as SubjectGroup,
    kkm: 75,
    jamPerMinggu: 2,
    tingkat: 'Kelas 1-6',
  });

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const [bobotNilai, setBobotNilai] = useState<BobotNilai>({ ...DEFAULT_BOBOT_NILAI });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ta, sem, kelas, mapel, guru, ann, bobot, beban] = await Promise.all([
        fetchTahunAjaran(),
        fetchSemester(),
        fetchKelas(),
        fetchMataPelajaran(),
        fetchGuruScoped({ isLeaderOrAdmin: canAccessSensitive }),
        fetchAllAnnouncements(),
        fetchBobotNilai(),
        fetchBebanMengajarSettings(),
      ]);
      setTahunAjaranList(ta);
      setSemesterList(sem);
      setKelasList(kelas);
      setMapelList(mapel);
      setGuruList(guru);
      setAnnouncementsList(ann);
      setBobotNilai(bobot);
      setBebanSettings(beban);
      if (canAccessSensitive) {
        const [users, logs] = await Promise.all([
          fetchAllUsers().catch(() => []),
          fetchActivityLogs(200).catch(() => []),
        ]);
        setUsersList(users);
        setActivityLogs(logs);
      }
    } catch {
      onNotify('error', 'Gagal memuat Data Master dari Firestore.');
    } finally {
      setLoading(false);
    }
  }, [canAccessSensitive, onNotify]);

  const handleSaveBeban = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    if (bebanSettings.maxJam < bebanSettings.minJam) {
      onNotify('error', 'Batas maksimal JP harus lebih besar atau sama dengan minimal JP.');
      return;
    }
    setSavingBeban(true);
    try {
      await saveBebanMengajarSettings(bebanSettings.minJam, bebanSettings.maxJam, actor);
      onNotify('success', 'Pengaturan batas beban mengajar berhasil disimpan.');
      await loadAll();
    } catch {
      onNotify('error', 'Gagal menyimpan batas beban mengajar.');
    } finally {
      setSavingBeban(false);
    }
  };

  const hasMissingKelas1To6 = useMemo(() => {
    const levels = new Set(kelasList.map((k) => k.tingkat));
    return [1, 2, 3, 4, 5, 6].some((t) => !levels.has(t));
  }, [kelasList]);

  const handleSeedKelas1To6 = async () => {
    setSeedingKelas(true);
    try {
      const activeTa =
        tahunAjaranList.find((ta) => ta.status === 'aktif') || tahunAjaranList[0] || null;
      const added = await seedMissingKelas1To6(kelasList, activeTa);
      if (added > 0) {
        onNotify('success', `${added} pilihan kelas (1–6) berhasil ditambahkan.`);
        await loadAll();
      } else {
        onNotify('success', 'Kelas 1–6 sudah tersedia lengkap.');
      }
    } catch {
      onNotify('error', 'Gagal menambahkan kelas 1–6.');
    } finally {
      setSeedingKelas(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const tabs: Array<{ key: MasterTabKey; label: string; show: boolean }> = [
    { key: 'tahun-ajaran', label: 'Tahun Ajaran', show: true },
    { key: 'semester', label: 'Semester', show: true },
    { key: 'kelas', label: 'Kelas', show: true },
    { key: 'mata-pelajaran', label: 'Mata Pelajaran', show: true },
    { key: 'bobot-nilai', label: 'Bobot Nilai', show: true },
    { key: 'beban-mengajar', label: 'Beban Mengajar', show: true },
    { key: 'pengumuman', label: 'Pengumuman', show: true },
    { key: 'pengguna', label: 'Pengguna & Peran', show: isAdmin },
    { key: 'log-aktivitas', label: 'Log Aktivitas', show: canAccessSensitive },
    { key: 'profil', label: 'Profil Saya', show: true },
  ];

  const q = searchQuery.trim().toLowerCase();

  const filteredLogs = useMemo(() => {
    const lq = logSearch.trim().toLowerCase();
    return activityLogs.filter((log) => {
      if (logEntityFilter !== 'semua' && log.entityType !== logEntityFilter) {
        return false;
      }
      if (lq) {
        const hay = `${log.entityName} ${log.summary} ${log.actorName} ${log.action}`.toLowerCase();
        if (!hay.includes(lq)) return false;
      }
      return true;
    });
  }, [activityLogs, logEntityFilter, logSearch]);

  const filteredKelas = useMemo(
    () =>
      kelasList.filter(
        (k) =>
          !q ||
          k.nama.toLowerCase().includes(q) ||
          (k.waliKelasNama || '').toLowerCase().includes(q),
      ),
    [kelasList, q],
  );

  const filteredMapel = useMemo(
    () =>
      mapelList.filter(
        (m) =>
          !q ||
          m.nama.toLowerCase().includes(q) ||
          m.kode.toLowerCase().includes(q) ||
          m.kelompok.toLowerCase().includes(q),
      ),
    [mapelList, q],
  );

  const openAddModal = () => {
    setEditingId(null);
    if (activeTab === 'tahun-ajaran') {
      setTaForm({ nama: '', status: 'aktif', tanggalMulai: '', tanggalSelesai: '', keterangan: '' });
    } else if (activeTab === 'semester') {
      setSemForm({
        nama: 'Ganjil',
        tahunAjaranId: tahunAjaranList.find((x) => x.status === 'aktif')?.id || tahunAjaranList[0]?.id || '',
        status: 'aktif',
        tanggalMulai: '',
        tanggalSelesai: '',
      });
    } else if (activeTab === 'kelas') {
      setKelasForm({
        nama: '',
        tingkat: 1,
        waliKelasId: '',
        tahunAjaranId: tahunAjaranList.find((x) => x.status === 'aktif')?.id || '',
        kapasitas: 28,
        ruangan: '',
      });
    } else if (activeTab === 'mata-pelajaran') {
      setMapelForm({
        kode: '',
        nama: '',
        kelompok: 'Diniyah',
        kkm: 75,
        jamPerMinggu: 2,
        tingkat: 'Kelas 1-6',
      });
    }
    setModalOpen(true);
  };

  const handleSubmitMaster = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (activeTab === 'tahun-ajaran') {
        await saveTahunAjaran(taForm, editingId || undefined);
      } else if (activeTab === 'semester') {
        const ta = tahunAjaranList.find((t) => t.id === semForm.tahunAjaranId);
        if (!ta) {
          onNotify('error', 'Buat dan pilih Tahun Ajaran terlebih dahulu.');
          setSaving(false);
          return;
        }
        await saveSemester(
          { ...semForm, tahunAjaranNama: ta.nama },
          editingId || undefined,
        );
      } else if (activeTab === 'kelas') {
        const wali = guruList.find((g) => g.id === kelasForm.waliKelasId);
        const ta = tahunAjaranList.find((t) => t.id === kelasForm.tahunAjaranId);
        await saveKelas(
          {
            ...kelasForm,
            waliKelasNama: wali?.nama || '',
            tahunAjaranNama: ta?.nama || '',
          },
          editingId || undefined,
        );
      } else if (activeTab === 'mata-pelajaran') {
        await saveMataPelajaran(mapelForm, editingId || undefined);
      }
      setModalOpen(false);
      onNotify('success', editingId ? 'Data berhasil diperbarui.' : 'Data baru berhasil ditambahkan.');
      await loadAll();
    } catch {
      onNotify('error', 'Gagal menyimpan data. Pastikan seluruh kolom valid.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = (label: string, fn: () => Promise<void>) => {
    setDeleteDialog({
      label,
      onConfirm: async () => {
        try {
          await fn();
          setDeleteDialog(null);
          onNotify('success', 'Data berhasil dihapus.');
          await loadAll();
        } catch {
          onNotify('error', 'Gagal menghapus data.');
        }
      },
    });
  };

  const isMasterEntityTab =
    activeTab === 'tahun-ajaran' ||
    activeTab === 'semester' ||
    activeTab === 'kelas' ||
    activeTab === 'mata-pelajaran';

  const modalTitleMap: Record<string, string> = {
    'tahun-ajaran': editingId ? 'Edit Tahun Ajaran' : 'Tambah Tahun Ajaran',
    semester: editingId ? 'Edit Semester' : 'Tambah Semester',
    kelas: editingId ? 'Edit Kelas' : 'Tambah Kelas',
    'mata-pelajaran': editingId ? 'Edit Mata Pelajaran' : 'Tambah Mata Pelajaran',
  };

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Header Description */}
      <div className="bg-white rounded-2xl shadow-sm border border-[#14532d]/10 p-5 sm:p-6">
        <h2 className="font-display text-lg font-semibold text-[#14532d]">
          Pengaturan & Data Master
        </h2>
        <p className="text-sm text-[#526358] mt-1">
          Kelola referensi utama akademik SDIQU Al Bahjah Cirebon.
          {!isAdmin &&
            ' Sebagai ' +
              (isKepalaSekolah ? 'Kepala Sekolah / Waka Kurikulum' : 'Guru') +
              ', data master ditampilkan dalam mode lihat saja (kecuali profil milik sendiri).'}
        </p>

        {/* Segmented Tabs */}
        <div className="mt-5 flex flex-wrap gap-1.5 border-b border-[#14532d]/10 pb-3">
          {tabs
            .filter((t) => t.show)
            .map((t) => {
              const active = activeTab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => {
                    setActiveTab(t.key);
                    setSearchQuery('');
                  }}
                  className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#14532d] text-white shadow-sm'
                      : 'bg-[#eefbf3] text-[#14532d] hover:bg-[#dcfce7]'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
        </div>

        {/* Body Content */}
        <div className="mt-6">
          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-12 rounded-xl bg-[#eefbf3] animate-pulse" />
              ))}
            </div>
          ) : activeTab === 'pengguna' && isAdmin ? (
            <UsersManagementTab
              users={usersList}
              guruList={guruList}
              onReload={loadAll}
              onNotify={onNotify}
            />
          ) : activeTab === 'pengumuman' ? (
            <AnnouncementsManagementTab
              items={announcementsList}
              canManage={isAdmin}
              onReload={loadAll}
              onNotify={onNotify}
            />
          ) : activeTab === 'bobot-nilai' ? (
            <BobotNilaiSettingsTab
              initialBobot={bobotNilai}
              canEdit={isAdmin}
              onSaved={(next) => setBobotNilai(next)}
              onNotify={onNotify}
            />
          ) : activeTab === 'beban-mengajar' ? (
            <form onSubmit={(e) => void handleSaveBeban(e)} className="max-w-xl space-y-4">
              <div className="p-4 rounded-xl bg-[#eefbf3] border border-[#16a34a]/20 flex items-start gap-2.5 text-xs text-[#14532d]">
                <Clock className="h-4 w-4 text-[#16a34a] shrink-0 mt-0.5" />
                <span>
                  Tentukan batas minimal dan maksimal Jam Pelajaran (JP) per minggu
                  untuk acuan peringatan pada tab <strong>Rekap Beban Mengajar</strong> di menu Data Guru.
                </span>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#3b4d42] mb-1">
                    Minimal JP / Minggu
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    disabled={!isAdmin}
                    value={bebanSettings.minJam}
                    onChange={(e) =>
                      setBebanSettings((p) => ({
                        ...p,
                        minJam: Number(e.target.value),
                      }))
                    }
                    className="w-full px-3.5 py-2 rounded-xl border border-[#14532d]/20 text-sm tabular-nums disabled:bg-[#f8faf5]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3b4d42] mb-1">
                    Maksimal JP / Minggu
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={80}
                    disabled={!isAdmin}
                    value={bebanSettings.maxJam}
                    onChange={(e) =>
                      setBebanSettings((p) => ({
                        ...p,
                        maxJam: Number(e.target.value),
                      }))
                    }
                    className="w-full px-3.5 py-2 rounded-xl border border-[#14532d]/20 text-sm tabular-nums disabled:bg-[#f8faf5]"
                  />
                </div>
              </div>
              {isAdmin && (
                <button
                  type="submit"
                  disabled={savingBeban}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />
                  {savingBeban ? 'Menyimpan...' : 'Simpan Batas Beban'}
                </button>
              )}
            </form>
          ) : activeTab === 'log-aktivitas' && canAccessSensitive ? (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="relative flex-1 max-w-sm">
                  <Search className="h-4 w-4 text-[#526358] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={logSearch}
                    onChange={(e) => setLogSearch(e.target.value)}
                    placeholder="Cari aktor, nama data, atau aktivitas..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#14532d]/20 text-sm"
                  />
                </div>
                <select
                  value={logEntityFilter}
                  onChange={(e) => setLogEntityFilter(e.target.value)}
                  className="px-3.5 py-2 rounded-xl border border-[#14532d]/20 text-sm bg-white"
                >
                  <option value="semua">Semua Modul</option>
                  <option value="santri">Santri</option>
                  <option value="guru">Guru</option>
                  <option value="user">Akun &amp; Persetujuan</option>
                  <option value="kelas">Kelas</option>
                  <option value="pengaturan">Pengaturan</option>
                </select>
              </div>
              <div className="overflow-x-auto rounded-xl border border-[#14532d]/10">
                <table className="w-full text-xs sm:text-sm text-left table-zebra">
                  <thead className="bg-[#14532d] text-white text-xs">
                    <tr>
                      <th className="px-4 py-3 whitespace-nowrap">Waktu</th>
                      <th className="px-4 py-3 whitespace-nowrap">Pelaku</th>
                      <th className="px-4 py-3 whitespace-nowrap">Modul &amp; Aksi</th>
                      <th className="px-4 py-3">Ringkasan Aktivitas</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#14532d]/10 bg-white">
                    {filteredLogs.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-4 py-10 text-center text-[#526358]">
                          <History className="h-6 w-6 mx-auto text-[#14532d]/30 mb-1.5" />
                          Belum ada log aktivitas yang tercatat.
                        </td>
                      </tr>
                    ) : (
                      filteredLogs.map((log) => (
                        <tr key={log.id}>
                          <td className="px-4 py-2.5 text-xs tabular-nums whitespace-nowrap text-[#526358]">
                            {formatTimestampId(log.createdAt)}
                          </td>
                          <td className="px-4 py-2.5 text-xs">
                            <p className="font-semibold text-[#14532d]">{log.actorName}</p>
                            <p className="text-[11px] text-[#526358] capitalize">
                              {log.actorRole.replace('_', ' ')}
                            </p>
                          </td>
                          <td className="px-4 py-2.5 text-xs whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded bg-[#eefbf3] text-[#14532d] font-semibold capitalize">
                              {log.entityType} &middot; {log.action.replace('_', ' ')}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-xs text-[#283a30]">
                            {log.summary}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : activeTab === 'guru' ? (
            <div className="p-6 rounded-2xl bg-[#f8faf5] border border-[#14532d]/12 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <Users className="h-7 w-7 text-[#16a34a] shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-display text-base font-semibold text-[#14532d]">
                    Pengelolaan Data Guru telah dipindahkan
                  </h3>
                  <p className="text-sm text-[#526358] mt-1">
                    Seluruh data guru, wizard biodata, import/export Excel, rekap beban mengajar, dan tautan akun login kini tersedia di menu <strong>Data Guru</strong> (khusus Admin &amp; Kepala/Waka) atau <strong>Profil Saya</strong> (untuk Guru).
                  </p>
                </div>
              </div>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate(canAccessSensitive ? 'data-guru' : 'profil-saya')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-sm font-semibold whitespace-nowrap cursor-pointer"
                >
                  {canAccessSensitive ? 'Buka Data Guru' : 'Buka Profil Saya'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
            </div>
          ) : activeTab === 'santri' ? (
            <div className="p-6 rounded-2xl bg-[#f8faf5] border border-[#14532d]/12 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <GraduationCap className="h-7 w-7 text-[#16a34a] shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-display text-base font-semibold text-[#14532d]">
                    Pengelolaan Data Santri telah dipindahkan
                  </h3>
                  <p className="text-sm text-[#526358] mt-1">
                    Seluruh data santri, wizard biodata lengkap, kartu identitas QR, import/export Excel, mutasi, dan kenaikan kelas massal kini tersedia di menu tersendiri <strong>Data Santri</strong>.
                  </p>
                </div>
              </div>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('data-santri')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-sm font-semibold whitespace-nowrap cursor-pointer"
                >
                  Buka Data Santri
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
            </div>
          ) : activeTab === 'profil' ? (
            <ProfileSettingsTab onNotify={onNotify} />
          ) : (
            <div>
              {/* Toolbar */}
              <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5 flex-1">
                  {activeTab !== 'tahun-ajaran' && activeTab !== 'semester' && (
                    <div className="relative flex-1 min-w-[200px] max-w-sm">
                      <Search className="h-4 w-4 text-[#526358] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={`Cari ${activeTab.replace('-', ' ')}...`}
                        className="w-full pl-9 pr-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 focus:border-[#16a34a]"
                      />
                    </div>
                  )}
                </div>

                {isAdmin && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {activeTab === 'kelas' && hasMissingKelas1To6 && (
                      <button
                        type="button"
                        disabled={seedingKelas}
                        onClick={() => void handleSeedKelas1To6()}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-[#16a34a]/40 bg-[#dcfce7]/60 hover:bg-[#dcfce7] disabled:opacity-60 text-[#14532d] text-sm font-medium transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Plus className="h-4 w-4 text-[#16a34a]" />
                        {seedingKelas ? 'Menambahkan...' : 'Tambah Kelas 1–6'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={openAddModal}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#16a34a] hover:bg-[#15803d] text-white text-sm font-medium transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                      Tambah Data
                    </button>
                  </div>
                )}
              </div>

              {/* TABLES */}
              <div className="overflow-x-auto rounded-xl border border-[#14532d]/10">
                {activeTab === 'tahun-ajaran' && (
                  <table className="w-full text-sm text-left table-zebra">
                    <thead className="bg-[#14532d] text-white text-xs font-medium">
                      <tr>
                        <th className="px-4 py-3 whitespace-nowrap">Tahun Ajaran</th>
                        <th className="px-4 py-3 whitespace-nowrap">Periode</th>
                        <th className="px-4 py-3 whitespace-nowrap">Status</th>
                        <th className="px-4 py-3">Keterangan</th>
                        {isAdmin && <th className="px-4 py-3 text-right">Aksi</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#14532d]/10 bg-white">
                      {tahunAjaranList.length === 0 ? (
                        <tr><td colSpan={isAdmin ? 5 : 4} className="px-4 py-10 text-center text-[#526358]">Belum ada data Tahun Ajaran.</td></tr>
                      ) : (
                        tahunAjaranList.map((row) => (
                          <tr key={row.id}>
                            <td className="px-4 py-3 font-medium text-[#14532d] tabular-nums">{row.nama}</td>
                            <td className="px-4 py-3 text-xs text-[#3b4d42] tabular-nums whitespace-nowrap">{row.tanggalMulai || '-'} s.d. {row.tanggalSelesai || '-'}</td>
                            <td className="px-4 py-3 text-xs font-semibold">
                              <span className={row.status === 'aktif' ? 'text-[#15803d]' : 'text-[#526358]'}>
                                {row.status === 'aktif' ? 'Aktif' : 'Arsip'}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-xs text-[#526358]">{row.keterangan || '-'}</td>
                            {isAdmin && (
                              <td className="px-4 py-3 text-right whitespace-nowrap">
                                <button type="button" onClick={() => { setEditingId(row.id); setTaForm({ nama: row.nama, status: row.status, tanggalMulai: row.tanggalMulai || '', tanggalSelesai: row.tanggalSelesai || '', keterangan: row.keterangan || '' }); setModalOpen(true); }} className="p-1.5 rounded-lg text-[#14532d] hover:bg-[#dcfce7] cursor-pointer" aria-label="Edit"><Pencil className="h-4 w-4" /></button>
                                <button type="button" onClick={() => confirmDelete(`Tahun Ajaran ${row.nama}`, () => deleteTahunAjaran(row.id))} className="p-1.5 rounded-lg text-red-700 hover:bg-red-50 cursor-pointer" aria-label="Hapus"><Trash2 className="h-4 w-4" /></button>
                              </td>
                            )}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                )}

                {activeTab === 'semester' && (
                  <table className="w-full text-sm text-left table-zebra">
                    <thead className="bg-[#14532d] text-white text-xs font-medium">
                      <tr>
                        <th className="px-4 py-3 whitespace-nowrap">Semester</th>
                        <th className="px-4 py-3 whitespace-nowrap">Tahun Ajaran</th>
                        <th className="px-4 py-3 whitespace-nowrap">Periode</th>
                        <th className="px-4 py-3 whitespace-nowrap">Status</th>
                        {isAdmin && <th className="px-4 py-3 text-right">Aksi</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#14532d]/10 bg-white">
                      {semesterList.length === 0 ? (
                        <tr><td colSpan={isAdmin ? 5 : 4} className="px-4 py-10 text-center text-[#526358]">Belum ada data Semester.</td></tr>
                      ) : (
                        semesterList.map((row) => (
                          <tr key={row.id}>
                            <td className="px-4 py-3 font-medium text-[#14532d]">{row.nama}</td>
                            <td className="px-4 py-3 text-xs text-[#3b4d42] tabular-nums">{row.tahunAjaranNama}</td>
                            <td className="px-4 py-3 text-xs text-[#3b4d42] tabular-nums whitespace-nowrap">{row.tanggalMulai || '-'} s.d. {row.tanggalSelesai || '-'}</td>
                            <td className="px-4 py-3 text-xs font-semibold">
                              <span className={row.status === 'aktif' ? 'text-[#15803d]' : 'text-[#526358]'}>
                                {row.status === 'aktif' ? 'Aktif' : 'Arsip'}
                              </span>
                            </td>
                            {isAdmin && (
                              <td className="px-4 py-3 text-right whitespace-nowrap">
                                <button type="button" onClick={() => { setEditingId(row.id); setSemForm({ nama: row.nama, tahunAjaranId: row.tahunAjaranId, status: row.status, tanggalMulai: row.tanggalMulai || '', tanggalSelesai: row.tanggalSelesai || '' }); setModalOpen(true); }} className="p-1.5 rounded-lg text-[#14532d] hover:bg-[#dcfce7] cursor-pointer" aria-label="Edit"><Pencil className="h-4 w-4" /></button>
                                <button type="button" onClick={() => confirmDelete(`Semester ${row.nama} ${row.tahunAjaranNama}`, () => deleteSemester(row.id))} className="p-1.5 rounded-lg text-red-700 hover:bg-red-50 cursor-pointer" aria-label="Hapus"><Trash2 className="h-4 w-4" /></button>
                              </td>
                            )}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                )}

                {activeTab === 'kelas' && (
                  <table className="w-full text-sm text-left table-zebra">
                    <thead className="bg-[#14532d] text-white text-xs font-medium">
                      <tr>
                        <th className="px-4 py-3 whitespace-nowrap">Nama Kelas</th>
                        <th className="px-4 py-3 whitespace-nowrap">Tingkat</th>
                        <th className="px-4 py-3 whitespace-nowrap">Wali Kelas</th>
                        <th className="px-4 py-3 whitespace-nowrap">Tahun Ajaran</th>
                        <th className="px-4 py-3 whitespace-nowrap text-right">Kapasitas</th>
                        <th className="px-4 py-3 whitespace-nowrap">Ruangan</th>
                        {isAdmin && <th className="px-4 py-3 text-right">Aksi</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#14532d]/10 bg-white">
                      {filteredKelas.length === 0 ? (
                        <tr><td colSpan={isAdmin ? 7 : 6} className="px-4 py-10 text-center text-[#526358]">Belum ada data Kelas.</td></tr>
                      ) : (
                        filteredKelas.map((row) => (
                          <tr key={row.id}>
                            <td className="px-4 py-3 font-medium text-[#14532d]">{row.nama}</td>
                            <td className="px-4 py-3 text-xs tabular-nums">Kelas {row.tingkat}</td>
                            <td className="px-4 py-3 text-xs text-[#3b4d42]">{row.waliKelasNama || '-'}</td>
                            <td className="px-4 py-3 text-xs text-[#3b4d42] tabular-nums">{row.tahunAjaranNama || '-'}</td>
                            <td className="px-4 py-3 text-xs text-right tabular-nums">{row.kapasitas} santri</td>
                            <td className="px-4 py-3 text-xs text-[#526358]">{row.ruangan || '-'}</td>
                            {isAdmin && (
                              <td className="px-4 py-3 text-right whitespace-nowrap">
                                <button type="button" onClick={() => { setEditingId(row.id); setKelasForm({ nama: row.nama, tingkat: row.tingkat, waliKelasId: row.waliKelasId || '', tahunAjaranId: row.tahunAjaranId || '', kapasitas: row.kapasitas, ruangan: row.ruangan || '' }); setModalOpen(true); }} className="p-1.5 rounded-lg text-[#14532d] hover:bg-[#dcfce7] cursor-pointer" aria-label="Edit"><Pencil className="h-4 w-4" /></button>
                                <button type="button" onClick={() => confirmDelete(`Kelas ${row.nama}`, () => deleteKelas(row.id))} className="p-1.5 rounded-lg text-red-700 hover:bg-red-50 cursor-pointer" aria-label="Hapus"><Trash2 className="h-4 w-4" /></button>
                              </td>
                            )}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                )}

                {activeTab === 'mata-pelajaran' && (
                  <table className="w-full text-sm text-left table-zebra">
                    <thead className="bg-[#14532d] text-white text-xs font-medium">
                      <tr>
                        <th className="px-4 py-3 whitespace-nowrap">Kode</th>
                        <th className="px-4 py-3">Mata Pelajaran</th>
                        <th className="px-4 py-3 whitespace-nowrap">Kelompok</th>
                        <th className="px-4 py-3 whitespace-nowrap text-right">KKM</th>
                        <th className="px-4 py-3 whitespace-nowrap text-right">JP/Minggu</th>
                        <th className="px-4 py-3 whitespace-nowrap">Tingkat</th>
                        {isAdmin && <th className="px-4 py-3 text-right">Aksi</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#14532d]/10 bg-white">
                      {filteredMapel.length === 0 ? (
                        <tr><td colSpan={isAdmin ? 7 : 6} className="px-4 py-10 text-center text-[#526358]">Belum ada data Mata Pelajaran.</td></tr>
                      ) : (
                        filteredMapel.map((row) => (
                          <tr key={row.id}>
                            <td className="px-4 py-3 font-mono text-xs font-semibold text-[#14532d]">{row.kode}</td>
                            <td className="px-4 py-3 font-medium text-[#14532d]">{row.nama}</td>
                            <td className="px-4 py-3 text-xs text-[#ca8a04] font-medium">{row.kelompok}</td>
                            <td className="px-4 py-3 text-xs text-right tabular-nums">{row.kkm}</td>
                            <td className="px-4 py-3 text-xs text-right tabular-nums">{row.jamPerMinggu}</td>
                            <td className="px-4 py-3 text-xs text-[#526358]">{row.tingkat || '-'}</td>
                            {isAdmin && (
                              <td className="px-4 py-3 text-right whitespace-nowrap">
                                <button type="button" onClick={() => { setEditingId(row.id); setMapelForm({ kode: row.kode, nama: row.nama, kelompok: row.kelompok, kkm: row.kkm, jamPerMinggu: row.jamPerMinggu, tingkat: row.tingkat || '' }); setModalOpen(true); }} className="p-1.5 rounded-lg text-[#14532d] hover:bg-[#dcfce7] cursor-pointer" aria-label="Edit"><Pencil className="h-4 w-4" /></button>
                                <button type="button" onClick={() => confirmDelete(`Mata Pelajaran ${row.nama}`, () => deleteMataPelajaran(row.id))} className="p-1.5 rounded-lg text-red-700 hover:bg-red-50 cursor-pointer" aria-label="Hapus"><Trash2 className="h-4 w-4" /></button>
                              </td>
                            )}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                )}

              </div>
            </div>
          )}
        </div>
      </div>

      {/* Add / Edit Master Entity Modal */}
      {isMasterEntityTab && (
        <Modal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          title={modalTitleMap[activeTab] || 'Form Data Master'}
        >
          <form onSubmit={handleSubmitMaster} className="space-y-4">
            {activeTab === 'tahun-ajaran' && (
              <>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#3b4d42] mb-1">Tahun Ajaran</label>
                    <input type="text" required minLength={4} maxLength={MAX_LEN.tahunAjaranNama} placeholder="2025/2026" value={taForm.nama} onChange={(e) => setTaForm((p) => ({ ...p, nama: e.target.value }))} className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#3b4d42] mb-1">Status</label>
                    <select value={taForm.status} onChange={(e) => setTaForm((p) => ({ ...p, status: e.target.value as AcademicStatus }))} className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm bg-white">
                      <option value="aktif">Aktif</option>
                      <option value="arsip">Arsip</option>
                    </select>
                  </div>
                </div>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#3b4d42] mb-1">Tanggal Mulai</label>
                    <input type="date" value={taForm.tanggalMulai} onChange={(e) => setTaForm((p) => ({ ...p, tanggalMulai: e.target.value }))} className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#3b4d42] mb-1">Tanggal Selesai</label>
                    <input type="date" value={taForm.tanggalSelesai} onChange={(e) => setTaForm((p) => ({ ...p, tanggalSelesai: e.target.value }))} className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm" />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3b4d42] mb-1">Keterangan</label>
                  <input type="text" maxLength={MAX_LEN.keterangan} value={taForm.keterangan} onChange={(e) => setTaForm((p) => ({ ...p, keterangan: e.target.value }))} className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm" />
                </div>
              </>
            )}

            {activeTab === 'semester' && (
              <>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#3b4d42] mb-1">Semester</label>
                    <select value={semForm.nama} onChange={(e) => setSemForm((p) => ({ ...p, nama: e.target.value as SemesterName }))} className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm bg-white">
                      <option value="Ganjil">Ganjil</option>
                      <option value="Genap">Genap</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#3b4d42] mb-1">Tahun Ajaran</label>
                    <select required value={semForm.tahunAjaranId} onChange={(e) => setSemForm((p) => ({ ...p, tahunAjaranId: e.target.value }))} className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm bg-white">
                      <option value="">Pilih Tahun Ajaran</option>
                      {tahunAjaranList.map((ta) => (
                        <option key={ta.id} value={ta.id}>{ta.nama}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#3b4d42] mb-1">Status</label>
                    <select value={semForm.status} onChange={(e) => setSemForm((p) => ({ ...p, status: e.target.value as AcademicStatus }))} className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm bg-white">
                      <option value="aktif">Aktif</option>
                      <option value="arsip">Arsip</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#3b4d42] mb-1">Mulai</label>
                    <input type="date" value={semForm.tanggalMulai} onChange={(e) => setSemForm((p) => ({ ...p, tanggalMulai: e.target.value }))} className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#3b4d42] mb-1">Selesai</label>
                    <input type="date" value={semForm.tanggalSelesai} onChange={(e) => setSemForm((p) => ({ ...p, tanggalSelesai: e.target.value }))} className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm" />
                  </div>
                </div>
              </>
            )}

            {activeTab === 'kelas' && (
              <>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#3b4d42] mb-1">Nama Kelas / Rombel</label>
                    <input type="text" required maxLength={MAX_LEN.kelasNama} placeholder="1 Abu Bakar" value={kelasForm.nama} onChange={(e) => setKelasForm((p) => ({ ...p, nama: e.target.value }))} className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#3b4d42] mb-1">Tingkat</label>
                    <select value={kelasForm.tingkat} onChange={(e) => setKelasForm((p) => ({ ...p, tingkat: Number(e.target.value) }))} className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm bg-white">
                      {[1, 2, 3, 4, 5, 6].map((t) => <option key={t} value={t}>Kelas {t}</option>)}
                    </select>
                  </div>
                </div>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#3b4d42] mb-1">Wali Kelas</label>
                    <select value={kelasForm.waliKelasId} onChange={(e) => setKelasForm((p) => ({ ...p, waliKelasId: e.target.value }))} className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm bg-white">
                      <option value="">Belum ditetapkan</option>
                      {guruList.map((g) => <option key={g.id} value={g.id}>{g.nama}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#3b4d42] mb-1">Tahun Ajaran</label>
                    <select value={kelasForm.tahunAjaranId} onChange={(e) => setKelasForm((p) => ({ ...p, tahunAjaranId: e.target.value }))} className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm bg-white">
                      <option value="">Pilih Tahun Ajaran</option>
                      {tahunAjaranList.map((ta) => <option key={ta.id} value={ta.id}>{ta.nama}</option>)}
                    </select>
                  </div>
                </div>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#3b4d42] mb-1">Kapasitas Santri</label>
                    <input type="number" required min={1} max={100} value={kelasForm.kapasitas} onChange={(e) => setKelasForm((p) => ({ ...p, kapasitas: Number(e.target.value) }))} className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm tabular-nums" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#3b4d42] mb-1">Ruangan</label>
                    <input type="text" maxLength={MAX_LEN.ruangan} placeholder="Gedung A - Lt. 1" value={kelasForm.ruangan} onChange={(e) => setKelasForm((p) => ({ ...p, ruangan: e.target.value }))} className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm" />
                  </div>
                </div>
              </>
            )}

            {activeTab === 'mata-pelajaran' && (
              <>
                <div className="grid sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#3b4d42] mb-1">Kode</label>
                    <input type="text" required maxLength={MAX_LEN.mapelKode} placeholder="THF-01" value={mapelForm.kode} onChange={(e) => setMapelForm((p) => ({ ...p, kode: e.target.value }))} className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-[#3b4d42] mb-1">Nama Mata Pelajaran</label>
                    <input type="text" required minLength={2} maxLength={MAX_LEN.mapelNama} placeholder="Tahfidzul Quran" value={mapelForm.nama} onChange={(e) => setMapelForm((p) => ({ ...p, nama: e.target.value }))} className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm" />
                  </div>
                </div>
                <div className="grid sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#3b4d42] mb-1">Kelompok</label>
                    <select value={mapelForm.kelompok} onChange={(e) => setMapelForm((p) => ({ ...p, kelompok: e.target.value as SubjectGroup }))} className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm bg-white">
                      <option value="Tahfidz">Tahfidz</option>
                      <option value="Diniyah">Diniyah</option>
                      <option value="Umum">Umum</option>
                      <option value="Muatan Lokal">Muatan Lokal</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#3b4d42] mb-1">KKM</label>
                    <input type="number" required min={0} max={100} value={mapelForm.kkm} onChange={(e) => setMapelForm((p) => ({ ...p, kkm: Number(e.target.value) }))} className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm tabular-nums" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#3b4d42] mb-1">JP / Minggu</label>
                    <input type="number" required min={1} max={40} value={mapelForm.jamPerMinggu} onChange={(e) => setMapelForm((p) => ({ ...p, jamPerMinggu: Number(e.target.value) }))} className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm tabular-nums" />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3b4d42] mb-1">Cakupan Tingkat / Kelas</label>
                  <input
                    type="text"
                    list="mapel-tingkat-options"
                    maxLength={MAX_LEN.tingkatText}
                    placeholder="Kelas 1-6"
                    value={mapelForm.tingkat}
                    onChange={(e) => setMapelForm((p) => ({ ...p, tingkat: e.target.value }))}
                    className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm"
                  />
                  <datalist id="mapel-tingkat-options">
                    {['Kelas 1', 'Kelas 2', 'Kelas 3', 'Kelas 4', 'Kelas 5', 'Kelas 6', 'Kelas 1-2', 'Kelas 3-4', 'Kelas 5-6', 'Kelas 1-6'].map((opt) => (
                      <option key={opt} value={opt} />
                    ))}
                  </datalist>
                </div>
              </>
            )}

            <div className="flex justify-end gap-3 pt-3 border-t border-[#14532d]/10">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-[#14532d]/20 text-sm font-medium text-[#14532d] hover:bg-[#dcfce7]/50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-lg bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-60 text-white text-sm font-medium cursor-pointer"
              >
                {saving ? 'Menyimpan...' : 'Simpan Data'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteDialog)}
        onClose={() => setDeleteDialog(null)}
        title="Konfirmasi Penghapusan"
        maxWidthClass="max-w-md"
      >
        <p className="text-sm text-[#3b4d42] leading-relaxed">
          Apakah Anda yakin ingin menghapus{' '}
          <strong className="text-[#14532d]">{deleteDialog?.label}</strong>?
          Tindakan ini tidak dapat dibatalkan.
        </p>
        <div className="flex justify-end gap-3 mt-6">
          <button
            type="button"
            onClick={() => setDeleteDialog(null)}
            className="px-4 py-2 rounded-lg border border-[#14532d]/20 text-sm font-medium text-[#14532d] cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={() => void deleteDialog?.onConfirm()}
            className="px-4 py-2 rounded-lg bg-red-700 hover:bg-red-800 text-white text-sm font-medium cursor-pointer"
          >
            Ya, Hapus
          </button>
        </div>
      </Modal>
    </div>
  );
}
