import { useCallback, useEffect, useState } from 'react';
import { CalendarDays, UserCheck } from 'lucide-react';
import {
  fetchGuru,
  fetchGuruPengganti,
  fetchJadwalPelajaran,
  fetchKelas,
  fetchMataPelajaran,
} from '../services/firestoreService';
import type {
  Guru,
  GuruPengganti,
  JadwalPelajaran,
  Kelas,
  MataPelajaran,
} from '../types';
import { GuruPenggantiTab } from './jadwal/GuruPenggantiTab';
import { JadwalMingguanTab } from './jadwal/JadwalMingguanTab';

interface JadwalPenggantiPageProps {
  onNotify: (type: 'success' | 'error', text: string) => void;
}

type ActiveTab = 'jadwal' | 'pengganti';

export function JadwalPenggantiPage({ onNotify }: JadwalPenggantiPageProps) {
  const [activeTab, setActiveTab] = useState<ActiveTab>('jadwal');
  const [loading, setLoading] = useState(true);
  const [kelasList, setKelasList] = useState<Kelas[]>([]);
  const [mapelList, setMapelList] = useState<MataPelajaran[]>([]);
  const [guruList, setGuruList] = useState<Guru[]>([]);
  const [jadwalList, setJadwalList] = useState<JadwalPelajaran[]>([]);
  const [penggantiList, setPenggantiList] = useState<GuruPengganti[]>([]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [kelas, mapel, guru, jadwal, pengganti] = await Promise.all([
        fetchKelas(),
        fetchMataPelajaran(),
        fetchGuru(),
        fetchJadwalPelajaran(),
        fetchGuruPengganti(),
      ]);
      setKelasList(kelas);
      setMapelList(mapel);
      setGuruList(guru.filter((g) => g.status === 'aktif'));
      setJadwalList(jadwal);
      setPenggantiList(pengganti);
    } catch {
      onNotify('error', 'Gagal memuat data Jadwal & Guru Pengganti.');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 no-print">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#14532d]">
            Jadwal &amp; Guru Pengganti
          </h2>
          <p className="text-sm text-[#526358] mt-1">
            Tabel jadwal mingguan per kelas dan guru dengan deteksi bentrok otomatis, serta pencatatan dan rekap guru pengganti.
          </p>
        </div>

        {/* Tab Switcher */}
        <div
          role="tablist"
          aria-label="Tab Jadwal dan Guru Pengganti"
          className="inline-flex rounded-2xl bg-white border border-[#14532d]/15 p-1 shadow-sm self-start sm:self-auto"
        >
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'jadwal'}
            onClick={() => setActiveTab('jadwal')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
              activeTab === 'jadwal'
                ? 'bg-[#14532d] text-white shadow-sm'
                : 'text-[#526358] hover:text-[#14532d] hover:bg-[#f8faf5]'
            }`}
          >
            <CalendarDays className="w-4 h-4" />
            Jadwal Mingguan
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'pengganti'}
            onClick={() => setActiveTab('pengganti')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
              activeTab === 'pengganti'
                ? 'bg-[#14532d] text-white shadow-sm'
                : 'text-[#526358] hover:text-[#14532d] hover:bg-[#f8faf5]'
            }`}
          >
            <UserCheck className="w-4 h-4" />
            Guru Pengganti
          </button>
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-10 text-center text-sm text-[#647469]">
          Memuat jadwal pelajaran dan data guru...
        </div>
      ) : activeTab === 'jadwal' ? (
        <JadwalMingguanTab
          jadwalList={jadwalList}
          kelasList={kelasList}
          mapelList={mapelList}
          guruList={guruList}
          onReload={loadAll}
          onNotify={onNotify}
        />
      ) : (
        <GuruPenggantiTab
          jadwalList={jadwalList}
          penggantiList={penggantiList}
          guruList={guruList}
          onReload={loadAll}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
