import * as XLSX from 'xlsx';

export function exportRowsToExcel(
  filename: string,
  sheetName: string,
  rows: Array<Record<string, string | number | boolean | null | undefined>>,
): void {
  const ws = XLSX.utils.json_to_sheet(rows);
  const colKeys = rows.length > 0 ? Object.keys(rows[0]) : [];
  if (colKeys.length > 0) {
    ws['!cols'] = colKeys.map((k) => {
      const maxLen = Math.max(
        k.length,
        ...rows.map((r) => String(r[k] ?? '').length),
      );
      return { wch: Math.min(40, Math.max(12, maxLen + 3)) };
    });
  }
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

export async function parseExcelFile(
  file: File,
): Promise<Array<Record<string, string>>> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = wb.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('Berkas Excel tidak memiliki lembar kerja (sheet).');
  }
  const ws = wb.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, {
    defval: '',
    raw: false,
  });
  return rawRows.map((row) => {
    const clean: Record<string, string> = {};
    Object.entries(row).forEach(([k, v]) => {
      clean[k.trim()] = String(v ?? '').trim();
    });
    return clean;
  });
}

export const SANTRI_TEMPLATE_HEADERS = [
  'NIS',
  'NISN',
  'NIK',
  'Nama Lengkap',
  'Nama Panggilan',
  'Jenis Kelamin (L/P)',
  'Kelas',
  'Tingkat (1-6)',
  'Tahun Masuk',
  'Status (aktif/lulus/pindah/keluar)',
  'Tempat Lahir',
  'Tanggal Lahir (YYYY-MM-DD)',
  'Agama',
  'Anak Ke',
  'Jumlah Saudara',
  'Alamat',
  'RT/RW',
  'Desa/Kelurahan',
  'Kecamatan',
  'Kabupaten/Kota',
  'Provinsi',
  'Kode Pos',
  'No HP/WA Wali',
  'Nama Ayah',
  'Pekerjaan Ayah',
  'Nama Ibu',
  'Pekerjaan Ibu',
  'Nama Wali',
  'Pekerjaan Wali',
  'Penghasilan Orang Tua',
  'Asal Sekolah',
  'Tanggal Diterima (YYYY-MM-DD)',
  'Golongan Darah',
  'Riwayat Penyakit/Alergi',
  'Catatan Khusus',
];

export function downloadSantriExcelTemplate(): void {
  const sample: Record<string, string> = {
    NIS: '2025001',
    NISN: '0123456789',
    NIK: '3209010101150001',
    'Nama Lengkap': 'Muhammad Azzam Al Fatih',
    'Nama Panggilan': 'Azzam',
    'Jenis Kelamin (L/P)': 'L',
    Kelas: 'Kelas 1A',
    'Tingkat (1-6)': '1',
    'Tahun Masuk': '2025',
    'Status (aktif/lulus/pindah/keluar)': 'aktif',
    'Tempat Lahir': 'Cirebon',
    'Tanggal Lahir (YYYY-MM-DD)': '2018-05-12',
    Agama: 'Islam',
    'Anak Ke': '1',
    'Jumlah Saudara': '2',
    Alamat: 'Jl. Pangeran Cakrabuana No. 12',
    'RT/RW': '002/004',
    'Desa/Kelurahan': 'Sendang',
    Kecamatan: 'Sumber',
    'Kabupaten/Kota': 'Kab. Cirebon',
    Provinsi: 'Jawa Barat',
    'Kode Pos': '45611',
    'No HP/WA Wali': '081234567890',
    'Nama Ayah': 'Ahmad Fauzi',
    'Pekerjaan Ayah': 'Wiraswasta',
    'Nama Ibu': 'Siti Rahmah',
    'Pekerjaan Ibu': 'Ibu Rumah Tangga',
    'Nama Wali': '',
    'Pekerjaan Wali': '',
    'Penghasilan Orang Tua': 'Rp 3.000.000 - Rp 5.000.000',
    'Asal Sekolah': 'RA Al Bahjah',
    'Tanggal Diterima (YYYY-MM-DD)': '2025-07-14',
    'Golongan Darah': 'O',
    'Riwayat Penyakit/Alergi': '',
    'Catatan Khusus': '',
  };
  exportRowsToExcel('Template_Import_Santri_SDIQU.xlsx', 'Data Santri', [sample]);
}

export function downloadGuruExcelTemplate(): void {
  const sample: Record<string, string> = {
    'Nama Lengkap & Gelar': 'Ustadz Ahmad Hidayat, S.Pd.I',
    'Jenis Kelamin (L/P)': 'L',
    NIK: '3209011205900001',
    NIP: '199005122020011001',
    NUPTK: '1234567890123456',
    Email: 'ahmad.hidayat@sdiqu-albahjah.sch.id',
    'No HP/WA': '081234567891',
    'Tempat Lahir': 'Cirebon',
    'Tanggal Lahir (YYYY-MM-DD)': '1990-05-12',
    Agama: 'Islam',
    Alamat: 'Sendang, Sumber, Kab. Cirebon',
    'Status Kepegawaian (PNS/PPPK/GTY/GTT/Honorer)': 'GTY',
    Jabatan: 'Wali Kelas',
    'TMT (YYYY-MM-DD)': '2020-07-01',
    'Golongan/Pangkat': '',
    'Sertifikasi (Sudah/Belum)': 'Belum',
    'No Sertifikat Pendidik': '',
    'Pendidikan Terakhir': 'S1',
    Jurusan: 'Pendidikan Agama Islam',
    'Perguruan Tinggi': 'STAI Al Bahjah',
    'Tahun Lulus': '2014',
    'Mapel Diampu (pisahkan koma)': 'Tahfidz Al-Qur\'an, Fikih',
    'Tugas Tambahan': 'Koordinator Tahfidz',
    'Status (aktif/nonaktif)': 'aktif',
    Catatan: '',
  };
  exportRowsToExcel('Template_Import_Guru_SDIQU.xlsx', 'Data Guru', [sample]);
}

/**
 * Helper to look up a cell value by matching any of several header aliases (case-insensitive).
 */
export function getRowVal(row: Record<string, string>, aliases: string[]): string {
  const entries = Object.entries(row);
  for (const alias of aliases) {
    const target = alias.toLowerCase().trim();
    const found = entries.find(([k]) => k.toLowerCase().trim() === target);
    if (found && found[1]) return found[1].trim();
  }
  for (const alias of aliases) {
    const target = alias.toLowerCase().trim();
    const found = entries.find(([k]) => k.toLowerCase().trim().includes(target));
    if (found && found[1]) return found[1].trim();
  }
  return '';
}
