import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  ExternalLink,
  FileText,
  FolderOpen,
  MessageSquareText,
  Pencil,
  Plus,
  Search,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { downloadCsv } from '../../lib/exportCsv';
import {
  deletePerangkatAjar,
  fetchPerangkatAjar,
  isValidDriveUrl,
  reviewPerangkatAjar,
  savePerangkatAjar,
} from '../../services/firestoreService';
import {
  MAX_LEN,
  type MataPelajaran,
  type PerangkatAjar,
  type PerangkatJenis,
  type PerangkatStatus,
  type Semester,
} from '../../types';
import { Modal } from '../Modal';

interface PerangkatAjarTabProps {
  semesterList: Semester[];
  mapelList: MataPelajaran[];
  onNotify: (type: 'success' | 'error', text: string) => void;
}

const JENIS_OPTIONS: PerangkatJenis[] = [
  'Modul Ajar/RPM',
  'ATP',
  'Program Tahunan',
  'Program Semester',
];

const KELAS_INFO_OPTIONS = [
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

const STATUS_META: Record<
  PerangkatStatus,
  {
    label: string;
    textClass: string;
    bgClass: string;
    Icon: typeof CheckCircle2;
  }
> = {
  belum: {
    label: 'Belum',
    textClass: 'text-[#647469]',
    bgClass: 'bg-gray-100',
    Icon: XCircle,
  },
  dikumpulkan: {
    label: 'Sudah dikumpulkan',
    textClass: 'text-[#1d4ed8]',
    bgClass: 'bg-blue-50',
    Icon: Clock,
  },
  disetujui: {
    label: 'Disetujui',
    textClass: 'text-[#15803d]',
    bgClass: 'bg-[#dcfce7]',
    Icon: CheckCircle2,
  },
  revisi: {
    label: 'Perlu revisi',
    textClass: 'text-[#b91c1c]',
    bgClass: 'bg-red-50',
    Icon: AlertTriangle,
  },
};

function formatDateId(dateStr?: string): string {
  if (!dateStr) return '-';
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function getSafeHref(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!isValidDriveUrl(trimmed) || !trimmed) return null;
  return trimmed;
}

export function PerangkatAjarTab({
  semesterList,
  mapelList,
  onNotify,
}: PerangkatAjarTabProps) {
  const { user, profile, isAdmin, isKepalaSekolah, isGuru } = useAuth();
  const isLeaderOrAdmin = isAdmin || isKepalaSekolah;
  const canCreate = isAdmin || isGuru;
  const today = new Date().toISOString().slice(0, 10);

  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<PerangkatAjar[]>([]);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterSemesterId, setFilterSemesterId] = useState('semua');
  const [filterJenis, setFilterJenis] = useState<string>('semua');
  const [filterMapelId, setFilterMapelId] = useState('semua');
  const [filterStatus, setFilterStatus] = useState<string>('semua');
  const [filterGuru, setFilterGuru] = useState('semua');

  // Create / Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<PerangkatAjar | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    jenis: 'Modul Ajar/RPM' as PerangkatJenis,
    judul: '',
    semesterId: '',
    mapelId: '',
    kelasInfo: '',
    linkDrive: '',
    status: 'dikumpulkan' as PerangkatStatus,
    tanggalKumpul: today,
  });

  // Review modal (Kepala Sekolah / Waka Kurikulum & Admin)
  const [reviewItem, setReviewItem] = useState<PerangkatAjar | null>(null);
  const [reviewStatus, setReviewStatus] = useState<PerangkatStatus>('disetujui');
  const [reviewCatatan, setReviewCatatan] = useState('');
  const [savingReview, setSavingReview] = useState(false);

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<PerangkatAjar | null>(null);

  const loadItems = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const list = await fetchPerangkatAjar({ isLeaderOrAdmin, uid: user.uid });
      setItems(list);
    } catch {
      onNotify('error', 'Gagal memuat daftar perangkat ajar.');
    } finally {
      setLoading(false);
    }
  }, [isLeaderOrAdmin, onNotify, user]);

  useEffect(() => {
    void loadItems();
  }, [loadItems]);

  const guruOptions = useMemo(() => {
    const unique = new Set<string>();
    items.forEach((i) => {
      if (i.guruNama) unique.add(i.guruNama);
    });
    return Array.from(unique).sort((a, b) => a.localeCompare(b, 'id'));
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (filterSemesterId !== 'semua' && item.semesterId !== filterSemesterId) return false;
      if (filterJenis !== 'semua' && item.jenis !== filterJenis) return false;
      if (filterMapelId !== 'semua' && item.mapelId !== filterMapelId) return false;
      if (filterStatus !== 'semua' && item.status !== filterStatus) return false;
      if (filterGuru !== 'semua' && item.guruNama !== filterGuru) return false;
      if (q) {
        const hay = `${item.judul} ${item.jenis} ${item.mapelNama} ${item.guruNama} ${item.kelasInfo ?? ''} ${item.catatanReview ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [filterGuru, filterJenis, filterMapelId, filterSemesterId, filterStatus, items, searchQuery]);

  const kpi = useMemo(() => {
    const total = filteredItems.length;
    const belum = filteredItems.filter((i) => i.status === 'belum').length;
    const dikumpulkan = filteredItems.filter((i) => i.status === 'dikumpulkan').length;
    const disetujui = filteredItems.filter((i) => i.status === 'disetujui').length;
    const revisi = filteredItems.filter((i) => i.status === 'revisi').length;
    return { total, belum, dikumpulkan, disetujui, revisi };
  }, [filteredItems]);

  const activeSemesterDefault = useMemo(() => {
    const act = semesterList.find((s) => s.status === 'aktif');
    return act?.id ?? semesterList[0]?.id ?? '';
  }, [semesterList]);

  function openCreateModal() {
    setEditingItem(null);
    setForm({
      jenis: 'Modul Ajar/RPM',
      judul: '',
      semesterId: activeSemesterDefault,
      mapelId: mapelList[0]?.id ?? '',
      kelasInfo: '',
      linkDrive: '',
      status: 'dikumpulkan',
      tanggalKumpul: today,
    });
    setModalOpen(true);
  }

  function openEditModal(item: PerangkatAjar) {
    setEditingItem(item);
    setForm({
      jenis: item.jenis,
      judul: item.judul,
      semesterId: item.semesterId,
      mapelId: item.mapelId,
      kelasInfo: item.kelasInfo ?? '',
      linkDrive: item.linkDrive ?? '',
      status:
        !isLeaderOrAdmin && (item.status === 'disetujui' || item.status === 'revisi')
          ? 'dikumpulkan'
          : item.status,
      tanggalKumpul: item.tanggalKumpul || today,
    });
    setModalOpen(true);
  }

  function openReviewModal(item: PerangkatAjar) {
    setReviewItem(item);
    setReviewStatus(item.status === 'belum' ? 'dikumpulkan' : item.status);
    setReviewCatatan(item.catatanReview ?? '');
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const sem = semesterList.find((s) => s.id === form.semesterId);
    const mapel = mapelList.find((m) => m.id === form.mapelId);
    if (!form.judul.trim() || !sem || !mapel) {
      onNotify('error', 'Mohon lengkapi judul, semester, dan mata pelajaran.');
      return;
    }
    if (form.linkDrive.trim() && !isValidDriveUrl(form.linkDrive)) {
      onNotify('error', 'Link Google Drive harus diawali dengan https:// atau http://');
      return;
    }

    setSaving(true);
    try {
      const semesterLabel = `${sem.nama} ${sem.tahunAjaranNama}`;
      await savePerangkatAjar(
        {
          jenis: form.jenis,
          judul: form.judul,
          semesterId: sem.id,
          semesterNama: semesterLabel,
          mapelId: mapel.id,
          mapelNama: mapel.nama,
          kelasInfo: form.kelasInfo,
          linkDrive: form.linkDrive,
          status: form.status,
          tanggalKumpul: form.status === 'belum' ? '' : form.tanggalKumpul || today,
        },
        editingItem && isLeaderOrAdmin
          ? editingItem.guruNama
          : profile?.displayName || user?.displayName || 'Guru',
        isLeaderOrAdmin,
        editingItem?.id,
      );
      setModalOpen(false);
      onNotify(
        'success',
        editingItem ? 'Perangkat ajar berhasil diperbarui.' : 'Perangkat ajar berhasil ditambahkan.',
      );
      await loadItems();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menyimpan perangkat ajar.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmitReview(e: React.FormEvent) {
    e.preventDefault();
    if (!reviewItem) return;
    setSavingReview(true);
    try {
      await reviewPerangkatAjar(reviewItem.id, {
        status: reviewStatus,
        catatanReview: reviewCatatan,
        reviewerName: profile?.displayName || user?.displayName || 'Kepala Sekolah / Waka',
      });
      setReviewItem(null);
      onNotify('success', 'Status dan catatan review berhasil disimpan.');
      await loadItems();
    } catch {
      onNotify('error', 'Gagal menyimpan hasil review perangkat ajar.');
    } finally {
      setSavingReview(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await deletePerangkatAjar(deleteTarget.id);
      setDeleteTarget(null);
      onNotify('success', 'Perangkat ajar berhasil dihapus.');
      await loadItems();
    } catch {
      onNotify('error', 'Gagal menghapus perangkat ajar.');
    }
  }

  function handleExportCsv() {
    if (filteredItems.length === 0) {
      onNotify('error', 'Tidak ada data perangkat ajar untuk diekspor.');
      return;
    }
    const headers = [
      'No',
      'Guru',
      'Jenis Perangkat',
      'Judul',
      'Mata Pelajaran',
      'Semester',
      'Kelas / Fase',
      'Status',
      'Tanggal Kumpul',
      'Link Berkas',
      'Catatan Kepala/Waka',
      'Peninjau',
    ];
    const rows = filteredItems.map((item, idx) => [
      idx + 1,
      item.guruNama,
      item.jenis,
      item.judul,
      item.mapelNama,
      item.semesterNama,
      item.kelasInfo || '-',
      STATUS_META[item.status].label,
      item.tanggalKumpul || '-',
      item.linkDrive || '-',
      item.catatanReview || '-',
      item.reviewedBy || '-',
    ]);
    downloadCsv('daftar_perangkat_ajar.csv', headers, rows);
  }

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#647469]">
            Total Perangkat
          </p>
          <p className="font-display text-2xl font-bold text-[#14532d] tabular-nums mt-1">
            {kpi.total}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#15803d]">
            Disetujui
          </p>
          <p className="font-display text-2xl font-bold text-[#15803d] tabular-nums mt-1">
            {kpi.disetujui}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#1d4ed8]">
            Sudah Dikumpulkan
          </p>
          <p className="font-display text-2xl font-bold text-[#1d4ed8] tabular-nums mt-1">
            {kpi.dikumpulkan}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#b91c1c]">
            Perlu Revisi
          </p>
          <p className="font-display text-2xl font-bold text-[#b91c1c] tabular-nums mt-1">
            {kpi.revisi}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-4 col-span-2 lg:col-span-1">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#647469]">
            Belum
          </p>
          <p className="font-display text-2xl font-bold text-[#526358] tabular-nums mt-1">
            {kpi.belum}
          </p>
        </div>
      </div>

      {/* Filters & Action Bar */}
      <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-4 sm:p-5 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-[#647469] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari judul, mapel, guru, atau catatan..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-[#14532d]/15 bg-[#f8faf5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#14532d]/15 bg-white hover:bg-[#f8faf5] text-sm font-semibold text-[#14532d] transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Export CSV
            </button>
            {canCreate && (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Tambah Perangkat Ajar
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <select
            value={filterSemesterId}
            onChange={(e) => setFilterSemesterId(e.target.value)}
            className="px-3 py-2 text-xs sm:text-sm rounded-xl border border-[#14532d]/15 bg-[#f8faf5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
          >
            <option value="semua">Semua Semester</option>
            {semesterList.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nama} {s.tahunAjaranNama}
              </option>
            ))}
          </select>
          <select
            value={filterJenis}
            onChange={(e) => setFilterJenis(e.target.value)}
            className="px-3 py-2 text-xs sm:text-sm rounded-xl border border-[#14532d]/15 bg-[#f8faf5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
          >
            <option value="semua">Semua Jenis</option>
            {JENIS_OPTIONS.map((j) => (
              <option key={j} value={j}>
                {j}
              </option>
            ))}
          </select>
          <select
            value={filterMapelId}
            onChange={(e) => setFilterMapelId(e.target.value)}
            className="px-3 py-2 text-xs sm:text-sm rounded-xl border border-[#14532d]/15 bg-[#f8faf5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
          >
            <option value="semua">Semua Mapel</option>
            {mapelList.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nama}
              </option>
            ))}
          </select>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-3 py-2 text-xs sm:text-sm rounded-xl border border-[#14532d]/15 bg-[#f8faf5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
          >
            <option value="semua">Semua Status</option>
            <option value="belum">Belum</option>
            <option value="dikumpulkan">Sudah dikumpulkan</option>
            <option value="disetujui">Disetujui</option>
            <option value="revisi">Perlu revisi</option>
          </select>
          {isLeaderOrAdmin && (
            <select
              value={filterGuru}
              onChange={(e) => setFilterGuru(e.target.value)}
              className="px-3 py-2 text-xs sm:text-sm rounded-xl border border-[#14532d]/15 bg-[#f8faf5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
            >
              <option value="semua">Semua Guru</option>
              {guruOptions.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-[#647469]">
            Memuat daftar perangkat ajar...
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="p-10 text-center">
            <FolderOpen className="w-9 h-9 text-[#16a34a]/50 mx-auto mb-2" />
            <p className="font-display text-sm font-semibold text-[#14532d]">
              Belum ada perangkat ajar yang cocok
            </p>
            <p className="text-xs text-[#647469] mt-1">
              Tambahkan Modul Ajar/RPM, ATP, Program Tahunan, atau Program Semester dengan tautan Google Drive.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm table-zebra">
              <thead>
                <tr className="bg-[#14532d] text-white text-left text-xs uppercase tracking-wider">
                  <th className="py-3 px-4 w-10">No</th>
                  <th className="py-3 px-4 min-w-[200px]">Perangkat &amp; Judul</th>
                  <th className="py-3 px-4 min-w-[150px]">Guru / Mapel</th>
                  <th className="py-3 px-4 whitespace-nowrap">Semester</th>
                  <th className="py-3 px-4 whitespace-nowrap">Berkas Drive</th>
                  <th className="py-3 px-4 whitespace-nowrap">Status &amp; Tgl Kumpul</th>
                  <th className="py-3 px-4 min-w-[180px]">Catatan Review</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#14532d]/10">
                {filteredItems.map((item, idx) => {
                  const meta = STATUS_META[item.status];
                  const StatusIcon = meta.Icon;
                  const safeLink = getSafeHref(item.linkDrive);
                  const canEdit = isAdmin || item.ownerId === user?.uid;
                  const canDelete = isAdmin || item.ownerId === user?.uid;

                  return (
                    <tr key={item.id} className="align-top">
                      <td className="py-3.5 px-4 tabular-nums text-[#526358] font-medium">
                        {idx + 1}
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-[#15803d]">
                          {item.jenis}
                        </p>
                        <p className="font-semibold text-[#17281e] mt-0.5 leading-snug">
                          {item.judul}
                        </p>
                        {item.kelasInfo && (
                          <p className="text-xs text-[#647469] mt-0.5">{item.kelasInfo}</p>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-medium text-[#17281e]">{item.guruNama}</p>
                        <p className="text-xs text-[#526358] mt-0.5">{item.mapelNama}</p>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-xs text-[#526358]">
                        {item.semesterNama}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {safeLink ? (
                          <a
                            href={safeLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15803d] hover:text-[#14532d] hover:underline"
                          >
                            <FileText className="w-3.5 h-3.5 shrink-0" />
                            Buka Berkas
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        ) : (
                          <span className="text-xs text-[#647469]">Belum ada link</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold ${meta.textClass}`}
                        >
                          <StatusIcon className="w-3.5 h-3.5 shrink-0" />
                          {meta.label}
                        </span>
                        <p className="text-[11px] text-[#647469] mt-0.5 tabular-nums">
                          {item.tanggalKumpul
                            ? `Kumpul: ${formatDateId(item.tanggalKumpul)}`
                            : 'Belum dikumpulkan'}
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        {item.catatanReview ? (
                          <div>
                            <p className="text-xs text-[#17281e] leading-relaxed">
                              {item.catatanReview}
                            </p>
                            {item.reviewedBy && (
                              <p className="text-[11px] text-[#647469] mt-1">
                                &mdash; {item.reviewedBy}
                                {item.reviewedAt ? ` (${formatDateId(item.reviewedAt)})` : ''}
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-[#647469] inline-flex items-center gap-1">
                            <MessageSquareText className="w-3.5 h-3.5 opacity-60" />
                            Belum ada catatan
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {isLeaderOrAdmin && (
                            <button
                              type="button"
                              onClick={() => openReviewModal(item)}
                              title="Tinjau status dan beri catatan"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#dcfce7] hover:bg-[#bbf7d0] text-[#14532d] text-xs font-semibold transition-colors cursor-pointer"
                            >
                              <ClipboardCheck className="w-3.5 h-3.5" />
                              Review
                            </button>
                          )}
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => openEditModal(item)}
                              title="Edit perangkat ajar"
                              className="p-1.5 rounded-lg border border-[#14532d]/15 bg-white hover:bg-[#f8faf5] text-[#14532d] transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(item)}
                              title="Hapus perangkat ajar"
                              className="p-1.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-[#b91c1c] transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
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
        )}
      </div>

      {/* Add / Edit Perangkat Ajar Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingItem ? 'Edit Perangkat Ajar' : 'Tambah Perangkat Ajar'}
        subtitle="Simpan tautan Google Drive untuk Modul Ajar/RPM, ATP, Program Tahunan, atau Program Semester."
      >
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#14532d] mb-1">
                Jenis Perangkat <span className="text-[#b91c1c]">*</span>
              </label>
              <select
                required
                value={form.jenis}
                onChange={(e) =>
                  setForm((f) => ({ ...f, jenis: e.target.value as PerangkatJenis }))
                }
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20 bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
              >
                {JENIS_OPTIONS.map((j) => (
                  <option key={j} value={j}>
                    {j}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#14532d] mb-1">
                Semester <span className="text-[#b91c1c]">*</span>
              </label>
              <select
                required
                value={form.semesterId}
                onChange={(e) => setForm((f) => ({ ...f, semesterId: e.target.value }))}
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20 bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
              >
                <option value="">Pilih Semester</option>
                {semesterList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nama} {s.tahunAjaranNama}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#14532d] mb-1">
              Judul Perangkat Ajar <span className="text-[#b91c1c]">*</span>
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={MAX_LEN.perangkatJudul}
              value={form.judul}
              onChange={(e) => setForm((f) => ({ ...f, judul: e.target.value }))}
              placeholder="Contoh: Modul Ajar Fiqih Bab Wudhu Kelas 2"
              className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20 focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#14532d] mb-1">
                Mata Pelajaran <span className="text-[#b91c1c]">*</span>
              </label>
              <select
                required
                value={form.mapelId}
                onChange={(e) => setForm((f) => ({ ...f, mapelId: e.target.value }))}
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20 bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
              >
                <option value="">Pilih Mata Pelajaran</option>
                {mapelList.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nama}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#14532d] mb-1">
                Kelas / Fase (Opsional)
              </label>
              <select
                value={form.kelasInfo}
                onChange={(e) => setForm((f) => ({ ...f, kelasInfo: e.target.value }))}
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20 bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
              >
                <option value="">Pilih Kelas (Opsional)</option>
                {KELAS_INFO_OPTIONS.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
                {form.kelasInfo && !KELAS_INFO_OPTIONS.includes(form.kelasInfo) && (
                  <option value={form.kelasInfo}>{form.kelasInfo}</option>
                )}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#14532d] mb-1">
              Link Berkas (Google Drive)
            </label>
            <input
              type="url"
              maxLength={MAX_LEN.perangkatLink}
              value={form.linkDrive}
              onChange={(e) => setForm((f) => ({ ...f, linkDrive: e.target.value }))}
              placeholder="https://drive.google.com/..."
              className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20 focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
            />
            <p className="text-[11px] text-[#647469] mt-1">
              Pastikan akses berbagi Google Drive diatur agar dapat dibuka oleh Kepala Sekolah/Waka Kurikulum.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#14532d] mb-1">
                Status Pengumpulan
              </label>
              <select
                value={form.status}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    status: e.target.value as PerangkatStatus,
                    tanggalKumpul:
                      e.target.value === 'belum' ? '' : f.tanggalKumpul || today,
                  }))
                }
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20 bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
              >
                <option value="belum">Belum</option>
                <option value="dikumpulkan">Sudah dikumpulkan</option>
                {isLeaderOrAdmin && (
                  <>
                    <option value="disetujui">Disetujui</option>
                    <option value="revisi">Perlu revisi</option>
                  </>
                )}
              </select>
              {!isLeaderOrAdmin && (
                <p className="text-[11px] text-[#647469] mt-1">
                  Status Disetujui / Perlu revisi ditetapkan oleh Kepala Sekolah atau Waka Kurikulum.
                </p>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#14532d] mb-1">
                Tanggal Kumpul
              </label>
              <input
                type="date"
                disabled={form.status === 'belum'}
                value={form.status === 'belum' ? '' : form.tanggalKumpul}
                onChange={(e) => setForm((f) => ({ ...f, tanggalKumpul: e.target.value }))}
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20 disabled:bg-gray-100 disabled:text-gray-400 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-[#14532d]/15 text-sm font-medium text-[#526358] hover:bg-[#f8faf5] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
            >
              {saving ? 'Menyimpan...' : editingItem ? 'Simpan Perubahan' : 'Simpan Perangkat'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Review Modal (Kepala Sekolah / Waka Kurikulum & Admin) */}
      <Modal
        open={Boolean(reviewItem)}
        onClose={() => setReviewItem(null)}
        title="Review Perangkat Ajar"
        subtitle={
          reviewItem
            ? `${reviewItem.jenis} · ${reviewItem.guruNama} · ${reviewItem.mapelNama}`
            : ''
        }
      >
        {reviewItem && (
          <form onSubmit={(e) => void handleSubmitReview(e)} className="space-y-4">
            <div className="rounded-xl bg-[#f8faf5] border border-[#14532d]/10 p-3.5 text-sm">
              <p className="font-semibold text-[#14532d]">{reviewItem.judul}</p>
              <p className="text-xs text-[#526358] mt-1">
                Semester: {reviewItem.semesterNama} &middot; Tanggal kumpul:{' '}
                <span className="tabular-nums">
                  {formatDateId(reviewItem.tanggalKumpul)}
                </span>
              </p>
              {getSafeHref(reviewItem.linkDrive) && (
                <a
                  href={getSafeHref(reviewItem.linkDrive)!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 mt-2 text-xs font-semibold text-[#15803d] hover:underline"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Buka Berkas Google Drive
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#14532d] mb-1">
                Ubah Status <span className="text-[#b91c1c]">*</span>
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { value: 'disetujui', label: 'Disetujui', cls: 'border-[#16a34a] bg-[#dcfce7] text-[#14532d]' },
                    { value: 'revisi', label: 'Perlu revisi', cls: 'border-[#dc2626] bg-red-50 text-[#b91c1c]' },
                    { value: 'dikumpulkan', label: 'Sudah dikumpulkan', cls: 'border-[#2563eb] bg-blue-50 text-[#1d4ed8]' },
                    { value: 'belum', label: 'Belum', cls: 'border-gray-400 bg-gray-100 text-[#526358]' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setReviewStatus(opt.value)}
                    className={`px-3 py-2 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                      reviewStatus === opt.value
                        ? `${opt.cls} ring-2 ring-offset-1 ring-[#16a34a]/30`
                        : 'border-[#14532d]/15 bg-white text-[#526358] hover:bg-[#f8faf5]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#14532d] mb-1">
                Catatan Kepala Sekolah / Waka Kurikulum
              </label>
              <textarea
                rows={4}
                maxLength={MAX_LEN.perangkatCatatanReview}
                value={reviewCatatan}
                onChange={(e) => setReviewCatatan(e.target.value)}
                placeholder="Berikan apresiasi, arahan, atau poin revisi yang diperlukan..."
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20 focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 resize-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReviewItem(null)}
                className="px-4 py-2 rounded-xl border border-[#14532d]/15 text-sm font-medium text-[#526358] hover:bg-[#f8faf5] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingReview}
                className="px-5 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
              >
                {savingReview ? 'Menyimpan...' : 'Simpan Hasil Review'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Delete Confirm Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Hapus Perangkat Ajar?"
        subtitle="Data perangkat ajar beserta catatan review-nya akan dihapus permanen."
      >
        <p className="text-sm text-[#526358] mb-5">
          Anda yakin ingin menghapus{' '}
          <strong className="text-[#14532d]">{deleteTarget?.judul}</strong>?
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setDeleteTarget(null)}
            className="px-4 py-2 rounded-xl border border-[#14532d]/15 text-sm font-medium text-[#526358] hover:bg-[#f8faf5] cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={() => void handleDelete()}
            className="px-4 py-2 rounded-xl bg-[#dc2626] hover:bg-[#b91c1c] text-white text-sm font-semibold cursor-pointer"
          >
            Ya, Hapus
          </button>
        </div>
      </Modal>
    </div>
  );
}
