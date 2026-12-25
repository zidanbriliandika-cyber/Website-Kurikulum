import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  ExternalLink,
  FileText,
  Mail,
  Pencil,
  Phone,
  Printer,
  ShieldCheck,
  UserCheck,
  UserX,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { SCHOOL_INFO } from '../../lib/constants';
import { formatWhatsAppLink } from '../../lib/imageUtils';
import {
  fetchAbsensiForRecap,
  fetchAllNilaiForSummary,
  fetchAllUsers,
  fetchGuruPengganti,
  fetchJadwalPelajaran,
  fetchJurnalMengajar,
  fetchKehadiranGuruManual,
  fetchPerangkatAjar,
} from '../../services/firestoreService';
import {
  toggleGuruActiveStatus,
  updateLinkedGuruUserRole,
} from '../../services/peopleService';
import type {
  AbsensiSantri,
  Guru,
  GuruPengganti,
  HariKerja,
  JadwalPelajaran,
  JurnalMengajar,
  KehadiranGuruManual,
  NilaiSantri,
  PerangkatAjar,
  UserProfile,
  UserRole,
  UserStatus,
} from '../../types';
import { BrandLogo } from '../BrandLogo';

type DetailTab =
  | 'biodata'
  | 'penugasan'
  | 'kinerja'
  | 'kehadiran'
  | 'dokumen'
  | 'pelatihan';

interface GuruDetailPageProps {
  guru: Guru;
  onBack: () => void;
  onEdit: (guru: Guru) => void;
  onChanged: () => Promise<void>;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

const HARI_ORDER: HariKerja[] = [
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
];

const PERANGKAT_STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  belum: { label: 'Belum', cls: 'bg-gray-100 text-gray-700' },
  dikumpulkan: { label: 'Dikumpulkan', cls: 'bg-blue-50 text-blue-700' },
  disetujui: { label: 'Disetujui', cls: 'bg-[#dcfce7] text-[#14532d]' },
  revisi: { label: 'Perlu Revisi', cls: 'bg-amber-50 text-amber-800' },
};

const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Admin Sistem',
  kepala_sekolah: 'Kepala Sekolah / Waka Kurikulum',
  guru: 'Guru',
  pending: 'Menunggu Persetujuan',
};

export function GuruDetailPage({
  guru,
  onBack,
  onEdit,
  onChanged,
  onNotify,
}: GuruDetailPageProps) {
  const { isAdmin, actor } = useAuth();
  const [activeTab, setActiveTab] = useState<DetailTab>('biodata');
  const [loading, setLoading] = useState(true);
  const [jadwalList, setJadwalList] = useState<JadwalPelajaran[]>([]);
  const [penggantiList, setPenggantiList] = useState<GuruPengganti[]>([]);
  const [jurnalList, setJurnalList] = useState<JurnalMengajar[]>([]);
  const [absensiList, setAbsensiList] = useState<AbsensiSantri[]>([]);
  const [nilaiList, setNilaiList] = useState<NilaiSantri[]>([]);
  const [perangkatList, setPerangkatList] = useState<PerangkatAjar[]>([]);
  const [kehadiranManual, setKehadiranManual] = useState<KehadiranGuruManual[]>([]);
  const [usersList, setUsersList] = useState<UserProfile[]>([]);

  const [roleDraft, setRoleDraft] = useState<UserRole>('guru');
  const [statusDraft, setStatusDraft] = useState<UserStatus>('active');
  const [updatingAccount, setUpdatingAccount] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const [
          jadwal,
          pengganti,
          jurnal,
          absensi,
          nilai,
          perangkat,
          manual,
          users,
        ] = await Promise.all([
          fetchJadwalPelajaran().catch(() => []),
          fetchGuruPengganti().catch(() => []),
          fetchJurnalMengajar({ isLeaderOrAdmin: true, uid: actor.uid }).catch(() => []),
          fetchAbsensiForRecap().catch(() => []),
          fetchAllNilaiForSummary().catch(() => []),
          fetchPerangkatAjar({ isLeaderOrAdmin: true, uid: actor.uid }).catch(() => []),
          fetchKehadiranGuruManual({ isLeaderOrAdmin: true, uid: actor.uid }).catch(() => []),
          isAdmin ? fetchAllUsers().catch(() => []) : Promise.resolve([]),
        ]);
        if (!active) return;
        setJadwalList(jadwal);
        setPenggantiList(pengganti);
        setJurnalList(jurnal);
        setAbsensiList(absensi);
        setNilaiList(nilai);
        setPerangkatList(perangkat);
        setKehadiranManual(manual);
        setUsersList(users);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [actor.uid, isAdmin, guru.id]);

  const linkedUser = useMemo(() => {
    if (guru.userUid) {
      const byUid = usersList.find((u) => u.uid === guru.userUid);
      if (byUid) return byUid;
    }
    const emailLower = (guru.email || '').trim().toLowerCase();
    if (emailLower) {
      return usersList.find((u) => u.email.trim().toLowerCase() === emailLower) || null;
    }
    return null;
  }, [guru.email, guru.userUid, usersList]);

  useEffect(() => {
    if (linkedUser) {
      setRoleDraft(linkedUser.role === 'pending' ? 'guru' : linkedUser.role);
      setStatusDraft(linkedUser.status === 'disabled' ? 'disabled' : 'active');
    }
  }, [linkedUser]);

  const matchGuru = (ownerId?: string, guruUid?: string, guruNama?: string) => {
    if (guru.userUid && (ownerId === guru.userUid || guruUid === guru.userUid)) return true;
    return (
      Boolean(guruNama) &&
      guruNama!.trim().toLowerCase() === guru.nama.trim().toLowerCase()
    );
  };

  const myJadwal = useMemo(
    () =>
      jadwalList
        .filter((j) => j.guruId === guru.id || j.guruNama.toLowerCase() === guru.nama.toLowerCase())
        .sort((a, b) => HARI_ORDER.indexOf(a.hari) - HARI_ORDER.indexOf(b.hari) || a.jamKe - b.jamKe),
    [guru.id, guru.nama, jadwalList],
  );

  const myJurnal = useMemo(
    () => jurnalList.filter((j) => matchGuru(j.ownerId, j.guruUid, j.guruNama)),
    [jurnalList, guru.userUid, guru.nama],
  );

  const myAbsensi = useMemo(
    () => absensiList.filter((a) => matchGuru(a.ownerId, a.guruUid, a.guruNama)),
    [absensiList, guru.userUid, guru.nama],
  );

  const myNilai = useMemo(
    () => nilaiList.filter((n) => matchGuru(n.ownerId, n.guruUid, n.guruNama)),
    [nilaiList, guru.userUid, guru.nama],
  );

  const myPerangkat = useMemo(
    () => perangkatList.filter((p) => matchGuru(p.ownerId, p.guruUid, p.guruNama)),
    [perangkatList, guru.userUid, guru.nama],
  );

  const myManual = useMemo(
    () => kehadiranManual.filter((m) => matchGuru(m.ownerId, m.guruUid, m.guruNama)),
    [kehadiranManual, guru.userUid, guru.nama],
  );

  const kinerja = useMemo(() => {
    const hasJenis = (jenis: string) =>
      myPerangkat.some(
        (p) =>
          p.jenis === jenis &&
          (p.status === 'dikumpulkan' || p.status === 'disetujui'),
      );
    const items = [
      { label: 'Jurnal Mengajar', pct: myJurnal.length > 0 ? Math.min(100, myJurnal.length * 25) : 0, info: `${myJurnal.length} entri` },
      { label: 'Absensi Santri', pct: myAbsensi.length > 0 ? 100 : 0, info: `${myAbsensi.length} catatan` },
      { label: 'Input Nilai', pct: myNilai.length > 0 ? 100 : 0, info: `${myNilai.length} nilai` },
      { label: 'Modul Ajar / RPM', pct: hasJenis('Modul Ajar/RPM') ? 100 : 0, info: myPerangkat.filter((p) => p.jenis === 'Modul Ajar/RPM').length + ' berkas' },
      { label: 'ATP', pct: hasJenis('ATP') ? 100 : 0, info: myPerangkat.filter((p) => p.jenis === 'ATP').length + ' berkas' },
      { label: 'Prota / Promes', pct: hasJenis('Program Tahunan') && hasJenis('Program Semester') ? 100 : hasJenis('Program Tahunan') || hasJenis('Program Semester') ? 50 : 0, info: myPerangkat.filter((p) => p.jenis === 'Program Tahunan' || p.jenis === 'Program Semester').length + ' berkas' },
    ];
    const avg = Math.round(items.reduce((s, x) => s + x.pct, 0) / items.length);
    return { items, avg };
  }, [myAbsensi.length, myJurnal.length, myNilai.length, myPerangkat]);

  const kehadiranMonthly = useMemo(() => {
    const map = new Map<string, { bulan: string; jurnal: number; hadir: number; izin: number; sakit: number; dinas: number; alpa: number }>();
    myJurnal.forEach((j) => {
      const b = (j.tanggal || '').slice(0, 7) || 'Lainnya';
      const cur = map.get(b) || { bulan: b, jurnal: 0, hadir: 0, izin: 0, sakit: 0, dinas: 0, alpa: 0 };
      cur.jurnal += 1;
      cur.hadir += 1;
      map.set(b, cur);
    });
    myManual.forEach((m) => {
      const b = (m.tanggal || '').slice(0, 7) || 'Lainnya';
      const cur = map.get(b) || { bulan: b, jurnal: 0, hadir: 0, izin: 0, sakit: 0, dinas: 0, alpa: 0 };
      if (m.status === 'Hadir') cur.hadir += 1;
      else if (m.status === 'Izin') cur.izin += 1;
      else if (m.status === 'Sakit') cur.sakit += 1;
      else if (m.status === 'Dinas') cur.dinas += 1;
      else if (m.status === 'Alpa') cur.alpa += 1;
      map.set(b, cur);
    });
    return Array.from(map.values()).sort((a, b) => b.bulan.localeCompare(a.bulan));
  }, [myJurnal, myManual]);

  const menggantikanCount = useMemo(
    () => penggantiList.filter((p) => p.guruPenggantiId === guru.id || p.guruPenggantiNama === guru.nama).length,
    [guru.id, guru.nama, penggantiList],
  );
  const digantikanCount = useMemo(
    () => penggantiList.filter((p) => p.guruBerhalanganId === guru.id || p.guruBerhalanganNama === guru.nama).length,
    [guru.id, guru.nama, penggantiList],
  );

  const handleToggleActive = async () => {
    setUpdatingAccount(true);
    try {
      const next = guru.status === 'aktif' ? 'nonaktif' : 'aktif';
      await toggleGuruActiveStatus(guru, next, actor);
      onNotify(
        'success',
        next === 'aktif'
          ? `Akun ${guru.nama} berhasil diaktifkan kembali.`
          : `Guru ${guru.nama} dinonaktifkan. Riwayat jurnal dan nilai tetap tersimpan.`,
      );
      await onChanged();
    } catch {
      onNotify('error', 'Gagal mengubah status aktif guru.');
    } finally {
      setUpdatingAccount(false);
    }
  };

  const handleUpdateRole = async () => {
    if (!linkedUser) return;
    setUpdatingAccount(true);
    try {
      await updateLinkedGuruUserRole({
        guru,
        targetUser: linkedUser,
        role: roleDraft,
        status: statusDraft,
        actor,
      });
      const updated = await fetchAllUsers().catch(() => usersList);
      setUsersList(updated);
      onNotify('success', `Peran akun ${guru.nama} diperbarui menjadi ${ROLE_LABELS[roleDraft]}.`);
    } catch {
      onNotify('error', 'Gagal memperbarui peran akun guru.');
    } finally {
      setUpdatingAccount(false);
    }
  };

  const waUrl = formatWhatsAppLink(guru.noHp);
  const todayText = new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const tabs: Array<{ key: DetailTab; label: string }> = [
    { key: 'biodata', label: 'Biodata' },
    { key: 'penugasan', label: 'Penugasan' },
    { key: 'kinerja', label: 'Kinerja Administrasi' },
    { key: 'kehadiran', label: 'Kehadiran Mengajar' },
    { key: 'dokumen', label: 'Dokumen' },
    { key: 'pelatihan', label: 'Riwayat Pelatihan' },
  ];

  const pctColor = (pct: number) =>
    pct >= 80
      ? 'text-[#15803d] bg-[#dcfce7]'
      : pct >= 50
        ? 'text-amber-800 bg-amber-100'
        : 'text-red-700 bg-red-100';

  const row = (label: string, val?: string | null) => (
    <div className="flex flex-col sm:flex-row sm:items-start gap-1 py-2 border-b border-[#14532d]/8 last:border-0 text-sm">
      <span className="sm:w-52 text-xs font-medium text-[#526358] shrink-0">{label}</span>
      <span className="text-[#17281e] font-medium break-words">{val || '-'}</span>
    </div>
  );

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Screen Header */}
      <div className="no-print bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#14532d] hover:text-[#16a34a] cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            Kembali ke Daftar Guru
          </button>

          <div className="flex flex-wrap gap-2">
            {waUrl && (
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#16a34a]/30 bg-[#eefbf3] hover:bg-[#dcfce7] text-xs sm:text-sm font-semibold text-[#14532d]"
              >
                <Phone className="h-4 w-4 text-[#16a34a]" />
                WhatsApp
              </a>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#14532d]/20 bg-white hover:bg-[#f8faf5] text-xs sm:text-sm font-semibold text-[#14532d] cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              Cetak Biodata A4
            </button>
            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => onEdit(guru)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-xs sm:text-sm font-semibold cursor-pointer"
                >
                  <Pencil className="h-4 w-4" />
                  Edit Data
                </button>
                <button
                  type="button"
                  disabled={updatingAccount}
                  onClick={() => void handleToggleActive()}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer disabled:opacity-50 ${
                    guru.status === 'aktif'
                      ? 'border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                      : 'bg-[#14532d] text-white hover:bg-[#0f3f22]'
                  }`}
                >
                  {guru.status === 'aktif' ? (
                    <>
                      <UserX className="h-4 w-4" />
                      Nonaktifkan
                    </>
                  ) : (
                    <>
                      <UserCheck className="h-4 w-4" />
                      Aktifkan
                    </>
                  )}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Profile Banner */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-5">
          <div className="h-24 w-20 rounded-xl bg-[#dcfce7] border border-[#14532d]/15 overflow-hidden flex items-center justify-center shrink-0">
            {guru.foto ? (
              <img src={guru.foto} alt={guru.nama} className="h-full w-full object-cover" />
            ) : (
              <span className="font-display text-2xl font-bold text-[#14532d]">
                {guru.nama.slice(0, 1).toUpperCase()}
              </span>
            )}
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-display text-xl sm:text-2xl font-bold text-[#14532d]">
                {guru.nama}
              </h2>
              <span
                className={`px-2.5 py-0.5 rounded-md text-xs font-semibold ${
                  guru.status === 'aktif'
                    ? 'bg-[#dcfce7] text-[#14532d]'
                    : 'bg-gray-200 text-gray-700'
                }`}
              >
                {guru.status === 'aktif' ? 'Aktif' : 'Nonaktif'}
              </span>
              {guru.statusKepegawaian && (
                <span className="px-2.5 py-0.5 rounded-md text-xs font-semibold bg-[#fef3c7] text-[#92400e]">
                  {guru.statusKepegawaian}
                </span>
              )}
            </div>
            <p className="text-sm font-medium text-[#3b4d42] mt-1">{guru.jabatan}</p>
            <div className="flex flex-wrap gap-x-5 gap-y-1 mt-2 text-xs text-[#526358]">
              <span className="tabular-nums">NIP/NUPTK: {guru.nip || guru.nuptk || '-'}</span>
              {guru.email && (
                <span className="inline-flex items-center gap-1">
                  <Mail className="h-3.5 w-3.5 text-[#16a34a]" />
                  {guru.email}
                </span>
              )}
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Clock className="h-3.5 w-3.5 text-[#16a34a]" />
                {myJadwal.length} JP / minggu
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-1 gap-2 shrink-0 text-center sm:text-right">
            <div className="px-4 py-2 rounded-xl bg-[#f8faf5] border border-[#14532d]/10">
              <p className="text-[11px] text-[#526358]">Kelengkapan Admin</p>
              <p className={`mt-0.5 inline-block px-2 py-0.5 rounded text-sm font-bold tabular-nums ${pctColor(kinerja.avg)}`}>
                {kinerja.avg}%
              </p>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="mt-6 flex flex-wrap gap-1.5 border-b border-[#14532d]/10 pb-3">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key)}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium cursor-pointer transition-colors whitespace-nowrap ${
                activeTab === t.key
                  ? 'bg-[#14532d] text-white'
                  : 'bg-[#eefbf3] text-[#14532d] hover:bg-[#dcfce7]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Tab Body */}
        <div className="mt-6">
          {activeTab === 'biodata' && (
            <div className="space-y-6">
              <div className="grid lg:grid-cols-2 gap-6">
                <div className="p-5 rounded-xl bg-[#f8faf5] border border-[#14532d]/10">
                  <h3 className="font-display text-sm font-semibold text-[#14532d] mb-3">
                    Identitas Pribadi
                  </h3>
                  {row('Nama Lengkap & Gelar', guru.nama)}
                  {row('NIK', guru.nik)}
                  {row('NIP', guru.nip)}
                  {row('NUPTK', guru.nuptk)}
                  {row('Jenis Kelamin', guru.jenisKelamin === 'P' ? 'Perempuan (Ustadzah)' : 'Laki-laki (Ustadz)')}
                  {row('Tempat, Tanggal Lahir', [guru.tempatLahir, guru.tanggalLahir].filter(Boolean).join(', '))}
                  {row('Agama', guru.agama)}
                  {row('No. HP / WhatsApp', guru.noHp)}
                  {row('Email Login Google', guru.email)}
                  {row('Alamat Lengkap', guru.alamat)}
                </div>

                <div className="space-y-5">
                  <div className="p-5 rounded-xl bg-[#f8faf5] border border-[#14532d]/10">
                    <h3 className="font-display text-sm font-semibold text-[#14532d] mb-3">
                      Kepegawaian &amp; Pendidikan
                    </h3>
                    {row('Jabatan', guru.jabatan)}
                    {row('Status Kepegawaian', guru.statusKepegawaian)}
                    {row('TMT Mengajar', guru.tmt)}
                    {row('Golongan / Pangkat', guru.golongan)}
                    {row('Status Sertifikasi', guru.statusSertifikasi)}
                    {row('No. Sertifikat Pendidik', guru.noSertifikat)}
                    {row('Pendidikan Terakhir', [guru.pendidikanTerakhir, guru.jurusan].filter(Boolean).join(' — '))}
                    {row('Perguruan Tinggi', [guru.perguruanTinggi, guru.tahunLulus].filter(Boolean).join(' (' ) + (guru.tahunLulus ? ')' : ''))}
                    {row('Catatan', guru.catatan)}
                  </div>

                  {isAdmin && (
                    <div className="p-5 rounded-xl bg-[#eefbf3] border border-[#16a34a]/25">
                      <h3 className="font-display text-sm font-semibold text-[#14532d] flex items-center gap-2 mb-3">
                        <ShieldCheck className="h-4 w-4 text-[#16a34a]" />
                        Akun Login &amp; Peran Sistem
                      </h3>
                      {linkedUser ? (
                        <div className="space-y-3">
                          <p className="text-xs text-[#3b4d42]">
                            Terhubung ke akun Google <strong>{linkedUser.email}</strong> ({linkedUser.displayName}).
                          </p>
                          <div className="grid sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[11px] font-medium text-[#526358] mb-1">Peran</label>
                              <select
                                value={roleDraft}
                                onChange={(e) => setRoleDraft(e.target.value as UserRole)}
                                className="w-full px-3 py-2 rounded-lg border border-[#14532d]/20 bg-white text-xs font-medium"
                              >
                                <option value="guru">Guru</option>
                                <option value="kepala_sekolah">Kepala Sekolah / Waka Kurikulum</option>
                                <option value="admin">Admin</option>
                              </select>
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-[#526358] mb-1">Status Akun</label>
                              <select
                                value={statusDraft}
                                onChange={(e) => setStatusDraft(e.target.value as UserStatus)}
                                className="w-full px-3 py-2 rounded-lg border border-[#14532d]/20 bg-white text-xs font-medium"
                              >
                                <option value="active">Aktif</option>
                                <option value="disabled">Dinonaktifkan</option>
                              </select>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={updatingAccount}
                            onClick={() => void handleUpdateRole()}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#14532d] hover:bg-[#0f3f22] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {updatingAccount ? 'Menyimpan...' : 'Simpan Perubahan Akun'}
                          </button>
                        </div>
                      ) : (
                        <p className="text-xs text-[#526358] leading-relaxed">
                          Belum ada akun Google yang login dengan email{' '}
                          <strong>{guru.email || '(belum diisi)'}</strong>. Saat guru
                          pertama kali masuk menggunakan email tersebut, akunnya akan
                          otomatis terhubung dan disetujui sebagai <strong>Guru</strong>.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'penugasan' && (
            <div className="space-y-5">
              <div className="grid sm:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl bg-[#f8faf5] border border-[#14532d]/10">
                  <p className="text-xs text-[#526358]">Total Jam Mengajar</p>
                  <p className="text-2xl font-display font-bold text-[#14532d] tabular-nums mt-1">
                    {myJadwal.length} JP
                  </p>
                  <p className="text-[11px] text-[#526358]">per minggu</p>
                </div>
                <div className="p-4 rounded-xl bg-[#f8faf5] border border-[#14532d]/10">
                  <p className="text-xs text-[#526358]">Wali Kelas</p>
                  <p className="text-lg font-display font-bold text-[#14532d] mt-1">
                    {guru.waliKelasNama || 'Bukan Wali Kelas'}
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-[#f8faf5] border border-[#14532d]/10">
                  <p className="text-xs text-[#526358]">Tugas Tambahan</p>
                  <p className="text-sm font-semibold text-[#14532d] mt-1">
                    {guru.tugasTambahan || '-'}
                  </p>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-[#f8faf5] border border-[#14532d]/10">
                  <p className="text-xs font-semibold text-[#14532d] mb-2">Mata Pelajaran Diampu</p>
                  <div className="flex flex-wrap gap-1.5">
                    {(guru.mapelDiampu && guru.mapelDiampu.length > 0
                      ? guru.mapelDiampu
                      : guru.mapelUtama
                        ? [guru.mapelUtama]
                        : []
                    ).map((m) => (
                      <span key={m} className="px-2.5 py-1 rounded-lg bg-[#dcfce7] text-[#14532d] text-xs font-medium">
                        {m}
                      </span>
                    ))}
                    {(!guru.mapelDiampu || guru.mapelDiampu.length === 0) && !guru.mapelUtama && (
                      <span className="text-xs text-[#526358]">Belum ditetapkan.</span>
                    )}
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-[#f8faf5] border border-[#14532d]/10">
                  <p className="text-xs font-semibold text-[#14532d] mb-2">Kelas yang Diajar</p>
                  <div className="flex flex-wrap gap-1.5">
                    {(guru.kelasDiampuNames || []).map((k) => (
                      <span key={k} className="px-2.5 py-1 rounded-lg bg-white border border-[#14532d]/20 text-[#14532d] text-xs font-medium">
                        {k}
                      </span>
                    ))}
                    {(!guru.kelasDiampuNames || guru.kelasDiampuNames.length === 0) && (
                      <span className="text-xs text-[#526358]">Belum ditetapkan.</span>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <h4 className="font-display text-sm font-semibold text-[#14532d] mb-2.5 flex items-center gap-2">
                  <CalendarDays className="h-4 w-4 text-[#16a34a]" />
                  Jadwal Mengajar Mingguan
                </h4>
                {loading ? (
                  <div className="h-24 rounded-xl bg-[#eefbf3] animate-pulse" />
                ) : myJadwal.length === 0 ? (
                  <p className="text-sm text-[#526358] p-4 rounded-xl bg-[#f8faf5] border border-[#14532d]/10">
                    Belum ada jadwal pelajaran yang tercatat untuk guru ini.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-[#14532d]/12">
                    <table className="w-full text-xs sm:text-sm text-left table-zebra">
                      <thead className="bg-[#14532d] text-white">
                        <tr>
                          <th className="px-4 py-2.5">Hari</th>
                          <th className="px-4 py-2.5">Jam ke-</th>
                          <th className="px-4 py-2.5">Waktu</th>
                          <th className="px-4 py-2.5">Kelas</th>
                          <th className="px-4 py-2.5">Mata Pelajaran</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#14532d]/10 bg-white">
                        {myJadwal.map((j) => (
                          <tr key={j.id}>
                            <td className="px-4 py-2.5 font-medium text-[#14532d]">{j.hari}</td>
                            <td className="px-4 py-2.5 tabular-nums">Jam {j.jamKe}</td>
                            <td className="px-4 py-2.5 tabular-nums text-[#526358]">
                              {j.waktuMulai || '-'} {j.waktuSelesai ? `– ${j.waktuSelesai}` : ''}
                            </td>
                            <td className="px-4 py-2.5">{j.kelasNama}</td>
                            <td className="px-4 py-2.5 font-medium">{j.mapelNama}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'kinerja' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-[#eefbf3] border border-[#16a34a]/20 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <ClipboardCheck className="h-5 w-5 text-[#16a34a]" />
                  <div>
                    <p className="text-sm font-semibold text-[#14532d]">
                      Skor Rata-rata Kelengkapan Administrasi
                    </p>
                    <p className="text-xs text-[#526358]">
                      Dihitung otomatis dari Jurnal, Absensi, Nilai, Modul Ajar, ATP, dan Prota/Promes.
                    </p>
                  </div>
                </div>
                <span className={`px-3.5 py-1.5 rounded-lg text-lg font-display font-bold tabular-nums ${pctColor(kinerja.avg)}`}>
                  {kinerja.avg}%
                </span>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {kinerja.items.map((item) => (
                  <div key={item.label} className="p-4 rounded-xl bg-white border border-[#14532d]/12">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-semibold text-[#14532d]">{item.label}</span>
                      <span className={`px-2 py-0.5 rounded text-xs font-bold tabular-nums ${pctColor(item.pct)}`}>
                        {item.pct}%
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-[#eefbf3] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          item.pct >= 80
                            ? 'bg-[#16a34a]'
                            : item.pct >= 50
                              ? 'bg-amber-500'
                              : 'bg-red-500'
                        }`}
                        style={{ width: `${item.pct}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-[#526358] mt-1.5 tabular-nums">{item.info}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'kehadiran' && (
            <div className="space-y-5">
              <div className="grid sm:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl bg-[#f8faf5] border border-[#14532d]/10">
                  <p className="text-xs text-[#526358]">Total Jurnal Mengajar</p>
                  <p className="text-2xl font-display font-bold text-[#14532d] tabular-nums mt-1">
                    {myJurnal.length}
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-[#eefbf3] border border-[#16a34a]/20">
                  <p className="text-xs text-[#526358]">Menggantikan Guru Lain</p>
                  <p className="text-2xl font-display font-bold text-[#15803d] tabular-nums mt-1">
                    {menggantikanCount}x
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200">
                  <p className="text-xs text-amber-800">Digantikan Guru Lain</p>
                  <p className="text-2xl font-display font-bold text-amber-900 tabular-nums mt-1">
                    {digantikanCount}x
                  </p>
                </div>
              </div>

              {kehadiranMonthly.length === 0 ? (
                <p className="text-sm text-[#526358] p-4 rounded-xl bg-[#f8faf5] border border-[#14532d]/10">
                  Belum ada catatan kehadiran mengajar per bulan.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-[#14532d]/12">
                  <table className="w-full text-xs sm:text-sm text-left table-zebra">
                    <thead className="bg-[#14532d] text-white">
                      <tr>
                        <th className="px-4 py-2.5">Bulan</th>
                        <th className="px-4 py-2.5 text-center">Hadir / Jurnal</th>
                        <th className="px-4 py-2.5 text-center">Izin</th>
                        <th className="px-4 py-2.5 text-center">Sakit</th>
                        <th className="px-4 py-2.5 text-center">Dinas</th>
                        <th className="px-4 py-2.5 text-center">Alpa</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#14532d]/10 bg-white">
                      {kehadiranMonthly.map((m) => (
                        <tr key={m.bulan}>
                          <td className="px-4 py-2.5 font-medium text-[#14532d] tabular-nums">{m.bulan}</td>
                          <td className="px-4 py-2.5 text-center tabular-nums font-semibold text-[#15803d]">{m.hadir}</td>
                          <td className="px-4 py-2.5 text-center tabular-nums">{m.izin}</td>
                          <td className="px-4 py-2.5 text-center tabular-nums">{m.sakit}</td>
                          <td className="px-4 py-2.5 text-center tabular-nums">{m.dinas}</td>
                          <td className="px-4 py-2.5 text-center tabular-nums text-red-700">{m.alpa}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {activeTab === 'dokumen' && (
            <div className="space-y-3">
              {myPerangkat.length === 0 ? (
                <div className="p-6 rounded-xl bg-[#f8faf5] border border-[#14532d]/10 text-center text-sm text-[#526358]">
                  <FileText className="h-8 w-8 mx-auto text-[#14532d]/30 mb-2" />
                  Belum ada perangkat ajar yang dikumpulkan guru ini.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-[#14532d]/12">
                  <table className="w-full text-xs sm:text-sm text-left table-zebra">
                    <thead className="bg-[#14532d] text-white">
                      <tr>
                        <th className="px-4 py-2.5">Jenis</th>
                        <th className="px-4 py-2.5">Judul</th>
                        <th className="px-4 py-2.5">Mapel &amp; Semester</th>
                        <th className="px-4 py-2.5">Tgl Kumpul</th>
                        <th className="px-4 py-2.5">Status</th>
                        <th className="px-4 py-2.5 text-right">Berkas</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#14532d]/10 bg-white">
                      {myPerangkat.map((p) => {
                        const badge = PERANGKAT_STATUS_BADGE[p.status] || PERANGKAT_STATUS_BADGE.belum;
                        return (
                          <tr key={p.id}>
                            <td className="px-4 py-2.5 font-medium text-[#14532d] whitespace-nowrap">{p.jenis}</td>
                            <td className="px-4 py-2.5">{p.judul}</td>
                            <td className="px-4 py-2.5 text-xs text-[#526358]">
                              {p.mapelNama} &middot; {p.semesterNama}
                            </td>
                            <td className="px-4 py-2.5 tabular-nums text-xs">{p.tanggalKumpul || '-'}</td>
                            <td className="px-4 py-2.5">
                              <span className={`px-2 py-0.5 rounded text-xs font-semibold ${badge.cls}`}>
                                {badge.label}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              {p.linkDrive ? (
                                <a
                                  href={p.linkDrive}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#16a34a] hover:underline"
                                >
                                  Buka <ExternalLink className="h-3.5 w-3.5" />
                                </a>
                              ) : (
                                <span className="text-xs text-[#526358]">-</span>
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
          )}

          {activeTab === 'pelatihan' && (
            <div className="space-y-3">
              {!guru.riwayatPelatihan || guru.riwayatPelatihan.length === 0 ? (
                <div className="p-6 rounded-xl bg-[#f8faf5] border border-[#14532d]/10 text-center text-sm text-[#526358]">
                  <Award className="h-8 w-8 mx-auto text-[#14532d]/30 mb-2" />
                  Belum ada riwayat pelatihan atau diklat yang dicatat.
                </div>
              ) : (
                <div className="grid sm:grid-cols-2 gap-3">
                  {guru.riwayatPelatihan.map((item, idx) => (
                    <div
                      key={idx}
                      className="p-4 rounded-xl bg-[#f8faf5] border border-[#14532d]/12 flex items-start gap-3"
                    >
                      <div className="h-9 w-9 rounded-lg bg-[#dcfce7] flex items-center justify-center shrink-0">
                        <BookOpen className="h-4 w-4 text-[#14532d]" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#14532d]">{item.nama || '-'}</p>
                        <p className="text-xs text-[#526358] mt-0.5">
                          {item.penyelenggara || '-'} &middot;{' '}
                          <span className="tabular-nums font-medium">{item.tahun || '-'}</span>
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Printable A4 Biodata Guru */}
      <div className="hidden print:block bg-white text-black p-6">
        <div className="flex items-center gap-4 border-b-2 border-[#14532d] pb-3 mb-5">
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

        <h2 className="text-center font-display text-base font-bold uppercase text-[#14532d] mb-5">
          BIODATA GURU &amp; TENAGA PENDIDIK
        </h2>

        <div className="flex items-start gap-6 mb-5">
          <div className="h-32 w-24 border border-[#14532d]/40 flex items-center justify-center overflow-hidden shrink-0">
            {guru.foto ? (
              <img src={guru.foto} alt={guru.nama} className="h-full w-full object-cover" />
            ) : (
              <span className="text-[10px] text-gray-400">Foto 3x4</span>
            )}
          </div>
          <table className="w-full text-xs">
            <tbody>
              {[
                ['Nama Lengkap & Gelar', guru.nama],
                ['NIP / NUPTK', [guru.nip, guru.nuptk].filter(Boolean).join(' / ') || '-'],
                ['NIK', guru.nik || '-'],
                ['Jenis Kelamin', guru.jenisKelamin === 'P' ? 'Perempuan' : 'Laki-laki'],
                ['Tempat, Tgl Lahir', [guru.tempatLahir, guru.tanggalLahir].filter(Boolean).join(', ') || '-'],
                ['Agama', guru.agama || 'Islam'],
                ['No. HP / WhatsApp', guru.noHp || '-'],
                ['Email', guru.email || '-'],
                ['Alamat Lengkap', guru.alamat || '-'],
                ['Jabatan', guru.jabatan],
                ['Status Kepegawaian', guru.statusKepegawaian || '-'],
                ['TMT Mengajar', guru.tmt || '-'],
                ['Golongan / Pangkat', guru.golongan || '-'],
                ['Sertifikasi', `${guru.statusSertifikasi || '-'} ${guru.noSertifikat ? `(${guru.noSertifikat})` : ''}`],
                ['Pendidikan Terakhir', [guru.pendidikanTerakhir, guru.jurusan, guru.perguruanTinggi, guru.tahunLulus].filter(Boolean).join(' — ') || '-'],
                ['Mata Pelajaran', (guru.mapelDiampu || []).join(', ') || guru.mapelUtama || '-'],
                ['Kelas Diampu', (guru.kelasDiampuNames || []).join(', ') || '-'],
                ['Wali Kelas', guru.waliKelasNama || '-'],
                ['Beban Mengajar', `${myJadwal.length} JP / minggu`],
                ['Tugas Tambahan', guru.tugasTambahan || '-'],
              ].map(([k, v]) => (
                <tr key={k}>
                  <td className="py-1 w-44 font-medium align-top">{k}</td>
                  <td className="py-1 w-3 align-top">:</td>
                  <td className="py-1 align-top">{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-10 grid grid-cols-2 text-xs text-center">
          <div>
            <p>Mengetahui,</p>
            <p className="font-semibold">Kepala Sekolah</p>
            <div className="h-16" />
            <p className="font-semibold underline">___________________________</p>
          </div>
          <div>
            <p>Cirebon, {todayText}</p>
            <p className="font-semibold">Yang Bersangkutan</p>
            <div className="h-16" />
            <p className="font-semibold underline">{guru.nama}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
