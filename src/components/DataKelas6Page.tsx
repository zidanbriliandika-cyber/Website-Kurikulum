import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Award,
  BookOpenCheck,
  FileSpreadsheet,
  GraduationCap,
  Lock,
  Pencil,
  Plus,
  Printer,
  School,
  Search,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { SCHOOL_INFO } from '../lib/constants';
import { downloadCsv } from '../lib/exportCsv';
import {
  deleteKelas6Santri,
  fetchKelas6Nilai,
  fetchKelas6Santri,
  fetchMataPelajaran,
  saveKelas6Santri,
} from '../services/firestoreService';
import {
  MAX_LEN,
  type Kelas6IjazahStatus,
  type Kelas6NilaiUjian,
  type Kelas6SantriCombined,
  type Kelas6StatusLulus,
  type Kelas6TabKey,
  type MataPelajaran,
} from '../types';
import { ImportSantriModal } from './kelas6/ImportSantriModal';
import {
  MelanjutkanTab,
  PengambilanIjazahTab,
  RekapLulusanTab,
} from './kelas6/KelulusanTabs';
import { MiniBarChart } from './kelas6/MiniBarChart';
import { NilaiUjianTab } from './kelas6/NilaiUjianTab';
import { Modal } from './Modal';

interface DataKelas6PageProps {
  onNotify: (type: 'success' | 'error', text: string) => void;
}

const TABS: Array<{ key: Kelas6TabKey; label: string; Icon: typeof Users }> = [
  { key: 'santri', label: 'Data Santri', Icon: Users },
  { key: 'nilai-us', label: 'Rekap Nilai US', Icon: BookOpenCheck },
  { key: 'nilai-tka', label: 'Rekap Nilai TKA', Icon: Award },
  { key: 'lulusan', label: 'Data Lulusan', Icon: GraduationCap },
  { key: 'melanjutkan', label: 'Melanjutkan', Icon: School },
  { key: 'ijazah', label: 'Pengambilan Ijazah', Icon: FileSpreadsheet },
];

interface SantriFormState {
  nama: string;
  nis: string;
  angkatan: string;
  nisn: string;
  alamat: string;
  namaOrangTua: string;
  pekerjaanOrangTua: string;
  statusLulus: Kelas6StatusLulus;
  tahunLulus: string;
  sekolahTujuan: string;
  jenjangTujuan: string;
  tahunMelanjutkan: string;
  ijazahStatus: Kelas6IjazahStatus;
  ijazahTanggal: string;
  ijazahPengambil: string;
  ijazahKeterangan: string;
}

export function DataKelas6Page({ onNotify }: DataKelas6PageProps) {
  const { isAdmin, isKepalaSekolah } = useAuth();
  const canAccessSensitive = isAdmin || isKepalaSekolah;
  const canManage = isAdmin;

  const [activeTab, setActiveTab] = useState<Kelas6TabKey>('santri');
  const [loading, setLoading] = useState(true);
  const [santriList, setSantriList] = useState<Kelas6SantriCombined[]>([]);
  const [nilaiUs, setNilaiUs] = useState<Kelas6NilaiUjian[]>([]);
  const [nilaiTka, setNilaiTka] = useState<Kelas6NilaiUjian[]>([]);
  const [mapelMaster, setMapelMaster] = useState<MataPelajaran[]>([]);

  const [angkatanFilter, setAngkatanFilter] = useState('semua');
  const [searchQuery, setSearchQuery] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Kelas6SantriCombined | null>(null);
  const [saving, setSaving] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Kelas6SantriCombined | null>(null);
  const [deleting, setDeleting] = useState(false);

  const defaultAngkatan = String(new Date().getFullYear());

  const [form, setForm] = useState<SantriFormState>({
    nama: '',
    nis: '',
    angkatan: defaultAngkatan,
    nisn: '',
    alamat: '',
    namaOrangTua: '',
    pekerjaanOrangTua: '',
    statusLulus: 'Aktif',
    tahunLulus: '',
    sekolahTujuan: '',
    jenjangTujuan: '',
    tahunMelanjutkan: '',
    ijazahStatus: 'Belum',
    ijazahTanggal: '',
    ijazahPengambil: '',
    ijazahKeterangan: '',
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [santris, us, tka, mapels] = await Promise.all([
        fetchKelas6Santri(canAccessSensitive),
        fetchKelas6Nilai('us'),
        fetchKelas6Nilai('tka'),
        fetchMataPelajaran(),
      ]);
      setSantriList(santris);
      setNilaiUs(us);
      setNilaiTka(tka);
      setMapelMaster(mapels);
    } catch (error) {
      onNotify(
        'error',
        error instanceof Error ? error.message : 'Gagal memuat Data Kelas 6.',
      );
    } finally {
      setLoading(false);
    }
  }, [canAccessSensitive, onNotify]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const angkatanOptions = useMemo(() => {
    const set = new Set<string>();
    santriList.forEach((s) => {
      if (s.angkatan) set.add(s.angkatan);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [santriList]);

  const existingIds = useMemo(
    () => new Set(santriList.map((s) => s.id)),
    [santriList],
  );

  const filteredSantri = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return santriList.filter((s) => {
      if (angkatanFilter !== 'semua' && s.angkatan !== angkatanFilter) return false;
      if (!q) return true;
      const parts = [
        s.nama,
        s.nis,
        s.angkatan,
        s.statusLulus,
        s.tahunLulus || '',
        s.sekolahTujuan || '',
        s.jenjangTujuan || '',
        s.ijazahStatus,
        s.ijazahPengambil || '',
        s.ijazahKeterangan || '',
      ];
      if (canAccessSensitive) {
        parts.push(
          s.nisn || '',
          s.alamat || '',
          s.namaOrangTua || '',
          s.pekerjaanOrangTua || '',
        );
      }
      return parts.join(' ').toLowerCase().includes(q);
    });
  }, [santriList, angkatanFilter, searchQuery, canAccessSensitive]);

  const santriPerAngkatan = useMemo(() => {
    const map = new Map<string, number>();
    filteredSantri.forEach((s) => {
      map.set(s.angkatan, (map.get(s.angkatan) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([angkatan, count]) => ({ angkatan, count }))
      .sort((a, b) => b.angkatan.localeCompare(a.angkatan));
  }, [filteredSantri]);

  const openCreateModal = () => {
    setEditingItem(null);
    setForm({
      nama: '',
      nis: '',
      angkatan: angkatanFilter !== 'semua' ? angkatanFilter : defaultAngkatan,
      nisn: '',
      alamat: '',
      namaOrangTua: '',
      pekerjaanOrangTua: '',
      statusLulus: 'Aktif',
      tahunLulus: '',
      sekolahTujuan: '',
      jenjangTujuan: '',
      tahunMelanjutkan: '',
      ijazahStatus: 'Belum',
      ijazahTanggal: '',
      ijazahPengambil: '',
      ijazahKeterangan: '',
    });
    setModalOpen(true);
  };

  const openEditModal = (s: Kelas6SantriCombined) => {
    setEditingItem(s);
    setForm({
      nama: s.nama,
      nis: s.nis,
      angkatan: s.angkatan,
      nisn: s.nisn || '',
      alamat: s.alamat || '',
      namaOrangTua: s.namaOrangTua || '',
      pekerjaanOrangTua: s.pekerjaanOrangTua || '',
      statusLulus: s.statusLulus,
      tahunLulus: s.tahunLulus || '',
      sekolahTujuan: s.sekolahTujuan || '',
      jenjangTujuan: s.jenjangTujuan || '',
      tahunMelanjutkan: s.tahunMelanjutkan || '',
      ijazahStatus: s.ijazahStatus,
      ijazahTanggal: s.ijazahTanggal || '',
      ijazahPengambil: s.ijazahPengambil || '',
      ijazahKeterangan: s.ijazahKeterangan || '',
    });
    setModalOpen(true);
  };

  const handleSaveSantri = async (e: FormEvent) => {
    e.preventDefault();
    if (form.nama.trim().length < 2) {
      onNotify('error', 'Nama santri minimal 2 karakter.');
      return;
    }
    if (!form.nis.trim()) {
      onNotify('error', 'NIS wajib diisi.');
      return;
    }
    if (form.angkatan.trim().length < 4) {
      onNotify('error', 'Angkatan wajib diisi (minimal 4 karakter, contoh: 2026).');
      return;
    }

    setSaving(true);
    try {
      await saveKelas6Santri({
        id: editingItem?.id,
        ...form,
      });
      onNotify(
        'success',
        editingItem
          ? 'Data santri kelas 6 berhasil diperbarui.'
          : 'Santri kelas 6 baru berhasil ditambahkan.',
      );
      setModalOpen(false);
      await loadAll();
    } catch (error) {
      onNotify(
        'error',
        error instanceof Error ? error.message : 'Gagal menyimpan data santri.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSantri = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteKelas6Santri(deleteTarget.id);
      onNotify('success', `Data ${deleteTarget.nama} berhasil dihapus.`);
      setDeleteTarget(null);
      await loadAll();
    } catch (error) {
      onNotify(
        'error',
        error instanceof Error ? error.message : 'Gagal menghapus data santri.',
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleExportSantri = () => {
    if (filteredSantri.length === 0) {
      onNotify('error', 'Tidak ada data santri untuk diekspor.');
      return;
    }
    if (canAccessSensitive) {
      downloadCsv(
        `data-santri-kelas-6-${new Date().toISOString().slice(0, 10)}.csv`,
        ['Nama', 'NIS', 'NISN', 'Angkatan', 'Alamat', 'Nama Orang Tua', 'Pekerjaan Orang Tua'],
        filteredSantri.map((s) => [
          s.nama,
          s.nis,
          s.nisn || '',
          s.angkatan,
          s.alamat || '',
          s.namaOrangTua || '',
          s.pekerjaanOrangTua || '',
        ]),
      );
    } else {
      downloadCsv(
        `data-santri-kelas-6-ringkas-${new Date().toISOString().slice(0, 10)}.csv`,
        ['Nama', 'NIS', 'Angkatan'],
        filteredSantri.map((s) => [s.nama, s.nis, s.angkatan]),
      );
    }
    onNotify('success', 'Data santri kelas 6 berhasil diekspor ke CSV/Excel.');
  };

  const activeTabLabel = TABS.find((t) => t.key === activeTab)?.label || 'Data Kelas 6';

  return (
    <div className="space-y-6">
      {/* Kop Cetak (muncul hanya saat cetak) */}
      <div className="print-only mb-4 pb-3 border-b-2 border-[#14532d] text-center">
        <h1 className="font-display text-lg font-bold text-[#14532d]">
          {SCHOOL_INFO.fullTitle}
        </h1>
        <p className="text-xs text-[#526358]">{SCHOOL_INFO.address}</p>
        <p className="mt-2 text-sm font-semibold text-[#14532d]">
          DATA KELAS 6 — {activeTabLabel.toUpperCase()}
          {angkatanFilter !== 'semua' ? ` (Angkatan ${angkatanFilter})` : ' (Semua Angkatan)'}
        </p>
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 no-print">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#14532d]">
            Data Kelas 6
          </h1>
          <p className="text-sm text-[#526358] mt-1">
            Manajemen santri akhir, nilai US & TKA, rekap kelulusan, sekolah lanjutan, serta serah terima ijazah.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[#dcfce7]/70 border border-[#16a34a]/25 text-xs font-medium text-[#14532d] self-start sm:self-auto">
          <Lock className="h-3.5 w-3.5 text-[#16a34a]" />
          {canAccessSensitive
            ? 'Akses Penuh (Admin / Pimpinan)'
            : 'Data pribadi sensitif dilindungi'}
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-1.5 overflow-x-auto no-print">
        <div className="flex items-center gap-1 min-w-max">
          {TABS.map(({ key, label, Icon }) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#14532d] text-white shadow-sm'
                    : 'text-[#526358] hover:text-[#14532d] hover:bg-[#dcfce7]/50'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'text-[#dcfce7]' : 'text-[#16a34a]'}`} />
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Filter Global: Angkatan & Pencarian */}
      <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-4 flex flex-col sm:flex-row gap-3 no-print">
        <div className="sm:w-56">
          <label className="block text-xs font-medium text-[#526358] mb-1">
            Filter Angkatan
          </label>
          <select
            value={angkatanFilter}
            onChange={(e) => setAngkatanFilter(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-[#14532d]/15 bg-[#f8faf5] text-sm font-medium text-[#14532d] focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
          >
            <option value="semua">Semua Angkatan</option>
            {angkatanOptions.map((a) => (
              <option key={a} value={a}>
                Angkatan {a}
              </option>
            ))}
          </select>
        </div>
        <div className="flex-1">
          <label className="block text-xs font-medium text-[#526358] mb-1">
            Pencarian
          </label>
          <div className="relative">
            <Search className="h-4 w-4 text-[#526358] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                canAccessSensitive
                  ? 'Cari nama santri, NIS, NISN, alamat, orang tua, sekolah tujuan...'
                  : 'Cari nama santri, NIS, angkatan, atau sekolah tujuan...'
              }
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-[#14532d]/15 bg-[#f8faf5] text-sm text-[#14532d] focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
            />
          </div>
        </div>
      </div>

      {/* Konten Tab */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-[#14532d]/10 p-12 text-center text-sm text-[#526358]">
          Memuat data kelas 6...
        </div>
      ) : activeTab === 'santri' ? (
        <div className="space-y-5">
          {/* Notice privasi untuk Guru */}
          {!canAccessSensitive && (
            <div className="rounded-2xl bg-amber-50 border border-[#ca8a04]/30 px-4 py-3 text-xs text-[#854d0e] flex items-start gap-2.5 no-print">
              <Lock className="h-4 w-4 text-[#ca8a04] shrink-0 mt-0.5" />
              <p>
                <strong>Perlindungan Data Pribadi:</strong> Kolom sensitif seperti{' '}
                <strong>NISN, alamat, nama orang tua, dan pekerjaan orang tua</strong> hanya dapat dilihat dan dikelola oleh Admin serta Kepala Sekolah / Waka Kurikulum.
              </p>
            </div>
          )}

          {/* Action Row */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#14532d]">
                Data Santri Kelas 6
              </h2>
              <p className="text-xs text-[#526358] mt-0.5">
                Menampilkan {filteredSantri.length} santri kelas 6
                {angkatanFilter !== 'semua' ? ` angkatan ${angkatanFilter}` : ''}.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 no-print">
              <button
                type="button"
                onClick={handleExportSantri}
                disabled={filteredSantri.length === 0}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#14532d]/20 bg-white text-xs font-semibold text-[#14532d] hover:bg-[#dcfce7]/60 disabled:opacity-50 cursor-pointer"
              >
                <FileSpreadsheet className="h-4 w-4 text-[#16a34a]" />
                Export Excel
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#14532d]/20 bg-white text-xs font-semibold text-[#14532d] hover:bg-[#dcfce7]/60 cursor-pointer"
              >
                <Printer className="h-4 w-4 text-[#14532d]" />
                Cetak
              </button>
              {canManage && (
                <>
                  <button
                    type="button"
                    onClick={() => setImportOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#16a34a]/40 bg-[#dcfce7]/50 text-xs font-semibold text-[#14532d] hover:bg-[#dcfce7] cursor-pointer"
                  >
                    <Upload className="h-4 w-4 text-[#16a34a]" />
                    Import CSV / Excel
                  </button>
                  <button
                    type="button"
                    onClick={openCreateModal}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#16a34a] text-white text-xs font-semibold hover:bg-[#15803d] cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    Tambah Santri
                  </button>
                </>
              )}
            </div>
          </div>

          <MiniBarChart
            title="Grafik Jumlah Santri Kelas 6 per Angkatan"
            items={santriPerAngkatan.map((a) => ({
              label: `Angkatan ${a.angkatan}`,
              value: a.count,
              suffix: ' santri',
              colorClass: 'bg-[#16a34a]',
            }))}
            emptyText="Belum ada data santri kelas 6."
          />

          <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse table-zebra print-table">
                <thead>
                  <tr className="bg-[#14532d] text-white text-xs font-semibold">
                    <th className="py-3 px-3.5 w-10 text-center">No</th>
                    <th className="py-3 px-3.5 min-w-[180px]">Nama Santri</th>
                    <th className="py-3 px-3.5 whitespace-nowrap">NIS</th>
                    {canAccessSensitive && (
                      <th className="py-3 px-3.5 whitespace-nowrap">NISN</th>
                    )}
                    <th className="py-3 px-3.5 whitespace-nowrap">Angkatan</th>
                    {canAccessSensitive && (
                      <>
                        <th className="py-3 px-3.5 min-w-[180px]">Alamat</th>
                        <th className="py-3 px-3.5 min-w-[140px]">Nama Orang Tua</th>
                        <th className="py-3 px-3.5 min-w-[130px]">Pekerjaan Orang Tua</th>
                      </>
                    )}
                    {canManage && (
                      <th className="py-3 px-3.5 text-center no-print">Aksi</th>
                    )}
                  </tr>
                </thead>
                <tbody className="text-sm divide-y divide-[#14532d]/10">
                  {filteredSantri.map((s, idx) => (
                    <tr key={s.id} className="align-top">
                      <td className="py-3 px-3.5 text-center text-xs text-[#526358] tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-3 px-3.5 font-semibold text-[#14532d]">
                        {s.nama}
                      </td>
                      <td className="py-3 px-3.5 text-xs tabular-nums whitespace-nowrap">
                        {s.nis}
                      </td>
                      {canAccessSensitive && (
                        <td className="py-3 px-3.5 text-xs tabular-nums whitespace-nowrap">
                          {s.nisn || '-'}
                        </td>
                      )}
                      <td className="py-3 px-3.5 text-xs tabular-nums whitespace-nowrap font-medium">
                        {s.angkatan}
                      </td>
                      {canAccessSensitive && (
                        <>
                          <td className="py-3 px-3.5 text-xs text-[#1e2d24]">
                            {s.alamat || '-'}
                          </td>
                          <td className="py-3 px-3.5 text-xs text-[#1e2d24]">
                            {s.namaOrangTua || '-'}
                          </td>
                          <td className="py-3 px-3.5 text-xs text-[#526358]">
                            {s.pekerjaanOrangTua || '-'}
                          </td>
                        </>
                      )}
                      {canManage && (
                        <td className="py-3 px-3.5 whitespace-nowrap no-print">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(s)}
                              title="Edit data santri"
                              className="p-1.5 rounded-lg text-[#14532d] hover:bg-[#dcfce7] cursor-pointer"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(s)}
                              title="Hapus data santri"
                              className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                  {filteredSantri.length === 0 && (
                    <tr>
                      <td
                        colSpan={canAccessSensitive ? (canManage ? 9 : 8) : 4}
                        className="p-10 text-center text-sm text-[#526358]"
                      >
                        Belum ada data santri kelas 6 pada filter ini.
                        {canManage && ' Klik "Tambah Santri" atau "Import CSV / Excel" untuk memulai.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : activeTab === 'nilai-us' ? (
        <NilaiUjianTab
          jenis="us"
          title="Rekap Nilai US (Ujian Sekolah)"
          subtitle="Matriks nilai Ujian Sekolah per santri per mata pelajaran beserta rata-rata otomatis."
          santriList={filteredSantri}
          allNilai={nilaiUs}
          mapelMaster={mapelMaster}
          angkatanFilter={angkatanFilter}
          canManage={canManage}
          onRefresh={loadAll}
          onNotify={onNotify}
        />
      ) : activeTab === 'nilai-tka' ? (
        <NilaiUjianTab
          jenis="tka"
          title="Rekap Nilai TKA (Tes Kemampuan Akademik)"
          subtitle="Matriks nilai TKA per santri per mata pelajaran beserta rata-rata otomatis."
          santriList={filteredSantri}
          allNilai={nilaiTka}
          mapelMaster={mapelMaster}
          angkatanFilter={angkatanFilter}
          canManage={canManage}
          onRefresh={loadAll}
          onNotify={onNotify}
        />
      ) : activeTab === 'lulusan' ? (
        <RekapLulusanTab
          santriList={filteredSantri}
          canManage={canManage}
          onRefresh={loadAll}
          onNotify={onNotify}
        />
      ) : activeTab === 'melanjutkan' ? (
        <MelanjutkanTab
          santriList={filteredSantri}
          canManage={canManage}
          onRefresh={loadAll}
          onNotify={onNotify}
        />
      ) : (
        <PengambilanIjazahTab
          santriList={filteredSantri}
          canManage={canManage}
          onRefresh={loadAll}
          onNotify={onNotify}
        />
      )}

      {/* Modal Tambah / Edit Santri Kelas 6 (Admin & Kepala/Waka saja) */}
      <Modal
        open={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        title={editingItem ? 'Edit Data Santri Kelas 6' : 'Tambah Santri Kelas 6'}
        subtitle="Data sensitif (NISN, alamat, orang tua) disimpan terpisah dan hanya dapat diakses Admin serta Kepala/Waka."
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveSantri} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-[#14532d] mb-1">
                Nama Lengkap Santri <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                required
                maxLength={MAX_LEN.santriNama}
                value={form.nama}
                onChange={(e) => setForm((f) => ({ ...f, nama: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#14532d]/20 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#14532d] mb-1">
                Angkatan <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                required
                maxLength={MAX_LEN.k6Angkatan}
                value={form.angkatan}
                onChange={(e) => setForm((f) => ({ ...f, angkatan: e.target.value }))}
                placeholder="Contoh: 2026 atau 2025/2026"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#14532d]/20 text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-[#14532d] mb-1">
                NIS <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                required
                maxLength={MAX_LEN.nis}
                value={form.nis}
                onChange={(e) => setForm((f) => ({ ...f, nis: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#14532d]/20 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#14532d] mb-1">
                NISN <span className="text-xs font-normal text-[#a16207]">(Sensitif)</span>
              </label>
              <input
                type="text"
                maxLength={MAX_LEN.nisn}
                value={form.nisn}
                onChange={(e) => setForm((f) => ({ ...f, nisn: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#14532d]/20 text-sm tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#14532d] mb-1">
              Alamat Lengkap <span className="text-xs font-normal text-[#a16207]">(Sensitif)</span>
            </label>
            <textarea
              rows={2}
              maxLength={MAX_LEN.alamat}
              value={form.alamat}
              onChange={(e) => setForm((f) => ({ ...f, alamat: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#14532d]/20 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-[#14532d] mb-1">
                Nama Orang Tua / Wali <span className="text-xs font-normal text-[#a16207]">(Sensitif)</span>
              </label>
              <input
                type="text"
                maxLength={MAX_LEN.namaWali}
                value={form.namaOrangTua}
                onChange={(e) => setForm((f) => ({ ...f, namaOrangTua: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#14532d]/20 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#14532d] mb-1">
                Pekerjaan Orang Tua <span className="text-xs font-normal text-[#a16207]">(Sensitif)</span>
              </label>
              <input
                type="text"
                maxLength={MAX_LEN.k6Pekerjaan}
                value={form.pekerjaanOrangTua}
                onChange={(e) =>
                  setForm((f) => ({ ...f, pekerjaanOrangTua: e.target.value }))
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#14532d]/20 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2.5 pt-3 border-t border-[#14532d]/10">
            <button
              type="button"
              disabled={saving}
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-[#14532d]/20 text-sm font-medium text-[#526358] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-[#16a34a] text-white text-sm font-semibold hover:bg-[#15803d] cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Menyimpan...' : editingItem ? 'Simpan Perubahan' : 'Tambahkan Santri'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Import CSV/Excel */}
      <ImportSantriModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        existingIds={existingIds}
        defaultAngkatan={angkatanFilter !== 'semua' ? angkatanFilter : defaultAngkatan}
        onImported={loadAll}
        onNotify={onNotify}
      />

      {/* Modal Konfirmasi Hapus */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Hapus Data Santri Kelas 6"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-[#526358]">
            Hapus data santri{' '}
            <span className="font-semibold text-[#14532d]">{deleteTarget?.nama}</span>{' '}
            beserta seluruh catatan nilai US, TKA, dan data pribadinya? Tindakan ini tidak dapat dibatalkan.
          </p>
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
              className="px-4 py-2 rounded-xl border border-[#14532d]/20 text-sm font-medium text-[#526358] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={handleDeleteSantri}
              className="px-4 py-2 rounded-xl bg-red-600 text-white text-sm font-semibold hover:bg-red-700 cursor-pointer disabled:opacity-60"
            >
              {deleting ? 'Menghapus...' : 'Ya, Hapus'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
