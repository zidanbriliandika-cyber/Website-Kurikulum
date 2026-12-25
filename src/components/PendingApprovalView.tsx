import { useState } from 'react';
import { Clock, LogOut, RefreshCw, Save, ShieldAlert } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { SCHOOL_INFO } from '../lib/constants';
import { updateOwnProfile } from '../services/firestoreService';
import { MAX_LEN } from '../types';
import { BrandLogo } from './BrandLogo';

interface PendingApprovalViewProps {
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function PendingApprovalView({ onNotify }: PendingApprovalViewProps) {
  const { user, profile, signOut, refreshProfile } = useAuth();
  const [displayName, setDisplayName] = useState(
    profile?.displayName || user?.displayName || '',
  );
  const [nip, setNip] = useState(profile?.nip || '');
  const [noHp, setNoHp] = useState(profile?.noHp || '');
  const [jabatan, setJabatan] = useState(profile?.jabatan || '');
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(false);

  const isDisabled = profile?.status === 'disabled';

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      await updateOwnProfile(user.uid, { displayName, nip, noHp, jabatan });
      await refreshProfile();
      onNotify('success', 'Data profil berhasil diperbarui.');
    } catch {
      onNotify('error', 'Gagal memperbarui profil. Silakan coba kembali.');
    } finally {
      setSaving(false);
    }
  };

  const handleCheck = async () => {
    setChecking(true);
    try {
      await refreshProfile();
      onNotify('success', 'Status persetujuan telah diperiksa ulang.');
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f8faf5] islamic-pattern-light flex flex-col">
      <header className="bg-white border-b border-[#14532d]/10 px-4 sm:px-8 h-16 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <BrandLogo size="sm" />
          <span className="font-display text-base font-semibold text-[#14532d]">
            {SCHOOL_INFO.name}
          </span>
        </div>
        <button
          type="button"
          onClick={() => void signOut()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-[#14532d] hover:bg-[#dcfce7]/60 transition-colors cursor-pointer"
        >
          <LogOut className="h-4 w-4" />
          Keluar
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="max-w-2xl w-full bg-white rounded-2xl shadow-sm border border-[#14532d]/12 overflow-hidden animate-fade-up">
          <div className="bg-[#14532d] text-white px-6 sm:px-8 py-7 islamic-pattern">
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                {isDisabled ? (
                  <ShieldAlert className="h-6 w-6 text-amber-200" />
                ) : (
                  <Clock className="h-6 w-6 text-[#fde68a]" />
                )}
              </div>
              <div>
                <h1 className="font-display text-xl font-semibold text-white">
                  {isDisabled
                    ? 'Akun Dinonaktifkan Sementara'
                    : 'Akun Menunggu Persetujuan'}
                </h1>
                <p className="text-sm text-[#dcfce7] mt-0.5">
                  {profile?.email || user?.email}
                </p>
              </div>
            </div>
          </div>

          <div className="p-6 sm:p-8 space-y-6">
            <div className="rounded-xl bg-[#eefbf3] border border-[#16a34a]/20 p-4 text-sm text-[#17281e] leading-relaxed">
              {isDisabled ? (
                <p>
                  Akses akun Anda saat ini sedang dinonaktifkan oleh
                  Administrator. Silakan hubungi tim kurikulum SDIQU Al Bahjah
                  Cirebon untuk informasi lebih lanjut.
                </p>
              ) : (
                <p>
                  Terima kasih telah masuk ke{' '}
                  <strong>{SCHOOL_INFO.shortName}</strong>. Akun baru berstatus{' '}
                  <strong className="text-[#14532d]">
                    menunggu persetujuan
                  </strong>{' '}
                  hingga Administrator menetapkan peran Anda (Admin, Kepala
                  Sekolah/Waka Kurikulum, atau Guru). Demi menjaga kerahasiaan,
                  data santri dan data master belum dapat diakses.
                </p>
              )}
              {profile?.catatanAdmin && (
                <p className="mt-2 pt-2 border-t border-[#16a34a]/20 text-xs text-[#3b4d42]">
                  Catatan Admin: {profile.catatanAdmin}
                </p>
              )}
            </div>

            {!isDisabled && (
              <form onSubmit={handleSave} className="space-y-4">
                <h2 className="font-display text-sm font-semibold text-[#14532d]">
                  Lengkapi Identitas Diri (Membantu Proses Verifikasi)
                </h2>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#3b4d42] mb-1">
                      Nama Lengkap
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={MAX_LEN.displayName}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 focus:border-[#16a34a]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#3b4d42] mb-1">
                      NIP / NUPTK (Opsional)
                    </label>
                    <input
                      type="text"
                      maxLength={MAX_LEN.nip}
                      value={nip}
                      onChange={(e) => setNip(e.target.value)}
                      placeholder="Contoh: 199001012020011001"
                      className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 focus:border-[#16a34a]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#3b4d42] mb-1">
                      Nomor HP / WhatsApp
                    </label>
                    <input
                      type="text"
                      maxLength={MAX_LEN.noHp}
                      value={noHp}
                      onChange={(e) => setNoHp(e.target.value)}
                      placeholder="08xxxxxxxxxx"
                      className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 focus:border-[#16a34a]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#3b4d42] mb-1">
                      Jabatan / Pengajuan Peran
                    </label>
                    <input
                      type="text"
                      maxLength={MAX_LEN.jabatan}
                      value={jabatan}
                      onChange={(e) => setJabatan(e.target.value)}
                      placeholder="Contoh: Guru Kelas 3 / Wali Kelas"
                      className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 focus:border-[#16a34a]"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-60 text-white text-sm font-medium transition-colors cursor-pointer"
                  >
                    <Save className="h-4 w-4" />
                    {saving ? 'Menyimpan...' : 'Simpan Profil'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCheck()}
                    disabled={checking}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#14532d]/20 hover:bg-[#dcfce7]/50 text-[#14532d] text-sm font-medium transition-colors cursor-pointer"
                  >
                    <RefreshCw
                      className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`}
                    />
                    Periksa Status Persetujuan
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
