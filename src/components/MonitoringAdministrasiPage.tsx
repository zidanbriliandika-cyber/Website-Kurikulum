import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  BellPlus,
  CheckCircle2,
  Clock,
  Download,
  Lock,
  MessageSquarePlus,
  Search,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { downloadCsv } from '../lib/exportCsv';
import {
  fetchAbsensiForRecap,
  fetchAllNilaiForSummary,
  fetchGuru,
  fetchJurnalMengajar,
  fetchMonitoringNotes,
  fetchPerangkatAjar,
  saveMonitoringNote,
  savePengingatAdministrasi,
} from '../services/firestoreService';
import {
  MAX_LEN,
  type AbsensiSantri,
  type Guru,
  type JurnalMengajar,
  type MonitoringNote,
  type NilaiSantri,
  type PengingatKategori,
  type PerangkatAjar,
} from '../types';
import { Modal } from './Modal';

interface MonitoringAdministrasiPageProps {
  onNotify: (type: 'success' | 'error', text: string) => void;
}

interface TeacherProgressRow {
  guru: Guru;
  jurnalCount: number;
  absensiCount: number;
  nilaiCount: number;
  modulCount: number;
  atpCount: number;
  protaPromesCount: number;
  hasJurnal: boolean;
  hasAbsensi: boolean;
  hasNilai: boolean;
  hasModul: boolean;
  hasAtp: boolean;
  hasProtaPromes: boolean;
  completedCount: number;
  percent: number;
}

function normName(val?: string): string {
  return (val ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function matchesTeacher(
  guru: Guru,
  docOwnerUid?: string,
  docGuruNama?: string,
): boolean {
  if (guru.userUid && docOwnerUid && guru.userUid === docOwnerUid) return true;
  if (normName(guru.nama) && normName(docGuruNama) === normName(guru.nama)) {
    return true;
  }
  return false;
}

function statusIndicator(percent: number) {
  if (percent >= 80) {
    return {
      label: 'Baik',
      textClass: 'text-[#15803d]',
      barClass: 'bg-[#16a34a]',
      badgeBg: 'bg-[#dcfce7]',
      Icon: CheckCircle2,
    };
  }
  if (percent >= 50) {
    return {
      label: 'Cukup',
      textClass: 'text-[#a16207]',
      barClass: 'bg-[#ca8a04]',
      badgeBg: 'bg-amber-50',
      Icon: Clock,
    };
  }
  return {
    label: 'Kurang',
    textClass: 'text-[#b91c1c]',
    barClass: 'bg-[#dc2626]',
    badgeBg: 'bg-red-50',
    Icon: AlertTriangle,
  };
}

export function MonitoringAdministrasiPage({
  onNotify,
}: MonitoringAdministrasiPageProps) {
  const { user, profile, isAdmin, isKepalaSekolah } = useAuth();
  const isAuthorized = isAdmin || isKepalaSekolah;

  const [loading, setLoading] = useState(true);
  const [guruList, setGuruList] = useState<Guru[]>([]);
  const [jurnalList, setJurnalList] = useState<JurnalMengajar[]>([]);
  const [absensiList, setAbsensiList] = useState<AbsensiSantri[]>([]);
  const [nilaiList, setNilaiList] = useState<NilaiSantri[]>([]);
  const [perangkatList, setPerangkatList] = useState<PerangkatAjar[]>([]);
  const [notesList, setNotesList] = useState<MonitoringNote[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  // Teacher detail modal
  const [selectedRow, setSelectedRow] = useState<TeacherProgressRow | null>(null);
  const [noteForm, setNoteForm] = useState({ judul: '', isi: '' });
  const [savingNote, setSavingNote] = useState(false);

  // Quick reminder modal
  const [reminderModal, setReminderModal] = useState(false);
  const [reminderTarget, setReminderTarget] = useState<TeacherProgressRow | null>(null);
  const [reminderForm, setReminderForm] = useState({
    judul: 'Lengkapi Administrasi Mengajar',
    kategori: 'Umum' as PengingatKategori,
    tenggat: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    pesan: '',
  });
  const [savingReminder, setSavingReminder] = useState(false);

  const loadAll = useCallback(async () => {
    if (!isAuthorized || !user) return;
    setLoading(true);
    try {
      const [guru, jurnal, absensi, nilai, perangkat, notes] = await Promise.all([
        fetchGuru(),
        fetchJurnalMengajar({ isLeaderOrAdmin: true, uid: user.uid }),
        fetchAbsensiForRecap(),
        fetchAllNilaiForSummary(),
        fetchPerangkatAjar({ isLeaderOrAdmin: true, uid: user.uid }),
        fetchMonitoringNotes(),
      ]);
      setGuruList(guru.filter((g) => g.status === 'aktif'));
      setJurnalList(jurnal);
      setAbsensiList(absensi);
      setNilaiList(nilai);
      setPerangkatList(perangkat);
      setNotesList(notes);
    } catch {
      onNotify('error', 'Gagal memuat data Monitoring Administrasi.');
    } finally {
      setLoading(false);
    }
  }, [isAuthorized, onNotify, user]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const progressRows: TeacherProgressRow[] = useMemo(() => {
    return guruList
      .map((guru) => {
        const jurnalCount = jurnalList.filter((j) =>
          matchesTeacher(guru, j.ownerId, j.guruNama),
        ).length;
        const absensiCount = absensiList.filter((a) =>
          matchesTeacher(guru, a.ownerId, a.guruNama),
        ).length;
        const nilaiCount = nilaiList.filter((n) =>
          matchesTeacher(guru, n.ownerId, n.guruNama),
        ).length;

        const ownPerangkat = perangkatList.filter(
          (p) =>
            matchesTeacher(guru, p.ownerId, p.guruNama) &&
            (p.status === 'dikumpulkan' || p.status === 'disetujui'),
        );
        const modulCount = ownPerangkat.filter(
          (p) => p.jenis === 'Modul Ajar/RPM',
        ).length;
        const atpCount = ownPerangkat.filter((p) => p.jenis === 'ATP').length;
        const protaPromesCount = ownPerangkat.filter(
          (p) =>
            p.jenis === 'Program Tahunan' || p.jenis === 'Program Semester',
        ).length;

        const hasJurnal = jurnalCount > 0;
        const hasAbsensi = absensiCount > 0;
        const hasNilai = nilaiCount > 0;
        const hasModul = modulCount > 0;
        const hasAtp = atpCount > 0;
        const hasProtaPromes = protaPromesCount > 0;

        const completedCount = [
          hasJurnal,
          hasAbsensi,
          hasNilai,
          hasModul,
          hasAtp,
          hasProtaPromes,
        ].filter(Boolean).length;
        const percent = Math.round((completedCount / 6) * 100);

        return {
          guru,
          jurnalCount,
          absensiCount,
          nilaiCount,
          modulCount,
          atpCount,
          protaPromesCount,
          hasJurnal,
          hasAbsensi,
          hasNilai,
          hasModul,
          hasAtp,
          hasProtaPromes,
          completedCount,
          percent,
        };
      })
      .sort((a, b) => b.percent - a.percent || a.guru.nama.localeCompare(b.guru.nama, 'id'));
  }, [absensiList, guruList, jurnalList, nilaiList, perangkatList]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return progressRows;
    return progressRows.filter((r) =>
      `${r.guru.nama} ${r.guru.jabatan} ${r.guru.mapelUtama ?? ''}`
        .toLowerCase()
        .includes(q),
    );
  }, [progressRows, searchQuery]);

  const overallStats = useMemo(() => {
    const total = progressRows.length;
    const avg =
      total > 0
        ? Math.round(progressRows.reduce((s, r) => s + r.percent, 0) / total)
        : 0;
    const baik = progressRows.filter((r) => r.percent >= 80).length;
    const cukup = progressRows.filter((r) => r.percent >= 50 && r.percent < 80).length;
    const kurang = progressRows.filter((r) => r.percent < 50).length;
    return { total, avg, baik, cukup, kurang };
  }, [progressRows]);

  const notesForSelected = useMemo(() => {
    if (!selectedRow) return [];
    const targetName = normName(selectedRow.guru.nama);
    return notesList.filter((n) => normName(n.sasaran).includes(targetName));
  }, [notesList, selectedRow]);

  function openReminderModal(row: TeacherProgressRow) {
    setReminderTarget(row);
    const missing: string[] = [];
    if (!row.hasJurnal) missing.push('Jurnal Mengajar');
    if (!row.hasAbsensi) missing.push('Absensi Santri');
    if (!row.hasNilai) missing.push('Input Nilai');
    if (!row.hasModul) missing.push('Modul Ajar/RPM');
    if (!row.hasAtp) missing.push('ATP');
    if (!row.hasProtaPromes) missing.push('Prota/Promes');

    setReminderForm({
      judul:
        missing.length > 0
          ? `Lengkapi ${missing.slice(0, 2).join(' & ')}`
          : 'Tinjau Kelengkapan Administrasi',
      kategori: 'Umum',
      tenggat: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
      pesan:
        missing.length > 0
          ? `Mohon segera melengkapi administrasi berikut: ${missing.join(', ')}.`
          : 'Terima kasih atas kelengkapan administrasi Anda.',
    });
    setReminderModal(true);
  }

  async function handleSaveNote(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedRow || !noteForm.judul.trim() || !noteForm.isi.trim()) return;
    setSavingNote(true);
    try {
      await saveMonitoringNote(
        {
          judul: noteForm.judul,
          isi: noteForm.isi,
          sasaran: selectedRow.guru.nama,
        },
        profile?.displayName || user?.displayName || 'Kepala Sekolah / Waka',
        isAdmin ? 'admin' : 'kepala_sekolah',
      );
      setNoteForm({ judul: '', isi: '' });
      onNotify('success', `Catatan monitoring untuk ${selectedRow.guru.nama} tersimpan.`);
      await loadAll();
    } catch {
      onNotify('error', 'Gagal menyimpan catatan monitoring.');
    } finally {
      setSavingNote(false);
    }
  }

  async function handleSendReminder(e: React.FormEvent) {
    e.preventDefault();
    if (!reminderTarget) return;
    setSavingReminder(true);
    try {
      await savePengingatAdministrasi(
        {
          judul: reminderForm.judul,
          kategori: reminderForm.kategori,
          tenggat: reminderForm.tenggat,
          targetGuruUid: reminderTarget.guru.userUid || '',
          targetGuruNama: reminderTarget.guru.nama,
          pesan: reminderForm.pesan,
          selesai: false,
        },
        profile?.displayName || user?.displayName || 'Kepala Sekolah / Waka',
      );
      setReminderModal(false);
      onNotify('success', `Pengingat berhasil dikirim untuk ${reminderTarget.guru.nama}.`);
    } catch {
      onNotify('error', 'Gagal mengirim pengingat.');
    } finally {
      setSavingReminder(false);
    }
  }

  function handleExportCsv() {
    downloadCsv(
      'monitoring_administrasi_guru.csv',
      [
        'No',
        'Nama Guru',
        'Jabatan',
        'Jurnal',
        'Absensi',
        'Nilai',
        'Modul Ajar',
        'ATP',
        'Prota/Promes',
        'Persentase (%)',
        'Kategori',
      ],
      filteredRows.map((r, i) => [
        i + 1,
        r.guru.nama,
        r.guru.jabatan,
        r.hasJurnal ? `Ada (${r.jurnalCount})` : 'Belum',
        r.hasAbsensi ? `Ada (${r.absensiCount})` : 'Belum',
        r.hasNilai ? `Ada (${r.nilaiCount})` : 'Belum',
        r.hasModul ? `Ada (${r.modulCount})` : 'Belum',
        r.hasAtp ? `Ada (${r.atpCount})` : 'Belum',
        r.hasProtaPromes ? `Ada (${r.protaPromesCount})` : 'Belum',
        r.percent,
        statusIndicator(r.percent).label,
      ]),
    );
  }

  if (!isAuthorized) {
    return (
      <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-10 text-center max-w-xl mx-auto">
        <Lock className="w-10 h-10 text-[#ca8a04] mx-auto mb-3" />
        <h2 className="font-display text-lg font-bold text-[#14532d]">
          Akses Khusus Kepala Sekolah / Waka Kurikulum
        </h2>
        <p className="text-sm text-[#526358] mt-1.5">
          Halaman Monitoring Administrasi hanya dapat diakses oleh Admin, Kepala Sekolah, atau Waka Kurikulum.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#14532d]">
            Monitoring Administrasi Guru
          </h2>
          <p className="text-sm text-[#526358] mt-1">
            Pantau kelengkapan jurnal, absensi, nilai, modul ajar, ATP, dan prota/promes seluruh guru. Klik nama guru untuk melihat detail dan mengirim pengingat.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#14532d]/15 bg-white hover:bg-[#f8faf5] text-sm font-semibold text-[#14532d] cursor-pointer shrink-0"
        >
          <Download className="w-4 h-4" />
          Export CSV
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#647469]">
            Rata-rata Kelengkapan
          </p>
          <p className="font-display text-2xl font-bold text-[#14532d] tabular-nums mt-1">
            {loading ? '...' : `${overallStats.avg}%`}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#15803d]">
            Baik (&ge; 80%)
          </p>
          <p className="font-display text-2xl font-bold text-[#15803d] tabular-nums mt-1">
            {loading ? '...' : overallStats.baik} Guru
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#a16207]">
            Cukup (50&ndash;79%)
          </p>
          <p className="font-display text-2xl font-bold text-[#a16207] tabular-nums mt-1">
            {loading ? '...' : overallStats.cukup} Guru
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#b91c1c]">
            Kurang (&lt; 50%)
          </p>
          <p className="font-display text-2xl font-bold text-[#b91c1c] tabular-nums mt-1">
            {loading ? '...' : overallStats.kurang} Guru
          </p>
        </div>
      </div>

      {/* Bar Chart: Kelengkapan per Guru */}
      {!loading && filteredRows.length > 0 && (
        <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#16a34a]" />
              <h3 className="font-display text-sm font-bold text-[#14532d]">
                Grafik Kelengkapan Administrasi per Guru
              </h3>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-[#526358]">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#16a34a]" /> &ge;80% Baik
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#ca8a04]" /> 50&ndash;79% Cukup
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#dc2626]" /> &lt;50% Kurang
              </span>
            </div>
          </div>

          <div className="space-y-3">
            {filteredRows.map((row) => {
              const ind = statusIndicator(row.percent);
              return (
                <button
                  key={row.guru.id}
                  type="button"
                  onClick={() => setSelectedRow(row)}
                  className="w-full text-left group cursor-pointer"
                >
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-medium text-[#17281e] group-hover:text-[#15803d] truncate pr-2">
                      {row.guru.nama}
                    </span>
                    <span className={`tabular-nums font-bold shrink-0 ${ind.textClass}`}>
                      {row.percent}% ({ind.label})
                    </span>
                  </div>
                  <div className="relative h-3.5 w-full rounded-full bg-[#14532d]/10 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${ind.barClass}`}
                      style={{ width: `${Math.max(2, row.percent)}%` }}
                    />
                    {/* Subtle threshold ticks */}
                    <span
                      className="absolute top-0 bottom-0 w-px bg-black/15"
                      style={{ left: '50%' }}
                      aria-hidden="true"
                    />
                    <span
                      className="absolute top-0 bottom-0 w-px bg-black/20"
                      style={{ left: '80%' }}
                      aria-hidden="true"
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Detailed Completeness Table */}
      <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#14532d]/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="font-display text-sm font-bold text-[#14532d]">
            Tabel Kelengkapan Semua Guru ({filteredRows.length})
          </h3>
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-[#647469] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama guru..."
              className="w-full pl-9 pr-3 py-1.5 text-sm rounded-lg border border-[#14532d]/15 bg-[#f8faf5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-[#647469]">
            Memuat analisis kelengkapan administrasi...
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#647469]">
            Belum ada data guru aktif. Tambahkan data guru melalui menu Pengaturan.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm table-zebra">
              <thead>
                <tr className="bg-[#14532d] text-white text-left text-xs uppercase tracking-wider">
                  <th className="py-3 px-4 min-w-[200px]">Nama Guru</th>
                  <th className="py-3 px-3 text-center">Jurnal</th>
                  <th className="py-3 px-3 text-center">Absensi</th>
                  <th className="py-3 px-3 text-center">Nilai</th>
                  <th className="py-3 px-3 text-center">Modul Ajar</th>
                  <th className="py-3 px-3 text-center">ATP</th>
                  <th className="py-3 px-3 text-center whitespace-nowrap">Prota/Promes</th>
                  <th className="py-3 px-4 text-center whitespace-nowrap">Kelengkapan</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#14532d]/10">
                {filteredRows.map((row) => {
                  const ind = statusIndicator(row.percent);
                  const StatusIcon = ind.Icon;
                  const renderCheck = (ok: boolean, count: number) =>
                    ok ? (
                      <span
                        className="inline-flex flex-col items-center text-[#15803d]"
                        title={`Terpenuhi (${count} data)`}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span className="text-[10px] tabular-nums">{count}</span>
                      </span>
                    ) : (
                      <span className="inline-flex flex-col items-center text-[#b91c1c]/80">
                        <XCircle className="w-4 h-4" />
                        <span className="text-[10px]">Belum</span>
                      </span>
                    );

                  return (
                    <tr key={row.guru.id}>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => setSelectedRow(row)}
                          className="text-left font-semibold text-[#14532d] hover:text-[#16a34a] hover:underline cursor-pointer"
                        >
                          {row.guru.nama}
                        </button>
                        <p className="text-[11px] text-[#647469]">{row.guru.jabatan}</p>
                      </td>
                      <td className="py-3 px-3 text-center">
                        {renderCheck(row.hasJurnal, row.jurnalCount)}
                      </td>
                      <td className="py-3 px-3 text-center">
                        {renderCheck(row.hasAbsensi, row.absensiCount)}
                      </td>
                      <td className="py-3 px-3 text-center">
                        {renderCheck(row.hasNilai, row.nilaiCount)}
                      </td>
                      <td className="py-3 px-3 text-center">
                        {renderCheck(row.hasModul, row.modulCount)}
                      </td>
                      <td className="py-3 px-3 text-center">
                        {renderCheck(row.hasAtp, row.atpCount)}
                      </td>
                      <td className="py-3 px-3 text-center">
                        {renderCheck(row.hasProtaPromes, row.protaPromesCount)}
                      </td>
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-bold tabular-nums ${ind.textClass}`}
                        >
                          <StatusIcon className="w-3.5 h-3.5" />
                          {row.percent}% · {ind.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openReminderModal(row)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#fef9c3] hover:bg-amber-200 text-[#a16207] text-xs font-semibold cursor-pointer"
                        >
                          <BellPlus className="w-3.5 h-3.5" />
                          Kirim Pengingat
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Teacher Detail & Notes Modal */}
      <Modal
        open={Boolean(selectedRow)}
        onClose={() => setSelectedRow(null)}
        title={selectedRow?.guru.nama || 'Detail Guru'}
        subtitle={
          selectedRow
            ? `${selectedRow.guru.jabatan} · Kelengkapan ${selectedRow.percent}% (${selectedRow.completedCount}/6 item)`
            : ''
        }
      >
        {selectedRow && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
              {[
                { label: 'Jurnal Mengajar', ok: selectedRow.hasJurnal, count: selectedRow.jurnalCount },
                { label: 'Absensi Santri', ok: selectedRow.hasAbsensi, count: selectedRow.absensiCount },
                { label: 'Input Nilai', ok: selectedRow.hasNilai, count: selectedRow.nilaiCount },
                { label: 'Modul Ajar/RPM', ok: selectedRow.hasModul, count: selectedRow.modulCount },
                { label: 'ATP', ok: selectedRow.hasAtp, count: selectedRow.atpCount },
                { label: 'Prota / Promes', ok: selectedRow.hasProtaPromes, count: selectedRow.protaPromesCount },
              ].map((it) => (
                <div
                  key={it.label}
                  className={`rounded-xl border p-2.5 ${
                    it.ok
                      ? 'bg-[#dcfce7]/40 border-[#16a34a]/25'
                      : 'bg-red-50/60 border-red-200'
                  }`}
                >
                  <p className="font-semibold text-[#14532d]">{it.label}</p>
                  <p
                    className={`mt-0.5 tabular-nums font-medium ${
                      it.ok ? 'text-[#15803d]' : 'text-[#b91c1c]'
                    }`}
                  >
                    {it.ok ? `Terpenuhi (${it.count})` : 'Belum ada data'}
                  </p>
                </div>
              ))}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => openReminderModal(selectedRow)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#ca8a04] hover:bg-[#a16207] text-white text-xs font-semibold cursor-pointer"
              >
                <BellPlus className="w-3.5 h-3.5" />
                Kirim Pengingat ke Guru Ini
              </button>
            </div>

            {/* Give Note Form */}
            <form
              onSubmit={(e) => void handleSaveNote(e)}
              className="rounded-xl border border-[#14532d]/15 bg-[#f8faf5] p-3.5 space-y-2.5"
            >
              <p className="text-xs font-bold text-[#14532d] inline-flex items-center gap-1.5">
                <MessageSquarePlus className="w-3.5 h-3.5 text-[#16a34a]" />
                Beri Catatan Monitoring
              </p>
              <input
                type="text"
                required
                minLength={3}
                maxLength={MAX_LEN.noteJudul}
                value={noteForm.judul}
                onChange={(e) => setNoteForm((f) => ({ ...f, judul: e.target.value }))}
                placeholder="Judul catatan (mis: Apresiasi / Tindak Lanjut Modul)"
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-[#14532d]/20 bg-white"
              />
              <textarea
                rows={2}
                required
                minLength={5}
                maxLength={MAX_LEN.noteIsi}
                value={noteForm.isi}
                onChange={(e) => setNoteForm((f) => ({ ...f, isi: e.target.value }))}
                placeholder="Isi catatan untuk guru..."
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-[#14532d]/20 bg-white resize-none"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingNote}
                  className="px-4 py-1.5 rounded-lg bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-semibold cursor-pointer"
                >
                  {savingNote ? 'Menyimpan...' : 'Simpan Catatan'}
                </button>
              </div>
            </form>

            {/* Previous Notes */}
            <div>
              <p className="text-xs font-semibold text-[#14532d] mb-2">
                Riwayat Catatan ({notesForSelected.length})
              </p>
              {notesForSelected.length === 0 ? (
                <p className="text-xs text-[#647469]">Belum ada catatan untuk guru ini.</p>
              ) : (
                <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                  {notesForSelected.map((n) => (
                    <div
                      key={n.id}
                      className="rounded-lg border border-[#14532d]/10 p-2.5 text-xs bg-white"
                    >
                      <p className="font-semibold text-[#14532d]">{n.judul}</p>
                      <p className="text-[#526358] mt-0.5">{n.isi}</p>
                      <p className="text-[10px] text-[#647469] mt-1">
                        Oleh {n.authorName}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Send Reminder Modal */}
      <Modal
        open={reminderModal}
        onClose={() => setReminderModal(false)}
        title="Kirim Pengingat Administrasi"
        subtitle={
          reminderTarget
            ? `Sasaran: ${reminderTarget.guru.nama}`
            : ''
        }
      >
        <form onSubmit={(e) => void handleSendReminder(e)} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#14532d] mb-1">
              Judul Pengingat
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={MAX_LEN.pengingatJudul}
              value={reminderForm.judul}
              onChange={(e) =>
                setReminderForm((f) => ({ ...f, judul: e.target.value }))
              }
              className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#14532d] mb-1">
                Kategori
              </label>
              <select
                value={reminderForm.kategori}
                onChange={(e) =>
                  setReminderForm((f) => ({
                    ...f,
                    kategori: e.target.value as PengingatKategori,
                  }))
                }
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20 bg-white"
              >
                {['Umum', 'Jurnal Mengajar', 'Absensi Santri', 'Input Nilai', 'Modul Ajar/RPM', 'ATP', 'Prota/Promes'].map(
                  (k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ),
                )}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#14532d] mb-1">
                Tenggat
              </label>
              <input
                type="date"
                required
                value={reminderForm.tenggat}
                onChange={(e) =>
                  setReminderForm((f) => ({ ...f, tenggat: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20 tabular-nums"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#14532d] mb-1">
              Pesan Pengingat
            </label>
            <textarea
              rows={3}
              maxLength={MAX_LEN.pengingatPesan}
              value={reminderForm.pesan}
              onChange={(e) =>
                setReminderForm((f) => ({ ...f, pesan: e.target.value }))
              }
              className="w-full px-3 py-2 text-sm rounded-xl border border-[#14532d]/20 resize-none"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReminderModal(false)}
              className="px-4 py-2 rounded-xl border border-[#14532d]/15 text-sm text-[#526358] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingReminder}
              className="px-5 py-2 rounded-xl bg-[#ca8a04] hover:bg-[#a16207] text-white text-sm font-semibold cursor-pointer"
            >
              {savingReminder ? 'Mengirim...' : 'Kirim Pengingat'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
