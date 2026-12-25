import type { MenuKey, UserRole } from '../types';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'zidanbriliandika@students.staialbahjah.ac.id';

export const SCHOOL_INFO = {
  name: 'SDIQU Al Bahjah Cirebon',
  shortName: 'SIM Kurikulum',
  fullTitle: 'SIM KURIKULUM SDIQU AL BAHJAH CIREBON',
  subtitle: 'Sistem Informasi Kurikulum dan Administrasi Guru',
  address: 'Jl. Pangeran Cakrabuana No. 179, Sendang, Sumber, Kab. Cirebon, Jawa Barat 45611',
  phone: '(0231) 321456',
  email: 'kurikulum@sdiqu-albahjah.sch.id',
  motto: 'Mencetak Generasi Qurani, Berakhlakul Karimah, dan Unggul dalam Ilmu',
  heroImage: '/src/assets/images/hero_school_campus_1797827837175.jpg',
  logoImage: '/src/assets/images/school_emblem_logo_1797827837059.jpg',
  studyHallImage: '/src/assets/images/learning_tahfidz_scene_1797827839274.jpg',
} as const;

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Admin',
  kepala_sekolah: 'Kepala Sekolah / Waka Kurikulum',
  guru: 'Guru',
  pending: 'Menunggu Persetujuan',
};

export interface MenuItem {
  key: MenuKey;
  label: string;
  description: string;
  group: 'Utama' | 'Pembelajaran' | 'Kurikulum' | 'Sistem';
  comingSoon?: boolean;
}

export const SIDEBAR_MENUS: MenuItem[] = [
  {
    key: 'dashboard',
    label: 'Dashboard',
    description: 'Ringkasan akademik, statistik santri, catatan monitoring, dan pengumuman.',
    group: 'Utama',
  },
  {
    key: 'data-santri',
    label: 'Data Santri',
    description: 'Biodata lengkap santri, profil detail, mutasi/kenaikan kelas, import Excel, kartu QR, dan cetak.',
    group: 'Utama',
  },
  {
    key: 'data-guru',
    label: 'Data Guru',
    description: 'Direktori & biodata guru, kepegawaian, beban mengajar, import Excel, dan cetak (Admin & Pimpinan).',
    group: 'Utama',
  },
  {
    key: 'profil-saya',
    label: 'Profil Saya',
    description: 'Lihat dan perbarui foto, kontak, alamat, pendidikan, dan riwayat pelatihan pribadi.',
    group: 'Utama',
  },
  {
    key: 'jurnal-mengajar',
    label: 'Jurnal Mengajar',
    description: 'Pencatatan harian materi ajar, metode, media, kendala, dan tindak lanjut.',
    group: 'Pembelajaran',
  },
  {
    key: 'absensi-santri',
    label: 'Absensi Santri',
    description: 'Pencatatan kehadiran santri harian per kelas dan mapel beserta rekap otomatis.',
    group: 'Pembelajaran',
  },
  {
    key: 'input-nilai',
    label: 'Input Nilai',
    description: 'Pengelolaan nilai Harian, Tugas, PTS, PAS, nilai akhir otomatis, predikat, dan ranking kelas.',
    group: 'Pembelajaran',
  },
  {
    key: 'tugas-perangkat',
    label: 'Tugas & Perangkat Ajar',
    description: 'Pengumpulan tugas santri serta arsip Modul Ajar/RPM, ATP, Program Tahunan, dan Program Semester.',
    group: 'Pembelajaran',
  },
  {
    key: 'jadwal-pengganti',
    label: 'Jadwal & Guru Pengganti',
    description: 'Tabel jadwal pelajaran mingguan per kelas & guru, deteksi bentrok, serta riwayat dan rekap guru pengganti.',
    group: 'Pembelajaran',
  },
  {
    key: 'administrasi-guru',
    label: 'Administrasi Guru',
    description: 'Rekap kehadiran mengajar, daftar nilai, catatan perkembangan santri, dan pengingat batas pengumpulan.',
    group: 'Kurikulum',
  },
  {
    key: 'monitoring-administrasi',
    label: 'Monitoring Administrasi',
    description: 'Pemantauan kelengkapan administrasi semua guru, grafik persentase, catatan evaluasi, dan pengingat.',
    group: 'Kurikulum',
  },
  {
    key: 'program-kurikulum',
    label: 'Program Kurikulum',
    description: 'Agenda program kurikulum harian, mingguan, bulanan, dan tahunan lengkap dengan tampilan kalender.',
    group: 'Kurikulum',
  },
  {
    key: 'database-modul',
    label: 'Database Modul',
    description: 'Katalog modul ajar per mapel, kelas, fase, dan semester lengkap dengan pencarian, filter, dan tautan unduh.',
    group: 'Kurikulum',
  },
  {
    key: 'data-kelas-6',
    label: 'Data Kelas 6',
    description: 'Data santri kelas 6, rekap nilai US & TKA, lulusan, sekolah tujuan, dan pengambilan ijazah.',
    group: 'Kurikulum',
  },
  {
    key: 'pengaturan',
    label: 'Pengaturan',
    description: 'Data Master Akademik, Bobot Nilai, Beban Mengajar, Peran Pengguna, dan Log Aktivitas.',
    group: 'Sistem',
  },
];
