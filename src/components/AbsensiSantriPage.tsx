import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCheck,
  ClipboardList,
  Download,
  Save,
  Search,
  Users,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { downloadCsv } from '../lib/exportCsv';
import {
  fetchAbsensiBySession,
  fetchAbsensiForRecap,
  fetchKelas,
  fetchMataPelajaran,
  saveAbsensiBatch,
} from '../services/firestoreService';
import { fetchSantriScoped } from '../services/peopleService';
import {
  MAX_LEN,
  type AbsensiSantri,
  type AttendanceStatus,
  type Kelas,
  type MataPelajaran,
  type Santri,
} from '../types';

interface AbsensiSantriPageProps {
  onNotify: (type: 'success' | 'error', text: string) => void;
}

type MainTab = 'input' | 'rekap';
type RecapMode = 'santri' | 'kelas' | 'bulan';

const STATUS_OPTIONS: Array<{
  code: AttendanceStatus;
  label: string;
  activeClass: string;
  idleClass: string;
}> = [
  {
    code: 'H',
    label: 'Hadir',
    activeClass: 'bg-[#16a34a] text-white border-[#16a34a] shadow-sm',
    idleClass: 'bg-white text-[#15803d] border-[#16a34a]/30 hover:bg-[#dcfce7]',
  },
  {
    code: 'I',
    label: 'Izin',
    activeClass: 'bg-[#eab308] text-[#17281e] border-[#ca8a04] shadow-sm',
    idleClass: 'bg-white text-[#a16207] border-[#eab308]/40 hover:bg-[#fef9c3]',
  },
  {
    code: 'S',
    label: 'Sakit',
    activeClass: 'bg-[#2563eb] text-white border-[#2563eb] shadow-sm',
    idleClass: 'bg-white text-[#1d4ed8] border-[#2563eb]/35 hover:bg-blue-50',
  },
  {
    code: 'A',
    label: 'Alpa',
    activeClass: 'bg-[#dc2626] text-white border-[#dc2626] shadow-sm',
    idleClass: 'bg-white text-[#b91c1c] border-[#dc2626]/35 hover:bg-red-50',
  },
];

function formatPercent(hadir: number, total: number): string {
  if (total === 0) return '0,0%';
  return `${((hadir / total) * 100).toFixed(1).replace('.', ',')}%`;
}

function formatMonthLabel(ym: string): string {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return ym || '-';
  const d = new Date(`${ym}-01T00:00:00`);
  if (Number.isNaN(d.getTime())) return ym;
  return d.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
}

export function AbsensiSantriPage({ onNotify }: AbsensiSantriPageProps) {
  const { profile, user, isAdmin, isKepalaSekolah, isGuru } = useAuth();
  const isLeaderOrAdmin = isAdmin || isKepalaSekolah;
  const canWrite = isAdmin || isGuru;
  const today = new Date().toISOString().slice(0, 10);
  const currentMonth = today.slice(0, 7);

  const [mainTab, setMainTab] = useState<MainTab>('input');
  const [recapMode, setRecapMode] = useState<RecapMode>('santri');

  // Master data
  const [loadingMaster, setLoadingMaster] = useState(true);
  const [kelasList, setKelasList] = useState<Kelas[]>([]);
  const [mapelList, setMapelList] = useState<MataPelajaran[]>([]);
  const [santriList, setSantriList] = useState<Santri[]>([]);

  // Input attendance state
  const [selectedKelasId, setSelectedKelasId] = useState('');
  const [selectedMapelId, setSelectedMapelId] = useState('');
  const [selectedDate, setSelectedDate] = useState(today);
  const [loadingSession, setLoadingSession] = useState(false);
  const [existingRecords, setExistingRecords] = useState<AbsensiSantri[]>([]);
  const [draftStatus, setDraftStatus] = useState<Record<string, AttendanceStatus>>({});
  const [draftCatatan, setDraftCatatan] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  // Recap state
  const [recapMonth, setRecapMonth] = useState(currentMonth);
  const [recapKelasId, setRecapKelasId] = useState('semua');
  const [recapSearch, setRecapSearch] = useState('');
  const [loadingRecap, setLoadingRecap] = useState(false);
  const [recapRecords, setRecapRecords] = useState<AbsensiSantri[]>([]);

  const loadMaster = useCallback(async () => {
    setLoadingMaster(true);
    try {
      const [k, m, s] = await Promise.all([
        fetchKelas(),
        fetchMataPelajaran(),
        fetchSantriScoped({
          isLeaderOrAdmin,
          assignedKelasIds: profile?.assignedKelasIds,
        }),
      ]);
      setKelasList(k);
      setMapelList(m);
      setSantriList(s.filter((x) => x.status === 'aktif'));
      if (k.length > 0) setSelectedKelasId((prev) => prev || k[0].id);
      if (m.length > 0) setSelectedMapelId((prev) => prev || m[0].id);
    } catch {
      onNotify('error', 'Gagal memuat Data Master untuk absensi.');
    } finally {
      setLoadingMaster(false);
    }
  }, [isLeaderOrAdmin, onNotify, profile?.assignedKelasIds]);

  useEffect(() => {
    void loadMaster();
  }, [loadMaster]);

  const classSantri = useMemo(() => {
    return santriList
      .filter((s) => s.kelasId === selectedKelasId)
      .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
  }, [santriList, selectedKelasId]);

  const loadSession = useCallback(async () => {
    if (!selectedKelasId || !selectedMapelId || !selectedDate) {
      setExistingRecords([]);
      setDraftStatus({});
      setDraftCatatan({});
      return;
    }
    setLoadingSession(true);
    try {
      const records = await fetchAbsensiBySession({
        tanggal: selectedDate,
        kelasId: selectedKelasId,
        mapelId: selectedMapelId,
      });
      setExistingRecords(records);
      const statusMap: Record<string, AttendanceStatus> = {};
      const catatanMap: Record<string, string> = {};
      for (const r of records) {
        statusMap[r.santriId] = r.status;
        catatanMap[r.santriId] = r.catatan || '';
      }
      setDraftStatus(statusMap);
      setDraftCatatan(catatanMap);
    } catch {
      onNotify('error', 'Gagal memuat data absensi sesi terpilih.');
    } finally {
      setLoadingSession(false);
    }
  }, [selectedKelasId, selectedMapelId, selectedDate, onNotify]);

  useEffect(() => {
    if (mainTab === 'input' && !loadingMaster) {
      void loadSession();
    }
  }, [mainTab, loadingMaster, loadSession]);

  const loadRecap = useCallback(async () => {
    setLoadingRecap(true);
    try {
      const data = await fetchAbsensiForRecap({
        bulan: recapMode === 'bulan' ? 'semua' : recapMonth || 'semua',
        kelasId: recapKelasId,
      });
      setRecapRecords(data);
    } catch {
      onNotify('error', 'Gagal memuat rekap absensi santri.');
    } finally {
      setLoadingRecap(false);
    }
  }, [recapMode, recapMonth, recapKelasId, onNotify]);

  useEffect(() => {
    if (mainTab === 'rekap') {
      void loadRecap();
    }
  }, [mainTab, loadRecap]);

  const markAllPresent = () => {
    const next: Record<string, AttendanceStatus> = {};
    for (const s of classSantri) {
      next[s.id] = 'H';
    }
    setDraftStatus(next);
  };

  const sessionSummary = useMemo(() => {
    let H = 0;
    let I = 0;
    let S = 0;
    let A = 0;
    let unset = 0;
    for (const s of classSantri) {
      const st = draftStatus[s.id];
      if (st === 'H') H += 1;
      else if (st === 'I') I += 1;
      else if (st === 'S') S += 1;
      else if (st === 'A') A += 1;
      else unset += 1;
    }
    return { H, I, S, A, unset };
  }, [classSantri, draftStatus]);

  const handleSaveSession = async () => {
    const kelas = kelasList.find((k) => k.id === selectedKelasId);
    const mapel = mapelList.find((m) => m.id === selectedMapelId);
    if (!kelas || !mapel || !selectedDate) {
      onNotify('error', 'Pilih Kelas, Mata Pelajaran, dan Tanggal terlebih dahulu.');
      return;
    }
    const entries = classSantri
      .filter((s) => Boolean(draftStatus[s.id]))
      .map((s) => ({
        santriId: s.id,
        santriNis: s.nis,
        santriNama: s.nama,
        status: draftStatus[s.id],
        catatan: draftCatatan[s.id] || '',
      }));

    if (entries.length === 0) {
      onNotify('error', 'Pilih status kehadiran minimal untuk satu santri.');
      return;
    }

    setSaving(true);
    try {
      const res = await saveAbsensiBatch({
        tanggal: selectedDate,
        kelasId: kelas.id,
        kelasNama: kelas.nama,
        mapelId: mapel.id,
        mapelNama: mapel.nama,
        guruNama: profile?.displayName || user?.displayName || 'Guru',
        isAdmin,
        existingRecords,
        entries,
      });
      if (res.skippedOtherOwner > 0) {
        onNotify(
          'success',
          `${res.savedCount} absensi disimpan. ${res.skippedOtherOwner} data dilewati karena diinput oleh guru lain.`,
        );
      } else {
        onNotify('success', `${res.savedCount} data absensi santri berhasil disimpan.`);
      }
      await loadSession();
    } catch {
      onNotify('error', 'Gagal menyimpan absensi santri.');
    } finally {
      setSaving(false);
    }
  };

  // -------------------------------------------------------
  // Automatic Recaps (Per Santri, Per Kelas, Per Bulan)
  // -------------------------------------------------------
  const recapPerSantri = useMemo(() => {
    const map = new Map<
      string,
      {
        santriId: string;
        nis: string;
        nama: string;
        kelasNama: string;
        H: number;
        I: number;
        S: number;
        A: number;
        total: number;
      }
    >();
    for (const r of recapRecords) {
      const cur = map.get(r.santriId) || {
        santriId: r.santriId,
        nis: r.santriNis || '-',
        nama: r.santriNama,
        kelasNama: r.kelasNama,
        H: 0,
        I: 0,
        S: 0,
        A: 0,
        total: 0,
      };
      cur[r.status] += 1;
      cur.total += 1;
      map.set(r.santriId, cur);
    }
    const q = recapSearch.trim().toLowerCase();
    return Array.from(map.values())
      .filter(
        (x) =>
          !q ||
          x.nama.toLowerCase().includes(q) ||
          x.nis.toLowerCase().includes(q) ||
          x.kelasNama.toLowerCase().includes(q),
      )
      .sort((a, b) => a.kelasNama.localeCompare(b.kelasNama) || a.nama.localeCompare(b.nama, 'id'));
  }, [recapRecords, recapSearch]);

  const recapPerKelas = useMemo(() => {
    const map = new Map<
      string,
      {
        kelasId: string;
        kelasNama: string;
        santriSet: Set<string>;
        H: number;
        I: number;
        S: number;
        A: number;
        total: number;
      }
    >();
    for (const r of recapRecords) {
      const cur = map.get(r.kelasId) || {
        kelasId: r.kelasId,
        kelasNama: r.kelasNama,
        santriSet: new Set<string>(),
        H: 0,
        I: 0,
        S: 0,
        A: 0,
        total: 0,
      };
      cur.santriSet.add(r.santriId);
      cur[r.status] += 1;
      cur.total += 1;
      map.set(r.kelasId, cur);
    }
    return Array.from(map.values())
      .map((x) => ({
        kelasId: x.kelasId,
        kelasNama: x.kelasNama,
        jumlahSantri: x.santriSet.size,
        H: x.H,
        I: x.I,
        S: x.S,
        A: x.A,
        total: x.total,
      }))
      .sort((a, b) => a.kelasNama.localeCompare(b.kelasNama));
  }, [recapRecords]);

  const recapPerBulan = useMemo(() => {
    const map = new Map<
      string,
      { bulan: string; H: number; I: number; S: number; A: number; total: number }
    >();
    for (const r of recapRecords) {
      const cur = map.get(r.bulan) || {
        bulan: r.bulan,
        H: 0,
        I: 0,
        S: 0,
        A: 0,
        total: 0,
      };
      cur[r.status] += 1;
      cur.total += 1;
      map.set(r.bulan, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.bulan.localeCompare(a.bulan));
  }, [recapRecords]);

  const overallRecap = useMemo(() => {
    let H = 0;
    let I = 0;
    let S = 0;
    let A = 0;
    for (const r of recapRecords) {
      if (r.status === 'H') H += 1;
      else if (r.status === 'I') I += 1;
      else if (r.status === 'S') S += 1;
      else if (r.status === 'A') A += 1;
    }
    const total = H + I + S + A;
    return { H, I, S, A, total };
  }, [recapRecords]);

  const handleExportCsv = () => {
    if (recapRecords.length === 0) {
      onNotify('error', 'Belum ada data rekap untuk diekspor.');
      return;
    }
    if (recapMode === 'santri') {
      downloadCsv(
        `rekap-absensi-santri-${recapMonth || 'semua'}.csv`,
        ['NIS', 'Nama Santri', 'Kelas', 'Hadir', 'Izin', 'Sakit', 'Alpa', 'Total', 'Persentase Hadir'],
        recapPerSantri.map((r) => [
          r.nis,
          r.nama,
          r.kelasNama,
          r.H,
          r.I,
          r.S,
          r.A,
          r.total,
          formatPercent(r.H, r.total),
        ]),
      );
    } else if (recapMode === 'kelas') {
      downloadCsv(
        `rekap-absensi-kelas-${recapMonth || 'semua'}.csv`,
        ['Kelas', 'Jumlah Santri Tercatat', 'Hadir', 'Izin', 'Sakit', 'Alpa', 'Total Input', 'Persentase Hadir'],
        recapPerKelas.map((r) => [
          r.kelasNama,
          r.jumlahSantri,
          r.H,
          r.I,
          r.S,
          r.A,
          r.total,
          formatPercent(r.H, r.total),
        ]),
      );
    } else {
      downloadCsv(
        `rekap-absensi-bulanan-${recapKelasId === 'semua' ? 'semua-kelas' : recapKelasId}.csv`,
        ['Bulan', 'Hadir', 'Izin', 'Sakit', 'Alpa', 'Total Input', 'Persentase Hadir'],
        recapPerBulan.map((r) => [
          formatMonthLabel(r.bulan),
          r.H,
          r.I,
          r.S,
          r.A,
          r.total,
          formatPercent(r.H, r.total),
        ]),
      );
    }
    onNotify('success', 'File CSV (kompatibel Excel) berhasil diunduh.');
  };

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Main Tabs Container */}
      <div className="bg-white rounded-2xl shadow-sm border border-[#14532d]/10 p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#14532d]">
              Absensi Santri
            </h2>
            <p className="text-sm text-[#526358] mt-1">
              Catat kehadiran harian per kelas dan mata pelajaran serta pantau rekap otomatis.
            </p>
          </div>
          <div className="inline-flex p-1 rounded-xl bg-[#eefbf3] border border-[#14532d]/10 shrink-0 self-start">
            <button
              type="button"
              onClick={() => setMainTab('input')}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                mainTab === 'input'
                  ? 'bg-[#14532d] text-white shadow-sm'
                  : 'text-[#14532d] hover:bg-[#dcfce7]'
              }`}
            >
              Input Absensi
            </button>
            <button
              type="button"
              onClick={() => setMainTab('rekap')}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                mainTab === 'rekap'
                  ? 'bg-[#14532d] text-white shadow-sm'
                  : 'text-[#14532d] hover:bg-[#dcfce7]'
              }`}
            >
              Rekap Kehadiran
            </button>
          </div>
        </div>

        {/* INPUT ABSENSI */}
        {mainTab === 'input' && (
          <div className="mt-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pb-5 border-b border-[#14532d]/10">
              <div>
                <label className="block text-xs font-medium text-[#3b4d42] mb-1">
                  Kelas
                </label>
                <select
                  value={selectedKelasId}
                  onChange={(e) => setSelectedKelasId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#14532d]/20 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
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
                <label className="block text-xs font-medium text-[#3b4d42] mb-1">
                  Mata Pelajaran
                </label>
                <select
                  value={selectedMapelId}
                  onChange={(e) => setSelectedMapelId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#14532d]/20 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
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
                <label className="block text-xs font-medium text-[#3b4d42] mb-1">
                  Tanggal Pertemuan
                </label>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#14532d]/20 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
                />
              </div>
            </div>

            {/* Action Bar + Quick Counters */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs sm:text-sm tabular-nums">
                <span className="font-semibold text-[#15803d]">
                  Hadir: {sessionSummary.H}
                </span>
                <span className="font-semibold text-[#a16207]">
                  Izin: {sessionSummary.I}
                </span>
                <span className="font-semibold text-[#1d4ed8]">
                  Sakit: {sessionSummary.S}
                </span>
                <span className="font-semibold text-[#b91c1c]">
                  Alpa: {sessionSummary.A}
                </span>
                {sessionSummary.unset > 0 && (
                  <span className="text-[#526358]">
                    Belum dipilih: {sessionSummary.unset}
                  </span>
                )}
              </div>

              {canWrite ? (
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={markAllPresent}
                    disabled={classSantri.length === 0}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#dcfce7] hover:bg-[#bbf7d0] disabled:opacity-50 text-[#14532d] text-sm font-semibold transition-colors cursor-pointer"
                  >
                    <CheckCheck className="h-4 w-4 text-[#16a34a]" />
                    Hadir semua
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSaveSession()}
                    disabled={saving || classSantri.length === 0}
                    className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-60 text-white text-sm font-medium transition-colors cursor-pointer"
                  >
                    <Save className="h-4 w-4" />
                    {saving ? 'Menyimpan...' : 'Simpan Absensi'}
                  </button>
                </div>
              ) : (
                <span className="text-xs font-medium text-[#526358] bg-[#f8faf5] border border-[#14532d]/15 rounded-lg px-3 py-1.5">
                  Mode baca saja (Kepala Sekolah / Waka Kurikulum)
                </span>
              )}
            </div>

            {existingRecords.length > 0 && (
              <p className="text-xs text-[#15803d] bg-[#eefbf3] border border-[#16a34a]/20 rounded-lg px-3.5 py-2">
                Data absensi untuk kelas, mata pelajaran, dan tanggal ini sudah tersimpan ({existingRecords.length} santri). Anda dapat memperbarui lalu menyimpan ulang.
              </p>
            )}

            {/* Attendance List Table */}
            <div className="overflow-x-auto rounded-xl border border-[#14532d]/10">
              {loadingMaster || loadingSession ? (
                <div className="p-6 space-y-3">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="h-12 rounded-xl bg-[#eefbf3] animate-pulse" />
                  ))}
                </div>
              ) : !selectedKelasId || !selectedMapelId ? (
                <div className="p-12 text-center">
                  <ClipboardList className="h-9 w-9 text-[#14532d]/40 mx-auto" />
                  <p className="mt-2.5 text-sm font-medium text-[#14532d]">
                    Pilih Kelas dan Mata Pelajaran terlebih dahulu
                  </p>
                </div>
              ) : classSantri.length === 0 ? (
                <div className="p-12 text-center">
                  <Users className="h-9 w-9 text-[#14532d]/40 mx-auto" />
                  <p className="mt-2.5 text-sm font-medium text-[#14532d]">
                    Belum ada santri aktif pada kelas ini
                  </p>
                  <p className="mt-1 text-xs text-[#526358]">
                    Tambahkan data santri melalui menu Pengaturan → Santri.
                  </p>
                </div>
              ) : (
                <table className="w-full text-sm text-left table-zebra min-w-[760px]">
                  <thead className="bg-[#14532d] text-white text-xs font-medium">
                    <tr>
                      <th className="px-4 py-3 w-12">No</th>
                      <th className="px-4 py-3 whitespace-nowrap">NIS</th>
                      <th className="px-4 py-3">Nama Santri</th>
                      <th className="px-4 py-3 whitespace-nowrap">Status Kehadiran</th>
                      <th className="px-4 py-3">Catatan (Opsional)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#14532d]/10 bg-white">
                    {classSantri.map((s, idx) => {
                      const current = draftStatus[s.id];
                      return (
                        <tr key={s.id} className="transition-colors">
                          <td className="px-4 py-3 text-xs text-[#526358] tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="px-4 py-3 text-xs font-medium text-[#14532d] tabular-nums whitespace-nowrap">
                            {s.nis}
                          </td>
                          <td className="px-4 py-3 font-medium text-[#14532d]">
                            {s.nama}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {STATUS_OPTIONS.map((opt) => {
                                const isSelected = current === opt.code;
                                return (
                                  <button
                                    key={opt.code}
                                    type="button"
                                    onClick={() =>
                                      setDraftStatus((prev) => ({
                                        ...prev,
                                        [s.id]: opt.code,
                                      }))
                                    }
                                    className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                                      isSelected ? opt.activeClass : opt.idleClass
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                );
                              })}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <input
                              type="text"
                              maxLength={MAX_LEN.absensiCatatan}
                              placeholder="Keterangan singkat..."
                              value={draftCatatan[s.id] || ''}
                              onChange={(e) =>
                                setDraftCatatan((prev) => ({
                                  ...prev,
                                  [s.id]: e.target.value,
                                }))
                              }
                              className="w-full min-w-[160px] px-2.5 py-1.5 rounded-lg border border-[#14532d]/20 text-xs focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {/* REKAP KEHADIRAN */}
        {mainTab === 'rekap' && (
          <div className="mt-6 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-[#14532d]/10">
              <div className="flex flex-wrap gap-1.5">
                {[
                  { key: 'santri' as RecapMode, label: 'Per Santri' },
                  { key: 'kelas' as RecapMode, label: 'Per Kelas' },
                  { key: 'bulan' as RecapMode, label: 'Per Bulan' },
                ].map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setRecapMode(m.key)}
                    className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      recapMode === m.key
                        ? 'bg-[#16a34a] text-white'
                        : 'bg-[#eefbf3] text-[#14532d] hover:bg-[#dcfce7]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleExportCsv}
                disabled={recapRecords.length === 0}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-[#14532d]/20 hover:bg-[#dcfce7]/60 disabled:opacity-50 text-[#14532d] text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="h-4 w-4" />
                Export Excel / CSV
              </button>
            </div>

            {/* Recap Filters */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {recapMode !== 'bulan' && (
                <div>
                  <label className="block text-xs font-medium text-[#3b4d42] mb-1">
                    Filter Bulan
                  </label>
                  <input
                    type="month"
                    value={recapMonth}
                    onChange={(e) => setRecapMonth(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-[#3b4d42] mb-1">
                  Filter Kelas
                </label>
                <select
                  value={recapKelasId}
                  onChange={(e) => setRecapKelasId(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
                >
                  <option value="semua">Semua Kelas</option>
                  {kelasList.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.nama}
                    </option>
                  ))}
                </select>
              </div>
              {recapMode === 'santri' && (
                <div>
                  <label className="block text-xs font-medium text-[#3b4d42] mb-1">
                    Cari Santri
                  </label>
                  <div className="relative">
                    <Search className="h-4 w-4 text-[#526358] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="search"
                      value={recapSearch}
                      onChange={(e) => setRecapSearch(e.target.value)}
                      placeholder="Nama atau NIS santri..."
                      className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#14532d]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* KPI Summary Row */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {[
                { label: 'Total Input', value: overallRecap.total, color: 'text-[#14532d]' },
                { label: 'Hadir', value: overallRecap.H, color: 'text-[#15803d]' },
                { label: 'Izin', value: overallRecap.I, color: 'text-[#a16207]' },
                { label: 'Sakit', value: overallRecap.S, color: 'text-[#1d4ed8]' },
                { label: 'Persentase Hadir', value: formatPercent(overallRecap.H, overallRecap.total), color: 'text-[#14532d]' },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-xl bg-[#f8faf5] border border-[#14532d]/10 px-4 py-3"
                >
                  <p className="text-[11px] font-medium text-[#526358]">
                    {stat.label}
                  </p>
                  <p className={`mt-1 font-display text-xl font-bold tabular-nums ${stat.color}`}>
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>

            {/* Recap Tables */}
            <div className="overflow-x-auto rounded-xl border border-[#14532d]/10">
              {loadingRecap ? (
                <div className="p-6 space-y-3">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="h-12 rounded-xl bg-[#eefbf3] animate-pulse" />
                  ))}
                </div>
              ) : recapRecords.length === 0 ? (
                <div className="p-12 text-center">
                  <ClipboardList className="h-9 w-9 text-[#14532d]/40 mx-auto" />
                  <p className="mt-2.5 text-sm font-medium text-[#14532d]">
                    Belum ada data rekap absensi pada filter ini
                  </p>
                </div>
              ) : recapMode === 'santri' ? (
                <table className="w-full text-sm text-left table-zebra">
                  <thead className="bg-[#14532d] text-white text-xs font-medium">
                    <tr>
                      <th className="px-4 py-3 whitespace-nowrap">NIS</th>
                      <th className="px-4 py-3">Nama Santri</th>
                      <th className="px-4 py-3 whitespace-nowrap">Kelas</th>
                      <th className="px-4 py-3 text-right">H</th>
                      <th className="px-4 py-3 text-right">I</th>
                      <th className="px-4 py-3 text-right">S</th>
                      <th className="px-4 py-3 text-right">A</th>
                      <th className="px-4 py-3 text-right">Total</th>
                      <th className="px-4 py-3 text-right whitespace-nowrap">% Hadir</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#14532d]/10 bg-white">
                    {recapPerSantri.map((r) => {
                      const pct = r.total ? (r.H / r.total) * 100 : 0;
                      return (
                        <tr key={r.santriId}>
                          <td className="px-4 py-3 text-xs tabular-nums text-[#526358]">{r.nis}</td>
                          <td className="px-4 py-3 font-medium text-[#14532d]">{r.nama}</td>
                          <td className="px-4 py-3 text-xs text-[#3b4d42] whitespace-nowrap">{r.kelasNama}</td>
                          <td className="px-4 py-3 text-xs text-right font-semibold text-[#15803d] tabular-nums">{r.H}</td>
                          <td className="px-4 py-3 text-xs text-right font-semibold text-[#a16207] tabular-nums">{r.I}</td>
                          <td className="px-4 py-3 text-xs text-right font-semibold text-[#1d4ed8] tabular-nums">{r.S}</td>
                          <td className="px-4 py-3 text-xs text-right font-semibold text-[#b91c1c] tabular-nums">{r.A}</td>
                          <td className="px-4 py-3 text-xs text-right font-medium text-[#14532d] tabular-nums">{r.total}</td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2 justify-end">
                              <div className="w-16 h-2 rounded-full bg-[#dcfce7] overflow-hidden hidden sm:block">
                                <div
                                  className="h-full bg-[#16a34a] rounded-full"
                                  style={{ width: `${Math.min(100, pct)}%` }}
                                />
                              </div>
                              <span className="text-xs font-semibold text-[#14532d] tabular-nums w-12 text-right">
                                {formatPercent(r.H, r.total)}
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : recapMode === 'kelas' ? (
                <table className="w-full text-sm text-left table-zebra">
                  <thead className="bg-[#14532d] text-white text-xs font-medium">
                    <tr>
                      <th className="px-4 py-3">Kelas</th>
                      <th className="px-4 py-3 text-right whitespace-nowrap">Santri Tercatat</th>
                      <th className="px-4 py-3 text-right">H</th>
                      <th className="px-4 py-3 text-right">I</th>
                      <th className="px-4 py-3 text-right">S</th>
                      <th className="px-4 py-3 text-right">A</th>
                      <th className="px-4 py-3 text-right">Total</th>
                      <th className="px-4 py-3 text-right whitespace-nowrap">% Hadir</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#14532d]/10 bg-white">
                    {recapPerKelas.map((r) => (
                      <tr key={r.kelasId}>
                        <td className="px-4 py-3 font-medium text-[#14532d]">{r.kelasNama}</td>
                        <td className="px-4 py-3 text-xs text-right tabular-nums">{r.jumlahSantri}</td>
                        <td className="px-4 py-3 text-xs text-right font-semibold text-[#15803d] tabular-nums">{r.H}</td>
                        <td className="px-4 py-3 text-xs text-right font-semibold text-[#a16207] tabular-nums">{r.I}</td>
                        <td className="px-4 py-3 text-xs text-right font-semibold text-[#1d4ed8] tabular-nums">{r.S}</td>
                        <td className="px-4 py-3 text-xs text-right font-semibold text-[#b91c1c] tabular-nums">{r.A}</td>
                        <td className="px-4 py-3 text-xs text-right font-medium text-[#14532d] tabular-nums">{r.total}</td>
                        <td className="px-4 py-3 text-xs text-right font-semibold text-[#14532d] tabular-nums">
                          {formatPercent(r.H, r.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <table className="w-full text-sm text-left table-zebra">
                  <thead className="bg-[#14532d] text-white text-xs font-medium">
                    <tr>
                      <th className="px-4 py-3">Bulan</th>
                      <th className="px-4 py-3 text-right">H</th>
                      <th className="px-4 py-3 text-right">I</th>
                      <th className="px-4 py-3 text-right">S</th>
                      <th className="px-4 py-3 text-right">A</th>
                      <th className="px-4 py-3 text-right">Total</th>
                      <th className="px-4 py-3 text-right whitespace-nowrap">% Hadir</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#14532d]/10 bg-white">
                    {recapPerBulan.map((r) => (
                      <tr key={r.bulan}>
                        <td className="px-4 py-3 font-medium text-[#14532d]">{formatMonthLabel(r.bulan)}</td>
                        <td className="px-4 py-3 text-xs text-right font-semibold text-[#15803d] tabular-nums">{r.H}</td>
                        <td className="px-4 py-3 text-xs text-right font-semibold text-[#a16207] tabular-nums">{r.I}</td>
                        <td className="px-4 py-3 text-xs text-right font-semibold text-[#1d4ed8] tabular-nums">{r.S}</td>
                        <td className="px-4 py-3 text-xs text-right font-semibold text-[#b91c1c] tabular-nums">{r.A}</td>
                        <td className="px-4 py-3 text-xs text-right font-medium text-[#14532d] tabular-nums">{r.total}</td>
                        <td className="px-4 py-3 text-xs text-right font-semibold text-[#14532d] tabular-nums">
                          {formatPercent(r.H, r.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
