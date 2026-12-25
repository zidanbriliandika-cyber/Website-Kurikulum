import { useMemo, useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
} from 'lucide-react';
import { downloadCsv } from '../../lib/exportCsv';
import { parseDelimitedText, pickColumnValue } from '../../lib/parseCsv';
import { importKelas6SantriBatch } from '../../services/firestoreService';
import type { Kelas6IjazahStatus, Kelas6StatusLulus } from '../../types';
import { Modal } from '../Modal';

interface ImportSantriModalProps {
  open: boolean;
  onClose: () => void;
  existingIds: Set<string>;
  defaultAngkatan: string;
  onImported: () => Promise<void>;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

interface ParsedSantriRow {
  rowNum: number;
  nama: string;
  nis: string;
  angkatan: string;
  nisn: string;
  alamat: string;
  namaOrangTua: string;
  pekerjaanOrangTua: string;
  statusLulus: Kelas6StatusLulus;
  tahunLulus: string;
  sekolahTujuan: string;
  jenjangTujuan: string;
  tahunMelanjutkan: string;
  ijazahStatus: Kelas6IjazahStatus;
  ijazahTanggal: string;
  ijazahPengambil: string;
  ijazahKeterangan: string;
  valid: boolean;
  error?: string;
}

function normalizeStatusLulus(raw: string): Kelas6StatusLulus {
  const v = raw.toLowerCase().trim();
  if (v === 'lulus') return 'Lulus';
  if (v === 'tidak lulus' || v === 'tidak_lulus') return 'Tidak Lulus';
  return 'Aktif';
}

function normalizeIjazahStatus(raw: string): Kelas6IjazahStatus {
  const v = raw.toLowerCase().trim();
  if (v === 'sudah' || v === 'diambil' || v === 'sudah diambil') return 'Sudah';
  return 'Belum';
}

export function ImportSantriModal({
  open,
  onClose,
  existingIds,
  defaultAngkatan,
  onImported,
  onNotify,
}: ImportSantriModalProps) {
  const [fallbackAngkatan, setFallbackAngkatan] = useState(defaultAngkatan || String(new Date().getFullYear()));
  const [rawText, setRawText] = useState('');
  const [fileName, setFileName] = useState('');
  const [importing, setImporting] = useState(false);

  const parsedRows = useMemo<ParsedSantriRow[]>(() => {
    if (!rawText.trim()) return [];
    const { rows } = parseDelimitedText(rawText, 300);
    return rows.map((row, idx) => {
      const nama = pickColumnValue(row, ['nama', 'nama_santri', 'nama_lengkap', 'santri']);
      const nis = pickColumnValue(row, ['nis', 'no_induk', 'nomor_induk']);
      const angkatan =
        pickColumnValue(row, ['angkatan', 'tahun_angkatan', 'tahun_ajaran']) ||
        fallbackAngkatan.trim();
      const nisn = pickColumnValue(row, ['nisn']);
      const alamat = pickColumnValue(row, ['alamat', 'alamat_lengkap', 'domisili']);
      const namaOrangTua = pickColumnValue(row, [
        'nama_orang_tua',
        'orang_tua',
        'nama_ortu',
        'ortu',
        'nama_wali',
        'wali',
      ]);
      const pekerjaanOrangTua = pickColumnValue(row, [
        'pekerjaan_orang_tua',
        'pekerjaan_ortu',
        'pekerjaan_wali',
        'pekerjaan',
      ]);
      const statusLulus = normalizeStatusLulus(
        pickColumnValue(row, ['status_lulus', 'status_kelulusan', 'kelulusan', 'status']),
      );
      const tahunLulus = pickColumnValue(row, ['tahun_lulus', 'thn_lulus']);
      const sekolahTujuan = pickColumnValue(row, [
        'sekolah_tujuan',
        'pondok_tujuan',
        'sekolah_pondok_tujuan',
        'tujuan',
        'melanjutkan_ke',
      ]);
      const jenjangTujuan = pickColumnValue(row, ['jenjang_tujuan', 'jenjang']);
      const tahunMelanjutkan = pickColumnValue(row, ['tahun_melanjutkan', 'tahun_masuk']);
      const ijazahStatus = normalizeIjazahStatus(
        pickColumnValue(row, ['status_ijazah', 'ijazah_status', 'pengambilan_ijazah', 'ijazah']),
      );
      const ijazahTanggal = pickColumnValue(row, ['tanggal_ijazah', 'ijazah_tanggal', 'tgl_ambil']);
      const ijazahPengambil = pickColumnValue(row, ['nama_pengambil', 'pengambil_ijazah', 'pengambil']);
      const ijazahKeterangan = pickColumnValue(row, ['keterangan_ijazah', 'keterangan']);

      let error: string | undefined;
      if (nama.length < 2) error = 'Nama wajib diisi';
      else if (!nis) error = 'NIS wajib diisi';
      else if (angkatan.length < 4) error = 'Angkatan wajib diisi';

      return {
        rowNum: idx + 2,
        nama,
        nis,
        angkatan,
        nisn,
        alamat,
        namaOrangTua,
        pekerjaanOrangTua,
        statusLulus,
        tahunLulus,
        sekolahTujuan,
        jenjangTujuan,
        tahunMelanjutkan,
        ijazahStatus,
        ijazahTanggal,
        ijazahPengambil,
        ijazahKeterangan,
        valid: !error,
        error,
      };
    });
  }, [rawText, fallbackAngkatan]);

  const validRows = parsedRows.filter((r) => r.valid);
  const invalidCount = parsedRows.length - validRows.length;

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      onNotify('error', 'Ukuran file maksimal 2 MB.');
      e.target.value = '';
      return;
    }
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.csv') && !lower.endsWith('.tsv') && !lower.endsWith('.txt')) {
      onNotify(
        'error',
        'Simpan file Excel sebagai CSV UTF-8 (.csv) terlebih dahulu, atau tempel tabel Excel langsung di kotak teks.',
      );
      e.target.value = '';
      return;
    }
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      setRawText(typeof reader.result === 'string' ? reader.result : '');
    };
    reader.onerror = () => {
      onNotify('error', 'Gagal membaca file yang dipilih.');
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleDownloadTemplate = () => {
    downloadCsv(
      'template-data-santri-kelas-6.csv',
      [
        'Nama',
        'NIS',
        'NISN',
        'Angkatan',
        'Alamat',
        'Nama Orang Tua',
        'Pekerjaan Orang Tua',
        'Status Lulus',
        'Tahun Lulus',
        'Sekolah Tujuan',
        'Jenjang',
        'Tahun Melanjutkan',
        'Status Ijazah',
      ],
      [
        [
          'Ahmad Zaki Pratama',
          '2020001',
          '0131234567',
          fallbackAngkatan || '2026',
          'Jl. Sendang No. 12, Sumber, Cirebon',
          'Bapak Suryadi',
          'Wiraswasta',
          'Aktif',
          '',
          '',
          '',
          '',
          'Belum',
        ],
      ],
    );
    onNotify('success', 'Template CSV berhasil diunduh. Silakan buka di Microsoft Excel.');
  };

  const handleImport = async () => {
    if (validRows.length === 0) {
      onNotify('error', 'Belum ada baris data valid untuk diimpor.');
      return;
    }
    setImporting(true);
    try {
      const res = await importKelas6SantriBatch(
        validRows.map((r) => ({
          nama: r.nama,
          nis: r.nis,
          angkatan: r.angkatan,
          nisn: r.nisn,
          alamat: r.alamat,
          namaOrangTua: r.namaOrangTua,
          pekerjaanOrangTua: r.pekerjaanOrangTua,
          statusLulus: r.statusLulus,
          tahunLulus: r.tahunLulus,
          sekolahTujuan: r.sekolahTujuan,
          jenjangTujuan: r.jenjangTujuan,
          tahunMelanjutkan: r.tahunMelanjutkan,
          ijazahStatus: r.ijazahStatus,
          ijazahTanggal: r.ijazahTanggal,
          ijazahPengambil: r.ijazahPengambil,
          ijazahKeterangan: r.ijazahKeterangan,
        })),
        new Set(existingIds),
      );
      onNotify(
        'success',
        `Impor selesai: ${res.imported} santri baru ditambahkan, ${res.updated} santri diperbarui.`,
      );
      setRawText('');
      setFileName('');
      await onImported();
      onClose();
    } catch (error) {
      onNotify(
        'error',
        error instanceof Error ? error.message : 'Gagal mengimpor data santri.',
      );
    } finally {
      setImporting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !importing && onClose()}
      title="Import Data Santri Kelas 6 (CSV / Excel)"
      subtitle="Unggah file CSV hasil ekspor Excel atau tempel baris tabel langsung dari Microsoft Excel."
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-4">
        <div className="rounded-xl bg-[#f8faf5] border border-[#14532d]/15 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="text-xs text-[#526358] space-y-0.5">
            <p className="font-semibold text-[#14532d] flex items-center gap-1.5">
              <FileSpreadsheet className="h-4 w-4 text-[#16a34a]" />
              Format Kolom yang Didukung (maks. 300 baris)
            </p>
            <p>
              Wajib: <span className="font-medium text-[#1e2d24]">Nama, NIS</span>. Opsional:{' '}
              NISN, Angkatan, Alamat, Nama Orang Tua, Pekerjaan Orang Tua, Status Lulus, Tahun Lulus, Sekolah Tujuan, Jenjang, Status Ijazah.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-[#16a34a]/40 bg-white text-xs font-semibold text-[#14532d] hover:bg-[#dcfce7]/60 shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-[#16a34a]" />
            Unduh Template CSV
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#14532d] mb-1">
              Angkatan Default (jika kolom kosong)
            </label>
            <input
              type="text"
              value={fallbackAngkatan}
              onChange={(e) => setFallbackAngkatan(e.target.value)}
              placeholder="Contoh: 2026"
              className="w-full px-3.5 py-2 rounded-xl border border-[#14532d]/20 text-sm text-[#14532d] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 focus:border-[#16a34a]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#14532d] mb-1">
              Pilih File CSV / TSV
            </label>
            <label className="flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl border border-dashed border-[#16a34a]/50 bg-[#dcfce7]/25 text-xs font-semibold text-[#14532d] hover:bg-[#dcfce7]/50 cursor-pointer transition-colors">
              <Upload className="h-4 w-4 text-[#16a34a]" />
              <span className="truncate">{fileName || 'Pilih File (.csv / .tsv)'}</span>
              <input
                type="file"
                accept=".csv,.tsv,.txt"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#14532d] mb-1">
            Atau Tempel Data Langsung dari Excel (beserta baris judul kolom)
          </label>
          <textarea
            rows={4}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder={'Nama\tNIS\tNISN\tAngkatan\tAlamat\tNama Orang Tua\tPekerjaan Orang Tua\nMuhammad Ali\t2020002\t0139988776\t2026\tSumber, Cirebon\tBapak Hasan\tGuru'}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#14532d]/20 text-xs font-mono text-[#1e2d24] focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 focus:border-[#16a34a]"
          />
        </div>

        {parsedRows.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#14532d] inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-[#16a34a]" />
                {validRows.length} baris valid siap diimpor
              </span>
              {invalidCount > 0 && (
                <span className="font-medium text-amber-700 inline-flex items-center gap-1">
                  <AlertCircle className="h-3.5 w-3.5" />
                  {invalidCount} baris dilewati
                </span>
              )}
            </div>
            <div className="max-h-52 overflow-auto rounded-xl border border-[#14532d]/15">
              <table className="w-full text-left text-xs border-collapse table-zebra">
                <thead>
                  <tr className="bg-[#14532d] text-white">
                    <th className="py-2 px-2.5">#</th>
                    <th className="py-2 px-2.5">Nama</th>
                    <th className="py-2 px-2.5">NIS</th>
                    <th className="py-2 px-2.5">NISN</th>
                    <th className="py-2 px-2.5">Angkatan</th>
                    <th className="py-2 px-2.5">Orang Tua</th>
                    <th className="py-2 px-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#14532d]/10">
                  {parsedRows.slice(0, 50).map((r) => (
                    <tr key={`${r.rowNum}-${r.nis}`} className={r.valid ? '' : 'bg-red-50/70'}>
                      <td className="py-1.5 px-2.5 tabular-nums">{r.rowNum}</td>
                      <td className="py-1.5 px-2.5 font-medium">{r.nama || '-'}</td>
                      <td className="py-1.5 px-2.5 tabular-nums">{r.nis || '-'}</td>
                      <td className="py-1.5 px-2.5 tabular-nums">{r.nisn || '-'}</td>
                      <td className="py-1.5 px-2.5 tabular-nums">{r.angkatan || '-'}</td>
                      <td className="py-1.5 px-2.5">{r.namaOrangTua || '-'}</td>
                      <td className="py-1.5 px-2.5">
                        {r.valid ? (
                          <span className="text-[#15803d] font-medium">Siap</span>
                        ) : (
                          <span className="text-red-600 font-medium">{r.error}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {parsedRows.length > 50 && (
              <p className="text-[11px] text-[#526358]">
                Menampilkan 50 baris pertama dari {parsedRows.length} baris yang terbaca.
              </p>
            )}
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#14532d]/10">
          <button
            type="button"
            disabled={importing}
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-[#14532d]/20 text-sm font-medium text-[#526358] hover:bg-[#f8faf5] cursor-pointer disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={importing || validRows.length === 0}
            onClick={handleImport}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#16a34a] text-white text-sm font-semibold hover:bg-[#15803d] transition-colors cursor-pointer disabled:opacity-50"
          >
            <Upload className="h-4 w-4" />
            {importing ? 'Mengimpor...' : `Impor ${validRows.length} Santri`}
          </button>
        </div>
      </div>
    </Modal>
  );
}
