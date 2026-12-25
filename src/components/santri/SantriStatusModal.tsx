import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRightLeft, Info } from 'lucide-react';
import { MAX_LEN, type Kelas, type Santri, type StudentStatus } from '../../types';
import { Modal } from '../Modal';

interface SantriStatusModalProps {
  open: boolean;
  onClose: () => void;
  santri: Santri | null;
  onConfirm: (payload: {
    newStatus: StudentStatus;
    tanggal: string;
    alasan: string;
    sekolahTujuan: string;
  }) => Promise<void>;
}

export function SantriStatusModal({
  open,
  onClose,
  santri,
  onConfirm,
}: SantriStatusModalProps) {
  const [newStatus, setNewStatus] = useState<StudentStatus>('pindah');
  const [tanggal, setTanggal] = useState(new Date().toISOString().slice(0, 10));
  const [alasan, setAlasan] = useState('');
  const [sekolahTujuan, setSekolahTujuan] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !santri) return;
    setNewStatus(santri.tingkat === 6 ? 'lulus' : 'pindah');
    setTanggal(new Date().toISOString().slice(0, 10));
    setAlasan('');
    setSekolahTujuan('');
  }, [open, santri]);

  const isClass6Lulus =
    santri &&
    (santri.tingkat === 6 || (santri.kelasNama || '').includes('6')) &&
    newStatus === 'lulus';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onConfirm({ newStatus, tanggal, alasan, sekolahTujuan });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open && Boolean(santri)}
      onClose={() => !saving && onClose()}
      title="Ubah Status / Mutasi Santri"
      subtitle={santri ? `${santri.nama} · NIS ${santri.nis} · ${santri.kelasNama || '-'}` : ''}
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-[#3b4d42] mb-1">
            Status Baru
          </label>
          <select
            value={newStatus}
            onChange={(e) => setNewStatus(e.target.value as StudentStatus)}
            className="w-full px-3.5 py-2 rounded-xl border border-[#14532d]/20 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
          >
            <option value="aktif">Aktif</option>
            <option value="lulus">Lulus</option>
            <option value="pindah">Pindah / Mutasi</option>
            <option value="keluar">Keluar</option>
          </select>
        </div>

        {isClass6Lulus && (
          <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#eefbf3] border border-[#16a34a]/30 text-xs text-[#14532d]">
            <Info className="h-4 w-4 shrink-0 mt-0.5 text-[#16a34a]" />
            <span>
              Santri kelas 6 berstatus <strong>Lulus</strong> akan otomatis
              dimasukkan ke tab <strong>Rekap Data Lulusan</strong> di menu Data
              Kelas 6.
            </span>
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-[#3b4d42] mb-1">
            Tanggal Perubahan Status
          </label>
          <input
            type="date"
            required
            value={tanggal}
            onChange={(e) => setTanggal(e.target.value)}
            className="w-full px-3.5 py-2 rounded-xl border border-[#14532d]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
          />
        </div>

        {(newStatus === 'pindah' || newStatus === 'lulus') && (
          <div>
            <label className="block text-xs font-medium text-[#3b4d42] mb-1">
              {newStatus === 'lulus' ? 'Sekolah / Pondok Tujuan (Opsional)' : 'Sekolah Tujuan'}
            </label>
            <input
              type="text"
              maxLength={MAX_LEN.sekolahTujuan}
              value={sekolahTujuan}
              onChange={(e) => setSekolahTujuan(e.target.value)}
              placeholder="Contoh: SMPIT Al Bahjah / MTS Negeri"
              className="w-full px-3.5 py-2 rounded-xl border border-[#14532d]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
            />
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-[#3b4d42] mb-1">
            Alasan / Keterangan
          </label>
          <textarea
            rows={3}
            required
            maxLength={MAX_LEN.alasan}
            value={alasan}
            onChange={(e) => setAlasan(e.target.value)}
            placeholder="Contoh: Lulus tahun ajaran 2025/2026 atau pindah domisili orang tua"
            className="w-full px-3.5 py-2 rounded-xl border border-[#14532d]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
          />
        </div>

        <p className="text-[11px] text-[#526358]">
          Santri non-aktif tidak muncul di Absensi dan Input Nilai, namun seluruh
          riwayatnya tetap tersimpan aman dan dapat dilihat melalui filter status.
        </p>

        <div className="flex justify-end gap-2.5 pt-2">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-[#14532d]/20 text-sm font-medium text-[#526358] hover:bg-[#f8faf5] cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
          >
            {saving ? 'Menyimpan...' : 'Simpan Status'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

interface BulkMoveKelasModalProps {
  open: boolean;
  onClose: () => void;
  selectedCount: number;
  kelasList: Kelas[];
  onConfirm: (targetKelas: Kelas, tanggal: string, alasan: string) => Promise<void>;
}

export function BulkMoveKelasModal({
  open,
  onClose,
  selectedCount,
  kelasList,
  onConfirm,
}: BulkMoveKelasModalProps) {
  const [targetId, setTargetId] = useState('');
  const [tanggal, setTanggal] = useState(new Date().toISOString().slice(0, 10));
  const [alasan, setAlasan] = useState('Kenaikan / pindah rombel kelas');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open && kelasList.length > 0) {
      setTargetId((prev) => prev || kelasList[0].id);
    }
  }, [open, kelasList]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const target = kelasList.find((k) => k.id === targetId);
    if (!target) return;
    setSaving(true);
    try {
      await onConfirm(target, tanggal, alasan);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !saving && onClose()}
      title="Pindah Kelas Massal"
      subtitle={`${selectedCount} santri dipilih untuk dipindahkan ke kelas tujuan.`}
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-[#3b4d42] mb-1">
            Kelas Tujuan
          </label>
          <select
            required
            value={targetId}
            onChange={(e) => setTargetId(e.target.value)}
            className="w-full px-3.5 py-2 rounded-xl border border-[#14532d]/20 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
          >
            {kelasList.map((k) => (
              <option key={k.id} value={k.id}>
                {k.nama} (Tingkat {k.tingkat})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#3b4d42] mb-1">
            Tanggal Perpindahan
          </label>
          <input
            type="date"
            required
            value={tanggal}
            onChange={(e) => setTanggal(e.target.value)}
            className="w-full px-3.5 py-2 rounded-xl border border-[#14532d]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[#3b4d42] mb-1">
            Alasan / Keterangan
          </label>
          <input
            type="text"
            maxLength={MAX_LEN.alasan}
            value={alasan}
            onChange={(e) => setAlasan(e.target.value)}
            className="w-full px-3.5 py-2 rounded-xl border border-[#14532d]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
          />
        </div>

        <div className="flex justify-end gap-2.5 pt-2">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-[#14532d]/20 text-sm font-medium text-[#526358] hover:bg-[#f8faf5] cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
          >
            <ArrowRightLeft className="h-4 w-4" />
            {saving ? 'Memindahkan...' : `Pindahkan ${selectedCount} Santri`}
          </button>
        </div>
      </form>
    </Modal>
  );
}
