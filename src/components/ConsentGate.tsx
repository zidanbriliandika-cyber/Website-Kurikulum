import { useState } from 'react';
import { CheckCircle2, Lock, LogOut, ShieldCheck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { SCHOOL_INFO } from '../lib/constants';
import { DATA_CONSENT_VERSION } from '../types';
import { BrandLogo } from './BrandLogo';

interface ConsentGateProps {
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function ConsentGate({ onNotify }: ConsentGateProps) {
  const { profile, signOut, acceptDataConsent } = useAuth();
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleAccept = async () => {
    if (!checked) return;
    setSaving(true);
    try {
      await acceptDataConsent();
      onNotify('success', 'Persetujuan kerahasiaan data pribadi telah dicatat.');
    } catch {
      onNotify('error', 'Gagal menyimpan persetujuan. Silakan coba kembali.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f8faf5] islamic-pattern-light flex flex-col">
      <header className="bg-white border-b border-[#14532d]/10 px-4 sm:px-8 h-16 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <BrandLogo size="sm" />
          <span className="font-display text-sm sm:text-base font-semibold text-[#14532d] truncate">
            {SCHOOL_INFO.name}
          </span>
        </div>
        <button
          type="button"
          onClick={() => void signOut()}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-[#14532d] hover:bg-[#dcfce7]/60 cursor-pointer"
        >
          <LogOut className="h-4 w-4" />
          Keluar
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="max-w-2xl w-full bg-white rounded-2xl shadow-sm border border-[#14532d]/12 overflow-hidden animate-fade-up">
          <div className="bg-[#14532d] text-white px-6 sm:px-8 py-6 islamic-pattern">
            <div className="flex items-center gap-3.5">
              <div className="h-12 w-12 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                <ShieldCheck className="h-6 w-6 text-[#fde68a]" />
              </div>
              <div>
                <h1 className="font-display text-xl font-bold text-white">
                  Persetujuan Penggunaan Data Pribadi
                </h1>
                <p className="text-xs sm:text-sm text-[#dcfce7] mt-0.5">
                  Versi {DATA_CONSENT_VERSION} &middot; {profile?.displayName}
                </p>
              </div>
            </div>
          </div>

          <div className="p-6 sm:p-8 space-y-5 text-sm text-[#283a30] leading-relaxed">
            <p>
              Demi menjaga amanah dan privasi santri, wali santri, serta tenaga
              pendidik di <strong>{SCHOOL_INFO.name}</strong>, setiap pengguna
              wajib menyetujui ketentuan kerahasiaan berikut sebelum mengakses
              sistem:
            </p>

            <ul className="space-y-3 rounded-xl bg-[#f8faf5] border border-[#14532d]/10 p-4 sm:p-5 text-xs sm:text-sm">
              <li className="flex items-start gap-2.5">
                <Lock className="h-4 w-4 text-[#16a34a] shrink-0 mt-0.5" />
                <span>
                  Data pribadi sensitif (seperti <strong>NIK, NISN, alamat,
                  nomor HP/WA, data orang tua, riwayat kesehatan</strong>, dan
                  data kepegawaian) hanya digunakan untuk kepentingan
                  pendidikan dan administrasi resmi sekolah.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <Lock className="h-4 w-4 text-[#16a34a] shrink-0 mt-0.5" />
                <span>
                  Akses data dibatasi sesuai peran: Guru hanya mengakses daftar
                  nama, NIS, kelas, dan foto santri pada kelas yang diajar serta
                  profil pribadinya sendiri.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <Lock className="h-4 w-4 text-[#16a34a] shrink-0 mt-0.5" />
                <span>
                  Dilarang menyebarkan, memotret, atau membagikan data pribadi
                  santri maupun guru kepada pihak luar tanpa izin tertulis
                  pimpinan sekolah.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <Lock className="h-4 w-4 text-[#16a34a] shrink-0 mt-0.5" />
                <span>
                  Seluruh penambahan, perubahan, penghapusan, dan perubahan
                  status data tercatat secara otomatis dalam{' '}
                  <strong>Log Aktivitas</strong> untuk keperluan audit keamanan.
                </span>
              </li>
            </ul>

            <label className="flex items-start gap-3 p-3.5 rounded-xl border border-[#14532d]/20 hover:bg-[#eefbf3]/50 cursor-pointer transition-colors">
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => setChecked(e.target.checked)}
                className="mt-1 h-4 w-4 accent-[#16a34a] rounded cursor-pointer"
              />
              <span className="text-xs sm:text-sm font-medium text-[#14532d]">
                Saya telah membaca, memahami, dan berkomitmen menjaga kerahasiaan
                serta menggunakan data pribadi di dalam sistem ini secara
                bertanggung jawab.
              </span>
            </label>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => void signOut()}
                className="px-4 py-2.5 rounded-xl border border-[#14532d]/20 text-sm font-medium text-[#526358] hover:bg-[#f8faf5] cursor-pointer"
              >
                Batal &amp; Keluar
              </button>
              <button
                type="button"
                disabled={!checked || saving}
                onClick={() => void handleAccept()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                <CheckCircle2 className="h-4 w-4" />
                {saving ? 'Menyimpan...' : 'Setuju & Masuk ke Dashboard'}
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
