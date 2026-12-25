import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FileText,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { SCHOOL_INFO } from '../lib/constants';
import {
  deleteJurnalMengajar,
  fetchJurnalMengajar,
  fetchKelas,
  fetchMataPelajaran,
  saveJurnalMengajar,
} from '../services/firestoreService';
import {
  MAX_LEN,
  type JurnalMengajar,
  type Kelas,
  type MataPelajaran,
} from '../types';
import { Modal } from './Modal';

interface JurnalMengajarPageProps {
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function JurnalMengajarPage({ onNotify }: JurnalMengajarPageProps) {
  const { user, profile, isAdmin, isKepalaSekolah, isGuru } = useAuth();
  const isLeaderOrAdmin = isAdmin || isKepalaSekolah;
  const canCreate = isAdmin || isGuru;

  const [loading, setLoading] = useState(true);
  const [entries, setEntries] = useState<JurnalMengajar[]>([]);
  const [kelasList, setKelasList] = useState<Kelas[]>([]);
  const [mapelList, setMapelList] = useState<MataPelajaran[]>([]);

  // Filters
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [filterKelas, setFilterKelas] = useState('semua');
  const [filterGuru, setFilterGuru] = useState('semua');
  const [searchQuery, setSearchQuery] = useState('');

  // Modal states
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<JurnalMengajar | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<JurnalMengajar | null>(null);
  const [saving, setSaving] = useState(false);

  const today = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState({
    tanggal: today,
    kelasId: '',
    mapelId: '',
    materi: '',
    kegiatanPembelajaran: '',
    media: '',
    metode: '',
    kendala: '',
    tindakLanjut: '',
  });

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [jurnal, kelas, mapel] = await Promise.all([
        fetchJurnalMengajar({ isLeaderOrAdmin, uid: user.uid }),
        fetchKelas(),
        fetchMataPelajaran(),
      ]);
      setEntries(jurnal);
      setKelasList(kelas);
      setMapelList(mapel);
    } catch {
      onNotify('error', 'Gagal memuat data Jurnal Mengajar.');
    } finally {
      setLoading(false);
    }
  }, [user, isLeaderOrAdmin, onNotify]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const guruOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of entries) {
      if (item.guruUid && item.guruNama) {
        map.set(item.guruUid, item.guruNama);
      }
    }
    return Array.from(map.entries()).map(([uid, nama]) => ({ uid, nama }));
  }, [entries]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((item) => {
      if (dateFrom && item.tanggal < dateFrom) return false;
      if (dateTo && item.tanggal > dateTo) return false;
      if (filterKelas !== 'semua' && item.kelasId !== filterKelas) return false;
      if (isLeaderOrAdmin && filterGuru !== 'semua' && item.guruUid !== filterGuru) {
        return false;
      }
      if (q) {
        const hay = [
          item.kelasNama,
          item.mapelNama,
          item.materi,
          item.kegiatanPembelajaran,
          item.media || '',
          item.metode || '',
          item.kendala || '',
          item.tindakLanjut || '',
          item.guruNama,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [entries, dateFrom, dateTo, filterKelas, filterGuru, isLeaderOrAdmin, searchQuery]);

  const uniqueKelasCount = useMemo(
    () => new Set(filtered.map((x) => x.kelasId)).size,
    [filtered],
  );
  const uniqueMapelCount = useMemo(
    () => new Set(filtered.map((x) => x.mapelId)).size,
    [filtered],
  );

  const hasActiveFilter =
    Boolean(dateFrom) ||
    Boolean(dateTo) ||
    filterKelas !== 'semua' ||
    filterGuru !== 'semua' ||
    Boolean(searchQuery.trim());

  const resetFilters = () => {
    setDateFrom('');
    setDateTo('');
    setFilterKelas('semua');
    setFilterGuru('semua');
    setSearchQuery('');
  };

  const openAdd = () => {
    setEditing(null);
    setForm({
      tanggal: today,
      kelasId: kelasList[0]?.id || '',
      mapelId: mapelList[0]?.id || '',
      materi: '',
      kegiatanPembelajaran: '',
      media: '',
      metode: '',
      kendala: '',
      tindakLanjut: '',
    });
    setModalOpen(true);
  };

  const openEdit = (item: JurnalMengajar) => {
    setEditing(item);
    setForm({
      tanggal: item.tanggal,
      kelasId: item.kelasId,
      mapelId: item.mapelId,
      materi: item.materi,
      kegiatanPembelajaran: item.kegiatanPembelajaran,
      media: item.media || '',
      metode: item.metode || '',
      kendala: item.kendala || '',
      tindakLanjut: item.tindakLanjut || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const kelas = kelasList.find((k) => k.id === form.kelasId);
    const mapel = mapelList.find((m) => m.id === form.mapelId);
    if (!kelas || !mapel) {
      onNotify('error', 'Pastikan Kelas dan Mata Pelajaran sudah dipilih dari Data Master.');
      return;
    }

    setSaving(true);
    try {
      await saveJurnalMengajar(
        {
          tanggal: form.tanggal,
          kelasId: kelas.id,
          kelasNama: kelas.nama,
          mapelId: mapel.id,
          mapelNama: mapel.nama,
          materi: form.materi,
          kegiatanPembelajaran: form.kegiatanPembelajaran,
          media: form.media,
          metode: form.metode,
          kendala: form.kendala,
          tindakLanjut: form.tindakLanjut,
        },
        editing?.guruNama || profile?.displayName || user?.displayName || 'Guru',
        editing?.id,
      );
      setModalOpen(false);
      onNotify('success', editing ? 'Jurnal mengajar berhasil diperbarui.' : 'Jurnal mengajar berhasil disimpan.');
      await loadData();
    } catch {
      onNotify('error', 'Gagal menyimpan jurnal mengajar. Periksa kembali isian formulir.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteJurnalMengajar(deleteTarget.id);
      setDeleteTarget(null);
      onNotify('success', 'Jurnal mengajar berhasil dihapus.');
      await loadData();
    } catch {
      onNotify('error', 'Gagal menghapus jurnal mengajar.');
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const formatTanggal = (iso: string) => {
    if (!iso) return '-';
    const d = new Date(`${iso}T00:00:00`);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };

  const periodLabel =
    dateFrom || dateTo
      ? `${dateFrom || 'Awal'} s.d. ${dateTo || 'Sekarang'}`
      : 'Semua Periode';

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Screen Header & Controls */}
      <div className="no-print bg-white rounded-2xl shadow-sm border border-[#14532d]/10 p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#14532d]">
              Jurnal Mengajar Guru
            </h2>
            <p className="text-sm text-[#526358] mt-1">
              {isLeaderOrAdmin
                ? 'Menampilkan seluruh jurnal mengajar guru untuk pemantauan kurikulum.'
                : 'Menampilkan jurnal mengajar milik Anda sendiri.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handlePrint}
              disabled={filtered.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#14532d]/20 hover:bg-[#dcfce7]/60 disabled:opacity-50 text-[#14532d] text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              Cetak / Export PDF
            </button>
            {canCreate && (
              <button
                type="button"
                onClick={openAdd}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#16a34a] hover:bg-[#15803d] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Tambah Jurnal
              </button>
            )}
          </div>
        </div>

        {/* Summary Metrics Strip */}
        <div className="mt-5 pt-5 border-t border-[#14532d]/10 grid grid-cols-3 gap-4 sm:max-w-lg">
          <div>
            <p className="text-xs text-[#526358]">Total Jurnal</p>
            <p className="font-display text-2xl font-bold text-[#14532d] tabular-nums">
              {filtered.length}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#526358]">Kelas Tercatat</p>
            <p className="font-display text-2xl font-bold text-[#14532d] tabular-nums">
              {uniqueKelasCount}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#526358]">Mata Pelajaran</p>
            <p className="font-display text-2xl font-bold text-[#14532d] tabular-nums">
              {uniqueMapelCount}
            </p>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="h-4 w-4 text-[#526358] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari materi, kegiatan, metode, kendala..."
              className="w-full pl-9 pr-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 focus:border-[#16a34a]"
            />
          </div>
          <input
            type="date"
            aria-label="Dari tanggal"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-[#14532d]/20 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
          />
          <input
            type="date"
            aria-label="Sampai tanggal"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-[#14532d]/20 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
          />
          <select
            aria-label="Filter kelas"
            value={filterKelas}
            onChange={(e) => setFilterKelas(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-[#14532d]/20 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
          >
            <option value="semua">Semua Kelas</option>
            {kelasList.map((k) => (
              <option key={k.id} value={k.id}>
                {k.nama}
              </option>
            ))}
          </select>
          {isLeaderOrAdmin ? (
            <select
              aria-label="Filter guru"
              value={filterGuru}
              onChange={(e) => setFilterGuru(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#14532d]/20 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
            >
              <option value="semua">Semua Guru</option>
              {guruOptions.map((g) => (
                <option key={g.uid} value={g.uid}>
                  {g.nama}
                </option>
              ))}
            </select>
          ) : (
            <button
              type="button"
              onClick={resetFilters}
              disabled={!hasActiveFilter}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[#14532d]/20 text-sm font-medium text-[#14532d] hover:bg-[#dcfce7]/60 disabled:opacity-40 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Filter
            </button>
          )}
        </div>

        {isLeaderOrAdmin && hasActiveFilter && (
          <div className="mt-3 flex justify-end">
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#16a34a] hover:text-[#14532d] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset semua filter
            </button>
          </div>
        )}
      </div>

      {/* Screen Table */}
      <div className="no-print bg-white rounded-2xl shadow-sm border border-[#14532d]/10 overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-14 rounded-xl bg-[#eefbf3] animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center">
            <FileText className="h-10 w-10 text-[#14532d]/40 mx-auto" />
            <h3 className="mt-3 font-display text-base font-semibold text-[#14532d]">
              {hasActiveFilter
                ? 'Tidak ada jurnal yang sesuai filter'
                : 'Belum ada jurnal mengajar'}
            </h3>
            <p className="mt-1 text-sm text-[#526358] max-w-md mx-auto">
              {hasActiveFilter
                ? 'Coba ubah rentang tanggal, kelas, atau kata kunci pencarian.'
                : 'Klik tombol "Tambah Jurnal" untuk mencatat kegiatan pembelajaran pertama Anda.'}
            </p>
            {!hasActiveFilter && (
              <button
                type="button"
                onClick={openAdd}
                className="mt-5 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#16a34a] hover:bg-[#15803d] text-white text-sm font-medium cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Catat Jurnal Pertama
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left table-zebra min-w-[1100px]">
              <thead className="bg-[#14532d] text-white text-xs font-medium">
                <tr>
                  <th className="px-4 py-3 whitespace-nowrap">Tanggal</th>
                  <th className="px-4 py-3 whitespace-nowrap">Kelas</th>
                  <th className="px-4 py-3 whitespace-nowrap">Mata Pelajaran</th>
                  {isLeaderOrAdmin && (
                    <th className="px-4 py-3 whitespace-nowrap">Guru</th>
                  )}
                  <th className="px-4 py-3">Materi</th>
                  <th className="px-4 py-3">Kegiatan Pembelajaran</th>
                  <th className="px-4 py-3">Media</th>
                  <th className="px-4 py-3">Metode</th>
                  <th className="px-4 py-3">Kendala</th>
                  <th className="px-4 py-3">Tindak Lanjut</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#14532d]/10 bg-white align-top">
                {filtered.map((item) => {
                  const canModify = isAdmin || item.ownerId === user?.uid;
                  return (
                    <tr key={item.id} className="transition-colors">
                      <td className="px-4 py-3 text-xs font-medium text-[#14532d] tabular-nums whitespace-nowrap">
                        {formatTanggal(item.tanggal)}
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-[#14532d] whitespace-nowrap">
                        {item.kelasNama}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#3b4d42] whitespace-nowrap">
                        {item.mapelNama}
                      </td>
                      {isLeaderOrAdmin && (
                        <td className="px-4 py-3 text-xs text-[#3b4d42] whitespace-nowrap">
                          {item.guruNama}
                        </td>
                      )}
                      <td className="px-4 py-3 text-xs font-medium text-[#14532d] min-w-[160px]">
                        {item.materi}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#3b4d42] min-w-[200px] leading-relaxed">
                        {item.kegiatanPembelajaran}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#3b4d42] min-w-[110px]">
                        {item.media || '-'}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#3b4d42] min-w-[110px]">
                        {item.metode || '-'}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#3b4d42] min-w-[140px]">
                        {item.kendala || '-'}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#3b4d42] min-w-[140px]">
                        {item.tindakLanjut || '-'}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {canModify ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEdit(item)}
                              aria-label="Edit jurnal"
                              className="p-1.5 rounded-lg text-[#14532d] hover:bg-[#dcfce7] cursor-pointer"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(item)}
                              aria-label="Hapus jurnal"
                              className="p-1.5 rounded-lg text-red-700 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-[#526358]">Lihat saja</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Print-Only Official School Report */}
      <div className="print-only">
        <div className="border-b-2 border-[#14532d] pb-3 mb-4 text-center">
          <h1 className="font-display text-lg font-bold text-[#14532d]">
            LAPORAN JURNAL MENGAJAR GURU
          </h1>
          <p className="text-sm font-semibold text-[#17281e]">
            {SCHOOL_INFO.name}
          </p>
          <p className="text-[11px] text-[#526358]">{SCHOOL_INFO.address}</p>
        </div>
        <div className="flex justify-between text-[11px] mb-3">
          <span>Periode: {periodLabel}</span>
          <span>
            Dicetak oleh: {profile?.displayName || '-'} · Total: {filtered.length} jurnal
          </span>
        </div>
        <table className="print-table">
          <thead>
            <tr>
              <th>No</th>
              <th>Tanggal</th>
              <th>Kelas</th>
              <th>Mata Pelajaran</th>
              <th>Guru</th>
              <th>Materi</th>
              <th>Kegiatan Pembelajaran</th>
              <th>Media</th>
              <th>Metode</th>
              <th>Kendala</th>
              <th>Tindak Lanjut</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((item, idx) => (
              <tr key={item.id}>
                <td>{idx + 1}</td>
                <td>{formatTanggal(item.tanggal)}</td>
                <td>{item.kelasNama}</td>
                <td>{item.mapelNama}</td>
                <td>{item.guruNama}</td>
                <td>{item.materi}</td>
                <td>{item.kegiatanPembelajaran}</td>
                <td>{item.media || '-'}</td>
                <td>{item.metode || '-'}</td>
                <td>{item.kendala || '-'}</td>
                <td>{item.tindakLanjut || '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-8 grid grid-cols-2 text-center text-[11px]">
          <div>
            <p>Mengetahui,</p>
            <p className="font-semibold">Kepala Sekolah / Waka Kurikulum</p>
            <div className="h-14" />
            <p>(____________________________)</p>
          </div>
          <div>
            <p>Cirebon, {new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
            <p className="font-semibold">Guru / Pengajar</p>
            <div className="h-14" />
            <p>({profile?.displayName || '____________________________'})</p>
          </div>
        </div>
      </div>

      {/* Add / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Jurnal Mengajar' : 'Tambah Jurnal Mengajar'}
        subtitle="Lengkapi seluruh rincian pembelajaran agar mudah dipantau dan dievaluasi."
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#3b4d42] mb-1">
                Tanggal
              </label>
              <input
                type="date"
                required
                value={form.tanggal}
                onChange={(e) => setForm((p) => ({ ...p, tanggal: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-[#14532d]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#3b4d42] mb-1">
                Kelas
              </label>
              <select
                required
                value={form.kelasId}
                onChange={(e) => setForm((p) => ({ ...p, kelasId: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-[#14532d]/20 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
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
                required
                value={form.mapelId}
                onChange={(e) => setForm((p) => ({ ...p, mapelId: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-[#14532d]/20 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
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
            <label className="block text-xs font-medium text-[#3b4d42] mb-1">
              Materi Pembelajaran
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={MAX_LEN.jurnalMateri}
              placeholder="Contoh: Surah Al-Mulk ayat 1-10 / Operasi Hitung Pecahan"
              value={form.materi}
              onChange={(e) => setForm((p) => ({ ...p, materi: e.target.value }))}
              className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#3b4d42] mb-1">
              Kegiatan Pembelajaran
            </label>
            <textarea
              required
              minLength={3}
              maxLength={MAX_LEN.jurnalKegiatan}
              rows={3}
              placeholder="Ringkasan pembukaan, kegiatan inti, dan penutup..."
              value={form.kegiatanPembelajaran}
              onChange={(e) =>
                setForm((p) => ({ ...p, kegiatanPembelajaran: e.target.value }))
              }
              className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#3b4d42] mb-1">
                Media Pembelajaran
              </label>
              <input
                type="text"
                maxLength={MAX_LEN.jurnalMedia}
                placeholder="Contoh: Mushaf, Papan Tulis, Kartu Huruf"
                value={form.media}
                onChange={(e) => setForm((p) => ({ ...p, media: e.target.value }))}
                className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#3b4d42] mb-1">
                Metode Pembelajaran
              </label>
              <input
                type="text"
                maxLength={MAX_LEN.jurnalMetode}
                placeholder="Contoh: Talaqqi, Diskusi Kelompok, Tanya Jawab"
                value={form.metode}
                onChange={(e) => setForm((p) => ({ ...p, metode: e.target.value }))}
                className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#3b4d42] mb-1">
                Kendala
              </label>
              <textarea
                maxLength={MAX_LEN.jurnalKendala}
                rows={2}
                placeholder="Catat kendala kelas atau santri jika ada..."
                value={form.kendala}
                onChange={(e) => setForm((p) => ({ ...p, kendala: e.target.value }))}
                className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#3b4d42] mb-1">
                Tindak Lanjut
              </label>
              <textarea
                maxLength={MAX_LEN.jurnalTindakLanjut}
                rows={2}
                placeholder="Langkah perbaikan atau pendampingan berikutnya..."
                value={form.tindakLanjut}
                onChange={(e) =>
                  setForm((p) => ({ ...p, tindakLanjut: e.target.value }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-[#14532d]/10">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-[#14532d]/20 text-sm font-medium text-[#14532d] hover:bg-[#dcfce7]/50 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-lg bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-60 text-white text-sm font-medium cursor-pointer"
            >
              {saving ? 'Menyimpan...' : editing ? 'Perbarui Jurnal' : 'Simpan Jurnal'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Hapus Jurnal Mengajar"
        maxWidthClass="max-w-md"
      >
        <p className="text-sm text-[#3b4d42] leading-relaxed">
          Yakin ingin menghapus jurnal{' '}
          <strong className="text-[#14532d]">{deleteTarget?.materi}</strong> pada{' '}
          <span className="tabular-nums">{deleteTarget ? formatTanggal(deleteTarget.tanggal) : ''}</span>?
        </p>
        <div className="flex justify-end gap-3 mt-6">
          <button
            type="button"
            onClick={() => setDeleteTarget(null)}
            className="px-4 py-2 rounded-lg border border-[#14532d]/20 text-sm font-medium text-[#14532d] cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={() => void handleDelete()}
            className="px-4 py-2 rounded-lg bg-red-700 hover:bg-red-800 text-white text-sm font-medium cursor-pointer"
          >
            Ya, Hapus
          </button>
        </div>
      </Modal>
    </div>
  );
}
