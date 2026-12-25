import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'pending' | 'admin' | 'kepala_sekolah' | 'guru';
export type UserStatus = 'pending' | 'active' | 'disabled';
export type AcademicStatus = 'aktif' | 'arsip';
export type SemesterName = 'Ganjil' | 'Genap';
export type Gender = 'L' | 'P';
export type TeacherStatus = 'aktif' | 'nonaktif';
export type StudentStatus = 'aktif' | 'lulus' | 'pindah' | 'keluar';
export type StatusKepegawaian = 'PNS' | 'PPPK' | 'GTY' | 'GTT' | 'Honorer';
export type StatusSertifikasi = 'Sudah' | 'Belum';
export type SubjectGroup = 'Diniyah' | 'Tahfidz' | 'Umum' | 'Muatan Lokal';
export type AnnouncementCategory = 'Akademik' | 'Kurikulum' | 'Pesantren' | 'Umum';
export type AttendanceStatus = 'H' | 'I' | 'S' | 'A';
export type GradePredikat = 'A' | 'B' | 'C' | 'D';
export type SubmissionStatus = 'sudah' | 'belum' | 'terlambat';
export type PerangkatJenis =
  | 'Modul Ajar/RPM'
  | 'ATP'
  | 'Program Tahunan'
  | 'Program Semester';
export type PerangkatStatus = 'belum' | 'dikumpulkan' | 'disetujui' | 'revisi';
export type HariKerja = 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu';
export type KehadiranGuruStatus = 'Hadir' | 'Izin' | 'Sakit' | 'Dinas' | 'Alpa';
export type AspekPerkembangan = 'Akademik' | 'Akhlak' | 'Ibadah';
export type PengingatKategori =
  | 'Jurnal Mengajar'
  | 'Absensi Santri'
  | 'Input Nilai'
  | 'Modul Ajar/RPM'
  | 'ATP'
  | 'Prota/Promes'
  | 'Umum';
export type ProgramPeriode = 'Harian' | 'Mingguan' | 'Bulanan' | 'Tahunan';
export type ProgramStatus = 'Direncanakan' | 'Berjalan' | 'Selesai';
export type ModulFase = 'Fase A' | 'Fase B' | 'Fase C' | 'Umum';
export type ModulSemester = 'Ganjil' | 'Genap' | 'Ganjil & Genap';
export type Kelas6StatusLulus = 'Aktif' | 'Lulus' | 'Tidak Lulus';
export type Kelas6IjazahStatus = 'Belum' | 'Sudah';
export type Kelas6TabKey =
  | 'santri'
  | 'nilai-us'
  | 'nilai-tka'
  | 'lulusan'
  | 'melanjutkan'
  | 'ijazah';

export type SantriHistoryJenis =
  | 'masuk'
  | 'naik_kelas'
  | 'pindah_kelas'
  | 'mutasi'
  | 'keluar'
  | 'lulus';

export type ActivityEntityType = 'santri' | 'guru' | 'user' | 'kelas' | 'pengaturan';
export type ActivityAction =
  | 'create'
  | 'update'
  | 'delete'
  | 'restore'
  | 'hard_delete'
  | 'status_change'
  | 'bulk_move'
  | 'import'
  | 'role_change'
  | 'consent'
  | 'photo_upload';

export const DATA_CONSENT_VERSION = '2026.1';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  role: UserRole;
  status: UserStatus;
  nip?: string;
  noHp?: string;
  jabatan?: string;
  catatanAdmin?: string;
  guruId?: string;
  guruInviteHash?: string;
  assignedKelasIds?: string[];
  consentAcceptedAt?: Timestamp;
  consentVersion?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PublicStats {
  totalSantri: number;
  totalGuru: number;
  totalKelas: number;
  totalMapel: number;
  tahunAjaranAktif: string;
  semesterAktif: string;
  updatedAt?: Timestamp;
}

export interface Announcement {
  id: string;
  judul: string;
  isi: string;
  tanggal: string;
  kategori: AnnouncementCategory;
  aktif: boolean;
  authorId: string;
  authorName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TahunAjaran {
  id: string;
  nama: string;
  status: AcademicStatus;
  tanggalMulai?: string;
  tanggalSelesai?: string;
  keterangan?: string;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Semester {
  id: string;
  nama: SemesterName;
  tahunAjaranId: string;
  tahunAjaranNama: string;
  status: AcademicStatus;
  tanggalMulai?: string;
  tanggalSelesai?: string;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Kelas {
  id: string;
  nama: string;
  tingkat: number;
  waliKelasId?: string;
  waliKelasNama?: string;
  tahunAjaranId?: string;
  tahunAjaranNama?: string;
  kapasitas: number;
  ruangan?: string;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface MataPelajaran {
  id: string;
  kode: string;
  nama: string;
  kelompok: SubjectGroup;
  kkm: number;
  jamPerMinggu: number;
  tingkat?: string;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface RiwayatPelatihan {
  nama: string;
  penyelenggara: string;
  tahun: string;
}

/** Non-sensitive teacher directory fields readable by approved staff */
export interface Guru {
  id: string;
  nama: string;
  jenisKelamin: Gender;
  jabatan: string;
  mapelUtama?: string;
  mapelDiampu?: string[];
  kelasDiampuIds?: string[];
  kelasDiampuNames?: string[];
  waliKelasId?: string;
  waliKelasNama?: string;
  tugasTambahan?: string;
  foto?: string;
  status: TeacherStatus;
  userUid?: string;
  deletedAt?: Timestamp | null;
  deletedBy?: string;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
  // Legacy / joined PII fields (only populated for Admin/Kepala or self!)
  nip?: string;
  nuptk?: string;
  nik?: string;
  email?: string;
  noHp?: string;
  tempatLahir?: string;
  tanggalLahir?: string;
  agama?: string;
  alamat?: string;
  statusKepegawaian?: StatusKepegawaian;
  tmt?: string;
  golongan?: string;
  statusSertifikasi?: StatusSertifikasi;
  noSertifikat?: string;
  pendidikanTerakhir?: string;
  jurusan?: string;
  perguruanTinggi?: string;
  tahunLulus?: string;
  riwayatPelatihan?: RiwayatPelatihan[];
  catatan?: string;
}

/** Sensitive teacher PII & employment fields isolated in /guruPii/{id} */
export interface GuruPii {
  id: string;
  guruId: string;
  userUid?: string;
  nik?: string;
  nip?: string;
  nuptk?: string;
  email?: string;
  noHp?: string;
  tempatLahir?: string;
  tanggalLahir?: string;
  agama?: string;
  alamat?: string;
  statusKepegawaian?: StatusKepegawaian;
  tmt?: string;
  golongan?: string;
  statusSertifikasi?: StatusSertifikasi;
  noSertifikat?: string;
  pendidikanTerakhir?: string;
  jurusan?: string;
  perguruanTinggi?: string;
  tahunLulus?: string;
  riwayatPelatihan?: RiwayatPelatihan[];
  catatan?: string;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

/** Minimal email-hash lookup so a brand-new Google user can auto-link as Guru without listing /guru */
export interface GuruEmailInvite {
  id: string;
  guruId: string;
  email: string;
  assignedKelasIds: string[];
  active: boolean;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

/** Non-sensitive student roster fields (class-scoped for Guru!) */
export interface Santri {
  id: string;
  nis: string;
  nama: string;
  jenisKelamin: Gender;
  kelasId?: string;
  kelasNama?: string;
  tingkat: number;
  tahunMasuk?: string;
  foto?: string;
  targetHafalan?: string;
  status: StudentStatus;
  isDraft?: boolean;
  deletedAt?: Timestamp | null;
  deletedBy?: string;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
  // Joined PII fields (ONLY populated for Admin & Kepala Sekolah/Waka!)
  nisn?: string;
  nik?: string;
  namaPanggilan?: string;
  tempatLahir?: string;
  tanggalLahir?: string;
  agama?: string;
  anakKe?: string;
  jumlahSaudara?: string;
  alamat?: string;
  rtRw?: string;
  desa?: string;
  kecamatan?: string;
  kabupaten?: string;
  provinsi?: string;
  kodePos?: string;
  namaAyah?: string;
  pekerjaanAyah?: string;
  namaIbu?: string;
  pekerjaanIbu?: string;
  namaWali?: string;
  pekerjaanWali?: string;
  noHpWali?: string;
  penghasilan?: string;
  asalSekolah?: string;
  tanggalDiterima?: string;
  golonganDarah?: string;
  riwayatPenyakit?: string;
  catatanKhusus?: string;
}

/** Sensitive student PII isolated in /santriPii/{id} (Admin & Kepala Sekolah/Waka read only; Admin write) */
export interface SantriPii {
  id: string;
  santriId: string;
  nisn?: string;
  nik?: string;
  namaPanggilan?: string;
  tempatLahir?: string;
  tanggalLahir?: string;
  agama?: string;
  anakKe?: string;
  jumlahSaudara?: string;
  alamat?: string;
  rtRw?: string;
  desa?: string;
  kecamatan?: string;
  kabupaten?: string;
  provinsi?: string;
  kodePos?: string;
  namaAyah?: string;
  pekerjaanAyah?: string;
  namaIbu?: string;
  pekerjaanIbu?: string;
  namaWali?: string;
  pekerjaanWali?: string;
  noHpWali?: string;
  penghasilan?: string;
  asalSekolah?: string;
  tanggalDiterima?: string;
  golonganDarah?: string;
  riwayatPenyakit?: string;
  catatanKhusus?: string;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SantriKelasHistory {
  id: string;
  santriId: string;
  tahunAjaran: string;
  kelasId?: string;
  kelasNama: string;
  jenis: SantriHistoryJenis;
  tanggal: string;
  alasan?: string;
  sekolahTujuan?: string;
  ownerId: string;
  createdAt?: Timestamp;
}

export interface ActivityLog {
  id: string;
  entityType: ActivityEntityType;
  entityId: string;
  entityName: string;
  action: ActivityAction;
  summary: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  createdAt?: Timestamp;
}

export interface BebanMengajarSettings {
  minJam: number;
  maxJam: number;
  updatedBy?: string;
  updatedAt?: Timestamp;
}

export interface MonitoringNote {
  id: string;
  judul: string;
  isi: string;
  sasaran: string;
  authorId: string;
  authorName: string;
  authorRole: 'admin' | 'kepala_sekolah';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface JurnalMengajar {
  id: string;
  tanggal: string;
  kelasId: string;
  kelasNama: string;
  mapelId: string;
  mapelNama: string;
  materi: string;
  kegiatanPembelajaran: string;
  media?: string;
  metode?: string;
  kendala?: string;
  tindakLanjut?: string;
  guruUid: string;
  guruNama: string;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AbsensiSantri {
  id: string;
  tanggal: string;
  bulan: string;
  kelasId: string;
  kelasNama: string;
  mapelId: string;
  mapelNama: string;
  santriId: string;
  santriNis?: string;
  santriNama: string;
  status: AttendanceStatus;
  catatan?: string;
  guruUid: string;
  guruNama: string;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface BobotNilai {
  harian: number;
  tugas: number;
  pts: number;
  pas: number;
  updatedBy?: string;
  updatedAt?: Timestamp;
}

export interface NilaiSantri {
  id: string;
  semesterId: string;
  semesterNama: string;
  kelasId: string;
  kelasNama: string;
  mapelId: string;
  mapelNama: string;
  santriId: string;
  santriNis?: string;
  santriNama: string;
  harian: number;
  tugas: number;
  pts: number;
  pas: number;
  nilaiAkhir: number;
  predikat: GradePredikat;
  catatan?: string;
  guruUid: string;
  guruNama: string;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TugasSantri {
  id: string;
  judul: string;
  deskripsi?: string;
  kelasId: string;
  kelasNama: string;
  mapelId: string;
  mapelNama: string;
  tenggat: string;
  guruUid: string;
  guruNama: string;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PengumpulanTugas {
  id: string;
  tugasId: string;
  kelasId: string;
  santriId: string;
  santriNis?: string;
  santriNama: string;
  status: SubmissionStatus;
  tanggalKumpul?: string;
  catatan?: string;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PerangkatAjar {
  id: string;
  jenis: PerangkatJenis;
  judul: string;
  semesterId: string;
  semesterNama: string;
  mapelId: string;
  mapelNama: string;
  kelasInfo?: string;
  linkDrive?: string;
  status: PerangkatStatus;
  tanggalKumpul?: string;
  catatanReview?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  guruUid: string;
  guruNama: string;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface JadwalPelajaran {
  id: string;
  hari: HariKerja;
  jamKe: number;
  waktuMulai?: string;
  waktuSelesai?: string;
  kelasId: string;
  kelasNama: string;
  mapelId: string;
  mapelNama: string;
  guruId: string;
  guruNama: string;
  ruangan?: string;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface GuruPengganti {
  id: string;
  tanggal: string;
  hari: HariKerja;
  jadwalId: string;
  jamKe: number;
  kelasId: string;
  kelasNama: string;
  mapelId: string;
  mapelNama: string;
  guruBerhalanganId: string;
  guruBerhalanganNama: string;
  alasan: string;
  guruPenggantiId: string;
  guruPenggantiNama: string;
  catatan?: string;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface KehadiranGuruManual {
  id: string;
  tanggal: string;
  status: KehadiranGuruStatus;
  jamMengajar: number;
  keterangan?: string;
  guruUid: string;
  guruNama: string;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CatatanPerkembangan {
  id: string;
  tanggal: string;
  santriId: string;
  santriNis?: string;
  santriNama: string;
  kelasId?: string;
  kelasNama?: string;
  aspek: AspekPerkembangan;
  catatan: string;
  guruUid: string;
  guruNama: string;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PengingatAdministrasi {
  id: string;
  judul: string;
  kategori: PengingatKategori;
  tenggat: string;
  targetGuruUid?: string;
  targetGuruNama?: string;
  pesan?: string;
  selesai: boolean;
  authorId: string;
  authorName: string;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ProgramKurikulum {
  id: string;
  periode: ProgramPeriode;
  tanggalMulai: string;
  tanggalSelesai?: string;
  judul: string;
  penanggungJawab: string;
  deskripsi?: string;
  status: ProgramStatus;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface DatabaseModul {
  id: string;
  judul: string;
  mapelId?: string;
  mapelNama: string;
  kelas: string;
  fase: ModulFase;
  semester: ModulSemester;
  penyusun: string;
  tahun: string;
  linkBerkas: string;
  tags?: string;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Kelas6Santri {
  id: string;
  nama: string;
  nis: string;
  angkatan: string;
  statusLulus: Kelas6StatusLulus;
  tahunLulus?: string;
  sekolahTujuan?: string;
  jenjangTujuan?: string;
  tahunMelanjutkan?: string;
  ijazahStatus: Kelas6IjazahStatus;
  ijazahTanggal?: string;
  ijazahPengambil?: string;
  ijazahKeterangan?: string;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Kelas6SantriPii {
  id: string;
  santriId: string;
  angkatan: string;
  nisn?: string;
  alamat?: string;
  namaOrangTua?: string;
  pekerjaanOrangTua?: string;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Kelas6SantriCombined extends Kelas6Santri {
  nisn?: string;
  alamat?: string;
  namaOrangTua?: string;
  pekerjaanOrangTua?: string;
}

export interface Kelas6NilaiUjian {
  id: string;
  santriId: string;
  santriNis?: string;
  santriNama: string;
  angkatan: string;
  mapelNama: string;
  nilai: number;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type MenuKey =
  | 'dashboard'
  | 'data-santri'
  | 'data-guru'
  | 'profil-saya'
  | 'jurnal-mengajar'
  | 'absensi-santri'
  | 'input-nilai'
  | 'tugas-perangkat'
  | 'jadwal-pengganti'
  | 'administrasi-guru'
  | 'monitoring-administrasi'
  | 'program-kurikulum'
  | 'database-modul'
  | 'data-kelas-6'
  | 'pengaturan';

export type MasterTabKey =
  | 'tahun-ajaran'
  | 'semester'
  | 'kelas'
  | 'mata-pelajaran'
  | 'guru'
  | 'santri'
  | 'bobot-nilai'
  | 'beban-mengajar'
  | 'pengguna'
  | 'pengumuman'
  | 'log-aktivitas'
  | 'profil';

export const MAX_LEN = {
  displayName: 120,
  email: 160,
  photoURL: 500,
  fotoDataUrl: 80000,
  nip: 40,
  nuptk: 40,
  nik: 20,
  noHp: 30,
  jabatan: 100,
  catatanAdmin: 500,
  judulAnnouncement: 150,
  isiAnnouncement: 2000,
  tanggal: 30,
  tahunAjaranNama: 30,
  keterangan: 300,
  kelasNama: 60,
  ruangan: 60,
  mapelKode: 20,
  mapelNama: 100,
  tingkatText: 40,
  mapelUtama: 100,
  tugasTambahan: 200,
  nis: 30,
  nisn: 30,
  santriNama: 120,
  namaPanggilan: 60,
  tempatLahir: 80,
  agama: 30,
  anakKe: 10,
  jumlahSaudara: 10,
  namaWali: 120,
  pekerjaan: 100,
  penghasilan: 60,
  alamat: 300,
  rtRw: 20,
  wilayah: 80,
  kodePos: 12,
  asalSekolah: 120,
  golonganDarah: 10,
  riwayatPenyakit: 400,
  catatanKhusus: 500,
  targetHafalan: 80,
  golongan: 60,
  noSertifikat: 60,
  pendidikan: 60,
  jurusan: 100,
  perguruanTinggi: 120,
  tahun: 10,
  alasan: 300,
  sekolahTujuan: 160,
  noteJudul: 120,
  noteIsi: 1000,
  noteSasaran: 80,
  jurnalMateri: 200,
  jurnalKegiatan: 1500,
  jurnalMedia: 300,
  jurnalMetode: 300,
  jurnalKendala: 800,
  jurnalTindakLanjut: 800,
  absensiCatatan: 200,
  nilaiCatatan: 200,
  tugasJudul: 160,
  tugasDeskripsi: 1000,
  tugasCatatan: 200,
  perangkatJudul: 160,
  perangkatKelasInfo: 60,
  perangkatLink: 500,
  perangkatCatatanReview: 800,
  penggantiAlasan: 300,
  penggantiCatatan: 300,
  kehadiranKeterangan: 300,
  perkembanganCatatan: 1200,
  pengingatJudul: 160,
  pengingatPesan: 600,
  programJudul: 160,
  programPj: 120,
  programDeskripsi: 1200,
  modulJudul: 180,
  modulKelas: 60,
  modulPenyusun: 120,
  modulTahun: 20,
  modulLink: 500,
  modulTags: 250,
  k6Angkatan: 20,
  k6Tahun: 10,
  k6SekolahTujuan: 160,
  k6Jenjang: 40,
  k6Pengambil: 120,
  k6Keterangan: 300,
  k6Pekerjaan: 100,
  logSummary: 400,
} as const;
