import { useState } from 'react';
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, Upload } from 'lucide-react';
import { downloadSantriExcelTemplate, getRowVal, parseExcelFile } from '../../lib/excelUtils';
import type { Gender, Kelas, Santri, StudentStatus } from '../../types';
import { Modal } from '../Modal';

interface SantriImportModalProps {
  open: boolean;
  onClose: () => void;
  existingSantri: Santri[];
  kelasList: Kelas[];
  onImport: (rows: Array<Partial<Santri>>) => Promise<void>;
}

interface ParsedRow {
  rowNum: number;
  data: Partial<Santri>;
  errors: string[];
}

export function SantriImportModal({
  open,
  onClose,
  existingSantri,
  kelasList,
  onImport,
}: SantriImportModalProps) {
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const handleFile = async (file?: File | null) => {
    if (!file) return;
    setFileError(null);
    try {
      const raw = await parseExcelFile(file);
      const existingNis = new Set(existingSantri.map((s) => s.nis.trim()));
      const existingNisn = new Set(
        existingSantri.map((s) => (s.nisn || '').trim()).filter(Boolean),
      );
      const seenNis = new Set<string>();
      const seenNisn = new Set<string>();

      const validated: ParsedRow[] = raw.map((r, idx) => {
        const errors: string[] = [];
        const nis = getRowVal(r, ['NIS']).replace(/\s+/g, '');
        const nisn = getRowVal(r, ['NISN']).replace(/\s+/g, '');
        const nik = getRowVal(r, ['NIK']).replace(/\s+/g, '');
        const nama = getRowVal(r, ['Nama Lengkap', 'Nama']);
        const jkRaw = getRowVal(r, ['Jenis Kelamin', 'JK', 'L/P']).toUpperCase();
        const jk: Gender = jkRaw.startsWith('P') ? 'P' : 'L';
        const kelasName = getRowVal(r, ['Kelas']);
        const tingkatRaw = Number(getRowVal(r, ['Tingkat']));
        const matchedKelas = kelasList.find(
          (k) => k.nama.toLowerCase() === kelasName.toLowerCase(),
        );
        const tingkat =
          matchedKelas?.tingkat ||
          (Number.isFinite(tingkatRaw) && tingkatRaw >= 1 && tingkatRaw <= 6
            ? Math.round(tingkatRaw)
            : 1);
        const statusRaw = getRowVal(r, ['Status']).toLowerCase();
        const status: StudentStatus = ['aktif', 'lulus', 'pindah', 'keluar'].includes(statusRaw)
          ? (statusRaw as StudentStatus)
          : 'aktif';

        if (!nama) errors.push('Nama kosong');
        if (!nis) errors.push('NIS kosong');
        else if (!/^\d+$/.test(nis)) errors.push('NIS harus angka');
        else if (existingNis.has(nis)) errors.push('NIS sudah terdaftar');
        else if (seenNis.has(nis)) errors.push('NIS ganda di file');
        if (nis) seenNis.add(nis);

        if (nisn) {
          if (!/^\d+$/.test(nisn)) errors.push('NISN harus angka');
          else if (existingNisn.has(nisn)) errors.push('NISN sudah terdaftar');
          else if (seenNisn.has(nisn)) errors.push('NISN ganda di file');
          seenNisn.add(nisn);
        }

        if (nik && !/^\d{16}$/.test(nik)) errors.push('NIK harus 16 digit');

        return {
          rowNum: idx + 2,
          errors,
          data: {
            nis,
            nisn,
            nik,
            nama,
            namaPanggilan: getRowVal(r, ['Nama Panggilan']),
            jenisKelamin: jk,
            kelasId: matchedKelas?.id || '',
            kelasNama: matchedKelas?.nama || kelasName || `Kelas ${tingkat}`,
            tingkat,
            tahunMasuk: getRowVal(r, ['Tahun Masuk']) || String(new Date().getFullYear()),
            status,
            tempatLahir: getRowVal(r, ['Tempat Lahir']),
            tanggalLahir: getRowVal(r, ['Tanggal Lahir']),
            agama: getRowVal(r, ['Agama']) || 'Islam',
            anakKe: getRowVal(r, ['Anak Ke']),
            jumlahSaudara: getRowVal(r, ['Jumlah Saudara']),
            alamat: getRowVal(r, ['Alamat']),
            rtRw: getRowVal(r, ['RT/RW']),
            desa: getRowVal(r, ['Desa']),
            kecamatan: getRowVal(r, ['Kecamatan']),
            kabupaten: getRowVal(r, ['Kabupaten']),
            provinsi: getRowVal(r, ['Provinsi']),
            kodePos: getRowVal(r, ['Kode Pos']),
            noHpWali: getRowVal(r, ['No HP', 'WA Wali']),
            namaAyah: getRowVal(r, ['Nama Ayah']),
            pekerjaanAyah: getRowVal(r, ['Pekerjaan Ayah']),
            namaIbu: getRowVal(r, ['Nama Ibu']),
            pekerjaanIbu: getRowVal(r, ['Pekerjaan Ibu']),
            namaWali: getRowVal(r, ['Nama Wali']),
            pekerjaanWali: getRowVal(r, ['Pekerjaan Wali']),
            penghasilan: getRowVal(r, ['Penghasilan']),
            asalSekolah: getRowVal(r, ['Asal Sekolah']),
            tanggalDiterima: getRowVal(r, ['Tanggal Diterima']),
            golonganDarah: getRowVal(r, ['Golongan Darah']),
            riwayatPenyakit: getRowVal(r, ['Riwayat Penyakit']),
            catatanKhusus: getRowVal(r, ['Catatan Khusus']),
            isDraft: !nisn,
          },
        };
      });

      setRows(validated);
    } catch (err) {
      setFileError(err instanceof Error ? err.message : 'Gagal membaca berkas Excel.');
      setRows([]);
    }
  };

  const validRows = rows.filter((r) => r.errors.length === 0);
  const invalidCount = rows.length - validRows.length;

  const handleConfirm = async () => {
    if (validRows.length === 0) return;
    setImporting(true);
    try {
      await onImport(validRows.map((r) => r.data));
      setRows([]);
      onClose();
    } finally {
      setImporting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !importing && onClose()}
      title="Import Excel Data Santri"
      subtitle="Unduh template resmi, unggah berkas .xlsx/.csv, lalu periksa validasi sebelum mengimpor."
      maxWidthClass="max-w-4xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-[#f8faf5] border border-[#14532d]/12">
          <div className="flex items-center gap-2.5 text-sm text-[#14532d]">
            <FileSpreadsheet className="h-5 w-5 text-[#16a34a]" />
            <span>Gunakan format kolom resmi agar validasi NIS/NISN berjalan akurat.</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={downloadSantriExcelTemplate}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#14532d]/20 bg-white hover:bg-[#dcfce7]/50 text-xs sm:text-sm font-semibold text-[#14532d] cursor-pointer"
            >
              <Download className="h-4 w-4" />
              Download Template
            </button>
            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-xs sm:text-sm font-semibold cursor-pointer">
              <Upload className="h-4 w-4" />
              Pilih File Excel/CSV
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={(e) => void handleFile(e.target.files?.[0])}
              />
            </label>
          </div>
        </div>

        {fileError && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-[#991b1b] flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {fileError}
          </div>
        )}

        {rows.length > 0 && (
          <>
            <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#15803d]">
                <CheckCircle2 className="h-4 w-4" />
                {validRows.length} baris valid
              </span>
              {invalidCount > 0 && (
                <span className="inline-flex items-center gap-1.5 font-semibold text-red-700">
                  <AlertCircle className="h-4 w-4" />
                  {invalidCount} baris bermasalah (ditandai merah &amp; dilewati)
                </span>
              )}
            </div>

            <div className="max-h-72 overflow-auto rounded-xl border border-[#14532d]/15">
              <table className="w-full text-xs">
                <thead className="bg-[#eefbf3] text-[#14532d] sticky top-0">
                  <tr>
                    <th className="px-3 py-2 text-left">Baris</th>
                    <th className="px-3 py-2 text-left">NIS</th>
                    <th className="px-3 py-2 text-left">NISN</th>
                    <th className="px-3 py-2 text-left">Nama</th>
                    <th className="px-3 py-2 text-left">Kelas</th>
                    <th className="px-3 py-2 text-left">Status Validasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#14532d]/10">
                  {rows.map((r) => {
                    const hasErr = r.errors.length > 0;
                    return (
                      <tr
                        key={r.rowNum}
                        className={hasErr ? 'bg-red-50 text-red-900' : 'bg-white'}
                      >
                        <td className="px-3 py-2 tabular-nums">{r.rowNum}</td>
                        <td className="px-3 py-2 tabular-nums">{r.data.nis || '-'}</td>
                        <td className="px-3 py-2 tabular-nums">{r.data.nisn || '-'}</td>
                        <td className="px-3 py-2 font-medium">{r.data.nama || '-'}</td>
                        <td className="px-3 py-2">{r.data.kelasNama || '-'}</td>
                        <td className="px-3 py-2">
                          {hasErr ? (
                            <span className="font-semibold text-red-700">
                              {r.errors.join(', ')}
                            </span>
                          ) : (
                            <span className="font-semibold text-[#15803d]">Siap diimpor</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        <div className="flex justify-end gap-2.5 pt-2">
          <button
            type="button"
            disabled={importing}
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-[#14532d]/20 text-sm font-medium text-[#526358] hover:bg-[#f8faf5] cursor-pointer"
          >
            Tutup
          </button>
          <button
            type="button"
            disabled={importing || validRows.length === 0}
            onClick={() => void handleConfirm()}
            className="px-5 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
          >
            {importing
              ? 'Mengimpor...'
              : `Import ${validRows.length} Data Valid`}
          </button>
        </div>
      </div>
    </Modal>
  );
}
