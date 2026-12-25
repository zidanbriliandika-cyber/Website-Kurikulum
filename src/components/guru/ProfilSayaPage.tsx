import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ImagePlus,
  Lock,
  Plus,
  Save,
  Trash2,
  UserCircle2,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { compressImageToDataUrl, isValidIndonesianPhone } from '../../lib/imageUtils';
import {
  fetchOwnGuruProfile,
  updateOwnGuruSelfProfile,
} from '../../services/peopleService';
import {
  MAX_LEN,
  type Guru,
  type RiwayatPelatihan,
} from '../../types';

interface ProfilSayaPageProps {
  onNotify: (type: 'success' | 'error', text: string) => void;
}

const PENDIDIKAN_OPTIONS = ['SMA/MA', 'D3', 'S1', 'S2', 'S3'];

export function ProfilSayaPage({ onNotify }: ProfilSayaPageProps) {
  const { profile, actor } = useAuth();
  const [guru, setGuru] = useState<Guru | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingFoto, setUploadingFoto] = useState(false);

  const [foto, setFoto] = useState('');
  const [tempatLahir, setTempatLahir] = useState('');
  const [tanggalLahir, setTanggalLahir] = useState('');
  const [agama, setAgama] = useState('Islam');
  const [noHp, setNoHp] = useState('');
  const [alamat, setAlamat] = useState('');
  const [pendidikanTerakhir, setPendidikanTerakhir] = useState('');
  const [jurusan, setJurusan] = useState('');
  const [perguruanTinggi, setPerguruanTinggi] = useState('');
  const [tahunLulus, setTahunLulus] = useState('');
  const [catatan, setCatatan] = useState('');
  const [pelatihan, setPelatihan] = useState<RiwayatPelatihan[]>([]);

  const loadOwn = useCallback(async () => {
    if (!profile?.guruId) {
      setLoading(false);
      setGuru(null);
      return;
    }
    setLoading(true);
    try {
      const data = await fetchOwnGuruProfile(profile.guruId);
      setGuru(data);
      if (data) {
        setFoto(data.foto || '');
        setTempatLahir(data.tempatLahir || '');
        setTanggalLahir(data.tanggalLahir || '');
        setAgama(data.agama || 'Islam');
        setNoHp(data.noHp || '');
        setAlamat(data.alamat || '');
        setPendidikanTerakhir(data.pendidikanTerakhir || '');
        setJurusan(data.jurusan || '');
        setPerguruanTinggi(data.perguruanTinggi || '');
        setTahunLulus(data.tahunLulus || '');
        setCatatan(data.catatan || '');
        setPelatihan(data.riwayatPelatihan ? [...data.riwayatPelatihan] : []);
      }
    } catch {
      onNotify('error', 'Gagal memuat profil guru Anda.');
    } finally {
      setLoading(false);
    }
  }, [onNotify, profile?.guruId]);

  useEffect(() => {
    void loadOwn();
  }, [loadOwn]);

  const handleFoto = async (file?: File | null) => {
    if (!file) return;
    setUploadingFoto(true);
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setFoto(dataUrl);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memproses foto.');
    } finally {
      setUploadingFoto(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guru) return;
    if (noHp && !isValidIndonesianPhone(noHp)) {
      onNotify('error', 'Format nomor HP/WA Indonesia tidak valid (contoh: 081234567890).');
      return;
    }
    setSaving(true);
    try {
      await updateOwnGuruSelfProfile(
        guru.id,
        guru.nama,
        {
          foto,
          tempatLahir,
          tanggalLahir,
          agama,
          noHp,
          alamat,
          pendidikanTerakhir,
          jurusan,
          perguruanTinggi,
          tahunLulus,
          riwayatPelatihan: pelatihan.filter(
            (p) => p.nama.trim() || p.penyelenggara.trim(),
          ),
          catatan,
        },
        actor,
      );
      onNotify('success', 'Profil Anda berhasil diperbarui dan tercatat di Log Aktivitas.');
      await loadOwn();
    } catch {
      onNotify('error', 'Gagal menyimpan perubahan profil. Silakan coba kembali.');
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'w-full px-3.5 py-2 rounded-xl border border-[#14532d]/20 bg-white text-sm text-[#17281e] focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 focus:border-[#16a34a]';
  const lockedCls =
    'w-full px-3.5 py-2 rounded-xl border border-[#14532d]/10 bg-[#f8faf5] text-sm text-[#526358]';

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-28 rounded-2xl bg-[#eefbf3] animate-pulse" />
        <div className="h-72 rounded-2xl bg-[#eefbf3] animate-pulse" />
      </div>
    );
  }

  if (!guru) {
    return (
      <div className="bg-white rounded-2xl border border-[#14532d]/12 p-8 text-center max-w-2xl mx-auto animate-fade-up">
        <UserCircle2 className="h-12 w-12 mx-auto text-[#14532d]/30 mb-3" />
        <h2 className="font-display text-lg font-semibold text-[#14532d]">
          Profil Guru Belum Terhubung
        </h2>
        <p className="text-sm text-[#526358] mt-2 leading-relaxed">
          Akun login <strong>{profile?.email}</strong> belum terhubung ke data induk
          guru di sistem. Mohon hubungi Admin Kurikulum agar email Anda didaftarkan
          pada menu <strong>Data Guru</strong>.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={(e) => void handleSave(e)} className="space-y-5 animate-fade-up">
      <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-[#14532d]">
              Profil Saya
            </h2>
            <p className="text-xs sm:text-sm text-[#526358] mt-0.5">
              Perbarui foto, kontak, alamat, pendidikan, dan riwayat pelatihan Anda.
              Setiap perubahan dicatat otomatis dalam Log Aktivitas.
            </p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Menyimpan...' : 'Simpan Profil'}
          </button>
        </div>

        {/* Locked notice */}
        <div className="mt-5 p-3.5 rounded-xl bg-[#eefbf3] border border-[#16a34a]/20 flex items-start gap-2.5 text-xs text-[#14532d]">
          <Lock className="h-4 w-4 text-[#16a34a] shrink-0 mt-0.5" />
          <span>
            Data kepegawaian resmi (<strong>Nama, Email, NIP, NUPTK, NIK, Jabatan, Status Kepegawaian, Sertifikasi, Penugasan, dan Peran Akun</strong>) hanya dapat diubah oleh Admin Kurikulum.
          </span>
        </div>

        {/* Read-only block */}
        <div className="mt-5 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#526358] mb-1">Nama Lengkap &amp; Gelar</label>
            <div className={lockedCls}>{guru.nama}</div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#526358] mb-1">Email Login Google</label>
            <div className={lockedCls}>{guru.email || profile?.email || '-'}</div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#526358] mb-1">NIP / NUPTK</label>
            <div className={`${lockedCls} tabular-nums`}>
              {[guru.nip, guru.nuptk].filter(Boolean).join(' / ') || '-'}
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#526358] mb-1">Jabatan</label>
            <div className={lockedCls}>{guru.jabatan}</div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#526358] mb-1">Status Kepegawaian</label>
            <div className={lockedCls}>{guru.statusKepegawaian || '-'}</div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#526358] mb-1">Sertifikasi Pendidik</label>
            <div className={lockedCls}>
              {guru.statusSertifikasi || 'Belum'}
              {guru.noSertifikat ? ` (${guru.noSertifikat})` : ''}
            </div>
          </div>
        </div>
      </div>

      {/* Editable Section */}
      <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-5 sm:p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-xl bg-[#f8faf5] border border-[#14532d]/10">
          <div className="h-24 w-20 rounded-xl bg-[#dcfce7] border border-[#14532d]/15 overflow-hidden flex items-center justify-center shrink-0">
            {foto ? (
              <img src={foto} alt={guru.nama} className="h-full w-full object-cover" />
            ) : (
              <ImagePlus className="h-6 w-6 text-[#14532d]/40" />
            )}
          </div>
          <div className="flex-1">
            <p className="text-sm font-semibold text-[#14532d]">Foto Profil</p>
            <p className="text-xs text-[#526358]">
              Pilih foto formal berlatar rapi. Ukuran otomatis dikompres.
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <label className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-semibold cursor-pointer">
                <ImagePlus className="h-3.5 w-3.5" />
                {uploadingFoto ? 'Memproses...' : 'Unggah Foto Baru'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  disabled={uploadingFoto}
                  onChange={(e) => void handleFoto(e.target.files?.[0])}
                />
              </label>
              {foto && (
                <button
                  type="button"
                  onClick={() => setFoto('')}
                  className="px-3 py-1.5 rounded-lg border border-red-200 text-red-700 text-xs font-medium cursor-pointer"
                >
                  Hapus Foto
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#3b4d42] mb-1">Nomor HP / WhatsApp</label>
            <input
              type="tel"
              maxLength={MAX_LEN.noHp}
              value={noHp}
              onChange={(e) => setNoHp(e.target.value)}
              placeholder="081234567890"
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#3b4d42] mb-1">Agama</label>
            <input
              type="text"
              maxLength={MAX_LEN.agama}
              value={agama}
              onChange={(e) => setAgama(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#3b4d42] mb-1">Tempat Lahir</label>
            <input
              type="text"
              maxLength={MAX_LEN.tempatLahir}
              value={tempatLahir}
              onChange={(e) => setTempatLahir(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#3b4d42] mb-1">Tanggal Lahir</label>
            <input
              type="date"
              value={tanggalLahir}
              onChange={(e) => setTanggalLahir(e.target.value)}
              className={inputCls}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#3b4d42] mb-1">Alamat Lengkap</label>
            <textarea
              rows={2}
              maxLength={MAX_LEN.alamat}
              value={alamat}
              onChange={(e) => setAlamat(e.target.value)}
              className={inputCls}
            />
          </div>
        </div>

        <div className="border-t border-[#14532d]/10 pt-5">
          <h3 className="font-display text-sm font-semibold text-[#14532d] mb-3">
            Pendidikan Terakhir
          </h3>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#3b4d42] mb-1">Jenjang</label>
              <select
                value={pendidikanTerakhir}
                onChange={(e) => setPendidikanTerakhir(e.target.value)}
                className={inputCls}
              >
                <option value="">— Pilih —</option>
                {PENDIDIKAN_OPTIONS.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#3b4d42] mb-1">Jurusan</label>
              <input
                type="text"
                maxLength={MAX_LEN.jurusan}
                value={jurusan}
                onChange={(e) => setJurusan(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#3b4d42] mb-1">Perguruan Tinggi</label>
              <input
                type="text"
                maxLength={MAX_LEN.perguruanTinggi}
                value={perguruanTinggi}
                onChange={(e) => setPerguruanTinggi(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#3b4d42] mb-1">Tahun Lulus</label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={tahunLulus}
                onChange={(e) => setTahunLulus(e.target.value.replace(/\D/g, ''))}
                className={inputCls}
              />
            </div>
          </div>
        </div>

        <div className="border-t border-[#14532d]/10 pt-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-[#14532d]">
              Riwayat Pelatihan / Diklat
            </h3>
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
              Tambah Pelatihan
            </button>
          </div>
          {pelatihan.length === 0 ? (
            <p className="text-xs text-[#526358] p-4 rounded-xl bg-[#f8faf5] border border-[#14532d]/10">
              Belum ada riwayat pelatihan yang ditambahkan.
            </p>
          ) : (
            pelatihan.map((item, idx) => (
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
                  onClick={() => setPelatihan((prev) => prev.filter((_, i) => i !== idx))}
                  className="sm:col-span-1 p-1.5 text-red-600 hover:bg-red-50 rounded-lg cursor-pointer justify-self-end"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))
          )}
        </div>

        <div>
          <label className="block text-xs font-medium text-[#3b4d42] mb-1">Catatan Pribadi</label>
          <textarea
            rows={2}
            maxLength={500}
            value={catatan}
            onChange={(e) => setCatatan(e.target.value)}
            className={inputCls}
          />
        </div>

        {!guru.foto && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-center gap-2 text-xs text-amber-800">
            <AlertCircle className="h-4 w-4 shrink-0" />
            Lengkapi foto profil dan data pendidikan Anda agar administrasi guru dinyatakan lengkap.
          </div>
        )}
      </div>
    </form>
  );
}
