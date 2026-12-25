import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCheck,
  CheckCircle2,
  ClipboardList,
  Clock,
  Download,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { downloadCsv } from '../../lib/exportCsv';
import {
  deleteTugasSantriWithSubmissions,
  fetchAllPengumpulanForSummary,
  fetchPengumpulanByTugas,
  fetchTugasSantri,
  savePengumpulanBatch,
  saveTugasSantri,
} from '../../services/firestoreService';
import {
  MAX_LEN,
  type Kelas,
  type MataPelajaran,
  type PengumpulanTugas,
  type Santri,
  type SubmissionStatus,
  type TugasSantri,
} from '../../types';
import { Modal } from '../Modal';

interface TugasSantriTabProps {
  kelasList: Kelas[];
  mapelList: MataPelajaran[];
  santriList: Santri[];
  onNotify: (type: 'success' | 'error', text: string) => void;
}

const STATUS_META: Record<
  SubmissionStatus,
  { label: string; activeClass: string; idleClass: string; textClass: string }
> = {
  sudah: {
    label: 'Sudah',
    activeClass: 'bg-[#16a34a] text-white border-[#16a34a] shadow-sm',
    idleClass: 'bg-white text-[#15803d] border-[#16a34a]/30 hover:bg-[#dcfce7]',
    textClass: 'text-[#15803d]',
  },
  belum: {
    label: 'Belum',
    activeClass: 'bg-[#dc2626] text-white border-[#dc2626] shadow-sm',
    idleClass: 'bg-white text-[#b91c1c] border-[#dc2626]/30 hover:bg-red-50',
    textClass: 'text-[#b91c1c]',
  },
  terlambat: {
    label: 'Terlambat',
    activeClass: 'bg-[#ca8a04] text-white border-[#ca8a04] shadow-sm',
    idleClass: 'bg-white text-[#a16207] border-[#ca8a04]/40 hover:bg-amber-50',
    textClass: 'text-[#a16207]',
  },
};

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

function formatPct(num: number, denom: number): string {
  if (denom <= 0) return '0%';
  return `${Math.round((num / denom) * 100)}%`;
}

export function TugasSantriTab({
  kelasList,
  mapelList,
  santriList,
  onNotify,
}: TugasSantriTabProps) {
  const { user, profile, isAdmin, isKepalaSekolah, isGuru } = useAuth();
  const isLeaderOrAdmin = isAdmin || isKepalaSekolah;
  const canCreate = isAdmin || isGuru;
  const today = new Date().toISOString().slice(0, 10);

  const [loading, setLoading] = useState(true);
  const [tasks, setTasks] = useState<TugasSantri[]>([]);
  const [allSubmissions, setAllSubmissions] = useState<PengumpulanTugas[]>([]);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterKelasId, setFilterKelasId] = useState('semua');
  const [filterMapelId, setFilterMapelId] = useState('semua');

  // Selected task for checklist
  const [selectedTaskId, setSelectedTaskId] = useState<string>('');
  const [loadingChecklist, setLoadingChecklist] = useState(false);
  const [taskSubmissions, setTaskSubmissions] = useState<PengumpulanTugas[]>([]);
  const [draftStatus, setDraftStatus] = useState<Record<string, SubmissionStatus>>({});
  const [draftTanggal, setDraftTanggal] = useState<Record<string, string>>({});
  const [draftCatatan, setDraftCatatan] = useState<Record<string, string>>({});
  const [savingChecklist, setSavingChecklist] = useState(false);
  const [santriSearch, setSantriSearch] = useState('');

  // Create / edit task modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TugasSantri | null>(null);
  const [savingTask, setSavingTask] = useState(false);
  const [form, setForm] = useState({
    judul: '',
    kelasId: '',
    mapelId: '',
    tenggat: today,
    deskripsi: '',
  });
  const [deleteTarget, setDeleteTarget] = useState<TugasSantri | null>(null);

  const loadTasks = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [taskList, subList] = await Promise.all([
        fetchTugasSantri({ isLeaderOrAdmin, uid: user.uid }),
        fetchAllPengumpulanForSummary({ isLeaderOrAdmin, uid: user.uid }),
      ]);
      setTasks(taskList);
      setAllSubmissions(subList);
      setSelectedTaskId((prev) => {
        if (prev && taskList.some((t) => t.id === prev)) return prev;
        return taskList[0]?.id ?? '';
      });
    } catch {
      onNotify('error', 'Gagal memuat daftar tugas santri.');
    } finally {
      setLoading(false);
    }
  }, [isLeaderOrAdmin, onNotify, user]);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks]);

  const selectedTask = useMemo(
    () => tasks.find((t) => t.id === selectedTaskId) ?? null,
    [tasks, selectedTaskId],
  );

  const santriInKelas = useMemo(() => {
    if (!selectedTask) return [];
    return santriList
      .filter((s) => s.status === 'aktif' && s.kelasId === selectedTask.kelasId)
      .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
  }, [santriList, selectedTask]);

  const loadChecklist = useCallback(async () => {
    if (!user || !selectedTask) {
      setTaskSubmissions([]);
      return;
    }
    setLoadingChecklist(true);
    try {
      const records = await fetchPengumpulanByTugas({
        tugasId: selectedTask.id,
        isLeaderOrAdmin,
        uid: user.uid,
      });
      setTaskSubmissions(records);
      const recMap = new Map(records.map((r) => [r.santriId, r]));
      const nextStatus: Record<string, SubmissionStatus> = {};
      const nextTanggal: Record<string, string> = {};
      const nextCatatan: Record<string, string> = {};

      santriList
        .filter((s) => s.status === 'aktif' && s.kelasId === selectedTask.kelasId)
        .forEach((s) => {
          const existing = recMap.get(s.id);
          nextStatus[s.id] = existing?.status ?? 'belum';
          nextTanggal[s.id] = existing?.tanggalKumpul ?? '';
          nextCatatan[s.id] = existing?.catatan ?? '';
        });

      setDraftStatus(nextStatus);
      setDraftTanggal(nextTanggal);
      setDraftCatatan(nextCatatan);
    } catch {
      onNotify('error', 'Gagal memuat status pengumpulan santri.');
    } finally {
      setLoadingChecklist(false);
    }
  }, [isLeaderOrAdmin, onNotify, santriList, selectedTask, user]);

  useEffect(() => {
    void loadChecklist();
  }, [loadChecklist]);

  // Summary per task across all submissions
  const summaryByTask = useMemo(() => {
    const map = new Map<string, { sudah: number; terlambat: number; belum: number }>();
    allSubmissions.forEach((sub) => {
      const curr = map.get(sub.tugasId) ?? { sudah: 0, terlambat: 0, belum: 0 };
      if (sub.status === 'sudah') curr.sudah += 1;
      else if (sub.status === 'terlambat') curr.terlambat += 1;
      else curr.belum += 1;
      map.set(sub.tugasId, curr);
    });
    return map;
  }, [allSubmissions]);

  const activeSantriCountByKelas = useMemo(() => {
    const map = new Map<string, number>();
    santriList.forEach((s) => {
      if (s.status === 'aktif' && s.kelasId) {
        map.set(s.kelasId, (map.get(s.kelasId) ?? 0) + 1);
      }
    });
    return map;
  }, [santriList]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks.filter((t) => {
      if (filterKelasId !== 'semua' && t.kelasId !== filterKelasId) return false;
      if (filterMapelId !== 'semua' && t.mapelId !== filterMapelId) return false;
      if (q) {
        const hay = `${t.judul} ${t.kelasNama} ${t.mapelNama} ${t.guruNama}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [filterKelasId, filterMapelId, searchQuery, tasks]);

  const filteredSantriRows = useMemo(() => {
    const q = santriSearch.trim().toLowerCase();
    if (!q) return santriInKelas;
    return santriInKelas.filter((s) =>
      `${s.nama} ${s.nis}`.toLowerCase().includes(q),
    );
  }, [santriInKelas, santriSearch]);

  const liveCounts = useMemo(() => {
    let sudah = 0;
    let terlambat = 0;
    let belum = 0;
    santriInKelas.forEach((s) => {
      const st = draftStatus[s.id] ?? 'belum';
      if (st === 'sudah') sudah += 1;
      else if (st === 'terlambat') terlambat += 1;
      else belum += 1;
    });
    const total = santriInKelas.length;
    const collected = sudah + terlambat;
    return {
      sudah,
      terlambat,
      belum,
      total,
      collected,
      percentCollected: total > 0 ? Math.round((collected / total) * 100) : 0,
    };
  }, [draftStatus, santriInKelas]);

  const canEditSelectedTask = useMemo(() => {
    if (!selectedTask || !user) return false;
    return isAdmin || selectedTask.ownerId === user.uid;
  }, [isAdmin, selectedTask, user]);

  function openCreateModal() {
    setEditingTask(null);
    setForm({
      judul: '',
      kelasId: kelasList[0]?.id ?? '',
      mapelId: mapelList[0]?.id ?? '',
      tenggat: today,
      deskripsi: '',
    });
    setModalOpen(true);
  }

  function openEditModal(task: TugasSantri) {
    setEditingTask(task);
    setForm({
      judul: task.judul,
      kelasId: task.kelasId,
      mapelId: task.mapelId,
      tenggat: task.tenggat,
      deskripsi: task.deskripsi ?? '',
    });
    setModalOpen(true);
  }

  async function handleSaveTask(e: React.FormEvent) {
    e.preventDefault();
    const kelas = kelasList.find((k) => k.id === form.kelasId);
    const mapel = mapelList.find((m) => m.id === form.mapelId);
    if (!form.judul.trim() || !kelas || !mapel || !form.tenggat) {
      onNotify('error', 'Mohon lengkapi judul, kelas, mata pelajaran, dan tenggat.');
      return;
    }
    setSavingTask(true);
    try {
      const savedId = await saveTugasSantri(
        {
          judul: form.judul,
          deskripsi: form.deskripsi,
          kelasId: kelas.id,
          kelasNama: kelas.nama,
          mapelId: mapel.id,
          mapelNama: mapel.nama,
          tenggat: form.tenggat,
        },
        profile?.displayName || user?.displayName || 'Guru',
        editingTask?.id,
      );
      setModalOpen(false);
      onNotify(
        'success',
        editingTask ? 'Tugas santri berhasil diperbarui.' : 'Tugas santri baru berhasil dibuat.',
      );
      await loadTasks();
      setSelectedTaskId(savedId);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menyimpan tugas santri.');
    } finally {
      setSavingTask(false);
    }
  }

  async function handleDeleteTask() {
    if (!deleteTarget || !user) return;
    try {
      await deleteTugasSantriWithSubmissions(deleteTarget.id, {
        isLeaderOrAdmin,
        uid: user.uid,
      });
      setDeleteTarget(null);
      onNotify('success', 'Tugas beserta catatan pengumpulannya berhasil dihapus.');
      if (selectedTaskId === deleteTarget.id) setSelectedTaskId('');
      await loadTasks();
    } catch {
      onNotify('error', 'Gagal menghapus tugas santri.');
    }
  }

  function handleSetStatus(santriId: string, status: SubmissionStatus) {
    setDraftStatus((prev) => ({ ...prev, [santriId]: status }));
    if (status === 'belum') {
      setDraftTanggal((prev) => ({ ...prev, [santriId]: '' }));
    } else {
      setDraftTanggal((prev) => ({ ...prev, [santriId]: prev[santriId] || today }));
    }
  }

  function handleMarkAllSudah() {
    const nextStatus: Record<string, SubmissionStatus> = {};
    const nextTanggal: Record<string, string> = {};
    santriInKelas.forEach((s) => {
      nextStatus[s.id] = 'sudah';
      nextTanggal[s.id] = draftTanggal[s.id] || today;
    });
    setDraftStatus(nextStatus);
    setDraftTanggal(nextTanggal);
  }

  async function handleSaveChecklist() {
    if (!selectedTask || santriInKelas.length === 0) return;
    setSavingChecklist(true);
    try {
      const result = await savePengumpulanBatch({
        tugasId: selectedTask.id,
        kelasId: selectedTask.kelasId,
        taskOwnerId: selectedTask.ownerId,
        isAdmin,
        existingRecords: taskSubmissions,
        entries: santriInKelas.map((s) => ({
          santriId: s.id,
          santriNis: s.nis,
          santriNama: s.nama,
          status: draftStatus[s.id] ?? 'belum',
          tanggalKumpul:
            (draftStatus[s.id] ?? 'belum') === 'belum' ? '' : draftTanggal[s.id] || today,
          catatan: draftCatatan[s.id] ?? '',
        })),
      });
      if (result.skippedOtherOwner > 0 && result.savedCount === 0) {
        onNotify('error', 'Hanya guru pembuat tugas atau Admin yang dapat menyimpan status ini.');
      } else {
        onNotify('success', `Status pengumpulan ${result.savedCount} santri berhasil disimpan.`);
      }
      await Promise.all([loadTasks(), loadChecklist()]);
    } catch {
      onNotify('error', 'Gagal menyimpan status pengumpulan tugas.');
    } finally {
      setSavingChecklist(false);
    }
  }

  function handleExportCsv() {
    if (!selectedTask || santriInKelas.length === 0) {
      onNotify('error', 'Pilih tugas yang memiliki daftar santri terlebih dahulu.');
      return;
    }
    const headers = [
      'No',
      'NIS',
      'Nama Santri',
      'Tugas',
      'Kelas',
      'Mata Pelajaran',
      'Tenggat',
      'Status',
      'Tanggal Kumpul',
      'Catatan',
    ];
    const rows = santriInKelas.map((s, idx) => {
      const st = draftStatus[s.id] ?? 'belum';
      return [
        idx + 1,
        s.nis || '-',
        s.nama,
        selectedTask.judul,
        selectedTask.kelasNama,
        selectedTask.mapelNama,
        selectedTask.tenggat,
        STATUS_META[st].label,
        draftTanggal[s.id] || '-',
        draftCatatan[s.id] || '-',
      ];
    });
    const safeName = selectedTask.judul.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 40);
    downloadCsv(`pengumpulan_tugas_${safeName}.csv`, headers, rows);
  }

  const isPastDeadline = (dateStr: string) => Boolean(dateStr && dateStr < today);

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3 justify-between">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
            <div className="relative">
              <Search className="w-4 h-4 text-[#647469] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari judul tugas atau guru..."
                className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-[#14532d]/15 bg-[#f8faf5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
              />
            </div>
            <select
              value={filterKelasId}
              onChange={(e) => setFilterKelasId(e.target.value)}
              className="px-3 py-2 text-sm rounded-xl border border-[#14532d]/15 bg-[#f8faf5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
            >
              <option value="semua">Semua Kelas</option>
              {kelasList.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.nama}
                </option>
              ))}
            </select>
            <select
              value={filterMapelId}
              onChange={(e) => setFilterMapelId(e.target.value)}
              className="px-3 py-2 text-sm rounded-xl border border-[#14532d]/15 bg-[#f8faf5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
            >
              <option value="semua">Semua Mata Pelajaran</option>
              {mapelList.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nama}
                </option>
              ))}
            </select>
          </div>
          {canCreate && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
              Buat Tugas Baru
            </button>
          )}
        </div>
      </div>

      {/* Split Workspace: Task List + Checklist */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Task List */}
        <div className="xl:col-span-4 space-y-3">
          <div className="flex items-center justify-between px-1">
            <h3 className="font-display text-sm font-semibold text-[#14532d]">
              Daftar Tugas ({filteredTasks.length})
            </h3>
            <span className="text-xs text-[#647469]">
              {isLeaderOrAdmin ? 'Semua guru' : 'Tugas Anda'}
            </span>
          </div>

          {loading ? (
            <div className="bg-white rounded-2xl border border-[#14532d]/10 p-6 text-center text-sm text-[#647469]">
              Memuat daftar tugas...
            </div>
          ) : filteredTasks.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-[#14532d]/20 p-8 text-center">
              <ClipboardList className="w-8 h-8 text-[#16a34a]/60 mx-auto mb-2" />
              <p className="text-sm font-medium text-[#14532d]">Belum ada tugas santri</p>
              <p className="text-xs text-[#647469] mt-1">
                Klik tombol &ldquo;Buat Tugas Baru&rdquo; untuk mulai mencatat pengumpulan santri.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredTasks.map((task) => {
                const isSelected = task.id === selectedTaskId;
                const totalSantri = activeSantriCountByKelas.get(task.kelasId) ?? 0;
                const sum = summaryByTask.get(task.id) ?? { sudah: 0, terlambat: 0, belum: 0 };
                const collected = sum.sudah + sum.terlambat;
                const pct = totalSantri > 0 ? Math.round((collected / totalSantri) * 100) : 0;
                const overdue = isPastDeadline(task.tenggat);

                return (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => setSelectedTaskId(task.id)}
                    className={`w-full text-left rounded-2xl border p-4 transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#dcfce7]/55 border-[#16a34a] shadow-sm'
                        : 'bg-white border-[#14532d]/10 hover:border-[#16a34a]/40 hover:bg-[#f8faf5]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="font-display text-sm font-semibold text-[#14532d] leading-snug line-clamp-2">
                        {task.judul}
                      </h4>
                      <span className="tabular-nums text-xs font-bold text-[#15803d] shrink-0">
                        {pct}%
                      </span>
                    </div>
                    <p className="text-xs text-[#526358] mt-1.5">
                      {task.kelasNama} &middot; {task.mapelNama}
                    </p>
                    <div className="flex items-center gap-1.5 text-xs mt-1 text-[#647469]">
                      <Calendar className="w-3.5 h-3.5 shrink-0" />
                      <span className={`tabular-nums ${overdue ? 'text-[#b91c1c] font-medium' : ''}`}>
                        Tenggat {formatDateId(task.tenggat)}
                        {overdue ? ' (Lewat)' : ''}
                      </span>
                    </div>
                    {isLeaderOrAdmin && (
                      <p className="text-[11px] text-[#647469] mt-1 truncate">
                        Guru: {task.guruNama}
                      </p>
                    )}
                    <div className="mt-3 h-1.5 w-full rounded-full bg-[#14532d]/10 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#16a34a] transition-all duration-300"
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#526358] tabular-nums">
                      <span>
                        {collected} dari {totalSantri} terkumpul
                      </span>
                      {sum.terlambat > 0 && (
                        <span className="text-[#a16207] font-medium">
                          {sum.terlambat} terlambat
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Submission Checklist */}
        <div className="xl:col-span-8">
          {!selectedTask ? (
            <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-10 text-center">
              <CheckCircle2 className="w-10 h-10 text-[#16a34a]/50 mx-auto mb-3" />
              <h3 className="font-display text-base font-semibold text-[#14532d]">
                Pilih Tugas untuk Mencentang Pengumpulan
              </h3>
              <p className="text-sm text-[#647469] mt-1 max-w-md mx-auto">
                Pilih salah satu tugas di sebelah kiri atau buat tugas baru untuk menandai status Sudah, Belum, atau Terlambat tiap santri.
              </p>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm overflow-hidden">
              {/* Task Detail Header */}
              <div className="p-5 border-b border-[#14532d]/10 bg-[#f8faf5]/70">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-lg font-bold text-[#14532d]">
                      {selectedTask.judul}
                    </h3>
                    <p className="text-xs sm:text-sm text-[#526358] mt-1">
                      {selectedTask.kelasNama} &middot; {selectedTask.mapelNama} &middot; Tenggat{' '}
                      <span className="tabular-nums font-medium">
                        {formatDateId(selectedTask.tenggat)}
                      </span>
                      {isLeaderOrAdmin && (
                        <>
                          {' '}
                          &middot; {selectedTask.guruNama}
                        </>
                      )}
                    </p>
                    {selectedTask.deskripsi && (
                      <p className="text-xs text-[#647469] mt-2 leading-relaxed">
                        {selectedTask.deskripsi}
                      </p>
                    )}
                  </div>
                  {canEditSelectedTask && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(selectedTask)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#14532d]/15 bg-white hover:bg-[#dcfce7]/50 text-xs font-medium text-[#14532d] transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(selectedTask)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-xs font-medium text-[#b91c1c] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Hapus
                      </button>
                    </div>
                  )}
                </div>

                {/* Live Collection Summary */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 pt-4 border-t border-[#14532d]/10">
                  <div>
                    <p className="text-[11px] text-[#647469] uppercase tracking-wider font-medium">
                      Pengumpulan
                    </p>
                    <p className="font-display text-2xl font-bold text-[#14532d] tabular-nums mt-0.5">
                      {formatPct(liveCounts.collected, liveCounts.total)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#15803d] uppercase tracking-wider font-medium flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Sudah
                    </p>
                    <p className="font-display text-2xl font-bold text-[#15803d] tabular-nums mt-0.5">
                      {liveCounts.sudah}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#a16207] uppercase tracking-wider font-medium flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" /> Terlambat
                    </p>
                    <p className="font-display text-2xl font-bold text-[#a16207] tabular-nums mt-0.5">
                      {liveCounts.terlambat}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#b91c1c] uppercase tracking-wider font-medium flex items-center gap-1">
                      <XCircle className="w-3.5 h-3.5" /> Belum
                    </p>
                    <p className="font-display text-2xl font-bold text-[#b91c1c] tabular-nums mt-0.5">
                      {liveCounts.belum}
                    </p>
                  </div>
                </div>
                <div className="mt-3 h-2 w-full rounded-full bg-[#14532d]/10 overflow-hidden flex">
                  <div
                    className="h-full bg-[#16a34a] transition-all duration-300"
                    style={{
                      width: `${liveCounts.total > 0 ? (liveCounts.sudah / liveCounts.total) * 100 : 0}%`,
                    }}
                  />
                  <div
                    className="h-full bg-[#ca8a04] transition-all duration-300"
                    style={{
                      width: `${liveCounts.total > 0 ? (liveCounts.terlambat / liveCounts.total) * 100 : 0}%`,
                    }}
                  />
                </div>
              </div>

              {/* Action Bar */}
              <div className="px-5 py-3 border-b border-[#14532d]/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-xs">
                  <Search className="w-4 h-4 text-[#647469] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={santriSearch}
                    onChange={(e) => setSantriSearch(e.target.value)}
                    placeholder="Cari nama atau NIS santri..."
                    className="w-full pl-9 pr-3 py-1.5 text-sm rounded-lg border border-[#14532d]/15 bg-[#f8faf5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {canEditSelectedTask && (
                    <button
                      type="button"
                      onClick={handleMarkAllSudah}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#16a34a]/30 bg-[#dcfce7]/50 hover:bg-[#dcfce7] text-xs font-semibold text-[#14532d] transition-colors cursor-pointer"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      Sudah Semua
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#14532d]/15 bg-white hover:bg-[#f8faf5] text-xs font-semibold text-[#14532d] transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export CSV
                  </button>
                  {canEditSelectedTask && (
                    <button
                      type="button"
                      disabled={savingChecklist || santriInKelas.length === 0}
                      onClick={() => void handleSaveChecklist()}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-60 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      {savingChecklist ? 'Menyimpan...' : 'Simpan Status'}
                    </button>
                  )}
                </div>
              </div>

              {/* Santri Checklist Table */}
              {loadingChecklist ? (
                <div className="p-8 text-center text-sm text-[#647469]">
                  Memuat daftar santri kelas {selectedTask.kelasNama}...
                </div>
              ) : santriInKelas.length === 0 ? (
                <div className="p-8 text-center text-sm text-[#647469]">
                  Belum ada santri aktif pada kelas {selectedTask.kelasNama}. Tambahkan data santri di menu Pengaturan.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm table-zebra">
                    <thead>
                      <tr className="bg-[#14532d] text-white text-left text-xs uppercase tracking-wider">
                        <th className="py-3 px-4 w-12">No</th>
                        <th className="py-3 px-4">Santri</th>
                        <th className="py-3 px-4">Status Pengumpulan</th>
                        <th className="py-3 px-4 w-40">Tgl Kumpul</th>
                        <th className="py-3 px-4 min-w-[160px]">Catatan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#14532d]/10">
                      {filteredSantriRows.map((santri, idx) => {
                        const status = draftStatus[santri.id] ?? 'belum';
                        return (
                          <tr key={santri.id} className="align-middle">
                            <td className="py-3 px-4 tabular-nums text-[#526358] font-medium">
                              {idx + 1}
                            </td>
                            <td className="py-3 px-4">
                              <p className="font-semibold text-[#17281e]">{santri.nama}</p>
                              <p className="text-xs text-[#647469] tabular-nums">
                                NIS {santri.nis || '-'}
                              </p>
                            </td>
                            <td className="py-3 px-4">
                              {canEditSelectedTask ? (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {(['sudah', 'belum', 'terlambat'] as SubmissionStatus[]).map(
                                    (code) => {
                                      const meta = STATUS_META[code];
                                      const active = status === code;
                                      return (
                                        <button
                                          key={code}
                                          type="button"
                                          onClick={() => handleSetStatus(santri.id, code)}
                                          className={`px-2.5 py-1 rounded-lg border text-xs font-semibold transition-all cursor-pointer ${
                                            active ? meta.activeClass : meta.idleClass
                                          }`}
                                        >
                                          {meta.label}
                                        </button>
                                      );
                                    },
                                  )}
                                </div>
                              ) : (
                                <span
                                  className={`text-xs font-semibold inline-flex items-center gap-1 ${STATUS_META[status].textClass}`}
                                >
                                  {status === 'sudah' ? (
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                  ) : status === 'terlambat' ? (
                                    <Clock className="w-3.5 h-3.5" />
                                  ) : (
                                    <XCircle className="w-3.5 h-3.5" />
                                  )}
                                  {STATUS_META[status].label}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4">
                              {canEditSelectedTask ? (
                                <input
                                  type="date"
                                  disabled={status === 'belum'}
                                  value={draftTanggal[santri.id] ?? ''}
                                  onChange={(e) =>
                                    setDraftTanggal((prev) => ({
                                      ...prev,
                                      [santri.id]: e.target.value,
                                    }))
                                  }
                                  className="w-full px-2 py-1 text-xs rounded-lg border border-[#14532d]/15 bg-white disabled:bg-gray-100 disabled:text-gray-400 tabular-nums"
                                />
                              ) : (
                                <span className="text-xs text-[#526358] tabular-nums">
                                  {draftTanggal[santri.id]
                                    ? formatDateId(draftTanggal[santri.id])
                                    : '-'}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4">
                              {canEditSelectedTask ? (
                                <input
                                  type="text"
                                  maxLength={MAX_LEN.tugasCatatan}
                                  value={draftCatatan[santri.id] ?? ''}
                                  onChange={(e) =>
                                    setDraftCatatan((prev) => ({
                                      ...prev,
                                      [santri.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="Opsional..."
                                  className="w-full px-2.5 py-1 text-xs rounded-lg border border-[#14532d]/15 bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
                                />
                              ) : (
                                <span className="text-xs text-[#526358]">
                                  {draftCatatan[santri.id] || '-'}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {!canEditSelectedTask && (
                <div className="px-5 py-3 bg-amber-50/70 border-t border-amber-200/70 text-xs text-[#a16207]">
                  Mode lihat saja: hanya guru pembuat tugas atau Admin yang dapat mengubah centang pengumpulan santri.
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Create / Edit Task Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingTask ? 'Edit Tugas Santri' : 'Buat Tugas Santri Baru'}
        subtitle="Tentukan judul, kelas, mata pelajaran, dan tenggat pengumpulan."
      >
        <form onSubmit={(e) => void handleSaveTask(e)} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#14532d] mb-1">
              Judul Tugas <span className="text-[#b91c1c]">*</span>
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={MAX_LEN.tugasJudul}
              value={form.judul}
              onChange={(e) => setForm((f) => ({ ...f, judul: e.target.value }))}
              placeholder="Contoh: Setoran Murojaah Surat An-Naba ayat 1-20"
              className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20 focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#14532d] mb-1">
                Kelas <span className="text-[#b91c1c]">*</span>
              </label>
              <select
                required
                value={form.kelasId}
                onChange={(e) => setForm((f) => ({ ...f, kelasId: e.target.value }))}
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20 bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
              >
                <option value="">Pilih Kelas</option>
                {kelasList.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.nama}
                  </option>
                ))}
              </select>
            </div>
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
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#14532d] mb-1">
              Tenggat Pengumpulan <span className="text-[#b91c1c]">*</span>
            </label>
            <input
              type="date"
              required
              value={form.tenggat}
              onChange={(e) => setForm((f) => ({ ...f, tenggat: e.target.value }))}
              className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#14532d] mb-1">
              Instruksi / Keterangan (Opsional)
            </label>
            <textarea
              rows={3}
              maxLength={MAX_LEN.tugasDeskripsi}
              value={form.deskripsi}
              onChange={(e) => setForm((f) => ({ ...f, deskripsi: e.target.value }))}
              placeholder="Tuliskan petunjuk pengerjaan tugas untuk santri..."
              className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20 focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 resize-none"
            />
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
              disabled={savingTask}
              className="px-5 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
            >
              {savingTask ? 'Menyimpan...' : editingTask ? 'Simpan Perubahan' : 'Buat Tugas'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirm Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Hapus Tugas Santri?"
        subtitle="Semua catatan status pengumpulan untuk tugas ini juga akan dihapus."
      >
        <p className="text-sm text-[#526358] mb-5">
          Anda yakin ingin menghapus tugas{' '}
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
            onClick={() => void handleDeleteTask()}
            className="px-4 py-2 rounded-xl bg-[#dc2626] hover:bg-[#b91c1c] text-white text-sm font-semibold cursor-pointer"
          >
            Ya, Hapus
          </button>
        </div>
      </Modal>
    </div>
  );
}
