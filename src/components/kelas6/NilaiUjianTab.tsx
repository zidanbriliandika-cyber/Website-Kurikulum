import { useMemo, useState, type FormEvent } from 'react';
import {
  FileSpreadsheet,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
import { downloadCsv } from '../../lib/exportCsv';
import {
  deleteKelas6NilaiByMapel,
  saveKelas6NilaiBatch,
} from '../../services/firestoreService';
import {
  MAX_LEN,
  type Kelas6NilaiUjian,
  type Kelas6SantriCombined,
  type MataPelajaran,
} from '../../types';
import { Modal } from '../Modal';
import { MiniBarChart } from './MiniBarChart';

interface NilaiUjianTabProps {
  jenis: 'us' | 'tka';
  title: string;
  subtitle: string;
  santriList: Kelas6SantriCombined[];
  allNilai: Kelas6NilaiUjian[];
  mapelMaster: MataPelajaran[];
  angkatanFilter: string;
  canManage: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

const DEFAULT_US_MAPEL = [
  'PAI & Budi Pekerti',
  'Pendidikan Pancasila',
  'Bahasa Indonesia',
  'Matematika',
  'IPAS',
  'Bahasa Arab',
  'Tahfidzul Quran',
];

const DEFAULT_TKA_MAPEL = [
  'Bahasa Indonesia',
  'Matematika',
  'Literasi Membaca',
  'Numerasi',
];

function avg(nums: number[]): number | null {
  if (nums.length === 0) return null;
  const sum = nums.reduce((acc, n) => acc + n, 0);
  return Math.round((sum / nums.length) * 10) / 10;
}

export function NilaiUjianTab({
  jenis,
  title,
  subtitle,
  santriList,
  allNilai,
  mapelMaster,
  angkatanFilter,
  canManage,
  onRefresh,
  onNotify,
}: NilaiUjianTabProps) {
  const [inputModalOpen, setInputModalOpen] = useState(false);
  const [selectedMapel, setSelectedMapel] = useState('');
  const [customMapel, setCustomMapel] = useState('');
  const [scoreDraft, setScoreDraft] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [deleteMapelTarget, setDeleteMapelTarget] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const santriIds = useMemo(() => new Set(santriList.map((s) => s.id)), [santriList]);

  const nilaiMap = useMemo(() => {
    const map = new Map<string, number>();
    const mapelSet = new Set<string>();
    allNilai.forEach((n) => {
      if (angkatanFilter !== 'semua' && n.angkatan !== angkatanFilter) return;
      if (!santriIds.has(n.santriId)) return;
      map.set(`${n.santriId}__${n.mapelNama}`, n.nilai);
      mapelSet.add(n.mapelNama);
    });
    const mapelColumns = Array.from(mapelSet).sort((a, b) => a.localeCompare(b, 'id'));
    return { map, mapelColumns };
  }, [allNilai, angkatanFilter, santriIds]);

  const mapelSuggestions = useMemo(() => {
    const set = new Set<string>(jenis === 'us' ? DEFAULT_US_MAPEL : DEFAULT_TKA_MAPEL);
    mapelMaster.forEach((m) => set.add(m.nama));
    nilaiMap.mapelColumns.forEach((m) => set.add(m));
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [jenis, mapelMaster, nilaiMap.mapelColumns]);

  const rowStats = useMemo(() => {
    return santriList.map((s) => {
      const vals: number[] = [];
      nilaiMap.mapelColumns.forEach((m) => {
        const v = nilaiMap.map.get(`${s.id}__${m}`);
        if (v !== undefined) vals.push(v);
      });
      return { santri: s, average: avg(vals) };
    });
  }, [santriList, nilaiMap]);

  const mapelAverages = useMemo(() => {
    return nilaiMap.mapelColumns.map((mapel) => {
      const vals: number[] = [];
      santriList.forEach((s) => {
        const v = nilaiMap.map.get(`${s.id}__${mapel}`);
        if (v !== undefined) vals.push(v);
      });
      return { mapel, average: avg(vals) ?? 0, count: vals.length };
    });
  }, [nilaiMap, santriList]);

  const overallAverage = useMemo(() => {
    const avgs = rowStats
      .map((r) => r.average)
      .filter((v): v is number => v !== null);
    return avg(avgs);
  }, [rowStats]);

  const highestAverage = useMemo(() => {
    const avgs = rowStats
      .map((r) => r.average)
      .filter((v): v is number => v !== null);
    return avgs.length > 0 ? Math.max(...avgs) : null;
  }, [rowStats]);

  const openInputModal = (presetMapel?: string) => {
    if (santriList.length === 0) {
      onNotify('error', 'Belum ada data santri pada angkatan yang dipilih.');
      return;
    }
    const targetMapel = presetMapel || mapelSuggestions[0] || '';
    setSelectedMapel(targetMapel);
    setCustomMapel('');
    const draft: Record<string, string> = {};
    santriList.forEach((s) => {
      const existing = nilaiMap.map.get(`${s.id}__${targetMapel}`);
      draft[s.id] = existing !== undefined ? String(existing) : '';
    });
    setScoreDraft(draft);
    setInputModalOpen(true);
  };

  const handleSelectMapelChange = (val: string) => {
    setSelectedMapel(val);
    if (val === '__custom__') {
      setScoreDraft({});
      return;
    }
    const draft: Record<string, string> = {};
    santriList.forEach((s) => {
      const existing = nilaiMap.map.get(`${s.id}__${val}`);
      draft[s.id] = existing !== undefined ? String(existing) : '';
    });
    setScoreDraft(draft);
  };

  const handleSaveScores = async (e: FormEvent) => {
    e.preventDefault();
    const mapelNama =
      selectedMapel === '__custom__' ? customMapel.trim() : selectedMapel.trim();
    if (!mapelNama) {
      onNotify('error', 'Pilih atau ketik nama mata pelajaran terlebih dahulu.');
      return;
    }
    const entries: Array<{
      santriId: string;
      santriNis?: string;
      santriNama: string;
      angkatan: string;
      mapelNama: string;
      nilai: number;
    }> = [];

    for (const s of santriList) {
      const raw = (scoreDraft[s.id] ?? '').trim().replace(',', '.');
      if (raw === '') continue;
      const num = Number(raw);
      if (!Number.isFinite(num) || num < 0 || num > 100) {
        onNotify('error', `Nilai untuk ${s.nama} harus berupa angka antara 0 sampai 100.`);
        return;
      }
      entries.push({
        santriId: s.id,
        santriNis: s.nis,
        santriNama: s.nama,
        angkatan: s.angkatan,
        mapelNama,
        nilai: num,
      });
    }

    if (entries.length === 0) {
      onNotify('error', 'Isi minimal satu nilai santri sebelum menyimpan.');
      return;
    }

    setSaving(true);
    try {
      const saved = await saveKelas6NilaiBatch({
        jenis,
        existingRecords: allNilai,
        entries,
      });
      onNotify('success', `${saved} nilai ${jenis.toUpperCase()} mapel ${mapelNama} berhasil disimpan.`);
      setInputModalOpen(false);
      await onRefresh();
    } catch (error) {
      onNotify(
        'error',
        error instanceof Error ? error.message : 'Gagal menyimpan nilai ujian.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteMapel = async () => {
    if (!deleteMapelTarget) return;
    setDeleting(true);
    try {
      const count = await deleteKelas6NilaiByMapel(
        jenis,
        angkatanFilter,
        deleteMapelTarget,
        allNilai,
      );
      onNotify('success', `${count} data nilai mapel ${deleteMapelTarget} berhasil dihapus.`);
      setDeleteMapelTarget(null);
      await onRefresh();
    } catch (error) {
      onNotify(
        'error',
        error instanceof Error ? error.message : 'Gagal menghapus kolom nilai mapel.',
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleExport = () => {
    if (santriList.length === 0) {
      onNotify('error', 'Tidak ada data untuk diekspor.');
      return;
    }
    const headers = ['Nama Santri', 'NIS', 'Angkatan', ...nilaiMap.mapelColumns, 'Rata-Rata'];
    const rows = rowStats.map(({ santri, average }) => [
      santri.nama,
      santri.nis,
      santri.angkatan,
      ...nilaiMap.mapelColumns.map((m) => nilaiMap.map.get(`${santri.id}__${m}`) ?? ''),
      average ?? '',
    ]);
    downloadCsv(
      `rekap-nilai-${jenis}-kelas-6-${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows,
    );
    onNotify('success', `Rekap nilai ${jenis.toUpperCase()} berhasil diekspor ke CSV/Excel.`);
  };

  return (
    <div className="space-y-5">
      {/* Action Row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#14532d]">{title}</h2>
          <p className="text-xs text-[#526358] mt-0.5">{subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={handleExport}
            disabled={santriList.length === 0}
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
            <button
              type="button"
              onClick={() => openInputModal()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#16a34a] text-white text-xs font-semibold hover:bg-[#15803d] cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Input Nilai Mapel
            </button>
          )}
        </div>
      </div>

      {/* Ringkasan */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-4">
          <p className="text-xs text-[#526358]">Jumlah Mata Pelajaran</p>
          <p className="font-display text-2xl font-bold text-[#14532d] tabular-nums mt-1">
            {nilaiMap.mapelColumns.length}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-4">
          <p className="text-xs text-[#526358]">Rata-Rata Keseluruhan</p>
          <p className="font-display text-2xl font-bold text-[#16a34a] tabular-nums mt-1">
            {overallAverage !== null ? overallAverage.toFixed(1) : '-'}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-4">
          <p className="text-xs text-[#526358]">Rata-Rata Tertinggi Santri</p>
          <p className="font-display text-2xl font-bold text-[#ca8a04] tabular-nums mt-1">
            {highestAverage !== null ? highestAverage.toFixed(1) : '-'}
          </p>
        </div>
      </div>

      {/* Grafik Ringkas */}
      <MiniBarChart
        title={`Grafik Rata-Rata Nilai ${jenis.toUpperCase()} per Mata Pelajaran`}
        subtitle="Skala 0 – 100"
        items={mapelAverages.map((m) => ({
          label: m.mapel,
          sublabel: `${m.count} santri`,
          value: m.average,
          maxValue: 100,
          colorClass:
            m.average >= 85
              ? 'bg-[#16a34a]'
              : m.average >= 75
                ? 'bg-[#ca8a04]'
                : 'bg-red-500',
        }))}
        emptyText={`Belum ada nilai ${jenis.toUpperCase()} yang diinput pada angkatan ini.`}
      />

      {/* Tabel Matriks Nilai */}
      <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm overflow-hidden">
        {santriList.length === 0 ? (
          <p className="p-8 text-center text-sm text-[#526358]">
            Belum ada data santri kelas 6 pada filter ini.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse table-zebra print-table">
              <thead>
                <tr className="bg-[#14532d] text-white text-xs font-semibold">
                  <th className="py-3 px-3 w-10 text-center">No</th>
                  <th className="py-3 px-3 min-w-[180px]">Nama Santri</th>
                  <th className="py-3 px-3 whitespace-nowrap">NIS</th>
                  <th className="py-3 px-3 whitespace-nowrap">Angkatan</th>
                  {nilaiMap.mapelColumns.map((mapel) => (
                    <th key={mapel} className="py-3 px-3 text-center whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <span>{mapel}</span>
                        {canManage && (
                          <>
                            <button
                              type="button"
                              onClick={() => openInputModal(mapel)}
                              title={`Edit nilai ${mapel}`}
                              className="no-print text-[10px] px-1 py-0.5 rounded bg-white/15 hover:bg-white/30 cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteMapelTarget(mapel)}
                              title={`Hapus kolom nilai ${mapel}`}
                              className="no-print p-0.5 rounded hover:bg-red-500/80 cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </>
                        )}
                      </div>
                    </th>
                  ))}
                  <th className="py-3 px-3 text-center whitespace-nowrap bg-[#0f3f22]">
                    Rata-Rata
                  </th>
                </tr>
              </thead>
              <tbody className="text-sm divide-y divide-[#14532d]/10">
                {rowStats.map(({ santri, average }, idx) => (
                  <tr key={santri.id}>
                    <td className="py-2.5 px-3 text-center text-xs text-[#526358] tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-[#14532d]">
                      {santri.nama}
                    </td>
                    <td className="py-2.5 px-3 text-xs tabular-nums text-[#526358]">
                      {santri.nis}
                    </td>
                    <td className="py-2.5 px-3 text-xs tabular-nums">
                      {santri.angkatan}
                    </td>
                    {nilaiMap.mapelColumns.map((mapel) => {
                      const val = nilaiMap.map.get(`${santri.id}__${mapel}`);
                      return (
                        <td
                          key={mapel}
                          className={`py-2.5 px-3 text-center tabular-nums font-medium ${
                            val === undefined
                              ? 'text-[#526358]/50'
                              : val < 75
                                ? 'text-red-600'
                                : 'text-[#1e2d24]'
                          }`}
                        >
                          {val !== undefined ? val : '-'}
                        </td>
                      );
                    })}
                    <td className="py-2.5 px-3 text-center tabular-nums font-bold text-[#14532d] bg-[#dcfce7]/35">
                      {average !== null ? average.toFixed(1) : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
              {nilaiMap.mapelColumns.length > 0 && (
                <tfoot>
                  <tr className="bg-[#dcfce7]/60 text-xs font-bold text-[#14532d]">
                    <td colSpan={4} className="py-3 px-3 text-right">
                      Rata-Rata Kelas
                    </td>
                    {mapelAverages.map((m) => (
                      <td key={m.mapel} className="py-3 px-3 text-center tabular-nums">
                        {m.count > 0 ? m.average.toFixed(1) : '-'}
                      </td>
                    ))}
                    <td className="py-3 px-3 text-center tabular-nums bg-[#dcfce7]">
                      {overallAverage !== null ? overallAverage.toFixed(1) : '-'}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </div>

      {/* Modal Input Nilai per Mapel */}
      <Modal
        open={inputModalOpen}
        onClose={() => !saving && setInputModalOpen(false)}
        title={`Input / Edit Nilai ${jenis.toUpperCase()} per Mata Pelajaran`}
        subtitle="Isi nilai 0–100 untuk santri pada filter saat ini. Kolom kosong akan dilewati."
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveScores} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#14532d] mb-1">
                Pilih Mata Pelajaran
              </label>
              <select
                value={selectedMapel}
                onChange={(e) => handleSelectMapelChange(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#14532d]/20 bg-white text-sm text-[#14532d] focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
              >
                {mapelSuggestions.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
                <option value="__custom__">+ Mata Pelajaran Lainnya</option>
              </select>
            </div>
            {selectedMapel === '__custom__' && (
              <div>
                <label className="block text-xs font-medium text-[#14532d] mb-1">
                  Nama Mata Pelajaran Baru
                </label>
                <input
                  type="text"
                  required
                  maxLength={MAX_LEN.mapelNama}
                  value={customMapel}
                  onChange={(e) => setCustomMapel(e.target.value)}
                  placeholder="Contoh: Bahasa Inggris"
                  className="w-full px-3 py-2 rounded-xl border border-[#14532d]/20 text-sm text-[#14532d] focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
                />
              </div>
            )}
          </div>

          <div className="max-h-72 overflow-y-auto rounded-xl border border-[#14532d]/15">
            <table className="w-full text-left text-sm border-collapse table-zebra">
              <thead className="sticky top-0 bg-[#14532d] text-white text-xs">
                <tr>
                  <th className="py-2 px-3">Nama Santri</th>
                  <th className="py-2 px-3">Angkatan</th>
                  <th className="py-2 px-3 w-28 text-center">Nilai (0–100)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#14532d]/10">
                {santriList.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2 px-3 font-medium text-[#14532d]">
                      {s.nama}
                      <span className="block text-[11px] text-[#526358] tabular-nums">
                        NIS: {s.nis}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-xs tabular-nums">{s.angkatan}</td>
                    <td className="py-2 px-3">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="0.1"
                        value={scoreDraft[s.id] ?? ''}
                        onChange={(e) =>
                          setScoreDraft((prev) => ({ ...prev, [s.id]: e.target.value }))
                        }
                        placeholder="-"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[#14532d]/20 text-center text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#14532d]/10">
            <button
              type="button"
              disabled={saving}
              onClick={() => setInputModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-[#14532d]/20 text-sm font-medium text-[#526358] hover:bg-[#f8faf5] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-[#16a34a] text-white text-sm font-semibold hover:bg-[#15803d] cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Menyimpan...' : 'Simpan Nilai'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Hapus Mapel */}
      <Modal
        open={Boolean(deleteMapelTarget)}
        onClose={() => !deleting && setDeleteMapelTarget(null)}
        title={`Hapus Nilai ${jenis.toUpperCase()}`}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-[#526358]">
            Hapus seluruh nilai{' '}
            <span className="font-semibold text-[#14532d]">{deleteMapelTarget}</span>{' '}
            pada filter angkatan{' '}
            <span className="font-semibold text-[#14532d]">
              {angkatanFilter === 'semua' ? 'Semua Angkatan' : angkatanFilter}
            </span>
            ?
          </p>
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={deleting}
              onClick={() => setDeleteMapelTarget(null)}
              className="px-4 py-2 rounded-xl border border-[#14532d]/20 text-sm font-medium text-[#526358] hover:bg-[#f8faf5] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={handleDeleteMapel}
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
