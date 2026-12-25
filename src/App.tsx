/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useState } from 'react';
import { AbsensiSantriPage } from './components/AbsensiSantriPage';
import { AdministrasiGuruPage } from './components/AdministrasiGuruPage';
import { BrandLogo } from './components/BrandLogo';
import { ComingSoonPage } from './components/ComingSoonPage';
import { ConsentGate } from './components/ConsentGate';
import { DashboardLayout } from './components/DashboardLayout';
import { DashboardOverview } from './components/DashboardOverview';
import { DataKelas6Page } from './components/DataKelas6Page';
import { DatabaseModulPage } from './components/DatabaseModulPage';
import { ErrorBoundary } from './components/ErrorBoundary';
import { DataGuruPage } from './components/guru/DataGuruPage';
import { ProfilSayaPage } from './components/guru/ProfilSayaPage';
import { InputNilaiPage } from './components/InputNilaiPage';
import { JadwalPenggantiPage } from './components/JadwalPenggantiPage';
import { JurnalMengajarPage } from './components/JurnalMengajarPage';
import { LandingPage } from './components/LandingPage';
import { MonitoringAdministrasiPage } from './components/MonitoringAdministrasiPage';
import { PendingApprovalView } from './components/PendingApprovalView';
import { ProgramKurikulumPage } from './components/ProgramKurikulumPage';
import { DataSantriPage } from './components/santri/DataSantriPage';
import { MasterDataPage } from './components/settings/MasterDataPage';
import { Toast, type ToastMessage } from './components/Toast';
import { TugasPerangkatPage } from './components/TugasPerangkatPage';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { SIDEBAR_MENUS } from './lib/constants';
import type { MasterTabKey, MenuKey } from './types';

function AppContent() {
  const { user, authReady, isApprovedStaff, isPending, hasAcceptedConsent } = useAuth();
  const [activeMenu, setActiveMenu] = useState<MenuKey>('dashboard');
  const [masterTab, setMasterTab] = useState<MasterTabKey>('tahun-ajaran');
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const notify = useCallback((type: 'success' | 'error', text: string) => {
    setToast({ id: Date.now(), type, text });
  }, []);

  const handleNavigate = useCallback((menu: MenuKey, tab?: MasterTabKey) => {
    setActiveMenu(menu);
    if (tab) setMasterTab(tab);
  }, []);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#f8faf5] flex flex-col items-center justify-center p-6">
        <BrandLogo size="lg" />
        <p className="mt-4 font-display text-base font-semibold text-[#14532d]">
          SIM Kurikulum SDIQU Al Bahjah Cirebon
        </p>
        <p className="mt-1 text-sm text-[#526358]">Memuat sesi pengguna...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <LandingPage />
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }

  if (isPending || !isApprovedStaff) {
    return (
      <>
        <PendingApprovalView onNotify={notify} />
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }

  if (!hasAcceptedConsent) {
    return (
      <>
        <ConsentGate onNotify={notify} />
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }

  const activeMenuItem =
    SIDEBAR_MENUS.find((m) => m.key === activeMenu) || SIDEBAR_MENUS[0];

  return (
    <>
      <DashboardLayout activeMenu={activeMenu} onSelectMenu={setActiveMenu}>
        {activeMenu === 'dashboard' ? (
          <DashboardOverview onNavigate={handleNavigate} onNotify={notify} />
        ) : activeMenu === 'data-santri' ? (
          <DataSantriPage onNotify={notify} />
        ) : activeMenu === 'data-guru' ? (
          <DataGuruPage onNotify={notify} />
        ) : activeMenu === 'profil-saya' ? (
          <ProfilSayaPage onNotify={notify} />
        ) : activeMenu === 'jurnal-mengajar' ? (
          <JurnalMengajarPage onNotify={notify} />
        ) : activeMenu === 'absensi-santri' ? (
          <AbsensiSantriPage onNotify={notify} />
        ) : activeMenu === 'input-nilai' ? (
          <InputNilaiPage onNavigate={handleNavigate} onNotify={notify} />
        ) : activeMenu === 'tugas-perangkat' ? (
          <TugasPerangkatPage onNotify={notify} />
        ) : activeMenu === 'jadwal-pengganti' ? (
          <JadwalPenggantiPage onNotify={notify} />
        ) : activeMenu === 'administrasi-guru' ? (
          <AdministrasiGuruPage onNotify={notify} />
        ) : activeMenu === 'monitoring-administrasi' ? (
          <MonitoringAdministrasiPage onNotify={notify} />
        ) : activeMenu === 'program-kurikulum' ? (
          <ProgramKurikulumPage onNotify={notify} />
        ) : activeMenu === 'database-modul' ? (
          <DatabaseModulPage onNotify={notify} />
        ) : activeMenu === 'data-kelas-6' ? (
          <DataKelas6Page onNotify={notify} />
        ) : activeMenu === 'pengaturan' ? (
          <MasterDataPage
            initialTab={masterTab}
            onNavigate={handleNavigate}
            onNotify={notify}
          />
        ) : (
          <ComingSoonPage menu={activeMenuItem} onNavigate={handleNavigate} />
        )}
      </DashboardLayout>
      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </ErrorBoundary>
  );
}
