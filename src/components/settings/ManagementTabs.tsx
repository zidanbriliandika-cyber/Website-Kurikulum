import { useState } from 'react';
import { Pencil, Plus, RotateCcw, Save, Trash2, UserCog } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { ROLE_LABELS } from '../../lib/constants';
import {
  DEFAULT_BOBOT_NILAI,
  deleteAnnouncement,
  saveAnnouncement,
  saveBobotNilai,
  updateOwnProfile,
  updateUserRoleByAdmin,
} from '../../services/firestoreService';
import {
  MAX_LEN,
  type Announcement,
  type AnnouncementCategory,
  type BobotNilai,
  type Guru,
  type UserProfile,
  type UserRole,
  type UserStatus,
} from '../../types';
import { Modal } from '../Modal';

interface UsersTabProps {
  users: UserProfile[];
  guruList: Guru[];
  onReload: () => Promise<void>;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function UsersManagementTab({
  users,
  guruList,
  onReload,
  onNotify,
}: UsersTabProps) {
  const { user: currentUser } = useAuth();
  const [editing, setEditing] = useState<UserProfile | null>(null);
  const [form, setForm] = useState<{
    role: UserRole;
    status: UserStatus;
    guruId: string;
    catatanAdmin: string;
  }>({ role: 'guru', status: 'active', guruId: '', catatanAdmin: '' });
  const [saving, setSaving] = useState(false);

  const openEdit = (u: UserProfile) => {
    setEditing(u);
    setForm({
      role: u.role,
      status: u.status,
      guruId: u.guruId || '',
      catatanAdmin: u.catatanAdmin || '',
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      await updateUserRoleByAdmin(editing.uid, form);
      setEditing(null);
      onNotify('success', `Peran akun ${editing.displayName} berhasil diperbarui.`);
      await onReload();
    } catch {
      onNotify('error', 'Gagal memperbarui peran pengguna.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-semibold text-[#14532d]">
            Manajemen Pengguna & Persetujuan Peran
          </h3>
          <p className="text-xs text-[#526358] mt-0.5">
            Setujui pengguna baru yang mendaftar via Google dan tetapkan hak aksesnya.
          </p>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#14532d]/10">
        <table className="w-full text-sm text-left table-zebra">
          <thead className="bg-[#14532d] text-white text-xs font-medium">
            <tr>
              <th className="px-4 py-3 whitespace-nowrap">Nama & Email</th>
              <th className="px-4 py-3 whitespace-nowrap">Jabatan / NIP</th>
              <th className="px-4 py-3 whitespace-nowrap">Peran</th>
              <th className="px-4 py-3 whitespace-nowrap">Status</th>
              <th className="px-4 py-3 whitespace-nowrap text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#14532d]/10 bg-white">
            {users.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-[#526358]">
                  Belum ada data pengguna terdaftar.
                </td>
              </tr>
            ) : (
              users.map((u) => {
                const isSelf = u.uid === currentUser?.uid;
                return (
                  <tr key={u.uid} className="transition-colors">
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#14532d]">
                        {u.displayName} {isSelf ? '(Anda)' : ''}
                      </p>
                      <p className="text-xs text-[#526358]">{u.email}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#3b4d42]">
                      <p>{u.jabatan || '-'}</p>
                      <p className="text-[#526358] tabular-nums">{u.nip || '-'}</p>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-[#14532d]">
                      {ROLE_LABELS[u.role]}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <span
                        className={
                          u.status === 'active'
                            ? 'text-[#15803d] font-semibold'
                            : u.status === 'pending'
                              ? 'text-[#a16207] font-semibold'
                              : 'text-red-700 font-semibold'
                        }
                      >
                        {u.status === 'active'
                          ? 'Aktif'
                          : u.status === 'pending'
                            ? 'Menunggu'
                            : 'Nonaktif'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openEdit(u)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#14532d]/20 hover:bg-[#16a34a] hover:text-white hover:border-[#16a34a] text-[#14532d] text-xs font-medium transition-colors cursor-pointer"
                      >
                        <UserCog className="h-3.5 w-3.5" />
                        Atur Peran
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title="Atur Peran & Persetujuan Akun"
        subtitle={editing ? `${editing.displayName} · ${editing.email}` : ''}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#3b4d42] mb-1">
                Peran Sistem
              </label>
              <select
                value={form.role}
                onChange={(e) =>
                  setForm((p) => ({ ...p, role: e.target.value as UserRole }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 focus:border-[#16a34a]"
              >
                <option value="pending">Menunggu Persetujuan</option>
                <option value="guru">Guru</option>
                <option value="kepala_sekolah">Kepala Sekolah / Waka Kurikulum</option>
                <option value="admin">Admin</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#3b4d42] mb-1">
                Status Akun
              </label>
              <select
                value={form.status}
                onChange={(e) =>
                  setForm((p) => ({ ...p, status: e.target.value as UserStatus }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 focus:border-[#16a34a]"
              >
                <option value="pending">Menunggu</option>
                <option value="active">Aktif</option>
                <option value="disabled">Nonaktif</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#3b4d42] mb-1">
              Tautkan ke Data Master Guru (Opsional)
            </label>
            <select
              value={form.guruId}
              onChange={(e) => setForm((p) => ({ ...p, guruId: e.target.value }))}
              className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 focus:border-[#16a34a]"
            >
              <option value="">Tidak ditautkan</option>
              {guruList.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.nama} ({g.jabatan})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#3b4d42] mb-1">
              Catatan Admin (Opsional)
            </label>
            <textarea
              rows={3}
              maxLength={MAX_LEN.catatanAdmin}
              value={form.catatanAdmin}
              onChange={(e) =>
                setForm((p) => ({ ...p, catatanAdmin: e.target.value }))
              }
              placeholder="Catatan verifikasi atau instruksi untuk pengguna..."
              className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 focus:border-[#16a34a]"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="px-4 py-2 rounded-lg border border-[#14532d]/20 text-sm font-medium text-[#14532d] hover:bg-[#dcfce7]/50 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-lg bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-60 text-white text-sm font-medium cursor-pointer"
            >
              {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

interface AnnouncementsTabProps {
  items: Announcement[];
  canManage: boolean;
  onReload: () => Promise<void>;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function AnnouncementsManagementTab({
  items,
  canManage,
  onReload,
  onNotify,
}: AnnouncementsTabProps) {
  const { profile, user, isAdmin } = useAuth();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Announcement | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<{
    judul: string;
    isi: string;
    tanggal: string;
    kategori: AnnouncementCategory;
    aktif: boolean;
  }>({
    judul: '',
    isi: '',
    tanggal: new Date().toISOString().slice(0, 10),
    kategori: 'Akademik',
    aktif: true,
  });

  const openAdd = () => {
    setEditingId(null);
    setForm({
      judul: '',
      isi: '',
      tanggal: new Date().toISOString().slice(0, 10),
      kategori: 'Akademik',
      aktif: true,
    });
    setModalOpen(true);
  };

  const openEdit = (item: Announcement) => {
    setEditingId(item.id);
    setForm({
      judul: item.judul,
      isi: item.isi,
      tanggal: item.tanggal,
      kategori: item.kategori,
      aktif: item.aktif,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveAnnouncement(
        form,
        profile?.displayName || user?.displayName || 'Admin',
        editingId || undefined,
      );
      setModalOpen(false);
      onNotify('success', editingId ? 'Pengumuman diperbarui.' : 'Pengumuman diterbitkan.');
      await onReload();
    } catch {
      onNotify('error', 'Gagal menyimpan pengumuman.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteAnnouncement(deleteTarget.id);
      setDeleteTarget(null);
      onNotify('success', 'Pengumuman berhasil dihapus.');
      await onReload();
    } catch {
      onNotify('error', 'Gagal menghapus pengumuman.');
    }
  };

  return (
    <div>
      <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-semibold text-[#14532d]">
            Pengumuman Resmi Sekolah
          </h3>
          <p className="text-xs text-[#526358] mt-0.5">
            Pengumuman berstatus Terbit akan ditampilkan langsung di halaman beranda publik.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#16a34a] hover:bg-[#15803d] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Buat Pengumuman
          </button>
        )}
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#14532d]/10">
        <table className="w-full text-sm text-left table-zebra">
          <thead className="bg-[#14532d] text-white text-xs font-medium">
            <tr>
              <th className="px-4 py-3">Judul</th>
              <th className="px-4 py-3 whitespace-nowrap">Kategori</th>
              <th className="px-4 py-3 whitespace-nowrap">Tanggal</th>
              <th className="px-4 py-3 whitespace-nowrap">Status</th>
              {canManage && (
                <th className="px-4 py-3 whitespace-nowrap text-right">Aksi</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#14532d]/10 bg-white">
            {items.length === 0 ? (
              <tr>
                <td
                  colSpan={canManage ? 5 : 4}
                  className="px-4 py-10 text-center text-[#526358]"
                >
                  Belum ada pengumuman yang dibuat.
                </td>
              </tr>
            ) : (
              items.map((item) => {
                const canModifyRow = isAdmin;
                return (
                  <tr key={item.id} className="transition-colors">
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#14532d]">{item.judul}</p>
                      <p className="text-xs text-[#526358] line-clamp-1 mt-0.5">
                        {item.isi}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-[#ca8a04] whitespace-nowrap">
                      {item.kategori}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#3b4d42] tabular-nums whitespace-nowrap">
                      {item.tanggal}
                    </td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap">
                      <span
                        className={
                          item.aktif
                            ? 'text-[#15803d] font-semibold'
                            : 'text-[#526358] font-medium'
                        }
                      >
                        {item.aktif ? 'Terbit' : 'Draf'}
                      </span>
                    </td>
                    {canManage && (
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {canModifyRow && (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEdit(item)}
                              aria-label="Edit pengumuman"
                              className="p-1.5 rounded-lg text-[#14532d] hover:bg-[#dcfce7] cursor-pointer"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(item)}
                              aria-label="Hapus pengumuman"
                              className="p-1.5 rounded-lg text-red-700 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Pengumuman' : 'Buat Pengumuman Baru'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#3b4d42] mb-1">
              Judul Pengumuman
            </label>
            <input
              type="text"
              required
              minLength={3}
              maxLength={MAX_LEN.judulAnnouncement}
              value={form.judul}
              onChange={(e) => setForm((p) => ({ ...p, judul: e.target.value }))}
              className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 focus:border-[#16a34a]"
            />
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#3b4d42] mb-1">
                Kategori
              </label>
              <select
                value={form.kategori}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    kategori: e.target.value as AnnouncementCategory,
                  }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 focus:border-[#16a34a]"
              >
                <option value="Akademik">Akademik</option>
                <option value="Kurikulum">Kurikulum</option>
                <option value="Pesantren">Pesantren</option>
                <option value="Umum">Umum</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#3b4d42] mb-1">
                Tanggal
              </label>
              <input
                type="date"
                required
                value={form.tanggal}
                onChange={(e) =>
                  setForm((p) => ({ ...p, tanggal: e.target.value }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 focus:border-[#16a34a]"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#3b4d42] mb-1">
              Isi Pengumuman
            </label>
            <textarea
              required
              minLength={5}
              maxLength={MAX_LEN.isiAnnouncement}
              rows={5}
              value={form.isi}
              onChange={(e) => setForm((p) => ({ ...p, isi: e.target.value }))}
              className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 focus:border-[#16a34a]"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-sm text-[#14532d] cursor-pointer">
            <input
              type="checkbox"
              checked={form.aktif}
              onChange={(e) => setForm((p) => ({ ...p, aktif: e.target.checked }))}
              className="h-4 w-4 rounded accent-[#16a34a]"
            />
            Terbitkan di halaman beranda publik
          </label>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-[#14532d]/20 text-sm font-medium text-[#14532d] hover:bg-[#dcfce7]/50 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-lg bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-60 text-white text-sm font-medium cursor-pointer"
            >
              {saving ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Hapus Pengumuman"
        maxWidthClass="max-w-md"
      >
        <p className="text-sm text-[#3b4d42]">
          Yakin ingin menghapus pengumuman{' '}
          <strong className="text-[#14532d]">{deleteTarget?.judul}</strong>?
        </p>
        <div className="flex justify-end gap-3 mt-6">
          <button
            type="button"
            onClick={() => setDeleteTarget(null)}
            className="px-4 py-2 rounded-lg border border-[#14532d]/20 text-sm font-medium text-[#14532d] cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={() => void handleDelete()}
            className="px-4 py-2 rounded-lg bg-red-700 hover:bg-red-800 text-white text-sm font-medium cursor-pointer"
          >
            Hapus
          </button>
        </div>
      </Modal>
    </div>
  );
}

export function ProfileSettingsTab({
  onNotify,
}: {
  onNotify: (type: 'success' | 'error', text: string) => void;
}) {
  const { user, profile, refreshProfile } = useAuth();
  const [form, setForm] = useState({
    displayName: profile?.displayName || user?.displayName || '',
    nip: profile?.nip || '',
    noHp: profile?.noHp || '',
    jabatan: profile?.jabatan || '',
  });
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      await updateOwnProfile(user.uid, form);
      await refreshProfile();
      onNotify('success', 'Profil Anda berhasil diperbarui.');
    } catch {
      onNotify('error', 'Gagal memperbarui profil.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-xl">
      <h3 className="font-display text-base font-semibold text-[#14532d]">
        Profil Akun Saya
      </h3>
      <p className="text-xs text-[#526358] mt-0.5 mb-5">
        Perbarui informasi pribadi Anda. Perubahan peran hanya dapat dilakukan oleh Admin.
      </p>

      <form onSubmit={handleSave} className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-[#3b4d42] mb-1">
            Email Google (Tetap)
          </label>
          <input
            type="email"
            disabled
            value={profile?.email || user?.email || ''}
            className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/15 bg-[#f8faf5] text-sm text-[#526358]"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#3b4d42] mb-1">
            Peran Aktif
          </label>
          <input
            type="text"
            disabled
            value={profile?.role ? ROLE_LABELS[profile.role] : '-'}
            className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/15 bg-[#f8faf5] text-sm text-[#14532d] font-medium"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#3b4d42] mb-1">
            Nama Lengkap
          </label>
          <input
            type="text"
            required
            maxLength={MAX_LEN.displayName}
            value={form.displayName}
            onChange={(e) =>
              setForm((p) => ({ ...p, displayName: e.target.value }))
            }
            className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 focus:border-[#16a34a]"
          />
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#3b4d42] mb-1">
              NIP / NUPTK
            </label>
            <input
              type="text"
              maxLength={MAX_LEN.nip}
              value={form.nip}
              onChange={(e) => setForm((p) => ({ ...p, nip: e.target.value }))}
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
              value={form.noHp}
              onChange={(e) => setForm((p) => ({ ...p, noHp: e.target.value }))}
              className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 focus:border-[#16a34a]"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-[#3b4d42] mb-1">
            Jabatan
          </label>
          <input
            type="text"
            maxLength={MAX_LEN.jabatan}
            value={form.jabatan}
            onChange={(e) => setForm((p) => ({ ...p, jabatan: e.target.value }))}
            className="w-full px-3.5 py-2 rounded-lg border border-[#14532d]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30 focus:border-[#16a34a]"
          />
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-60 text-white text-sm font-medium cursor-pointer"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Menyimpan...' : 'Simpan Profil'}
        </button>
      </form>
    </div>
  );
}

interface BobotNilaiTabProps {
  initialBobot: BobotNilai;
  canEdit: boolean;
  onSaved: (next: BobotNilai) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function BobotNilaiSettingsTab({
  initialBobot,
  canEdit,
  onSaved,
  onNotify,
}: BobotNilaiTabProps) {
  const [form, setForm] = useState({
    harian: initialBobot.harian,
    tugas: initialBobot.tugas,
    pts: initialBobot.pts,
    pas: initialBobot.pas,
  });
  const [saving, setSaving] = useState(false);

  const total =
    Number(form.harian || 0) +
    Number(form.tugas || 0) +
    Number(form.pts || 0) +
    Number(form.pas || 0);
  const validTotal = total === 100;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    if (!validTotal) {
      onNotify('error', `Total bobot harus 100%. Saat ini totalnya ${total}%.`);
      return;
    }
    setSaving(true);
    try {
      await saveBobotNilai(form);
      onSaved(form);
      onNotify('success', 'Pengaturan bobot nilai berhasil disimpan.');
    } catch {
      onNotify('error', 'Gagal menyimpan bobot nilai.');
    } finally {
      setSaving(false);
    }
  };

  const resetDefault = () => {
    setForm({ ...DEFAULT_BOBOT_NILAI });
  };

  return (
    <div className="max-w-xl">
      <h3 className="font-display text-base font-semibold text-[#14532d]">
        Pengaturan Bobot Penilaian
      </h3>
      <p className="text-xs text-[#526358] mt-1 leading-relaxed">
        Bobot ini digunakan otomatis oleh menu Input Nilai untuk menghitung Nilai
        Akhir per santri. Total keempat komponen harus tepat <strong>100%</strong>.
        {!canEdit && ' (Hanya Admin yang dapat mengubah bobot penilaian.)'}
      </p>

      <form onSubmit={handleSave} className="mt-5 space-y-4">
        <div className="grid sm:grid-cols-2 gap-4">
          {[
            { key: 'harian' as const, label: 'Nilai Harian (%)' },
            { key: 'tugas' as const, label: 'Nilai Tugas (%)' },
            { key: 'pts' as const, label: 'PTS / Tengah Semester (%)' },
            { key: 'pas' as const, label: 'PAS / Akhir Semester (%)' },
          ].map((field) => (
            <div key={field.key}>
              <label className="block text-xs font-medium text-[#3b4d42] mb-1">
                {field.label}
              </label>
              <input
                type="number"
                required
                min={0}
                max={100}
                step={1}
                disabled={!canEdit}
                value={form[field.key]}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    [field.key]: Math.max(0, Math.min(100, Math.round(Number(e.target.value) || 0))),
                  }))
                }
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#14532d]/20 text-sm tabular-nums bg-white disabled:bg-[#f8faf5] disabled:text-[#526358] focus:outline-none focus:ring-2 focus:ring-[#16a34a]/30"
              />
            </div>
          ))}
        </div>

        <div
          className={`rounded-xl px-4 py-3 border text-sm flex items-center justify-between ${
            validTotal
              ? 'bg-[#eefbf3] border-[#16a34a]/25 text-[#14532d]'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <span className="font-medium">Total Bobot Saat Ini</span>
          <span className="font-display text-lg font-bold tabular-nums">
            {total}%
          </span>
        </div>

        {canEdit && (
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={saving || !validTotal}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-50 text-white text-sm font-medium cursor-pointer"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Menyimpan...' : 'Simpan Bobot Nilai'}
            </button>
            <button
              type="button"
              onClick={resetDefault}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#14532d]/20 hover:bg-[#dcfce7]/60 text-[#14532d] text-sm font-medium cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              Reset Default (30/20/20/30)
            </button>
          </div>
        )}
      </form>
    </div>
  );
}

