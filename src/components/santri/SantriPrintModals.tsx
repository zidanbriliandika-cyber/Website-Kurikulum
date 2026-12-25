import { useMemo, useState } from 'react';
import { Printer } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { SCHOOL_INFO } from '../../lib/constants';
import type { Kelas, Santri } from '../../types';
import { BrandLogo } from '../BrandLogo';
import { Modal } from '../Modal';

interface SantriCardsModalProps {
  open: boolean;
  onClose: () => void;
  santriList: Santri[];
  kelasList: Kelas[];
}

export function SantriCardsModal({
  open,
  onClose,
  santriList,
  kelasList,
}: SantriCardsModalProps) {
  const [kelasId, setKelasId] = useState('semua');

  const filtered = useMemo(() => {
    const active = santriList.filter((s) => s.status === 'aktif');
    if (kelasId === 'semua') return active;
    return active.filter((s) => s.kelasId === kelasId);
  }, [santriList, kelasId]);

  const handlePrint = () => {
    window.print();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Cetak Kartu Identitas Santri"
      subtitle="Pilih kelas untuk mencetak satu kelas sekaligus. Setiap kartu berisi logo sekolah, foto, nama, NIS, kelas, dan QR Code NIS."
      maxWidthClass="max-w-5xl"
    >
      <div className="space-y-4">
        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-[#3b4d42]">Kelas:</label>
            <select
              value={kelasId}
              onChange={(e) => setKelasId(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#14532d]/20 text-sm bg-white"
            >
              <option value="semua">Semua Kelas ({santriList.filter((s) => s.status === 'aktif').length})</option>
              {kelasList.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.nama}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#14532d] hover:bg-[#0f3f22] text-white text-sm font-semibold cursor-pointer"
          >
            <Printer className="h-4 w-4" />
            Cetak ({filtered.length} Kartu)
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-h-[65vh] overflow-y-auto print:max-h-none print:overflow-visible print:grid-cols-2 print:gap-3">
          {filtered.map((s) => (
            <div
              key={s.id}
              className="rounded-xl border-2 border-[#14532d] bg-white overflow-hidden shadow-sm print:shadow-none break-inside-avoid"
              style={{ minHeight: '204px' }}
            >
              <div className="bg-[#14532d] text-white px-3.5 py-2 flex items-center gap-2.5">
                <div className="bg-white rounded-full p-0.5 shrink-0">
                  <BrandLogo size="sm" />
                </div>
                <div className="min-w-0 leading-tight">
                  <p className="font-display text-[11px] font-bold tracking-wide text-[#fde68a] truncate">
                    KARTU IDENTITAS SANTRI
                  </p>
                  <p className="text-[11px] font-semibold truncate">{SCHOOL_INFO.name}</p>
                </div>
              </div>

              <div className="p-3.5 flex items-center gap-3">
                <div className="h-24 w-20 rounded-lg border border-[#14532d]/25 bg-[#eefbf3] overflow-hidden flex items-center justify-center shrink-0">
                  {s.foto ? (
                    <img
                      src={s.foto}
                      alt={s.nama}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="font-display text-2xl font-bold text-[#14532d]/50">
                      {s.nama.charAt(0).toUpperCase()}
                    </span>
                  )}
                </div>

                <div className="flex-1 min-w-0 space-y-1 text-xs">
                  <p className="font-display text-sm font-bold text-[#14532d] leading-snug line-clamp-2">
                    {s.nama}
                  </p>
                  <p className="text-[#526358]">
                    NIS: <span className="font-semibold text-[#17281e] tabular-nums">{s.nis}</span>
                  </p>
                  <p className="text-[#526358]">
                    Kelas: <span className="font-semibold text-[#17281e]">{s.kelasNama || `Kelas ${s.tingkat}`}</span>
                  </p>
                  <p className="text-[#526358]">
                    JK: <span className="font-semibold text-[#17281e]">{s.jenisKelamin === 'L' ? 'Laki-laki' : 'Perempuan'}</span>
                  </p>
                </div>

                <div className="flex flex-col items-center gap-1 shrink-0 p-1.5 rounded-lg border border-[#14532d]/15 bg-white">
                  <QRCodeSVG value={s.nis || s.id} size={62} level="M" />
                  <span className="text-[9px] font-mono text-[#526358] tabular-nums">
                    {s.nis}
                  </span>
                </div>
              </div>
              <div className="bg-[#eefbf3] px-3.5 py-1 text-[9px] text-[#14532d] flex justify-between border-t border-[#14532d]/10">
                <span>{SCHOOL_INFO.subtitle}</span>
                <span className="font-semibold">Berlaku selama aktif</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </Modal>
  );
}

interface SantriRosterPrintModalProps {
  open: boolean;
  onClose: () => void;
  santriList: Santri[];
  kelasList: Kelas[];
  canSeePii: boolean;
}

export function SantriRosterPrintModal({
  open,
  onClose,
  santriList,
  kelasList,
  canSeePii,
}: SantriRosterPrintModalProps) {
  const [kelasId, setKelasId] = useState('semua');

  const selectedKelas = kelasList.find((k) => k.id === kelasId);
  const filtered = useMemo(() => {
    const active = santriList.filter((s) => s.status === 'aktif');
    if (kelasId === 'semua') return active;
    return active.filter((s) => s.kelasId === kelasId);
  }, [santriList, kelasId]);

  const todayText = new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Cetak Daftar Santri per Kelas"
      subtitle="Dilengkapi kop surat resmi sekolah dan kolom tanda tangan."
      maxWidthClass="max-w-4xl"
    >
      <div className="space-y-4">
        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-[#3b4d42]">Kelas:</label>
            <select
              value={kelasId}
              onChange={(e) => setKelasId(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#14532d]/20 text-sm bg-white"
            >
              <option value="semua">Semua Kelas</option>
              {kelasList.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.nama}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#14532d] hover:bg-[#0f3f22] text-white text-sm font-semibold cursor-pointer"
          >
            <Printer className="h-4 w-4" />
            Cetak Daftar
          </button>
        </div>

        <div className="bg-white border border-[#14532d]/15 rounded-xl p-6 print:border-0 print:p-0">
          {/* Kop Surat */}
          <div className="flex items-center gap-4 border-b-2 border-[#14532d] pb-3 mb-4">
            <BrandLogo size="md" />
            <div className="text-center flex-1">
              <p className="font-display text-lg font-bold text-[#14532d] uppercase">
                {SCHOOL_INFO.name}
              </p>
              <p className="text-xs text-[#3b4d42]">{SCHOOL_INFO.address}</p>
              <p className="text-[11px] text-[#526358]">
                Telp: {SCHOOL_INFO.phone} &middot; Email: {SCHOOL_INFO.email}
              </p>
            </div>
          </div>

          <div className="text-center mb-4">
            <h3 className="font-display text-base font-bold text-[#14532d] uppercase">
              DAFTAR SANTRI {selectedKelas ? selectedKelas.nama : 'SELURUH KELAS'}
            </h3>
            <p className="text-xs text-[#526358]">
              Jumlah: {filtered.length} Santri Aktif
              {selectedKelas?.waliKelasNama
                ? ` · Wali Kelas: ${selectedKelas.waliKelasNama}`
                : ''}
            </p>
          </div>

          <table className="print-table w-full text-xs border-collapse border border-[#14532d]/40">
            <thead>
              <tr className="bg-[#dcfce7] text-[#14532d]">
                <th className="border border-[#14532d]/40 px-2.5 py-2 text-center w-10">No</th>
                <th className="border border-[#14532d]/40 px-2.5 py-2 text-left">Nama Lengkap</th>
                <th className="border border-[#14532d]/40 px-2.5 py-2 text-left">NIS</th>
                {canSeePii && (
                  <th className="border border-[#14532d]/40 px-2.5 py-2 text-left">NISN</th>
                )}
                <th className="border border-[#14532d]/40 px-2.5 py-2 text-center w-14">L/P</th>
                <th className="border border-[#14532d]/40 px-2.5 py-2 text-left">Kelas</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((s, idx) => (
                <tr key={s.id} className={idx % 2 === 1 ? 'bg-[#f8faf5]' : ''}>
                  <td className="border border-[#14532d]/30 px-2.5 py-1.5 text-center tabular-nums">
                    {idx + 1}
                  </td>
                  <td className="border border-[#14532d]/30 px-2.5 py-1.5 font-medium">
                    {s.nama}
                  </td>
                  <td className="border border-[#14532d]/30 px-2.5 py-1.5 tabular-nums">
                    {s.nis}
                  </td>
                  {canSeePii && (
                    <td className="border border-[#14532d]/30 px-2.5 py-1.5 tabular-nums">
                      {s.nisn || '-'}
                    </td>
                  )}
                  <td className="border border-[#14532d]/30 px-2.5 py-1.5 text-center">
                    {s.jenisKelamin}
                  </td>
                  <td className="border border-[#14532d]/30 px-2.5 py-1.5">
                    {s.kelasNama || `Kelas ${s.tingkat}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-8 grid grid-cols-2 text-xs text-center">
            <div>
              <p>Mengetahui,</p>
              <p className="font-semibold">Kepala Sekolah</p>
              <div className="h-14" />
              <p className="font-semibold underline">___________________________</p>
            </div>
            <div>
              <p>Cirebon, {todayText}</p>
              <p className="font-semibold">Wali Kelas / Admin Kurikulum</p>
              <div className="h-14" />
              <p className="font-semibold underline">___________________________</p>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
