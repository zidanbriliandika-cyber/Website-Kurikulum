import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Printer,
  Upload,
} from 'lucide-react';
import { SCHOOL_INFO } from '../../lib/constants';
import {
  downloadGuruExcelTemplate,
  getRowVal,
  parseExcelFile,
} from '../../lib/excelUtils';
import { isValidIndonesianPhone } from '../../lib/imageUtils';
import type {
  Gender,
  Guru,
  StatusKepegawaian,
  StatusSertifikasi,
  TeacherStatus,
} from '../../types';
import { BrandLogo } from '../BrandLogo';
import { Modal } from '../Modal';

interface GuruImportModalProps {
  open: boolean;
  onClose: () => void;
  existingGuru: Guru[];
  onImport: (rows: Array<Partial<Guru>>) => Promise<void>;
}

interface ParsedGuruRow {
  rowNum: number;
  data: Partial<Guru>;
  errors: string[];
}

export function GuruImportModal({
  open,
  onClose,
  existingGuru,
  onImport,
}: GuruImportModalProps) {
  const [rows, setRows] = useState<ParsedGuruRow[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const handleFile = async (file?: File | null) => {
    if (!file) return;
    setFileError(null);
    try {
      const raw = await parseExcelFile(file);
      const existingEmails = new Set(
        existingGuru.map((g) => (g.email || '').trim().toLowerCase()).filter(Boolean),
      );
      const existingNips = new Set(
        existingGuru.map((g) => (g.nip || '').trim()).filter(Boolean),
      );
      const existingNuptks = new Set(
        existingGuru.map((g) => (g.nuptk || '').trim()).filter(Boolean),
      );
      const seenEmails = new Set<string>();
      const seenNips = new Set<string>();
      const seenNuptks = new Set<string>();

      const validated: ParsedGuruRow[] = raw.map((r, idx) => {
        const errors: string[] = [];
        const nama = getRowVal(r, ['Nama Lengkap', 'Nama']);
        const email = getRowVal(r, ['Email']).toLowerCase();
        const nip = getRowVal(r, ['NIP']).replace(/\s+/g, '');
        const nuptk = getRowVal(r, ['NUPTK']).replace(/\s+/g, '');
        const nik = getRowVal(r, ['NIK']).replace(/\s+/g, '');
        const noHp = getRowVal(r, ['No HP', 'WhatsApp', 'HP']);
        const jkRaw = getRowVal(r, ['Jenis Kelamin', 'JK', 'L/P']).toUpperCase();
        const jk: Gender = jkRaw.startsWith('P') ? 'P' : 'L';
        const kepegRaw = getRowVal(r, ['Status Kepegawaian']).toUpperCase();
        const statusKepegawaian: StatusKepegawaian = (
          ['PNS', 'PPPK', 'GTY', 'GTT', 'HONORER'].includes(kepegRaw)
            ? kepegRaw === 'HONORER'
              ? 'Honorer'
              : kepegRaw
            : 'GTY'
        ) as StatusKepegawaian;
        const sertRaw = getRowVal(r, ['Sertifikasi']).toLowerCase();
        const statusSertifikasi: StatusSertifikasi = sertRaw.startsWith('s')
          ? 'Sudah'
          : 'Belum';
        const statusRaw = getRowVal(r, ['Status (aktif', 'Status']).toLowerCase();
        const status: TeacherStatus = statusRaw.includes('non') ? 'nonaktif' : 'aktif';
        const mapelRaw = getRowVal(r, ['Mapel Diampu', 'Mapel']);
        const mapelDiampu = mapelRaw
          ? mapelRaw
              .split(',')
              .map((m) => m.trim())
              .filter(Boolean)
          : [];

        if (!nama) errors.push('Nama kosong');
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          errors.push('Email tidak valid');
        } else if (existingEmails.has(email)) {
          errors.push('Email sudah terdaftar');
        } else if (seenEmails.has(email)) {
          errors.push('Email ganda di file');
        }
        if (email) seenEmails.add(email);

        if (nip) {
          if (!/^\d+$/.test(nip)) errors.push('NIP harus angka');
          else if (existingNips.has(nip)) errors.push('NIP sudah terdaftar');
          else if (seenNips.has(nip)) errors.push('NIP ganda di file');
          seenNips.add(nip);
        }
        if (nuptk) {
          if (!/^\d+$/.test(nuptk)) errors.push('NUPTK harus angka');
          else if (existingNuptks.has(nuptk)) errors.push('NUPTK sudah terdaftar');
          else if (seenNuptks.has(nuptk)) errors.push('NUPTK ganda di file');
          seenNuptks.add(nuptk);
        }
        if (nik && !/^\d{16}$/.test(nik)) errors.push('NIK harus 16 digit');
        if (noHp && !isValidIndonesianPhone(noHp)) errors.push('Format No HP salah');

        return {
          rowNum: idx + 2,
          errors,
          data: {
            nama,
            jenisKelamin: jk,
            nik,
            nip,
            nuptk,
            email,
            noHp,
            tempatLahir: getRowVal(r, ['Tempat Lahir']),
            tanggalLahir: getRowVal(r, ['Tanggal Lahir']),
            agama: getRowVal(r, ['Agama']) || 'Islam',
            alamat: getRowVal(r, ['Alamat']),
            statusKepegawaian,
            jabatan: getRowVal(r, ['Jabatan']) || 'Guru Mapel',
            tmt: getRowVal(r, ['TMT']),
            golongan: getRowVal(r, ['Golongan']),
            statusSertifikasi,
            noSertifikat: getRowVal(r, ['No Sertifikat']),
            pendidikanTerakhir: getRowVal(r, ['Pendidikan Terakhir', 'Pendidikan']),
            jurusan: getRowVal(r, ['Jurusan']),
            perguruanTinggi: getRowVal(r, ['Perguruan Tinggi']),
            tahunLulus: getRowVal(r, ['Tahun Lulus']),
            mapelDiampu,
            mapelUtama: mapelDiampu[0] || '',
            tugasTambahan: getRowVal(r, ['Tugas Tambahan']),
            status,
            catatan: getRowVal(r, ['Catatan']),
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
      title="Import Excel Data Guru"
      subtitle="Unduh template resmi, unggah berkas .xlsx/.csv, lalu periksa validasi email, NIP, dan NUPTK sebelum mengimpor."
      maxWidthClass="max-w-4xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-[#f8faf5] border border-[#14532d]/12">
          <div className="flex items-center gap-2.5 text-sm text-[#14532d]">
            <FileSpreadsheet className="h-5 w-5 text-[#16a34a]" />
            <span>Email guru akan otomatis terdaftar sebagai izin login Google.</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={downloadGuruExcelTemplate}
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
                  {invalidCount} baris bermasalah (dilewati)
                </span>
              )}
            </div>

            <div className="max-h-72 overflow-auto rounded-xl border border-[#14532d]/15">
              <table className="w-full text-xs">
                <thead className="bg-[#eefbf3] text-[#14532d] sticky top-0">
                  <tr>
                    <th className="px-3 py-2 text-left">Baris</th>
                    <th className="px-3 py-2 text-left">Nama</th>
                    <th className="px-3 py-2 text-left">Email</th>
                    <th className="px-3 py-2 text-left">NIP/NUPTK</th>
                    <th className="px-3 py-2 text-left">Jabatan</th>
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
                        <td className="px-3 py-2 font-medium">{r.data.nama || '-'}</td>
                        <td className="px-3 py-2">{r.data.email || '-'}</td>
                        <td className="px-3 py-2 tabular-nums">
                          {r.data.nip || r.data.nuptk || '-'}
                        </td>
                        <td className="px-3 py-2">{r.data.jabatan || '-'}</td>
                        <td className="px-3 py-2">
                          {hasErr ? (
                            <span className="font-semibold text-red-700">
                              {r.errors.join(', ')}
                            </span>
                          ) : (
                            <span className="font-semibold text-[#15803d]">
                              Siap diimpor
                            </span>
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
            {importing ? 'Mengimpor...' : `Import ${validRows.length} Data Valid`}
          </button>
        </div>
      </div>
    </Modal>
  );
}

interface GuruRosterPrintModalProps {
  open: boolean;
  onClose: () => void;
  guruList: Guru[];
}

export function GuruRosterPrintModal({
  open,
  onClose,
  guruList,
}: GuruRosterPrintModalProps) {
  const todayText = new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Cetak Daftar Guru & Pegawai"
      subtitle="Dilengkapi kop surat resmi sekolah dan kolom tanda tangan."
      maxWidthClass="max-w-5xl"
    >
      <div className="space-y-4">
        <div className="no-print flex justify-end">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#14532d] hover:bg-[#0f3f22] text-white text-sm font-semibold cursor-pointer"
          >
            <Printer className="h-4 w-4" />
            Cetak Daftar Guru
          </button>
        </div>

        <div className="bg-white border border-[#14532d]/15 rounded-xl p-6 print:border-0 print:p-0">
          <div className="flex items-center gap-4 border-b-2 border-[#14532d] pb-3 mb-4">
            <BrandLogo size="md" />
            <div className="text-center flex-1">
              <p className="font-display text-lg font-bold text-[#14532d] uppercase">
                {SCHOOL_INFO.name}
              </p>
              <p className="text-xs text-[#3b4d42]">{SCHOOL_INFO.address}</p>
              <p className="text-[11px] text-[#526358]">
                Telp: {SCHOOL_INFO.phone} &middot; Email: {SCHOOL_INFO.email}
              </p>
            </div>
          </div>

          <div className="text-center mb-4">
            <h3 className="font-display text-base font-bold text-[#14532d] uppercase">
              DAFTAR GURU &amp; PEGAWAI
            </h3>
            <p className="text-xs text-[#526358]">
              Jumlah: {guruList.length} Orang
            </p>
          </div>

          <table className="print-table w-full text-xs border-collapse border border-[#14532d]/40">
            <thead>
              <tr className="bg-[#dcfce7] text-[#14532d]">
                <th className="border border-[#14532d]/40 px-2 py-2 text-center w-9">No</th>
                <th className="border border-[#14532d]/40 px-2 py-2 text-left">Nama Lengkap</th>
                <th className="border border-[#14532d]/40 px-2 py-2 text-left">NIP / NUPTK</th>
                <th className="border border-[#14532d]/40 px-2 py-2 text-left">Jabatan</th>
                <th className="border border-[#14532d]/40 px-2 py-2 text-left">Mata Pelajaran</th>
                <th className="border border-[#14532d]/40 px-2 py-2 text-center">Status</th>
                <th className="border border-[#14532d]/40 px-2 py-2 text-left">No. HP</th>
              </tr>
            </thead>
            <tbody>
              {guruList.map((g, idx) => (
                <tr key={g.id} className={idx % 2 === 1 ? 'bg-[#f8faf5]' : ''}>
                  <td className="border border-[#14532d]/30 px-2 py-1.5 text-center tabular-nums">
                    {idx + 1}
                  </td>
                  <td className="border border-[#14532d]/30 px-2 py-1.5 font-medium">
                    {g.nama}
                  </td>
                  <td className="border border-[#14532d]/30 px-2 py-1.5 tabular-nums">
                    {g.nip || g.nuptk || '-'}
                  </td>
                  <td className="border border-[#14532d]/30 px-2 py-1.5">{g.jabatan}</td>
                  <td className="border border-[#14532d]/30 px-2 py-1.5">
                    {g.mapelDiampu && g.mapelDiampu.length > 0
                      ? g.mapelDiampu.join(', ')
                      : g.mapelUtama || '-'}
                  </td>
                  <td className="border border-[#14532d]/30 px-2 py-1.5 text-center">
                    {g.statusKepegawaian || '-'} ({g.status === 'aktif' ? 'Aktif' : 'Nonaktif'})
                  </td>
                  <td className="border border-[#14532d]/30 px-2 py-1.5 tabular-nums">
                    {g.noHp || '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-8 grid grid-cols-2 text-xs text-center">
            <div>
              <p>Mengetahui,</p>
              <p className="font-semibold">Kepala Sekolah</p>
              <div className="h-14" />
              <p className="font-semibold underline">___________________________</p>
            </div>
            <div>
              <p>Cirebon, {todayText}</p>
              <p className="font-semibold">Admin Kurikulum</p>
              <div className="h-14" />
              <p className="font-semibold underline">___________________________</p>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
