import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Download,
  Printer,
  Save,
  Settings,
  Users,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { SCHOOL_INFO } from '../lib/constants';
import { downloadCsv } from '../lib/exportCsv';
import {
  clampScore,
  computeFinalGrade,
  computePredikat,
  DEFAULT_BOBOT_NILAI,
  fetchBobotNilai,
  fetchKelas,
  fetchMataPelajaran,
  fetchNilaiBySession,
  fetchSemester,
  saveNilaiBatch,
} from '../services/firestoreService';
import { fetchSantriScoped } from '../services/peopleService';
import {
  MAX_LEN,
  type BobotNilai,
  type GradePredikat,
  type Kelas,
  type MasterTabKey,
  type MataPelajaran,
  type MenuKey,
  type NilaiSantri,
  type Santri,
  type Semester,
} from '../types';

interface InputNilaiPageProps {
  onNavigate: (menu: MenuKey, masterTab?: MasterTabKey) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

interface GradeDraft {
  harian: string;
  tugas: string;
  pts: string;
  pas: string;
  catatan: string;
}

const PREDIKAT_DESC: Record<GradePredikat, string> = {
  A: 'Sangat Baik',
  B: 'Baik',
  C: 'Cukup',
  D: 'Perlu Bimbingan',
};

function formatScore(val: number): string {
  return Number.isInteger(val) ? String(val) : val.toFixed(1).replace('.', ',');
}

export function InputNilaiPage({ onNavigate, onNotify }: InputNilaiPageProps) {
  const { user, profile, isAdmin, isKepalaSekolah, isGuru } = useAuth();
  const isLeaderOrAdmin = isAdmin || isKepalaSekolah;
  const canEditBobot = isAdmin;
  const canWrite = isAdmin || isGuru;

  const [loadingMaster, setLoadingMaster] = useState(true);
  const [semesterList, setSemesterList] = useState<Semester[]>([]);
  const [kelasList, setKelasList] = useState<Kelas[]>([]);
  const [mapelList, setMapelList] = useState<MataPelajaran[]>([]);
  const [santriList, setSantriList] = useState<Santri[]>([]);
  const [bobot, setBobot] = useState<BobotNilai>({ ...DEFAULT_BOBOT_NILAI });

  const [selectedSemesterId, setSelectedSemesterId] = useState('');
  const [selectedKelasId, setSelectedKelasId] = useState('');
  const [selectedMapelId, setSelectedMapelId] = useState('');

  const [loadingSession, setLoadingSession] = useState(false);
  const [existingRecords, setExistingRecords] = useState<NilaiSantri[]>([]);
  const [drafts, setDrafts] = useState<Record<string, GradeDraft>>({});
  const [saving, setSaving] = useState(false);

  const loadMaster = useCallback(async () => {
    setLoadingMaster(true);
    try {
      const [sem, kelas, mapel, santri, bw] = await Promise.all([
        fetchSemester(),
        fetchKelas(),
        fetchMataPelajaran(),
        fetchSantriScoped({
          isLeaderOrAdmin,
          assignedKelasIds: profile?.assignedKelasIds,
        }),
        fetchBobotNilai(),
      ]);
      setSemesterList(sem);
      setKelasList(kelas);
      setMapelList(mapel);
      setSantriList(santri.filter((s) => s.status === 'aktif'));
      setBobot(bw);

      if (sem.length > 0) {
        const activeSem = sem.find((x) => x.status === 'aktif') || sem[0];
        setSelectedSemesterId((prev) => prev || activeSem.id);
      }
      if (kelas.length > 0) setSelectedKelasId((prev) => prev || kelas[0].id);
      if (mapel.length > 0) setSelectedMapelId((prev) => prev || mapel[0].id);
    } catch {
      onNotify('error', 'Gagal memuat Data Master untuk Input Nilai.');
    } finally {
      setLoadingMaster(false);
    }
  }, [isLeaderOrAdmin, onNotify, profile?.assignedKelasIds]);

  useEffect(() => {
    void loadMaster();
  }, [loadMaster]);

  const selectedSemester = semesterList.find((s) => s.id === selectedSemesterId);
  const selectedKelas = kelasList.find((k) => k.id === selectedKelasId);
  const selectedMapel = mapelList.find((m) => m.id === selectedMapelId);
  const kkm = selectedMapel?.kkm ?? 75;

  const classSantri = useMemo(() => {
    return santriList
      .filter((s) => s.kelasId === selectedKelasId)
      .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
  }, [santriList, selectedKelasId]);

  const loadSession = useCallback(async () => {
    if (!selectedSemesterId || !selectedKelasId || !selectedMapelId) {
      setExistingRecords([]);
      setDrafts({});
      return;
    }
    setLoadingSession(true);
    try {
      const records = await fetchNilaiBySession({
        semesterId: selectedSemesterId,
        kelasId: selectedKelasId,
        mapelId: selectedMapelId,
      });
      setExistingRecords(records);
      const nextDrafts: Record<string, GradeDraft> = {};
      for (const r of records) {
        nextDrafts[r.santriId] = {
          harian: String(r.harian),
          tugas: String(r.tugas),
          pts: String(r.pts),
          pas: String(r.pas),
          catatan: r.catatan || '',
        };
      }
      setDrafts(nextDrafts);
    } catch {
      onNotify('error', 'Gagal memuat daftar nilai kelas ini.');
    } finally {
      setLoadingSession(false);
    }
  }, [selectedSemesterId, selectedKelasId, selectedMapelId, onNotify]);

  useEffect(() => {
    if (!loadingMaster) {
      void loadSession();
    }
  }, [loadingMaster, loadSession]);

  const updateDraftField = (
    santriId: string,
    field: keyof GradeDraft,
    value: string,
  ) => {
    setDrafts((prev) => ({
      ...prev,
      [santriId]: {
        ...(prev[santriId] || {
          harian: '',
          tugas: '',
          pts: '',
          pas: '',
          catatan: '',
        }),
        [field]: value,
      },
    }));
  };

  // Compute live final score, predikat, below-KKM flag, and competition ranking
  const computedRows = useMemo(() => {
    const base = classSantri.map((s) => {
      const d = drafts[s.id];
      const hasAny =
        Boolean(d) &&
        (d.harian !== '' || d.tugas !== '' || d.pts !== '' || d.pas !== '');
      const harian = hasAny ? clampScore(d.harian || 0) : 0;
      const tugas = hasAny ? clampScore(d.tugas || 0) : 0;
      const pts = hasAny ? clampScore(d.pts || 0) : 0;
      const pas = hasAny ? clampScore(d.pas || 0) : 0;
      const nilaiAkhir = hasAny
        ? computeFinalGrade({ harian, tugas, pts, pas }, bobot)
        : null;
      const predikat: GradePredikat | null =
        nilaiAkhir !== null ? computePredikat(nilaiAkhir, kkm) : null;
      const belowKkm = nilaiAkhir !== null && nilaiAkhir < kkm;

      return {
        santri: s,
        hasAny,
        harian,
        tugas,
        pts,
        pas,
        nilaiAkhir,
        predikat,
        belowKkm,
        catatan: d?.catatan || '',
        rank: null as number | null,
      };
    });

    // Competition ranking (1, 2, 2, 4...)
    const scored = base
      .filter((r) => r.nilaiAkhir !== null)
      .sort((a, b) => (b.nilaiAkhir ?? 0) - (a.nilaiAkhir ?? 0));

    let currentRank = 0;
    let prevScore: number | null = null;
    const rankMap = new Map<string, number>();

    scored.forEach((row, idx) => {
      if (row.nilaiAkhir !== prevScore) {
        currentRank = idx + 1;
        prevScore = row.nilaiAkhir;
      }
      rankMap.set(row.santri.id, currentRank);
    });

    return base.map((r) => ({
      ...r,
      rank: rankMap.get(r.santri.id) ?? null,
    }));
  }, [classSantri, drafts, bobot, kkm]);

  const classStats = useMemo(() => {
    const scored = computedRows.filter((r) => r.nilaiAkhir !== null);
    if (scored.length === 0) {
      return { count: 0, avg: 0, max: 0, tuntas: 0, remedi: 0 };
    }
    const vals = scored.map((r) => r.nilaiAkhir ?? 0);
    const sum = vals.reduce((a, b) => a + b, 0);
    const tuntas = scored.filter((r) => !r.belowKkm).length;
    return {
      count: scored.length,
      avg: Math.round((sum / scored.length) * 10) / 10,
      max: Math.max(...vals),
      tuntas,
      remedi: scored.length - tuntas,
    };
  }, [computedRows]);

  const handleSave = async () => {
    if (!selectedSemester || !selectedKelas || !selectedMapel) {
      onNotify('error', 'Pilih Semester, Kelas, dan Mata Pelajaran terlebih dahulu.');
      return;
    }

    const entries = computedRows
      .filter((r) => r.hasAny)
      .map((r) => ({
        santriId: r.santri.id,
        santriNis: r.santri.nis,
        santriNama: r.santri.nama,
        harian: r.harian,
        tugas: r.tugas,
        pts: r.pts,
        pas: r.pas,
        catatan: r.catatan,
      }));

    if (entries.length === 0) {
      onNotify('error', 'Masukkan nilai minimal untuk satu santri sebelum menyimpan.');
      return;
    }

    setSaving(true);
    try {
      const res = await saveNilaiBatch({
        semesterId: selectedSemester.id,
        semesterNama: `${selectedSemester.nama} ${selectedSemester.tahunAjaranNama}`,
        kelasId: selectedKelas.id,
        kelasNama: selectedKelas.nama,
        mapelId: selectedMapel.id,
        mapelNama: selectedMapel.nama,
        kkm,
        bobot,
        guruNama: profile?.displayName || user?.displayName || 'Guru',
        isAdmin,
        existingRecords,
        entries,
      });

      if (res.skippedOtherOwner > 0) {
        onNotify(
          'success',
          `${res.savedCount} nilai disimpan. ${res.skippedOtherOwner} nilai dilewati karena diinput oleh guru lain.`,
        );
      } else {
        onNotify('success', `${res.savedCount} nilai santri berhasil disimpan.`);
      }
      await loadSession();
    } catch {
      onNotify('error', 'Gagal menyimpan daftar nilai. Periksa kembali isian Anda.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = () => {
    if (computedRows.length === 0) {
      onNotify('error', 'Belum ada daftar santri untuk diekspor.');
      return;
    }
    const labelKelas = (selectedKelas?.nama || 'kelas').replace(/\s+/g, '-').toLowerCase();
    const labelMapel = (selectedMapel?.kode || 'mapel').replace(/\s+/g, '-').toLowerCase();
    downloadCsv(
      `daftar-nilai-${labelKelas}-${labelMapel}.csv`,
      [
        'Ranking',
        'NIS',
        'Nama Santri',
        `Harian (${bobot.harian}%)`,
        `Tugas (${bobot.tugas}%)`,
        `PTS (${bobot.pts}%)`,
        `PAS (${bobot.pas}%)`,
        'Nilai Akhir',
        'Predikat',
        `Keterangan (KKM ${kkm})`,
        'Catatan',
      ],
      computedRows.map((r) => [
        r.rank ?? '-',
        r.santri.nis,
        r.santri.nama,
        r.hasAny ? formatScore(r.harian) : '',
        r.hasAny ? formatScore(r.tugas) : '',
        r.hasAny ? formatScore(r.pts) : '',
        r.hasAny ? formatScore(r.pas) : '',
        r.nilaiAkhir !== null ? formatScore(r.nilaiAkhir) : '',
        r.predikat ?? '-',
        r.nilaiAkhir === null
          ? 'Belum dinilai'
          : r.belowKkm
            ? 'Di bawah KKM'
            : 'Tuntas',
        r.catatan,
      ]),
    );
    onNotify('success', 'Daftar nilai berhasil diekspor ke CSV (kompatibel Excel).');
  };

  const handlePrint = () => {
    window.print();
  };

  const semesterLabel = selectedSemester
    ? `${selectedSemester.nama} (${selectedSemester.tahunAjaranNama})`
    : '-';

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Main Screen Card */}
      <div className="no-print bg-white rounded-2xl shadow-sm border border-[#14532d]/10 p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#14532d]">
              Input Nilai Santri
            </h2>
            <p className="text-sm text-[#526358] mt-1">
              Nilai akhir, predikat, ranking kelas, dan penanda di bawah KKM dihitung otomatis.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={classSantri.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#14532d]/20 hover:bg-[#dcfce7]/60 disabled:opacity-50 text-[#14532d] text-sm font-medium transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="h-4 w-4" />
              Export Excel
            </button>
            <button
              type="button"
              onClick={handlePrint}
              disabled={classSantri.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#14532d]/20 hover:bg-[#dcfce7]/60 disabled:opacity-50 text-[#14532d] text-sm font-medium transition-colors whitespace-nowrap cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              Cetak Nilai
            </button>
            {canWrite && (
              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={saving || classSantri.length === 0}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-60 text-white text-sm font-medium transition-colors whitespace-nowrap cursor-pointer"
              >
                <Save className="h-4 w-4" />
                {saving ? 'Menyimpan...' : 'Simpan Nilai'}
              </button>
            )}
          </div>
        </div>

        {/* Selectors */}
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
                  {m.nama} (KKM {m.kkm})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#3b4d42] mb-1">
              Semester
            </label>
            <select
              value={selectedSemesterId}
              onChange={(e) => setSelectedSemesterId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#14532d]/20 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
            >
              <option value="">Pilih Semester</option>
              {semesterList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nama} — {s.tahunAjaranNama}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Active Weight & KKM Info Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-[#eefbf3] border border-[#16a34a]/20 px-4 py-3 text-xs sm:text-sm">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[#14532d] tabular-nums">
            <span className="font-semibold">
              KKM: {kkm}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Bobot: Harian <strong>{bobot.harian}%</strong> · Tugas{' '}
              <strong>{bobot.tugas}%</strong> · PTS <strong>{bobot.pts}%</strong> · PAS{' '}
              <strong>{bobot.pas}%</strong>
            </span>
          </div>
          {canEditBobot && (
            <button
              type="button"
              onClick={() => onNavigate('pengaturan', 'bobot-nilai')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#16a34a] hover:text-[#14532d] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Settings className="h-3.5 w-3.5" />
              Atur Bobot Nilai
            </button>
          )}
        </div>

        {/* Live Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl bg-[#f8faf5] border border-[#14532d]/10 px-4 py-3">
            <p className="text-[11px] font-medium text-[#526358]">Rata-rata Kelas</p>
            <p className="mt-1 font-display text-2xl font-bold text-[#14532d] tabular-nums">
              {classStats.count > 0 ? formatScore(classStats.avg) : '-'}
            </p>
          </div>
          <div className="rounded-xl bg-[#f8faf5] border border-[#14532d]/10 px-4 py-3">
            <p className="text-[11px] font-medium text-[#526358]">Nilai Tertinggi</p>
            <p className="mt-1 font-display text-2xl font-bold text-[#14532d] tabular-nums inline-flex items-center gap-1.5">
              {classStats.count > 0 ? formatScore(classStats.max) : '-'}
              {classStats.count > 0 && <Award className="h-4 w-4 text-[#ca8a04]" />}
            </p>
          </div>
          <div className="rounded-xl bg-[#eefbf3] border border-[#16a34a]/20 px-4 py-3">
            <p className="text-[11px] font-medium text-[#15803d]">Tuntas (&ge; KKM)</p>
            <p className="mt-1 font-display text-2xl font-bold text-[#15803d] tabular-nums">
              {classStats.tuntas}
            </p>
          </div>
          <div
            className={`rounded-xl border px-4 py-3 ${
              classStats.remedi > 0
                ? 'bg-red-50 border-red-200'
                : 'bg-[#f8faf5] border-[#14532d]/10'
            }`}
          >
            <p
              className={`text-[11px] font-medium ${
                classStats.remedi > 0 ? 'text-red-700' : 'text-[#526358]'
              }`}
            >
              Di Bawah KKM
            </p>
            <p
              className={`mt-1 font-display text-2xl font-bold tabular-nums inline-flex items-center gap-1.5 ${
                classStats.remedi > 0 ? 'text-red-700' : 'text-[#14532d]'
              }`}
            >
              {classStats.remedi}
              {classStats.remedi > 0 && <AlertTriangle className="h-4 w-4 text-red-700" />}
            </p>
          </div>
        </div>

        {/* Grade Table */}
        <div className="overflow-x-auto rounded-xl border border-[#14532d]/10">
          {loadingMaster || loadingSession ? (
            <div className="p-6 space-y-3">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-12 rounded-xl bg-[#eefbf3] animate-pulse" />
              ))}
            </div>
          ) : !selectedSemesterId || !selectedKelasId || !selectedMapelId ? (
            <div className="p-12 text-center">
              <Users className="h-9 w-9 text-[#14532d]/40 mx-auto" />
              <p className="mt-2.5 text-sm font-medium text-[#14532d]">
                Pilih Kelas, Mata Pelajaran, dan Semester terlebih dahulu
              </p>
            </div>
          ) : classSantri.length === 0 ? (
            <div className="p-12 text-center">
              <Users className="h-9 w-9 text-[#14532d]/40 mx-auto" />
              <p className="mt-2.5 text-sm font-medium text-[#14532d]">
                Belum ada santri aktif pada kelas ini
              </p>
              <p className="mt-1 text-xs text-[#526358]">
                Tambahkan santri melalui menu Pengaturan → Santri.
              </p>
            </div>
          ) : (
            <table className="w-full text-sm text-left table-zebra min-w-[1040px]">
              <thead className="bg-[#14532d] text-white text-xs font-medium">
                <tr>
                  <th className="px-3 py-3 text-center whitespace-nowrap">Rank</th>
                  <th className="px-3 py-3 whitespace-nowrap">NIS</th>
                  <th className="px-3 py-3 min-w-[180px]">Nama Santri</th>
                  <th className="px-2 py-3 text-center whitespace-nowrap">
                    Harian ({bobot.harian}%)
                  </th>
                  <th className="px-2 py-3 text-center whitespace-nowrap">
                    Tugas ({bobot.tugas}%)
                  </th>
                  <th className="px-2 py-3 text-center whitespace-nowrap">
                    PTS ({bobot.pts}%)
                  </th>
                  <th className="px-2 py-3 text-center whitespace-nowrap">
                    PAS ({bobot.pas}%)
                  </th>
                  <th className="px-3 py-3 text-right whitespace-nowrap">Nilai Akhir</th>
                  <th className="px-3 py-3 text-center whitespace-nowrap">Predikat</th>
                  <th className="px-3 py-3 whitespace-nowrap">Keterangan</th>
                  <th className="px-3 py-3 min-w-[140px]">Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#14532d]/10 bg-white">
                {computedRows.map((row) => {
                  const d = drafts[row.santri.id] || {
                    harian: '',
                    tugas: '',
                    pts: '',
                    pas: '',
                    catatan: '',
                  };
                  return (
                    <tr
                      key={row.santri.id}
                      className={row.belowKkm ? '!bg-red-50/70 hover:!bg-red-50' : ''}
                    >
                      <td className="px-3 py-2.5 text-center font-display font-bold tabular-nums text-[#14532d]">
                        {row.rank !== null ? (
                          <span className={row.rank === 1 ? 'text-[#ca8a04]' : ''}>
                            #{row.rank}
                          </span>
                        ) : (
                          <span className="text-[#526358] font-normal">-</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-xs tabular-nums text-[#526358] whitespace-nowrap">
                        {row.santri.nis}
                      </td>
                      <td className="px-3 py-2.5 font-medium text-[#14532d]">
                        {row.santri.nama}
                      </td>
                      {(['harian', 'tugas', 'pts', 'pas'] as const).map((field) => (
                        <td key={field} className="px-2 py-2 text-center">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step="0.1"
                            inputMode="decimal"
                            placeholder="0"
                            value={d[field]}
                            onChange={(e) =>
                              updateDraftField(row.santri.id, field, e.target.value)
                            }
                            aria-label={`${field} ${row.santri.nama}`}
                            className="w-18 px-2 py-1.5 rounded-lg border border-[#14532d]/20 text-center text-sm tabular-nums bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 focus:border-[#16a34a]"
                          />
                        </td>
                      ))}
                      <td
                        className={`px-3 py-2.5 text-right font-display text-base font-bold tabular-nums whitespace-nowrap ${
                          row.nilaiAkhir === null
                            ? 'text-[#526358]'
                            : row.belowKkm
                              ? 'text-red-700'
                              : 'text-[#14532d]'
                        }`}
                      >
                        {row.nilaiAkhir !== null ? formatScore(row.nilaiAkhir) : '-'}
                      </td>
                      <td className="px-3 py-2.5 text-center whitespace-nowrap">
                        {row.predikat ? (
                          <span
                            className={`text-xs font-bold ${
                              row.predikat === 'D'
                                ? 'text-red-700'
                                : row.predikat === 'A'
                                  ? 'text-[#15803d]'
                                  : 'text-[#14532d]'
                            }`}
                          >
                            {row.predikat}
                          </span>
                        ) : (
                          <span className="text-xs text-[#526358]">-</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-xs whitespace-nowrap">
                        {row.nilaiAkhir === null ? (
                          <span className="text-[#526358]">Belum dinilai</span>
                        ) : row.belowKkm ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-red-700">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            Di bawah KKM
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-semibold text-[#15803d]">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            Tuntas ({PREDIKAT_DESC[row.predikat || 'C']})
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          maxLength={MAX_LEN.nilaiCatatan}
                          placeholder="Catatan guru..."
                          value={d.catatan}
                          onChange={(e) =>
                            updateDraftField(row.santri.id, 'catatan', e.target.value)
                          }
                          className="w-full min-w-[120px] px-2.5 py-1.5 rounded-lg border border-[#14532d]/20 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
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

      {/* Print-Only Official Daftar Nilai Report */}
      <div className="print-only">
        <div className="border-b-2 border-[#14532d] pb-3 mb-4 text-center">
          <h1 className="font-display text-lg font-bold text-[#14532d]">
            DAFTAR NILAI SANTRI
          </h1>
          <p className="text-sm font-semibold text-[#17281e]">
            {SCHOOL_INFO.name}
          </p>
          <p className="text-[11px] text-[#526358]">{SCHOOL_INFO.address}</p>
        </div>

        <div className="grid grid-cols-2 text-[11px] mb-3 gap-1">
          <span>Kelas: <strong>{selectedKelas?.nama || '-'}</strong></span>
          <span>Semester: <strong>{semesterLabel}</strong></span>
          <span>Mata Pelajaran: <strong>{selectedMapel?.nama || '-'}</strong></span>
          <span>
            KKM: <strong>{kkm}</strong> · Bobot: Harian {bobot.harian}% / Tugas {bobot.tugas}% / PTS {bobot.pts}% / PAS {bobot.pas}%
          </span>
        </div>

        <table className="print-table">
          <thead>
            <tr>
              <th>Rank</th>
              <th>NIS</th>
              <th>Nama Santri</th>
              <th>Harian ({bobot.harian}%)</th>
              <th>Tugas ({bobot.tugas}%)</th>
              <th>PTS ({bobot.pts}%)</th>
              <th>PAS ({bobot.pas}%)</th>
              <th>Nilai Akhir</th>
              <th>Predikat</th>
              <th>Keterangan</th>
              <th>Catatan</th>
            </tr>
          </thead>
          <tbody>
            {computedRows.map((r) => (
              <tr key={r.santri.id}>
                <td>{r.rank !== null ? `#${r.rank}` : '-'}</td>
                <td>{r.santri.nis}</td>
                <td>{r.santri.nama}</td>
                <td>{r.hasAny ? formatScore(r.harian) : '-'}</td>
                <td>{r.hasAny ? formatScore(r.tugas) : '-'}</td>
                <td>{r.hasAny ? formatScore(r.pts) : '-'}</td>
                <td>{r.hasAny ? formatScore(r.pas) : '-'}</td>
                <td>
                  <strong>{r.nilaiAkhir !== null ? formatScore(r.nilaiAkhir) : '-'}</strong>
                </td>
                <td>{r.predikat || '-'}</td>
                <td>
                  {r.nilaiAkhir === null
                    ? 'Belum dinilai'
                    : r.belowKkm
                      ? 'Di bawah KKM'
                      : 'Tuntas'}
                </td>
                <td>{r.catatan || '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-4 text-[11px]">
          Rata-rata Kelas: <strong>{classStats.count > 0 ? formatScore(classStats.avg) : '-'}</strong> ·
          Tuntas: <strong>{classStats.tuntas}</strong> ·
          Di bawah KKM: <strong>{classStats.remedi}</strong>
        </div>

        <div className="mt-8 grid grid-cols-2 text-center text-[11px]">
          <div>
            <p>Mengetahui,</p>
            <p className="font-semibold">Kepala Sekolah / Waka Kurikulum</p>
            <div className="h-14" />
            <p>(____________________________)</p>
          </div>
          <div>
            <p>
              Cirebon,{' '}
              {new Date().toLocaleDateString('id-ID', {
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })}
            </p>
            <p className="font-semibold">Guru Mata Pelajaran</p>
            <div className="h-14" />
            <p>({profile?.displayName || '____________________________'})</p>
          </div>
        </div>
      </div>
    </div>
  );
}
