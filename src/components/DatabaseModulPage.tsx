import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  BookOpen,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Filter,
  FolderOpen,
  Link2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Tag,
  Trash2,
  Users,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { downloadCsv } from '../lib/exportCsv';
import {
  deleteDatabaseModul,
  fetchDatabaseModul,
  fetchGuru,
  fetchMataPelajaran,
  isValidDriveUrl,
  saveDatabaseModul,
  toDirectDownloadUrl,
} from '../services/firestoreService';
import {
  MAX_LEN,
  type DatabaseModul,
  type Guru,
  type MataPelajaran,
  type ModulFase,
  type ModulSemester,
} from '../types';
import { Modal } from './Modal';

interface DatabaseModulPageProps {
  onNotify: (type: 'success' | 'error', text: string) => void;
}

const FASE_OPTIONS: ModulFase[] = ['Fase A', 'Fase B', 'Fase C', 'Umum'];
const SEMESTER_OPTIONS: ModulSemester[] = ['Ganjil', 'Genap', 'Ganjil & Genap'];
const KELAS_SUGGESTIONS = [
  'Kelas 1',
  'Kelas 2',
  'Kelas 3',
  'Kelas 4',
  'Kelas 5',
  'Kelas 6',
  'Kelas 1-2',
  'Kelas 3-4',
  'Kelas 5-6',
  'Semua Kelas',
];

function parseTags(raw?: string): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of raw.split(',')) {
    const clean = part.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(clean);
    }
  }
  return result;
}

function getSafeHref(raw?: string): string | null {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return null;
  return isValidDriveUrl(trimmed) ? trimmed : null;
}

interface ModulFormState {
  judul: string;
  mapelId: string;
  mapelNama: string;
  kelas: string;
  fase: ModulFase;
  semester: ModulSemester;
  penyusun: string;
  tahun: string;
  linkBerkas: string;
  tags: string;
}

export function DatabaseModulPage({ onNotify }: DatabaseModulPageProps) {
  const { user, profile, isAdmin, isGuru } = useAuth();
  const canCreate = isAdmin || isGuru;

  const [loading, setLoading] = useState(true);
  const [modulList, setModulList] = useState<DatabaseModul[]>([]);
  const [mapelList, setMapelList] = useState<MataPelajaran[]>([]);
  const [guruList, setGuruList] = useState<Guru[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [mapelFilter, setMapelFilter] = useState('semua');
  const [faseFilter, setFaseFilter] = useState('semua');
  const [semesterFilter, setSemesterFilter] = useState('semua');
  const [tahunFilter, setTahunFilter] = useState('semua');
  const [tagFilter, setTagFilter] = useState('semua');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<DatabaseModul | null>(null);
  const [customMapel, setCustomMapel] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DatabaseModul | null>(null);
  const [deleting, setDeleting] = useState(false);

  const defaultTahun = String(new Date().getFullYear());
  const defaultPenyusun = profile?.displayName || user?.displayName || '';

  const [form, setForm] = useState<ModulFormState>({
    judul: '',
    mapelId: '',
    mapelNama: '',
    kelas: 'Kelas 1',
    fase: 'Fase A',
    semester: 'Ganjil',
    penyusun: defaultPenyusun,
    tahun: defaultTahun,
    linkBerkas: '',
    tags: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [moduls, mapels, gurus] = await Promise.all([
        fetchDatabaseModul(),
        fetchMataPelajaran(),
        fetchGuru(),
      ]);
      setModulList(moduls);
      setMapelList(mapels.sort((a, b) => a.nama.localeCompare(b.nama, 'id')));
      setGuruList(
        gurus
          .filter((g) => g.status === 'aktif')
          .sort((a, b) => a.nama.localeCompare(b.nama, 'id')),
      );
    } catch (error) {
      onNotify(
        'error',
        error instanceof Error ? error.message : 'Gagal memuat database modul.',
      );
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const mapelOptions = useMemo(() => {
    const names = new Set<string>();
    mapelList.forEach((m) => names.add(m.nama));
    modulList.forEach((m) => {
      if (m.mapelNama) names.add(m.mapelNama);
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'id'));
  }, [mapelList, modulList]);

  const tahunOptions = useMemo(() => {
    const set = new Set<string>();
    modulList.forEach((m) => {
      if (m.tahun) set.add(m.tahun);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [modulList]);

  const tagOptions = useMemo(() => {
    const map = new Map<string, string>();
    modulList.forEach((m) => {
      parseTags(m.tags).forEach((t) => {
        const key = t.toLowerCase();
        if (!map.has(key)) map.set(key, t);
      });
    });
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b, 'id'));
  }, [modulList]);

  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return modulList.filter((item) => {
      if (mapelFilter !== 'semua' && item.mapelNama !== mapelFilter) return false;
      if (faseFilter !== 'semua' && item.fase !== faseFilter) return false;
      if (semesterFilter !== 'semua' && item.semester !== semesterFilter) return false;
      if (tahunFilter !== 'semua' && item.tahun !== tahunFilter) return false;
      if (tagFilter !== 'semua') {
        const tags = parseTags(item.tags).map((t) => t.toLowerCase());
        if (!tags.includes(tagFilter.toLowerCase())) return false;
      }
      if (q) {
        const haystack = [
          item.judul,
          item.mapelNama,
          item.kelas,
          item.fase,
          item.semester,
          item.penyusun,
          item.tahun,
          item.tags || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [modulList, searchQuery, mapelFilter, faseFilter, semesterFilter, tahunFilter, tagFilter]);

  const stats = useMemo(() => {
    const mapelSet = new Set(modulList.map((m) => m.mapelNama.toLowerCase()));
    const penyusunSet = new Set(modulList.map((m) => m.penyusun.toLowerCase()));
    const withLink = modulList.filter((m) => getSafeHref(m.linkBerkas) !== null).length;
    return {
      total: modulList.length,
      mapel: mapelSet.size,
      penyusun: penyusunSet.size,
      withLink,
    };
  }, [modulList]);

  const hasActiveFilter =
    searchQuery.trim() !== '' ||
    mapelFilter !== 'semua' ||
    faseFilter !== 'semua' ||
    semesterFilter !== 'semua' ||
    tahunFilter !== 'semua' ||
    tagFilter !== 'semua';

  const resetFilters = () => {
    setSearchQuery('');
    setMapelFilter('semua');
    setFaseFilter('semua');
    setSemesterFilter('semua');
    setTahunFilter('semua');
    setTagFilter('semua');
  };

  const canEdit = (item: DatabaseModul) =>
    isAdmin || item.ownerId === user?.uid;

  const canDelete = (item: DatabaseModul) =>
    isAdmin || item.ownerId === user?.uid;

  const openCreateModal = () => {
    setEditingItem(null);
    const firstMapel = mapelList[0];
    setCustomMapel(mapelList.length === 0);
    setForm({
      judul: '',
      mapelId: firstMapel?.id || '',
      mapelNama: firstMapel?.nama || '',
      kelas: 'Kelas 1',
      fase: 'Fase A',
      semester: 'Ganjil',
      penyusun: defaultPenyusun,
      tahun: defaultTahun,
      linkBerkas: '',
      tags: '',
    });
    setModalOpen(true);
  };

  const openEditModal = (item: DatabaseModul) => {
    setEditingItem(item);
    const matched = mapelList.find(
      (m) => (item.mapelId && m.id === item.mapelId) || m.nama === item.mapelNama,
    );
    setCustomMapel(!matched);
    setForm({
      judul: item.judul,
      mapelId: matched?.id || item.mapelId || '',
      mapelNama: item.mapelNama,
      kelas: item.kelas,
      fase: item.fase,
      semester: item.semester,
      penyusun: item.penyusun,
      tahun: item.tahun,
      linkBerkas: item.linkBerkas || '',
      tags: item.tags || '',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (form.judul.trim().length < 2) {
      onNotify('error', 'Judul modul minimal 2 karakter.');
      return;
    }
    if (!form.mapelNama.trim()) {
      onNotify('error', 'Mata pelajaran wajib dipilih atau diisi.');
      return;
    }
    if (!form.kelas.trim()) {
      onNotify('error', 'Kelas wajib diisi.');
      return;
    }
    if (form.penyusun.trim().length < 2) {
      onNotify('error', 'Nama penyusun minimal 2 karakter.');
      return;
    }
    if (form.tahun.trim().length < 4) {
      onNotify('error', 'Tahun penyusunan minimal 4 karakter (contoh: 2026).');
      return;
    }
    const cleanLink = form.linkBerkas.trim();
    if (cleanLink && !isValidDriveUrl(cleanLink)) {
      onNotify('error', 'Link berkas harus diawali dengan https:// atau http://');
      return;
    }

    setSaving(true);
    try {
      await saveDatabaseModul(
        {
          judul: form.judul,
          mapelId: customMapel ? '' : form.mapelId,
          mapelNama: form.mapelNama,
          kelas: form.kelas,
          fase: form.fase,
          semester: form.semester,
          penyusun: form.penyusun,
          tahun: form.tahun,
          linkBerkas: cleanLink,
          tags: parseTags(form.tags).join(', '),
        },
        editingItem?.id,
      );
      onNotify(
        'success',
        editingItem
          ? 'Modul ajar berhasil diperbarui.'
          : 'Modul ajar baru berhasil ditambahkan ke katalog.',
      );
      setModalOpen(false);
      await loadData();
    } catch (error) {
      onNotify(
        'error',
        error instanceof Error ? error.message : 'Gagal menyimpan modul ajar.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteDatabaseModul(deleteTarget.id);
      onNotify('success', 'Modul ajar berhasil dihapus dari katalog.');
      setDeleteTarget(null);
      await loadData();
    } catch (error) {
      onNotify(
        'error',
        error instanceof Error ? error.message : 'Gagal menghapus modul ajar.',
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleExportCsv = () => {
    if (filteredList.length === 0) {
      onNotify('error', 'Tidak ada data modul untuk diekspor.');
      return;
    }
    downloadCsv(
      `database-modul-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Judul Modul',
        'Mata Pelajaran',
        'Kelas',
        'Fase',
        'Semester',
        'Penyusun',
        'Tahun',
        'Tag',
        'Link Berkas',
      ],
      filteredList.map((m) => [
        m.judul,
        m.mapelNama,
        m.kelas,
        m.fase,
        m.semester,
        m.penyusun,
        m.tahun,
        parseTags(m.tags).join(', '),
        m.linkBerkas || '',
      ]),
    );
    onNotify('success', `${filteredList.length} data modul berhasil diekspor ke CSV.`);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#14532d]">
            Database Modul
          </h1>
          <p className="text-sm text-[#526358] mt-1">
            Katalog terpusat modul ajar SDIQU Al Bahjah Cirebon lengkap dengan pencarian,
            filter, serta tautan buka dan unduh berkas.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredList.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#14532d]/20 bg-white text-sm font-medium text-[#14532d] hover:bg-[#dcfce7]/60 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="h-4 w-4 text-[#16a34a]" />
            Export CSV
          </button>
          {canCreate && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#16a34a] text-white text-sm font-semibold shadow-sm hover:bg-[#15803d] transition-colors cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Tambah Modul
            </button>
          )}
        </div>
      </div>

      {/* Ringkasan Statistik */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-4 flex items-center gap-3.5">
          <div className="h-11 w-11 rounded-xl bg-[#dcfce7] text-[#14532d] flex items-center justify-center shrink-0">
            <BookOpen className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-[#526358]">Total Modul</p>
            <p className="font-display text-2xl font-bold text-[#14532d] tabular-nums">
              {stats.total}
            </p>
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-4 flex items-center gap-3.5">
          <div className="h-11 w-11 rounded-xl bg-[#dcfce7] text-[#16a34a] flex items-center justify-center shrink-0">
            <FolderOpen className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-[#526358]">Mata Pelajaran</p>
            <p className="font-display text-2xl font-bold text-[#14532d] tabular-nums">
              {stats.mapel}
            </p>
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-4 flex items-center gap-3.5">
          <div className="h-11 w-11 rounded-xl bg-amber-50 text-[#ca8a04] flex items-center justify-center shrink-0">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-[#526358]">Penyusun</p>
            <p className="font-display text-2xl font-bold text-[#14532d] tabular-nums">
              {stats.penyusun}
            </p>
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-4 flex items-center gap-3.5">
          <div className="h-11 w-11 rounded-xl bg-[#dcfce7] text-[#15803d] flex items-center justify-center shrink-0">
            <Link2 className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-[#526358]">Berkas Siap Unduh</p>
            <p className="font-display text-2xl font-bold text-[#14532d] tabular-nums">
              {stats.withLink}
            </p>
          </div>
        </div>
      </div>

      {/* Pencarian & Filter */}
      <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-[#526358] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari judul modul, mapel, kelas, penyusun, tahun, atau tag..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#14532d]/15 bg-[#f8faf5] text-sm text-[#14532d] placeholder:text-[#526358]/70 focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 focus:border-[#16a34a]"
            />
          </div>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#14532d]/15 bg-white text-sm font-medium text-[#526358] hover:text-[#14532d] hover:bg-[#dcfce7]/40 transition-colors cursor-pointer shrink-0"
            >
              <RotateCcw className="h-4 w-4" />
              Reset Filter
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="flex items-center gap-1.5 text-xs font-medium text-[#526358] mb-1">
              <Filter className="h-3.5 w-3.5 text-[#16a34a]" />
              Mata Pelajaran
            </label>
            <select
              value={mapelFilter}
              onChange={(e) => setMapelFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#14532d]/15 bg-white text-sm text-[#14532d] focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 focus:border-[#16a34a]"
            >
              <option value="semua">Semua Mapel</option>
              {mapelOptions.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#526358] mb-1">
              Fase
            </label>
            <select
              value={faseFilter}
              onChange={(e) => setFaseFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#14532d]/15 bg-white text-sm text-[#14532d] focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 focus:border-[#16a34a]"
            >
              <option value="semua">Semua Fase</option>
              {FASE_OPTIONS.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#526358] mb-1">
              Semester
            </label>
            <select
              value={semesterFilter}
              onChange={(e) => setSemesterFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#14532d]/15 bg-white text-sm text-[#14532d] focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 focus:border-[#16a34a]"
            >
              <option value="semua">Semua Semester</option>
              {SEMESTER_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#526358] mb-1">
              Tahun
            </label>
            <select
              value={tahunFilter}
              onChange={(e) => setTahunFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#14532d]/15 bg-white text-sm text-[#14532d] focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 focus:border-[#16a34a]"
            >
              <option value="semua">Semua Tahun</option>
              {tahunOptions.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-xs font-medium text-[#526358] mb-1">
              <Tag className="h-3.5 w-3.5 text-[#ca8a04]" />
              Tag
            </label>
            <select
              value={tagFilter}
              onChange={(e) => setTagFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#14532d]/15 bg-white text-sm text-[#14532d] focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 focus:border-[#16a34a]"
            >
              <option value="semua">Semua Tag</option>
              {tagOptions.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Katalog Modul */}
      <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#14532d]/10 flex items-center justify-between gap-2 bg-[#f8faf5]/70">
          <p className="text-sm font-medium text-[#14532d]">
            Daftar Katalog Modul Ajar
          </p>
          <span className="text-xs text-[#526358] tabular-nums">
            Menampilkan {filteredList.length} dari {modulList.length} modul
          </span>
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-[#526358]">
            Memuat katalog modul ajar...
          </div>
        ) : filteredList.length === 0 ? (
          <div className="p-12 text-center">
            <div className="mx-auto h-12 w-12 rounded-2xl bg-[#dcfce7] text-[#14532d] flex items-center justify-center mb-3">
              <FileText className="h-6 w-6" />
            </div>
            <h3 className="font-display text-base font-semibold text-[#14532d]">
              {modulList.length === 0
                ? 'Belum ada modul ajar di katalog'
                : 'Tidak ada modul yang cocok'}
            </h3>
            <p className="text-sm text-[#526358] mt-1 max-w-md mx-auto">
              {modulList.length === 0
                ? 'Tambahkan modul ajar pertama agar dapat diakses dan diunduh oleh seluruh dewan guru.'
                : 'Coba ubah kata kunci pencarian atau reset filter yang sedang aktif.'}
            </p>
            <div className="mt-4">
              {modulList.length === 0 ? (
                canCreate && (
                  <button
                    type="button"
                    onClick={openCreateModal}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#16a34a] text-white text-sm font-semibold hover:bg-[#15803d] transition-colors cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    Tambah Modul Pertama
                  </button>
                )
              ) : (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#14532d]/20 text-sm font-medium text-[#14532d] hover:bg-[#dcfce7]/60 transition-colors cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                  Reset Filter
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse table-zebra">
                <thead>
                  <tr className="bg-[#14532d] text-white text-xs font-semibold uppercase tracking-wider">
                    <th className="py-3.5 px-4">Judul & Tag</th>
                    <th className="py-3.5 px-4">Mapel</th>
                    <th className="py-3.5 px-4">Kelas</th>
                    <th className="py-3.5 px-4">Fase</th>
                    <th className="py-3.5 px-4">Semester</th>
                    <th className="py-3.5 px-4">Penyusun</th>
                    <th className="py-3.5 px-4">Tahun</th>
                    <th className="py-3.5 px-4 text-center">Berkas</th>
                    <th className="py-3.5 px-4 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="text-sm text-[#1e2d24] divide-y divide-[#14532d]/10">
                  {filteredList.map((item) => {
                    const tags = parseTags(item.tags);
                    const safeHref = getSafeHref(item.linkBerkas);
                    const downloadHref = safeHref ? toDirectDownloadUrl(safeHref) : null;
                    return (
                      <tr key={item.id} className="align-top transition-colors hover:bg-[#dcfce7]/40">
                        <td className="py-3.5 px-4 min-w-[240px]">
                          <p className="font-semibold text-[#14532d] leading-snug">
                            {item.judul}
                          </p>
                          {tags.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 mt-1.5">
                              {tags.map((t) => (
                                <button
                                  key={t}
                                  type="button"
                                  onClick={() => setTagFilter(t)}
                                  title={`Filter berdasarkan tag ${t}`}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-[#14532d]/15 text-[11px] font-medium text-[#14532d] hover:bg-[#dcfce7] hover:border-[#16a34a]/40 transition-colors cursor-pointer"
                                >
                                  <Tag className="h-2.5 w-2.5 text-[#ca8a04]" />
                                  {t}
                                </button>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap font-medium">
                          {item.mapelNama}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {item.kelas}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className="text-[#15803d] font-medium">
                            {item.fase}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {item.semester}
                        </td>
                        <td className="py-3.5 px-4 min-w-[150px]">
                          {item.penyusun}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap tabular-nums font-medium">
                          {item.tahun}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {safeHref && downloadHref ? (
                            <div className="flex items-center justify-center gap-1.5">
                              <a
                                href={safeHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#dcfce7] text-[#14532d] text-xs font-semibold hover:bg-[#16a34a] hover:text-white transition-colors"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                                Buka
                              </a>
                              <a
                                href={downloadHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#16a34a]/30 bg-white text-[#15803d] text-xs font-semibold hover:bg-[#dcfce7]/60 transition-colors"
                              >
                                <Download className="h-3.5 w-3.5" />
                                Unduh
                              </a>
                            </div>
                          ) : (
                            <p className="text-center text-xs text-[#526358]/70">
                              Belum ada tautan
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="flex items-center justify-center gap-1">
                            {canEdit(item) ? (
                              <button
                                type="button"
                                onClick={() => openEditModal(item)}
                                title="Edit modul"
                                className="p-2 rounded-lg text-[#14532d] hover:bg-[#dcfce7] transition-colors cursor-pointer"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                            ) : (
                              <span className="text-xs text-[#526358]/50 px-1">-</span>
                            )}
                            {canDelete(item) && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(item)}
                                title="Hapus modul"
                                className="p-2 rounded-lg text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-[#14532d]/10">
              {filteredList.map((item) => {
                const tags = parseTags(item.tags);
                const safeHref = getSafeHref(item.linkBerkas);
                const downloadHref = safeHref ? toDirectDownloadUrl(safeHref) : null;
                return (
                  <div key={item.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="font-semibold text-[#14532d] text-sm leading-snug">
                          {item.judul}
                        </h3>
                        <p className="text-xs text-[#526358] mt-1">
                          {item.mapelNama} &middot; {item.kelas} &middot; {item.fase}
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-[#14532d] tabular-nums shrink-0">
                        {item.tahun}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs text-[#526358]">
                      <div>
                        <span className="block text-[11px] text-[#526358]/70">Semester</span>
                        <span className="font-medium text-[#1e2d24]">{item.semester}</span>
                      </div>
                      <div>
                        <span className="block text-[11px] text-[#526358]/70">Penyusun</span>
                        <span className="font-medium text-[#1e2d24]">{item.penyusun}</span>
                      </div>
                    </div>

                    {tags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {tags.map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setTagFilter(t)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#f8faf5] border border-[#14532d]/15 text-[11px] font-medium text-[#14532d] cursor-pointer"
                          >
                            <Tag className="h-2.5 w-2.5 text-[#ca8a04]" />
                            {t}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-2">
                        {safeHref && downloadHref ? (
                          <>
                            <a
                              href={safeHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#16a34a] text-white text-xs font-semibold"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              Buka
                            </a>
                            <a
                              href={downloadHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#16a34a]/30 text-[#15803d] text-xs font-semibold"
                            >
                              <Download className="h-3.5 w-3.5" />
                              Unduh
                            </a>
                          </>
                        ) : (
                          <span className="text-xs text-[#526358]/70">Belum ada tautan</span>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        {canEdit(item) && (
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            aria-label="Edit modul"
                            className="p-2 rounded-lg text-[#14532d] hover:bg-[#dcfce7] cursor-pointer"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                        )}
                        {canDelete(item) && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(item)}
                            aria-label="Hapus modul"
                            className="p-2 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Modal Tambah / Edit Modul */}
      <Modal
        open={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        title={editingItem ? 'Edit Modul Ajar' : 'Tambah Modul Ajar'}
        subtitle="Lengkapi metadata modul beserta tautan berkas Google Drive atau sumber daring lainnya."
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[#14532d] mb-1">
              Judul Modul <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              required
              maxLength={MAX_LEN.modulJudul}
              value={form.judul}
              onChange={(e) => setForm((f) => ({ ...f, judul: e.target.value }))}
              placeholder="Contoh: Modul Ajar Tahfidz Juz 30 - Surat An-Naba"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#14532d]/20 text-sm text-[#14532d] focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 focus:border-[#16a34a]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-sm font-medium text-[#14532d]">
                  Mata Pelajaran <span className="text-red-600">*</span>
                </label>
                {mapelList.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = !customMapel;
                      setCustomMapel(next);
                      if (!next && mapelList[0]) {
                        setForm((f) => ({
                          ...f,
                          mapelId: mapelList[0].id,
                          mapelNama: mapelList[0].nama,
                        }));
                      } else {
                        setForm((f) => ({ ...f, mapelId: '' }));
                      }
                    }}
                    className="text-xs font-medium text-[#16a34a] hover:underline cursor-pointer"
                  >
                    {customMapel ? 'Pilih dari Data Master' : 'Input Manual'}
                  </button>
                )}
              </div>
              {customMapel ? (
                <input
                  type="text"
                  required
                  maxLength={MAX_LEN.mapelNama}
                  value={form.mapelNama}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, mapelId: '', mapelNama: e.target.value }))
                  }
                  placeholder="Nama mata pelajaran"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#14532d]/20 text-sm text-[#14532d] focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 focus:border-[#16a34a]"
                />
              ) : (
                <select
                  required
                  value={form.mapelId}
                  onChange={(e) => {
                    const m = mapelList.find((item) => item.id === e.target.value);
                    setForm((f) => ({
                      ...f,
                      mapelId: m?.id || '',
                      mapelNama: m?.nama || '',
                    }));
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#14532d]/20 bg-white text-sm text-[#14532d] focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 focus:border-[#16a34a]"
                >
                  {mapelList.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nama}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-[#14532d] mb-1">
                Kelas <span className="text-red-600">*</span>
              </label>
              <select
                required
                value={form.kelas}
                onChange={(e) => setForm((f) => ({ ...f, kelas: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#14532d]/20 bg-white text-sm text-[#14532d] focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 focus:border-[#16a34a]"
              >
                <option value="">Pilih Kelas</option>
                {KELAS_SUGGESTIONS.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
                {form.kelas && !KELAS_SUGGESTIONS.includes(form.kelas) && (
                  <option value={form.kelas}>{form.kelas}</option>
                )}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-[#14532d] mb-1">
                Fase <span className="text-red-600">*</span>
              </label>
              <select
                value={form.fase}
                onChange={(e) =>
                  setForm((f) => ({ ...f, fase: e.target.value as ModulFase }))
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#14532d]/20 bg-white text-sm text-[#14532d] focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 focus:border-[#16a34a]"
              >
                {FASE_OPTIONS.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-[#14532d] mb-1">
                Semester <span className="text-red-600">*</span>
              </label>
              <select
                value={form.semester}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    semester: e.target.value as ModulSemester,
                  }))
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#14532d]/20 bg-white text-sm text-[#14532d] focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 focus:border-[#16a34a]"
              >
                {SEMESTER_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-[#14532d] mb-1">
                Tahun <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                required
                maxLength={MAX_LEN.modulTahun}
                value={form.tahun}
                onChange={(e) => setForm((f) => ({ ...f, tahun: e.target.value }))}
                placeholder="Contoh: 2026 atau 2025/2026"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#14532d]/20 text-sm text-[#14532d] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 focus:border-[#16a34a]"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#14532d] mb-1">
              Penyusun <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              required
              list="modul-penyusun-list"
              maxLength={MAX_LEN.modulPenyusun}
              value={form.penyusun}
              onChange={(e) => setForm((f) => ({ ...f, penyusun: e.target.value }))}
              placeholder="Nama guru atau tim penyusun"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#14532d]/20 text-sm text-[#14532d] focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 focus:border-[#16a34a]"
            />
            <datalist id="modul-penyusun-list">
              {guruList.map((g) => (
                <option key={g.id} value={g.nama} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#14532d] mb-1">
              Link Berkas (Google Drive / URL)
            </label>
            <input
              type="url"
              maxLength={MAX_LEN.modulLink}
              value={form.linkBerkas}
              onChange={(e) => setForm((f) => ({ ...f, linkBerkas: e.target.value }))}
              placeholder="https://drive.google.com/file/d/..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#14532d]/20 text-sm text-[#14532d] focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 focus:border-[#16a34a]"
            />
            <p className="text-xs text-[#526358] mt-1">
              Tautan Google Drive berformat <code className="text-[#14532d]">/file/d/...</code> otomatis menyediakan tombol unduh langsung.
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#14532d] mb-1">
              Tag (pisahkan dengan koma)
            </label>
            <input
              type="text"
              maxLength={MAX_LEN.modulTags}
              value={form.tags}
              onChange={(e) => setForm((f) => ({ ...f, tags: e.target.value }))}
              placeholder="Contoh: Kurikulum Merdeka, Tahfidz, LKPD, Revisi 2026"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#14532d]/20 text-sm text-[#14532d] focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 focus:border-[#16a34a]"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#14532d]/10">
            <button
              type="button"
              disabled={saving}
              onClick={() => setModalOpen(false)}
              className="px-4 py-2.5 rounded-xl border border-[#14532d]/20 text-sm font-medium text-[#526358] hover:bg-[#f8faf5] cursor-pointer disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-[#16a34a] text-white text-sm font-semibold hover:bg-[#15803d] transition-colors cursor-pointer disabled:opacity-60"
            >
              {saving
                ? 'Menyimpan...'
                : editingItem
                  ? 'Simpan Perubahan'
                  : 'Tambahkan Modul'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Konfirmasi Hapus */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Hapus Modul Ajar"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-[#526358]">
            Apakah Anda yakin ingin menghapus modul{' '}
            <span className="font-semibold text-[#14532d]">
              {deleteTarget?.judul}
            </span>{' '}
            dari katalog? Tindakan ini tidak dapat dibatalkan.
          </p>
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
              className="px-4 py-2 rounded-xl border border-[#14532d]/20 text-sm font-medium text-[#526358] hover:bg-[#f8faf5] cursor-pointer disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={handleDelete}
              className="px-4 py-2 rounded-xl bg-red-600 text-white text-sm font-semibold hover:bg-red-700 transition-colors cursor-pointer disabled:opacity-60"
            >
              {deleting ? 'Menghapus...' : 'Ya, Hapus'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
