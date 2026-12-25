import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileSpreadsheet,
  IdCard,
  ImagePlus,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Search,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { exportRowsToExcel } from '../../lib/excelUtils';
import {
  fetchKelas,
  fetchTahunAjaran,
  hasLegacySantriPii,
  migrateLegacySantriPii,
} from '../../services/firestoreService';
import {
  bulkMoveSantriKelas,
  changeSantriStatus,
  daysRemainingInTrash,
  fetchSantriScoped,
  hardDeleteSantri,
  importSantriBatch,
  isSoftDeleted,
  restoreSantri,
  saveSantriFull,
  softDeleteSantri,
  updateSantriPhoto,
} from '../../services/peopleService';
import type { Kelas, Santri, StudentStatus } from '../../types';
import { Modal } from '../Modal';
import { BulkPhotoUploadModal } from './BulkPhotoUploadModal';
import { SantriDetailPage } from './SantriDetailPage';
import { SantriImportModal } from './SantriImportModal';
import { SantriCardsModal, SantriRosterPrintModal } from './SantriPrintModals';
import { BulkMoveKelasModal, SantriStatusModal } from './SantriStatusModal';
import { SantriWizardModal } from './SantriWizardModal';

interface DataSantriPageProps {
  onNotify: (type: 'success' | 'error', text: string) => void;
}

type SortKey = 'nama' | 'nis' | 'nisn' | 'kelasNama' | 'jenisKelamin' | 'status';

const PAGE_SIZE = 20;

const STATUS_BADGES: Record<StudentStatus, { label: string; cls: string }> = {
  aktif: { label: 'Aktif', cls: 'bg-[#dcfce7] text-[#14532d]' },
  lulus: { label: 'Lulus', cls: 'bg-sky-100 text-sky-800' },
  pindah: { label: 'Pindah/Mutasi', cls: 'bg-amber-100 text-amber-800' },
  keluar: { label: 'Keluar', cls: 'bg-red-100 text-red-800' },
};

export function DataSantriPage({ onNotify }: DataSantriPageProps) {
  const { isAdmin, isKepalaSekolah, profile, actor } = useAuth();
  const isLeaderOrAdmin = isAdmin || isKepalaSekolah;

  const [loading, setLoading] = useState(true);
  const [allSantri, setAllSantri] = useState<Santri[]>([]);
  const [kelasList, setKelasList] = useState<Kelas[]>([]);
  const [tahunAjaranAktif, setTahunAjaranAktif] = useState('');
  const [hasLegacyPii, setHasLegacyPii] = useState(false);
  const [migratingPii, setMigratingPii] = useState(false);

  const [viewMode, setViewMode] = useState<'active' | 'trash'>('active');
  const [selectedSantri, setSelectedSantri] = useState<Santri | null>(null);

  // Filters & sorting
  const [search, setSearch] = useState('');
  const [filterKelas, setFilterKelas] = useState('semua');
  const [filterStatus, setFilterStatus] = useState<'semua' | StudentStatus>('semua');
  const [filterGender, setFilterGender] = useState<'semua' | 'L' | 'P'>('semua');
  const [filterTahun, setFilterTahun] = useState('semua');
  const [sortKey, setSortKey] = useState<SortKey>('nama');
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);

  // Bulk selection
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Modals
  const [wizardOpen, setWizardOpen] = useState(false);
  const [editingSantri, setEditingSantri] = useState<Santri | null>(null);
  const [statusTarget, setStatusTarget] = useState<Santri | null>(null);
  const [bulkMoveOpen, setBulkMoveOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [photoBulkOpen, setPhotoBulkOpen] = useState(false);
  const [cardsOpen, setCardsOpen] = useState(false);
  const [rosterPrintOpen, setRosterPrintOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Santri | null>(null);
  const [hardDeleteTarget, setHardDeleteTarget] = useState<Santri | null>(null);
  const [working, setWorking] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [k, ta, sList] = await Promise.all([
        fetchKelas(),
        fetchTahunAjaran(),
        fetchSantriScoped({
          isLeaderOrAdmin,
          assignedKelasIds: profile?.assignedKelasIds,
          includePii: isLeaderOrAdmin,
          includeDeleted: isAdmin,
        }),
      ]);
      setKelasList(k);
      setTahunAjaranAktif(ta.find((x) => x.status === 'aktif')?.nama || String(new Date().getFullYear()));
      setAllSantri(sList);
      if (isAdmin) {
        const nonPii = await fetchSantriScoped({
          isLeaderOrAdmin: true,
          includePii: false,
          includeDeleted: true,
        });
        setHasLegacyPii(hasLegacySantriPii(nonPii));
      }
    } catch {
      onNotify('error', 'Gagal memuat Data Santri. Silakan coba kembali.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, isLeaderOrAdmin, onNotify, profile?.assignedKelasIds]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Refresh selectedSantri if list reloads
  useEffect(() => {
    if (!selectedSantri) return;
    const updated = allSantri.find((s) => s.id === selectedSantri.id);
    if (updated) setSelectedSantri(updated);
  }, [allSantri, selectedSantri]);

  const activeList = useMemo(
    () => allSantri.filter((s) => !isSoftDeleted(s)),
    [allSantri],
  );
  const trashList = useMemo(
    () => allSantri.filter((s) => isSoftDeleted(s)),
    [allSantri],
  );

  const tahunOptions = useMemo(() => {
    const years = new Set<string>();
    activeList.forEach((s) => {
      if (s.tahunMasuk) years.add(s.tahunMasuk);
    });
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [activeList]);

  // Summary cards
  const summary = useMemo(() => {
    const aktif = activeList.filter((s) => s.status === 'aktif');
    const putra = aktif.filter((s) => s.jenisKelamin === 'L').length;
    const putri = aktif.filter((s) => s.jenisKelamin === 'P').length;
    const perKelas = new Map<string, number>();
    aktif.forEach((s) => {
      const label = s.kelasNama || `Kelas ${s.tingkat}`;
      perKelas.set(label, (perKelas.get(label) || 0) + 1);
    });
    return {
      totalAktif: aktif.length,
      putra,
      putri,
      perKelas: Array.from(perKelas.entries()).sort((a, b) => a[0].localeCompare(b[0], 'id')),
    };
  }, [activeList]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = (viewMode === 'trash' ? trashList : activeList).filter((s) => {
      if (q) {
        const hay = `${s.nama} ${s.nis} ${isLeaderOrAdmin ? s.nisn || '' : ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (filterKelas !== 'semua' && s.kelasId !== filterKelas) return false;
      if (viewMode === 'active' && filterStatus !== 'semua' && s.status !== filterStatus) return false;
      if (filterGender !== 'semua' && s.jenisKelamin !== filterGender) return false;
      if (filterTahun !== 'semua' && (s.tahunMasuk || '') !== filterTahun) return false;
      return true;
    });

    list.sort((a, b) => {
      const va = String(a[sortKey] || '').toLowerCase();
      const vb = String(b[sortKey] || '').toLowerCase();
      const cmp = va.localeCompare(vb, 'id');
      return sortAsc ? cmp : -cmp;
    });
    return list;
  }, [
    viewMode,
    trashList,
    activeList,
    search,
    isLeaderOrAdmin,
    filterKelas,
    filterStatus,
    filterGender,
    filterTahun,
    sortKey,
    sortAsc,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = useMemo(
    () => filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filtered, page],
  );

  useEffect(() => {
    setPage(1);
  }, [search, filterKelas, filterStatus, filterGender, filterTahun, viewMode]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc((p) => !p);
    else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const toggleSelectPage = () => {
    const pageIds = paginated.map((s) => s.id);
    const allChecked = pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));
    if (allChecked) {
      setSelectedIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const handleSaveSantri = async (data: Partial<Santri>, isDraft: boolean) => {
    await saveSantriFull(data, actor, {
      id: editingSantri?.id,
      tahunAjaranAktif,
    });
    onNotify(
      'success',
      isDraft
        ? 'Biodata santri disimpan sebagai draf.'
        : editingSantri
          ? 'Biodata santri berhasil diperbarui.'
          : 'Santri baru berhasil ditambahkan.',
    );
    await loadData();
  };

  const handleExportExcel = () => {
    exportRowsToExcel(
      `Data_Santri_SDIQU_${new Date().toISOString().slice(0, 10)}.xlsx`,
      'Data Santri',
      filtered.map((s, idx) => ({
        No: idx + 1,
        NIS: s.nis,
        ...(isLeaderOrAdmin ? { NISN: s.nisn || '', NIK: s.nik || '' } : {}),
        'Nama Lengkap': s.nama,
        'L/P': s.jenisKelamin,
        Kelas: s.kelasNama || `Kelas ${s.tingkat}`,
        'Tahun Masuk': s.tahunMasuk || '',
        Status: STATUS_BADGES[s.status]?.label || s.status,
        ...(isLeaderOrAdmin
          ? {
              'Tempat Lahir': s.tempatLahir || '',
              'Tanggal Lahir': s.tanggalLahir || '',
              Alamat: s.alamat || '',
              'Nama Ayah': s.namaAyah || '',
              'Nama Ibu': s.namaIbu || '',
              'Nama Wali': s.namaWali || '',
              'No HP Wali': s.noHpWali || '',
            }
          : {}),
      })),
    );
    onNotify('success', 'Data santri berhasil diekspor ke Excel.');
  };

  const handleMigrateLegacy = async () => {
    setMigratingPii(true);
    try {
      const count = await migrateLegacySantriPii();
      onNotify('success', `${count} data pribadi santri berhasil dipisahkan ke koleksi aman.`);
      await loadData();
    } catch {
      onNotify('error', 'Gagal memisahkan data pribadi santri lama.');
    } finally {
      setMigratingPii(false);
    }
  };

  const handleConfirmSoftDelete = async () => {
    if (!deleteTarget) return;
    setWorking(true);
    try {
      await softDeleteSantri(deleteTarget, actor);
      onNotify('success', `${deleteTarget.nama} dipindahkan ke Tempat Sampah (30 hari).`);
      setDeleteTarget(null);
      await loadData();
    } catch {
      onNotify('error', 'Gagal menghapus data santri.');
    } finally {
      setWorking(false);
    }
  };

  const handleConfirmHardDelete = async () => {
    if (!hardDeleteTarget) return;
    setWorking(true);
    try {
      await hardDeleteSantri(hardDeleteTarget, actor);
      onNotify('success', `${hardDeleteTarget.nama} dihapus permanen.`);
      setHardDeleteTarget(null);
      await loadData();
    } catch {
      onNotify('error', 'Gagal menghapus permanen data santri.');
    } finally {
      setWorking(false);
    }
  };

  // Detail Profile View
  if (selectedSantri) {
    return (
      <>
        <SantriDetailPage
          santri={selectedSantri}
          onBack={() => setSelectedSantri(null)}
          onEdit={
            isAdmin
              ? () => {
                  setEditingSantri(selectedSantri);
                  setWizardOpen(true);
                }
              : undefined
          }
          onChangeStatus={
            isAdmin ? () => setStatusTarget(selectedSantri) : undefined
          }
        />
        <SantriWizardModal
          open={wizardOpen}
          onClose={() => setWizardOpen(false)}
          editing={editingSantri}
          existingSantri={activeList}
          kelasList={kelasList}
          onSave={handleSaveSantri}
        />
        <SantriStatusModal
          open={Boolean(statusTarget)}
          onClose={() => setStatusTarget(null)}
          santri={statusTarget}
          onConfirm={async (payload) => {
            if (!statusTarget) return;
            await changeSantriStatus({
              santri: statusTarget,
              ...payload,
              tahunAjaranAktif,
              actor,
            });
            onNotify('success', `Status ${statusTarget.nama} berhasil diubah.`);
            await loadData();
          }}
        />
      </>
    );
  }

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#14532d]">
            Data Santri
          </h2>
          <p className="text-sm text-[#526358] mt-1">
            {isLeaderOrAdmin
              ? 'Kelola biodata lengkap santri, mutasi/kenaikan kelas, import Excel, kartu identitas QR, dan cetak.'
              : 'Daftar santri pada kelas yang Anda ajar (nama, NIS, kelas, dan foto).'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <>
              <button
                type="button"
                onClick={() => {
                  setEditingSantri(null);
                  setWizardOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-xs sm:text-sm font-semibold cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Tambah Santri
              </button>
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#14532d]/20 bg-white hover:bg-[#dcfce7]/50 text-[#14532d] text-xs sm:text-sm font-medium cursor-pointer"
              >
                <Upload className="h-4 w-4" />
                Import Excel
              </button>
              <button
                type="button"
                onClick={() => setPhotoBulkOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#14532d]/20 bg-white hover:bg-[#dcfce7]/50 text-[#14532d] text-xs sm:text-sm font-medium cursor-pointer"
              >
                <ImagePlus className="h-4 w-4" />
                Foto Massal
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
            onClick={() => setCardsOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#14532d]/20 bg-white hover:bg-[#dcfce7]/50 text-[#14532d] text-xs sm:text-sm font-medium cursor-pointer"
          >
            <IdCard className="h-4 w-4" />
            Kartu QR
          </button>
          <button
            type="button"
            onClick={() => setRosterPrintOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#14532d] hover:bg-[#0f3f22] text-white text-xs sm:text-sm font-medium cursor-pointer"
          >
            <Printer className="h-4 w-4" />
            Cetak Daftar
          </button>
        </div>
      </div>

      {/* Legacy PII Migration Warning */}
      {isAdmin && hasLegacyPii && (
        <div className="rounded-2xl bg-amber-50 border border-[#ca8a04]/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-sm text-[#854d0e]">
            <ShieldAlert className="h-5 w-5 shrink-0 mt-0.5" />
            <p>
              Ditemukan kolom data pribadi lama di dokumen santri. Klik tombol di
              samping untuk memisahkannya ke penyimpanan terproteksi.
            </p>
          </div>
          <button
            type="button"
            disabled={migratingPii}
            onClick={() => void handleMigrateLegacy()}
            className="px-4 py-2 rounded-xl bg-[#ca8a04] hover:bg-[#a16207] text-white text-xs font-semibold shrink-0 cursor-pointer"
          >
            {migratingPii ? 'Memproses...' : 'Pisahkan Data Pribadi'}
          </button>
        </div>
      )}

      {/* Teacher empty class notice */}
      {!isLeaderOrAdmin && !loading && (!profile?.assignedKelasIds || profile.assignedKelasIds.length === 0) && (
        <div className="rounded-2xl bg-[#eefbf3] border border-[#16a34a]/25 p-4 text-sm text-[#14532d]">
          Akun Anda belum terhubung dengan penugasan kelas tertentu. Hubungi
          Admin agar kelas yang Anda ajar ditambahkan pada menu Data Guru.
        </div>
      )}

      {/* Summary KPI Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl bg-white border border-[#14532d]/10 p-4 shadow-sm">
          <p className="text-xs text-[#526358]">Total Santri Aktif</p>
          <p className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#14532d] tabular-nums">
            {summary.totalAktif}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-[#14532d]/10 p-4 shadow-sm">
          <p className="text-xs text-[#526358]">Santri Putra (L)</p>
          <p className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#16a34a] tabular-nums">
            {summary.putra}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-[#14532d]/10 p-4 shadow-sm">
          <p className="text-xs text-[#526358]">Santri Putri (P)</p>
          <p className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#ca8a04] tabular-nums">
            {summary.putri}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-[#14532d]/10 p-4 shadow-sm">
          <p className="text-xs text-[#526358]">Jumlah per Kelas</p>
          <div className="mt-1.5 text-xs text-[#14532d] space-y-0.5 max-h-16 overflow-y-auto">
            {summary.perKelas.length === 0 ? (
              <span className="text-[#526358]">-</span>
            ) : (
              summary.perKelas.map(([nama, jml]) => (
                <div key={nama} className="flex justify-between gap-2 tabular-nums">
                  <span className="truncate">{nama}</span>
                  <span className="font-bold">{jml}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Active / Trash Switch + Bulk Move Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 bg-white p-1 rounded-xl border border-[#14532d]/12">
          <button
            type="button"
            onClick={() => setViewMode('active')}
            className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold cursor-pointer ${
              viewMode === 'active'
                ? 'bg-[#14532d] text-white'
                : 'text-[#526358] hover:bg-[#eefbf3]'
            }`}
          >
            Daftar Santri ({activeList.length})
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setViewMode('trash')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold cursor-pointer ${
                viewMode === 'trash'
                  ? 'bg-red-600 text-white'
                  : 'text-[#526358] hover:bg-red-50'
              }`}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Tempat Sampah ({trashList.length})
            </button>
          )}
        </div>

        {isAdmin && viewMode === 'active' && selectedIds.length > 0 && (
          <div className="flex items-center gap-2.5 bg-[#eefbf3] border border-[#16a34a]/30 rounded-xl px-3.5 py-2 text-xs sm:text-sm">
            <span className="font-semibold text-[#14532d]">
              {selectedIds.length} santri dipilih
            </span>
            <button
              type="button"
              onClick={() => setBulkMoveOpen(true)}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#16a34a] hover:bg-[#15803d] text-white font-semibold cursor-pointer"
            >
              <ArrowRightLeft className="h-3.5 w-3.5" />
              Pindah Kelas Massal
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="text-[#526358] hover:text-[#14532d] cursor-pointer"
            >
              Batal
            </button>
          </div>
        )}
      </div>

      {/* Filters */}
      <section className="rounded-2xl bg-white border border-[#14532d]/10 p-4 shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="h-4 w-4 text-[#526358] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              isLeaderOrAdmin
                ? 'Cari nama, NIS, atau NISN...'
                : 'Cari nama atau NIS...'
            }
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#14532d]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
          />
        </div>
        <select
          value={filterKelas}
          onChange={(e) => setFilterKelas(e.target.value)}
          className="px-3 py-2 rounded-xl border border-[#14532d]/20 text-sm bg-white"
        >
          <option value="semua">Semua Kelas</option>
          {kelasList.map((k) => (
            <option key={k.id} value={k.id}>{k.nama}</option>
          ))}
        </select>
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value as 'semua' | StudentStatus)}
          className="px-3 py-2 rounded-xl border border-[#14532d]/20 text-sm bg-white"
        >
          <option value="semua">Semua Status</option>
          <option value="aktif">Aktif</option>
          <option value="lulus">Lulus</option>
          <option value="pindah">Pindah / Mutasi</option>
          <option value="keluar">Keluar</option>
        </select>
        <div className="flex gap-2">
          <select
            value={filterGender}
            onChange={(e) => setFilterGender(e.target.value as 'semua' | 'L' | 'P')}
            className="w-1/2 px-2.5 py-2 rounded-xl border border-[#14532d]/20 text-sm bg-white"
          >
            <option value="semua">L / P</option>
            <option value="L">Putra</option>
            <option value="P">Putri</option>
          </select>
          <select
            value={filterTahun}
            onChange={(e) => setFilterTahun(e.target.value)}
            className="w-1/2 px-2.5 py-2 rounded-xl border border-[#14532d]/20 text-sm bg-white"
          >
            <option value="semua">Tahun</option>
            {tahunOptions.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </div>
      </section>

      {/* Desktop Table */}
      <section className="hidden md:block rounded-2xl bg-white border border-[#14532d]/10 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm table-zebra">
            <thead className="bg-[#eefbf3] text-[#14532d] text-xs uppercase tracking-wide">
              <tr>
                {isAdmin && viewMode === 'active' && (
                  <th className="px-3 py-3 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={
                        paginated.length > 0 &&
                        paginated.every((s) => selectedIds.includes(s.id))
                      }
                      onChange={toggleSelectPage}
                      className="accent-[#16a34a] cursor-pointer"
                    />
                  </th>
                )}
                <th className="px-4 py-3 text-left">
                  <button
                    type="button"
                    onClick={() => toggleSort('nama')}
                    className="inline-flex items-center gap-1 cursor-pointer font-semibold"
                  >
                    Santri <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-3 text-left">
                  <button
                    type="button"
                    onClick={() => toggleSort('nis')}
                    className="inline-flex items-center gap-1 cursor-pointer font-semibold"
                  >
                    NIS <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                {isLeaderOrAdmin && (
                  <th className="px-4 py-3 text-left">
                    <button
                      type="button"
                      onClick={() => toggleSort('nisn')}
                      className="inline-flex items-center gap-1 cursor-pointer font-semibold"
                    >
                      NISN <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                )}
                <th className="px-4 py-3 text-left">
                  <button
                    type="button"
                    onClick={() => toggleSort('kelasNama')}
                    className="inline-flex items-center gap-1 cursor-pointer font-semibold"
                  >
                    Kelas <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-3 text-center">L/P</th>
                <th className="px-4 py-3 text-center">
                  {viewMode === 'trash' ? 'Sisa Waktu' : 'Status'}
                </th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#14532d]/10">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-[#526358]">
                    Memuat data santri...
                  </td>
                </tr>
              ) : paginated.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-[#526358]">
                    <FileSpreadsheet className="h-8 w-8 mx-auto text-[#14532d]/30 mb-2" />
                    Tidak ada data santri yang cocok dengan filter saat ini.
                  </td>
                </tr>
              ) : (
                paginated.map((s) => {
                  const st = STATUS_BADGES[s.status] || STATUS_BADGES.aktif;
                  return (
                    <tr key={s.id}>
                      {isAdmin && viewMode === 'active' && (
                        <td className="px-3 py-3 text-center">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(s.id)}
                            onChange={() => toggleSelect(s.id)}
                            className="accent-[#16a34a] cursor-pointer"
                          />
                        </td>
                      )}
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-3">
                          <div className="h-9 w-9 rounded-full bg-[#dcfce7] border border-[#14532d]/15 overflow-hidden flex items-center justify-center shrink-0 text-xs font-bold text-[#14532d]">
                            {s.foto ? (
                              <img
                                src={s.foto}
                                alt={s.nama}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              s.nama.charAt(0).toUpperCase()
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-[#14532d] truncate">
                              {s.nama}
                            </p>
                            {s.isDraft && (
                              <span className="text-[10px] font-semibold text-amber-700">
                                Draf belum lengkap
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 tabular-nums">{s.nis}</td>
                      {isLeaderOrAdmin && (
                        <td className="px-4 py-2.5 tabular-nums">{s.nisn || '-'}</td>
                      )}
                      <td className="px-4 py-2.5">{s.kelasNama || `Kelas ${s.tingkat}`}</td>
                      <td className="px-4 py-2.5 text-center font-medium">{s.jenisKelamin}</td>
                      <td className="px-4 py-2.5 text-center">
                        {viewMode === 'trash' ? (
                          <span className="px-2 py-0.5 rounded-md bg-red-100 text-red-800 text-xs font-semibold tabular-nums">
                            {daysRemainingInTrash(s.deletedAt)} hr lagi
                          </span>
                        ) : (
                          <span className={`px-2 py-0.5 rounded-md text-xs font-semibold ${st.cls}`}>
                            {st.label}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        {viewMode === 'trash' ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={async () => {
                                await restoreSantri(s, actor);
                                onNotify('success', `${s.nama} berhasil dipulihkan.`);
                                await loadData();
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#dcfce7] text-[#14532d] hover:bg-[#bbf7d0] text-xs font-semibold cursor-pointer"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              Pulihkan
                            </button>
                            <button
                              type="button"
                              onClick={() => setHardDeleteTarget(s)}
                              className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                              title="Hapus Permanen"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setSelectedSantri(s)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#eefbf3] text-[#14532d] hover:bg-[#dcfce7] text-xs font-semibold cursor-pointer"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Lihat
                            </button>
                            {isAdmin && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingSantri(s);
                                    setWizardOpen(true);
                                  }}
                                  className="p-1.5 rounded-lg text-[#16a34a] hover:bg-[#dcfce7] cursor-pointer"
                                  title="Edit Biodata"
                                >
                                  <Pencil className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(s)}
                                  className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                                  title="Pindahkan ke Tempat Sampah"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Mobile Cards View */}
      <section className="md:hidden space-y-3">
        {loading ? (
          <div className="h-28 rounded-2xl bg-[#eefbf3] animate-pulse" />
        ) : paginated.length === 0 ? (
          <div className="rounded-2xl bg-white border border-[#14532d]/10 p-6 text-center text-sm text-[#526358]">
            Tidak ada data santri yang cocok.
          </div>
        ) : (
          paginated.map((s) => {
            const st = STATUS_BADGES[s.status] || STATUS_BADGES.aktif;
            return (
              <div
                key={s.id}
                className="rounded-2xl bg-white border border-[#14532d]/12 p-4 shadow-sm space-y-3"
              >
                <div className="flex items-start gap-3">
                  <div className="h-12 w-12 rounded-full bg-[#dcfce7] overflow-hidden flex items-center justify-center shrink-0 text-sm font-bold text-[#14532d]">
                    {s.foto ? (
                      <img src={s.foto} alt={s.nama} className="h-full w-full object-cover" />
                    ) : (
                      s.nama.charAt(0).toUpperCase()
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-display text-sm font-bold text-[#14532d] truncate">
                      {s.nama}
                    </p>
                    <p className="text-xs text-[#526358] tabular-nums">
                      NIS: {s.nis}
                      {isLeaderOrAdmin && s.nisn ? ` · NISN: ${s.nisn}` : ''}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded bg-[#f8faf5] border border-[#14532d]/12 text-[11px] font-medium">
                        {s.kelasNama || `Kelas ${s.tingkat}`}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#f8faf5] border border-[#14532d]/12 text-[11px]">
                        {s.jenisKelamin === 'L' ? 'Putra' : 'Putri'}
                      </span>
                      <span className={`px-2 py-0.5 rounded text-[11px] font-semibold ${st.cls}`}>
                        {st.label}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#14532d]/10">
                  {viewMode === 'trash' ? (
                    <>
                      <button
                        type="button"
                        onClick={async () => {
                          await restoreSantri(s, actor);
                          onNotify('success', `${s.nama} berhasil dipulihkan.`);
                          await loadData();
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#dcfce7] text-[#14532d] text-xs font-semibold cursor-pointer"
                      >
                        Pulihkan
                      </button>
                      <button
                        type="button"
                        onClick={() => setHardDeleteTarget(s)}
                        className="px-3 py-1.5 rounded-lg bg-red-50 text-red-700 text-xs font-semibold cursor-pointer"
                      >
                        Hapus Permanen
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setSelectedSantri(s)}
                        className="px-3 py-1.5 rounded-lg bg-[#eefbf3] text-[#14532d] text-xs font-semibold cursor-pointer"
                      >
                        Lihat Profil
                      </button>
                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingSantri(s);
                              setWizardOpen(true);
                            }}
                            className="px-3 py-1.5 rounded-lg border border-[#16a34a]/30 text-[#15803d] text-xs font-semibold cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(s)}
                            className="px-3 py-1.5 rounded-lg border border-red-200 text-red-700 text-xs font-semibold cursor-pointer"
                          >
                            Hapus
                          </button>
                        </>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })
        )}
      </section>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between gap-3 text-xs sm:text-sm text-[#526358]">
          <p className="tabular-nums">
            Menampilkan {(page - 1) * PAGE_SIZE + 1}–
            {Math.min(page * PAGE_SIZE, filtered.length)} dari {filtered.length} data
          </p>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-2 rounded-lg border border-[#14532d]/20 bg-white disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-3 font-semibold text-[#14532d] tabular-nums">
              {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="p-2 rounded-lg border border-[#14532d]/20 bg-white disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Modals */}
      <SantriWizardModal
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        editing={editingSantri}
        existingSantri={activeList}
        kelasList={kelasList}
        onSave={handleSaveSantri}
      />

      <SantriStatusModal
        open={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        santri={statusTarget}
        onConfirm={async (payload) => {
          if (!statusTarget) return;
          await changeSantriStatus({
            santri: statusTarget,
            ...payload,
            tahunAjaranAktif,
            actor,
          });
          onNotify('success', `Status ${statusTarget.nama} berhasil diperbarui.`);
          await loadData();
        }}
      />

      <BulkMoveKelasModal
        open={bulkMoveOpen}
        onClose={() => setBulkMoveOpen(false)}
        selectedCount={selectedIds.length}
        kelasList={kelasList}
        onConfirm={async (targetKelas, tanggal, alasan) => {
          const targets = activeList.filter((s) => selectedIds.includes(s.id));
          await bulkMoveSantriKelas({
            santriList: targets,
            targetKelasId: targetKelas.id,
            targetKelasNama: targetKelas.nama,
            targetTingkat: targetKelas.tingkat,
            tanggal,
            tahunAjaranAktif,
            alasan,
            actor,
          });
          setSelectedIds([]);
          onNotify('success', `${targets.length} santri berhasil dipindahkan ke ${targetKelas.nama}.`);
          await loadData();
        }}
      />

      <SantriImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        existingSantri={activeList}
        kelasList={kelasList}
        onImport={async (rows) => {
          const count = await importSantriBatch(rows, actor, tahunAjaranAktif);
          onNotify('success', `${count} data santri berhasil diimpor dari Excel.`);
          await loadData();
        }}
      />

      <BulkPhotoUploadModal
        open={photoBulkOpen}
        onClose={() => setPhotoBulkOpen(false)}
        santriList={activeList}
        onUploadSingle={async (s, dataUrl) => {
          await updateSantriPhoto(s.id, s.nama, dataUrl, actor);
          await loadData();
        }}
      />

      <SantriCardsModal
        open={cardsOpen}
        onClose={() => setCardsOpen(false)}
        santriList={activeList}
        kelasList={kelasList}
      />

      <SantriRosterPrintModal
        open={rosterPrintOpen}
        onClose={() => setRosterPrintOpen(false)}
        santriList={activeList}
        kelasList={kelasList}
        canSeePii={isLeaderOrAdmin}
      />

      {/* Soft Delete Confirmation */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => !working && setDeleteTarget(null)}
        title="Pindahkan Santri ke Tempat Sampah"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-[#526358]">
            Santri <strong className="text-[#14532d]">{deleteTarget?.nama}</strong> akan
            dipindahkan ke Tempat Sampah selama <strong>30 hari</strong> dan masih
            dapat dipulihkan kapan saja dalam periode tersebut.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={working}
              onClick={() => setDeleteTarget(null)}
              className="px-4 py-2 rounded-xl border border-[#14532d]/20 text-sm cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={working}
              onClick={() => void handleConfirmSoftDelete()}
              className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold cursor-pointer"
            >
              {working ? 'Memproses...' : 'Ya, Pindahkan'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Hard Delete Confirmation */}
      <Modal
        open={Boolean(hardDeleteTarget)}
        onClose={() => !working && setHardDeleteTarget(null)}
        title="Hapus Permanen Data Santri"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-[#991b1b]">
            Data <strong>{hardDeleteTarget?.nama}</strong> akan dihapus permanen
            dan <strong>tidak dapat dikembalikan</strong>.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={working}
              onClick={() => setHardDeleteTarget(null)}
              className="px-4 py-2 rounded-xl border border-[#14532d]/20 text-sm cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={working}
              onClick={() => void handleConfirmHardDelete()}
              className="px-4 py-2 rounded-xl bg-red-700 hover:bg-red-800 text-white text-sm font-semibold cursor-pointer"
            >
              {working ? 'Menghapus...' : 'Hapus Permanen'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
