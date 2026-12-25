import { ArrowLeft, Clock, Settings } from 'lucide-react';
import type { MenuItem } from '../lib/constants';
import type { MenuKey } from '../types';

interface ComingSoonPageProps {
  menu: MenuItem;
  onNavigate: (key: MenuKey) => void;
}

export function ComingSoonPage({ menu, onNavigate }: ComingSoonPageProps) {
  return (
    <div className="bg-white rounded-2xl shadow-sm border border-[#14532d]/10 p-8 sm:p-14 text-center animate-fade-up islamic-pattern-light">
      <div className="mx-auto h-14 w-14 rounded-2xl bg-[#dcfce7] flex items-center justify-center text-[#14532d]">
        <Clock className="h-7 w-7" />
      </div>
      <p className="mt-5 text-xs font-semibold tracking-wider text-[#ca8a04] uppercase">
        Segera Hadir
      </p>
      <h2 className="mt-2 font-display text-2xl font-bold text-[#14532d]">
        Modul {menu.label}
      </h2>
      <p className="mt-3 text-sm sm:text-base text-[#526358] max-w-lg mx-auto leading-relaxed">
        {menu.description} Fitur ini sedang disiapkan untuk tahap pengembangan
        berikutnya setelah Data Master selesai dilengkapi.
      </p>

      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#16a34a] hover:bg-[#15803d] text-white text-sm font-medium transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke Dashboard
        </button>
        <button
          type="button"
          onClick={() => onNavigate('pengaturan')}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-[#14532d]/20 hover:bg-[#dcfce7]/60 text-[#14532d] text-sm font-medium transition-colors cursor-pointer"
        >
          <Settings className="h-4 w-4" />
          Buka Data Master
        </button>
      </div>
    </div>
  );
}
