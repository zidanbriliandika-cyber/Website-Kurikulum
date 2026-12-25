import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  GraduationCap,
  Pencil,
  Plus,
  Printer,
  Trash2,
  Users,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import {
  deleteJadwalPelajaran,
  saveJadwalPelajaran,
} from '../../services/firestoreService';
import {
  MAX_LEN,
  type Guru,
  type HariKerja,
  type JadwalPelajaran,
  type Kelas,
  type MataPelajaran,
} from '../../types';
import { Modal } from '../Modal';

interface JadwalMingguanTabProps {
  jadwalList: JadwalPelajaran[];
  kelasList: Kelas[];
  mapelList: MataPelajaran[];
  guruList: Guru[];
  onReload: () => Promise<void>;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

const HARI_LIST: HariKerja[] = [
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
];

const DEFAULT_JAM_LIST = [1, 2, 3, 4, 5, 6, 7, 8];

type ViewMode = 'kelas' | 'guru';

export function JadwalMingguanTab({
  jadwalList,
  kelasList,
  mapelList,
  guruList,
  onReload,
  onNotify,
}: JadwalMingguanTabProps) {
  const { isAdmin } = useAuth();
  const canManage = isAdmin;

  const [viewMode, setViewMode] = useState<ViewMode>('kelas');
  const [selectedKelasId, setSelectedKelasId] = useState(kelasList[0]?.id ?? '');
  const [selectedGuruId, setSelectedGuruId] = useState(guruList[0]?.id ?? '');

  // Create / Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<JadwalPelajaran | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    hari: 'Senin' as HariKerja,
    jamKe: 1,
    waktuMulai: '07:00',
    waktuSelesai: '07:35',
    kelasId: kelasList[0]?.id ?? '',
    mapelId: mapelList[0]?.id ?? '',
    guruId: guruList[0]?.id ?? '',
    ruangan: '',
  });
  const [deleteTarget, setDeleteTarget] = useState<JadwalPelajaran | null>(null);

  // Determine jam rows dynamically (always at least 1..8, or higher if data exists)
  const jamList = useMemo(() => {
    const maxJam = jadwalList.reduce((acc, j) => Math.max(acc, j.jamKe), 8);
    const capped = Math.min(12, Math.max(8, maxJam));
    if (capped === 8) return DEFAULT_JAM_LIST;
    return Array.from({ length: capped }, (_, i) => i + 1);
  }, [jadwalList]);

  // Global Teacher Conflict Detection: (hari, jamKe, guruId) with > 1 entry
  const teacherConflicts = useMemo(() => {
    const groups = new Map<string, JadwalPelajaran[]>();
    jadwalList.forEach((j) => {
      const key = `${j.hari}|${j.jamKe}|${j.guruId}`;
      const arr = groups.get(key) ?? [];
      arr.push(j);
      groups.set(key, arr);
    });
    const conflictIds = new Set<string>();
    const details: Array<{
      key: string;
      hari: HariKerja;
      jamKe: number;
      guruNama: string;
      items: JadwalPelajaran[];
    }> = [];
    groups.forEach((items, key) => {
      if (items.length > 1) {
        items.forEach((it) => conflictIds.add(it.id));
        details.push({
          key,
          hari: items[0].hari,
          jamKe: items[0].jamKe,
          guruNama: items[0].guruNama,
          items,
        });
      }
    });
    return { conflictIds, details };
  }, [jadwalList]);

  // Ensure valid selection even after async master load
  const activeKelasId =
    kelasList.some((k) => k.id === selectedKelasId)
      ? selectedKelasId
      : kelasList[0]?.id ?? '';
  const activeGuruId =
    guruList.some((g) => g.id === selectedGuruId)
      ? selectedGuruId
      : guruList[0]?.id ?? '';

  const activeKelas = kelasList.find((k) => k.id === activeKelasId);
  const activeGuru = guruList.find((g) => g.id === activeGuruId);

  const cellMap = useMemo(() => {
    const map = new Map<string, JadwalPelajaran[]>();
    const filtered =
      viewMode === 'kelas'
        ? jadwalList.filter((j) => j.kelasId === activeKelasId)
        : jadwalList.filter((j) => j.guruId === activeGuruId);

    filtered.forEach((j) => {
      const key = `${j.hari}|${j.jamKe}`;
      const arr = map.get(key) ?? [];
      arr.push(j);
      map.set(key, arr);
    });
    return map;
  }, [activeGuruId, activeKelasId, jadwalList, viewMode]);

  // In-modal real-time conflict check
  const formTeacherConflicts = useMemo(() => {
    if (!form.guruId) return [];
    return jadwalList.filter(
      (j) =>
        j.id !== editingItem?.id &&
        j.hari === form.hari &&
        j.jamKe === Number(form.jamKe) &&
        j.guruId === form.guruId,
    );
  }, [editingItem?.id, form.guruId, form.hari, form.jamKe, jadwalList]);

  const formKelasConflicts = useMemo(() => {
    if (!form.kelasId) return [];
    return jadwalList.filter(
      (j) =>
        j.id !== editingItem?.id &&
        j.hari === form.hari &&
        j.jamKe === Number(form.jamKe) &&
        j.kelasId === form.kelasId,
    );
  }, [editingItem?.id, form.hari, form.jamKe, form.kelasId, jadwalList]);

  function openAddModal(hari?: HariKerja, jamKe?: number) {
    setEditingItem(null);
    setForm({
      hari: hari ?? 'Senin',
      jamKe: jamKe ?? 1,
      waktuMulai: '07:00',
      waktuSelesai: '07:35',
      kelasId: viewMode === 'kelas' && activeKelasId ? activeKelasId : kelasList[0]?.id ?? '',
      mapelId: mapelList[0]?.id ?? '',
      guruId: viewMode === 'guru' && activeGuruId ? activeGuruId : guruList[0]?.id ?? '',
      ruangan: viewMode === 'kelas' ? activeKelas?.ruangan ?? '' : '',
    });
    setModalOpen(true);
  }

  function openEditModal(item: JadwalPelajaran) {
    setEditingItem(item);
    setForm({
      hari: item.hari,
      jamKe: item.jamKe,
      waktuMulai: item.waktuMulai ?? '',
      waktuSelesai: item.waktuSelesai ?? '',
      kelasId: item.kelasId,
      mapelId: item.mapelId,
      guruId: item.guruId,
      ruangan: item.ruangan ?? '',
    });
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const kelas = kelasList.find((k) => k.id === form.kelasId);
    const mapel = mapelList.find((m) => m.id === form.mapelId);
    const guru = guruList.find((g) => g.id === form.guruId);
    if (!kelas || !mapel || !guru) {
      onNotify('error', 'Mohon lengkapi pilihan kelas, mata pelajaran, dan guru.');
      return;
    }
    if (formKelasConflicts.length > 0) {
      onNotify(
        'error',
        `Kelas ${kelas.nama} sudah terisi jadwal ${formKelasConflicts[0].mapelNama} pada ${form.hari} jam ke-${form.jamKe}.`,
      );
      return;
    }
    if (formTeacherConflicts.length > 0) {
      onNotify(
        'error',
        `Bentrok jadwal guru: ${guru.nama} sudah mengajar di ${formTeacherConflicts[0].kelasNama} pada ${form.hari} jam ke-${form.jamKe}.`,
      );
      return;
    }

    setSaving(true);
    try {
      await saveJadwalPelajaran(
        {
          hari: form.hari,
          jamKe: Number(form.jamKe),
          waktuMulai: form.waktuMulai,
          waktuSelesai: form.waktuSelesai,
          kelasId: kelas.id,
          kelasNama: kelas.nama,
          mapelId: mapel.id,
          mapelNama: mapel.nama,
          guruId: guru.id,
          guruNama: guru.nama,
          ruangan: form.ruangan || kelas.ruangan || '',
        },
        editingItem?.id,
      );
      setModalOpen(false);
      onNotify(
        'success',
        editingItem ? 'Slot jadwal berhasil diperbarui.' : 'Slot jadwal berhasil ditambahkan.',
      );
      await onReload();
    } catch {
      onNotify('error', 'Gagal menyimpan jadwal pelajaran.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await deleteJadwalPelajaran(deleteTarget.id);
      setDeleteTarget(null);
      onNotify('success', 'Slot jadwal berhasil dihapus.');
      await onReload();
    } catch {
      onNotify('error', 'Gagal menghapus slot jadwal.');
    }
  }

  const totalWeeklyHours = useMemo(() => {
    if (viewMode === 'kelas') {
      return jadwalList.filter((j) => j.kelasId === activeKelasId).length;
    }
    return jadwalList.filter((j) => j.guruId === activeGuruId).length;
  }, [activeGuruId, activeKelasId, jadwalList, viewMode]);

  return (
    <div className="space-y-5">
      {/* Conflict Warning Banner (Always explicit when conflicts exist) */}
      {teacherConflicts.details.length > 0 && (
        <div className="rounded-2xl border border-red-200 bg-red-50/90 p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-[#b91c1c] shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1">
            <p className="font-display text-sm font-bold text-[#991b1b]">
              Terdeteksi {teacherConflicts.details.length} Bentrok Jadwal Guru
            </p>
            <ul className="mt-1.5 space-y-1 text-xs text-[#7f1d1d]">
              {teacherConflicts.details.map((c) => (
                <li key={c.key}>
                  <span className="font-semibold">{c.guruNama}</span> bentrok pada{' '}
                  <span className="font-semibold">
                    {c.hari} jam ke-{c.jamKe}
                  </span>{' '}
                  di kelas {c.items.map((it) => `${it.kelasNama} (${it.mapelNama})`).join(' & ')}.
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Controls Bar */}
      <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-4 sm:p-5 no-print">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            {/* Mode Switch: Per Kelas vs Per Guru */}
            <div className="inline-flex rounded-xl bg-[#f8faf5] border border-[#14532d]/15 p-1">
              <button
                type="button"
                onClick={() => setViewMode('kelas')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  viewMode === 'kelas'
                    ? 'bg-[#14532d] text-white shadow-sm'
                    : 'text-[#526358] hover:text-[#14532d]'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                Per Kelas
              </button>
              <button
                type="button"
                onClick={() => setViewMode('guru')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  viewMode === 'guru'
                    ? 'bg-[#14532d] text-white shadow-sm'
                    : 'text-[#526358] hover:text-[#14532d]'
                }`}
              >
                <GraduationCap className="w-3.5 h-3.5" />
                Per Guru
              </button>
            </div>

            {viewMode === 'kelas' ? (
              <select
                value={activeKelasId}
                onChange={(e) => setSelectedKelasId(e.target.value)}
                className="px-3.5 py-2 text-sm font-medium rounded-xl border border-[#14532d]/15 bg-[#f8faf5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 min-w-[180px]"
              >
                {kelasList.length === 0 ? (
                  <option value="">Belum ada kelas</option>
                ) : (
                  kelasList.map((k) => (
                    <option key={k.id} value={k.id}>
                      Kelas {k.nama}
                    </option>
                  ))
                )}
              </select>
            ) : (
              <select
                value={activeGuruId}
                onChange={(e) => setSelectedGuruId(e.target.value)}
                className="px-3.5 py-2 text-sm font-medium rounded-xl border border-[#14532d]/15 bg-[#f8faf5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 min-w-[220px]"
              >
                {guruList.length === 0 ? (
                  <option value="">Belum ada guru</option>
                ) : (
                  guruList.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.nama}
                    </option>
                  ))
                )}
              </select>
            )}

            <span className="text-xs text-[#526358] tabular-nums">
              Total beban:{' '}
              <strong className="text-[#14532d]">{totalWeeklyHours} JP / minggu</strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#14532d]/15 bg-white hover:bg-[#f8faf5] text-sm font-semibold text-[#14532d] transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Cetak Jadwal
            </button>
            {canManage && (
              <button
                type="button"
                onClick={() => openAddModal()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Tambah Jadwal
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Weekly Timetable Grid (hari x jam ke-) */}
      <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#14532d]/10 bg-[#f8faf5]/70 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-[#16a34a]" />
            <h3 className="font-display text-sm font-bold text-[#14532d]">
              {viewMode === 'kelas'
                ? `Jadwal Mingguan Kelas ${activeKelas?.nama || '-'}`
                : `Jadwal Mengajar — ${activeGuru?.nama || '-'}`}
            </h3>
          </div>
          {!canManage && (
            <span className="text-[11px] text-[#647469]">
              Mode lihat saja (Admin/Kepala/Waka mengelola jadwal)
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-xs">
            <thead>
              <tr className="bg-[#14532d] text-white">
                <th className="py-3 px-3 text-center w-20 font-semibold uppercase tracking-wider border-r border-white/15">
                  Jam Ke
                </th>
                {HARI_LIST.map((hari) => (
                  <th
                    key={hari}
                    className="py-3 px-3 text-left font-semibold uppercase tracking-wider border-r border-white/10 last:border-r-0"
                  >
                    {hari}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {jamList.map((jamKe, rIdx) => (
                <tr
                  key={jamKe}
                  className={rIdx % 2 === 1 ? 'bg-[#f8faf5]/75' : 'bg-white'}
                >
                  <td className="py-3 px-2 text-center font-display font-bold text-[#14532d] tabular-nums border-t border-r border-[#14532d]/10 align-top">
                    <span className="text-sm">{jamKe}</span>
                  </td>
                  {HARI_LIST.map((hari) => {
                    const cellItems = cellMap.get(`${hari}|${jamKe}`) ?? [];
                    return (
                      <td
                        key={`${hari}-${jamKe}`}
                        className="p-2 border-t border-r border-[#14532d]/10 last:border-r-0 align-top min-w-[130px]"
                      >
                        {cellItems.length > 0 ? (
                          <div className="space-y-1.5">
                            {cellItems.map((item) => {
                              const isConflict = teacherConflicts.conflictIds.has(item.id);
                              return (
                                <div
                                  key={item.id}
                                  className={`rounded-xl border p-2.5 transition-colors group ${
                                    isConflict
                                      ? 'bg-red-50 border-[#dc2626] text-[#7f1d1d]'
                                      : 'bg-[#dcfce7]/45 border-[#16a34a]/25 text-[#17281e]'
                                  }`}
                                >
                                  <div className="flex items-start justify-between gap-1">
                                    <p className="font-semibold leading-snug text-[#14532d]">
                                      {item.mapelNama}
                                    </p>
                                    {canManage && (
                                      <div className="flex items-center gap-0.5 shrink-0 opacity-70 group-hover:opacity-100 no-print">
                                        <button
                                          type="button"
                                          onClick={() => openEditModal(item)}
                                          title="Edit slot"
                                          className="p-1 rounded hover:bg-white/80 text-[#14532d] cursor-pointer"
                                        >
                                          <Pencil className="w-3 h-3" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setDeleteTarget(item)}
                                          title="Hapus slot"
                                          className="p-1 rounded hover:bg-red-100 text-[#b91c1c] cursor-pointer"
                                        >
                                          <Trash2 className="w-3 h-3" />
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                  <p className="text-[11px] text-[#526358] mt-0.5 leading-snug">
                                    {viewMode === 'kelas'
                                      ? item.guruNama
                                      : `Kelas ${item.kelasNama}`}
                                  </p>
                                  {(item.waktuMulai || item.waktuSelesai) && (
                                    <p className="text-[10px] text-[#647469] tabular-nums mt-1">
                                      {item.waktuMulai || '--:--'} - {item.waktuSelesai || '--:--'}
                                    </p>
                                  )}
                                  {isConflict && (
                                    <p className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-[#b91c1c]">
                                      <AlertTriangle className="w-3 h-3" />
                                      Bentrok Guru
                                    </p>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        ) : canManage ? (
                          <button
                            type="button"
                            onClick={() => openAddModal(hari, jamKe)}
                            className="w-full h-full min-h-[60px] rounded-xl border border-dashed border-transparent hover:border-[#16a34a]/40 hover:bg-[#dcfce7]/25 text-[#647469]/0 hover:text-[#15803d] flex items-center justify-center transition-all cursor-pointer no-print"
                            title={`Tambah jadwal ${hari} jam ke-${jamKe}`}
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        ) : (
                          <div className="min-h-[48px]" />
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Schedule Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingItem ? 'Edit Jadwal Pelajaran' : 'Tambah Jadwal Pelajaran'}
        subtitle="Sistem akan mendeteksi otomatis jika guru atau kelas bentrok pada jam yang sama."
      >
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-xs font-semibold text-[#14532d] mb-1">
                Hari <span className="text-[#b91c1c]">*</span>
              </label>
              <select
                required
                value={form.hari}
                onChange={(e) =>
                  setForm((f) => ({ ...f, hari: e.target.value as HariKerja }))
                }
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20 bg-white"
              >
                {HARI_LIST.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#14532d] mb-1">
                Jam Ke- <span className="text-[#b91c1c]">*</span>
              </label>
              <select
                required
                value={form.jamKe}
                onChange={(e) =>
                  setForm((f) => ({ ...f, jamKe: Number(e.target.value) }))
                }
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20 bg-white tabular-nums"
              >
                {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    Jam {n}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#14532d] mb-1">
                Mulai
              </label>
              <input
                type="time"
                value={form.waktuMulai}
                onChange={(e) => setForm((f) => ({ ...f, waktuMulai: e.target.value }))}
                className="w-full px-2.5 py-2 text-sm rounded-xl border border-[#14532d]/20 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#14532d] mb-1">
                Selesai
              </label>
              <input
                type="time"
                value={form.waktuSelesai}
                onChange={(e) => setForm((f) => ({ ...f, waktuSelesai: e.target.value }))}
                className="w-full px-2.5 py-2 text-sm rounded-xl border border-[#14532d]/20 tabular-nums"
              />
            </div>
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
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20 bg-white"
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
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20 bg-white"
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#14532d] mb-1">
                Guru Pengampu <span className="text-[#b91c1c]">*</span>
              </label>
              <select
                required
                value={form.guruId}
                onChange={(e) => setForm((f) => ({ ...f, guruId: e.target.value }))}
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20 bg-white"
              >
                <option value="">Pilih Guru</option>
                {guruList.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.nama}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#14532d] mb-1">
                Ruangan (Opsional)
              </label>
              <input
                type="text"
                maxLength={MAX_LEN.ruangan}
                value={form.ruangan}
                onChange={(e) => setForm((f) => ({ ...f, ruangan: e.target.value }))}
                placeholder="Contoh: Gedung A - Lt. 1"
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20"
              />
            </div>
          </div>

          {/* Live Conflict Alerts */}
          {(formTeacherConflicts.length > 0 || formKelasConflicts.length > 0) && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 space-y-1 text-xs text-[#991b1b]">
              {formKelasConflicts.map((c) => (
                <p key={c.id} className="flex items-start gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#b91c1c]" />
                  <span>
                    Kelas <strong>{c.kelasNama}</strong> sudah terisi{' '}
                    <strong>{c.mapelNama}</strong> ({c.guruNama}) pada {c.hari} jam ke-{c.jamKe}.
                  </span>
                </p>
              ))}
              {formTeacherConflicts.map((c) => (
                <p key={c.id} className="flex items-start gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#b91c1c]" />
                  <span>
                    <strong>Bentrok guru:</strong> {c.guruNama} sudah mengajar di kelas{' '}
                    <strong>{c.kelasNama}</strong> ({c.mapelNama}) pada {c.hari} jam ke-{c.jamKe}.
                  </span>
                </p>
              ))}
            </div>
          )}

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
              disabled={saving || formTeacherConflicts.length > 0 || formKelasConflicts.length > 0}
              className="px-5 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
            >
              {saving ? 'Menyimpan...' : editingItem ? 'Simpan Perubahan' : 'Simpan Jadwal'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirm Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Hapus Slot Jadwal?"
        subtitle="Jadwal yang dihapus tidak lagi tampil pada tabel mingguan."
      >
        <p className="text-sm text-[#526358] mb-5">
          Hapus jadwal{' '}
          <strong className="text-[#14532d]">
            {deleteTarget?.mapelNama} ({deleteTarget?.kelasNama})
          </strong>{' '}
          pada {deleteTarget?.hari} jam ke-{deleteTarget?.jamKe}?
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
