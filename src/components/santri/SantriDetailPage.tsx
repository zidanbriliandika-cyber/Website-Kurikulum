import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRightLeft,
  Award,
  CalendarCheck,
  CheckCircle2,
  ClipboardList,
  HeartHandshake,
  History,
  MessageCircle,
  Pencil,
  Printer,
  User,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { SCHOOL_INFO } from '../../lib/constants';
import { formatWhatsAppLink } from '../../lib/imageUtils';
import { fetchSantriDetailModules } from '../../services/peopleService';
import type {
  AbsensiSantri,
  CatatanPerkembangan,
  NilaiSantri,
  PengumpulanTugas,
  Santri,
  SantriKelasHistory,
  TugasSantri,
} from '../../types';
import { BrandLogo } from '../BrandLogo';

interface SantriDetailPageProps {
  santri: Santri;
  onBack: () => void;
  onEdit?: () => void;
  onChangeStatus?: () => void;
}

type DetailTab =
  | 'biodata'
  | 'akademik'
  | 'absensi'
  | 'tugas'
  | 'perkembangan'
  | 'riwayat';

const STATUS_LABEL: Record<Santri['status'], { label: string; cls: string }> = {
  aktif: { label: 'Aktif', cls: 'bg-[#dcfce7] text-[#14532d]' },
  lulus: { label: 'Lulus', cls: 'bg-sky-100 text-sky-800' },
  pindah: { label: 'Pindah / Mutasi', cls: 'bg-amber-100 text-amber-800' },
  keluar: { label: 'Keluar', cls: 'bg-red-100 text-red-800' },
};

export function SantriDetailPage({
  santri,
  onBack,
  onEdit,
  onChangeStatus,
}: SantriDetailPageProps) {
  const { isAdmin, isKepalaSekolah } = useAuth();
  const canSeePii = isAdmin || isKepalaSekolah;

  const [tab, setTab] = useState<DetailTab>('biodata');
  const [loading, setLoading] = useState(true);
  const [nilaiList, setNilaiList] = useState<NilaiSantri[]>([]);
  const [absensiList, setAbsensiList] = useState<AbsensiSantri[]>([]);
  const [pengumpulanList, setPengumpulanList] = useState<PengumpulanTugas[]>([]);
  const [tugasList, setTugasList] = useState<TugasSantri[]>([]);
  const [perkembanganList, setPerkembanganList] = useState<CatatanPerkembangan[]>([]);
  const [riwayatKelas, setRiwayatKelas] = useState<SantriKelasHistory[]>([]);

  const loadModules = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchSantriDetailModules(santri.id);
      setNilaiList(data.nilai);
      setAbsensiList(data.absensi);
      setPengumpulanList(data.pengumpulan);
      setTugasList(data.tugas);
      setPerkembanganList(data.perkembangan);
      setRiwayatKelas(data.riwayatKelas);
    } finally {
      setLoading(false);
    }
  }, [santri.id]);

  useEffect(() => {
    void loadModules();
  }, [loadModules]);

  const waUrl = formatWhatsAppLink(
    santri.noHpWali,
    `Assalamu'alaikum Bapak/Ibu Wali dari ${santri.nama} (${santri.kelasNama || `Kelas ${santri.tingkat}`})`,
  );

  // Rekap nilai per semester + average chart
  const nilaiPerSemester = useMemo(() => {
    const map = new Map<string, { nama: string; items: NilaiSantri[]; avg: number }>();
    nilaiList.forEach((n) => {
      const cur = map.get(n.semesterId) || {
        nama: n.semesterNama,
        items: [],
        avg: 0,
      };
      cur.items.push(n);
      map.set(n.semesterId, cur);
    });
    return Array.from(map.values()).map((g) => ({
      ...g,
      avg:
        g.items.length > 0
          ? Math.round((g.items.reduce((acc, x) => acc + x.nilaiAkhir, 0) / g.items.length) * 10) / 10
          : 0,
    }));
  }, [nilaiList]);

  // Rekap absensi per bulan
  const absensiPerBulan = useMemo(() => {
    const map = new Map<string, { bulan: string; H: number; I: number; S: number; A: number; total: number }>();
    absensiList.forEach((a) => {
      const key = a.bulan || (a.tanggal || '').slice(0, 7) || '-';
      const cur = map.get(key) || { bulan: key, H: 0, I: 0, S: 0, A: 0, total: 0 };
      cur.total += 1;
      cur[a.status] += 1;
      map.set(key, cur);
    });
    return Array.from(map.values()).sort((a, b) => b.bulan.localeCompare(a.bulan));
  }, [absensiList]);

  // Join pengumpulan tugas with tugas title
  const tugasItems = useMemo(() => {
    const tugasMap = new Map<string, TugasSantri>();
    tugasList.forEach((t) => tugasMap.set(t.id, t));
    return pengumpulanList.map((p) => ({
      ...p,
      tugas: tugasMap.get(p.tugasId),
    }));
  }, [pengumpulanList, tugasList]);

  const badge = STATUS_LABEL[santri.status] || STATUS_LABEL.aktif;

  const tabs: Array<{ key: DetailTab; label: string; icon: typeof User }> = [
    { key: 'biodata', label: 'Biodata', icon: User },
    { key: 'akademik', label: 'Akademik', icon: Award },
    { key: 'absensi', label: 'Absensi', icon: CalendarCheck },
    { key: 'tugas', label: 'Tugas', icon: ClipboardList },
    { key: 'perkembangan', label: 'Catatan Perkembangan', icon: HeartHandshake },
    ...(canSeePii
      ? [{ key: 'riwayat' as DetailTab, label: 'Riwayat Kelas & Mutasi', icon: History }]
      : []),
  ];

  const row = (label: string, val?: string) => (
    <div className="py-2 border-b border-[#14532d]/10 flex flex-col sm:flex-row sm:justify-between gap-0.5 text-sm">
      <span className="text-[#526358] text-xs sm:text-sm">{label}</span>
      <span className="font-medium text-[#14532d] sm:text-right">{val || '-'}</span>
    </div>
  );

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Top Action Bar (hidden when printing) */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[#14532d]/20 bg-white hover:bg-[#dcfce7]/50 text-sm font-medium text-[#14532d] cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke Data Santri
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {canSeePii && waUrl && (
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#25D366] hover:bg-[#1ea952] text-white text-xs sm:text-sm font-semibold"
            >
              <MessageCircle className="h-4 w-4" />
              Hubungi Wali via WA
            </a>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#14532d] hover:bg-[#0f3f22] text-white text-xs sm:text-sm font-semibold cursor-pointer"
          >
            <Printer className="h-4 w-4" />
            Cetak Biodata (A4)
          </button>
          {isAdmin && onChangeStatus && (
            <button
              type="button"
              onClick={onChangeStatus}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#ca8a04]/40 bg-[#fef9c3]/70 hover:bg-[#fef9c3] text-[#854d0e] text-xs sm:text-sm font-semibold cursor-pointer"
            >
              <ArrowRightLeft className="h-4 w-4" />
              Ubah Status / Mutasi
            </button>
          )}
          {isAdmin && onEdit && (
            <button
              type="button"
              onClick={onEdit}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-xs sm:text-sm font-semibold cursor-pointer"
            >
              <Pencil className="h-4 w-4" />
              Edit
            </button>
          )}
        </div>
      </div>

      {/* Print-only Kop Surat */}
      <div className="print-only border-b-2 border-[#14532d] pb-3 mb-4">
        <div className="flex items-center gap-4">
          <BrandLogo size="md" />
          <div className="flex-1 text-center">
            <p className="font-display text-lg font-bold text-[#14532d] uppercase">
              {SCHOOL_INFO.name}
            </p>
            <p className="text-xs text-[#3b4d42]">{SCHOOL_INFO.address}</p>
            <p className="text-[11px] text-[#526358]">
              BIODATA RESMI SANTRI &middot; Telp {SCHOOL_INFO.phone}
            </p>
          </div>
        </div>
      </div>

      {/* Profile Header */}
      <section className="rounded-2xl bg-white border border-[#14532d]/12 shadow-sm p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center gap-5">
        <div className="h-28 w-24 rounded-xl bg-[#dcfce7] border border-[#14532d]/15 overflow-hidden flex items-center justify-center shrink-0">
          {santri.foto ? (
            <img src={santri.foto} alt={santri.nama} className="h-full w-full object-cover" />
          ) : (
            <span className="font-display text-3xl font-bold text-[#14532d]/60">
              {santri.nama.charAt(0).toUpperCase()}
            </span>
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`px-2.5 py-0.5 rounded-md text-xs font-semibold ${badge.cls}`}>
              {badge.label}
            </span>
            {santri.isDraft && (
              <span className="px-2.5 py-0.5 rounded-md text-xs font-semibold bg-amber-100 text-amber-800">
                Draf
              </span>
            )}
          </div>
          <h2 className="mt-2 font-display text-2xl font-bold text-[#14532d]">
            {santri.nama}
          </h2>
          <p className="text-sm text-[#526358] mt-1">
            NIS: <span className="font-semibold text-[#17281e] tabular-nums">{santri.nis}</span>
            {' '}&middot; Kelas:{' '}
            <span className="font-semibold text-[#17281e]">
              {santri.kelasNama || `Kelas ${santri.tingkat}`}
            </span>
            {' '}&middot; {santri.jenisKelamin === 'L' ? 'Putra (L)' : 'Putri (P)'}
          </p>
        </div>
      </section>

      {/* Tabs */}
      <div className="no-print flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-[#14532d]/12">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-t-xl text-xs sm:text-sm font-semibold whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                active
                  ? 'border-[#16a34a] text-[#14532d] bg-[#eefbf3]'
                  : 'border-transparent text-[#526358] hover:text-[#14532d] hover:bg-white'
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <section className="rounded-2xl bg-white border border-[#14532d]/12 shadow-sm p-5 sm:p-6">
        {tab === 'biodata' && (
          <div className="grid md:grid-cols-2 gap-6">
            <div>
              <h3 className="font-display text-sm font-bold text-[#14532d] mb-2">
                Data Pribadi &amp; Akademik
              </h3>
              {row('Nama Lengkap', santri.nama)}
              {row('NIS', santri.nis)}
              {row('Kelas Saat Ini', santri.kelasNama || `Kelas ${santri.tingkat}`)}
              {row('Jenis Kelamin', santri.jenisKelamin === 'L' ? 'Laki-laki' : 'Perempuan')}
              {row('Tahun Masuk', santri.tahunMasuk)}
              {row('Target Hafalan', santri.targetHafalan)}
              {canSeePii && (
                <>
                  {row('Nama Panggilan', santri.namaPanggilan)}
                  {row('NISN', santri.nisn)}
                  {row('NIK', santri.nik)}
                  {row('Tempat / Tanggal Lahir', `${santri.tempatLahir || '-'}, ${santri.tanggalLahir || '-'}`)}
                  {row('Agama', santri.agama)}
                  {row('Anak ke- / Saudara', santri.anakKe || santri.jumlahSaudara ? `${santri.anakKe || '-'} dari ${santri.jumlahSaudara || '-'}` : '-')}
                  {row('Asal Sekolah', santri.asalSekolah)}
                  {row('Tanggal Diterima', santri.tanggalDiterima)}
                </>
              )}
            </div>

            {canSeePii ? (
              <div className="space-y-6">
                <div>
                  <h3 className="font-display text-sm font-bold text-[#14532d] mb-2">
                    Alamat Domisili
                  </h3>
                  {row('Alamat', santri.alamat)}
                  {row('RT / RW', santri.rtRw)}
                  {row('Desa / Kecamatan', [santri.desa, santri.kecamatan].filter(Boolean).join(', ') || '-')}
                  {row('Kabupaten / Provinsi', [santri.kabupaten, santri.provinsi].filter(Boolean).join(', ') || '-')}
                  {row('Kode Pos', santri.kodePos)}
                </div>

                <div>
                  <h3 className="font-display text-sm font-bold text-[#14532d] mb-2">
                    Orang Tua / Wali &amp; Kesehatan
                  </h3>
                  {row('Ayah (Pekerjaan)', [santri.namaAyah, santri.pekerjaanAyah].filter(Boolean).join(' — ') || '-')}
                  {row('Ibu (Pekerjaan)', [santri.namaIbu, santri.pekerjaanIbu].filter(Boolean).join(' — ') || '-')}
                  {row('Wali (Pekerjaan)', [santri.namaWali, santri.pekerjaanWali].filter(Boolean).join(' — ') || '-')}
                  {row('No. HP / WA Wali', santri.noHpWali)}
                  {row('Penghasilan', santri.penghasilan)}
                  {row('Golongan Darah', santri.golonganDarah)}
                  {row('Riwayat Penyakit / Alergi', santri.riwayatPenyakit)}
                  {row('Catatan Khusus', santri.catatanKhusus)}
                </div>
              </div>
            ) : (
              <div className="rounded-xl bg-[#eefbf3] border border-[#16a34a]/20 p-4 text-sm text-[#3b4d42] self-start">
                <p className="font-semibold text-[#14532d]">Perlindungan Data Pribadi</p>
                <p className="mt-1 text-xs leading-relaxed">
                  NIK, NISN, alamat, nomor telepon, data orang tua, dan riwayat kesehatan
                  hanya dapat diakses oleh Admin serta Kepala Sekolah/Waka Kurikulum.
                </p>
              </div>
            )}
          </div>
        )}

        {tab === 'akademik' && (
          <div className="space-y-5">
            {loading ? (
              <div className="h-32 rounded-xl bg-[#eefbf3] animate-pulse" />
            ) : nilaiPerSemester.length === 0 ? (
              <p className="text-sm text-[#526358] py-8 text-center">
                Belum ada rekap nilai untuk santri ini.
              </p>
            ) : (
              <>
                {/* Bar Chart perkembangan rata-rata per semester */}
                <div>
                  <h3 className="font-display text-sm font-bold text-[#14532d] mb-3">
                    Grafik Perkembangan Rata-rata Nilai per Semester
                  </h3>
                  <div className="flex items-end gap-4 h-36 px-3 py-3 rounded-xl bg-[#f8faf5] border border-[#14532d]/10 overflow-x-auto">
                    {nilaiPerSemester.map((sem) => (
                      <div key={sem.nama} className="flex flex-col items-center gap-1 min-w-[72px] h-full justify-end">
                        <span className="text-xs font-bold text-[#14532d] tabular-nums">{sem.avg}</span>
                        <div
                          className="w-10 rounded-t-lg bg-[#16a34a]"
                          style={{ height: `${Math.max(8, Math.min(100, sem.avg))}%` }}
                        />
                        <span className="text-[11px] text-[#526358] text-center truncate max-w-[80px]">
                          {sem.nama}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {nilaiPerSemester.map((sem) => (
                  <div key={sem.nama} className="space-y-2">
                    <h4 className="font-display text-sm font-semibold text-[#14532d]">
                      Semester: {sem.nama} (Rata-rata: {sem.avg})
                    </h4>
                    <div className="overflow-x-auto rounded-xl border border-[#14532d]/12">
                      <table className="w-full text-xs sm:text-sm">
                        <thead className="bg-[#eefbf3] text-[#14532d]">
                          <tr>
                            <th className="px-3 py-2 text-left">Mata Pelajaran</th>
                            <th className="px-3 py-2 text-center">Harian</th>
                            <th className="px-3 py-2 text-center">Tugas</th>
                            <th className="px-3 py-2 text-center">PTS</th>
                            <th className="px-3 py-2 text-center">PAS</th>
                            <th className="px-3 py-2 text-center">Nilai Akhir</th>
                            <th className="px-3 py-2 text-center">Predikat</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#14532d]/10">
                          {sem.items.map((n) => (
                            <tr key={n.id}>
                              <td className="px-3 py-2 font-medium">{n.mapelNama}</td>
                              <td className="px-3 py-2 text-center tabular-nums">{n.harian}</td>
                              <td className="px-3 py-2 text-center tabular-nums">{n.tugas}</td>
                              <td className="px-3 py-2 text-center tabular-nums">{n.pts}</td>
                              <td className="px-3 py-2 text-center tabular-nums">{n.pas}</td>
                              <td className="px-3 py-2 text-center font-bold tabular-nums text-[#14532d]">
                                {n.nilaiAkhir}
                              </td>
                              <td className="px-3 py-2 text-center font-semibold">{n.predikat}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </>
            )}
          </div>
        )}

        {tab === 'absensi' && (
          <div>
            {loading ? (
              <div className="h-32 rounded-xl bg-[#eefbf3] animate-pulse" />
            ) : absensiPerBulan.length === 0 ? (
              <p className="text-sm text-[#526358] py-8 text-center">
                Belum ada catatan absensi untuk santri ini.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[#14532d]/12">
                <table className="w-full text-xs sm:text-sm">
                  <thead className="bg-[#eefbf3] text-[#14532d]">
                    <tr>
                      <th className="px-3 py-2 text-left">Bulan</th>
                      <th className="px-3 py-2 text-center">Hadir</th>
                      <th className="px-3 py-2 text-center">Izin</th>
                      <th className="px-3 py-2 text-center">Sakit</th>
                      <th className="px-3 py-2 text-center">Alpa</th>
                      <th className="px-3 py-2 text-center">Persentase Hadir</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#14532d]/10">
                    {absensiPerBulan.map((rowData) => {
                      const pct = rowData.total > 0 ? Math.round((rowData.H / rowData.total) * 100) : 0;
                      return (
                        <tr key={rowData.bulan}>
                          <td className="px-3 py-2 font-medium tabular-nums">{rowData.bulan}</td>
                          <td className="px-3 py-2 text-center tabular-nums text-[#15803d] font-semibold">{rowData.H}</td>
                          <td className="px-3 py-2 text-center tabular-nums">{rowData.I}</td>
                          <td className="px-3 py-2 text-center tabular-nums">{rowData.S}</td>
                          <td className="px-3 py-2 text-center tabular-nums text-red-700 font-semibold">{rowData.A}</td>
                          <td className="px-3 py-2 text-center font-bold tabular-nums">{pct}%</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {tab === 'tugas' && (
          <div>
            {loading ? (
              <div className="h-32 rounded-xl bg-[#eefbf3] animate-pulse" />
            ) : tugasItems.length === 0 ? (
              <p className="text-sm text-[#526358] py-8 text-center">
                Belum ada catatan pengumpulan tugas untuk santri ini.
              </p>
            ) : (
              <div className="space-y-2.5">
                {tugasItems.map((item) => (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-xl bg-[#f8faf5] border border-[#14532d]/10 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <p className="text-sm font-semibold text-[#14532d]">
                        {item.tugas?.judul || 'Tugas Kelas'}
                      </p>
                      <p className="text-xs text-[#526358]">
                        {item.tugas?.mapelNama || '-'} &middot; Tenggat: {item.tugas?.tenggat || '-'}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold ${
                        item.status === 'sudah'
                          ? 'bg-[#dcfce7] text-[#14532d]'
                          : item.status === 'terlambat'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-red-100 text-red-800'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {item.status === 'sudah'
                        ? 'Sudah'
                        : item.status === 'terlambat'
                          ? 'Terlambat'
                          : 'Belum'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'perkembangan' && (
          <div>
            {loading ? (
              <div className="h-32 rounded-xl bg-[#eefbf3] animate-pulse" />
            ) : perkembanganList.length === 0 ? (
              <p className="text-sm text-[#526358] py-8 text-center">
                Belum ada catatan perkembangan santri.
              </p>
            ) : (
              <div className="space-y-3">
                {perkembanganList.map((p) => (
                  <div
                    key={p.id}
                    className="p-4 rounded-xl bg-[#f8faf5] border border-[#14532d]/10"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-[#14532d]">{p.aspek}</span>
                      <span className="text-[#526358] tabular-nums">
                        {p.tanggal} &middot; {p.guruNama}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm text-[#283a30]">{p.catatan}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'riwayat' && canSeePii && (
          <div>
            {loading ? (
              <div className="h-32 rounded-xl bg-[#eefbf3] animate-pulse" />
            ) : riwayatKelas.length === 0 ? (
              <p className="text-sm text-[#526358] py-8 text-center">
                Belum ada riwayat kelas atau mutasi.
              </p>
            ) : (
              <div className="space-y-2.5">
                {riwayatKelas.map((r) => (
                  <div
                    key={r.id}
                    className="p-3.5 rounded-xl bg-[#f8faf5] border border-[#14532d]/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <p className="text-sm font-semibold text-[#14532d]">
                        {r.kelasNama} &middot;{' '}
                        <span className="uppercase text-xs text-[#16a34a]">{r.jenis.replace('_', ' ')}</span>
                      </p>
                      <p className="text-xs text-[#526358] mt-0.5">
                        {r.alasan || '-'}
                        {r.sekolahTujuan ? ` · Tujuan: ${r.sekolahTujuan}` : ''}
                      </p>
                    </div>
                    <span className="text-xs font-medium text-[#526358] tabular-nums shrink-0">
                      {r.tanggal} (TA {r.tahunAjaran})
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
