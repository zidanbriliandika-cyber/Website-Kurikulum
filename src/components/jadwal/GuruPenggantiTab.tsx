import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Download,
  History,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { downloadCsv } from '../../lib/exportCsv';
import {
  deleteGuruPengganti,
  saveGuruPengganti,
} from '../../services/firestoreService';
import {
  MAX_LEN,
  type Guru,
  type GuruPengganti,
  type HariKerja,
  type JadwalPelajaran,
} from '../../types';
import { Modal } from '../Modal';

interface GuruPenggantiTabProps {
  jadwalList: JadwalPelajaran[];
  penggantiList: GuruPengganti[];
  guruList: Guru[];
  onReload: () => Promise<void>;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

const JS_DAY_TO_HARI: Record<number, HariKerja | null> = {
  0: null, // Minggu
  1: 'Senin',
  2: 'Selasa',
  3: 'Rabu',
  4: 'Kamis',
  5: 'Jumat',
  6: 'Sabtu',
};

const ALASAN_PRESETS = ['Sakit', 'Izin', 'Dinas Luar', 'Keperluan Keluarga', 'Cuti'];

function getHariFromDate(dateStr: string): HariKerja | null {
  if (!dateStr) return null;
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  return JS_DAY_TO_HARI[d.getDay()] ?? null;
}

function formatDateId(dateStr: string): string {
  if (!dateStr) return '-';
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('id-ID', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function GuruPenggantiTab({
  jadwalList,
  penggantiList,
  guruList,
  onReload,
  onNotify,
}: GuruPenggantiTabProps) {
  const { isAdmin } = useAuth();
  const canManage = isAdmin;
  const today = new Date().toISOString().slice(0, 10);

  // Filters for history
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMonth, setFilterMonth] = useState('semua');

  // Form modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<GuruPengganti | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    tanggal: today,
    jadwalId: '',
    guruBerhalanganId: '',
    alasan: 'Sakit',
    guruPenggantiId: '',
    catatan: '',
  });
  const [deleteTarget, setDeleteTarget] = useState<GuruPengganti | null>(null);

  const selectedHari = getHariFromDate(form.tanggal);

  // Schedule slots available on the selected date's day
  const jadwalForSelectedDate = useMemo(() => {
    if (!selectedHari) return [];
    return jadwalList
      .filter((j) => j.hari === selectedHari)
      .sort((a, b) => {
        if (a.jamKe !== b.jamKe) return a.jamKe - b.jamKe;
        return a.kelasNama.localeCompare(b.kelasNama, 'id');
      });
  }, [jadwalList, selectedHari]);

  const selectedJadwal = useMemo(
    () => jadwalList.find((j) => j.id === form.jadwalId) ?? null,
    [form.jadwalId, jadwalList],
  );

  // Busy teachers on selectedHari + selectedJadwal.jamKe (to avoid double-booking substitute!)
  const busyTeacherMap = useMemo(() => {
    const map = new Map<string, string>();
    if (!selectedHari || !selectedJadwal) return map;
    jadwalList.forEach((j) => {
      if (j.hari === selectedHari && j.jamKe === selectedJadwal.jamKe && j.id !== selectedJadwal.id) {
        map.set(j.guruId, `${j.kelasNama} (${j.mapelNama})`);
      }
    });
    return map;
  }, [jadwalList, selectedHari, selectedJadwal]);

  const monthOptions = useMemo(() => {
    const set = new Set<string>();
    penggantiList.forEach((p) => {
      if (p.tanggal && p.tanggal.length >= 7) set.add(p.tanggal.slice(0, 7));
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [penggantiList]);

  const filteredHistory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return penggantiList.filter((p) => {
      if (filterMonth !== 'semua' && !p.tanggal.startsWith(filterMonth)) return false;
      if (q) {
        const hay = `${p.kelasNama} ${p.mapelNama} ${p.guruBerhalanganNama} ${p.guruPenggantiNama} ${p.alasan} ${p.catatan ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [filterMonth, penggantiList, searchQuery]);

  // Recap counts per guru (both sebagai pengganti and berhalangan)
  const recapPerGuru = useMemo(() => {
    const map = new Map<
      string,
      { guruId: string; guruNama: string; sebagaiPengganti: number; berhalangan: number }
    >();
    guruList.forEach((g) => {
      map.set(g.id, {
        guruId: g.id,
        guruNama: g.nama,
        sebagaiPengganti: 0,
        berhalangan: 0,
      });
    });

    filteredHistory.forEach((p) => {
      const subEntry = map.get(p.guruPenggantiId) ?? {
        guruId: p.guruPenggantiId,
        guruNama: p.guruPenggantiNama,
        sebagaiPengganti: 0,
        berhalangan: 0,
      };
      subEntry.sebagaiPengganti += 1;
      map.set(p.guruPenggantiId, subEntry);

      const absEntry = map.get(p.guruBerhalanganId) ?? {
        guruId: p.guruBerhalanganId,
        guruNama: p.guruBerhalanganNama,
        sebagaiPengganti: 0,
        berhalangan: 0,
      };
      absEntry.berhalangan += 1;
      map.set(p.guruBerhalanganId, absEntry);
    });

    return Array.from(map.values())
      .filter((r) => r.sebagaiPengganti > 0 || r.berhalangan > 0)
      .sort((a, b) => {
        if (b.sebagaiPengganti !== a.sebagaiPengganti) {
          return b.sebagaiPengganti - a.sebagaiPengganti;
        }
        if (b.berhalangan !== a.berhalangan) return b.berhalangan - a.berhalangan;
        return a.guruNama.localeCompare(b.guruNama, 'id');
      });
  }, [filteredHistory, guruList]);

  function openAddModal() {
    setEditingItem(null);
    const hari = getHariFromDate(today);
    const firstSlot = hari ? jadwalList.find((j) => j.hari === hari) : undefined;
    setForm({
      tanggal: today,
      jadwalId: firstSlot?.id ?? '',
      guruBerhalanganId: firstSlot?.guruId ?? '',
      alasan: 'Sakit',
      guruPenggantiId: '',
      catatan: '',
    });
    setModalOpen(true);
  }

  function openEditModal(item: GuruPengganti) {
    setEditingItem(item);
    setForm({
      tanggal: item.tanggal,
      jadwalId: item.jadwalId,
      guruBerhalanganId: item.guruBerhalanganId,
      alasan: item.alasan,
      guruPenggantiId: item.guruPenggantiId,
      catatan: item.catatan ?? '',
    });
    setModalOpen(true);
  }

  function handleDateChange(newDate: string) {
    const hari = getHariFromDate(newDate);
    const firstSlot = hari ? jadwalList.find((j) => j.hari === hari) : undefined;
    setForm((f) => ({
      ...f,
      tanggal: newDate,
      jadwalId: firstSlot?.id ?? '',
      guruBerhalanganId: firstSlot?.guruId ?? '',
    }));
  }

  function handleJadwalChange(jadwalId: string) {
    const slot = jadwalList.find((j) => j.id === jadwalId);
    setForm((f) => ({
      ...f,
      jadwalId,
      guruBerhalanganId: slot?.guruId ?? f.guruBerhalanganId,
      guruPenggantiId: f.guruPenggantiId === slot?.guruId ? '' : f.guruPenggantiId,
    }));
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedHari) {
      onNotify('error', 'Tanggal yang dipilih adalah hari Minggu (tidak ada jadwal belajar).');
      return;
    }
    if (!selectedJadwal) {
      onNotify('error', 'Pilih jadwal pelajaran yang kosong terlebih dahulu.');
      return;
    }
    const guruBerhalangan = guruList.find((g) => g.id === form.guruBerhalanganId);
    const guruPengganti = guruList.find((g) => g.id === form.guruPenggantiId);
    if (!guruBerhalangan || !guruPengganti) {
      onNotify('error', 'Pilih guru yang berhalangan dan guru pengganti.');
      return;
    }
    if (guruBerhalangan.id === guruPengganti.id) {
      onNotify('error', 'Guru pengganti tidak boleh sama dengan guru yang berhalangan.');
      return;
    }
    if (!form.alasan.trim()) {
      onNotify('error', 'Isi alasan ketidakhadiran guru.');
      return;
    }

    setSaving(true);
    try {
      await saveGuruPengganti(
        {
          tanggal: form.tanggal,
          hari: selectedHari,
          jadwalId: selectedJadwal.id,
          jamKe: selectedJadwal.jamKe,
          kelasId: selectedJadwal.kelasId,
          kelasNama: selectedJadwal.kelasNama,
          mapelId: selectedJadwal.mapelId,
          mapelNama: selectedJadwal.mapelNama,
          guruBerhalanganId: guruBerhalangan.id,
          guruBerhalanganNama: guruBerhalangan.nama,
          alasan: form.alasan,
          guruPenggantiId: guruPengganti.id,
          guruPenggantiNama: guruPengganti.nama,
          catatan: form.catatan,
        },
        editingItem?.id,
      );
      setModalOpen(false);
      onNotify(
        'success',
        editingItem
          ? 'Data guru pengganti berhasil diperbarui.'
          : 'Penugasan guru pengganti berhasil disimpan.',
      );
      await onReload();
    } catch {
      onNotify('error', 'Gagal menyimpan penugasan guru pengganti.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await deleteGuruPengganti(deleteTarget.id);
      setDeleteTarget(null);
      onNotify('success', 'Riwayat guru pengganti berhasil dihapus.');
      await onReload();
    } catch {
      onNotify('error', 'Gagal menghapus riwayat guru pengganti.');
    }
  }

  function handleExportCsv() {
    if (filteredHistory.length === 0) {
      onNotify('error', 'Tidak ada riwayat guru pengganti untuk diekspor.');
      return;
    }
    const headers = [
      'No',
      'Tanggal',
      'Hari',
      'Jam Ke',
      'Kelas',
      'Mata Pelajaran',
      'Guru Berhalangan',
      'Alasan',
      'Guru Pengganti',
      'Catatan',
    ];
    const rows = filteredHistory.map((p, idx) => [
      idx + 1,
      p.tanggal,
      p.hari,
      p.jamKe,
      p.kelasNama,
      p.mapelNama,
      p.guruBerhalanganNama,
      p.alasan,
      p.guruPenggantiNama,
      p.catatan || '-',
    ]);
    downloadCsv('riwayat_guru_pengganti.csv', headers, rows);
  }

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-[#647469] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari kelas, mapel, guru, atau alasan..."
                className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-[#14532d]/15 bg-[#f8faf5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
              />
            </div>
            <select
              value={filterMonth}
              onChange={(e) => setFilterMonth(e.target.value)}
              className="px-3 py-2 text-sm rounded-xl border border-[#14532d]/15 bg-[#f8faf5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
            >
              <option value="semua">Semua Bulan</option>
              {monthOptions.map((ym) => (
                <option key={ym} value={ym}>
                  {new Date(`${ym}-01T00:00:00`).toLocaleDateString('id-ID', {
                    month: 'long',
                    year: 'numeric',
                  })}
                </option>
              ))}
            </select>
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
            {canManage && (
              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Catat Guru Pengganti
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Recap per Guru + History Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Recap Table */}
        <div className="xl:col-span-4 bg-white rounded-2xl border border-[#14532d]/10 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#14532d]/10 bg-[#f8faf5]/70 flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#16a34a]" />
            <h3 className="font-display text-sm font-bold text-[#14532d]">
              Rekap Penggantian per Guru
            </h3>
          </div>
          {recapPerGuru.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#647469]">
              Belum ada data penggantian pada periode yang dipilih.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs table-zebra">
                <thead>
                  <tr className="bg-[#14532d] text-white text-left uppercase tracking-wider">
                    <th className="py-2.5 px-4">Guru</th>
                    <th className="py-2.5 px-3 text-center whitespace-nowrap">Menggantikan</th>
                    <th className="py-2.5 px-3 text-center whitespace-nowrap">Berhalangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#14532d]/10">
                  {recapPerGuru.map((r) => (
                    <tr key={r.guruId}>
                      <td className="py-2.5 px-4 font-medium text-[#17281e]">
                        {r.guruNama}
                      </td>
                      <td className="py-2.5 px-3 text-center tabular-nums font-bold text-[#15803d]">
                        {r.sebagaiPengganti}x
                      </td>
                      <td className="py-2.5 px-3 text-center tabular-nums font-semibold text-[#a16207]">
                        {r.berhalangan}x
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* History Table */}
        <div className="xl:col-span-8 bg-white rounded-2xl border border-[#14532d]/10 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#14532d]/10 bg-[#f8faf5]/70 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-[#16a34a]" />
              <h3 className="font-display text-sm font-bold text-[#14532d]">
                Riwayat Guru Pengganti ({filteredHistory.length})
              </h3>
            </div>
          </div>

          {filteredHistory.length === 0 ? (
            <div className="p-10 text-center">
              <UserCheck className="w-9 h-9 text-[#16a34a]/50 mx-auto mb-2" />
              <p className="font-display text-sm font-semibold text-[#14532d]">
                Belum ada riwayat guru pengganti
              </p>
              <p className="text-xs text-[#647469] mt-1">
                Catat jadwal kosong dan guru pengganti ketika ada guru yang berhalangan mengajar.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm table-zebra">
                <thead>
                  <tr className="bg-[#14532d] text-white text-left text-xs uppercase tracking-wider">
                    <th className="py-3 px-4 whitespace-nowrap">Tanggal &amp; Jam</th>
                    <th className="py-3 px-4">Kelas / Mapel</th>
                    <th className="py-3 px-4">Guru Berhalangan &amp; Alasan</th>
                    <th className="py-3 px-4">Guru Pengganti</th>
                    {canManage && (
                      <th className="py-3 px-4 text-right whitespace-nowrap">Aksi</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#14532d]/10">
                  {filteredHistory.map((item) => (
                    <tr key={item.id} className="align-top">
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <p className="font-semibold text-[#17281e] text-xs tabular-nums">
                          {formatDateId(item.tanggal)}
                        </p>
                        <p className="text-[11px] text-[#526358] tabular-nums mt-0.5">
                          {item.hari} &middot; Jam ke-{item.jamKe}
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-[#14532d] text-xs">
                          Kelas {item.kelasNama}
                        </p>
                        <p className="text-xs text-[#526358] mt-0.5">{item.mapelNama}</p>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-medium text-[#17281e] text-xs">
                          {item.guruBerhalanganNama}
                        </p>
                        <p className="text-[11px] text-[#a16207] mt-0.5">
                          Alasan: {item.alasan}
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-[#15803d] text-xs inline-flex items-center gap-1">
                          <UserCheck className="w-3.5 h-3.5 shrink-0" />
                          {item.guruPenggantiNama}
                        </p>
                        {item.catatan && (
                          <p className="text-[11px] text-[#647469] mt-0.5">
                            {item.catatan}
                          </p>
                        )}
                      </td>
                      {canManage && (
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(item)}
                              title="Edit penggantian"
                              className="p-1.5 rounded-lg border border-[#14532d]/15 bg-white hover:bg-[#f8faf5] text-[#14532d] cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(item)}
                              title="Hapus penggantian"
                              className="p-1.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-[#b91c1c] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Add / Edit Substitute Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingItem ? 'Edit Penugasan Guru Pengganti' : 'Catat Guru Pengganti'}
        subtitle="Pilih tanggal untuk melihat jadwal pelajaran pada hari tersebut, lalu tentukan guru pengganti."
      >
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#14532d] mb-1">
                Tanggal <span className="text-[#b91c1c]">*</span>
              </label>
              <input
                type="date"
                required
                value={form.tanggal}
                onChange={(e) => handleDateChange(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20 tabular-nums"
              />
              <p className="text-[11px] text-[#526358] mt-1">
                Hari: <strong>{selectedHari ?? 'Minggu (Libur)'}</strong>
              </p>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#14532d] mb-1">
                Jadwal yang Kosong <span className="text-[#b91c1c]">*</span>
              </label>
              <select
                required
                value={form.jadwalId}
                onChange={(e) => handleJadwalChange(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20 bg-white"
              >
                <option value="">
                  {jadwalForSelectedDate.length === 0
                    ? 'Tidak ada jadwal pada hari ini'
                    : 'Pilih jadwal kosong...'}
                </option>
                {jadwalForSelectedDate.map((j) => (
                  <option key={j.id} value={j.id}>
                    Jam {j.jamKe} · Kelas {j.kelasNama} · {j.mapelNama} ({j.guruNama})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {!selectedHari && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-[#a16207] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              Hari Minggu tidak memiliki jadwal belajar aktif. Silakan pilih tanggal Senin–Sabtu.
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#14532d] mb-1">
                Guru Berhalangan <span className="text-[#b91c1c]">*</span>
              </label>
              <select
                required
                value={form.guruBerhalanganId}
                onChange={(e) =>
                  setForm((f) => ({ ...f, guruBerhalanganId: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20 bg-white"
              >
                <option value="">Pilih Guru Berhalangan</option>
                {guruList.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.nama}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#14532d] mb-1">
                Guru Pengganti <span className="text-[#b91c1c]">*</span>
              </label>
              <select
                required
                value={form.guruPenggantiId}
                onChange={(e) =>
                  setForm((f) => ({ ...f, guruPenggantiId: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20 bg-white"
              >
                <option value="">Pilih Guru Pengganti</option>
                {guruList
                  .filter((g) => g.id !== form.guruBerhalanganId)
                  .map((g) => {
                    const busyInfo = busyTeacherMap.get(g.id);
                    return (
                      <option key={g.id} value={g.id}>
                        {g.nama}
                        {busyInfo ? ` — Bentrok: ${busyInfo}` : ' (Tersedia)'}
                      </option>
                    );
                  })}
              </select>
              {form.guruPenggantiId && busyTeacherMap.has(form.guruPenggantiId) && (
                <p className="text-[11px] text-[#b91c1c] mt-1 flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  Perhatian: guru ini memiliki jadwal di {busyTeacherMap.get(form.guruPenggantiId)} pada jam yang sama.
                </p>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#14532d] mb-1">
              Alasan Berhalangan <span className="text-[#b91c1c]">*</span>
            </label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {ALASAN_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, alasan: preset }))}
                  className={`px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                    form.alasan === preset
                      ? 'bg-[#dcfce7] border-[#16a34a] text-[#14532d]'
                      : 'bg-white border-[#14532d]/15 text-[#526358] hover:bg-[#f8faf5]'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <input
              type="text"
              required
              minLength={2}
              maxLength={MAX_LEN.penggantiAlasan}
              value={form.alasan}
              onChange={(e) => setForm((f) => ({ ...f, alasan: e.target.value }))}
              placeholder="Tuliskan alasan ketidakhadiran guru..."
              className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#14532d] mb-1">
              Catatan / Titipan Tugas (Opsional)
            </label>
            <textarea
              rows={2}
              maxLength={MAX_LEN.penggantiCatatan}
              value={form.catatan}
              onChange={(e) => setForm((f) => ({ ...f, catatan: e.target.value }))}
              placeholder="Contoh: Lanjutkan latihan halaman 24-25..."
              className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20 resize-none"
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
              disabled={saving || !selectedHari || !selectedJadwal}
              className="px-5 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
            >
              {saving ? 'Menyimpan...' : editingItem ? 'Simpan Perubahan' : 'Simpan Pengganti'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirm Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Hapus Riwayat Guru Pengganti?"
        subtitle="Data penggantian ini akan dihapus dari riwayat dan rekap."
      >
        <p className="text-sm text-[#526358] mb-5">
          Hapus catatan penggantian{' '}
          <strong className="text-[#14532d]">
            {deleteTarget?.guruPenggantiNama}
          </strong>{' '}
          untuk kelas {deleteTarget?.kelasNama} pada{' '}
          {deleteTarget ? formatDateId(deleteTarget.tanggal) : ''}?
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
