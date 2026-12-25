import { useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  Pencil,
  Printer,
  School,
} from 'lucide-react';
import { downloadCsv } from '../../lib/exportCsv';
import { updateKelas6Kelulusan } from '../../services/firestoreService';
import {
  MAX_LEN,
  type Kelas6IjazahStatus,
  type Kelas6SantriCombined,
  type Kelas6StatusLulus,
} from '../../types';
import { Modal } from '../Modal';
import { MiniBarChart } from './MiniBarChart';

const JENJANG_OPTIONS = [
  'SMP',
  'MTs',
  'Pondok Pesantren',
  'SMPIT',
  'MTsN',
  'Lainnya',
];

const STATUS_LULUS_OPTIONS: Kelas6StatusLulus[] = ['Aktif', 'Lulus', 'Tidak Lulus'];

interface CommonTabProps {
  santriList: Kelas6SantriCombined[];
  canManage: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

// =================================================================
// TAB 4: REKAP DATA LULUSAN PER ANGKATAN
// =================================================================
export function RekapLulusanTab({
  santriList,
  canManage,
  onRefresh,
  onNotify,
}: CommonTabProps) {
  const [editTarget, setEditTarget] = useState<Kelas6SantriCombined | null>(null);
  const [statusLulus, setStatusLulus] = useState<Kelas6StatusLulus>('Lulus');
  const [tahunLulus, setTahunLulus] = useState('');
  const [saving, setSaving] = useState(false);

  const lulusGroups = useMemo(() => {
    const map = new Map<string, Kelas6SantriCombined[]>();
    santriList
      .filter((s) => s.statusLulus === 'Lulus')
      .forEach((s) => {
        const key = s.tahunLulus?.trim() || s.angkatan;
        const arr = map.get(key) || [];
        arr.push(s);
        map.set(key, arr);
      });
    return Array.from(map.entries())
      .map(([tahun, members]) => ({
        tahun,
        members: members.sort((a, b) => a.nama.localeCompare(b.nama, 'id')),
      }))
      .sort((a, b) => b.tahun.localeCompare(a.tahun));
  }, [santriList]);

  const totalLulus = useMemo(
    () => santriList.filter((s) => s.statusLulus === 'Lulus').length,
    [santriList],
  );
  const totalAktif = useMemo(
    () => santriList.filter((s) => s.statusLulus === 'Aktif').length,
    [santriList],
  );

  const openEdit = (s: Kelas6SantriCombined) => {
    setEditTarget(s);
    setStatusLulus(s.statusLulus);
    setTahunLulus(s.tahunLulus || s.angkatan || String(new Date().getFullYear()));
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setSaving(true);
    try {
      await updateKelas6Kelulusan(editTarget.id, {
        statusLulus,
        tahunLulus: statusLulus === 'Lulus' ? tahunLulus.trim() : '',
        sekolahTujuan: editTarget.sekolahTujuan,
        jenjangTujuan: editTarget.jenjangTujuan,
        tahunMelanjutkan: editTarget.tahunMelanjutkan,
        ijazahStatus: editTarget.ijazahStatus,
        ijazahTanggal: editTarget.ijazahTanggal,
        ijazahPengambil: editTarget.ijazahPengambil,
        ijazahKeterangan: editTarget.ijazahKeterangan,
      });
      onNotify('success', `Status kelulusan ${editTarget.nama} berhasil diperbarui.`);
      setEditTarget(null);
      await onRefresh();
    } catch (error) {
      onNotify(
        'error',
        error instanceof Error ? error.message : 'Gagal memperbarui status kelulusan.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    if (lulusGroups.length === 0) {
      onNotify('error', 'Belum ada data lulusan untuk diekspor.');
      return;
    }
    downloadCsv(
      `rekap-data-lulusan-kelas-6-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Tahun Lulus', 'Jumlah Lulusan', 'Daftar Nama Lulusan'],
      lulusGroups.map((g) => [
        g.tahun,
        g.members.length,
        g.members.map((m) => `${m.nama} (${m.nis})`).join('; '),
      ]),
    );
    onNotify('success', 'Rekap data lulusan berhasil diekspor ke CSV/Excel.');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#14532d]">
            Rekap Data Lulusan per Angkatan
          </h2>
          <p className="text-xs text-[#526358] mt-0.5">
            Ringkasan tahun lulus, jumlah lulusan, serta daftar nama santri kelas 6 yang dinyatakan lulus.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={handleExport}
            disabled={lulusGroups.length === 0}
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
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-4">
          <p className="text-xs text-[#526358]">Total Santri Lulus</p>
          <p className="font-display text-2xl font-bold text-[#16a34a] tabular-nums mt-1">
            {totalLulus}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-4">
          <p className="text-xs text-[#526358]">Masih Aktif Kelas 6</p>
          <p className="font-display text-2xl font-bold text-[#ca8a04] tabular-nums mt-1">
            {totalAktif}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-4">
          <p className="text-xs text-[#526358]">Jumlah Angkatan Lulus</p>
          <p className="font-display text-2xl font-bold text-[#14532d] tabular-nums mt-1">
            {lulusGroups.length}
          </p>
        </div>
      </div>

      <MiniBarChart
        title="Grafik Jumlah Lulusan per Tahun Lulus"
        items={lulusGroups.map((g) => ({
          label: `Angkatan / Tahun ${g.tahun}`,
          value: g.members.length,
          unit: '',
          suffix: ' santri',
          colorClass: 'bg-[#16a34a]',
        }))}
        emptyText="Belum ada santri dengan status Lulus pada filter ini."
      />

      {/* Ringkasan Per Angkatan */}
      <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm overflow-hidden">
        <div className="px-5 py-3 border-b border-[#14532d]/10 bg-[#f8faf5]/70">
          <h3 className="text-sm font-semibold text-[#14532d]">
            Rekapitulasi per Tahun Lulus
          </h3>
        </div>
        {lulusGroups.length === 0 ? (
          <p className="p-8 text-center text-sm text-[#526358]">
            Belum ada santri yang ditandai lulus. Pimpinan dapat memperbarui status pada tabel di bawah.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse table-zebra print-table">
              <thead>
                <tr className="bg-[#14532d] text-white text-xs font-semibold">
                  <th className="py-3 px-4 w-36">Tahun Lulus</th>
                  <th className="py-3 px-4 w-36 text-center">Jumlah Lulusan</th>
                  <th className="py-3 px-4">Daftar Nama Lulusan</th>
                </tr>
              </thead>
              <tbody className="text-sm divide-y divide-[#14532d]/10">
                {lulusGroups.map((g) => (
                  <tr key={g.tahun} className="align-top">
                    <td className="py-3 px-4 font-bold text-[#14532d] tabular-nums">
                      {g.tahun}
                    </td>
                    <td className="py-3 px-4 text-center font-bold text-[#16a34a] tabular-nums">
                      {g.members.length} santri
                    </td>
                    <td className="py-3 px-4 text-xs leading-relaxed text-[#1e2d24]">
                      {g.members.map((m) => m.nama).join(', ')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Daftar Status Kelulusan per Santri */}
      <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm overflow-hidden">
        <div className="px-5 py-3 border-b border-[#14532d]/10 bg-[#f8faf5]/70">
          <h3 className="text-sm font-semibold text-[#14532d]">
            Status Kelulusan per Santri
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse table-zebra print-table">
            <thead>
              <tr className="bg-[#14532d] text-white text-xs font-semibold">
                <th className="py-3 px-4">Nama Santri</th>
                <th className="py-3 px-4">NIS</th>
                <th className="py-3 px-4">Angkatan</th>
                <th className="py-3 px-4">Status Kelulusan</th>
                <th className="py-3 px-4">Tahun Lulus</th>
                {canManage && <th className="py-3 px-4 text-center no-print">Aksi</th>}
              </tr>
            </thead>
            <tbody className="text-sm divide-y divide-[#14532d]/10">
              {santriList.map((s) => (
                <tr key={s.id}>
                  <td className="py-2.5 px-4 font-medium text-[#14532d]">{s.nama}</td>
                  <td className="py-2.5 px-4 text-xs tabular-nums text-[#526358]">{s.nis}</td>
                  <td className="py-2.5 px-4 text-xs tabular-nums">{s.angkatan}</td>
                  <td className="py-2.5 px-4 text-xs font-semibold">
                    {s.statusLulus === 'Lulus' ? (
                      <span className="inline-flex items-center gap-1 text-[#15803d]">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Lulus
                      </span>
                    ) : s.statusLulus === 'Tidak Lulus' ? (
                      <span className="text-red-600">Tidak Lulus</span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[#a16207]">
                        <Clock className="h-3.5 w-3.5" />
                        Aktif
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-4 text-xs tabular-nums">
                    {s.tahunLulus || '-'}
                  </td>
                  {canManage && (
                    <td className="py-2.5 px-4 text-center no-print">
                      <button
                        type="button"
                        onClick={() => openEdit(s)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#14532d] hover:bg-[#dcfce7] cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Ubah
                      </button>
                    </td>
                  )}
                </tr>
              ))}
              {santriList.length === 0 && (
                <tr>
                  <td colSpan={canManage ? 6 : 5} className="p-8 text-center text-sm text-[#526358]">
                    Belum ada data santri.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={Boolean(editTarget)}
        onClose={() => !saving && setEditTarget(null)}
        title="Perbarui Status Kelulusan"
        subtitle={editTarget?.nama}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[#14532d] mb-1">
              Status Kelulusan
            </label>
            <select
              value={statusLulus}
              onChange={(e) => setStatusLulus(e.target.value as Kelas6StatusLulus)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#14532d]/20 bg-white text-sm text-[#14532d]"
            >
              {STATUS_LULUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
          {statusLulus === 'Lulus' && (
            <div>
              <label className="block text-sm font-medium text-[#14532d] mb-1">
                Tahun Lulus
              </label>
              <input
                type="text"
                required
                maxLength={MAX_LEN.k6Tahun}
                value={tahunLulus}
                onChange={(e) => setTahunLulus(e.target.value)}
                placeholder="Contoh: 2026"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#14532d]/20 text-sm tabular-nums"
              />
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => setEditTarget(null)}
              className="px-4 py-2 rounded-xl border border-[#14532d]/20 text-sm text-[#526358] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-[#16a34a] text-white text-sm font-semibold hover:bg-[#15803d] cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// =================================================================
// TAB 5: MELANJUTKAN KE JENJANG BERIKUTNYA
// =================================================================
export function MelanjutkanTab({
  santriList,
  canManage,
  onRefresh,
  onNotify,
}: CommonTabProps) {
  const [editTarget, setEditTarget] = useState<Kelas6SantriCombined | null>(null);
  const [sekolahTujuan, setSekolahTujuan] = useState('');
  const [jenjangTujuan, setJenjangTujuan] = useState('SMP');
  const [tahunMelanjutkan, setTahunMelanjutkan] = useState('');
  const [saving, setSaving] = useState(false);

  const jenjangStats = useMemo(() => {
    const map = new Map<string, number>();
    santriList.forEach((s) => {
      const key = s.sekolahTujuan?.trim()
        ? s.jenjangTujuan?.trim() || 'Lainnya'
        : 'Belum Tercatat';
      map.set(key, (map.get(key) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count);
  }, [santriList]);

  const recordedCount = santriList.filter((s) => Boolean(s.sekolahTujuan?.trim())).length;

  const openEdit = (s: Kelas6SantriCombined) => {
    setEditTarget(s);
    setSekolahTujuan(s.sekolahTujuan || '');
    setJenjangTujuan(s.jenjangTujuan || 'Pondok Pesantren');
    setTahunMelanjutkan(s.tahunMelanjutkan || s.tahunLulus || s.angkatan || String(new Date().getFullYear()));
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setSaving(true);
    try {
      await updateKelas6Kelulusan(editTarget.id, {
        statusLulus: editTarget.statusLulus,
        tahunLulus: editTarget.tahunLulus,
        sekolahTujuan: sekolahTujuan.trim(),
        jenjangTujuan: sekolahTujuan.trim() ? jenjangTujuan : '',
        tahunMelanjutkan: sekolahTujuan.trim() ? tahunMelanjutkan.trim() : '',
        ijazahStatus: editTarget.ijazahStatus,
        ijazahTanggal: editTarget.ijazahTanggal,
        ijazahPengambil: editTarget.ijazahPengambil,
        ijazahKeterangan: editTarget.ijazahKeterangan,
      });
      onNotify('success', `Data sekolah tujuan ${editTarget.nama} berhasil disimpan.`);
      setEditTarget(null);
      await onRefresh();
    } catch (error) {
      onNotify(
        'error',
        error instanceof Error ? error.message : 'Gagal menyimpan sekolah tujuan.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    if (santriList.length === 0) {
      onNotify('error', 'Tidak ada data untuk diekspor.');
      return;
    }
    downloadCsv(
      `rekap-melanjutkan-kelas-6-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Nama Santri', 'NIS', 'Angkatan', 'Sekolah/Pondok Tujuan', 'Jenjang', 'Tahun'],
      santriList.map((s) => [
        s.nama,
        s.nis,
        s.angkatan,
        s.sekolahTujuan || '',
        s.jenjangTujuan || '',
        s.tahunMelanjutkan || '',
      ]),
    );
    onNotify('success', 'Rekap melanjutkan sekolah berhasil diekspor ke CSV/Excel.');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#14532d]">
            Rekap Data Melanjutkan ke Jenjang Berikutnya
          </h2>
          <p className="text-xs text-[#526358] mt-0.5">
            Catatan sekolah atau pondok pesantren tujuan alumni kelas 6 beserta jenjang dan tahun masuk.
          </p>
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
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-4 flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-[#dcfce7] text-[#14532d] flex items-center justify-center">
            <School className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs text-[#526358]">Sudah Terdata Sekolah Tujuan</p>
            <p className="font-display text-2xl font-bold text-[#14532d] tabular-nums">
              {recordedCount}{' '}
              <span className="text-xs font-normal text-[#526358]">
                / {santriList.length} santri
              </span>
            </p>
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-4">
          <p className="text-xs text-[#526358]">Persentase Pendataan</p>
          <p className="font-display text-2xl font-bold text-[#16a34a] tabular-nums mt-0.5">
            {santriList.length > 0
              ? `${Math.round((recordedCount / santriList.length) * 100)}%`
              : '-'}
          </p>
        </div>
      </div>

      <MiniBarChart
        title="Distribusi Jenjang Tujuan"
        items={jenjangStats.map((j) => ({
          label: j.label,
          value: j.count,
          suffix: ' santri',
          colorClass:
            j.label === 'Belum Tercatat' ? 'bg-slate-400' : 'bg-[#16a34a]',
        }))}
        emptyText="Belum ada data tujuan melanjutkan."
      />

      <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse table-zebra print-table">
            <thead>
              <tr className="bg-[#14532d] text-white text-xs font-semibold">
                <th className="py-3 px-4">Nama Santri</th>
                <th className="py-3 px-4">Angkatan</th>
                <th className="py-3 px-4">Sekolah / Pondok Tujuan</th>
                <th className="py-3 px-4">Jenjang</th>
                <th className="py-3 px-4">Tahun</th>
                {canManage && <th className="py-3 px-4 text-center no-print">Aksi</th>}
              </tr>
            </thead>
            <tbody className="text-sm divide-y divide-[#14532d]/10">
              {santriList.map((s) => (
                <tr key={s.id}>
                  <td className="py-2.5 px-4 font-medium text-[#14532d]">
                    {s.nama}
                    <span className="block text-[11px] text-[#526358] tabular-nums">
                      NIS: {s.nis}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-xs tabular-nums">{s.angkatan}</td>
                  <td className="py-2.5 px-4 text-sm">
                    {s.sekolahTujuan || <span className="text-[#526358]/60 italic">Belum diisi</span>}
                  </td>
                  <td className="py-2.5 px-4 text-xs font-medium text-[#15803d]">
                    {s.jenjangTujuan || '-'}
                  </td>
                  <td className="py-2.5 px-4 text-xs tabular-nums">
                    {s.tahunMelanjutkan || '-'}
                  </td>
                  {canManage && (
                    <td className="py-2.5 px-4 text-center no-print">
                      <button
                        type="button"
                        onClick={() => openEdit(s)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#14532d] hover:bg-[#dcfce7] cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Isi / Ubah
                      </button>
                    </td>
                  )}
                </tr>
              ))}
              {santriList.length === 0 && (
                <tr>
                  <td colSpan={canManage ? 6 : 5} className="p-8 text-center text-sm text-[#526358]">
                    Belum ada data santri.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={Boolean(editTarget)}
        onClose={() => !saving && setEditTarget(null)}
        title="Data Melanjutkan Jenjang Berikutnya"
        subtitle={editTarget?.nama}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[#14532d] mb-1">
              Sekolah / Pondok Tujuan
            </label>
            <input
              type="text"
              maxLength={MAX_LEN.k6SekolahTujuan}
              value={sekolahTujuan}
              onChange={(e) => setSekolahTujuan(e.target.value)}
              placeholder="Contoh: SMPQU Al Bahjah Cirebon"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#14532d]/20 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-[#14532d] mb-1">
                Jenjang
              </label>
              <select
                value={jenjangTujuan}
                onChange={(e) => setJenjangTujuan(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-[#14532d]/20 bg-white text-sm"
              >
                {JENJANG_OPTIONS.map((j) => (
                  <option key={j} value={j}>
                    {j}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-[#14532d] mb-1">
                Tahun Masuk
              </label>
              <input
                type="text"
                maxLength={MAX_LEN.k6Tahun}
                value={tahunMelanjutkan}
                onChange={(e) => setTahunMelanjutkan(e.target.value)}
                placeholder="2026"
                className="w-full px-3 py-2.5 rounded-xl border border-[#14532d]/20 text-sm tabular-nums"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => setEditTarget(null)}
              className="px-4 py-2 rounded-xl border border-[#14532d]/20 text-sm text-[#526358] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-[#16a34a] text-white text-sm font-semibold hover:bg-[#15803d] cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// =================================================================
// TAB 6: REKAP PENGAMBILAN IJAZAH
// =================================================================
export function PengambilanIjazahTab({
  santriList,
  canManage,
  onRefresh,
  onNotify,
}: CommonTabProps) {
  const [editTarget, setEditTarget] = useState<Kelas6SantriCombined | null>(null);
  const [ijazahStatus, setIjazahStatus] = useState<Kelas6IjazahStatus>('Sudah');
  const [ijazahTanggal, setIjazahTanggal] = useState('');
  const [ijazahPengambil, setIjazahPengambil] = useState('');
  const [ijazahKeterangan, setIjazahKeterangan] = useState('');
  const [saving, setSaving] = useState(false);

  const sudahCount = santriList.filter((s) => s.ijazahStatus === 'Sudah').length;
  const belumCount = santriList.length - sudahCount;

  const openEdit = (s: Kelas6SantriCombined) => {
    setEditTarget(s);
    setIjazahStatus(s.ijazahStatus);
    setIjazahTanggal(s.ijazahTanggal || new Date().toISOString().slice(0, 10));
    setIjazahPengambil(s.ijazahPengambil || '');
    setIjazahKeterangan(s.ijazahKeterangan || '');
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setSaving(true);
    try {
      await updateKelas6Kelulusan(editTarget.id, {
        statusLulus: editTarget.statusLulus,
        tahunLulus: editTarget.tahunLulus,
        sekolahTujuan: editTarget.sekolahTujuan,
        jenjangTujuan: editTarget.jenjangTujuan,
        tahunMelanjutkan: editTarget.tahunMelanjutkan,
        ijazahStatus,
        ijazahTanggal: ijazahStatus === 'Sudah' ? ijazahTanggal.trim() : '',
        ijazahPengambil: ijazahStatus === 'Sudah' ? ijazahPengambil.trim() : '',
        ijazahKeterangan: ijazahKeterangan.trim(),
      });
      onNotify('success', `Status pengambilan ijazah ${editTarget.nama} berhasil diperbarui.`);
      setEditTarget(null);
      await onRefresh();
    } catch (error) {
      onNotify(
        'error',
        error instanceof Error ? error.message : 'Gagal memperbarui status ijazah.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    if (santriList.length === 0) {
      onNotify('error', 'Tidak ada data untuk diekspor.');
      return;
    }
    downloadCsv(
      `rekap-pengambilan-ijazah-kelas-6-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Nama Santri', 'NIS', 'Angkatan', 'Status Ijazah', 'Tanggal', 'Nama Pengambil', 'Keterangan'],
      santriList.map((s) => [
        s.nama,
        s.nis,
        s.angkatan,
        s.ijazahStatus,
        s.ijazahTanggal || '',
        s.ijazahPengambil || '',
        s.ijazahKeterangan || '',
      ]),
    );
    onNotify('success', 'Rekap pengambilan ijazah berhasil diekspor ke CSV/Excel.');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#14532d]">
            Rekap Pengambilan Ijazah
          </h2>
          <p className="text-xs text-[#526358] mt-0.5">
            Pantau status pengambilan ijazah (Sudah/Belum), tanggal serah terima, nama pengambil, dan keterangan.
          </p>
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
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-4">
          <p className="text-xs text-[#526358]">Sudah Diambil</p>
          <p className="font-display text-2xl font-bold text-[#16a34a] tabular-nums mt-1">
            {sudahCount}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-4">
          <p className="text-xs text-[#526358]">Belum Diambil</p>
          <p className="font-display text-2xl font-bold text-[#ca8a04] tabular-nums mt-1">
            {belumCount}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-4">
          <p className="text-xs text-[#526358]">Persentase Pengambilan</p>
          <p className="font-display text-2xl font-bold text-[#14532d] tabular-nums mt-1">
            {santriList.length > 0
              ? `${Math.round((sudahCount / santriList.length) * 100)}%`
              : '-'}
          </p>
        </div>
      </div>

      <MiniBarChart
        title="Grafik Status Pengambilan Ijazah"
        items={[
          {
            label: 'Sudah Diambil',
            value: sudahCount,
            maxValue: Math.max(1, santriList.length),
            suffix: ' santri',
            colorClass: 'bg-[#16a34a]',
          },
          {
            label: 'Belum Diambil',
            value: belumCount,
            maxValue: Math.max(1, santriList.length),
            suffix: ' santri',
            colorClass: 'bg-[#ca8a04]',
          },
        ]}
        emptyText="Belum ada data santri."
      />

      <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse table-zebra print-table">
            <thead>
              <tr className="bg-[#14532d] text-white text-xs font-semibold">
                <th className="py-3 px-4">Nama Santri</th>
                <th className="py-3 px-4">Angkatan</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Tanggal</th>
                <th className="py-3 px-4">Nama Pengambil</th>
                <th className="py-3 px-4">Keterangan</th>
                {canManage && <th className="py-3 px-4 text-center no-print">Aksi</th>}
              </tr>
            </thead>
            <tbody className="text-sm divide-y divide-[#14532d]/10">
              {santriList.map((s) => (
                <tr key={s.id}>
                  <td className="py-2.5 px-4 font-medium text-[#14532d]">
                    {s.nama}
                    <span className="block text-[11px] text-[#526358] tabular-nums">
                      NIS: {s.nis}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-xs tabular-nums">{s.angkatan}</td>
                  <td className="py-2.5 px-4 text-xs font-semibold">
                    {s.ijazahStatus === 'Sudah' ? (
                      <span className="inline-flex items-center gap-1 text-[#15803d]">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Sudah
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[#a16207]">
                        <Clock className="h-3.5 w-3.5" />
                        Belum
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-4 text-xs tabular-nums">
                    {s.ijazahTanggal || '-'}
                  </td>
                  <td className="py-2.5 px-4 text-xs">
                    {s.ijazahPengambil || '-'}
                  </td>
                  <td className="py-2.5 px-4 text-xs text-[#526358]">
                    {s.ijazahKeterangan || '-'}
                  </td>
                  {canManage && (
                    <td className="py-2.5 px-4 text-center no-print">
                      <button
                        type="button"
                        onClick={() => openEdit(s)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#14532d] hover:bg-[#dcfce7] cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Perbarui
                      </button>
                    </td>
                  )}
                </tr>
              ))}
              {santriList.length === 0 && (
                <tr>
                  <td colSpan={canManage ? 7 : 6} className="p-8 text-center text-sm text-[#526358]">
                    Belum ada data santri.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={Boolean(editTarget)}
        onClose={() => !saving && setEditTarget(null)}
        title="Perbarui Status Pengambilan Ijazah"
        subtitle={editTarget?.nama}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[#14532d] mb-1">
              Status Ijazah
            </label>
            <select
              value={ijazahStatus}
              onChange={(e) => setIjazahStatus(e.target.value as Kelas6IjazahStatus)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#14532d]/20 bg-white text-sm"
            >
              <option value="Belum">Belum Diambil</option>
              <option value="Sudah">Sudah Diambil</option>
            </select>
          </div>
          {ijazahStatus === 'Sudah' && (
            <>
              <div>
                <label className="block text-sm font-medium text-[#14532d] mb-1">
                  Tanggal Pengambilan
                </label>
                <input
                  type="date"
                  value={ijazahTanggal}
                  onChange={(e) => setIjazahTanggal(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#14532d]/20 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#14532d] mb-1">
                  Nama Pengambil
                </label>
                <input
                  type="text"
                  maxLength={MAX_LEN.k6Pengambil}
                  value={ijazahPengambil}
                  onChange={(e) => setIjazahPengambil(e.target.value)}
                  placeholder="Nama orang tua / wali pengambil"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#14532d]/20 text-sm"
                />
              </div>
            </>
          )}
          <div>
            <label className="block text-sm font-medium text-[#14532d] mb-1">
              Keterangan
            </label>
            <textarea
              rows={2}
              maxLength={MAX_LEN.k6Keterangan}
              value={ijazahKeterangan}
              onChange={(e) => setIjazahKeterangan(e.target.value)}
              placeholder="Catatan tambahan (misal: cap tiga jari selesai, legalisir 5 lembar)"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#14532d]/20 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => setEditTarget(null)}
              className="px-4 py-2 rounded-xl border border-[#14532d]/20 text-sm text-[#526358] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-[#16a34a] text-white text-sm font-semibold hover:bg-[#15803d] cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
