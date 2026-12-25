import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Eye,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  UserCheck,
  Users,
  UserX,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { exportRowsToExcel } from '../../lib/excelUtils';
import {
  fetchJadwalPelajaran,
  fetchKelas,
  fetchMataPelajaran,
} from '../../services/firestoreService';
import {
  DEFAULT_BEBAN_MENGAJAR,
  daysRemainingInTrash,
  fetchBebanMengajarSettings,
  fetchGuruScoped,
  hardDeleteGuru,
  hasLegacyGuruPii,
  importGuruBatch,
  isSoftDeleted,
  migrateLegacyGuruPii,
  restoreGuru,
  saveGuruFull,
  softDeleteGuru,
  toggleGuruActiveStatus,
} from '../../services/peopleService';
import type {
  BebanMengajarSettings,
  Guru,
  JadwalPelajaran,
  Kelas,
  MataPelajaran,
} from '../../types';
import { Modal } from '../Modal';
import { GuruDetailPage } from './GuruDetailPage';
import { GuruImportModal, GuruRosterPrintModal } from './GuruImportPrintModals';
import { GuruWizardModal } from './GuruWizardModal';

interface DataGuruPageProps {
  onNotify: (type: 'success' | 'error', text: string) => void;
}

type SortKey = 'nama' | 'nip' | 'jabatan' | 'statusKepegawaian' | 'status';
type PageTab = 'daftar' | 'beban' | 'sampah';

const PAGE_SIZE = 20;

export function DataGuruPage({ onNotify }: DataGuruPageProps) {
  const { isAdmin, isKepalaSekolah, actor } = useAuth();
  const canAccess = isAdmin || isKepalaSekolah;

  const [tab, setTab] = useState<PageTab>('daftar');
  const [loading, setLoading] = useState(true);
  const [guruAll, setGuruAll] = useState<Guru[]>([]);
  const [kelasList, setKelasList] = useState<Kelas[]>([]);
  const [mapelList, setMapelList] = useState<MataPelajaran[]>([]);
  const [jadwalList, setJadwalList] = useState<JadwalPelajaran[]>([]);
  const [bebanSettings, setBebanSettings] = useState<BebanMengajarSettings>({
    ...DEFAULT_BEBAN_MENGAJAR,
  });

  const [selectedGuru, setSelectedGuru] = useState<Guru | null>(null);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [editingGuru, setEditingGuru] = useState<Guru | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [migratingPii, setMigratingPii] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    danger?: boolean;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const [search, setSearch] = useState('');
  const [jabatanFilter, setJabatanFilter] = useState('semua');
  const [statusFilter, setStatusFilter] = useState('semua');
  const [kepegFilter, setKepegFilter] = useState('semua');
  const [mapelFilter, setMapelFilter] = useState('semua');
  const [sortKey, setSortKey] = useState<SortKey>('nama');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);

  const loadData = useCallback(async () => {
    if (!canAccess) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [gList, kList, mList, jList, beban] = await Promise.all([
        fetchGuruScoped({
          isLeaderOrAdmin: true,
          includePii: true,
          includeDeleted: true,
        }),
        fetchKelas(),
        fetchMataPelajaran(),
        fetchJadwalPelajaran().catch(() => []),
        fetchBebanMengajarSettings(),
      ]);
      setGuruAll(gList);
      setKelasList(kList);
      setMapelList(mList);
      setJadwalList(jList);
      setBebanSettings(beban);
      setSelectedGuru((prev) =>
        prev ? gList.find((x) => x.id === prev.id) || null : null,
      );
    } catch {
      onNotify('error', 'Gagal memuat Data Guru dari Firestore.');
    } finally {
      setLoading(false);
    }
  }, [canAccess, onNotify]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const activeList = useMemo(
    () => guruAll.filter((g) => !isSoftDeleted(g)),
    [guruAll],
  );
  const trashList = useMemo(
    () => guruAll.filter((g) => isSoftDeleted(g)),
    [guruAll],
  );

  const hasLegacyPii = useMemo(
    () => isAdmin && hasLegacyGuruPii(activeList),
    [activeList, isAdmin],
  );

  const weeklyJamMap = useMemo(() => {
    const map = new Map<string, number>();
    jadwalList.forEach((j) => {
      if (j.guruId) {
        map.set(j.guruId, (map.get(j.guruId) || 0) + 1);
      }
    });
    return map;
  }, [jadwalList]);

  const jabatanOptions = useMemo(
    () => Array.from(new Set(activeList.map((g) => g.jabatan).filter(Boolean))).sort(),
    [activeList],
  );
  const mapelOptions = useMemo(() => {
    const set = new Set<string>();
    activeList.forEach((g) => {
      if (g.mapelUtama) set.add(g.mapelUtama);
      (g.mapelDiampu || []).forEach((m) => set.add(m));
    });
    return Array.from(set).sort();
  }, [activeList]);

  const summary = useMemo(() => {
    const total = activeList.length;
    const aktif = activeList.filter((g) => g.status === 'aktif').length;
    const kepegCounts: Record<string, number> = {};
    activeList.forEach((g) => {
      const k = g.statusKepegawaian || 'Belum Diisi';
      kepegCounts[k] = (kepegCounts[k] || 0) + 1;
    });
    return { total, aktif, kepegCounts };
  }, [activeList]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = activeList.filter((g) => {
      if (jabatanFilter !== 'semua' && g.jabatan !== jabatanFilter) return false;
      if (statusFilter !== 'semua' && g.status !== statusFilter) return false;
      if (kepegFilter !== 'semua' && (g.statusKepegawaian || '') !== kepegFilter)
        return false;
      if (mapelFilter !== 'semua') {
        const hasM =
          g.mapelUtama === mapelFilter || (g.mapelDiampu || []).includes(mapelFilter);
        if (!hasM) return false;
      }
      if (q) {
        const hay = [
          g.nama,
          g.nip,
          g.nuptk,
          g.email,
          g.jabatan,
          g.mapelUtama,
          ...(g.mapelDiampu || []),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      const av = String(a[sortKey] || '').toLowerCase();
      const bv = String(b[sortKey] || '').toLowerCase();
      const cmp = av.localeCompare(bv, 'id');
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [activeList, jabatanFilter, kepegFilter, mapelFilter, search, sortDir, sortKey, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageRows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const handleSaveGuru = async (data: Partial<Guru>, previousEmail?: string) => {
    await saveGuruFull(data, actor, {
      id: editingGuru?.id,
      previousEmail,
    });
    onNotify(
      'success',
      editingGuru
        ? `Biodata ${data.nama} berhasil diperbarui.`
        : `Guru baru ${data.nama} ditambahkan dan emailnya siap untuk login otomatis.`,
    );
    await loadData();
  };

  const handleImportGuru = async (rows: Array<Partial<Guru>>) => {
    const count = await importGuruBatch(rows, actor);
    onNotify('success', `${count} data guru berhasil diimpor dari Excel.`);
    await loadData();
  };

  const handleExportExcel = () => {
    exportRowsToExcel(
      'Data_Guru_SDIQU_Al_Bahjah',
      'Data Guru',
      filtered.map((g, idx) => ({
        No: idx + 1,
        Nama: g.nama,
        NIP: g.nip || '',
        NUPTK: g.nuptk || '',
        NIK: g.nik || '',
        JK: g.jenisKelamin,
        Jabatan: g.jabatan,
        'Mapel Diampu': (g.mapelDiampu || []).join(', ') || g.mapelUtama || '',
        'Status Kepegawaian': g.statusKepegawaian || '',
        'Status Aktif': g.status === 'aktif' ? 'Aktif' : 'Nonaktif',
        'Jam/Minggu': weeklyJamMap.get(g.id) || 0,
        Email: g.email || '',
        'No HP': g.noHp || '',
        Pendidikan: g.pendidikanTerakhir || '',
        Alamat: g.alamat || '',
      })),
    );
    onNotify('success', `Mengekspor ${filtered.length} baris data guru ke Excel.`);
  };

  const handleMigratePii = async () => {
    setMigratingPii(true);
    try {
      const count = await migrateLegacyGuruPii(actor);
      onNotify(
        'success',
        count > 0
          ? `${count} data pribadi guru berhasil dipisahkan ke koleksi aman.`
          : 'Seluruh data guru sudah terpisah dengan aman.',
      );
      await loadData();
    } catch {
      onNotify('error', 'Gagal memigrasi data pribadi guru.');
    } finally {
      setMigratingPii(false);
    }
  };

  if (!canAccess) {
    return (
      <div className="bg-white rounded-2xl border border-[#14532d]/12 p-8 text-center max-w-xl mx-auto">
        <ShieldAlert className="h-10 w-10 mx-auto text-amber-600 mb-3" />
        <h2 className="font-display text-lg font-semibold text-[#14532d]">
          Akses Dibatasi
        </h2>
        <p className="text-sm text-[#526358] mt-1.5">
          Menu <strong>Data Guru</strong> hanya dapat diakses oleh Admin dan Kepala
          Sekolah / Waka Kurikulum. Untuk mengelola biodata Anda sendiri, silakan buka
          menu <strong>Profil Saya</strong>.
        </p>
      </div>
    );
  }

  if (selectedGuru) {
    return (
      <>
        <GuruDetailPage
          guru={selectedGuru}
          onBack={() => setSelectedGuru(null)}
          onEdit={(g) => {
            setEditingGuru(g);
            setWizardOpen(true);
          }}
          onChanged={loadData}
          onNotify={onNotify}
        />
        <GuruWizardModal
          open={wizardOpen}
          onClose={() => setWizardOpen(false)}
          editing={editingGuru}
          existingGuru={activeList}
          kelasList={kelasList}
          mapelList={mapelList}
          jadwalList={jadwalList}
          onSave={handleSaveGuru}
        />
      </>
    );
  }

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Header & KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-2xl border border-[#14532d]/10 p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs text-[#526358]">
            <Users className="h-4 w-4 text-[#16a34a]" />
            Total Guru
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-[#14532d] tabular-nums">
            {summary.total}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-[#14532d]/10 p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs text-[#526358]">
            <UserCheck className="h-4 w-4 text-[#16a34a]" />
            Guru Aktif
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-[#15803d] tabular-nums">
            {summary.aktif}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-[#14532d]/10 p-4 shadow-sm col-span-2">
          <p className="text-xs text-[#526358] mb-2">Jumlah per Status Kepegawaian</p>
          <div className="flex flex-wrap gap-2">
            {Object.entries(summary.kepegCounts).map(([k, v]) => (
              <span
                key={k}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#eefbf3] text-[#14532d] text-xs font-medium"
              >
                {k}: <strong className="tabular-nums">{v}</strong>
              </span>
            ))}
            {Object.keys(summary.kepegCounts).length === 0 && (
              <span className="text-xs text-[#526358]">Belum ada data.</span>
            )}
          </div>
        </div>
      </div>

      {/* Legacy PII Migration Alert */}
      {hasLegacyPii && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm text-amber-900">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
            <span>
              Ditemukan data pribadi guru lama (NIP/email/no HP) yang masih tersimpan di
              dokumen publik <strong>guru</strong>. Pindahkan ke koleksi aman{' '}
              <strong>guruPii</strong> dan buat indeks login otomatis.
            </span>
          </div>
          <button
            type="button"
            disabled={migratingPii}
            onClick={() => void handleMigratePii()}
            className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-60"
          >
            {migratingPii ? 'Memindahkan...' : 'Pisahkan Data Pribadi'}
          </button>
        </div>
      )}

      {/* Main Card */}
      <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-4 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-[#14532d]/10">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setTab('daftar')}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold cursor-pointer ${
                tab === 'daftar'
                  ? 'bg-[#14532d] text-white'
                  : 'bg-[#eefbf3] text-[#14532d] hover:bg-[#dcfce7]'
              }`}
            >
              Daftar Guru ({activeList.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('beban')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold cursor-pointer ${
                tab === 'beban'
                  ? 'bg-[#14532d] text-white'
                  : 'bg-[#eefbf3] text-[#14532d] hover:bg-[#dcfce7]'
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              Rekap Beban Mengajar
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setTab('sampah')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold cursor-pointer ${
                  tab === 'sampah'
                    ? 'bg-[#14532d] text-white'
                    : 'bg-[#eefbf3] text-[#14532d] hover:bg-[#dcfce7]'
                }`}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Tempat Sampah ({trashList.length})
              </button>
            )}
          </div>

          {tab === 'daftar' && (
            <div className="flex flex-wrap gap-2">
              {isAdmin && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingGuru(null);
                      setWizardOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-xs sm:text-sm font-semibold cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    Tambah Guru
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#14532d]/20 bg-white hover:bg-[#dcfce7]/50 text-[#14532d] text-xs sm:text-sm font-medium cursor-pointer"
                  >
                    <Upload className="h-4 w-4" />
                    Import Excel
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={handleExportExcel}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#14532d]/20 bg-white hover:bg-[#dcfce7]/50 text-[#14532d] text-xs sm:text-sm font-medium cursor-pointer"
              >
                <Download className="h-4 w-4" />
                Export Excel
              </button>
              <button
                type="button"
                onClick={() => setPrintOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#14532d]/20 bg-white hover:bg-[#dcfce7]/50 text-[#14532d] text-xs sm:text-sm font-medium cursor-pointer"
              >
                <Printer className="h-4 w-4" />
                Cetak
              </button>
            </div>
          )}
        </div>

        {loading ? (
          <div className="space-y-3 mt-5">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-14 rounded-xl bg-[#eefbf3] animate-pulse" />
            ))}
          </div>
        ) : tab === 'daftar' ? (
          <>
            {/* Filters */}
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              <div className="relative lg:col-span-2">
                <Search className="h-4 w-4 text-[#526358] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Cari nama, NIP, NUPTK, email, atau mapel..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#14532d]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
                />
              </div>
              <select
                value={jabatanFilter}
                onChange={(e) => {
                  setJabatanFilter(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-2 rounded-xl border border-[#14532d]/20 text-xs sm:text-sm bg-white"
              >
                <option value="semua">Semua Jabatan</option>
                {jabatanOptions.map((j) => (
                  <option key={j} value={j}>{j}</option>
                ))}
              </select>
              <select
                value={kepegFilter}
                onChange={(e) => {
                  setKepegFilter(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-2 rounded-xl border border-[#14532d]/20 text-xs sm:text-sm bg-white"
              >
                <option value="semua">Semua Status Kepeg.</option>
                {['PNS', 'PPPK', 'GTY', 'GTT', 'Honorer'].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={mapelFilter}
                  onChange={(e) => {
                    setMapelFilter(e.target.value);
                    setPage(1);
                  }}
                  className="px-2.5 py-2 rounded-xl border border-[#14532d]/20 text-xs bg-white"
                >
                  <option value="semua">Semua Mapel</option>
                  {mapelOptions.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                  className="px-2.5 py-2 rounded-xl border border-[#14532d]/20 text-xs bg-white"
                >
                  <option value="semua">Semua</option>
                  <option value="aktif">Aktif</option>
                  <option value="nonaktif">Nonaktif</option>
                </select>
              </div>
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block mt-4 overflow-x-auto rounded-xl border border-[#14532d]/10">
              <table className="w-full text-sm text-left table-zebra">
                <thead className="bg-[#14532d] text-white text-xs font-medium">
                  <tr>
                    <th className="px-4 py-3">
                      <button type="button" onClick={() => toggleSort('nama')} className="inline-flex items-center gap-1 cursor-pointer">
                        Guru <ArrowUpDown className="h-3 w-3 opacity-70" />
                      </button>
                    </th>
                    <th className="px-4 py-3 whitespace-nowrap">
                      <button type="button" onClick={() => toggleSort('nip')} className="inline-flex items-center gap-1 cursor-pointer">
                        NIP / NUPTK <ArrowUpDown className="h-3 w-3 opacity-70" />
                      </button>
                    </th>
                    <th className="px-4 py-3">
                      <button type="button" onClick={() => toggleSort('jabatan')} className="inline-flex items-center gap-1 cursor-pointer">
                        Jabatan <ArrowUpDown className="h-3 w-3 opacity-70" />
                      </button>
                    </th>
                    <th className="px-4 py-3">Mapel Diampu</th>
                    <th className="px-4 py-3 whitespace-nowrap">Kepegawaian</th>
                    <th className="px-4 py-3 whitespace-nowrap">Status</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#14532d]/10 bg-white">
                  {pageRows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-12 text-center text-[#526358]">
                        Tidak ada data guru yang sesuai filter.
                      </td>
                    </tr>
                  ) : (
                    pageRows.map((g) => (
                      <tr key={g.id}>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <div className="h-10 w-10 rounded-full bg-[#dcfce7] border border-[#14532d]/15 overflow-hidden flex items-center justify-center shrink-0">
                              {g.foto ? (
                                <img src={g.foto} alt={g.nama} className="h-full w-full object-cover" />
                              ) : (
                                <span className="font-display font-bold text-[#14532d] text-xs">
                                  {g.nama.slice(0, 1).toUpperCase()}
                                </span>
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-[#14532d] truncate">{g.nama}</p>
                              <p className="text-[11px] text-[#526358] truncate">{g.email || '-'}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs tabular-nums whitespace-nowrap text-[#3b4d42]">
                          {g.nip || g.nuptk || '-'}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#14532d] font-medium">
                          {g.jabatan}
                          {g.waliKelasNama && (
                            <span className="block text-[11px] text-[#526358]">
                              Wali: {g.waliKelasNama}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#3b4d42] max-w-[200px]">
                          {(g.mapelDiampu && g.mapelDiampu.length > 0
                            ? g.mapelDiampu.join(', ')
                            : g.mapelUtama) || '-'}
                        </td>
                        <td className="px-4 py-3 text-xs whitespace-nowrap">
                          {g.statusKepegawaian ? (
                            <span className="px-2 py-0.5 rounded bg-[#eefbf3] text-[#14532d] font-semibold">
                              {g.statusKepegawaian}
                            </span>
                          ) : (
                            '-'
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded font-semibold ${
                              g.status === 'aktif'
                                ? 'bg-[#dcfce7] text-[#15803d]'
                                : 'bg-gray-200 text-gray-700'
                            }`}
                          >
                            {g.status === 'aktif' ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setSelectedGuru(g)}
                            className="p-1.5 rounded-lg text-[#14532d] hover:bg-[#dcfce7] cursor-pointer"
                            title="Lihat Profil"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          {isAdmin && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingGuru(g);
                                  setWizardOpen(true);
                                }}
                                className="p-1.5 rounded-lg text-[#14532d] hover:bg-[#dcfce7] cursor-pointer"
                                title="Edit"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmDialog({
                                    title: g.status === 'aktif' ? 'Nonaktifkan Guru' : 'Aktifkan Guru',
                                    message:
                                      g.status === 'aktif'
                                        ? `Nonaktifkan ${g.nama}? Guru tidak akan bisa login tetapi riwayat jurnal dan nilainya tetap tersimpan.`
                                        : `Aktifkan kembali akun ${g.nama}?`,
                                    confirmLabel: g.status === 'aktif' ? 'Nonaktifkan' : 'Aktifkan',
                                    onConfirm: async () => {
                                      await toggleGuruActiveStatus(
                                        g,
                                        g.status === 'aktif' ? 'nonaktif' : 'aktif',
                                        actor,
                                      );
                                      onNotify('success', `Status ${g.nama} diperbarui.`);
                                      await loadData();
                                    },
                                  })
                                }
                                className="p-1.5 rounded-lg text-amber-700 hover:bg-amber-50 cursor-pointer"
                                title={g.status === 'aktif' ? 'Nonaktifkan' : 'Aktifkan'}
                              >
                                {g.status === 'aktif' ? (
                                  <UserX className="h-4 w-4" />
                                ) : (
                                  <UserCheck className="h-4 w-4" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmDialog({
                                    title: 'Pindahkan ke Tempat Sampah',
                                    message: `Pindahkan ${g.nama} ke Tempat Sampah? Data dapat dipulihkan dalam 30 hari.`,
                                    confirmLabel: 'Hapus',
                                    danger: true,
                                    onConfirm: async () => {
                                      await softDeleteGuru(g, actor);
                                      onNotify('success', `${g.nama} dipindahkan ke Tempat Sampah.`);
                                      await loadData();
                                    },
                                  })
                                }
                                className="p-1.5 rounded-lg text-red-700 hover:bg-red-50 cursor-pointer"
                                title="Hapus"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile Card View */}
            <div className="md:hidden mt-4 space-y-3">
              {pageRows.length === 0 ? (
                <p className="text-center text-sm text-[#526358] py-8">
                  Tidak ada data guru yang sesuai filter.
                </p>
              ) : (
                pageRows.map((g) => (
                  <div
                    key={g.id}
                    className="p-4 rounded-xl bg-[#f8faf5] border border-[#14532d]/12 space-y-2.5"
                  >
                    <div className="flex items-start gap-3">
                      <div className="h-12 w-12 rounded-full bg-[#dcfce7] border border-[#14532d]/15 overflow-hidden flex items-center justify-center shrink-0">
                        {g.foto ? (
                          <img src={g.foto} alt={g.nama} className="h-full w-full object-cover" />
                        ) : (
                          <span className="font-display font-bold text-[#14532d]">
                            {g.nama.slice(0, 1).toUpperCase()}
                          </span>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-[#14532d] text-sm truncate">{g.nama}</p>
                        <p className="text-xs text-[#526358]">{g.jabatan}</p>
                        <p className="text-[11px] text-[#526358] tabular-nums mt-0.5">
                          NIP/NUPTK: {g.nip || g.nuptk || '-'}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold shrink-0 ${
                          g.status === 'aktif'
                            ? 'bg-[#dcfce7] text-[#15803d]'
                            : 'bg-gray-200 text-gray-700'
                        }`}
                      >
                        {g.status === 'aktif' ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2 text-[11px] text-[#3b4d42]">
                      {g.statusKepegawaian && (
                        <span className="px-2 py-0.5 rounded bg-white border border-[#14532d]/15 font-medium">
                          {g.statusKepegawaian}
                        </span>
                      )}
                      {g.mapelUtama && (
                        <span className="px-2 py-0.5 rounded bg-[#eefbf3] text-[#14532d]">
                          {g.mapelUtama}
                        </span>
                      )}
                    </div>
                    <div className="flex justify-end gap-2 pt-2 border-t border-[#14532d]/10">
                      <button
                        type="button"
                        onClick={() => setSelectedGuru(g)}
                        className="px-3 py-1.5 rounded-lg bg-[#14532d] text-white text-xs font-semibold cursor-pointer"
                      >
                        Lihat
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingGuru(g);
                            setWizardOpen(true);
                          }}
                          className="px-3 py-1.5 rounded-lg border border-[#14532d]/20 bg-white text-[#14532d] text-xs font-semibold cursor-pointer"
                        >
                          Edit
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Pagination */}
            {filtered.length > 0 && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[#526358]">
                <span className="tabular-nums">
                  Menampilkan {(currentPage - 1) * PAGE_SIZE + 1}–
                  {Math.min(currentPage * PAGE_SIZE, filtered.length)} dari {filtered.length} guru
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="p-1.5 rounded-lg border border-[#14532d]/20 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="px-2 font-semibold text-[#14532d] tabular-nums">
                    {currentPage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={currentPage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="p-1.5 rounded-lg border border-[#14532d]/20 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}
          </>
        ) : tab === 'beban' ? (
          <div className="mt-4 space-y-4">
            <div className="p-3.5 rounded-xl bg-[#eefbf3] border border-[#16a34a]/20 text-xs text-[#14532d] flex flex-wrap items-center justify-between gap-2">
              <span>
                Batas standar beban mengajar aktif:{' '}
                <strong className="tabular-nums">
                  {bebanSettings.minJam}–{bebanSettings.maxJam} JP / minggu
                </strong>
                . Dapat diubah oleh Admin di menu Pengaturan &rarr; Beban Mengajar.
              </span>
            </div>

            <div className="overflow-x-auto rounded-xl border border-[#14532d]/10">
              <table className="w-full text-xs sm:text-sm text-left table-zebra">
                <thead className="bg-[#14532d] text-white">
                  <tr>
                    <th className="px-4 py-3">Nama Guru</th>
                    <th className="px-4 py-3">Jabatan</th>
                    <th className="px-4 py-3 text-center">Jumlah JP / Minggu</th>
                    <th className="px-4 py-3">Status Beban</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#14532d]/10 bg-white">
                  {activeList.map((g) => {
                    const jp = weeklyJamMap.get(g.id) || 0;
                    const under = jp < bebanSettings.minJam;
                    const over = jp > bebanSettings.maxJam;
                    return (
                      <tr key={g.id}>
                        <td className="px-4 py-3 font-medium text-[#14532d]">{g.nama}</td>
                        <td className="px-4 py-3 text-xs text-[#526358]">{g.jabatan}</td>
                        <td className="px-4 py-3 text-center font-bold tabular-nums text-[#14532d]">
                          {jp} JP
                        </td>
                        <td className="px-4 py-3 text-xs">
                          {under ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                              <AlertTriangle className="h-3.5 w-3.5" />
                              Kurang ({bebanSettings.minJam - jp} JP)
                            </span>
                          ) : over ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-100 text-red-700 font-semibold">
                              <AlertTriangle className="h-3.5 w-3.5" />
                              Berlebih (+{jp - bebanSettings.maxJam} JP)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#dcfce7] text-[#15803d] font-semibold">
                              Ideal
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {trashList.length === 0 ? (
              <p className="text-center text-sm text-[#526358] py-10">
                Tempat sampah kosong. Data guru yang dihapus akan disimpan 30 hari sebelum dihapus permanen.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[#14532d]/10">
                <table className="w-full text-xs sm:text-sm text-left table-zebra">
                  <thead className="bg-[#14532d] text-white">
                    <tr>
                      <th className="px-4 py-3">Nama Guru</th>
                      <th className="px-4 py-3">Jabatan</th>
                      <th className="px-4 py-3">Sisa Waktu Pulih</th>
                      <th className="px-4 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#14532d]/10 bg-white">
                    {trashList.map((g) => (
                      <tr key={g.id}>
                        <td className="px-4 py-3 font-medium text-[#14532d]">{g.nama}</td>
                        <td className="px-4 py-3 text-xs text-[#526358]">{g.jabatan}</td>
                        <td className="px-4 py-3 text-xs tabular-nums text-amber-800 font-semibold">
                          {daysRemainingInTrash(g.deletedAt)} hari lagi
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                          <button
                            type="button"
                            onClick={() =>
                              void (async () => {
                                await restoreGuru(g, actor);
                                onNotify('success', `${g.nama} berhasil dipulihkan.`);
                                await loadData();
                              })()
                            }
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#dcfce7] text-[#14532d] text-xs font-semibold cursor-pointer"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Pulihkan
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDialog({
                                title: 'Hapus Permanen',
                                message: `Hapus permanen data guru ${g.nama}? Tindakan ini tidak dapat dibatalkan.`,
                                confirmLabel: 'Hapus Permanen',
                                danger: true,
                                onConfirm: async () => {
                                  await hardDeleteGuru(g, actor);
                                  onNotify('success', `${g.nama} dihapus permanen.`);
                                  await loadData();
                                },
                              })
                            }
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-50 text-red-700 text-xs font-semibold cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Hapus Permanen
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modals */}
      <GuruWizardModal
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        editing={editingGuru}
        existingGuru={activeList}
        kelasList={kelasList}
        mapelList={mapelList}
        jadwalList={jadwalList}
        onSave={handleSaveGuru}
      />

      <GuruImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        existingGuru={activeList}
        onImport={handleImportGuru}
      />

      <GuruRosterPrintModal
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        guruList={filtered}
      />

      <Modal
        open={Boolean(confirmDialog)}
        onClose={() => setConfirmDialog(null)}
        title={confirmDialog?.title || 'Konfirmasi'}
        maxWidthClass="max-w-md"
      >
        <p className="text-sm text-[#3b4d42] leading-relaxed">{confirmDialog?.message}</p>
        <div className="mt-6 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={() => setConfirmDialog(null)}
            className="px-4 py-2 rounded-xl border border-[#14532d]/20 text-sm font-medium text-[#14532d] cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={() =>
              void (async () => {
                if (!confirmDialog) return;
                try {
                  await confirmDialog.onConfirm();
                } catch {
                  onNotify('error', 'Operasi gagal dijalankan.');
                } finally {
                  setConfirmDialog(null);
                }
              })()
            }
            className={`px-4 py-2 rounded-xl text-white text-sm font-semibold cursor-pointer ${
              confirmDialog?.danger
                ? 'bg-red-700 hover:bg-red-800'
                : 'bg-[#16a34a] hover:bg-[#15803d]'
            }`}
          >
            {confirmDialog?.confirmLabel}
          </button>
        </div>
      </Modal>
    </div>
  );
}
