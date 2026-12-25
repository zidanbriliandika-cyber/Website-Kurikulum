import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Clock,
  Download,
  HeartHandshake,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { downloadCsv } from '../lib/exportCsv';
import {
  daysUntilDeadline,
  deleteCatatanPerkembangan,
  deleteKehadiranGuruManual,
  deletePengingatAdministrasi,
  fetchAllNilaiForSummary,
  fetchCatatanPerkembangan,
  fetchJurnalMengajar,
  fetchKehadiranGuruManual,
  fetchPengingatAdministrasi,
  saveCatatanPerkembangan,
  saveKehadiranGuruManual,
  savePengingatAdministrasi,
  togglePengingatSelesai,
} from '../services/firestoreService';
import { fetchSantriScoped } from '../services/peopleService';
import {
  MAX_LEN,
  type AspekPerkembangan,
  type CatatanPerkembangan,
  type JurnalMengajar,
  type KehadiranGuruManual,
  type KehadiranGuruStatus,
  type NilaiSantri,
  type PengingatAdministrasi,
  type PengingatKategori,
  type Santri,
} from '../types';
import { Modal } from './Modal';

interface AdministrasiGuruPageProps {
  onNotify: (type: 'success' | 'error', text: string) => void;
}

type AdminTab = 'kehadiran' | 'nilai' | 'perkembangan' | 'pengingat';

const KEHADIRAN_STATUS_OPTIONS: KehadiranGuruStatus[] = [
  'Hadir',
  'Izin',
  'Sakit',
  'Dinas',
  'Alpa',
];

const ASPEK_OPTIONS: AspekPerkembangan[] = ['Akademik', 'Akhlak', 'Ibadah'];

const KATEGORI_PENGINGAT_OPTIONS: PengingatKategori[] = [
  'Jurnal Mengajar',
  'Absensi Santri',
  'Input Nilai',
  'Modul Ajar/RPM',
  'ATP',
  'Prota/Promes',
  'Umum',
];

function formatDateId(dateStr: string): string {
  if (!dateStr) return '-';
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function getDeadlineBadge(tenggat: string, selesai: boolean) {
  if (selesai) {
    return {
      label: 'Selesai',
      cls: 'text-[#15803d]',
      urgent: false,
      overdue: false,
    };
  }
  const diff = daysUntilDeadline(tenggat);
  if (diff < 0) {
    return {
      label: `Terlewat ${Math.abs(diff)} hari`,
      cls: 'text-[#b91c1c] font-bold',
      urgent: true,
      overdue: true,
    };
  }
  if (diff === 0) {
    return {
      label: 'Tenggat hari ini',
      cls: 'text-[#b91c1c] font-bold',
      urgent: true,
      overdue: false,
    };
  }
  if (diff < 3) {
    return {
      label: `Sisa ${diff} hari`,
      cls: 'text-[#a16207] font-bold',
      urgent: true,
      overdue: false,
    };
  }
  return {
    label: `Sisa ${diff} hari`,
    cls: 'text-[#526358]',
    urgent: false,
    overdue: false,
  };
}

export function AdministrasiGuruPage({ onNotify }: AdministrasiGuruPageProps) {
  const { user, profile, isAdmin, isKepalaSekolah, isGuru } = useAuth();
  const isLeaderOrAdmin = isAdmin || isKepalaSekolah;
  const canWritePersonal = isAdmin || isGuru;
  const today = new Date().toISOString().slice(0, 10);

  const [activeTab, setActiveTab] = useState<AdminTab>('kehadiran');
  const [loading, setLoading] = useState(true);

  const [jurnalList, setJurnalList] = useState<JurnalMengajar[]>([]);
  const [manualKehadiran, setManualKehadiran] = useState<KehadiranGuruManual[]>([]);
  const [nilaiList, setNilaiList] = useState<NilaiSantri[]>([]);
  const [perkembanganList, setPerkembanganList] = useState<CatatanPerkembangan[]>([]);
  const [pengingatList, setPengingatList] = useState<PengingatAdministrasi[]>([]);
  const [santriList, setSantriList] = useState<Santri[]>([]);

  // Search filters
  const [nilaiSearch, setNilaiSearch] = useState('');
  const [perkembanganSearch, setPerkembanganSearch] = useState('');
  const [perkembanganAspekFilter, setPerkembanganAspekFilter] = useState('semua');

  // Kehadiran manual modal
  const [kehadiranModal, setKehadiranModal] = useState(false);
  const [editingKehadiran, setEditingKehadiran] = useState<KehadiranGuruManual | null>(null);
  const [kehadiranForm, setKehadiranForm] = useState({
    tanggal: today,
    status: 'Hadir' as KehadiranGuruStatus,
    jamMengajar: 2,
    keterangan: '',
  });
  const [savingKehadiran, setSavingKehadiran] = useState(false);

  // Catatan perkembangan modal
  const [perkembanganModal, setPerkembanganModal] = useState(false);
  const [editingPerkembangan, setEditingPerkembangan] = useState<CatatanPerkembangan | null>(null);
  const [perkembanganForm, setPerkembanganForm] = useState({
    tanggal: today,
    santriId: '',
    aspek: 'Akademik' as AspekPerkembangan,
    catatan: '',
  });
  const [savingPerkembangan, setSavingPerkembangan] = useState(false);

  // Pengingat modal
  const [pengingatModal, setPengingatModal] = useState(false);
  const [editingPengingat, setEditingPengingat] = useState<PengingatAdministrasi | null>(null);
  const [pengingatForm, setPengingatForm] = useState({
    judul: '',
    kategori: 'Jurnal Mengajar' as PengingatKategori,
    tenggat: today,
    pesan: '',
  });
  const [savingPengingat, setSavingPengingat] = useState(false);

  const loadAll = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [jurnal, manual, nilai, perk, peng, santri] = await Promise.all([
        fetchJurnalMengajar({ isLeaderOrAdmin, uid: user.uid }),
        fetchKehadiranGuruManual({ isLeaderOrAdmin, uid: user.uid }),
        fetchAllNilaiForSummary(),
        fetchCatatanPerkembangan({ isLeaderOrAdmin, uid: user.uid }),
        fetchPengingatAdministrasi(),
        fetchSantriScoped({
          isLeaderOrAdmin,
          assignedKelasIds: profile?.assignedKelasIds,
        }),
      ]);
      setJurnalList(jurnal);
      setManualKehadiran(manual);
      setNilaiList(
        isLeaderOrAdmin ? nilai : nilai.filter((n) => n.ownerId === user.uid),
      );
      setPerkembanganList(perk);
      setPengingatList(
        isLeaderOrAdmin
          ? peng
          : peng.filter((p) => !p.targetGuruUid || p.targetGuruUid === user.uid),
      );
      setSantriList(
        santri
          .filter((s) => s.status === 'aktif')
          .sort((a, b) => a.nama.localeCompare(b.nama, 'id')),
      );
    } catch {
      onNotify('error', 'Gagal memuat data Administrasi Guru.');
    } finally {
      setLoading(false);
    }
  }, [isLeaderOrAdmin, onNotify, profile?.assignedKelasIds, user]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Combined attendance rows (auto from Jurnal + manual input)
  const combinedKehadiran = useMemo(() => {
    const autoRows = jurnalList.map((j) => ({
      id: `jurnal-${j.id}`,
      rawId: j.id,
      sumber: 'Otomatis (Jurnal)' as const,
      tanggal: j.tanggal,
      guruNama: j.guruNama,
      status: 'Hadir' as KehadiranGuruStatus,
      detail: `${j.kelasNama} · ${j.mapelNama} — ${j.materi}`,
      jamMengajar: 2,
      editable: false,
      raw: null as KehadiranGuruManual | null,
    }));
    const manRows = manualKehadiran.map((m) => ({
      id: `manual-${m.id}`,
      rawId: m.id,
      sumber: 'Input Manual' as const,
      tanggal: m.tanggal,
      guruNama: m.guruNama,
      status: m.status,
      detail: m.keterangan || '-',
      jamMengajar: m.jamMengajar,
      editable: isAdmin || m.ownerId === user?.uid,
      raw: m,
    }));
    return [...autoRows, ...manRows].sort((a, b) =>
      (b.tanggal || '').localeCompare(a.tanggal || ''),
    );
  }, [isAdmin, jurnalList, manualKehadiran, user?.uid]);

  const kehadiranStats = useMemo(() => {
    const hadirJurnal = jurnalList.length;
    const hadirManual = manualKehadiran.filter((m) => m.status === 'Hadir').length;
    const izinSakit = manualKehadiran.filter(
      (m) => m.status === 'Izin' || m.status === 'Sakit' || m.status === 'Dinas',
    ).length;
    const alpa = manualKehadiran.filter((m) => m.status === 'Alpa').length;
    const totalJam =
      jurnalList.length * 2 +
      manualKehadiran
        .filter((m) => m.status === 'Hadir')
        .reduce((acc, m) => acc + (m.jamMengajar || 0), 0);
    return { hadirJurnal, hadirManual, izinSakit, alpa, totalJam };
  }, [jurnalList, manualKehadiran]);

  const filteredNilai = useMemo(() => {
    const q = nilaiSearch.trim().toLowerCase();
    if (!q) return nilaiList;
    return nilaiList.filter((n) =>
      `${n.santriNama} ${n.kelasNama} ${n.mapelNama} ${n.semesterNama} ${n.guruNama}`
        .toLowerCase()
        .includes(q),
    );
  }, [nilaiList, nilaiSearch]);

  const filteredPerkembangan = useMemo(() => {
    const q = perkembanganSearch.trim().toLowerCase();
    return perkembanganList.filter((p) => {
      if (perkembanganAspekFilter !== 'semua' && p.aspek !== perkembanganAspekFilter) {
        return false;
      }
      if (q) {
        const hay = `${p.santriNama} ${p.kelasNama ?? ''} ${p.aspek} ${p.catatan} ${p.guruNama}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [perkembanganAspekFilter, perkembanganList, perkembanganSearch]);

  const urgentPengingatCount = useMemo(
    () =>
      pengingatList.filter((p) => !p.selesai && daysUntilDeadline(p.tenggat) < 3).length,
    [pengingatList],
  );

  // Handlers: Kehadiran manual
  async function handleSaveKehadiran(e: React.FormEvent) {
    e.preventDefault();
    setSavingKehadiran(true);
    try {
      await saveKehadiranGuruManual(
        kehadiranForm,
        profile?.displayName || user?.displayName || 'Guru',
        editingKehadiran?.id,
      );
      setKehadiranModal(false);
      onNotify(
        'success',
        editingKehadiran
          ? 'Kehadiran manual diperbarui.'
          : 'Kehadiran manual berhasil dicatat.',
      );
      await loadAll();
    } catch {
      onNotify('error', 'Gagal menyimpan catatan kehadiran manual.');
    } finally {
      setSavingKehadiran(false);
    }
  }

  async function handleDeleteKehadiran(id: string) {
    try {
      await deleteKehadiranGuruManual(id);
      onNotify('success', 'Catatan kehadiran manual dihapus.');
      await loadAll();
    } catch {
      onNotify('error', 'Gagal menghapus catatan kehadiran.');
    }
  }

  // Handlers: Catatan perkembangan
  async function handleSavePerkembangan(e: React.FormEvent) {
    e.preventDefault();
    const santri = santriList.find((s) => s.id === perkembanganForm.santriId);
    if (!santri || !perkembanganForm.catatan.trim()) {
      onNotify('error', 'Pilih santri dan isi catatan perkembangan.');
      return;
    }
    setSavingPerkembangan(true);
    try {
      await saveCatatanPerkembangan(
        {
          tanggal: perkembanganForm.tanggal,
          santriId: santri.id,
          santriNis: santri.nis,
          santriNama: santri.nama,
          kelasId: santri.kelasId,
          kelasNama: santri.kelasNama,
          aspek: perkembanganForm.aspek,
          catatan: perkembanganForm.catatan,
        },
        profile?.displayName || user?.displayName || 'Guru',
        editingPerkembangan?.id,
      );
      setPerkembanganModal(false);
      onNotify(
        'success',
        editingPerkembangan
          ? 'Catatan perkembangan santri diperbarui.'
          : 'Catatan perkembangan santri berhasil disimpan.',
      );
      await loadAll();
    } catch {
      onNotify('error', 'Gagal menyimpan catatan perkembangan santri.');
    } finally {
      setSavingPerkembangan(false);
    }
  }

  async function handleDeletePerkembangan(id: string) {
    try {
      await deleteCatatanPerkembangan(id);
      onNotify('success', 'Catatan perkembangan santri dihapus.');
      await loadAll();
    } catch {
      onNotify('error', 'Gagal menghapus catatan perkembangan.');
    }
  }

  // Handlers: Pengingat
  async function handleSavePengingat(e: React.FormEvent) {
    e.preventDefault();
    if (!pengingatForm.judul.trim() || !pengingatForm.tenggat) {
      onNotify('error', 'Mohon isi judul dan tenggat pengingat.');
      return;
    }
    setSavingPengingat(true);
    try {
      await savePengingatAdministrasi(
        {
          judul: pengingatForm.judul,
          kategori: pengingatForm.kategori,
          tenggat: pengingatForm.tenggat,
          pesan: pengingatForm.pesan,
          targetGuruUid: editingPengingat
            ? editingPengingat.targetGuruUid
            : isLeaderOrAdmin
              ? ''
              : user?.uid ?? '',
          targetGuruNama: editingPengingat
            ? editingPengingat.targetGuruNama
            : isLeaderOrAdmin
              ? 'Semua Guru'
              : profile?.displayName || user?.displayName || 'Guru',
          selesai: editingPengingat?.selesai ?? false,
        },
        profile?.displayName || user?.displayName || 'Guru',
        editingPengingat?.id,
      );
      setPengingatModal(false);
      onNotify('success', 'Pengingat batas pengumpulan berhasil disimpan.');
      await loadAll();
    } catch {
      onNotify('error', 'Gagal menyimpan pengingat administrasi.');
    } finally {
      setSavingPengingat(false);
    }
  }

  async function handleTogglePengingat(item: PengingatAdministrasi) {
    try {
      await togglePengingatSelesai(item.id, !item.selesai);
      onNotify(
        'success',
        !item.selesai ? 'Pengingat ditandai selesai.' : 'Pengingat dibuka kembali.',
      );
      await loadAll();
    } catch {
      onNotify('error', 'Gagal memperbarui status pengingat.');
    }
  }

  async function handleDeletePengingat(id: string) {
    try {
      await deletePengingatAdministrasi(id);
      onNotify('success', 'Pengingat berhasil dihapus.');
      await loadAll();
    } catch {
      onNotify('error', 'Gagal menghapus pengingat.');
    }
  }

  function handleExportKehadiran() {
    downloadCsv(
      'rekap_kehadiran_guru_mengajar.csv',
      ['No', 'Tanggal', 'Guru', 'Sumber', 'Status', 'Jam', 'Keterangan'],
      combinedKehadiran.map((r, i) => [
        i + 1,
        r.tanggal,
        r.guruNama,
        r.sumber,
        r.status,
        r.jamMengajar,
        r.detail,
      ]),
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#14532d]">
            Administrasi Guru
          </h2>
          <p className="text-sm text-[#526358] mt-1">
            Rekap kehadiran mengajar, daftar nilai santri, catatan perkembangan akademik/akhlak/ibadah, dan pengingat tenggat administrasi.
          </p>
        </div>
        {urgentPengingatCount > 0 && (
          <button
            type="button"
            onClick={() => setActiveTab('pengingat')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-50 border border-[#ca8a04]/40 text-xs font-semibold text-[#a16207] hover:bg-amber-100 cursor-pointer shrink-0"
          >
            <AlertTriangle className="w-4 h-4" />
            {urgentPengingatCount} Pengingat Tenggat Mendesak
          </button>
        )}
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#14532d]/10 pb-3">
        {(
          [
            { key: 'kehadiran', label: 'Kehadiran Mengajar', Icon: UserCheck },
            { key: 'nilai', label: 'Daftar Nilai', Icon: BookOpen },
            { key: 'perkembangan', label: 'Catatan Perkembangan Santri', Icon: HeartHandshake },
            {
              key: 'pengingat',
              label:
                urgentPengingatCount > 0
                  ? `Pengingat Tenggat (${urgentPengingatCount})`
                  : 'Pengingat Tenggat',
              Icon: Bell,
            },
          ] as const
        ).map(({ key, label, Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
              activeTab === key
                ? 'bg-[#14532d] text-white shadow-sm'
                : 'bg-white border border-[#14532d]/15 text-[#526358] hover:text-[#14532d] hover:bg-[#f8faf5]'
            }`}
          >
            <Icon className="w-4 h-4" />
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-[#14532d]/10 p-10 text-center text-sm text-[#647469]">
          Memuat data Administrasi Guru...
        </div>
      ) : activeTab === 'kehadiran' ? (
        <div className="space-y-5">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-4">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[#647469]">
                Hadir dari Jurnal
              </p>
              <p className="font-display text-2xl font-bold text-[#15803d] tabular-nums mt-1">
                {kehadiranStats.hadirJurnal}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-4">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[#647469]">
                Hadir Manual
              </p>
              <p className="font-display text-2xl font-bold text-[#14532d] tabular-nums mt-1">
                {kehadiranStats.hadirManual}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-4">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[#a16207]">
                Izin / Sakit / Dinas
              </p>
              <p className="font-display text-2xl font-bold text-[#a16207] tabular-nums mt-1">
                {kehadiranStats.izinSakit}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-4">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[#647469]">
                Estimasi Total JP Hadir
              </p>
              <p className="font-display text-2xl font-bold text-[#14532d] tabular-nums mt-1">
                {kehadiranStats.totalJam} JP
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#14532d]/10 flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-display text-sm font-bold text-[#14532d]">
                Rekap Kehadiran Mengajar ({combinedKehadiran.length})
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportKehadiran}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#14532d]/15 text-xs font-semibold text-[#14532d] hover:bg-[#f8faf5] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export CSV
                </button>
                {canWritePersonal && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingKehadiran(null);
                      setKehadiranForm({
                        tanggal: today,
                        status: 'Hadir',
                        jamMengajar: 2,
                        keterangan: '',
                      });
                      setKehadiranModal(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Input Manual
                  </button>
                )}
              </div>
            </div>

            {combinedKehadiran.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#647469]">
                Belum ada catatan kehadiran mengajar. Isi Jurnal Mengajar atau gunakan tombol Input Manual.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm table-zebra">
                  <thead>
                    <tr className="bg-[#14532d] text-white text-left text-xs uppercase tracking-wider">
                      <th className="py-3 px-4">Tanggal</th>
                      {isLeaderOrAdmin && <th className="py-3 px-4">Guru</th>}
                      <th className="py-3 px-4">Sumber</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-center">JP</th>
                      <th className="py-3 px-4">Keterangan</th>
                      <th className="py-3 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#14532d]/10">
                    {combinedKehadiran.map((row) => (
                      <tr key={row.id}>
                        <td className="py-3 px-4 whitespace-nowrap tabular-nums text-xs font-medium text-[#17281e]">
                          {formatDateId(row.tanggal)}
                        </td>
                        {isLeaderOrAdmin && (
                          <td className="py-3 px-4 text-xs font-medium text-[#14532d]">
                            {row.guruNama}
                          </td>
                        )}
                        <td className="py-3 px-4 text-xs text-[#526358] whitespace-nowrap">
                          {row.sumber}
                        </td>
                        <td className="py-3 px-4 text-xs font-semibold whitespace-nowrap">
                          <span
                            className={
                              row.status === 'Hadir'
                                ? 'text-[#15803d]'
                                : row.status === 'Alpa'
                                  ? 'text-[#b91c1c]'
                                  : 'text-[#a16207]'
                            }
                          >
                            {row.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center tabular-nums text-xs">
                          {row.jamMengajar}
                        </td>
                        <td className="py-3 px-4 text-xs text-[#526358] max-w-xs truncate">
                          {row.detail}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {row.editable && row.raw ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingKehadiran(row.raw);
                                  setKehadiranForm({
                                    tanggal: row.raw!.tanggal,
                                    status: row.raw!.status,
                                    jamMengajar: row.raw!.jamMengajar,
                                    keterangan: row.raw!.keterangan ?? '',
                                  });
                                  setKehadiranModal(true);
                                }}
                                className="p-1.5 rounded-lg border border-[#14532d]/15 hover:bg-[#f8faf5] text-[#14532d] cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteKehadiran(row.rawId)}
                                className="p-1.5 rounded-lg border border-red-200 hover:bg-red-50 text-[#b91c1c] cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-[#647469]">Otomatis</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : activeTab === 'nilai' ? (
        <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#14532d]/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h3 className="font-display text-sm font-bold text-[#14532d]">
              Rekap Daftar Nilai ({filteredNilai.length})
            </h3>
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-[#647469] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={nilaiSearch}
                onChange={(e) => setNilaiSearch(e.target.value)}
                placeholder="Cari santri, kelas, mapel..."
                className="w-full pl-9 pr-3 py-1.5 text-sm rounded-lg border border-[#14532d]/15 bg-[#f8faf5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
              />
            </div>
          </div>
          {filteredNilai.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#647469]">
              Belum ada data nilai tersimpan. Silakan isi melalui menu Input Nilai.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm table-zebra">
                <thead>
                  <tr className="bg-[#14532d] text-white text-left text-xs uppercase tracking-wider">
                    <th className="py-3 px-4">Santri</th>
                    <th className="py-3 px-4">Kelas / Mapel</th>
                    <th className="py-3 px-4">Semester</th>
                    <th className="py-3 px-3 text-center">Harian</th>
                    <th className="py-3 px-3 text-center">Tugas</th>
                    <th className="py-3 px-3 text-center">PTS</th>
                    <th className="py-3 px-3 text-center">PAS</th>
                    <th className="py-3 px-3 text-center">Akhir</th>
                    <th className="py-3 px-3 text-center">Predikat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#14532d]/10">
                  {filteredNilai.slice(0, 200).map((n) => (
                    <tr key={n.id}>
                      <td className="py-2.5 px-4 font-semibold text-[#17281e] text-xs">
                        {n.santriNama}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-[#526358]">
                        {n.kelasNama} · {n.mapelNama}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-[#526358] whitespace-nowrap">
                        {n.semesterNama}
                      </td>
                      <td className="py-2.5 px-3 text-center tabular-nums text-xs">{n.harian}</td>
                      <td className="py-2.5 px-3 text-center tabular-nums text-xs">{n.tugas}</td>
                      <td className="py-2.5 px-3 text-center tabular-nums text-xs">{n.pts}</td>
                      <td className="py-2.5 px-3 text-center tabular-nums text-xs">{n.pas}</td>
                      <td className="py-2.5 px-3 text-center tabular-nums text-xs font-bold text-[#14532d]">
                        {n.nilaiAkhir}
                      </td>
                      <td className="py-2.5 px-3 text-center text-xs font-bold text-[#15803d]">
                        {n.predikat}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : activeTab === 'perkembangan' ? (
        <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#14532d]/10 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <div className="relative flex-1 max-w-xs">
                <Search className="w-4 h-4 text-[#647469] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={perkembanganSearch}
                  onChange={(e) => setPerkembanganSearch(e.target.value)}
                  placeholder="Cari santri atau catatan..."
                  className="w-full pl-9 pr-3 py-1.5 text-sm rounded-lg border border-[#14532d]/15 bg-[#f8faf5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
                />
              </div>
              <select
                value={perkembanganAspekFilter}
                onChange={(e) => setPerkembanganAspekFilter(e.target.value)}
                className="px-3 py-1.5 text-sm rounded-lg border border-[#14532d]/15 bg-[#f8faf5]"
              >
                <option value="semua">Semua Aspek</option>
                {ASPEK_OPTIONS.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>
            {canWritePersonal && (
              <button
                type="button"
                onClick={() => {
                  setEditingPerkembangan(null);
                  setPerkembanganForm({
                    tanggal: today,
                    santriId: santriList[0]?.id ?? '',
                    aspek: 'Akademik',
                    catatan: '',
                  });
                  setPerkembanganModal(true);
                }}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Catatan
              </button>
            )}
          </div>

          {filteredPerkembangan.length === 0 ? (
            <div className="p-8 text-center">
              <ClipboardList className="w-8 h-8 text-[#16a34a]/50 mx-auto mb-2" />
              <p className="text-sm font-medium text-[#14532d]">
                Belum ada catatan perkembangan santri
              </p>
              <p className="text-xs text-[#647469] mt-1">
                Catat perkembangan santri pada aspek Akademik, Akhlak, atau Ibadah.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm table-zebra">
                <thead>
                  <tr className="bg-[#14532d] text-white text-left text-xs uppercase tracking-wider">
                    <th className="py-3 px-4 whitespace-nowrap">Tanggal</th>
                    <th className="py-3 px-4">Santri</th>
                    <th className="py-3 px-4 whitespace-nowrap">Aspek</th>
                    <th className="py-3 px-4 min-w-[240px]">Catatan Perkembangan</th>
                    {isLeaderOrAdmin && <th className="py-3 px-4">Guru</th>}
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#14532d]/10">
                  {filteredPerkembangan.map((p) => {
                    const canEdit = isAdmin || p.ownerId === user?.uid;
                    return (
                      <tr key={p.id} className="align-top">
                        <td className="py-3 px-4 whitespace-nowrap tabular-nums text-xs text-[#526358]">
                          {formatDateId(p.tanggal)}
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-[#17281e] text-xs">{p.santriNama}</p>
                          <p className="text-[11px] text-[#647469]">{p.kelasNama || '-'}</p>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-xs font-semibold">
                          <span
                            className={
                              p.aspek === 'Akademik'
                                ? 'text-[#1d4ed8]'
                                : p.aspek === 'Akhlak'
                                  ? 'text-[#a16207]'
                                  : 'text-[#15803d]'
                            }
                          >
                            {p.aspek}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs text-[#17281e] leading-relaxed">
                          {p.catatan}
                        </td>
                        {isLeaderOrAdmin && (
                          <td className="py-3 px-4 text-xs text-[#526358] whitespace-nowrap">
                            {p.guruNama}
                          </td>
                        )}
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {canEdit && (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingPerkembangan(p);
                                  setPerkembanganForm({
                                    tanggal: p.tanggal,
                                    santriId: p.santriId,
                                    aspek: p.aspek,
                                    catatan: p.catatan,
                                  });
                                  setPerkembanganModal(true);
                                }}
                                className="p-1.5 rounded-lg border border-[#14532d]/15 hover:bg-[#f8faf5] text-[#14532d] cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeletePerkembangan(p.id)}
                                className="p-1.5 rounded-lg border border-red-200 hover:bg-red-50 text-[#b91c1c] cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#14532d]/10 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-bold text-[#14532d]">
                Pengingat Batas Pengumpulan Administrasi ({pengingatList.length})
              </h3>
              <p className="text-[11px] text-[#647469]">
                Pengingat dengan tenggat kurang dari 3 hari atau terlewat otomatis tampil di Dashboard.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingPengingat(null);
                setPengingatForm({
                  judul: '',
                  kategori: 'Jurnal Mengajar',
                  tenggat: today,
                  pesan: '',
                });
                setPengingatModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Pengingat
            </button>
          </div>

          {pengingatList.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#647469]">
              Belum ada pengingat batas pengumpulan administrasi.
            </div>
          ) : (
            <div className="divide-y divide-[#14532d]/10">
              {pengingatList.map((item) => {
                const badge = getDeadlineBadge(item.tenggat, item.selesai);
                const canDelete = isAdmin || item.ownerId === user?.uid;
                const canToggle =
                  isLeaderOrAdmin ||
                  item.ownerId === user?.uid ||
                  item.targetGuruUid === user?.uid;

                return (
                  <div
                    key={item.id}
                    className={`p-4 sm:p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-3 ${
                      badge.urgent && !item.selesai ? 'bg-red-50/40' : ''
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        disabled={!canToggle}
                        onClick={() => void handleTogglePengingat(item)}
                        className={`mt-0.5 shrink-0 cursor-pointer disabled:opacity-40 ${
                          item.selesai ? 'text-[#16a34a]' : 'text-[#647469] hover:text-[#16a34a]'
                        }`}
                        title={item.selesai ? 'Tandai belum selesai' : 'Tandai selesai'}
                      >
                        <CheckCircle2 className="w-5 h-5" />
                      </button>
                      <div>
                        <p
                          className={`text-sm font-semibold ${
                            item.selesai
                              ? 'line-through text-[#647469]'
                              : 'text-[#14532d]'
                          }`}
                        >
                          {item.judul}
                        </p>
                        <p className="text-xs text-[#526358] mt-0.5">
                          {item.kategori} &middot; Tenggat:{' '}
                          <span className="tabular-nums font-medium">
                            {formatDateId(item.tenggat)}
                          </span>{' '}
                          &middot; Sasaran: {item.targetGuruNama || 'Semua Guru'}
                        </p>
                        {item.pesan && (
                          <p className="text-xs text-[#647469] mt-1">{item.pesan}</p>
                        )}
                        <p className={`text-xs mt-1 inline-flex items-center gap-1 ${badge.cls}`}>
                          {badge.urgent && !item.selesai ? (
                            <AlertTriangle className="w-3.5 h-3.5" />
                          ) : (
                            <Clock className="w-3.5 h-3.5" />
                          )}
                          {badge.label}
                          <span className="text-[#647469] font-normal">
                            {' '}
                            · Oleh {item.authorName}
                          </span>
                        </p>
                      </div>
                    </div>

                    {canDelete && (
                      <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-start">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPengingat(item);
                            setPengingatForm({
                              judul: item.judul,
                              kategori: item.kategori,
                              tenggat: item.tenggat,
                              pesan: item.pesan ?? '',
                            });
                            setPengingatModal(true);
                          }}
                          className="p-1.5 rounded-lg border border-[#14532d]/15 hover:bg-[#f8faf5] text-[#14532d] cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeletePengingat(item.id)}
                          className="p-1.5 rounded-lg border border-red-200 hover:bg-red-50 text-[#b91c1c] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Modal: Kehadiran Manual */}
      <Modal
        open={kehadiranModal}
        onClose={() => setKehadiranModal(false)}
        title={editingKehadiran ? 'Edit Kehadiran Manual' : 'Input Kehadiran Mengajar Manual'}
        subtitle="Gunakan bila jadwal mengajar tidak tercatat melalui Jurnal Mengajar atau saat Izin/Sakit/Dinas."
      >
        <form onSubmit={(e) => void handleSaveKehadiran(e)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#14532d] mb-1">Tanggal</label>
              <input
                type="date"
                required
                value={kehadiranForm.tanggal}
                onChange={(e) => setKehadiranForm((f) => ({ ...f, tanggal: e.target.value }))}
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#14532d] mb-1">Status</label>
              <select
                value={kehadiranForm.status}
                onChange={(e) =>
                  setKehadiranForm((f) => ({
                    ...f,
                    status: e.target.value as KehadiranGuruStatus,
                  }))
                }
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20 bg-white"
              >
                {KEHADIRAN_STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#14532d] mb-1">Jumlah JP</label>
              <input
                type="number"
                min={1}
                max={12}
                required
                value={kehadiranForm.jamMengajar}
                onChange={(e) =>
                  setKehadiranForm((f) => ({ ...f, jamMengajar: Number(e.target.value) }))
                }
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20 tabular-nums"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#14532d] mb-1">Keterangan</label>
            <textarea
              rows={2}
              maxLength={MAX_LEN.kehadiranKeterangan}
              value={kehadiranForm.keterangan}
              onChange={(e) =>
                setKehadiranForm((f) => ({ ...f, keterangan: e.target.value }))
              }
              placeholder="Contoh: Menggantikan jadwal kelas 4 / tugas dinas luar..."
              className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20 resize-none"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setKehadiranModal(false)}
              className="px-4 py-2 rounded-xl border border-[#14532d]/15 text-sm text-[#526358] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingKehadiran}
              className="px-5 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-sm font-semibold cursor-pointer"
            >
              {savingKehadiran ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Catatan Perkembangan Santri */}
      <Modal
        open={perkembanganModal}
        onClose={() => setPerkembanganModal(false)}
        title={
          editingPerkembangan
            ? 'Edit Catatan Perkembangan Santri'
            : 'Tambah Catatan Perkembangan Santri'
        }
        subtitle="Dokumentasikan progres santri pada aspek akademik, akhlak, atau ibadah."
      >
        <form onSubmit={(e) => void handleSavePerkembangan(e)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#14532d] mb-1">Tanggal</label>
              <input
                type="date"
                required
                value={perkembanganForm.tanggal}
                onChange={(e) =>
                  setPerkembanganForm((f) => ({ ...f, tanggal: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#14532d] mb-1">Aspek</label>
              <select
                value={perkembanganForm.aspek}
                onChange={(e) =>
                  setPerkembanganForm((f) => ({
                    ...f,
                    aspek: e.target.value as AspekPerkembangan,
                  }))
                }
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20 bg-white"
              >
                {ASPEK_OPTIONS.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#14532d] mb-1">Santri</label>
            <select
              required
              value={perkembanganForm.santriId}
              onChange={(e) =>
                setPerkembanganForm((f) => ({ ...f, santriId: e.target.value }))
              }
              className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20 bg-white"
            >
              <option value="">Pilih Santri...</option>
              {santriList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nama} {s.kelasNama ? `(${s.kelasNama})` : ''}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#14532d] mb-1">
              Catatan Perkembangan
            </label>
            <textarea
              rows={4}
              required
              minLength={3}
              maxLength={MAX_LEN.perkembanganCatatan}
              value={perkembanganForm.catatan}
              onChange={(e) =>
                setPerkembanganForm((f) => ({ ...f, catatan: e.target.value }))
              }
              placeholder="Tuliskan observasi, capaian, atau tindak lanjut pembinaan..."
              className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20 resize-none"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPerkembanganModal(false)}
              className="px-4 py-2 rounded-xl border border-[#14532d]/15 text-sm text-[#526358] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingPerkembangan}
              className="px-5 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-sm font-semibold cursor-pointer"
            >
              {savingPerkembangan ? 'Menyimpan...' : 'Simpan Catatan'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Pengingat Administrasi */}
      <Modal
        open={pengingatModal}
        onClose={() => setPengingatModal(false)}
        title={editingPengingat ? 'Edit Pengingat' : 'Tambah Pengingat Tenggat'}
        subtitle="Batas pengumpulan yang kurang dari 3 hari atau terlewat akan memicu peringatan di Dashboard."
      >
        <form onSubmit={(e) => void handleSavePengingat(e)} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#14532d] mb-1">
              Judul Pengingat
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={MAX_LEN.pengingatJudul}
              value={pengingatForm.judul}
              onChange={(e) =>
                setPengingatForm((f) => ({ ...f, judul: e.target.value }))
              }
              placeholder="Contoh: Pengumpulan Modul Ajar Semester Genap"
              className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#14532d] mb-1">Kategori</label>
              <select
                value={pengingatForm.kategori}
                onChange={(e) =>
                  setPengingatForm((f) => ({
                    ...f,
                    kategori: e.target.value as PengingatKategori,
                  }))
                }
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20 bg-white"
              >
                {KATEGORI_PENGINGAT_OPTIONS.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#14532d] mb-1">
                Tanggal Tenggat
              </label>
              <input
                type="date"
                required
                value={pengingatForm.tenggat}
                onChange={(e) =>
                  setPengingatForm((f) => ({ ...f, tenggat: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20 tabular-nums"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#14532d] mb-1">
              Pesan Tambahan (Opsional)
            </label>
            <textarea
              rows={2}
              maxLength={MAX_LEN.pengingatPesan}
              value={pengingatForm.pesan}
              onChange={(e) =>
                setPengingatForm((f) => ({ ...f, pesan: e.target.value }))
              }
              placeholder="Mohon unggah link Google Drive pada menu Tugas & Perangkat Ajar."
              className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20 resize-none"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPengingatModal(false)}
              className="px-4 py-2 rounded-xl border border-[#14532d]/15 text-sm text-[#526358] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingPengingat}
              className="px-5 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-sm font-semibold cursor-pointer"
            >
              {savingPengingat ? 'Menyimpan...' : 'Simpan Pengingat'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
