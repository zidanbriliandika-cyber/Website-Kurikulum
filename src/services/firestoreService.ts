import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  MAX_LEN,
  type AbsensiSantri,
  type Announcement,
  type AttendanceStatus,
  type BobotNilai,
  type CatatanPerkembangan,
  type DatabaseModul,
  type GradePredikat,
  type Guru,
  type GuruPengganti,
  type HariKerja,
  type JadwalPelajaran,
  type JurnalMengajar,
  type KehadiranGuruManual,
  type KehadiranGuruStatus,
  type Kelas,
  type Kelas6IjazahStatus,
  type Kelas6NilaiUjian,
  type Kelas6Santri,
  type Kelas6SantriCombined,
  type Kelas6SantriPii,
  type Kelas6StatusLulus,
  type MataPelajaran,
  type ModulFase,
  type ModulSemester,
  type MonitoringNote,
  type NilaiSantri,
  type PengingatAdministrasi,
  type PengingatKategori,
  type PengumpulanTugas,
  type PerangkatAjar,
  type PerangkatJenis,
  type PerangkatStatus,
  type ProgramKurikulum,
  type ProgramPeriode,
  type ProgramStatus,
  type PublicStats,
  type Santri,
  type SantriPii,
  type Semester,
  type SubmissionStatus,
  type TahunAjaran,
  type TugasSantri,
  type UserProfile,
  type UserRole,
  type UserStatus,
} from '../types';

function clampStr(val: string | undefined, max: number): string {
  return (val ?? '').trim().slice(0, max);
}

function clampNum(val: number | string, min: number, max: number, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

function currentUid(): string {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Sesi pengguna tidak ditemukan. Silakan masuk kembali.');
  }
  return uid;
}

// ------------------------------------------------------------------
// Public Landing Page Data (NON-PII)
// ------------------------------------------------------------------
export async function fetchPublicStats(): Promise<PublicStats | null> {
  const path = 'publicStats/summary';
  try {
    const snap = await getDoc(doc(db, 'publicStats', 'summary'));
    return snap.exists() ? (snap.data() as PublicStats) : null;
  } catch (error) {
    console.warn('Public stats belum tersedia:', error);
    return null;
  }
}

export async function fetchPublicAnnouncements(): Promise<Announcement[]> {
  const path = 'announcements';
  try {
    const q = query(
      collection(db, path),
      where('aktif', '==', true),
      limit(12),
    );
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Announcement, 'id'>) }));
    return items.sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || ''));
  } catch (error) {
    console.warn('Pengumuman publik belum tersedia:', error);
    return [];
  }
}

export async function syncPublicStats(params?: {
  totalSantri?: number;
  totalGuru?: number;
  totalKelas?: number;
  totalMapel?: number;
  tahunAjaranAktif?: string;
  semesterAktif?: string;
}): Promise<void> {
  const path = 'publicStats/summary';
  try {
    const [taSnap, semSnap, kelasSnap, mapelSnap, guruSnap, santriSnap] =
      await Promise.all([
        getDocs(query(collection(db, 'tahunAjaran'), limit(100))),
        getDocs(query(collection(db, 'semester'), limit(100))),
        getDocs(query(collection(db, 'kelas'), limit(200))),
        getDocs(query(collection(db, 'mataPelajaran'), limit(200))),
        getDocs(query(collection(db, 'guru'), limit(300))),
        getDocs(query(collection(db, 'santri'), limit(1000))),
      ]);

    const activeTA = taSnap.docs.find((d) => d.data().status === 'aktif')?.data();
    const activeSem = semSnap.docs.find((d) => d.data().status === 'aktif')?.data();
    const activeGuru = guruSnap.docs.filter((d) => d.data().status === 'aktif').length;
    const activeSantri = santriSnap.docs.filter((d) => d.data().status === 'aktif').length;

    await setDoc(doc(db, 'publicStats', 'summary'), {
      totalSantri: params?.totalSantri ?? activeSantri,
      totalGuru: params?.totalGuru ?? activeGuru,
      totalKelas: params?.totalKelas ?? kelasSnap.size,
      totalMapel: params?.totalMapel ?? mapelSnap.size,
      tahunAjaranAktif: clampStr(params?.tahunAjaranAktif ?? (activeTA?.nama || 'Belum diatur'), 40) || 'Belum diatur',
      semesterAktif: clampStr(params?.semesterAktif ?? (activeSem?.nama || 'Belum diatur'), 30) || 'Belum diatur',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ------------------------------------------------------------------
// Generic Staff Fetch Helper
// ------------------------------------------------------------------
async function fetchCollection<T extends { id: string }>(
  colName: string,
  maxItems = 300,
): Promise<T[]> {
  try {
    const q = query(collection(db, colName), orderBy('createdAt', 'desc'), limit(maxItems));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as T);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colName);
  }
}

// ------------------------------------------------------------------
// Users & Role Management
// ------------------------------------------------------------------
export async function fetchAllUsers(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateOwnProfile(
  uid: string,
  data: { displayName: string; nip?: string; noHp?: string; jabatan?: string },
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: clampStr(data.displayName, MAX_LEN.displayName) || 'Pengguna',
      nip: clampStr(data.nip, MAX_LEN.nip),
      noHp: clampStr(data.noHp, MAX_LEN.noHp),
      jabatan: clampStr(data.jabatan, MAX_LEN.jabatan),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserRoleByAdmin(
  targetUid: string,
  payload: {
    role: UserRole;
    status: UserStatus;
    catatanAdmin?: string;
    guruId?: string;
  },
): Promise<void> {
  const path = `users/${targetUid}`;
  const adminUid = currentUid();
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', targetUid), {
      role: payload.role,
      status: payload.status,
      catatanAdmin: clampStr(payload.catatanAdmin, MAX_LEN.catatanAdmin),
      guruId: clampStr(payload.guruId, 128),
      updatedAt: serverTimestamp(),
    });

    const adminRef = doc(db, 'admins', targetUid);
    if (payload.role === 'admin' && payload.status === 'active') {
      batch.set(adminRef, {
        uid: targetUid,
        grantedBy: adminUid,
        createdAt: serverTimestamp(),
      });
    } else if (targetUid !== adminUid) {
      batch.delete(adminRef);
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ------------------------------------------------------------------
// Announcements CRUD (Admin / Kepala Sekolah)
// ------------------------------------------------------------------
export const fetchAllAnnouncements = () => fetchCollection<Announcement>('announcements', 100);

export async function saveAnnouncement(
  data: Omit<Announcement, 'id' | 'authorId' | 'authorName' | 'createdAt' | 'updatedAt'>,
  authorName: string,
  id?: string,
): Promise<void> {
  const uid = currentUid();
  const path = id ? `announcements/${id}` : 'announcements';
  try {
    if (id) {
      await updateDoc(doc(db, 'announcements', id), {
        judul: clampStr(data.judul, MAX_LEN.judulAnnouncement),
        isi: clampStr(data.isi, MAX_LEN.isiAnnouncement),
        tanggal: clampStr(data.tanggal, MAX_LEN.tanggal),
        kategori: data.kategori,
        aktif: Boolean(data.aktif),
        updatedAt: serverTimestamp(),
      });
    } else {
      await addDoc(collection(db, 'announcements'), {
        judul: clampStr(data.judul, MAX_LEN.judulAnnouncement),
        isi: clampStr(data.isi, MAX_LEN.isiAnnouncement),
        tanggal: clampStr(data.tanggal, MAX_LEN.tanggal),
        kategori: data.kategori,
        aktif: Boolean(data.aktif),
        authorId: uid,
        authorName: clampStr(authorName, MAX_LEN.displayName) || 'Admin',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteAnnouncement(id: string): Promise<void> {
  const path = `announcements/${id}`;
  try {
    await deleteDoc(doc(db, 'announcements', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ------------------------------------------------------------------
// Monitoring Notes (Admin / Kepala Sekolah)
// ------------------------------------------------------------------
export const fetchMonitoringNotes = () => fetchCollection<MonitoringNote>('monitoringNotes', 100);

export async function saveMonitoringNote(
  data: { judul: string; isi: string; sasaran: string },
  authorName: string,
  authorRole: 'admin' | 'kepala_sekolah',
  id?: string,
): Promise<void> {
  const uid = currentUid();
  const path = id ? `monitoringNotes/${id}` : 'monitoringNotes';
  try {
    if (id) {
      await updateDoc(doc(db, 'monitoringNotes', id), {
        judul: clampStr(data.judul, MAX_LEN.noteJudul),
        isi: clampStr(data.isi, MAX_LEN.noteIsi),
        sasaran: clampStr(data.sasaran, MAX_LEN.noteSasaran),
        updatedAt: serverTimestamp(),
      });
    } else {
      await addDoc(collection(db, 'monitoringNotes'), {
        judul: clampStr(data.judul, MAX_LEN.noteJudul),
        isi: clampStr(data.isi, MAX_LEN.noteIsi),
        sasaran: clampStr(data.sasaran, MAX_LEN.noteSasaran),
        authorId: uid,
        authorName: clampStr(authorName, MAX_LEN.displayName) || 'Pimpinan',
        authorRole,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteMonitoringNote(id: string): Promise<void> {
  const path = `monitoringNotes/${id}`;
  try {
    await deleteDoc(doc(db, 'monitoringNotes', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ------------------------------------------------------------------
// Master Data 1: Tahun Ajaran
// ------------------------------------------------------------------
export const fetchTahunAjaran = () => fetchCollection<TahunAjaran>('tahunAjaran', 100);

export async function saveTahunAjaran(
  data: Omit<TahunAjaran, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  id?: string,
): Promise<void> {
  const uid = currentUid();
  const path = id ? `tahunAjaran/${id}` : 'tahunAjaran';
  try {
    if (id) {
      await updateDoc(doc(db, 'tahunAjaran', id), {
        nama: clampStr(data.nama, MAX_LEN.tahunAjaranNama),
        status: data.status,
        tanggalMulai: clampStr(data.tanggalMulai, MAX_LEN.tanggal),
        tanggalSelesai: clampStr(data.tanggalSelesai, MAX_LEN.tanggal),
        keterangan: clampStr(data.keterangan, MAX_LEN.keterangan),
        updatedAt: serverTimestamp(),
      });
    } else {
      await addDoc(collection(db, 'tahunAjaran'), {
        nama: clampStr(data.nama, MAX_LEN.tahunAjaranNama),
        status: data.status,
        tanggalMulai: clampStr(data.tanggalMulai, MAX_LEN.tanggal),
        tanggalSelesai: clampStr(data.tanggalSelesai, MAX_LEN.tanggal),
        keterangan: clampStr(data.keterangan, MAX_LEN.keterangan),
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await syncPublicStats();
  } catch (error) {
    handleFirestoreError(error, id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteTahunAjaran(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'tahunAjaran', id));
    await syncPublicStats();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `tahunAjaran/${id}`);
  }
}

// ------------------------------------------------------------------
// Master Data 2: Semester
// ------------------------------------------------------------------
export const fetchSemester = () => fetchCollection<Semester>('semester', 100);

export async function saveSemester(
  data: Omit<Semester, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  id?: string,
): Promise<void> {
  const uid = currentUid();
  const path = id ? `semester/${id}` : 'semester';
  try {
    if (id) {
      await updateDoc(doc(db, 'semester', id), {
        nama: data.nama,
        tahunAjaranId: clampStr(data.tahunAjaranId, 128),
        tahunAjaranNama: clampStr(data.tahunAjaranNama, MAX_LEN.tahunAjaranNama),
        status: data.status,
        tanggalMulai: clampStr(data.tanggalMulai, MAX_LEN.tanggal),
        tanggalSelesai: clampStr(data.tanggalSelesai, MAX_LEN.tanggal),
        updatedAt: serverTimestamp(),
      });
    } else {
      await addDoc(collection(db, 'semester'), {
        nama: data.nama,
        tahunAjaranId: clampStr(data.tahunAjaranId, 128),
        tahunAjaranNama: clampStr(data.tahunAjaranNama, MAX_LEN.tahunAjaranNama),
        status: data.status,
        tanggalMulai: clampStr(data.tanggalMulai, MAX_LEN.tanggal),
        tanggalSelesai: clampStr(data.tanggalSelesai, MAX_LEN.tanggal),
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await syncPublicStats();
  } catch (error) {
    handleFirestoreError(error, id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteSemester(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'semester', id));
    await syncPublicStats();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `semester/${id}`);
  }
}

// ------------------------------------------------------------------
// Master Data 3: Kelas
// ------------------------------------------------------------------
export async function fetchKelas(): Promise<Kelas[]> {
  const list = await fetchCollection<Kelas>('kelas', 200);
  return [...list].sort(
    (a, b) => a.tingkat - b.tingkat || a.nama.localeCompare(b.nama, 'id'),
  );
}

export async function seedMissingKelas1To6(
  existingKelas: Kelas[],
  tahunAjaran?: { id: string; nama: string } | null,
): Promise<number> {
  const uid = currentUid();
  try {
    const existingLevels = new Set(existingKelas.map((k) => k.tingkat));
    const missingLevels = [1, 2, 3, 4, 5, 6].filter((t) => !existingLevels.has(t));
    if (missingLevels.length === 0) return 0;

    const batch = writeBatch(db);
    const now = serverTimestamp();
    for (const tingkat of missingLevels) {
      batch.set(doc(db, 'kelas', `kelas-tingkat-${tingkat}`), {
        nama: `Kelas ${tingkat}`,
        tingkat,
        waliKelasId: '',
        waliKelasNama: '',
        tahunAjaranId: clampStr(tahunAjaran?.id, 128),
        tahunAjaranNama: clampStr(tahunAjaran?.nama, MAX_LEN.tahunAjaranNama),
        kapasitas: 28,
        ruangan: '',
        ownerId: uid,
        createdAt: now,
        updatedAt: now,
      });
    }
    await batch.commit();
    await syncPublicStats();
    return missingLevels.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'kelas');
  }
}

export async function saveKelas(
  data: Omit<Kelas, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  id?: string,
): Promise<void> {
  const uid = currentUid();
  const path = id ? `kelas/${id}` : 'kelas';
  try {
    const clean = {
      nama: clampStr(data.nama, MAX_LEN.kelasNama),
      tingkat: clampNum(data.tingkat, 1, 6, 1),
      waliKelasId: clampStr(data.waliKelasId, 128),
      waliKelasNama: clampStr(data.waliKelasNama, MAX_LEN.displayName),
      tahunAjaranId: clampStr(data.tahunAjaranId, 128),
      tahunAjaranNama: clampStr(data.tahunAjaranNama, MAX_LEN.tahunAjaranNama),
      kapasitas: clampNum(data.kapasitas, 1, 100, 28),
      ruangan: clampStr(data.ruangan, MAX_LEN.ruangan),
    };
    if (id) {
      await updateDoc(doc(db, 'kelas', id), { ...clean, updatedAt: serverTimestamp() });
    } else {
      await addDoc(collection(db, 'kelas'), {
        ...clean,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await syncPublicStats();
  } catch (error) {
    handleFirestoreError(error, id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteKelas(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'kelas', id));
    await syncPublicStats();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `kelas/${id}`);
  }
}

// ------------------------------------------------------------------
// Master Data 4: Mata Pelajaran
// ------------------------------------------------------------------
export const fetchMataPelajaran = () => fetchCollection<MataPelajaran>('mataPelajaran', 200);

export async function saveMataPelajaran(
  data: Omit<MataPelajaran, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  id?: string,
): Promise<void> {
  const uid = currentUid();
  const path = id ? `mataPelajaran/${id}` : 'mataPelajaran';
  try {
    const clean = {
      kode: clampStr(data.kode, MAX_LEN.mapelKode).toUpperCase(),
      nama: clampStr(data.nama, MAX_LEN.mapelNama),
      kelompok: data.kelompok,
      kkm: clampNum(data.kkm, 0, 100, 75),
      jamPerMinggu: clampNum(data.jamPerMinggu, 1, 40, 2),
      tingkat: clampStr(data.tingkat, MAX_LEN.tingkatText),
    };
    if (id) {
      await updateDoc(doc(db, 'mataPelajaran', id), { ...clean, updatedAt: serverTimestamp() });
    } else {
      await addDoc(collection(db, 'mataPelajaran'), {
        ...clean,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await syncPublicStats();
  } catch (error) {
    handleFirestoreError(error, id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteMataPelajaran(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'mataPelajaran', id));
    await syncPublicStats();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `mataPelajaran/${id}`);
  }
}

// ------------------------------------------------------------------
// Master Data 5: Guru
// ------------------------------------------------------------------
export const fetchGuru = () => fetchCollection<Guru>('guru', 300);

export async function saveGuruByAdmin(
  data: Omit<Guru, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  id?: string,
): Promise<void> {
  const uid = currentUid();
  const path = id ? `guru/${id}` : 'guru';
  try {
    const clean = {
      nip: clampStr(data.nip, MAX_LEN.nip),
      nama: clampStr(data.nama, MAX_LEN.displayName),
      jenisKelamin: data.jenisKelamin,
      email: clampStr(data.email, MAX_LEN.email),
      noHp: clampStr(data.noHp, MAX_LEN.noHp),
      jabatan: clampStr(data.jabatan, MAX_LEN.jabatan),
      mapelUtama: clampStr(data.mapelUtama, MAX_LEN.mapelUtama),
      status: data.status,
      userUid: clampStr(data.userUid, 128),
    };
    if (id) {
      await updateDoc(doc(db, 'guru', id), { ...clean, updatedAt: serverTimestamp() });
    } else {
      await addDoc(collection(db, 'guru'), {
        ...clean,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await syncPublicStats();
  } catch (error) {
    handleFirestoreError(error, id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function updateOwnGuruRecord(
  id: string,
  data: { nip?: string; nama: string; noHp?: string; mapelUtama?: string },
): Promise<void> {
  const path = `guru/${id}`;
  try {
    await updateDoc(doc(db, 'guru', id), {
      nip: clampStr(data.nip, MAX_LEN.nip),
      nama: clampStr(data.nama, MAX_LEN.displayName),
      noHp: clampStr(data.noHp, MAX_LEN.noHp),
      mapelUtama: clampStr(data.mapelUtama, MAX_LEN.mapelUtama),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteGuru(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'guru', id));
    await syncPublicStats();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `guru/${id}`);
  }
}

// ------------------------------------------------------------------
// Master Data 6: Santri (PII terpisah di /santriPii/{id})
// ------------------------------------------------------------------
const SANTRI_PII_FIELDS = [
  'nisn',
  'tempatLahir',
  'tanggalLahir',
  'namaWali',
  'noHpWali',
  'alamat',
] as const;

export const fetchSantriPii = () => fetchCollection<SantriPii>('santriPii', 500);

export async function fetchSantri(includePii = false): Promise<Santri[]> {
  const base = await fetchCollection<Santri>('santri', 500);
  if (!includePii) return base;
  try {
    const piiList = await fetchSantriPii();
    const piiMap = new Map<string, SantriPii>();
    piiList.forEach((p) => piiMap.set(p.santriId || p.id, p));
    return base.map((s) => {
      const pii = piiMap.get(s.id);
      if (!pii) return s;
      return {
        ...s,
        nisn: pii.nisn ?? s.nisn,
        tempatLahir: pii.tempatLahir ?? s.tempatLahir,
        tanggalLahir: pii.tanggalLahir ?? s.tanggalLahir,
        namaWali: pii.namaWali ?? s.namaWali,
        noHpWali: pii.noHpWali ?? s.noHpWali,
        alamat: pii.alamat ?? s.alamat,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'santriPii');
  }
}

export function hasLegacySantriPii(list: Santri[]): boolean {
  return list.some((s) =>
    SANTRI_PII_FIELDS.some((k) => {
      const val = (s as unknown as Record<string, unknown>)[k];
      return typeof val === 'string' && val.length > 0;
    }),
  );
}

export async function migrateLegacySantriPii(): Promise<number> {
  const uid = currentUid();
  try {
    const [santriSnap, piiSnap] = await Promise.all([
      getDocs(query(collection(db, 'santri'), limit(500))),
      getDocs(query(collection(db, 'santriPii'), limit(500))),
    ]);
    const existingPiiIds = new Set(piiSnap.docs.map((d) => d.id));
    let batch = writeBatch(db);
    let ops = 0;
    let migrated = 0;
    const now = serverTimestamp();

    for (const sDoc of santriSnap.docs) {
      const data = sDoc.data() as Record<string, unknown>;
      const hasAnyKey = SANTRI_PII_FIELDS.some((k) => k in data);
      if (!hasAnyKey) continue;

      const piiPayload = {
        nisn: clampStr(typeof data.nisn === 'string' ? data.nisn : '', MAX_LEN.nisn),
        tempatLahir: clampStr(
          typeof data.tempatLahir === 'string' ? data.tempatLahir : '',
          MAX_LEN.tempatLahir,
        ),
        tanggalLahir: clampStr(
          typeof data.tanggalLahir === 'string' ? data.tanggalLahir : '',
          MAX_LEN.tanggal,
        ),
        namaWali: clampStr(
          typeof data.namaWali === 'string' ? data.namaWali : '',
          MAX_LEN.namaWali,
        ),
        noHpWali: clampStr(
          typeof data.noHpWali === 'string' ? data.noHpWali : '',
          MAX_LEN.noHp,
        ),
        alamat: clampStr(
          typeof data.alamat === 'string' ? data.alamat : '',
          MAX_LEN.alamat,
        ),
      };

      const piiRef = doc(db, 'santriPii', sDoc.id);
      if (existingPiiIds.has(sDoc.id)) {
        batch.update(piiRef, { ...piiPayload, updatedAt: now });
      } else {
        batch.set(piiRef, {
          santriId: sDoc.id,
          ...piiPayload,
          ownerId: uid,
          createdAt: now,
          updatedAt: now,
        });
      }

      batch.update(doc(db, 'santri', sDoc.id), {
        nisn: deleteField(),
        tempatLahir: deleteField(),
        tanggalLahir: deleteField(),
        namaWali: deleteField(),
        noHpWali: deleteField(),
        alamat: deleteField(),
        updatedAt: now,
      });

      migrated += 1;
      ops += 2;
      if (ops >= 300) {
        await batch.commit();
        batch = writeBatch(db);
        ops = 0;
      }
    }

    if (ops > 0) {
      await batch.commit();
    }
    return migrated;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'santriPii');
  }
}

export async function saveSantri(
  data: Omit<Santri, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  id?: string,
): Promise<void> {
  const uid = currentUid();
  const path = id ? `santri/${id}` : 'santri';
  try {
    const cleanPublic = {
      nis: clampStr(data.nis, MAX_LEN.nis),
      nama: clampStr(data.nama, MAX_LEN.santriNama),
      jenisKelamin: data.jenisKelamin,
      kelasId: clampStr(data.kelasId, 128),
      kelasNama: clampStr(data.kelasNama, MAX_LEN.kelasNama),
      tingkat: clampNum(data.tingkat, 1, 6, 1),
      targetHafalan: clampStr(data.targetHafalan, MAX_LEN.targetHafalan),
      status: data.status,
    };
    const cleanPii = {
      nisn: clampStr(data.nisn, MAX_LEN.nisn),
      tempatLahir: clampStr(data.tempatLahir, MAX_LEN.tempatLahir),
      tanggalLahir: clampStr(data.tanggalLahir, MAX_LEN.tanggal),
      namaWali: clampStr(data.namaWali, MAX_LEN.namaWali),
      noHpWali: clampStr(data.noHpWali, MAX_LEN.noHp),
      alamat: clampStr(data.alamat, MAX_LEN.alamat),
    };

    const targetRef = id ? doc(db, 'santri', id) : doc(collection(db, 'santri'));
    const piiRef = doc(db, 'santriPii', targetRef.id);
    const now = serverTimestamp();

    const batch = writeBatch(db);
    if (id) {
      batch.update(targetRef, { ...cleanPublic, updatedAt: now });
      const existingPii = await getDoc(piiRef);
      if (existingPii.exists()) {
        batch.update(piiRef, { ...cleanPii, updatedAt: now });
      } else {
        batch.set(piiRef, {
          santriId: targetRef.id,
          ...cleanPii,
          ownerId: uid,
          createdAt: now,
          updatedAt: now,
        });
      }
    } else {
      batch.set(targetRef, {
        ...cleanPublic,
        ownerId: uid,
        createdAt: now,
        updatedAt: now,
      });
      batch.set(piiRef, {
        santriId: targetRef.id,
        ...cleanPii,
        ownerId: uid,
        createdAt: now,
        updatedAt: now,
      });
    }
    await batch.commit();
    await syncPublicStats();
  } catch (error) {
    handleFirestoreError(error, id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteSantri(id: string): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'santri', id));
    batch.delete(doc(db, 'santriPii', id));
    await batch.commit();
    await syncPublicStats();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `santri/${id}`);
  }
}

// ------------------------------------------------------------------
// One-Time Starter Seed (Admin-Triggered Only, Sentinel Guarded)
// ------------------------------------------------------------------
export async function checkSeedStatus(): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'appMeta', 'seedStatus'));
    return snap.exists() && Boolean(snap.data().seeded);
  } catch {
    return false;
  }
}

export async function seedInitialSchoolData(adminName: string): Promise<boolean> {
  const uid = currentUid();
  try {
    const already = await checkSeedStatus();
    if (already) return false;

    const batch = writeBatch(db);
    const now = serverTimestamp();

    const taRef = doc(db, 'tahunAjaran', 'ta-2025-2026');
    batch.set(taRef, {
      nama: '2025/2026',
      status: 'aktif',
      tanggalMulai: '2025-07-14',
      tanggalSelesai: '2026-06-26',
      keterangan: 'Tahun ajaran berjalan SDIQU Al Bahjah Cirebon',
      ownerId: uid,
      createdAt: now,
      updatedAt: now,
    });

    const semRef = doc(db, 'semester', 'sem-2025-genap');
    batch.set(semRef, {
      nama: 'Genap',
      tahunAjaranId: 'ta-2025-2026',
      tahunAjaranNama: '2025/2026',
      status: 'aktif',
      tanggalMulai: '2026-01-05',
      tanggalSelesai: '2026-06-26',
      ownerId: uid,
      createdAt: now,
      updatedAt: now,
    });

    const g1Ref = doc(db, 'guru', 'guru-ahmad-fauzi');
    batch.set(g1Ref, {
      nip: '199004122018011001',
      nama: 'Ustadz Ahmad Fauzi, S.Pd.I',
      jenisKelamin: 'L',
      email: 'ahmad.fauzi@sdiqu-albahjah.sch.id',
      noHp: '081223344551',
      jabatan: 'Wali Kelas & Guru Tahfidz',
      mapelUtama: 'Tahfidzul Quran',
      status: 'aktif',
      userUid: '',
      ownerId: uid,
      createdAt: now,
      updatedAt: now,
    });

    const g2Ref = doc(db, 'guru', 'guru-siti-rahmawati');
    batch.set(g2Ref, {
      nip: '199208192019022004',
      nama: 'Ustadzah Siti Rahmawati, S.Pd',
      jenisKelamin: 'P',
      email: 'siti.rahmawati@sdiqu-albahjah.sch.id',
      noHp: '081223344552',
      jabatan: 'Waka Kurikulum & Wali Kelas',
      mapelUtama: 'Matematika & Tematik',
      status: 'aktif',
      userUid: '',
      ownerId: uid,
      createdAt: now,
      updatedAt: now,
    });

    const k1Ref = doc(db, 'kelas', 'kelas-1-abu-bakar');
    batch.set(k1Ref, {
      nama: '1 Abu Bakar',
      tingkat: 1,
      waliKelasId: 'guru-ahmad-fauzi',
      waliKelasNama: 'Ustadz Ahmad Fauzi, S.Pd.I',
      tahunAjaranId: 'ta-2025-2026',
      tahunAjaranNama: '2025/2026',
      kapasitas: 28,
      ruangan: 'Gedung A - Lt. 1',
      ownerId: uid,
      createdAt: now,
      updatedAt: now,
    });

    const k2Ref = doc(db, 'kelas', 'kelas-6-umar-bin-khattab');
    batch.set(k2Ref, {
      nama: '6 Umar bin Khattab',
      tingkat: 6,
      waliKelasId: 'guru-siti-rahmawati',
      waliKelasNama: 'Ustadzah Siti Rahmawati, S.Pd',
      tahunAjaranId: 'ta-2025-2026',
      tahunAjaranNama: '2025/2026',
      kapasitas: 28,
      ruangan: 'Gedung B - Lt. 2',
      ownerId: uid,
      createdAt: now,
      updatedAt: now,
    });

    for (const tingkat of [2, 3, 4, 5]) {
      batch.set(doc(db, 'kelas', `kelas-tingkat-${tingkat}`), {
        nama: `Kelas ${tingkat}`,
        tingkat,
        waliKelasId: '',
        waliKelasNama: '',
        tahunAjaranId: 'ta-2025-2026',
        tahunAjaranNama: '2025/2026',
        kapasitas: 28,
        ruangan: '',
        ownerId: uid,
        createdAt: now,
        updatedAt: now,
      });
    }

    const mp1Ref = doc(db, 'mataPelajaran', 'mapel-thf');
    batch.set(mp1Ref, {
      kode: 'THF-01',
      nama: 'Tahfidzul Quran',
      kelompok: 'Tahfidz',
      kkm: 80,
      jamPerMinggu: 8,
      tingkat: 'Kelas 1-6',
      ownerId: uid,
      createdAt: now,
      updatedAt: now,
    });

    const mp2Ref = doc(db, 'mataPelajaran', 'mapel-fqh');
    batch.set(mp2Ref, {
      kode: 'DIN-01',
      nama: 'Fiqih & Adab',
      kelompok: 'Diniyah',
      kkm: 75,
      jamPerMinggu: 3,
      tingkat: 'Kelas 1-6',
      ownerId: uid,
      createdAt: now,
      updatedAt: now,
    });

    const s1Ref = doc(db, 'santri', 'santri-2025001');
    batch.set(s1Ref, {
      nis: '2025001',
      nama: 'Muhammad Rayyan Al-Fatih',
      jenisKelamin: 'L',
      kelasId: 'kelas-1-abu-bakar',
      kelasNama: '1 Abu Bakar',
      tingkat: 1,
      targetHafalan: 'Juz 30',
      status: 'aktif',
      ownerId: uid,
      createdAt: now,
      updatedAt: now,
    });
    batch.set(doc(db, 'santriPii', 'santri-2025001'), {
      santriId: 'santri-2025001',
      nisn: '0158392011',
      tempatLahir: 'Cirebon',
      tanggalLahir: '2018-04-12',
      namaWali: 'Bapak Hendra Wijaya',
      noHpWali: '081312345601',
      alamat: 'Kel. Sendang, Kec. Sumber, Kab. Cirebon',
      ownerId: uid,
      createdAt: now,
      updatedAt: now,
    });

    const s2Ref = doc(db, 'santri', 'santri-2020014');
    batch.set(s2Ref, {
      nis: '2020014',
      nama: 'Aisyah Nur Hidayah',
      jenisKelamin: 'P',
      kelasId: 'kelas-6-umar-bin-khattab',
      kelasNama: '6 Umar bin Khattab',
      tingkat: 6,
      targetHafalan: 'Juz 30, 29, 28',
      status: 'aktif',
      ownerId: uid,
      createdAt: now,
      updatedAt: now,
    });
    batch.set(doc(db, 'santriPii', 'santri-2020014'), {
      santriId: 'santri-2020014',
      nisn: '0134928172',
      tempatLahir: 'Kuningan',
      tanggalLahir: '2014-09-21',
      namaWali: 'Bapak Rahmat Hidayat',
      noHpWali: '081312345602',
      alamat: 'Kel. Tukmudal, Kec. Sumber, Kab. Cirebon',
      ownerId: uid,
      createdAt: now,
      updatedAt: now,
    });

    const ann1Ref = doc(db, 'announcements', 'pengumuman-awal-1');
    batch.set(ann1Ref, {
      judul: 'Sosialisasi Pengisian Data Master Semester Genap 2025/2026',
      isi: 'Seluruh wali kelas dan staf pengajar dimohon memeriksa kelengkapan data kelas, mata pelajaran, dan daftar santri pada menu Pengaturan sebelum periode input jurnal mengajar dibuka.',
      tanggal: '2026-01-08',
      kategori: 'Kurikulum',
      aktif: true,
      authorId: uid,
      authorName: clampStr(adminName, MAX_LEN.displayName) || 'Admin',
      createdAt: now,
      updatedAt: now,
    });

    const statsRef = doc(db, 'publicStats', 'summary');
    batch.set(statsRef, {
      totalSantri: 2,
      totalGuru: 2,
      totalKelas: 2,
      totalMapel: 2,
      tahunAjaranAktif: '2025/2026',
      semesterAktif: 'Genap',
      updatedAt: now,
    });

    batch.set(doc(db, 'appMeta', 'seedStatus'), {
      seeded: true,
      seededBy: uid,
      updatedAt: now,
    });

    await batch.commit();
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'appMeta/seedStatus');
  }
}

// ------------------------------------------------------------------
// Jurnal Mengajar (Guru hanya lihat miliknya; Kepala/Waka & Admin lihat semua)
// ------------------------------------------------------------------
export async function fetchJurnalMengajar(params: {
  isLeaderOrAdmin: boolean;
  uid: string;
}): Promise<JurnalMengajar[]> {
  const path = 'jurnalMengajar';
  try {
    const q = params.isLeaderOrAdmin
      ? query(collection(db, path), limit(500))
      : query(collection(db, path), where('ownerId', '==', params.uid), limit(500));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as JurnalMengajar);
    return items.sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || ''));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveJurnalMengajar(
  data: {
    tanggal: string;
    kelasId: string;
    kelasNama: string;
    mapelId: string;
    mapelNama: string;
    materi: string;
    kegiatanPembelajaran: string;
    media?: string;
    metode?: string;
    kendala?: string;
    tindakLanjut?: string;
  },
  guruNama: string,
  id?: string,
): Promise<void> {
  const uid = currentUid();
  const path = id ? `jurnalMengajar/${id}` : 'jurnalMengajar';
  try {
    const payload = {
      tanggal: clampStr(data.tanggal, MAX_LEN.tanggal),
      kelasId: clampStr(data.kelasId, 128),
      kelasNama: clampStr(data.kelasNama, MAX_LEN.kelasNama),
      mapelId: clampStr(data.mapelId, 128),
      mapelNama: clampStr(data.mapelNama, MAX_LEN.mapelNama),
      materi: clampStr(data.materi, MAX_LEN.jurnalMateri),
      kegiatanPembelajaran: clampStr(data.kegiatanPembelajaran, MAX_LEN.jurnalKegiatan),
      media: clampStr(data.media, MAX_LEN.jurnalMedia),
      metode: clampStr(data.metode, MAX_LEN.jurnalMetode),
      kendala: clampStr(data.kendala, MAX_LEN.jurnalKendala),
      tindakLanjut: clampStr(data.tindakLanjut, MAX_LEN.jurnalTindakLanjut),
      guruNama: clampStr(guruNama, MAX_LEN.displayName) || 'Guru',
    };

    if (id) {
      await updateDoc(doc(db, 'jurnalMengajar', id), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await addDoc(collection(db, 'jurnalMengajar'), {
        ...payload,
        guruUid: uid,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteJurnalMengajar(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'jurnalMengajar', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `jurnalMengajar/${id}`);
  }
}

// ------------------------------------------------------------------
// Absensi Santri
// ------------------------------------------------------------------
function safeIdSegment(val: string): string {
  return val.replace(/[^a-zA-Z0-9_-]/g, '_');
}

function buildAbsensiDocId(
  tanggal: string,
  kelasId: string,
  mapelId: string,
  santriId: string,
): string {
  const raw = `abs_${safeIdSegment(tanggal)}_${safeIdSegment(kelasId)}_${safeIdSegment(mapelId)}_${safeIdSegment(santriId)}`;
  if (raw.length <= 128) return raw;
  // Deterministic compact hash suffix if IDs exceed 128 chars
  let h = 2166136261;
  for (let i = 0; i < raw.length; i += 1) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `abs_${safeIdSegment(tanggal)}_${(h >>> 0).toString(16)}_${safeIdSegment(santriId).slice(0, 48)}`;
}

export async function fetchAbsensiBySession(params: {
  tanggal: string;
  kelasId: string;
  mapelId: string;
}): Promise<AbsensiSantri[]> {
  const path = 'absensiSantri';
  try {
    const q = query(
      collection(db, path),
      where('tanggal', '==', params.tanggal),
      where('kelasId', '==', params.kelasId),
      where('mapelId', '==', params.mapelId),
      limit(200),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as AbsensiSantri);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAbsensiForRecap(params?: {
  bulan?: string;
  kelasId?: string;
}): Promise<AbsensiSantri[]> {
  const path = 'absensiSantri';
  try {
    const constraints = [];
    if (params?.bulan && params.bulan !== 'semua') {
      constraints.push(where('bulan', '==', params.bulan));
    }
    if (params?.kelasId && params.kelasId !== 'semua') {
      constraints.push(where('kelasId', '==', params.kelasId));
    }
    const q = query(collection(db, path), ...constraints, limit(1500));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as AbsensiSantri);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveAbsensiBatch(params: {
  tanggal: string;
  kelasId: string;
  kelasNama: string;
  mapelId: string;
  mapelNama: string;
  guruNama: string;
  isAdmin: boolean;
  existingRecords: AbsensiSantri[];
  entries: Array<{
    santriId: string;
    santriNis?: string;
    santriNama: string;
    status: AttendanceStatus;
    catatan?: string;
  }>;
}): Promise<{ savedCount: number; skippedOtherOwner: number }> {
  const uid = currentUid();
  const bulan = params.tanggal.slice(0, 7);
  const existingMap = new Map(params.existingRecords.map((r) => [r.id, r]));

  let savedCount = 0;
  let skippedOtherOwner = 0;
  let batch = writeBatch(db);
  let opsInBatch = 0;

  try {
    for (const entry of params.entries) {
      const docId = buildAbsensiDocId(
        params.tanggal,
        params.kelasId,
        params.mapelId,
        entry.santriId,
      );
      const ref = doc(db, 'absensiSantri', docId);
      const existing = existingMap.get(docId);

      if (existing) {
        if (!params.isAdmin && existing.ownerId !== uid) {
          skippedOtherOwner += 1;
          continue;
        }
        batch.update(ref, {
          status: entry.status,
          catatan: clampStr(entry.catatan, MAX_LEN.absensiCatatan),
          santriNis: clampStr(entry.santriNis, MAX_LEN.nis),
          santriNama: clampStr(entry.santriNama, MAX_LEN.santriNama),
          kelasNama: clampStr(params.kelasNama, MAX_LEN.kelasNama),
          mapelNama: clampStr(params.mapelNama, MAX_LEN.mapelNama),
          guruNama: clampStr(params.guruNama, MAX_LEN.displayName) || 'Guru',
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(ref, {
          tanggal: clampStr(params.tanggal, MAX_LEN.tanggal),
          bulan,
          kelasId: clampStr(params.kelasId, 128),
          kelasNama: clampStr(params.kelasNama, MAX_LEN.kelasNama),
          mapelId: clampStr(params.mapelId, 128),
          mapelNama: clampStr(params.mapelNama, MAX_LEN.mapelNama),
          santriId: clampStr(entry.santriId, 128),
          santriNis: clampStr(entry.santriNis, MAX_LEN.nis),
          santriNama: clampStr(entry.santriNama, MAX_LEN.santriNama),
          status: entry.status,
          catatan: clampStr(entry.catatan, MAX_LEN.absensiCatatan),
          guruUid: uid,
          guruNama: clampStr(params.guruNama, MAX_LEN.displayName) || 'Guru',
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      savedCount += 1;
      opsInBatch += 1;
      if (opsInBatch >= 400) {
        await batch.commit();
        batch = writeBatch(db);
        opsInBatch = 0;
      }
    }

    if (opsInBatch > 0) {
      await batch.commit();
    }

    return { savedCount, skippedOtherOwner };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'absensiSantri');
  }
}

// ------------------------------------------------------------------
// Bobot Nilai & Input Nilai Santri
// ------------------------------------------------------------------
export const DEFAULT_BOBOT_NILAI: BobotNilai = {
  harian: 30,
  tugas: 20,
  pts: 20,
  pas: 30,
};

export function clampScore(val: number | string): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0;
  return Math.min(100, Math.max(0, Math.round(n * 10) / 10));
}

export function computeFinalGrade(
  scores: { harian: number; tugas: number; pts: number; pas: number },
  bobot: BobotNilai,
): number {
  const totalWeight = bobot.harian + bobot.tugas + bobot.pts + bobot.pas;
  if (totalWeight <= 0) return 0;
  const raw =
    (scores.harian * bobot.harian +
      scores.tugas * bobot.tugas +
      scores.pts * bobot.pts +
      scores.pas * bobot.pas) /
    totalWeight;
  return Math.round(raw * 10) / 10;
}

export function computePredikat(nilaiAkhir: number, kkm: number): GradePredikat {
  if (nilaiAkhir >= 90) return 'A';
  if (nilaiAkhir >= Math.max(80, kkm)) return 'B';
  if (nilaiAkhir >= kkm) return 'C';
  return 'D';
}

export async function fetchBobotNilai(): Promise<BobotNilai> {
  try {
    const snap = await getDoc(doc(db, 'appSettings', 'bobotNilai'));
    if (!snap.exists()) return { ...DEFAULT_BOBOT_NILAI };
    const d = snap.data() as BobotNilai;
    return {
      harian: Number(d.harian ?? 30),
      tugas: Number(d.tugas ?? 20),
      pts: Number(d.pts ?? 20),
      pas: Number(d.pas ?? 30),
      updatedBy: d.updatedBy,
      updatedAt: d.updatedAt,
    };
  } catch (error) {
    console.warn('Menggunakan bobot nilai default:', error);
    return { ...DEFAULT_BOBOT_NILAI };
  }
}

export async function saveBobotNilai(bobot: {
  harian: number;
  tugas: number;
  pts: number;
  pas: number;
}): Promise<void> {
  const uid = currentUid();
  const h = Math.round(bobot.harian);
  const t = Math.round(bobot.tugas);
  const pt = Math.round(bobot.pts);
  const pa = Math.round(bobot.pas);
  if (h + t + pt + pa !== 100) {
    throw new Error('Total bobot harus tepat 100%.');
  }
  try {
    await setDoc(doc(db, 'appSettings', 'bobotNilai'), {
      harian: h,
      tugas: t,
      pts: pt,
      pas: pa,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'appSettings/bobotNilai');
  }
}

function buildNilaiDocId(
  semesterId: string,
  kelasId: string,
  mapelId: string,
  santriId: string,
): string {
  const raw = `nil_${safeIdSegment(semesterId)}_${safeIdSegment(kelasId)}_${safeIdSegment(mapelId)}_${safeIdSegment(santriId)}`;
  if (raw.length <= 128) return raw;
  let h = 2166136261;
  for (let i = 0; i < raw.length; i += 1) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `nil_${(h >>> 0).toString(16)}_${safeIdSegment(santriId).slice(0, 64)}`;
}

export async function fetchNilaiBySession(params: {
  semesterId: string;
  kelasId: string;
  mapelId: string;
}): Promise<NilaiSantri[]> {
  const path = 'nilaiSantri';
  try {
    const q = query(
      collection(db, path),
      where('semesterId', '==', params.semesterId),
      where('kelasId', '==', params.kelasId),
      where('mapelId', '==', params.mapelId),
      limit(200),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as NilaiSantri);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveNilaiBatch(params: {
  semesterId: string;
  semesterNama: string;
  kelasId: string;
  kelasNama: string;
  mapelId: string;
  mapelNama: string;
  kkm: number;
  bobot: BobotNilai;
  guruNama: string;
  isAdmin: boolean;
  existingRecords: NilaiSantri[];
  entries: Array<{
    santriId: string;
    santriNis?: string;
    santriNama: string;
    harian: number;
    tugas: number;
    pts: number;
    pas: number;
    catatan?: string;
  }>;
}): Promise<{ savedCount: number; skippedOtherOwner: number }> {
  const uid = currentUid();
  const existingMap = new Map(params.existingRecords.map((r) => [r.id, r]));

  let savedCount = 0;
  let skippedOtherOwner = 0;
  let batch = writeBatch(db);
  let opsInBatch = 0;

  try {
    for (const entry of params.entries) {
      const docId = buildNilaiDocId(
        params.semesterId,
        params.kelasId,
        params.mapelId,
        entry.santriId,
      );
      const ref = doc(db, 'nilaiSantri', docId);
      const existing = existingMap.get(docId);

      const harian = clampScore(entry.harian);
      const tugas = clampScore(entry.tugas);
      const pts = clampScore(entry.pts);
      const pas = clampScore(entry.pas);
      const nilaiAkhir = computeFinalGrade({ harian, tugas, pts, pas }, params.bobot);
      const predikat = computePredikat(nilaiAkhir, params.kkm);

      if (existing) {
        if (!params.isAdmin && existing.ownerId !== uid) {
          skippedOtherOwner += 1;
          continue;
        }
        batch.update(ref, {
          harian,
          tugas,
          pts,
          pas,
          nilaiAkhir,
          predikat,
          catatan: clampStr(entry.catatan, MAX_LEN.nilaiCatatan),
          santriNis: clampStr(entry.santriNis, MAX_LEN.nis),
          santriNama: clampStr(entry.santriNama, MAX_LEN.santriNama),
          kelasNama: clampStr(params.kelasNama, MAX_LEN.kelasNama),
          mapelNama: clampStr(params.mapelNama, MAX_LEN.mapelNama),
          semesterNama: clampStr(params.semesterNama, 60),
          guruNama: clampStr(params.guruNama, MAX_LEN.displayName) || 'Guru',
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(ref, {
          semesterId: clampStr(params.semesterId, 128),
          semesterNama: clampStr(params.semesterNama, 60),
          kelasId: clampStr(params.kelasId, 128),
          kelasNama: clampStr(params.kelasNama, MAX_LEN.kelasNama),
          mapelId: clampStr(params.mapelId, 128),
          mapelNama: clampStr(params.mapelNama, MAX_LEN.mapelNama),
          santriId: clampStr(entry.santriId, 128),
          santriNis: clampStr(entry.santriNis, MAX_LEN.nis),
          santriNama: clampStr(entry.santriNama, MAX_LEN.santriNama),
          harian,
          tugas,
          pts,
          pas,
          nilaiAkhir,
          predikat,
          catatan: clampStr(entry.catatan, MAX_LEN.nilaiCatatan),
          guruUid: uid,
          guruNama: clampStr(params.guruNama, MAX_LEN.displayName) || 'Guru',
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      savedCount += 1;
      opsInBatch += 1;
      if (opsInBatch >= 400) {
        await batch.commit();
        batch = writeBatch(db);
        opsInBatch = 0;
      }
    }

    if (opsInBatch > 0) {
      await batch.commit();
    }

    return { savedCount, skippedOtherOwner };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'nilaiSantri');
  }
}

// ------------------------------------------------------------------
// Tugas Santri & Pengumpulan Tugas
// ------------------------------------------------------------------
export async function fetchTugasSantri(params: {
  isLeaderOrAdmin: boolean;
  uid: string;
}): Promise<TugasSantri[]> {
  const path = 'tugasSantri';
  try {
    const q = params.isLeaderOrAdmin
      ? query(collection(db, path), limit(300))
      : query(collection(db, path), where('ownerId', '==', params.uid), limit(300));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as TugasSantri);
    return items.sort((a, b) => (b.tenggat || '').localeCompare(a.tenggat || ''));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveTugasSantri(
  data: {
    judul: string;
    deskripsi?: string;
    kelasId: string;
    kelasNama: string;
    mapelId: string;
    mapelNama: string;
    tenggat: string;
  },
  guruNama: string,
  id?: string,
): Promise<string> {
  const uid = currentUid();
  const path = id ? `tugasSantri/${id}` : 'tugasSantri';
  try {
    const payload = {
      judul: clampStr(data.judul, MAX_LEN.tugasJudul),
      deskripsi: clampStr(data.deskripsi, MAX_LEN.tugasDeskripsi),
      kelasId: clampStr(data.kelasId, 128),
      kelasNama: clampStr(data.kelasNama, MAX_LEN.kelasNama),
      mapelId: clampStr(data.mapelId, 128),
      mapelNama: clampStr(data.mapelNama, MAX_LEN.mapelNama),
      tenggat: clampStr(data.tenggat, 20),
      guruNama: clampStr(guruNama, MAX_LEN.displayName) || 'Guru',
    };
    if (id) {
      await updateDoc(doc(db, 'tugasSantri', id), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
      return id;
    }
    const ref = await addDoc(collection(db, 'tugasSantri'), {
      ...payload,
      guruUid: uid,
      ownerId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteTugasSantriWithSubmissions(
  tugasId: string,
  params: { isLeaderOrAdmin: boolean; uid: string },
): Promise<void> {
  const path = `tugasSantri/${tugasId}`;
  try {
    const subQuery = params.isLeaderOrAdmin
      ? query(collection(db, 'pengumpulanTugas'), where('tugasId', '==', tugasId), limit(500))
      : query(
          collection(db, 'pengumpulanTugas'),
          where('tugasId', '==', tugasId),
          where('ownerId', '==', params.uid),
          limit(500),
        );
    const snap = await getDocs(subQuery);
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'tugasSantri', tugasId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function buildPengumpulanDocId(tugasId: string, santriId: string): string {
  const raw = `ptg_${safeIdSegment(tugasId)}_${safeIdSegment(santriId)}`;
  if (raw.length <= 128) return raw;
  let h = 2166136261;
  for (let i = 0; i < raw.length; i += 1) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `ptg_${(h >>> 0).toString(16)}_${safeIdSegment(santriId).slice(0, 64)}`;
}

export async function fetchPengumpulanByTugas(params: {
  tugasId: string;
  isLeaderOrAdmin: boolean;
  uid: string;
}): Promise<PengumpulanTugas[]> {
  const path = 'pengumpulanTugas';
  try {
    const q = params.isLeaderOrAdmin
      ? query(collection(db, path), where('tugasId', '==', params.tugasId), limit(300))
      : query(
          collection(db, path),
          where('tugasId', '==', params.tugasId),
          where('ownerId', '==', params.uid),
          limit(300),
        );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as PengumpulanTugas);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllPengumpulanForSummary(params: {
  isLeaderOrAdmin: boolean;
  uid: string;
}): Promise<PengumpulanTugas[]> {
  const path = 'pengumpulanTugas';
  try {
    const q = params.isLeaderOrAdmin
      ? query(collection(db, path), limit(2000))
      : query(collection(db, path), where('ownerId', '==', params.uid), limit(2000));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as PengumpulanTugas);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function savePengumpulanBatch(params: {
  tugasId: string;
  kelasId: string;
  taskOwnerId: string;
  isAdmin: boolean;
  existingRecords: PengumpulanTugas[];
  entries: Array<{
    santriId: string;
    santriNis?: string;
    santriNama: string;
    status: SubmissionStatus;
    tanggalKumpul?: string;
    catatan?: string;
  }>;
}): Promise<{ savedCount: number; skippedOtherOwner: number }> {
  const uid = currentUid();
  const existingMap = new Map(params.existingRecords.map((r) => [r.id, r]));

  let savedCount = 0;
  let skippedOtherOwner = 0;
  let batch = writeBatch(db);
  let opsInBatch = 0;

  try {
    for (const entry of params.entries) {
      const docId = buildPengumpulanDocId(params.tugasId, entry.santriId);
      const ref = doc(db, 'pengumpulanTugas', docId);
      const existing = existingMap.get(docId);

      if (existing) {
        if (!params.isAdmin && existing.ownerId !== uid) {
          skippedOtherOwner += 1;
          continue;
        }
        batch.update(ref, {
          status: entry.status,
          tanggalKumpul: clampStr(entry.tanggalKumpul, 20),
          catatan: clampStr(entry.catatan, MAX_LEN.tugasCatatan),
          santriNis: clampStr(entry.santriNis, MAX_LEN.nis),
          santriNama: clampStr(entry.santriNama, MAX_LEN.santriNama),
          updatedAt: serverTimestamp(),
        });
      } else {
        if (!params.isAdmin && params.taskOwnerId !== uid) {
          skippedOtherOwner += 1;
          continue;
        }
        batch.set(ref, {
          tugasId: clampStr(params.tugasId, 128),
          kelasId: clampStr(params.kelasId, 128),
          santriId: clampStr(entry.santriId, 128),
          santriNis: clampStr(entry.santriNis, MAX_LEN.nis),
          santriNama: clampStr(entry.santriNama, MAX_LEN.santriNama),
          status: entry.status,
          tanggalKumpul: clampStr(entry.tanggalKumpul, 20),
          catatan: clampStr(entry.catatan, MAX_LEN.tugasCatatan),
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      savedCount += 1;
      opsInBatch += 1;
      if (opsInBatch >= 400) {
        await batch.commit();
        batch = writeBatch(db);
        opsInBatch = 0;
      }
    }

    if (opsInBatch > 0) {
      await batch.commit();
    }

    return { savedCount, skippedOtherOwner };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'pengumpulanTugas');
  }
}

// ------------------------------------------------------------------
// Perangkat Ajar (Modul Ajar/RPM, ATP, Program Tahunan, Program Semester)
// ------------------------------------------------------------------
export function isValidDriveUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export async function fetchPerangkatAjar(params: {
  isLeaderOrAdmin: boolean;
  uid: string;
}): Promise<PerangkatAjar[]> {
  const path = 'perangkatAjar';
  try {
    const q = params.isLeaderOrAdmin
      ? query(collection(db, path), limit(500))
      : query(collection(db, path), where('ownerId', '==', params.uid), limit(500));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as PerangkatAjar);
    return items.sort((a, b) => {
      const dateCmp = (b.tanggalKumpul || '').localeCompare(a.tanggalKumpul || '');
      if (dateCmp !== 0) return dateCmp;
      return (a.guruNama || '').localeCompare(b.guruNama || '');
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function savePerangkatAjar(
  data: {
    jenis: PerangkatJenis;
    judul: string;
    semesterId: string;
    semesterNama: string;
    mapelId: string;
    mapelNama: string;
    kelasInfo?: string;
    linkDrive?: string;
    status: PerangkatStatus;
    tanggalKumpul?: string;
  },
  guruNama: string,
  isLeaderOrAdmin: boolean,
  id?: string,
): Promise<void> {
  const uid = currentUid();
  const path = id ? `perangkatAjar/${id}` : 'perangkatAjar';
  const cleanLink = clampStr(data.linkDrive, MAX_LEN.perangkatLink);
  if (!isValidDriveUrl(cleanLink)) {
    throw new Error('Link berkas harus diawali dengan https:// atau http://');
  }
  const safeStatus: PerangkatStatus = isLeaderOrAdmin
    ? data.status
    : data.status === 'dikumpulkan'
      ? 'dikumpulkan'
      : 'belum';
  const tanggalKumpul =
    safeStatus === 'belum'
      ? ''
      : clampStr(data.tanggalKumpul, 20) || new Date().toISOString().slice(0, 10);

  try {
    const payload = {
      jenis: data.jenis,
      judul: clampStr(data.judul, MAX_LEN.perangkatJudul),
      semesterId: clampStr(data.semesterId, 128),
      semesterNama: clampStr(data.semesterNama, 60),
      mapelId: clampStr(data.mapelId, 128),
      mapelNama: clampStr(data.mapelNama, MAX_LEN.mapelNama),
      kelasInfo: clampStr(data.kelasInfo, MAX_LEN.perangkatKelasInfo),
      linkDrive: cleanLink,
      status: safeStatus,
      tanggalKumpul,
      guruNama: clampStr(guruNama, MAX_LEN.displayName) || 'Guru',
    };
    if (id) {
      await updateDoc(doc(db, 'perangkatAjar', id), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await addDoc(collection(db, 'perangkatAjar'), {
        ...payload,
        catatanReview: '',
        reviewedBy: '',
        reviewedAt: '',
        guruUid: uid,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function reviewPerangkatAjar(
  id: string,
  review: {
    status: PerangkatStatus;
    catatanReview: string;
    reviewerName: string;
  },
): Promise<void> {
  const path = `perangkatAjar/${id}`;
  try {
    await updateDoc(doc(db, 'perangkatAjar', id), {
      status: review.status,
      catatanReview: clampStr(review.catatanReview, MAX_LEN.perangkatCatatanReview),
      reviewedBy: clampStr(review.reviewerName, MAX_LEN.displayName) || 'Kepala Sekolah / Waka',
      reviewedAt: new Date().toISOString().slice(0, 10),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePerangkatAjar(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'perangkatAjar', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `perangkatAjar/${id}`);
  }
}

// ------------------------------------------------------------------
// Jadwal Pelajaran & Guru Pengganti
// ------------------------------------------------------------------
const HARI_ORDER: Record<HariKerja, number> = {
  Senin: 1,
  Selasa: 2,
  Rabu: 3,
  Kamis: 4,
  Jumat: 5,
  Sabtu: 6,
};

export async function fetchJadwalPelajaran(): Promise<JadwalPelajaran[]> {
  const path = 'jadwalPelajaran';
  try {
    const q = query(collection(db, path), limit(1000));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as JadwalPelajaran);
    return items.sort((a, b) => {
      const dayCmp = (HARI_ORDER[a.hari] ?? 9) - (HARI_ORDER[b.hari] ?? 9);
      if (dayCmp !== 0) return dayCmp;
      if (a.jamKe !== b.jamKe) return a.jamKe - b.jamKe;
      return a.kelasNama.localeCompare(b.kelasNama, 'id');
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveJadwalPelajaran(
  data: {
    hari: HariKerja;
    jamKe: number;
    waktuMulai?: string;
    waktuSelesai?: string;
    kelasId: string;
    kelasNama: string;
    mapelId: string;
    mapelNama: string;
    guruId: string;
    guruNama: string;
    ruangan?: string;
  },
  id?: string,
): Promise<void> {
  const uid = currentUid();
  const path = id ? `jadwalPelajaran/${id}` : 'jadwalPelajaran';
  try {
    const payload = {
      hari: data.hari,
      jamKe: clampNum(data.jamKe, 1, 12, 1),
      waktuMulai: clampStr(data.waktuMulai, 10),
      waktuSelesai: clampStr(data.waktuSelesai, 10),
      kelasId: clampStr(data.kelasId, 128),
      kelasNama: clampStr(data.kelasNama, MAX_LEN.kelasNama),
      mapelId: clampStr(data.mapelId, 128),
      mapelNama: clampStr(data.mapelNama, MAX_LEN.mapelNama),
      guruId: clampStr(data.guruId, 128),
      guruNama: clampStr(data.guruNama, MAX_LEN.displayName),
      ruangan: clampStr(data.ruangan, MAX_LEN.ruangan),
    };
    if (id) {
      await updateDoc(doc(db, 'jadwalPelajaran', id), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await addDoc(collection(db, 'jadwalPelajaran'), {
        ...payload,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteJadwalPelajaran(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'jadwalPelajaran', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `jadwalPelajaran/${id}`);
  }
}

export async function fetchGuruPengganti(): Promise<GuruPengganti[]> {
  const path = 'guruPengganti';
  try {
    const q = query(collection(db, path), limit(1000));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as GuruPengganti);
    return items.sort((a, b) => {
      const dateCmp = (b.tanggal || '').localeCompare(a.tanggal || '');
      if (dateCmp !== 0) return dateCmp;
      return a.jamKe - b.jamKe;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveGuruPengganti(
  data: {
    tanggal: string;
    hari: HariKerja;
    jadwalId: string;
    jamKe: number;
    kelasId: string;
    kelasNama: string;
    mapelId: string;
    mapelNama: string;
    guruBerhalanganId: string;
    guruBerhalanganNama: string;
    alasan: string;
    guruPenggantiId: string;
    guruPenggantiNama: string;
    catatan?: string;
  },
  id?: string,
): Promise<void> {
  const uid = currentUid();
  const path = id ? `guruPengganti/${id}` : 'guruPengganti';
  try {
    const payload = {
      tanggal: clampStr(data.tanggal, 20),
      hari: data.hari,
      jadwalId: clampStr(data.jadwalId, 128),
      jamKe: clampNum(data.jamKe, 1, 12, 1),
      kelasId: clampStr(data.kelasId, 128),
      kelasNama: clampStr(data.kelasNama, MAX_LEN.kelasNama),
      mapelId: clampStr(data.mapelId, 128),
      mapelNama: clampStr(data.mapelNama, MAX_LEN.mapelNama),
      guruBerhalanganId: clampStr(data.guruBerhalanganId, 128),
      guruBerhalanganNama: clampStr(data.guruBerhalanganNama, MAX_LEN.displayName),
      alasan: clampStr(data.alasan, MAX_LEN.penggantiAlasan),
      guruPenggantiId: clampStr(data.guruPenggantiId, 128),
      guruPenggantiNama: clampStr(data.guruPenggantiNama, MAX_LEN.displayName),
      catatan: clampStr(data.catatan, MAX_LEN.penggantiCatatan),
    };
    if (id) {
      await updateDoc(doc(db, 'guruPengganti', id), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await addDoc(collection(db, 'guruPengganti'), {
        ...payload,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteGuruPengganti(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'guruPengganti', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `guruPengganti/${id}`);
  }
}

// ------------------------------------------------------------------
// Administrasi Guru: Kehadiran Manual, Catatan Perkembangan, Pengingat
// ------------------------------------------------------------------
export async function fetchKehadiranGuruManual(params: {
  isLeaderOrAdmin: boolean;
  uid: string;
}): Promise<KehadiranGuruManual[]> {
  const path = 'kehadiranGuruManual';
  try {
    const q = params.isLeaderOrAdmin
      ? query(collection(db, path), limit(500))
      : query(collection(db, path), where('ownerId', '==', params.uid), limit(500));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as KehadiranGuruManual);
    return items.sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || ''));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveKehadiranGuruManual(
  data: {
    tanggal: string;
    status: KehadiranGuruStatus;
    jamMengajar: number;
    keterangan?: string;
  },
  guruNama: string,
  id?: string,
): Promise<void> {
  const uid = currentUid();
  const path = id ? `kehadiranGuruManual/${id}` : 'kehadiranGuruManual';
  try {
    const payload = {
      tanggal: clampStr(data.tanggal, 20),
      status: data.status,
      jamMengajar: clampNum(data.jamMengajar, 1, 12, 2),
      keterangan: clampStr(data.keterangan, MAX_LEN.kehadiranKeterangan),
      guruNama: clampStr(guruNama, MAX_LEN.displayName) || 'Guru',
    };
    if (id) {
      await updateDoc(doc(db, 'kehadiranGuruManual', id), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await addDoc(collection(db, 'kehadiranGuruManual'), {
        ...payload,
        guruUid: uid,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteKehadiranGuruManual(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'kehadiranGuruManual', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `kehadiranGuruManual/${id}`);
  }
}

export async function fetchCatatanPerkembangan(params: {
  isLeaderOrAdmin: boolean;
  uid: string;
}): Promise<CatatanPerkembangan[]> {
  const path = 'catatanPerkembangan';
  try {
    const q = params.isLeaderOrAdmin
      ? query(collection(db, path), limit(500))
      : query(collection(db, path), where('ownerId', '==', params.uid), limit(500));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as CatatanPerkembangan);
    return items.sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || ''));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCatatanPerkembangan(
  data: {
    tanggal: string;
    santriId: string;
    santriNis?: string;
    santriNama: string;
    kelasId?: string;
    kelasNama?: string;
    aspek: 'Akademik' | 'Akhlak' | 'Ibadah';
    catatan: string;
  },
  guruNama: string,
  id?: string,
): Promise<void> {
  const uid = currentUid();
  const path = id ? `catatanPerkembangan/${id}` : 'catatanPerkembangan';
  try {
    const payload = {
      tanggal: clampStr(data.tanggal, 20),
      santriId: clampStr(data.santriId, 128),
      santriNis: clampStr(data.santriNis, MAX_LEN.nis),
      santriNama: clampStr(data.santriNama, MAX_LEN.santriNama),
      kelasId: clampStr(data.kelasId, 128),
      kelasNama: clampStr(data.kelasNama, MAX_LEN.kelasNama),
      aspek: data.aspek,
      catatan: clampStr(data.catatan, MAX_LEN.perkembanganCatatan),
      guruNama: clampStr(guruNama, MAX_LEN.displayName) || 'Guru',
    };
    if (id) {
      await updateDoc(doc(db, 'catatanPerkembangan', id), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await addDoc(collection(db, 'catatanPerkembangan'), {
        ...payload,
        guruUid: uid,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteCatatanPerkembangan(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'catatanPerkembangan', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `catatanPerkembangan/${id}`);
  }
}

export async function fetchPengingatAdministrasi(): Promise<PengingatAdministrasi[]> {
  const path = 'pengingatAdministrasi';
  try {
    const q = query(collection(db, path), limit(300));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as PengingatAdministrasi);
    return items.sort((a, b) => {
      if (a.selesai !== b.selesai) return a.selesai ? 1 : -1;
      return (a.tenggat || '').localeCompare(b.tenggat || '');
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function savePengingatAdministrasi(
  data: {
    judul: string;
    kategori: PengingatKategori;
    tenggat: string;
    targetGuruUid?: string;
    targetGuruNama?: string;
    pesan?: string;
    selesai?: boolean;
  },
  authorName: string,
  id?: string,
): Promise<void> {
  const uid = currentUid();
  const path = id ? `pengingatAdministrasi/${id}` : 'pengingatAdministrasi';
  try {
    const payload = {
      judul: clampStr(data.judul, MAX_LEN.pengingatJudul),
      kategori: data.kategori,
      tenggat: clampStr(data.tenggat, 20),
      targetGuruUid: clampStr(data.targetGuruUid, 128),
      targetGuruNama: clampStr(data.targetGuruNama, MAX_LEN.displayName),
      pesan: clampStr(data.pesan, MAX_LEN.pengingatPesan),
      selesai: Boolean(data.selesai),
    };
    if (id) {
      await updateDoc(doc(db, 'pengingatAdministrasi', id), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await addDoc(collection(db, 'pengingatAdministrasi'), {
        ...payload,
        authorId: uid,
        authorName: clampStr(authorName, MAX_LEN.displayName) || 'Pimpinan',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function togglePengingatSelesai(id: string, selesai: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'pengingatAdministrasi', id), {
      selesai,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `pengingatAdministrasi/${id}`);
  }
}

export async function deletePengingatAdministrasi(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'pengingatAdministrasi', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `pengingatAdministrasi/${id}`);
  }
}

export async function fetchAllNilaiForSummary(): Promise<NilaiSantri[]> {
  const path = 'nilaiSantri';
  try {
    const q = query(collection(db, path), limit(2000));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as NilaiSantri);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function daysUntilDeadline(dateStr: string): number {
  if (!dateStr) return 999;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return 999;
  const due = new Date(parts[0], parts[1] - 1, parts[2]);
  return Math.round((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

// ------------------------------------------------------------------
// Program Kurikulum (Harian, Mingguan, Bulanan, Tahunan)
// ------------------------------------------------------------------
export async function fetchProgramKurikulum(): Promise<ProgramKurikulum[]> {
  const path = 'programKurikulum';
  try {
    const q = query(collection(db, path), limit(500));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as ProgramKurikulum);
    return items.sort((a, b) => (a.tanggalMulai || '').localeCompare(b.tanggalMulai || ''));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveProgramKurikulum(
  data: {
    periode: ProgramPeriode;
    tanggalMulai: string;
    tanggalSelesai?: string;
    judul: string;
    penanggungJawab: string;
    deskripsi?: string;
    status: ProgramStatus;
  },
  id?: string,
): Promise<void> {
  const uid = currentUid();
  const path = id ? `programKurikulum/${id}` : 'programKurikulum';
  try {
    const payload = {
      periode: data.periode,
      tanggalMulai: clampStr(data.tanggalMulai, 20),
      tanggalSelesai: clampStr(data.tanggalSelesai, 20),
      judul: clampStr(data.judul, MAX_LEN.programJudul),
      penanggungJawab: clampStr(data.penanggungJawab, MAX_LEN.programPj),
      deskripsi: clampStr(data.deskripsi, MAX_LEN.programDeskripsi),
      status: data.status,
    };
    if (id) {
      await updateDoc(doc(db, 'programKurikulum', id), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await addDoc(collection(db, 'programKurikulum'), {
        ...payload,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteProgramKurikulum(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'programKurikulum', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `programKurikulum/${id}`);
  }
}

// ------------------------------------------------------------------
// Database Modul Ajar
// ------------------------------------------------------------------
export function toDirectDownloadUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  const driveMatch = trimmed.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (driveMatch && driveMatch[1]) {
    return `https://drive.google.com/uc?export=download&id=${driveMatch[1]}`;
  }
  return trimmed;
}

export async function fetchDatabaseModul(): Promise<DatabaseModul[]> {
  const path = 'databaseModul';
  try {
    const q = query(collection(db, path), limit(500));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as DatabaseModul);
    return items.sort((a, b) => (b.tahun || '').localeCompare(a.tahun || '') || a.judul.localeCompare(b.judul, 'id'));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveDatabaseModul(
  data: {
    judul: string;
    mapelId?: string;
    mapelNama: string;
    kelas: string;
    fase: ModulFase;
    semester: ModulSemester;
    penyusun: string;
    tahun: string;
    linkBerkas: string;
    tags?: string;
  },
  id?: string,
): Promise<void> {
  const uid = currentUid();
  const path = id ? `databaseModul/${id}` : 'databaseModul';
  const cleanLink = clampStr(data.linkBerkas, MAX_LEN.modulLink);
  if (!isValidDriveUrl(cleanLink)) {
    throw new Error('Link berkas harus diawali dengan https:// atau http://');
  }
  try {
    const payload = {
      judul: clampStr(data.judul, MAX_LEN.modulJudul),
      mapelId: clampStr(data.mapelId, 128),
      mapelNama: clampStr(data.mapelNama, MAX_LEN.mapelNama),
      kelas: clampStr(data.kelas, MAX_LEN.modulKelas),
      fase: data.fase,
      semester: data.semester,
      penyusun: clampStr(data.penyusun, MAX_LEN.modulPenyusun),
      tahun: clampStr(data.tahun, MAX_LEN.modulTahun),
      linkBerkas: cleanLink,
      tags: clampStr(data.tags, MAX_LEN.modulTags),
    };
    if (id) {
      await updateDoc(doc(db, 'databaseModul', id), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await addDoc(collection(db, 'databaseModul'), {
        ...payload,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteDatabaseModul(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'databaseModul', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `databaseModul/${id}`);
  }
}

// ------------------------------------------------------------------
// Data Kelas 6 (Pemisahan PII Sensitif khusus Admin & Kepala/Waka)
// ------------------------------------------------------------------
function slugForId(val: string): string {
  return val
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40) || 'item';
}

function buildKelas6SantriDocId(angkatan: string, nis: string): string {
  const raw = `k6_${safeIdSegment(angkatan)}_${safeIdSegment(nis)}`;
  if (raw.length <= 120) return raw;
  let h = 2166136261;
  for (let i = 0; i < raw.length; i += 1) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `k6_${(h >>> 0).toString(16)}_${safeIdSegment(nis).slice(0, 40)}`;
}

function buildKelas6NilaiDocId(prefix: 'us' | 'tka', santriId: string, mapelNama: string): string {
  const slug = slugForId(mapelNama);
  const raw = `${prefix}_${safeIdSegment(santriId)}_${slug}`;
  if (raw.length <= 128) return raw;
  let h = 2166136261;
  for (let i = 0; i < raw.length; i += 1) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `${prefix}_${(h >>> 0).toString(16)}_${slug.slice(0, 32)}`;
}

export async function fetchKelas6Santri(
  isLeaderOrAdmin: boolean,
): Promise<Kelas6SantriCombined[]> {
  try {
    const santriSnap = await getDocs(query(collection(db, 'kelas6Santri'), limit(1000)));
    const baseItems = santriSnap.docs.map(
      (d) => ({ id: d.id, ...d.data() }) as Kelas6Santri,
    );

    let piiMap = new Map<string, Kelas6SantriPii>();
    if (isLeaderOrAdmin) {
      const piiSnap = await getDocs(query(collection(db, 'kelas6SantriPii'), limit(1000)));
      piiSnap.docs.forEach((d) => {
        const p = { id: d.id, ...d.data() } as Kelas6SantriPii;
        piiMap.set(d.id, p);
      });
    }

    const merged: Kelas6SantriCombined[] = baseItems.map((s) => {
      const pii = piiMap.get(s.id);
      return {
        ...s,
        ...(isLeaderOrAdmin && pii
          ? {
              nisn: pii.nisn || '',
              alamat: pii.alamat || '',
              namaOrangTua: pii.namaOrangTua || '',
              pekerjaanOrangTua: pii.pekerjaanOrangTua || '',
            }
          : {}),
      };
    });

    return merged.sort((a, b) => {
      const angk = (b.angkatan || '').localeCompare(a.angkatan || '');
      if (angk !== 0) return angk;
      return (a.nama || '').localeCompare(b.nama || '', 'id');
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'kelas6Santri');
  }
}

export interface SaveKelas6SantriInput {
  id?: string;
  nama: string;
  nis: string;
  angkatan: string;
  statusLulus: Kelas6StatusLulus;
  tahunLulus?: string;
  sekolahTujuan?: string;
  jenjangTujuan?: string;
  tahunMelanjutkan?: string;
  ijazahStatus: Kelas6IjazahStatus;
  ijazahTanggal?: string;
  ijazahPengambil?: string;
  ijazahKeterangan?: string;
  nisn?: string;
  alamat?: string;
  namaOrangTua?: string;
  pekerjaanOrangTua?: string;
}

export async function saveKelas6Santri(data: SaveKelas6SantriInput): Promise<string> {
  const uid = currentUid();
  const angkatan = clampStr(data.angkatan, MAX_LEN.k6Angkatan);
  const nis = clampStr(data.nis, MAX_LEN.nis);
  const nama = clampStr(data.nama, MAX_LEN.santriNama);
  const docId = data.id || buildKelas6SantriDocId(angkatan, nis);
  const path = `kelas6Santri/${docId}`;

  try {
    const publicRef = doc(db, 'kelas6Santri', docId);
    const piiRef = doc(db, 'kelas6SantriPii', docId);
    const [pubSnap, piiSnap] = await Promise.all([getDoc(publicRef), getDoc(piiRef)]);

    const batch = writeBatch(db);
    const publicPayload = {
      nama,
      nis,
      angkatan,
      statusLulus: data.statusLulus,
      tahunLulus: clampStr(data.tahunLulus, MAX_LEN.k6Tahun),
      sekolahTujuan: clampStr(data.sekolahTujuan, MAX_LEN.k6SekolahTujuan),
      jenjangTujuan: clampStr(data.jenjangTujuan, MAX_LEN.k6Jenjang),
      tahunMelanjutkan: clampStr(data.tahunMelanjutkan, MAX_LEN.k6Tahun),
      ijazahStatus: data.ijazahStatus,
      ijazahTanggal: clampStr(data.ijazahTanggal, 20),
      ijazahPengambil: clampStr(data.ijazahPengambil, MAX_LEN.k6Pengambil),
      ijazahKeterangan: clampStr(data.ijazahKeterangan, MAX_LEN.k6Keterangan),
    };

    if (pubSnap.exists()) {
      batch.update(publicRef, {
        ...publicPayload,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(publicRef, {
        ...publicPayload,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const piiPayload = {
      angkatan,
      nisn: clampStr(data.nisn, MAX_LEN.nisn),
      alamat: clampStr(data.alamat, MAX_LEN.alamat),
      namaOrangTua: clampStr(data.namaOrangTua, MAX_LEN.namaWali),
      pekerjaanOrangTua: clampStr(data.pekerjaanOrangTua, MAX_LEN.k6Pekerjaan),
    };

    if (piiSnap.exists()) {
      batch.update(piiRef, {
        ...piiPayload,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(piiRef, {
        santriId: docId,
        ...piiPayload,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return docId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function importKelas6SantriBatch(
  rows: Array<{
    nama: string;
    nis: string;
    angkatan: string;
    nisn?: string;
    alamat?: string;
    namaOrangTua?: string;
    pekerjaanOrangTua?: string;
    statusLulus?: Kelas6StatusLulus;
    tahunLulus?: string;
    sekolahTujuan?: string;
    jenjangTujuan?: string;
    tahunMelanjutkan?: string;
    ijazahStatus?: Kelas6IjazahStatus;
    ijazahTanggal?: string;
    ijazahPengambil?: string;
    ijazahKeterangan?: string;
  }>,
  existingIds: Set<string>,
): Promise<{ imported: number; updated: number }> {
  const uid = currentUid();
  let imported = 0;
  let updated = 0;

  let batch = writeBatch(db);
  let ops = 0;

  try {
    const piiExistingSnap = await getDocs(
      query(collection(db, 'kelas6SantriPii'), limit(1000)),
    );
    const existingPiiIds = new Set(piiExistingSnap.docs.map((d) => d.id));

    for (const row of rows) {
      const angkatan = clampStr(row.angkatan, MAX_LEN.k6Angkatan);
      const nis = clampStr(row.nis, MAX_LEN.nis);
      const nama = clampStr(row.nama, MAX_LEN.santriNama);
      if (!angkatan || !nis || nama.length < 2) continue;

      const docId = buildKelas6SantriDocId(angkatan, nis);
      const pubRef = doc(db, 'kelas6Santri', docId);
      const piiRef = doc(db, 'kelas6SantriPii', docId);
      const exists = existingIds.has(docId);

      const publicPayload = {
        nama,
        nis,
        angkatan,
        statusLulus: (row.statusLulus || 'Aktif') as Kelas6StatusLulus,
        tahunLulus: clampStr(row.tahunLulus, MAX_LEN.k6Tahun),
        sekolahTujuan: clampStr(row.sekolahTujuan, MAX_LEN.k6SekolahTujuan),
        jenjangTujuan: clampStr(row.jenjangTujuan, MAX_LEN.k6Jenjang),
        tahunMelanjutkan: clampStr(row.tahunMelanjutkan, MAX_LEN.k6Tahun),
        ijazahStatus: (row.ijazahStatus || 'Belum') as Kelas6IjazahStatus,
        ijazahTanggal: clampStr(row.ijazahTanggal, 20),
        ijazahPengambil: clampStr(row.ijazahPengambil, MAX_LEN.k6Pengambil),
        ijazahKeterangan: clampStr(row.ijazahKeterangan, MAX_LEN.k6Keterangan),
      };

      const piiPayload = {
        angkatan,
        nisn: clampStr(row.nisn, MAX_LEN.nisn),
        alamat: clampStr(row.alamat, MAX_LEN.alamat),
        namaOrangTua: clampStr(row.namaOrangTua, MAX_LEN.namaWali),
        pekerjaanOrangTua: clampStr(row.pekerjaanOrangTua, MAX_LEN.k6Pekerjaan),
      };

      if (exists) {
        batch.update(pubRef, { ...publicPayload, updatedAt: serverTimestamp() });
        updated += 1;
      } else {
        batch.set(pubRef, {
          ...publicPayload,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        existingIds.add(docId);
        imported += 1;
      }

      if (existingPiiIds.has(docId)) {
        batch.update(piiRef, { ...piiPayload, updatedAt: serverTimestamp() });
      } else {
        batch.set(piiRef, {
          santriId: docId,
          ...piiPayload,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        existingPiiIds.add(docId);
      }

      ops += 2;
      if (ops >= 380) {
        await batch.commit();
        batch = writeBatch(db);
        ops = 0;
      }
    }

    if (ops > 0) {
      await batch.commit();
    }

    return { imported, updated };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'kelas6Santri');
  }
}

export async function updateKelas6Kelulusan(
  id: string,
  payload: {
    statusLulus: Kelas6StatusLulus;
    tahunLulus?: string;
    sekolahTujuan?: string;
    jenjangTujuan?: string;
    tahunMelanjutkan?: string;
    ijazahStatus: Kelas6IjazahStatus;
    ijazahTanggal?: string;
    ijazahPengambil?: string;
    ijazahKeterangan?: string;
  },
): Promise<void> {
  try {
    await updateDoc(doc(db, 'kelas6Santri', id), {
      statusLulus: payload.statusLulus,
      tahunLulus: clampStr(payload.tahunLulus, MAX_LEN.k6Tahun),
      sekolahTujuan: clampStr(payload.sekolahTujuan, MAX_LEN.k6SekolahTujuan),
      jenjangTujuan: clampStr(payload.jenjangTujuan, MAX_LEN.k6Jenjang),
      tahunMelanjutkan: clampStr(payload.tahunMelanjutkan, MAX_LEN.k6Tahun),
      ijazahStatus: payload.ijazahStatus,
      ijazahTanggal: clampStr(payload.ijazahTanggal, 20),
      ijazahPengambil: clampStr(payload.ijazahPengambil, MAX_LEN.k6Pengambil),
      ijazahKeterangan: clampStr(payload.ijazahKeterangan, MAX_LEN.k6Keterangan),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `kelas6Santri/${id}`);
  }
}

export async function deleteKelas6Santri(id: string): Promise<void> {
  try {
    const [usSnap, tkaSnap] = await Promise.all([
      getDocs(query(collection(db, 'kelas6NilaiUs'), where('santriId', '==', id), limit(200))),
      getDocs(query(collection(db, 'kelas6NilaiTka'), where('santriId', '==', id), limit(200))),
    ]);
    const batch = writeBatch(db);
    usSnap.docs.forEach((d) => batch.delete(d.ref));
    tkaSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'kelas6SantriPii', id));
    batch.delete(doc(db, 'kelas6Santri', id));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `kelas6Santri/${id}`);
  }
}

export async function fetchKelas6Nilai(
  jenis: 'us' | 'tka',
): Promise<Kelas6NilaiUjian[]> {
  const colName = jenis === 'us' ? 'kelas6NilaiUs' : 'kelas6NilaiTka';
  try {
    const snap = await getDocs(query(collection(db, colName), limit(2000)));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Kelas6NilaiUjian);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colName);
  }
}

export async function saveKelas6NilaiBatch(params: {
  jenis: 'us' | 'tka';
  existingRecords: Kelas6NilaiUjian[];
  entries: Array<{
    santriId: string;
    santriNis?: string;
    santriNama: string;
    angkatan: string;
    mapelNama: string;
    nilai: number;
  }>;
}): Promise<number> {
  const uid = currentUid();
  const colName = params.jenis === 'us' ? 'kelas6NilaiUs' : 'kelas6NilaiTka';
  const existingMap = new Map(params.existingRecords.map((r) => [r.id, r]));

  let saved = 0;
  let batch = writeBatch(db);
  let ops = 0;

  try {
    for (const entry of params.entries) {
      const mapelNama = clampStr(entry.mapelNama, MAX_LEN.mapelNama);
      if (!mapelNama || !entry.santriId) continue;
      const docId = buildKelas6NilaiDocId(params.jenis, entry.santriId, mapelNama);
      const ref = doc(db, colName, docId);
      const nilai = clampScore(entry.nilai);

      if (existingMap.has(docId)) {
        batch.update(ref, {
          santriNis: clampStr(entry.santriNis, MAX_LEN.nis),
          santriNama: clampStr(entry.santriNama, MAX_LEN.santriNama),
          angkatan: clampStr(entry.angkatan, MAX_LEN.k6Angkatan),
          mapelNama,
          nilai,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(ref, {
          santriId: clampStr(entry.santriId, 128),
          santriNis: clampStr(entry.santriNis, MAX_LEN.nis),
          santriNama: clampStr(entry.santriNama, MAX_LEN.santriNama),
          angkatan: clampStr(entry.angkatan, MAX_LEN.k6Angkatan),
          mapelNama,
          nilai,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      saved += 1;
      ops += 1;
      if (ops >= 380) {
        await batch.commit();
        batch = writeBatch(db);
        ops = 0;
      }
    }

    if (ops > 0) {
      await batch.commit();
    }
    return saved;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, colName);
  }
}

export async function deleteKelas6NilaiByMapel(
  jenis: 'us' | 'tka',
  angkatan: string,
  mapelNama: string,
  allRecords: Kelas6NilaiUjian[],
): Promise<number> {
  const colName = jenis === 'us' ? 'kelas6NilaiUs' : 'kelas6NilaiTka';
  const targets = allRecords.filter(
    (r) =>
      (angkatan === 'semua' || r.angkatan === angkatan) &&
      r.mapelNama.toLowerCase() === mapelNama.toLowerCase(),
  );
  if (targets.length === 0) return 0;
  try {
    const batch = writeBatch(db);
    targets.slice(0, 400).forEach((t) => batch.delete(doc(db, colName, t.id)));
    await batch.commit();
    return targets.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, colName);
  }
}

// ------------------------------------------------------------------
// Demo Showcase Seed (Admin-Triggered Only, Sentinel Guarded)
// ------------------------------------------------------------------
export async function checkDemoSeedStatus(): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'appMeta', 'demoSeedStatus'));
    return snap.exists() && Boolean(snap.data().seeded);
  } catch {
    return false;
  }
}

const HARI_FROM_JS_DAY: Record<number, HariKerja> = {
  1: 'Senin',
  2: 'Selasa',
  3: 'Rabu',
  4: 'Kamis',
  5: 'Jumat',
  6: 'Sabtu',
};

export async function seedDemoShowcaseData(adminName: string): Promise<boolean> {
  const uid = currentUid();
  try {
    const already = await checkDemoSeedStatus();
    if (already) return false;

    const nowTs = serverTimestamp();
    const today = new Date();
    const isoDate = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const addDays = (offset: number) => {
      const copy = new Date(today.getFullYear(), today.getMonth(), today.getDate());
      copy.setDate(copy.getDate() + offset);
      return copy;
    };

    const safeAdmin = clampStr(adminName, MAX_LEN.displayName) || 'Admin Kurikulum';
    const currentYear = String(today.getFullYear());
    const todayHari: HariKerja = HARI_FROM_JS_DAY[today.getDay()] || 'Senin';

    let batch = writeBatch(db);
    let ops = 0;
    const commitIfFull = async () => {
      if (ops >= 350) {
        await batch.commit();
        batch = writeBatch(db);
        ops = 0;
      }
    };
    const put = async (col: string, id: string, data: Record<string, unknown>) => {
      batch.set(doc(db, col, id), data);
      ops += 1;
      await commitIfFull();
    };

    // 1. Master Data (commit tahunAjaran lebih dulu agar exists() di rules semester terpenuhi)
    const taRef = doc(db, 'tahunAjaran', 'demo-ta-2025-2026');
    const existingTa = await getDoc(taRef);
    if (!existingTa.exists()) {
      await put('tahunAjaran', 'demo-ta-2025-2026', {
        nama: '2025/2026',
        status: 'aktif',
        tanggalMulai: '2025-07-14',
        tanggalSelesai: '2026-06-26',
        keterangan: 'Data contoh tahun ajaran berjalan',
        ownerId: uid,
        createdAt: nowTs,
        updatedAt: nowTs,
      });
      await batch.commit();
      batch = writeBatch(db);
      ops = 0;
    }

    await put('semester', 'demo-sem-genap', {
      nama: 'Genap',
      tahunAjaranId: 'demo-ta-2025-2026',
      tahunAjaranNama: '2025/2026',
      status: 'aktif',
      tanggalMulai: '2026-01-05',
      tanggalSelesai: '2026-06-26',
      ownerId: uid,
      createdAt: nowTs,
      updatedAt: nowTs,
    });

    const demoGurus = [
      {
        id: 'demo-guru-1',
        nip: '199004122018011001',
        nama: 'Ustadz Ahmad Fauzi, S.Pd.I',
        jenisKelamin: 'L',
        email: 'ahmad.fauzi@sdiqu-albahjah.sch.id',
        noHp: '081223344551',
        jabatan: 'Guru Tahfidz & Wali Kelas',
        mapelUtama: 'Tahfidzul Quran',
      },
      {
        id: 'demo-guru-2',
        nip: '199208192019022004',
        nama: 'Ustadzah Siti Rahmawati, S.Pd',
        jenisKelamin: 'P',
        email: 'siti.rahmawati@sdiqu-albahjah.sch.id',
        noHp: '081223344552',
        jabatan: 'Waka Kurikulum',
        mapelUtama: 'Matematika',
      },
      {
        id: 'demo-guru-3',
        nip: '199502102021011007',
        nama: 'Ustadz M. Iqbal Ramadhan, Lc',
        jenisKelamin: 'L',
        email: 'iqbal.ramadhan@sdiqu-albahjah.sch.id',
        noHp: '081223344553',
        jabatan: 'Guru Diniyah',
        mapelUtama: 'Bahasa Arab',
      },
    ];
    for (const g of demoGurus) {
      await put('guru', g.id, {
        nama: g.nama,
        jenisKelamin: g.jenisKelamin,
        jabatan: g.jabatan,
        mapelUtama: g.mapelUtama,
        status: 'aktif',
        userUid: '',
        ownerId: uid,
        createdAt: nowTs,
        updatedAt: nowTs,
      });
      await put('guruPii', g.id, {
        guruId: g.id,
        nip: g.nip,
        email: g.email,
        noHp: g.noHp,
        statusKepegawaian: 'GTY',
        ownerId: uid,
        createdAt: nowTs,
        updatedAt: nowTs,
      });
    }

    const demoKelas = [
      { id: 'demo-kelas-1', nama: '1 Abu Bakar', tingkat: 1, waliId: 'demo-guru-1', waliNama: demoGurus[0].nama, ruangan: 'Gedung A - 101' },
      { id: 'demo-kelas-2', nama: 'Kelas 2', tingkat: 2, waliId: '', waliNama: '', ruangan: 'Gedung A - 102' },
      { id: 'demo-kelas-3', nama: 'Kelas 3', tingkat: 3, waliId: '', waliNama: '', ruangan: 'Gedung A - 201' },
      { id: 'demo-kelas-4', nama: '4 Utsman bin Affan', tingkat: 4, waliId: 'demo-guru-3', waliNama: demoGurus[2].nama, ruangan: 'Gedung A - 202' },
      { id: 'demo-kelas-5', nama: 'Kelas 5', tingkat: 5, waliId: '', waliNama: '', ruangan: 'Gedung B - 101' },
      { id: 'demo-kelas-6', nama: '6 Umar bin Khattab', tingkat: 6, waliId: 'demo-guru-2', waliNama: demoGurus[1].nama, ruangan: 'Gedung B - 201' },
    ];
    for (const k of demoKelas) {
      await put('kelas', k.id, {
        nama: k.nama,
        tingkat: k.tingkat,
        waliKelasId: k.waliId,
        waliKelasNama: k.waliNama,
        tahunAjaranId: 'demo-ta-2025-2026',
        tahunAjaranNama: '2025/2026',
        kapasitas: 28,
        ruangan: k.ruangan,
        ownerId: uid,
        createdAt: nowTs,
        updatedAt: nowTs,
      });
    }

    const demoMapel = [
      { id: 'demo-mapel-thf', kode: 'THF-01', nama: 'Tahfidzul Quran', kelompok: 'Tahfidz', kkm: 80, jamPerMinggu: 8 },
      { id: 'demo-mapel-fqh', kode: 'DIN-01', nama: 'Fiqih & Adab', kelompok: 'Diniyah', kkm: 75, jamPerMinggu: 3 },
      { id: 'demo-mapel-arb', kode: 'DIN-02', nama: 'Bahasa Arab', kelompok: 'Diniyah', kkm: 75, jamPerMinggu: 3 },
      { id: 'demo-mapel-mtk', kode: 'UMM-01', nama: 'Matematika', kelompok: 'Umum', kkm: 75, jamPerMinggu: 5 },
      { id: 'demo-mapel-ind', kode: 'UMM-02', nama: 'Bahasa Indonesia', kelompok: 'Umum', kkm: 75, jamPerMinggu: 5 },
    ];
    for (const m of demoMapel) {
      await put('mataPelajaran', m.id, {
        kode: m.kode,
        nama: m.nama,
        kelompok: m.kelompok,
        kkm: m.kkm,
        jamPerMinggu: m.jamPerMinggu,
        tingkat: 'Kelas 1-6',
        ownerId: uid,
        createdAt: nowTs,
        updatedAt: nowTs,
      });
    }

    const demoSantri = [
      { id: 'demo-s-1', nis: '2025101', nisn: '0151110001', nama: 'Muhammad Rayyan Al-Fatih', jk: 'L', kelasId: 'demo-kelas-1', kelasNama: '1 Abu Bakar', tingkat: 1, target: 'Juz 30' },
      { id: 'demo-s-2', nis: '2025102', nisn: '0151110002', nama: 'Alya Zahra Kamila', jk: 'P', kelasId: 'demo-kelas-1', kelasNama: '1 Abu Bakar', tingkat: 1, target: 'Juz 30' },
      { id: 'demo-s-3', nis: '2022401', nisn: '0132220001', nama: 'Zaidan Abdul Malik', jk: 'L', kelasId: 'demo-kelas-4', kelasNama: '4 Utsman bin Affan', tingkat: 4, target: 'Juz 30, 29' },
      { id: 'demo-s-4', nis: '2020601', nisn: '0113330001', nama: 'Aisyah Nur Hidayah', jk: 'P', kelasId: 'demo-kelas-6', kelasNama: '6 Umar bin Khattab', tingkat: 6, target: 'Juz 30, 29, 28' },
      { id: 'demo-s-5', nis: '2020602', nisn: '0113330002', nama: 'Farhan Syauqi Pratama', jk: 'L', kelasId: 'demo-kelas-6', kelasNama: '6 Umar bin Khattab', tingkat: 6, target: 'Juz 30, 29' },
      { id: 'demo-s-6', nis: '2020603', nisn: '0113330003', nama: 'Naila Safira Azzahra', jk: 'P', kelasId: 'demo-kelas-6', kelasNama: '6 Umar bin Khattab', tingkat: 6, target: 'Juz 30, 29, 28' },
    ];
    for (const s of demoSantri) {
      await put('santri', s.id, {
        nis: s.nis,
        nama: s.nama,
        jenisKelamin: s.jk,
        kelasId: s.kelasId,
        kelasNama: s.kelasNama,
        tingkat: s.tingkat,
        targetHafalan: s.target,
        status: 'aktif',
        ownerId: uid,
        createdAt: nowTs,
        updatedAt: nowTs,
      });
      await put('santriPii', s.id, {
        santriId: s.id,
        nisn: s.nisn,
        tempatLahir: 'Cirebon',
        tanggalLahir: '2014-05-10',
        namaWali: 'Wali Santri',
        noHpWali: '081312340000',
        alamat: 'Kec. Sumber, Kab. Cirebon',
        ownerId: uid,
        createdAt: nowTs,
        updatedAt: nowTs,
      });
    }

    // 2. Jadwal Pelajaran (termasuk hari ini agar muncul di Jadwal Hari Ini)
    const demoJadwal = [
      { id: 'demo-jdw-1', hari: todayHari, jamKe: 1, waktuMulai: '07:15', waktuSelesai: '08:00', k: demoKelas[2], m: demoMapel[0], g: demoGurus[0] },
      { id: 'demo-jdw-2', hari: todayHari, jamKe: 2, waktuMulai: '08:00', waktuSelesai: '08:45', k: demoKelas[2], m: demoMapel[3], g: demoGurus[1] },
      { id: 'demo-jdw-3', hari: todayHari, jamKe: 3, waktuMulai: '09:00', waktuSelesai: '09:45', k: demoKelas[1], m: demoMapel[2], g: demoGurus[2] },
      { id: 'demo-jdw-4', hari: todayHari, jamKe: 4, waktuMulai: '09:45', waktuSelesai: '10:30', k: demoKelas[0], m: demoMapel[1], g: demoGurus[0] },
      { id: 'demo-jdw-5', hari: 'Selasa' as HariKerja, jamKe: 1, waktuMulai: '07:15', waktuSelesai: '08:00', k: demoKelas[0], m: demoMapel[0], g: demoGurus[0] },
      { id: 'demo-jdw-6', hari: 'Kamis' as HariKerja, jamKe: 2, waktuMulai: '08:00', waktuSelesai: '08:45', k: demoKelas[2], m: demoMapel[4], g: demoGurus[1] },
    ];
    for (const j of demoJadwal) {
      await put('jadwalPelajaran', j.id, {
        hari: j.hari,
        jamKe: j.jamKe,
        waktuMulai: j.waktuMulai,
        waktuSelesai: j.waktuSelesai,
        kelasId: j.k.id,
        kelasNama: j.k.nama,
        mapelId: j.m.id,
        mapelNama: j.m.nama,
        guruId: j.g.id,
        guruNama: j.g.nama,
        ruangan: j.k.ruangan,
        ownerId: uid,
        createdAt: nowTs,
        updatedAt: nowTs,
      });
    }

    // 3. Jurnal Mengajar (bulan ini)
    const demoJurnal = [
      { id: 'demo-jrn-1', offset: 0, k: demoKelas[2], m: demoMapel[0], materi: 'Murojaah Juz 29 & Surat Al-Mulk', keg: 'Simakan berpasangan dan evaluasi makhraj.' },
      { id: 'demo-jrn-2', offset: -1, k: demoKelas[2], m: demoMapel[3], materi: 'Latihan Soal US: Bangun Ruang', keg: 'Pembahasan soal cerita volume tabung dan kubus.' },
      { id: 'demo-jrn-3', offset: -2, k: demoKelas[1], m: demoMapel[2], materi: 'Hiwar Sehari-hari di Madrasah', keg: 'Praktik percakapan kelompok menggunakan kartu kosakata.' },
      { id: 'demo-jrn-4', offset: -3, k: demoKelas[0], m: demoMapel[1], materi: 'Adab Terhadap Orang Tua dan Guru', keg: 'Kisah teladan sahabat dan praktik salam.' },
      { id: 'demo-jrn-5', offset: -4, k: demoKelas[2], m: demoMapel[4], materi: 'Teks Pidato Persuasif', keg: 'Santri menyusun kerangka pidato tema akhlak Qurani.' },
    ];
    for (const j of demoJurnal) {
      await put('jurnalMengajar', j.id, {
        tanggal: isoDate(addDays(j.offset)),
        kelasId: j.k.id,
        kelasNama: j.k.nama,
        mapelId: j.m.id,
        mapelNama: j.m.nama,
        materi: j.materi,
        kegiatanPembelajaran: j.keg,
        media: 'Mushaf, Papan Tulis, LKPD',
        metode: 'Talaqqi & Diskusi',
        kendala: 'Sebagian santri perlu pendampingan tambahan.',
        tindakLanjut: 'Pengayaan singkat pada jam tahfidz sore.',
        guruUid: uid,
        guruNama: safeAdmin,
        ownerId: uid,
        createdAt: nowTs,
        updatedAt: nowTs,
      });
    }

    // 4. Absensi Santri 30 hari terakhir (hari kerja Senin-Sabtu, pola realistis)
    const statusPattern: AttendanceStatus[] = ['H', 'H', 'H', 'H', 'H', 'H', 'H', 'H', 'S', 'I', 'H', 'H', 'H', 'A', 'H'];
    const kelas6Students = demoSantri.filter((s) => s.kelasId === 'demo-kelas-6');
    for (let dayOffset = 29; dayOffset >= 0; dayOffset -= 1) {
      const d = addDays(-dayOffset);
      if (d.getDay() === 0) continue; // Lewati hari Ahad/Minggu
      const tgl = isoDate(d);
      const bln = tgl.slice(0, 7);
      for (let sIdx = 0; sIdx < kelas6Students.length; sIdx += 1) {
        const s = kelas6Students[sIdx];
        const status = statusPattern[(dayOffset * 3 + sIdx * 5) % statusPattern.length];
        await put('absensiSantri', `demo_abs_${tgl}_${s.id}`, {
          tanggal: tgl,
          bulan: bln,
          kelasId: s.kelasId,
          kelasNama: s.kelasNama,
          mapelId: demoMapel[0].id,
          mapelNama: demoMapel[0].nama,
          santriId: s.id,
          santriNis: s.nis,
          santriNama: s.nama,
          status,
          catatan: status === 'S' ? 'Surat izin orang tua' : status === 'I' ? 'Keperluan keluarga' : '',
          guruUid: uid,
          guruNama: safeAdmin,
          ownerId: uid,
          createdAt: nowTs,
          updatedAt: nowTs,
        });
      }
    }

    // 5. Pengingat Administrasi (terlewat, mendesak <3 hari, dan mendatang)
    const demoReminders = [
      { id: 'demo-rem-1', judul: 'Rekap Jurnal Mengajar Pekan Ini', kategori: 'Jurnal Mengajar', offset: -1, pesan: 'Mohon segera lengkapi jurnal yang belum tercatat.' },
      { id: 'demo-rem-2', judul: 'Unggah Revisi Modul Ajar Semester Genap', kategori: 'Modul Ajar/RPM', offset: 2, pesan: 'Kirim tautan Google Drive di menu Tugas & Perangkat Ajar.' },
      { id: 'demo-rem-3', judul: 'Finalisasi Input Nilai PTS', kategori: 'Input Nilai', offset: 7, pesan: 'Pastikan seluruh nilai harian, tugas, dan PTS telah tersimpan.' },
    ];
    for (const r of demoReminders) {
      await put('pengingatAdministrasi', r.id, {
        judul: r.judul,
        kategori: r.kategori,
        tenggat: isoDate(addDays(r.offset)),
        targetGuruUid: '',
        targetGuruNama: 'Semua Guru',
        pesan: r.pesan,
        selesai: false,
        authorId: uid,
        authorName: safeAdmin,
        ownerId: uid,
        createdAt: nowTs,
        updatedAt: nowTs,
      });
    }

    // 6. Program Kurikulum
    const demoPrograms = [
      { id: 'demo-prg-1', periode: 'Harian', offsetStart: 0, offsetEnd: 0, judul: 'Murojaah Pagi & Sholat Dhuha', pj: demoGurus[0].nama, status: 'Berjalan' },
      { id: 'demo-prg-2', periode: 'Mingguan', offsetStart: 1, offsetEnd: 3, judul: 'Supervisi Kelas & Cek Jurnal Guru', pj: demoGurus[1].nama, status: 'Direncanakan' },
      { id: 'demo-prg-3', periode: 'Bulanan', offsetStart: 5, offsetEnd: 7, judul: 'Evaluasi Capaian Tahfidz Santri', pj: demoGurus[0].nama, status: 'Direncanakan' },
      { id: 'demo-prg-4', periode: 'Tahunan', offsetStart: 10, offsetEnd: 14, judul: 'Ujian Sekolah & Wisuda Tahfidz Kelas 6', pj: demoGurus[1].nama, status: 'Direncanakan' },
    ];
    for (const p of demoPrograms) {
      await put('programKurikulum', p.id, {
        periode: p.periode,
        tanggalMulai: isoDate(addDays(p.offsetStart)),
        tanggalSelesai: isoDate(addDays(p.offsetEnd)),
        judul: p.judul,
        penanggungJawab: p.pj,
        deskripsi: 'Agenda contoh untuk uji coba kalender dan daftar program kurikulum.',
        status: p.status,
        ownerId: uid,
        createdAt: nowTs,
        updatedAt: nowTs,
      });
    }

    // 7. Database Modul
    const demoModules = [
      { id: 'demo-mod-1', judul: 'Modul Ajar Tahfidz Juz 30 — Surat An-Naba', mapelId: 'demo-mapel-thf', mapelNama: 'Tahfidzul Quran', kelas: 'Kelas 1', fase: 'Fase A', semester: 'Ganjil', penyusun: demoGurus[0].nama, tags: 'Tahfidz, Juz 30, Dasar' },
      { id: 'demo-mod-2', judul: 'Modul Ajar Matematika: Bangun Ruang & Volume', mapelId: 'demo-mapel-mtk', mapelNama: 'Matematika', kelas: 'Kelas 6', fase: 'Fase C', semester: 'Genap', penyusun: demoGurus[1].nama, tags: 'Matematika, Persiapan US, LKPD' },
      { id: 'demo-mod-3', judul: 'Modul Ajar Bahasa Arab: Hiwar Madrasah', mapelId: 'demo-mapel-arb', mapelNama: 'Bahasa Arab', kelas: 'Kelas 4', fase: 'Fase B', semester: 'Ganjil & Genap', penyusun: demoGurus[2].nama, tags: 'Bahasa Arab, Diniyah' },
    ];
    for (const mod of demoModules) {
      await put('databaseModul', mod.id, {
        judul: mod.judul,
        mapelId: mod.mapelId,
        mapelNama: mod.mapelNama,
        kelas: mod.kelas,
        fase: mod.fase,
        semester: mod.semester,
        penyusun: mod.penyusun,
        tahun: currentYear,
        linkBerkas: 'https://drive.google.com',
        tags: mod.tags,
        ownerId: uid,
        createdAt: nowTs,
        updatedAt: nowTs,
      });
    }

    // 8. Data Kelas 6 + PII Terpisah + Nilai US & TKA
    const demoK6 = [
      { id: 'demo-k6-1', nama: 'Aisyah Nur Hidayah', nis: '2020601', nisn: '0113330001', alamat: 'Kel. Tukmudal, Kec. Sumber, Kab. Cirebon', ortu: 'Bapak Rahmat Hidayat', kerja: 'Guru', status: 'Lulus', tahunLulus: currentYear, tujuan: 'SMPQU Al Bahjah Cirebon', jenjang: 'Pondok Pesantren', ijazah: 'Sudah', tglIjazah: isoDate(addDays(-5)), pengambil: 'Bapak Rahmat Hidayat' },
      { id: 'demo-k6-2', nama: 'Farhan Syauqi Pratama', nis: '2020602', nisn: '0113330002', alamat: 'Kel. Sendang, Kec. Sumber, Kab. Cirebon', ortu: 'Bapak Hendra Pratama', kerja: 'Wiraswasta', status: 'Lulus', tahunLulus: currentYear, tujuan: 'MTsN 1 Cirebon', jenjang: 'MTsN', ijazah: 'Belum', tglIjazah: '', pengambil: '' },
      { id: 'demo-k6-3', nama: 'Naila Safira Azzahra', nis: '2020603', nisn: '0113330003', alamat: 'Kec. Talun, Kab. Cirebon', ortu: 'Bapak Fauzan Aziz', kerja: 'Karyawan Swasta', status: 'Aktif', tahunLulus: '', tujuan: 'SMPIT Al-Irsyad Cirebon', jenjang: 'SMPIT', ijazah: 'Belum', tglIjazah: '', pengambil: '' },
    ];
    for (const s of demoK6) {
      await put('kelas6Santri', s.id, {
        nama: s.nama,
        nis: s.nis,
        angkatan: currentYear,
        statusLulus: s.status,
        tahunLulus: s.tahunLulus,
        sekolahTujuan: s.tujuan,
        jenjangTujuan: s.jenjang,
        tahunMelanjutkan: s.tujuan ? currentYear : '',
        ijazahStatus: s.ijazah,
        ijazahTanggal: s.tglIjazah,
        ijazahPengambil: s.pengambil,
        ijazahKeterangan: s.ijazah === 'Sudah' ? 'Cap tiga jari selesai' : '',
        ownerId: uid,
        createdAt: nowTs,
        updatedAt: nowTs,
      });
      await put('kelas6SantriPii', s.id, {
        santriId: s.id,
        angkatan: currentYear,
        nisn: s.nisn,
        alamat: s.alamat,
        namaOrangTua: s.ortu,
        pekerjaanOrangTua: s.kerja,
        ownerId: uid,
        createdAt: nowTs,
        updatedAt: nowTs,
      });
      await put('kelas6NilaiUs', `demo_us_${s.id}_mtk`, { santriId: s.id, santriNis: s.nis, santriNama: s.nama, angkatan: currentYear, mapelNama: 'Matematika', nilai: s.id === 'demo-k6-1' ? 92 : s.id === 'demo-k6-2' ? 84 : 88, ownerId: uid, createdAt: nowTs, updatedAt: nowTs });
      await put('kelas6NilaiUs', `demo_us_${s.id}_ind`, { santriId: s.id, santriNis: s.nis, santriNama: s.nama, angkatan: currentYear, mapelNama: 'Bahasa Indonesia', nilai: s.id === 'demo-k6-1' ? 94 : s.id === 'demo-k6-2' ? 86 : 90, ownerId: uid, createdAt: nowTs, updatedAt: nowTs });
      await put('kelas6NilaiTka', `demo_tka_${s.id}_lit`, { santriId: s.id, santriNis: s.nis, santriNama: s.nama, angkatan: currentYear, mapelNama: 'Literasi Membaca', nilai: s.id === 'demo-k6-1' ? 91 : s.id === 'demo-k6-2' ? 83 : 89, ownerId: uid, createdAt: nowTs, updatedAt: nowTs });
      await put('kelas6NilaiTka', `demo_tka_${s.id}_num`, { santriId: s.id, santriNis: s.nis, santriNama: s.nama, angkatan: currentYear, mapelNama: 'Numerasi', nilai: s.id === 'demo-k6-1' ? 88 : s.id === 'demo-k6-2' ? 82 : 85, ownerId: uid, createdAt: nowTs, updatedAt: nowTs });
    }

    // 9. Pengumuman & Catatan Monitoring
    await put('announcements', 'demo-ann-1', {
      judul: 'Persiapan Ujian Sekolah & Evaluasi Tahfidz Kelas 6',
      isi: 'Seluruh dewan guru dimohon melengkapi jurnal mengajar, absensi santri, serta perangkat ajar semester berjalan sebelum evaluasi kurikulum bulanan.',
      tanggal: isoDate(today),
      kategori: 'Kurikulum',
      aktif: true,
      authorId: uid,
      authorName: safeAdmin,
      createdAt: nowTs,
      updatedAt: nowTs,
    });
    await put('monitoringNotes', 'demo-note-1', {
      judul: 'Apresiasi Ketertiban Jurnal Mengajar',
      isi: 'Alhamdulillah pengisian jurnal mengajar pekan ini meningkat. Mohon pertahankan ketepatan pencatatan absensi santri setiap sesi pelajaran.',
      sasaran: 'Seluruh Dewan Guru',
      authorId: uid,
      authorName: safeAdmin,
      authorRole: 'admin',
      createdAt: nowTs,
      updatedAt: nowTs,
    });

    await put('appMeta', 'demoSeedStatus', {
      seeded: true,
      seededBy: uid,
      updatedAt: nowTs,
    });

    if (ops > 0) {
      await batch.commit();
    }

    await syncPublicStats();
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'appMeta/demoSeedStatus');
  }
}
