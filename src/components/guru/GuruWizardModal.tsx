import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { compressImageToDataUrl, isValidIndonesianPhone } from '../../lib/imageUtils';
import {
  MAX_LEN,
  type Gender,
  type Guru,
  type JadwalPelajaran,
  type Kelas,
  type MataPelajaran,
  type RiwayatPelatihan,
  type StatusKepegawaian,
  type StatusSertifikasi,
  type TeacherStatus,
} from '../../types';
import { Modal } from '../Modal';

interface GuruWizardModalProps {
  open: boolean;
  onClose: () => void;
  editing: Guru | null;
  existingGuru: Guru[];
  kelasList: Kelas[];
  mapelList: MataPelajaran[];
  jadwalList: JadwalPelajaran[];
  onSave: (data: Partial<Guru>, previousEmail?: string) => Promise<void>;
}

const STEPS = [
  { id: 1, title: 'Data Pribadi' },
  { id: 2, title: 'Kepegawaian' },
  { id: 3, title: 'Pendidikan' },
  { id: 4, title: 'Penugasan' },
  { id: 5, title: 'Data Tambahan' },
];

const JABATAN_PRESETS = [
  'Guru Mapel',
  'Wali Kelas',
  'Guru Tahfidz',
  'Waka Kurikulum',
  'Kepala Sekolah',
  'Staff TU / Kurikulum',
];

const STATUS_KEPEG_OPTIONS: StatusKepegawaian[] = [
  'PNS',
  'PPPK',
  'GTY',
  'GTT',
  'Honorer',
];

const PENDIDIKAN_OPTIONS = ['SMA/MA', 'D3', 'S1', 'S2', 'S3'];

export function GuruWizardModal({
  open,
  onClose,
  editing,
  existingGuru,
  kelasList,
  mapelList,
  jadwalList,
  onSave,
}: GuruWizardModalProps) {
  const [step, setStep] = useState(1);
  const [form, setForm] = useState<Partial<Guru>>({});
  const [pelatihan, setPelatihan] = useState<RiwayatPelatihan[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingFoto, setUploadingFoto] = useState(false);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setError(null);
    if (editing) {
      setForm({
        ...editing,
        mapelDiampu: editing.mapelDiampu || (editing.mapelUtama ? [editing.mapelUtama] : []),
        kelasDiampuIds: editing.kelasDiampuIds || [],
        kelasDiampuNames: editing.kelasDiampuNames || [],
      });
      setPelatihan(editing.riwayatPelatihan ? [...editing.riwayatPelatihan] : []);
    } else {
      setForm({
        jenisKelamin: 'L',
        agama: 'Islam',
        status: 'aktif',
        jabatan: 'Guru Mapel',
        statusKepegawaian: 'GTY',
        statusSertifikasi: 'Belum',
        mapelDiampu: [],
        kelasDiampuIds: [],
        kelasDiampuNames: [],
        foto: '',
      });
      setPelatihan([]);
    }
  }, [open, editing]);

  const setField = <K extends keyof Guru>(key: K, val: Guru[K]) => {
    setForm((prev) => ({ ...prev, [key]: val }));
    setError(null);
  };

  const weeklyJam = useMemo(() => {
    if (!editing?.id) return 0;
    return jadwalList.filter((j) => j.guruId === editing.id).length;
  }, [editing?.id, jadwalList]);

  const handleFotoChange = async (file?: File | null) => {
    if (!file) return;
    setUploadingFoto(true);
    setError(null);
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setField('foto', dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses foto.');
    } finally {
      setUploadingFoto(false);
    }
  };

  const toggleMapel = (nama: string) => {
    const cur = form.mapelDiampu || [];
    const next = cur.includes(nama) ? cur.filter((x) => x !== nama) : [...cur, nama];
    setForm((prev) => ({
      ...prev,
      mapelDiampu: next,
      mapelUtama: next[0] || '',
    }));
  };

  const toggleKelas = (k: Kelas) => {
    const curIds = form.kelasDiampuIds || [];
    const exists = curIds.includes(k.id);
    const nextIds = exists ? curIds.filter((x) => x !== k.id) : [...curIds, k.id];
    const nextNames = kelasList.filter((x) => nextIds.includes(x.id)).map((x) => x.nama);
    setForm((prev) => ({
      ...prev,
      kelasDiampuIds: nextIds,
      kelasDiampuNames: nextNames,
    }));
  };

  const validateAll = (): string | null => {
    const nama = (form.nama || '').trim();
    const email = (form.email || '').trim().toLowerCase();
    const nip = (form.nip || '').trim();
    const nuptk = (form.nuptk || '').trim();
    const nik = (form.nik || '').trim();

    if (!nama || nama.length < 2) {
      return 'Nama lengkap beserta gelar wajib diisi.';
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return 'Email Google wajib diisi dengan format yang valid (untuk login otomatis).';
    }
    const dupEmail = existingGuru.find(
      (g) => g.id !== editing?.id && (g.email || '').trim().toLowerCase() === email,
    );
    if (dupEmail) {
      return `Email ${email} sudah terdaftar atas nama ${dupEmail.nama}.`;
    }

    if (nip) {
      if (!/^\d+$/.test(nip)) return 'NIP hanya boleh berisi angka.';
      const dupNip = existingGuru.find(
        (g) => g.id !== editing?.id && (g.nip || '').trim() === nip,
      );
      if (dupNip) return `NIP ${nip} sudah terdaftar atas nama ${dupNip.nama}.`;
    }

    if (nuptk) {
      if (!/^\d+$/.test(nuptk)) return 'NUPTK hanya boleh berisi angka.';
      const dupNuptk = existingGuru.find(
        (g) => g.id !== editing?.id && (g.nuptk || '').trim() === nuptk,
      );
      if (dupNuptk) return `NUPTK ${nuptk} sudah terdaftar atas nama ${dupNuptk.nama}.`;
    }

    if (nik && !/^\d{16}$/.test(nik)) {
      return 'NIK harus tepat 16 digit angka.';
    }

    if (form.noHp && !isValidIndonesianPhone(form.noHp)) {
      return 'Format nomor HP/WA Indonesia tidak valid (contoh: 081234567890).';
    }

    return null;
  };

  const handleSubmit = async () => {
    const errMsg = validateAll();
    if (errMsg) {
      setError(errMsg);
      return;
    }
    setSaving(true);
    try {
      const waliKelas = kelasList.find((k) => k.id === form.waliKelasId);
      await onSave(
        {
          ...form,
          waliKelasNama: waliKelas?.nama || '',
          riwayatPelatihan: pelatihan.filter(
            (p) => p.nama.trim() || p.penyelenggara.trim(),
          ),
        },
        editing?.email,
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan data guru.');
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'w-full px-3.5 py-2 rounded-xl border border-[#14532d]/20 bg-white text-sm text-[#17281e] focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 focus:border-[#16a34a]';
  const labelCls = 'block text-xs font-medium text-[#3b4d42] mb-1';
  const req = <span className="text-red-600 ml-0.5">*</span>;

  return (
    <Modal
      open={open}
      onClose={() => !saving && onClose()}
      title={editing ? 'Edit Biodata Guru' : 'Tambah Guru Baru'}
      subtitle="Email Google yang didaftarkan akan otomatis terhubung saat guru pertama kali login."
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-5">
        {/* Progress Indicator */}
        <div className="flex items-center justify-between gap-1 overflow-x-auto pb-1">
          {STEPS.map((s, idx) => {
            const active = s.id === step;
            const done = s.id < step;
            return (
              <div key={s.id} className="flex items-center flex-1 min-w-[92px]">
                <button
                  type="button"
                  onClick={() => setStep(s.id)}
                  className="flex flex-col items-center gap-1 w-full cursor-pointer"
                >
                  <div
                    className={`h-7 w-7 rounded-full flex items-center justify-center text-xs font-bold ${
                      active
                        ? 'bg-[#16a34a] text-white ring-4 ring-[#dcfce7]'
                        : done
                          ? 'bg-[#14532d] text-white'
                          : 'bg-[#eefbf3] text-[#526358] border border-[#14532d]/20'
                    }`}
                  >
                    {done ? <Check className="h-3.5 w-3.5" /> : s.id}
                  </div>
                  <span
                    className={`text-[11px] font-medium truncate max-w-full ${
                      active ? 'text-[#14532d] font-semibold' : 'text-[#526358]'
                    }`}
                  >
                    {s.title}
                  </span>
                </button>
                {idx < STEPS.length - 1 && (
                  <div
                    className={`h-0.5 w-4 shrink-0 -mt-4 ${
                      s.id < step ? 'bg-[#14532d]' : 'bg-[#14532d]/15'
                    }`}
                  />
                )}
              </div>
            );
          })}
        </div>

        {error && (
          <div className="flex items-start gap-2.5 p-3 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-[#991b1b]">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="min-h-[300px]">
          {step === 1 && (
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2 flex items-center gap-4 p-3.5 rounded-xl bg-[#f8faf5] border border-[#14532d]/12">
                <div className="h-20 w-16 rounded-lg bg-[#dcfce7] border border-[#14532d]/15 overflow-hidden flex items-center justify-center shrink-0">
                  {form.foto ? (
                    <img src={form.foto} alt="Foto guru" className="h-full w-full object-cover" />
                  ) : (
                    <ImagePlus className="h-6 w-6 text-[#14532d]/45" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-[#14532d]">Foto Profil Guru</p>
                  <p className="text-[11px] text-[#526358]">Otomatis dikompres agar ringan.</p>
                  <div className="mt-2 flex gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-medium cursor-pointer">
                      <ImagePlus className="h-3.5 w-3.5" />
                      {uploadingFoto ? 'Memproses...' : 'Pilih Foto'}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={uploadingFoto}
                        onChange={(e) => void handleFotoChange(e.target.files?.[0])}
                      />
                    </label>
                    {form.foto && (
                      <button
                        type="button"
                        onClick={() => setField('foto', '')}
                        className="px-2.5 py-1.5 rounded-lg border border-red-200 text-red-700 text-xs cursor-pointer"
                      >
                        Hapus
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className={labelCls}>Nama Lengkap beserta Gelar{req}</label>
                <input
                  type="text"
                  maxLength={MAX_LEN.displayName}
                  value={form.nama || ''}
                  onChange={(e) => setField('nama', e.target.value)}
                  placeholder="Contoh: Ustadz Ahmad Hidayat, S.Pd.I"
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>Email Google (Untuk Login Otomatis){req}</label>
                <input
                  type="email"
                  maxLength={MAX_LEN.email}
                  value={form.email || ''}
                  onChange={(e) => setField('email', e.target.value)}
                  placeholder="guru@domain.com"
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>Nomor HP / WhatsApp</label>
                <input
                  type="tel"
                  maxLength={MAX_LEN.noHp}
                  value={form.noHp || ''}
                  onChange={(e) => setField('noHp', e.target.value)}
                  placeholder="081234567890"
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>NIK (16 Digit)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={16}
                  value={form.nik || ''}
                  onChange={(e) => setField('nik', e.target.value.replace(/\D/g, ''))}
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>NIP</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={MAX_LEN.nip}
                  value={form.nip || ''}
                  onChange={(e) => setField('nip', e.target.value.replace(/\D/g, ''))}
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>NUPTK</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={MAX_LEN.nuptk}
                  value={form.nuptk || ''}
                  onChange={(e) => setField('nuptk', e.target.value.replace(/\D/g, ''))}
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>Jenis Kelamin</label>
                <select
                  value={form.jenisKelamin || 'L'}
                  onChange={(e) => setField('jenisKelamin', e.target.value as Gender)}
                  className={inputCls}
                >
                  <option value="L">Laki-laki (Ustadz)</option>
                  <option value="P">Perempuan (Ustadzah)</option>
                </select>
              </div>

              <div>
                <label className={labelCls}>Tempat Lahir</label>
                <input
                  type="text"
                  maxLength={MAX_LEN.tempatLahir}
                  value={form.tempatLahir || ''}
                  onChange={(e) => setField('tempatLahir', e.target.value)}
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>Tanggal Lahir</label>
                <input
                  type="date"
                  value={form.tanggalLahir || ''}
                  onChange={(e) => setField('tanggalLahir', e.target.value)}
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>Agama</label>
                <input
                  type="text"
                  maxLength={MAX_LEN.agama}
                  value={form.agama || 'Islam'}
                  onChange={(e) => setField('agama', e.target.value)}
                  className={inputCls}
                />
              </div>

              <div className="sm:col-span-2">
                <label className={labelCls}>Alamat Lengkap</label>
                <textarea
                  rows={2}
                  maxLength={MAX_LEN.alamat}
                  value={form.alamat || ''}
                  onChange={(e) => setField('alamat', e.target.value)}
                  className={inputCls}
                />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className={labelCls}>Status Kepegawaian</label>
                <select
                  value={form.statusKepegawaian || 'GTY'}
                  onChange={(e) =>
                    setField('statusKepegawaian', e.target.value as StatusKepegawaian)
                  }
                  className={inputCls}
                >
                  {STATUS_KEPEG_OPTIONS.map((o) => (
                    <option key={o} value={o}>{o}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Jabatan</label>
                <input
                  type="text"
                  list="jabatan-presets"
                  maxLength={MAX_LEN.jabatan}
                  value={form.jabatan || ''}
                  onChange={(e) => setField('jabatan', e.target.value)}
                  className={inputCls}
                />
                <datalist id="jabatan-presets">
                  {JABATAN_PRESETS.map((j) => (
                    <option key={j} value={j} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className={labelCls}>Tanggal Mulai Mengajar (TMT)</label>
                <input
                  type="date"
                  value={form.tmt || ''}
                  onChange={(e) => setField('tmt', e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Golongan / Pangkat (Opsional)</label>
                <input
                  type="text"
                  maxLength={MAX_LEN.golongan}
                  value={form.golongan || ''}
                  onChange={(e) => setField('golongan', e.target.value)}
                  placeholder="Contoh: III/a"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Status Sertifikasi</label>
                <select
                  value={form.statusSertifikasi || 'Belum'}
                  onChange={(e) =>
                    setField('statusSertifikasi', e.target.value as StatusSertifikasi)
                  }
                  className={inputCls}
                >
                  <option value="Belum">Belum</option>
                  <option value="Sudah">Sudah</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Nomor Sertifikat Pendidik</label>
                <input
                  type="text"
                  maxLength={MAX_LEN.noSertifikat}
                  value={form.noSertifikat || ''}
                  onChange={(e) => setField('noSertifikat', e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Status Aktif</label>
                <select
                  value={form.status || 'aktif'}
                  onChange={(e) => setField('status', e.target.value as TeacherStatus)}
                  className={inputCls}
                >
                  <option value="aktif">Aktif</option>
                  <option value="nonaktif">Nonaktif</option>
                </select>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className={labelCls}>Pendidikan Terakhir</label>
                <select
                  value={form.pendidikanTerakhir || ''}
                  onChange={(e) => setField('pendidikanTerakhir', e.target.value)}
                  className={inputCls}
                >
                  <option value="">— Pilih —</option>
                  {PENDIDIKAN_OPTIONS.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Jurusan / Program Studi</label>
                <input
                  type="text"
                  maxLength={MAX_LEN.jurusan}
                  value={form.jurusan || ''}
                  onChange={(e) => setField('jurusan', e.target.value)}
                  placeholder="Contoh: Pendidikan Agama Islam"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Perguruan Tinggi</label>
                <input
                  type="text"
                  maxLength={MAX_LEN.perguruanTinggi}
                  value={form.perguruanTinggi || ''}
                  onChange={(e) => setField('perguruanTinggi', e.target.value)}
                  placeholder="Contoh: STAI Al Bahjah"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Tahun Lulus</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={form.tahunLulus || ''}
                  onChange={(e) => setField('tahunLulus', e.target.value.replace(/\D/g, ''))}
                  placeholder="2018"
                  className={inputCls}
                />
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <div>
                <label className={labelCls}>Mata Pelajaran yang Diampu (bisa pilih lebih dari satu)</label>
                <div className="flex flex-wrap gap-2 p-3 rounded-xl bg-[#f8faf5] border border-[#14532d]/12 max-h-36 overflow-y-auto">
                  {mapelList.map((m) => {
                    const checked = (form.mapelDiampu || []).includes(m.nama);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => toggleMapel(m.nama)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                          checked
                            ? 'bg-[#16a34a] border-[#16a34a] text-white'
                            : 'bg-white border-[#14532d]/20 text-[#14532d] hover:bg-[#dcfce7]'
                        }`}
                      >
                        {m.nama}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className={labelCls}>
                  Kelas yang Diajar (menentukan akses daftar santri untuk akun Guru ini)
                </label>
                <div className="flex flex-wrap gap-2 p-3 rounded-xl bg-[#f8faf5] border border-[#14532d]/12">
                  {kelasList.map((k) => {
                    const checked = (form.kelasDiampuIds || []).includes(k.id);
                    return (
                      <button
                        key={k.id}
                        type="button"
                        onClick={() => toggleKelas(k)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                          checked
                            ? 'bg-[#14532d] border-[#14532d] text-white'
                            : 'bg-white border-[#14532d]/20 text-[#14532d] hover:bg-[#dcfce7]'
                        }`}
                      >
                        {k.nama}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelCls}>Wali Kelas untuk Kelas (Opsional)</label>
                  <select
                    value={form.waliKelasId || ''}
                    onChange={(e) => setField('waliKelasId', e.target.value)}
                    className={inputCls}
                  >
                    <option value="">— Bukan Wali Kelas —</option>
                    {kelasList.map((k) => (
                      <option key={k.id} value={k.id}>{k.nama}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Jumlah Jam Mengajar / Minggu (Otomatis dari Jadwal)</label>
                  <div className="px-3.5 py-2 rounded-xl bg-[#eefbf3] border border-[#16a34a]/25 text-sm font-bold text-[#14532d] tabular-nums">
                    {weeklyJam} JP / minggu
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <label className={labelCls}>Tugas Tambahan</label>
                  <input
                    type="text"
                    maxLength={MAX_LEN.tugasTambahan}
                    value={form.tugasTambahan || ''}
                    onChange={(e) => setField('tugasTambahan', e.target.value)}
                    placeholder="Contoh: Pembina Pramuka, Koordinator Tahfidz"
                    className={inputCls}
                  />
                </div>
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-[#14532d]">
                  Riwayat Pelatihan / Diklat
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setPelatihan((p) => [
                      ...p,
                      { nama: '', penyelenggara: '', tahun: String(new Date().getFullYear()) },
                    ])
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#eefbf3] text-[#14532d] hover:bg-[#dcfce7] text-xs font-semibold cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tambah Baris
                </button>
              </div>

              {pelatihan.length === 0 ? (
                <p className="text-xs text-[#526358] p-4 rounded-xl bg-[#f8faf5] border border-[#14532d]/10">
                  Belum ada riwayat pelatihan. Klik &ldquo;Tambah Baris&rdquo; untuk menambahkan.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {pelatihan.map((item, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 rounded-xl bg-[#f8faf5] border border-[#14532d]/10 items-center"
                    >
                      <input
                        type="text"
                        placeholder="Nama Pelatihan"
                        value={item.nama}
                        onChange={(e) =>
                          setPelatihan((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, nama: e.target.value } : x)),
                          )
                        }
                        className="sm:col-span-5 px-3 py-1.5 rounded-lg border border-[#14532d]/20 text-xs bg-white"
                      />
                      <input
                        type="text"
                        placeholder="Penyelenggara"
                        value={item.penyelenggara}
                        onChange={(e) =>
                          setPelatihan((prev) =>
                            prev.map((x, i) =>
                              i === idx ? { ...x, penyelenggara: e.target.value } : x,
                            ),
                          )
                        }
                        className="sm:col-span-4 px-3 py-1.5 rounded-lg border border-[#14532d]/20 text-xs bg-white"
                      />
                      <input
                        type="text"
                        placeholder="Tahun"
                        maxLength={4}
                        value={item.tahun}
                        onChange={(e) =>
                          setPelatihan((prev) =>
                            prev.map((x, i) =>
                              i === idx ? { ...x, tahun: e.target.value.replace(/\D/g, '') } : x,
                            ),
                          )
                        }
                        className="sm:col-span-2 px-3 py-1.5 rounded-lg border border-[#14532d]/20 text-xs bg-white"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setPelatihan((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="sm:col-span-1 p-1.5 text-red-600 hover:bg-red-50 rounded-lg cursor-pointer justify-self-end"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div>
                <label className={labelCls}>Catatan Tambahan</label>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={form.catatan || ''}
                  onChange={(e) => setField('catatan', e.target.value)}
                  className={inputCls}
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="pt-4 border-t border-[#14532d]/10 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={step === 1 || saving}
              onClick={() => setStep((s) => Math.max(1, s - 1))}
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-[#14532d]/20 text-sm font-medium text-[#14532d] hover:bg-[#dcfce7]/50 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
              Sebelumnya
            </button>
            {step < STEPS.length && (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(STEPS.length, s + 1))}
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-[#eefbf3] border border-[#16a34a]/30 text-sm font-semibold text-[#14532d] hover:bg-[#dcfce7] cursor-pointer"
              >
                Selanjutnya
                <ChevronRight className="h-4 w-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSubmit()}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Menyimpan...' : 'Simpan Data Guru'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
