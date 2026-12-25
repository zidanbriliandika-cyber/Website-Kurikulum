import { useCallback, useEffect, useState } from 'react';
import { ClipboardCheck, FolderKanban } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  fetchKelas,
  fetchMataPelajaran,
  fetchSemester,
} from '../services/firestoreService';
import { fetchSantriScoped } from '../services/peopleService';
import type { Kelas, MataPelajaran, Santri, Semester } from '../types';
import { PerangkatAjarTab } from './tugas-perangkat/PerangkatAjarTab';
import { TugasSantriTab } from './tugas-perangkat/TugasSantriTab';

interface TugasPerangkatPageProps {
  onNotify: (type: 'success' | 'error', text: string) => void;
}

type ActiveTab = 'tugas' | 'perangkat';

export function TugasPerangkatPage({ onNotify }: TugasPerangkatPageProps) {
  const { isAdmin, isKepalaSekolah, profile } = useAuth();
  const isLeaderOrAdmin = isAdmin || isKepalaSekolah;
  const [activeTab, setActiveTab] = useState<ActiveTab>('tugas');
  const [loadingMaster, setLoadingMaster] = useState(true);
  const [kelasList, setKelasList] = useState<Kelas[]>([]);
  const [mapelList, setMapelList] = useState<MataPelajaran[]>([]);
  const [santriList, setSantriList] = useState<Santri[]>([]);
  const [semesterList, setSemesterList] = useState<Semester[]>([]);

  const loadMaster = useCallback(async () => {
    setLoadingMaster(true);
    try {
      const [kelas, mapel, santri, semester] = await Promise.all([
        fetchKelas(),
        fetchMataPelajaran(),
        fetchSantriScoped({
          isLeaderOrAdmin,
          assignedKelasIds: profile?.assignedKelasIds,
        }),
        fetchSemester(),
      ]);
      setKelasList(kelas);
      setMapelList(mapel);
      setSantriList(santri.filter((s) => s.status === 'aktif'));
      setSemesterList(semester);
    } catch {
      onNotify('error', 'Gagal memuat Data Master untuk Tugas & Perangkat Ajar.');
    } finally {
      setLoadingMaster(false);
    }
  }, [isLeaderOrAdmin, onNotify, profile?.assignedKelasIds]);

  useEffect(() => {
    void loadMaster();
  }, [loadMaster]);

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#14532d]">
            Tugas &amp; Perangkat Ajar
          </h2>
          <p className="text-sm text-[#526358] mt-1">
            Kelola pengumpulan tugas santri dan arsip Modul Ajar/RPM, ATP, Program Tahunan, serta Program Semester.
          </p>
        </div>

        {/* Two-tab Switcher */}
        <div
          role="tablist"
          aria-label="Tab Tugas dan Perangkat Ajar"
          className="inline-flex rounded-2xl bg-white border border-[#14532d]/15 p-1 shadow-sm self-start sm:self-auto"
        >
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'tugas'}
            onClick={() => setActiveTab('tugas')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
              activeTab === 'tugas'
                ? 'bg-[#14532d] text-white shadow-sm'
                : 'text-[#526358] hover:text-[#14532d] hover:bg-[#f8faf5]'
            }`}
          >
            <ClipboardCheck className="w-4 h-4" />
            Tugas Santri
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'perangkat'}
            onClick={() => setActiveTab('perangkat')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
              activeTab === 'perangkat'
                ? 'bg-[#14532d] text-white shadow-sm'
                : 'text-[#526358] hover:text-[#14532d] hover:bg-[#f8faf5]'
            }`}
          >
            <FolderKanban className="w-4 h-4" />
            Perangkat Ajar
          </button>
        </div>
      </div>

      {loadingMaster ? (
        <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-10 text-center text-sm text-[#647469]">
          Memuat Data Master sekolah...
        </div>
      ) : activeTab === 'tugas' ? (
        <TugasSantriTab
          kelasList={kelasList}
          mapelList={mapelList}
          santriList={santriList}
          onNotify={onNotify}
        />
      ) : (
        <PerangkatAjarTab
          semesterList={semesterList}
          mapelList={mapelList}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
