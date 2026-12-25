import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  List,
  Pencil,
  Plus,
  Search,
  Trash2,
  User,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  deleteProgramKurikulum,
  fetchGuru,
  fetchProgramKurikulum,
  saveProgramKurikulum,
} from '../services/firestoreService';
import {
  MAX_LEN,
  type Guru,
  type ProgramKurikulum,
  type ProgramPeriode,
  type ProgramStatus,
} from '../types';
import { Modal } from './Modal';

interface ProgramKurikulumPageProps {
  onNotify: (type: 'success' | 'error', text: string) => void;
}

const PERIODE_TABS: ProgramPeriode[] = ['Harian', 'Mingguan', 'Bulanan', 'Tahunan'];
const STATUS_OPTIONS: ProgramStatus[] = ['Direncanakan', 'Berjalan', 'Selesai'];

const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const DAY_HEADERS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

const STATUS_META: Record<
  ProgramStatus,
  { textClass: string; chipBg: string; dotClass: string; Icon: typeof Clock }
> = {
  Direncanakan: {
    textClass: 'text-[#1d4ed8]',
    chipBg: 'bg-blue-50 border-blue-200 text-[#1d4ed8]',
    dotClass: 'bg-[#2563eb]',
    Icon: Clock,
  },
  Berjalan: {
    textClass: 'text-[#a16207]',
    chipBg: 'bg-amber-50 border-amber-200 text-[#a16207]',
    dotClass: 'bg-[#ca8a04]',
    Icon: CalendarIcon,
  },
  Selesai: {
    textClass: 'text-[#15803d]',
    chipBg: 'bg-[#dcfce7] border-[#16a34a]/30 text-[#15803d]',
    dotClass: 'bg-[#16a34a]',
    Icon: CheckCircle2,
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

function occursOnDate(program: ProgramKurikulum, isoDate: string): boolean {
  const start = program.tanggalMulai;
  const end = program.tanggalSelesai || program.tanggalMulai;
  return isoDate >= start && isoDate <= end;
}

function occursInMonth(program: ProgramKurikulum, year: number, monthIdx: number): boolean {
  const firstDay = `${year}-${String(monthIdx + 1).padStart(2, '0')}-01`;
  const lastDate = new Date(year, monthIdx + 1, 0).getDate();
  const lastDay = `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(lastDate).padStart(2, '0')}`;
  const start = program.tanggalMulai;
  const end = program.tanggalSelesai || program.tanggalMulai;
  return start <= lastDay && end >= firstDay;
}

export function ProgramKurikulumPage({ onNotify }: ProgramKurikulumPageProps) {
  const { isAdmin } = useAuth();
  const canManage = isAdmin;
  const now = new Date();
  const today = now.toISOString().slice(0, 10);

  const [activeTab, setActiveTab] = useState<ProgramPeriode>('Bulanan');
  const [viewMode, setViewMode] = useState<'daftar' | 'kalender'>('kalender');
  const [calYear, setCalYear] = useState(now.getFullYear());
  const [calMonth, setCalMonth] = useState(now.getMonth()); // 0..11

  const [loading, setLoading] = useState(true);
  const [programs, setPrograms] = useState<ProgramKurikulum[]>([]);
  const [guruList, setGuruList] = useState<Guru[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('semua');

  // Form modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ProgramKurikulum | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    periode: 'Bulanan' as ProgramPeriode,
    tanggalMulai: today,
    tanggalSelesai: today,
    judul: '',
    penanggungJawab: '',
    deskripsi: '',
    status: 'Direncanakan' as ProgramStatus,
  });
  const [deleteTarget, setDeleteTarget] = useState<ProgramKurikulum | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [prog, guru] = await Promise.all([
        fetchProgramKurikulum(),
        fetchGuru(),
      ]);
      setPrograms(prog);
      setGuruList(guru.filter((g) => g.status === 'aktif'));
    } catch {
      onNotify('error', 'Gagal memuat Program Kurikulum.');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Reset calendar toggle when switching tabs
  const supportsCalendar = activeTab === 'Bulanan' || activeTab === 'Tahunan';
  const effectiveView = supportsCalendar ? viewMode : 'daftar';

  const tabPrograms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return programs.filter((p) => {
      if (p.periode !== activeTab) return false;
      if (statusFilter !== 'semua' && p.status !== statusFilter) return false;
      if (q) {
        const hay = `${p.judul} ${p.penanggungJawab} ${p.deskripsi ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeTab, programs, searchQuery, statusFilter]);

  // Calendar events pull all matching search/status programs on the selected month/year
  // prioritizing activeTab, so school calendar stays rich and informative.
  const calendarPrograms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return programs.filter((p) => {
      if (statusFilter !== 'semua' && p.status !== statusFilter) return false;
      if (q) {
        const hay = `${p.judul} ${p.penanggungJawab} ${p.deskripsi ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [programs, searchQuery, statusFilter]);

  const monthCells = useMemo(() => {
    const firstWeekday = new Date(calYear, calMonth, 1).getDay();
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const cells: Array<{ day: number | null; iso: string }> = [];
    for (let i = 0; i < firstWeekday; i += 1) {
      cells.push({ day: null, iso: `empty-start-${i}` });
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const iso = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ day: d, iso });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ day: null, iso: `empty-end-${cells.length}` });
    }
    return cells;
  }, [calMonth, calYear]);

  function prevMonth() {
    if (calMonth === 0) {
      setCalMonth(11);
      setCalYear((y) => y - 1);
    } else {
      setCalMonth((m) => m - 1);
    }
  }

  function nextMonth() {
    if (calMonth === 11) {
      setCalMonth(0);
      setCalYear((y) => y + 1);
    } else {
      setCalMonth((m) => m + 1);
    }
  }

  function openAddModal(presetDate?: string) {
    setEditingItem(null);
    setForm({
      periode: activeTab,
      tanggalMulai: presetDate || today,
      tanggalSelesai: presetDate || today,
      judul: '',
      penanggungJawab: guruList[0]?.nama ?? 'Waka Kurikulum',
      deskripsi: '',
      status: 'Direncanakan',
    });
    setModalOpen(true);
  }

  function openEditModal(item: ProgramKurikulum) {
    setEditingItem(item);
    setForm({
      periode: item.periode,
      tanggalMulai: item.tanggalMulai,
      tanggalSelesai: item.tanggalSelesai || item.tanggalMulai,
      judul: item.judul,
      penanggungJawab: item.penanggungJawab,
      deskripsi: item.deskripsi ?? '',
      status: item.status,
    });
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!form.judul.trim() || !form.penanggungJawab.trim() || !form.tanggalMulai) {
      onNotify('error', 'Mohon lengkapi judul, tanggal mulai, dan penanggung jawab.');
      return;
    }
    if (form.tanggalSelesai && form.tanggalSelesai < form.tanggalMulai) {
      onNotify('error', 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.');
      return;
    }
    setSaving(true);
    try {
      await saveProgramKurikulum(form, editingItem?.id);
      setModalOpen(false);
      onNotify(
        'success',
        editingItem
          ? 'Program kurikulum berhasil diperbarui.'
          : 'Program kurikulum baru berhasil ditambahkan.',
      );
      await loadData();
    } catch {
      onNotify('error', 'Gagal menyimpan program kurikulum.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await deleteProgramKurikulum(deleteTarget.id);
      setDeleteTarget(null);
      onNotify('success', 'Program kurikulum berhasil dihapus.');
      await loadData();
    } catch {
      onNotify('error', 'Gagal menghapus program kurikulum.');
    }
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#14532d]">
            Program Kurikulum
          </h2>
          <p className="text-sm text-[#526358] mt-1">
            Perencanaan kegiatan kurikulum harian, mingguan, bulanan, dan tahunan lengkap dengan tampilan kalender.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => openAddModal()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-sm font-semibold shadow-sm cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            Tambah Program
          </button>
        )}
      </div>

      {/* Period Tabs + View Toggle */}
      <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="inline-flex flex-wrap rounded-xl bg-[#f8faf5] border border-[#14532d]/15 p-1">
            {PERIODE_TABS.map((tab) => {
              const count = programs.filter((p) => p.periode === tab).length;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                    activeTab === tab
                      ? 'bg-[#14532d] text-white shadow-sm'
                      : 'text-[#526358] hover:text-[#14532d]'
                  }`}
                >
                  {tab} ({count})
                </button>
              );
            })}
          </div>

          {supportsCalendar && (
            <div className="inline-flex rounded-xl bg-[#f8faf5] border border-[#14532d]/15 p-1 self-start lg:self-auto">
              <button
                type="button"
                onClick={() => setViewMode('kalender')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  viewMode === 'kalender'
                    ? 'bg-[#16a34a] text-white shadow-sm'
                    : 'text-[#526358] hover:text-[#14532d]'
                }`}
              >
                <CalendarIcon className="w-3.5 h-3.5" />
                Kalender
              </button>
              <button
                type="button"
                onClick={() => setViewMode('daftar')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  viewMode === 'daftar'
                    ? 'bg-[#16a34a] text-white shadow-sm'
                    : 'text-[#526358] hover:text-[#14532d]'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                Daftar
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-[#647469] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari kegiatan atau penanggung jawab..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-[#14532d]/15 bg-[#f8faf5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-sm rounded-xl border border-[#14532d]/15 bg-[#f8faf5]"
          >
            <option value="semua">Semua Status</option>
            {STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-[#14532d]/10 p-10 text-center text-sm text-[#647469]">
          Memuat agenda program kurikulum...
        </div>
      ) : effectiveView === 'kalender' && activeTab === 'Bulanan' ? (
        /* Monthly Calendar View */
        <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#14532d]/10 bg-[#f8faf5]/70 flex items-center justify-between">
            <button
              type="button"
              onClick={prevMonth}
              className="p-2 rounded-lg border border-[#14532d]/15 bg-white hover:bg-[#dcfce7]/50 text-[#14532d] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <h3 className="font-display text-base font-bold text-[#14532d]">
              {MONTH_NAMES[calMonth]} {calYear}
            </h3>
            <button
              type="button"
              onClick={nextMonth}
              className="p-2 rounded-lg border border-[#14532d]/15 bg-white hover:bg-[#dcfce7]/50 text-[#14532d] cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <div className="overflow-x-auto">
            <div className="min-w-[700px]">
              <div className="grid grid-cols-7 bg-[#14532d] text-white text-xs font-semibold">
                {DAY_HEADERS.map((d) => (
                  <div key={d} className="py-2.5 text-center border-r border-white/10 last:border-r-0">
                    {d}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 border-l border-t border-[#14532d]/10">
                {monthCells.map((cell) => {
                  const isToday = cell.iso === today;
                  const events =
                    cell.day !== null
                      ? calendarPrograms.filter((p) => occursOnDate(p, cell.iso))
                      : [];
                  return (
                    <div
                      key={cell.iso}
                      className={`min-h-[104px] p-1.5 border-r border-b border-[#14532d]/10 ${
                        cell.day === null
                          ? 'bg-[#f8faf5]/80'
                          : isToday
                            ? 'bg-[#dcfce7]/35'
                            : 'bg-white'
                      }`}
                    >
                      {cell.day !== null && (
                        <>
                          <div className="flex items-center justify-between mb-1">
                            <span
                              className={`text-xs font-semibold tabular-nums px-1.5 py-0.5 rounded-md ${
                                isToday
                                  ? 'bg-[#14532d] text-white'
                                  : 'text-[#526358]'
                              }`}
                            >
                              {cell.day}
                            </span>
                            {canManage && (
                              <button
                                type="button"
                                onClick={() => openAddModal(cell.iso)}
                                title="Tambah kegiatan di tanggal ini"
                                className="p-0.5 rounded text-[#647469]/60 hover:text-[#16a34a] cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                          <div className="space-y-1">
                            {events.slice(0, 3).map((ev) => (
                              <button
                                key={ev.id}
                                type="button"
                                onClick={() => canManage && openEditModal(ev)}
                                className={`w-full text-left px-1.5 py-0.5 rounded border text-[10px] font-medium truncate ${STATUS_META[ev.status].chipBg} ${canManage ? 'cursor-pointer hover:opacity-80' : 'cursor-default'}`}
                                title={`${ev.judul} — ${ev.status} (${ev.penanggungJawab})`}
                              >
                                {ev.judul}
                              </button>
                            ))}
                            {events.length > 3 && (
                              <p className="text-[10px] text-[#647469] font-medium pl-1">
                                +{events.length - 3} lainnya
                              </p>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      ) : effectiveView === 'kalender' && activeTab === 'Tahunan' ? (
        /* Annual 12-Month Calendar Grid */
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm px-5 py-3 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setCalYear((y) => y - 1)}
              className="p-2 rounded-lg border border-[#14532d]/15 hover:bg-[#dcfce7]/50 text-[#14532d] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <h3 className="font-display text-base font-bold text-[#14532d] tabular-nums">
              Kalender Program Kurikulum Tahun {calYear}
            </h3>
            <button
              type="button"
              onClick={() => setCalYear((y) => y + 1)}
              className="p-2 rounded-lg border border-[#14532d]/15 hover:bg-[#dcfce7]/50 text-[#14532d] cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {MONTH_NAMES.map((mName, mIdx) => {
              const monthEvents = calendarPrograms.filter((p) =>
                occursInMonth(p, calYear, mIdx),
              );
              return (
                <div
                  key={mName}
                  className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm overflow-hidden flex flex-col"
                >
                  <div className="px-4 py-2.5 bg-[#14532d] text-white flex items-center justify-between">
                    <span className="font-display text-sm font-semibold">{mName}</span>
                    <span className="text-[11px] tabular-nums text-[#dcfce7]">
                      {monthEvents.length} kegiatan
                    </span>
                  </div>
                  <div className="p-3 space-y-2 flex-1 min-h-[120px]">
                    {monthEvents.length === 0 ? (
                      <p className="text-xs text-[#647469]/70 italic pt-2">
                        Belum ada agenda
                      </p>
                    ) : (
                      monthEvents.map((ev) => (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => canManage && openEditModal(ev)}
                          className={`w-full text-left rounded-lg border p-2 text-xs ${STATUS_META[ev.status].chipBg} ${canManage ? 'cursor-pointer hover:opacity-85' : 'cursor-default'}`}
                        >
                          <p className="font-semibold leading-snug line-clamp-2">
                            {ev.judul}
                          </p>
                          <p className="text-[10px] opacity-80 mt-0.5 tabular-nums">
                            {formatDateId(ev.tanggalMulai)} · {ev.status}
                          </p>
                        </button>
                      ))
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCalMonth(mIdx);
                      setActiveTab('Bulanan');
                      setViewMode('kalender');
                    }}
                    className="px-4 py-2 text-[11px] font-semibold text-[#15803d] bg-[#f8faf5] border-t border-[#14532d]/10 hover:bg-[#dcfce7]/50 text-left cursor-pointer"
                  >
                    Lihat kalender {mName} &rarr;
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* List / Table View */
        <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm overflow-hidden">
          {tabPrograms.length === 0 ? (
            <div className="p-10 text-center">
              <CalendarIcon className="w-9 h-9 text-[#16a34a]/50 mx-auto mb-2" />
              <p className="font-display text-sm font-semibold text-[#14532d]">
                Belum ada program {activeTab.toLowerCase()}
              </p>
              <p className="text-xs text-[#647469] mt-1">
                {canManage
                  ? 'Klik tombol "Tambah Program" untuk menambahkan agenda kegiatan.'
                  : 'Agenda kegiatan akan ditampilkan setelah ditambahkan oleh Kepala Sekolah/Waka Kurikulum.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm table-zebra">
                <thead>
                  <tr className="bg-[#14532d] text-white text-left text-xs uppercase tracking-wider">
                    <th className="py-3 px-4 whitespace-nowrap">Tanggal / Periode</th>
                    <th className="py-3 px-4 min-w-[200px]">Judul Kegiatan</th>
                    <th className="py-3 px-4 whitespace-nowrap">Penanggung Jawab</th>
                    <th className="py-3 px-4 min-w-[220px]">Deskripsi</th>
                    <th className="py-3 px-4 whitespace-nowrap">Status</th>
                    {canManage && (
                      <th className="py-3 px-4 text-right whitespace-nowrap">Aksi</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#14532d]/10">
                  {tabPrograms.map((item) => {
                    const meta = STATUS_META[item.status];
                    const StatusIcon = meta.Icon;
                    const rangeLabel =
                      item.tanggalSelesai && item.tanggalSelesai !== item.tanggalMulai
                        ? `${formatDateId(item.tanggalMulai)} – ${formatDateId(item.tanggalSelesai)}`
                        : formatDateId(item.tanggalMulai);
                    return (
                      <tr key={item.id} className="align-top">
                        <td className="py-3 px-4 whitespace-nowrap text-xs font-medium text-[#17281e] tabular-nums">
                          {rangeLabel}
                        </td>
                        <td className="py-3 px-4 font-semibold text-[#14532d] text-xs sm:text-sm">
                          {item.judul}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-xs text-[#526358]">
                          <span className="inline-flex items-center gap-1">
                            <User className="w-3.5 h-3.5 text-[#16a34a]" />
                            {item.penanggungJawab}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs text-[#526358] leading-relaxed">
                          {item.deskripsi || '-'}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-semibold ${meta.textClass}`}
                          >
                            <StatusIcon className="w-3.5 h-3.5" />
                            {item.status}
                          </span>
                        </td>
                        {canManage && (
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditModal(item)}
                                className="p-1.5 rounded-lg border border-[#14532d]/15 hover:bg-[#f8faf5] text-[#14532d] cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(item)}
                                className="p-1.5 rounded-lg border border-red-200 hover:bg-red-50 text-[#b91c1c] cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Create / Edit Program Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingItem ? 'Edit Program Kurikulum' : 'Tambah Program Kurikulum'}
        subtitle="Atur periode, tanggal pelaksanaan, penanggung jawab, dan status kegiatan."
      >
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#14532d] mb-1">
                Periode
              </label>
              <select
                value={form.periode}
                onChange={(e) =>
                  setForm((f) => ({ ...f, periode: e.target.value as ProgramPeriode }))
                }
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20 bg-white"
              >
                {PERIODE_TABS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#14532d] mb-1">
                Status
              </label>
              <select
                value={form.status}
                onChange={(e) =>
                  setForm((f) => ({ ...f, status: e.target.value as ProgramStatus }))
                }
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20 bg-white"
              >
                {STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#14532d] mb-1">
              Judul Kegiatan <span className="text-[#b91c1c]">*</span>
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={MAX_LEN.programJudul}
              value={form.judul}
              onChange={(e) => setForm((f) => ({ ...f, judul: e.target.value }))}
              placeholder="Contoh: Rapat Evaluasi Kurikulum Tengah Semester"
              className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#14532d] mb-1">
                Tanggal Mulai <span className="text-[#b91c1c]">*</span>
              </label>
              <input
                type="date"
                required
                value={form.tanggalMulai}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    tanggalMulai: e.target.value,
                    tanggalSelesai:
                      !f.tanggalSelesai || f.tanggalSelesai < e.target.value
                        ? e.target.value
                        : f.tanggalSelesai,
                  }))
                }
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#14532d] mb-1">
                Tanggal Selesai (Opsional)
              </label>
              <input
                type="date"
                value={form.tanggalSelesai}
                min={form.tanggalMulai}
                onChange={(e) =>
                  setForm((f) => ({ ...f, tanggalSelesai: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20 tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#14532d] mb-1">
              Penanggung Jawab <span className="text-[#b91c1c]">*</span>
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={MAX_LEN.programPj}
              list="pj-guru-list"
              value={form.penanggungJawab}
              onChange={(e) =>
                setForm((f) => ({ ...f, penanggungJawab: e.target.value }))
              }
              placeholder="Nama penanggung jawab"
              className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20"
            />
            <datalist id="pj-guru-list">
              {guruList.map((g) => (
                <option key={g.id} value={g.nama} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#14532d] mb-1">
              Deskripsi (Opsional)
            </label>
            <textarea
              rows={3}
              maxLength={MAX_LEN.programDeskripsi}
              value={form.deskripsi}
              onChange={(e) => setForm((f) => ({ ...f, deskripsi: e.target.value }))}
              placeholder="Rincian target, peserta, atau lokasi kegiatan..."
              className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20 resize-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-[#14532d]/15 text-sm text-[#526358] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-sm font-semibold cursor-pointer"
            >
              {saving ? 'Menyimpan...' : editingItem ? 'Simpan Perubahan' : 'Simpan Program'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirm */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Hapus Program Kurikulum?"
        subtitle="Program yang dihapus tidak lagi muncul di daftar maupun kalender."
      >
        <p className="text-sm text-[#526358] mb-5">
          Hapus kegiatan{' '}
          <strong className="text-[#14532d]">{deleteTarget?.judul}</strong>?
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setDeleteTarget(null)}
            className="px-4 py-2 rounded-xl border border-[#14532d]/15 text-sm text-[#526358] cursor-pointer"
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
