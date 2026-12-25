import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Save,
  Trash2,
} from 'lucide-react';
import { compressImageToDataUrl, isValidIndonesianPhone } from '../../lib/imageUtils';
import { MAX_LEN, type Gender, type Kelas, type Santri, type StudentStatus } from '../../types';
import { Modal } from '../Modal';

interface SantriWizardModalProps {
  open: boolean;
  onClose: () => void;
  editing: Santri | null;
  existingSantri: Santri[];
  kelasList: Kelas[];
  onSave: (data: Partial<Santri>, isDraft: boolean) => Promise<void>;
}

const STEPS = [
  { id: 1, title: 'Data Pribadi' },
  { id: 2, title: 'Alamat' },
  { id: 3, title: 'Orang Tua / Wali' },
  { id: 4, title: 'Data Akademik' },
  { id: 5, title: 'Data Tambahan' },
];

const PENGHASILAN_OPTIONS = [
  '',
  'Kurang dari Rp 1.000.000',
  'Rp 1.000.000 - Rp 2.000.000',
  'Rp 2.000.000 - Rp 3.000.000',
  'Rp 3.000.000 - Rp 5.000.000',
  'Rp 5.000.000 - Rp 10.000.000',
  'Lebih dari Rp 10.000.000',
];

const AGAMA_OPTIONS = ['Islam', 'Kristen', 'Katolik', 'Hindu', 'Buddha', 'Konghucu'];
const GOLDAR_OPTIONS = ['', 'A', 'B', 'AB', 'O', 'Tidak Diketahui'];

export function SantriWizardModal({
  open,
  onClose,
  editing,
  existingSantri,
  kelasList,
  onSave,
}: SantriWizardModalProps) {
  const [step, setStep] = useState(1);
  const [form, setForm] = useState<Partial<Santri>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingFoto, setUploadingFoto] = useState(false);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setError(null);
    if (editing) {
      setForm({ ...editing });
    } else {
      const defaultKelas = kelasList[0];
      setForm({
        jenisKelamin: 'L',
        agama: 'Islam',
        status: 'aktif',
        tahunMasuk: String(new Date().getFullYear()),
        kelasId: defaultKelas?.id || '',
        kelasNama: defaultKelas?.nama || '',
        tingkat: defaultKelas?.tingkat || 1,
        tanggalDiterima: new Date().toISOString().slice(0, 10),
        foto: '',
      });
    }
  }, [open, editing, kelasList]);

  const setField = <K extends keyof Santri>(key: K, val: Santri[K]) => {
    setForm((prev) => ({ ...prev, [key]: val }));
    setError(null);
  };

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

  const validateAll = (asDraft: boolean): string | null => {
    const nama = (form.nama || '').trim();
    const nis = (form.nis || '').trim();
    const nisn = (form.nisn || '').trim();
    const nik = (form.nik || '').trim();

    if (!nama || nama.length < 2) {
      return 'Nama lengkap santri wajib diisi (minimal 2 karakter).';
    }
    if (!nis) {
      return 'NIS wajib diisi.';
    }
    if (!/^\d+$/.test(nis)) {
      return 'NIS hanya boleh berisi angka.';
    }
    const dupNis = existingSantri.find(
      (s) => s.id !== editing?.id && s.nis.trim() === nis,
    );
    if (dupNis) {
      return `NIS ${nis} sudah terdaftar atas nama ${dupNis.nama}.`;
    }

    if (nisn) {
      if (!/^\d+$/.test(nisn)) {
        return 'NISN hanya boleh berisi angka.';
      }
      const dupNisn = existingSantri.find(
        (s) => s.id !== editing?.id && (s.nisn || '').trim() === nisn,
      );
      if (dupNisn) {
        return `NISN ${nisn} sudah terdaftar atas nama ${dupNisn.nama}.`;
      }
    }

    if (nik && !/^\d{16}$/.test(nik)) {
      return 'NIK harus terdiri dari tepat 16 digit angka.';
    }

    if (form.tanggalLahir) {
      const d = new Date(`${form.tanggalLahir}T00:00:00`);
      if (Number.isNaN(d.getTime()) || d.getTime() > Date.now()) {
        return 'Tanggal lahir tidak valid atau berada di masa depan.';
      }
    }

    if (form.noHpWali && !isValidIndonesianPhone(form.noHpWali)) {
      return 'Format nomor HP/WA wali belum valid (contoh: 081234567890).';
    }

    if (!asDraft) {
      if (!nisn) return 'NISN wajib diisi untuk simpan lengkap (atau klik Simpan sebagai Draf).';
      if (!form.kelasId) return 'Kelas saat ini wajib dipilih.';
      if (!form.jenisKelamin) return 'Jenis kelamin wajib dipilih.';
      if (!form.alamat?.trim()) return 'Alamat lengkap wajib diisi (atau simpan sebagai Draf).';
      if (!form.namaAyah?.trim() && !form.namaWali?.trim()) {
        return 'Nama Ayah atau Nama Wali wajib diisi (atau simpan sebagai Draf).';
      }
    }

    return null;
  };

  const handleSubmit = async (asDraft: boolean) => {
    const errMsg = validateAll(asDraft);
    if (errMsg) {
      setError(errMsg);
      return;
    }
    setSaving(true);
    try {
      const selectedKelas = kelasList.find((k) => k.id === form.kelasId);
      await onSave(
        {
          ...form,
          kelasNama: selectedKelas?.nama || form.kelasNama || '',
          tingkat: selectedKelas?.tingkat || form.tingkat || 1,
          isDraft: asDraft,
        },
        asDraft,
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan data santri.');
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
      title={editing ? 'Edit Biodata Santri' : 'Tambah Santri Baru'}
      subtitle="Isi biodata santri per langkah. Kolom bertanda bintang merah (*) wajib diisi."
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
                  className="flex flex-col items-center gap-1 w-full cursor-pointer group"
                >
                  <div
                    className={`h-7 w-7 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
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

        {/* Error Message */}
        {error && (
          <div className="flex items-start gap-2.5 p-3 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-[#991b1b]">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Step Content */}
        <div className="min-h-[300px]">
          {step === 1 && (
            <div className="grid sm:grid-cols-2 gap-4">
              {/* Photo Uploader */}
              <div className="sm:col-span-2 flex items-center gap-4 p-3.5 rounded-xl bg-[#f8faf5] border border-[#14532d]/12">
                <div className="h-20 w-16 rounded-lg bg-[#dcfce7] border border-[#14532d]/15 overflow-hidden flex items-center justify-center shrink-0">
                  {form.foto ? (
                    <img
                      src={form.foto}
                      alt="Foto santri"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <ImagePlus className="h-6 w-6 text-[#14532d]/45" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-[#14532d]">
                    Pas Foto Santri (3×4)
                  </p>
                  <p className="text-[11px] text-[#526358] mt-0.5">
                    Gambar otomatis dikompres agar ringan (JPG/PNG/WebP).
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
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
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 text-red-700 text-xs font-medium hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Hapus
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className={labelCls}>Nama Lengkap{req}</label>
                <input
                  type="text"
                  maxLength={MAX_LEN.santriNama}
                  value={form.nama || ''}
                  onChange={(e) => setField('nama', e.target.value)}
                  placeholder="Contoh: Muhammad Azzam Al Fatih"
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>Nama Panggilan</label>
                <input
                  type="text"
                  maxLength={MAX_LEN.namaPanggilan}
                  value={form.namaPanggilan || ''}
                  onChange={(e) => setField('namaPanggilan', e.target.value)}
                  placeholder="Contoh: Azzam"
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>Jenis Kelamin{req}</label>
                <select
                  value={form.jenisKelamin || 'L'}
                  onChange={(e) => setField('jenisKelamin', e.target.value as Gender)}
                  className={inputCls}
                >
                  <option value="L">Laki-laki (Putra)</option>
                  <option value="P">Perempuan (Putri)</option>
                </select>
              </div>

              <div>
                <label className={labelCls}>NIS (Angka Unik){req}</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={MAX_LEN.nis}
                  value={form.nis || ''}
                  onChange={(e) => setField('nis', e.target.value.replace(/\D/g, ''))}
                  placeholder="Contoh: 2025001"
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>NISN (Angka Unik){req}</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={MAX_LEN.nisn}
                  value={form.nisn || ''}
                  onChange={(e) => setField('nisn', e.target.value.replace(/\D/g, ''))}
                  placeholder="10 digit NISN"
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
                  placeholder="16 digit NIK sesuai KK"
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>Agama</label>
                <select
                  value={form.agama || 'Islam'}
                  onChange={(e) => setField('agama', e.target.value)}
                  className={inputCls}
                >
                  {AGAMA_OPTIONS.map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className={labelCls}>Tempat Lahir</label>
                <input
                  type="text"
                  maxLength={MAX_LEN.tempatLahir}
                  value={form.tempatLahir || ''}
                  onChange={(e) => setField('tempatLahir', e.target.value)}
                  placeholder="Contoh: Cirebon"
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
                <label className={labelCls}>Anak ke-</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={MAX_LEN.anakKe}
                  value={form.anakKe || ''}
                  onChange={(e) => setField('anakKe', e.target.value.replace(/\D/g, ''))}
                  placeholder="1"
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>Jumlah Saudara</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={MAX_LEN.jumlahSaudara}
                  value={form.jumlahSaudara || ''}
                  onChange={(e) => setField('jumlahSaudara', e.target.value.replace(/\D/g, ''))}
                  placeholder="2"
                  className={inputCls}
                />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className={labelCls}>Alamat Lengkap{req}</label>
                <textarea
                  rows={3}
                  maxLength={MAX_LEN.alamat}
                  value={form.alamat || ''}
                  onChange={(e) => setField('alamat', e.target.value)}
                  placeholder="Jalan, nomor rumah, dusun/komplek..."
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>RT / RW</label>
                <input
                  type="text"
                  maxLength={MAX_LEN.rtRw}
                  value={form.rtRw || ''}
                  onChange={(e) => setField('rtRw', e.target.value)}
                  placeholder="002/004"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Desa / Kelurahan</label>
                <input
                  type="text"
                  maxLength={MAX_LEN.wilayah}
                  value={form.desa || ''}
                  onChange={(e) => setField('desa', e.target.value)}
                  placeholder="Sendang"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Kecamatan</label>
                <input
                  type="text"
                  maxLength={MAX_LEN.wilayah}
                  value={form.kecamatan || ''}
                  onChange={(e) => setField('kecamatan', e.target.value)}
                  placeholder="Sumber"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Kabupaten / Kota</label>
                <input
                  type="text"
                  maxLength={MAX_LEN.wilayah}
                  value={form.kabupaten || ''}
                  onChange={(e) => setField('kabupaten', e.target.value)}
                  placeholder="Kab. Cirebon"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Provinsi</label>
                <input
                  type="text"
                  maxLength={MAX_LEN.wilayah}
                  value={form.provinsi || ''}
                  onChange={(e) => setField('provinsi', e.target.value)}
                  placeholder="Jawa Barat"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Kode Pos</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={MAX_LEN.kodePos}
                  value={form.kodePos || ''}
                  onChange={(e) => setField('kodePos', e.target.value.replace(/\D/g, ''))}
                  placeholder="45611"
                  className={inputCls}
                />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>Nomor HP / WhatsApp Wali</label>
                <input
                  type="tel"
                  maxLength={MAX_LEN.noHp}
                  value={form.noHpWali || ''}
                  onChange={(e) => setField('noHpWali', e.target.value)}
                  placeholder="081234567890"
                  className={inputCls}
                />
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className={labelCls}>Nama Ayah{req}</label>
                <input
                  type="text"
                  maxLength={MAX_LEN.namaWali}
                  value={form.namaAyah || ''}
                  onChange={(e) => setField('namaAyah', e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Pekerjaan Ayah</label>
                <input
                  type="text"
                  maxLength={MAX_LEN.pekerjaan}
                  value={form.pekerjaanAyah || ''}
                  onChange={(e) => setField('pekerjaanAyah', e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Nama Ibu</label>
                <input
                  type="text"
                  maxLength={MAX_LEN.namaWali}
                  value={form.namaIbu || ''}
                  onChange={(e) => setField('namaIbu', e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Pekerjaan Ibu</label>
                <input
                  type="text"
                  maxLength={MAX_LEN.pekerjaan}
                  value={form.pekerjaanIbu || ''}
                  onChange={(e) => setField('pekerjaanIbu', e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Nama Wali (Opsional)</label>
                <input
                  type="text"
                  maxLength={MAX_LEN.namaWali}
                  value={form.namaWali || ''}
                  onChange={(e) => setField('namaWali', e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Pekerjaan Wali</label>
                <input
                  type="text"
                  maxLength={MAX_LEN.pekerjaan}
                  value={form.pekerjaanWali || ''}
                  onChange={(e) => setField('pekerjaanWali', e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Nomor HP / WA Kontak Utama</label>
                <input
                  type="tel"
                  maxLength={MAX_LEN.noHp}
                  value={form.noHpWali || ''}
                  onChange={(e) => setField('noHpWali', e.target.value)}
                  placeholder="081234567890"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Penghasilan Orang Tua / Wali</label>
                <select
                  value={form.penghasilan || ''}
                  onChange={(e) => setField('penghasilan', e.target.value)}
                  className={inputCls}
                >
                  <option value="">— Pilih Rentang —</option>
                  {PENGHASILAN_OPTIONS.filter(Boolean).map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className={labelCls}>Kelas Saat Ini{req}</label>
                <select
                  value={form.kelasId || ''}
                  onChange={(e) => {
                    const k = kelasList.find((x) => x.id === e.target.value);
                    setForm((prev) => ({
                      ...prev,
                      kelasId: e.target.value,
                      kelasNama: k?.nama || '',
                      tingkat: k?.tingkat || 1,
                    }));
                  }}
                  className={inputCls}
                >
                  <option value="">— Pilih Kelas —</option>
                  {kelasList.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.nama} (Tingkat {k.tingkat})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Tahun Masuk</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={form.tahunMasuk || ''}
                  onChange={(e) => setField('tahunMasuk', e.target.value.replace(/\D/g, ''))}
                  placeholder="2025"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Asal Sekolah (TK/RA/SD Sebelumnya)</label>
                <input
                  type="text"
                  maxLength={MAX_LEN.asalSekolah}
                  value={form.asalSekolah || ''}
                  onChange={(e) => setField('asalSekolah', e.target.value)}
                  placeholder="Contoh: RA Al Bahjah"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Status Santri</label>
                <select
                  value={form.status || 'aktif'}
                  onChange={(e) => setField('status', e.target.value as StudentStatus)}
                  className={inputCls}
                >
                  <option value="aktif">Aktif</option>
                  <option value="lulus">Lulus</option>
                  <option value="pindah">Pindah / Mutasi</option>
                  <option value="keluar">Keluar</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Tanggal Diterima</label>
                <input
                  type="date"
                  value={form.tanggalDiterima || ''}
                  onChange={(e) => setField('tanggalDiterima', e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Target Hafalan</label>
                <input
                  type="text"
                  maxLength={MAX_LEN.targetHafalan}
                  value={form.targetHafalan || ''}
                  onChange={(e) => setField('targetHafalan', e.target.value)}
                  placeholder="Contoh: Juz 30 / 2 Juz"
                  className={inputCls}
                />
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className={labelCls}>Golongan Darah</label>
                <select
                  value={form.golonganDarah || ''}
                  onChange={(e) => setField('golonganDarah', e.target.value)}
                  className={inputCls}
                >
                  <option value="">— Pilih —</option>
                  {GOLDAR_OPTIONS.filter(Boolean).map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>Riwayat Penyakit / Alergi</label>
                <textarea
                  rows={3}
                  maxLength={MAX_LEN.riwayatPenyakit}
                  value={form.riwayatPenyakit || ''}
                  onChange={(e) => setField('riwayatPenyakit', e.target.value)}
                  placeholder="Kosongkan jika tidak ada..."
                  className={inputCls}
                />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>Catatan Khusus</label>
                <textarea
                  rows={3}
                  maxLength={MAX_LEN.catatanKhusus}
                  value={form.catatanKhusus || ''}
                  onChange={(e) => setField('catatanKhusus', e.target.value)}
                  placeholder="Informasi tambahan penting untuk wali kelas atau UKS..."
                  className={inputCls}
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer Controls */}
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

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSubmit(true)}
              className="px-3.5 py-2 rounded-xl border border-[#ca8a04]/40 bg-[#fef9c3]/60 hover:bg-[#fef9c3] text-[#854d0e] text-xs sm:text-sm font-semibold cursor-pointer disabled:opacity-50"
            >
              Simpan sebagai Draf
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSubmit(false)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Menyimpan...' : 'Simpan Lengkap'}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
