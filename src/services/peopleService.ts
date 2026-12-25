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
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { sha256Hex } from '../lib/imageUtils';
import {
  MAX_LEN,
  type AbsensiSantri,
  type ActivityAction,
  type ActivityEntityType,
  type ActivityLog,
  type BebanMengajarSettings,
  type CatatanPerkembangan,
  type Guru,
  type GuruEmailInvite,
  type GuruPii,
  type NilaiSantri,
  type PengumpulanTugas,
  type RiwayatPelatihan,
  type Santri,
  type SantriHistoryJenis,
  type SantriKelasHistory,
  type SantriPii,
  type StudentStatus,
  type TugasSantri,
  type UserProfile,
  type UserRole,
  type UserStatus,
} from '../types';
import { syncPublicStats } from './firestoreService';

export const DEFAULT_BEBAN_MENGAJAR: BebanMengajarSettings = {
  minJam: 24,
  maxJam: 40,
};

export const TRASH_RETENTION_DAYS = 30;

function clampStr(val: string | undefined, max: number): string {
  return (val ?? '').trim().slice(0, max);
}

function clampNum(
  val: number | string,
  min: number,
  max: number,
  fallback: number,
): number {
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

export interface ActorInfo {
  uid: string;
  name: string;
  role: UserRole;
}

function cleanStrList(arr: string[] | undefined, maxItems = 30, maxLen = 128): string[] {
  if (!Array.isArray(arr)) return [];
  return Array.from(
    new Set(arr.map((s) => clampStr(String(s), maxLen)).filter(Boolean)),
  ).slice(0, maxItems);
}

function cleanPelatihan(arr: RiwayatPelatihan[] | undefined): RiwayatPelatihan[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((item) => item && (item.nama || item.penyelenggara || item.tahun))
    .slice(0, 30)
    .map((item) => ({
      nama: clampStr(item.nama, 120),
      penyelenggara: clampStr(item.penyelenggara, 120),
      tahun: clampStr(item.tahun, 10),
    }));
}

export function isSoftDeleted(item: { deletedAt?: Timestamp | null }): boolean {
  return Boolean(item.deletedAt);
}

export function daysRemainingInTrash(deletedAt?: Timestamp | null): number {
  if (!deletedAt) return TRASH_RETENTION_DAYS;
  try {
    const ms =
      typeof deletedAt.toMillis === 'function'
        ? deletedAt.toMillis()
        : (deletedAt as unknown as { seconds: number }).seconds * 1000;
    const elapsedDays = (Date.now() - ms) / (1000 * 60 * 60 * 24);
    return Math.max(0, Math.ceil(TRASH_RETENTION_DAYS - elapsedDays));
  } catch {
    return TRASH_RETENTION_DAYS;
  }
}

export function formatTimestampId(ts?: Timestamp | null): string {
  if (!ts) return '-';
  try {
    const d = typeof ts.toDate === 'function' ? ts.toDate() : new Date((ts as unknown as { seconds: number }).seconds * 1000);
    return d.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '-';
  }
}

// ------------------------------------------------------------------
// Activity Audit Log
// ------------------------------------------------------------------
export async function logActivity(params: {
  entityType: ActivityEntityType;
  entityId: string;
  entityName: string;
  action: ActivityAction;
  summary: string;
  actor: ActorInfo;
}): Promise<void> {
  try {
    await addDoc(collection(db, 'activityLogs'), {
      entityType: params.entityType,
      entityId: clampStr(params.entityId, 128) || 'batch',
      entityName: clampStr(params.entityName, 150) || '-',
      action: params.action,
      summary: clampStr(params.summary, MAX_LEN.logSummary),
      actorUid: params.actor.uid,
      actorName: clampStr(params.actor.name, MAX_LEN.displayName) || 'Pengguna',
      actorRole: params.actor.role,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    // Audit logging must not block critical actions if offline briefly, but log warning
    console.warn('Gagal mencatat log aktivitas:', err);
  }
}

export async function fetchActivityLogs(maxItems = 200): Promise<ActivityLog[]> {
  try {
    const q = query(
      collection(db, 'activityLogs'),
      orderBy('createdAt', 'desc'),
      limit(maxItems),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ActivityLog, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'activityLogs');
  }
}

// ------------------------------------------------------------------
// Beban Mengajar Settings (min / max JP per minggu)
// ------------------------------------------------------------------
export async function fetchBebanMengajarSettings(): Promise<BebanMengajarSettings> {
  try {
    const snap = await getDoc(doc(db, 'appSettings', 'bebanMengajar'));
    if (!snap.exists()) return { ...DEFAULT_BEBAN_MENGAJAR };
    const d = snap.data() as Partial<BebanMengajarSettings>;
    return {
      minJam: typeof d.minJam === 'number' ? d.minJam : 24,
      maxJam: typeof d.maxJam === 'number' ? d.maxJam : 40,
      updatedBy: d.updatedBy,
      updatedAt: d.updatedAt,
    };
  } catch {
    return { ...DEFAULT_BEBAN_MENGAJAR };
  }
}

export async function saveBebanMengajarSettings(
  minJam: number,
  maxJam: number,
  actor: ActorInfo,
): Promise<void> {
  const uid = currentUid();
  const safeMin = clampNum(minJam, 0, 60, 24);
  const safeMax = Math.max(safeMin, clampNum(maxJam, 1, 80, 40));
  try {
    await setDoc(doc(db, 'appSettings', 'bebanMengajar'), {
      minJam: safeMin,
      maxJam: safeMax,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
    await logActivity({
      entityType: 'pengaturan',
      entityId: 'bebanMengajar',
      entityName: 'Batas Beban Mengajar',
      action: 'update',
      summary: `Mengubah batas jam mengajar menjadi ${safeMin}–${safeMax} JP/minggu.`,
      actor,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'appSettings/bebanMengajar');
  }
}

// ------------------------------------------------------------------
// Role-Scoped Santri Fetching (Guru only reads assignedKelasIds!)
// ------------------------------------------------------------------
export interface SantriQueryScope {
  isLeaderOrAdmin: boolean;
  assignedKelasIds?: string[];
  includePii?: boolean;
  includeDeleted?: boolean;
}

export const SANTRI_PII_FIELDS: Array<keyof SantriPii> = [
  'nisn',
  'nik',
  'namaPanggilan',
  'tempatLahir',
  'tanggalLahir',
  'agama',
  'anakKe',
  'jumlahSaudara',
  'alamat',
  'rtRw',
  'desa',
  'kecamatan',
  'kabupaten',
  'provinsi',
  'kodePos',
  'namaAyah',
  'pekerjaanAyah',
  'namaIbu',
  'pekerjaanIbu',
  'namaWali',
  'pekerjaanWali',
  'noHpWali',
  'penghasilan',
  'asalSekolah',
  'tanggalDiterima',
  'golonganDarah',
  'riwayatPenyakit',
  'catatanKhusus',
];

export async function fetchSantriScoped(scope: SantriQueryScope): Promise<Santri[]> {
  try {
    let base: Santri[] = [];
    if (scope.isLeaderOrAdmin) {
      const snap = await getDocs(query(collection(db, 'santri'), limit(1000)));
      base = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Santri, 'id'>),
      }));
    } else {
      const kelasIds = cleanStrList(scope.assignedKelasIds, 30, 128);
      if (kelasIds.length === 0) {
        return [];
      }
      // Chunk into groups of 10 (safe across all Firestore query limits)
      const chunks: string[][] = [];
      for (let i = 0; i < kelasIds.length; i += 10) {
        chunks.push(kelasIds.slice(i, i + 10));
      }
      const results = await Promise.all(
        chunks.map((chunk) =>
          getDocs(query(collection(db, 'santri'), where('kelasId', 'in', chunk), limit(500))),
        ),
      );
      const seen = new Set<string>();
      results.forEach((snap) => {
        snap.docs.forEach((d) => {
          if (!seen.has(d.id)) {
            seen.add(d.id);
            base.push({ id: d.id, ...(d.data() as Omit<Santri, 'id'>) });
          }
        });
      });
    }

    if (!scope.includeDeleted) {
      base = base.filter((s) => !isSoftDeleted(s));
    }

    base.sort((a, b) => a.nama.localeCompare(b.nama, 'id'));

    if (!scope.includePii || !scope.isLeaderOrAdmin) {
      return base;
    }

    const piiSnap = await getDocs(query(collection(db, 'santriPii'), limit(1000)));
    const piiMap = new Map<string, SantriPii>();
    piiSnap.docs.forEach((d) => {
      const data = d.data() as Omit<SantriPii, 'id'>;
      piiMap.set(data.santriId || d.id, { id: d.id, ...data });
    });

    return base.map((s) => {
      const pii = piiMap.get(s.id);
      if (!pii) return s;
      const merged: Santri = { ...s };
      SANTRI_PII_FIELDS.forEach((field) => {
        if (field === 'id' || field === 'santriId' || field === 'ownerId' || field === 'createdAt' || field === 'updatedAt') {
          return;
        }
        const val = pii[field];
        if (typeof val === 'string') {
          (merged as unknown as Record<string, string>)[field] = val;
        }
      });
      return merged;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'santri');
  }
}

function buildSantriCleanPublic(
  data: Partial<Santri>,
): Record<string, unknown> {
  return {
    nis: clampStr(data.nis, MAX_LEN.nis),
    nama: clampStr(data.nama, MAX_LEN.santriNama),
    jenisKelamin: data.jenisKelamin === 'P' ? 'P' : 'L',
    kelasId: clampStr(data.kelasId, 128),
    kelasNama: clampStr(data.kelasNama, MAX_LEN.kelasNama),
    tingkat: clampNum(data.tingkat ?? 1, 1, 6, 1),
    tahunMasuk: clampStr(data.tahunMasuk, MAX_LEN.tahun),
    foto: clampStr(data.foto, MAX_LEN.fotoDataUrl),
    targetHafalan: clampStr(data.targetHafalan, MAX_LEN.targetHafalan),
    status: (['aktif', 'lulus', 'pindah', 'keluar'].includes(data.status || '')
      ? data.status
      : 'aktif') as StudentStatus,
    isDraft: Boolean(data.isDraft),
  };
}

function buildSantriCleanPii(data: Partial<Santri>): Record<string, unknown> {
  return {
    nisn: clampStr(data.nisn, MAX_LEN.nisn),
    nik: clampStr(data.nik, MAX_LEN.nik),
    namaPanggilan: clampStr(data.namaPanggilan, MAX_LEN.namaPanggilan),
    tempatLahir: clampStr(data.tempatLahir, MAX_LEN.tempatLahir),
    tanggalLahir: clampStr(data.tanggalLahir, MAX_LEN.tanggal),
    agama: clampStr(data.agama || 'Islam', MAX_LEN.agama),
    anakKe: clampStr(data.anakKe, MAX_LEN.anakKe),
    jumlahSaudara: clampStr(data.jumlahSaudara, MAX_LEN.jumlahSaudara),
    alamat: clampStr(data.alamat, MAX_LEN.alamat),
    rtRw: clampStr(data.rtRw, MAX_LEN.rtRw),
    desa: clampStr(data.desa, MAX_LEN.wilayah),
    kecamatan: clampStr(data.kecamatan, MAX_LEN.wilayah),
    kabupaten: clampStr(data.kabupaten, MAX_LEN.wilayah),
    provinsi: clampStr(data.provinsi, MAX_LEN.wilayah),
    kodePos: clampStr(data.kodePos, MAX_LEN.kodePos),
    namaAyah: clampStr(data.namaAyah, MAX_LEN.namaWali),
    pekerjaanAyah: clampStr(data.pekerjaanAyah, MAX_LEN.pekerjaan),
    namaIbu: clampStr(data.namaIbu, MAX_LEN.namaWali),
    pekerjaanIbu: clampStr(data.pekerjaanIbu, MAX_LEN.pekerjaan),
    namaWali: clampStr(data.namaWali, MAX_LEN.namaWali),
    pekerjaanWali: clampStr(data.pekerjaanWali, MAX_LEN.pekerjaan),
    noHpWali: clampStr(data.noHpWali, MAX_LEN.noHp),
    penghasilan: clampStr(data.penghasilan, MAX_LEN.penghasilan),
    asalSekolah: clampStr(data.asalSekolah, MAX_LEN.asalSekolah),
    tanggalDiterima: clampStr(data.tanggalDiterima, MAX_LEN.tanggal),
    golonganDarah: clampStr(data.golonganDarah, MAX_LEN.golonganDarah),
    riwayatPenyakit: clampStr(data.riwayatPenyakit, MAX_LEN.riwayatPenyakit),
    catatanKhusus: clampStr(data.catatanKhusus, MAX_LEN.catatanKhusus),
  };
}

/**
 * Automatically syncs a graduated Class 6 santri into Data Kelas 6 (kelas6Santri + kelas6SantriPii).
 */
async function syncKelas6Lulusan(params: {
  santriId: string;
  nama: string;
  nis: string;
  tahunLulus: string;
  sekolahTujuan?: string;
  pii?: Partial<Santri>;
  uid: string;
}): Promise<void> {
  const ref = doc(db, 'kelas6Santri', params.santriId);
  const piiRef = doc(db, 'kelas6SantriPii', params.santriId);
  const now = serverTimestamp();
  const angkatan = params.tahunLulus || String(new Date().getFullYear());

  const existing = await getDoc(ref);
  if (existing.exists()) {
    await updateDoc(ref, {
      nama: clampStr(params.nama, MAX_LEN.santriNama),
      nis: clampStr(params.nis, MAX_LEN.nis),
      statusLulus: 'Lulus',
      tahunLulus: clampStr(angkatan, MAX_LEN.k6Tahun),
      ...(params.sekolahTujuan
        ? { sekolahTujuan: clampStr(params.sekolahTujuan, MAX_LEN.k6SekolahTujuan) }
        : {}),
      updatedAt: now,
    });
  } else {
    await setDoc(ref, {
      nama: clampStr(params.nama, MAX_LEN.santriNama),
      nis: clampStr(params.nis, MAX_LEN.nis),
      angkatan: clampStr(angkatan, MAX_LEN.k6Angkatan),
      statusLulus: 'Lulus',
      tahunLulus: clampStr(angkatan, MAX_LEN.k6Tahun),
      sekolahTujuan: clampStr(params.sekolahTujuan, MAX_LEN.k6SekolahTujuan),
      jenjangTujuan: '',
      tahunMelanjutkan: params.sekolahTujuan ? clampStr(angkatan, MAX_LEN.k6Tahun) : '',
      ijazahStatus: 'Belum',
      ijazahTanggal: '',
      ijazahPengambil: '',
      ijazahKeterangan: 'Otomatis dari Data Santri (Lulus Kelas 6)',
      ownerId: params.uid,
      createdAt: now,
      updatedAt: now,
    });
  }

  const piiData = {
    angkatan: clampStr(angkatan, MAX_LEN.k6Angkatan),
    nisn: clampStr(params.pii?.nisn, MAX_LEN.nisn),
    alamat: clampStr(params.pii?.alamat, MAX_LEN.alamat),
    namaOrangTua: clampStr(
      params.pii?.namaAyah || params.pii?.namaWali || params.pii?.namaIbu,
      MAX_LEN.namaWali,
    ),
    pekerjaanOrangTua: clampStr(
      params.pii?.pekerjaanAyah || params.pii?.pekerjaanWali || params.pii?.pekerjaanIbu,
      MAX_LEN.k6Pekerjaan,
    ),
  };
  const existingPii = await getDoc(piiRef);
  if (existingPii.exists()) {
    await updateDoc(piiRef, { ...piiData, updatedAt: now });
  } else {
    await setDoc(piiRef, {
      santriId: params.santriId,
      ...piiData,
      ownerId: params.uid,
      createdAt: now,
      updatedAt: now,
    });
  }
}

export async function addSantriKelasHistory(params: {
  santriId: string;
  tahunAjaran: string;
  kelasId?: string;
  kelasNama: string;
  jenis: SantriHistoryJenis;
  tanggal: string;
  alasan?: string;
  sekolahTujuan?: string;
}): Promise<void> {
  const uid = currentUid();
  await addDoc(collection(db, 'santriKelasHistory'), {
    santriId: clampStr(params.santriId, 128),
    tahunAjaran: clampStr(params.tahunAjaran || `${new Date().getFullYear()}`, 30),
    kelasId: clampStr(params.kelasId, 128),
    kelasNama: clampStr(params.kelasNama || '-', MAX_LEN.kelasNama),
    jenis: params.jenis,
    tanggal: clampStr(params.tanggal || new Date().toISOString().slice(0, 10), 20),
    alasan: clampStr(params.alasan, MAX_LEN.alasan),
    sekolahTujuan: clampStr(params.sekolahTujuan, MAX_LEN.sekolahTujuan),
    ownerId: uid,
    createdAt: serverTimestamp(),
  });
}

export async function fetchSantriKelasHistory(
  santriId: string,
): Promise<SantriKelasHistory[]> {
  try {
    const q = query(
      collection(db, 'santriKelasHistory'),
      where('santriId', '==', santriId),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<SantriKelasHistory, 'id'>) }))
      .sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || ''));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'santriKelasHistory');
  }
}

export async function saveSantriFull(
  data: Partial<Santri>,
  actor: ActorInfo,
  options?: { id?: string; tahunAjaranAktif?: string },
): Promise<string> {
  const uid = currentUid();
  const id = options?.id;
  const path = id ? `santri/${id}` : 'santri';

  try {
    const cleanPublic = buildSantriCleanPublic(data);
    const cleanPii = buildSantriCleanPii(data);
    const targetRef = id ? doc(db, 'santri', id) : doc(collection(db, 'santri'));
    const piiRef = doc(db, 'santriPii', targetRef.id);
    const now = serverTimestamp();

    const batch = writeBatch(db);
    if (id) {
      batch.update(targetRef, {
        ...cleanPublic,
        // Clear any legacy inline PII fields
        nisn: deleteField(),
        tempatLahir: deleteField(),
        tanggalLahir: deleteField(),
        namaWali: deleteField(),
        noHpWali: deleteField(),
        alamat: deleteField(),
        updatedAt: now,
      });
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
        deletedAt: null,
        deletedBy: '',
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

    if (!id) {
      await addSantriKelasHistory({
        santriId: targetRef.id,
        tahunAjaran:
          options?.tahunAjaranAktif || data.tahunMasuk || String(new Date().getFullYear()),
        kelasId: data.kelasId,
        kelasNama: data.kelasNama || `Kelas ${data.tingkat || 1}`,
        jenis: 'masuk',
        tanggal: data.tanggalDiterima || new Date().toISOString().slice(0, 10),
        alasan: data.isDraft ? 'Disimpan sebagai draf awal' : 'Pendaftaran santri baru',
      });
    }

    if (
      cleanPublic.status === 'lulus' &&
      (Number(cleanPublic.tingkat) === 6 ||
        String(cleanPublic.kelasNama || '').includes('6'))
    ) {
      await syncKelas6Lulusan({
        santriId: targetRef.id,
        nama: String(cleanPublic.nama),
        nis: String(cleanPublic.nis),
        tahunLulus: String(new Date().getFullYear()),
        pii: data,
        uid,
      });
    }

    await logActivity({
      entityType: 'santri',
      entityId: targetRef.id,
      entityName: String(cleanPublic.nama),
      action: id ? 'update' : 'create',
      summary: id
        ? `Memperbarui biodata santri ${cleanPublic.nama} (NIS: ${cleanPublic.nis})${data.isDraft ? ' [Draf]' : ''}.`
        : `Menambahkan santri baru ${cleanPublic.nama} (NIS: ${cleanPublic.nis})${data.isDraft ? ' [Draf]' : ''}.`,
      actor,
    });

    await syncPublicStats();
    return targetRef.id;
  } catch (error) {
    handleFirestoreError(error, id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function changeSantriStatus(params: {
  santri: Santri;
  newStatus: StudentStatus;
  tanggal: string;
  alasan: string;
  sekolahTujuan?: string;
  tahunAjaranAktif?: string;
  actor: ActorInfo;
}): Promise<void> {
  const uid = currentUid();
  try {
    await updateDoc(doc(db, 'santri', params.santri.id), {
      status: params.newStatus,
      updatedAt: serverTimestamp(),
    });

    const jenis: SantriHistoryJenis =
      params.newStatus === 'pindah'
        ? 'mutasi'
        : params.newStatus === 'keluar'
          ? 'keluar'
          : params.newStatus === 'lulus'
            ? 'lulus'
            : 'naik_kelas';

    await addSantriKelasHistory({
      santriId: params.santri.id,
      tahunAjaran: params.tahunAjaranAktif || String(new Date().getFullYear()),
      kelasId: params.santri.kelasId,
      kelasNama: params.santri.kelasNama || `Kelas ${params.santri.tingkat}`,
      jenis,
      tanggal: params.tanggal,
      alasan: params.alasan,
      sekolahTujuan: params.sekolahTujuan,
    });

    const isClass6 =
      params.santri.tingkat === 6 ||
      (params.santri.kelasNama || '').includes('6');

    if (params.newStatus === 'lulus' && isClass6) {
      await syncKelas6Lulusan({
        santriId: params.santri.id,
        nama: params.santri.nama,
        nis: params.santri.nis,
        tahunLulus: (params.tanggal || '').slice(0, 4) || String(new Date().getFullYear()),
        sekolahTujuan: params.sekolahTujuan,
        pii: params.santri,
        uid,
      });
    }

    await logActivity({
      entityType: 'santri',
      entityId: params.santri.id,
      entityName: params.santri.nama,
      action: 'status_change',
      summary: `Mengubah status ${params.santri.nama} dari ${params.santri.status} ke ${params.newStatus}${params.sekolahTujuan ? ` (tujuan: ${params.sekolahTujuan})` : ''}.`,
      actor: params.actor,
    });

    await syncPublicStats();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `santri/${params.santri.id}`);
  }
}

export async function bulkMoveSantriKelas(params: {
  santriList: Santri[];
  targetKelasId: string;
  targetKelasNama: string;
  targetTingkat: number;
  tanggal: string;
  tahunAjaranAktif?: string;
  alasan?: string;
  actor: ActorInfo;
}): Promise<number> {
  if (params.santriList.length === 0) return 0;
  try {
    let batch = writeBatch(db);
    let ops = 0;
    const now = serverTimestamp();

    for (const s of params.santriList) {
      batch.update(doc(db, 'santri', s.id), {
        kelasId: params.targetKelasId,
        kelasNama: clampStr(params.targetKelasNama, MAX_LEN.kelasNama),
        tingkat: clampNum(params.targetTingkat, 1, 6, 1),
        updatedAt: now,
      });
      ops += 1;
      if (ops >= 350) {
        await batch.commit();
        batch = writeBatch(db);
        ops = 0;
      }
    }
    if (ops > 0) await batch.commit();

    await Promise.all(
      params.santriList.map((s) =>
        addSantriKelasHistory({
          santriId: s.id,
          tahunAjaran: params.tahunAjaranAktif || String(new Date().getFullYear()),
          kelasId: params.targetKelasId,
          kelasNama: params.targetKelasNama,
          jenis: params.targetTingkat > s.tingkat ? 'naik_kelas' : 'pindah_kelas',
          tanggal: params.tanggal,
          alasan:
            params.alasan ||
            `Pindah massal dari ${s.kelasNama || '-'} ke ${params.targetKelasNama}`,
        }),
      ),
    );

    await logActivity({
      entityType: 'santri',
      entityId: params.targetKelasId,
      entityName: params.targetKelasNama,
      action: 'bulk_move',
      summary: `Memindahkan ${params.santriList.length} santri ke ${params.targetKelasNama}.`,
      actor: params.actor,
    });

    return params.santriList.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'santri');
  }
}

export async function softDeleteSantri(santri: Santri, actor: ActorInfo): Promise<void> {
  try {
    await updateDoc(doc(db, 'santri', santri.id), {
      deletedAt: serverTimestamp(),
      deletedBy: actor.uid,
      updatedAt: serverTimestamp(),
    });
    await logActivity({
      entityType: 'santri',
      entityId: santri.id,
      entityName: santri.nama,
      action: 'delete',
      summary: `Memindahkan santri ${santri.nama} (NIS: ${santri.nis}) ke Tempat Sampah 30 hari.`,
      actor,
    });
    await syncPublicStats();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `santri/${santri.id}`);
  }
}

export async function restoreSantri(santri: Santri, actor: ActorInfo): Promise<void> {
  try {
    await updateDoc(doc(db, 'santri', santri.id), {
      deletedAt: null,
      deletedBy: '',
      updatedAt: serverTimestamp(),
    });
    await logActivity({
      entityType: 'santri',
      entityId: santri.id,
      entityName: santri.nama,
      action: 'restore',
      summary: `Memulihkan santri ${santri.nama} (NIS: ${santri.nis}) dari Tempat Sampah.`,
      actor,
    });
    await syncPublicStats();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `santri/${santri.id}`);
  }
}

export async function hardDeleteSantri(santri: Santri, actor: ActorInfo): Promise<void> {
  try {
    await deleteDoc(doc(db, 'santriPii', santri.id)).catch(() => undefined);
    await deleteDoc(doc(db, 'santri', santri.id));
    await logActivity({
      entityType: 'santri',
      entityId: santri.id,
      entityName: santri.nama,
      action: 'hard_delete',
      summary: `Menghapus permanen data santri ${santri.nama} (NIS: ${santri.nis}).`,
      actor,
    });
    await syncPublicStats();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `santri/${santri.id}`);
  }
}

export async function importSantriBatch(
  rows: Array<Partial<Santri>>,
  actor: ActorInfo,
  tahunAjaranAktif?: string,
): Promise<number> {
  const uid = currentUid();
  if (rows.length === 0) return 0;
  try {
    let batch = writeBatch(db);
    let ops = 0;
    let count = 0;
    const now = serverTimestamp();

    for (const r of rows) {
      const ref = doc(collection(db, 'santri'));
      const piiRef = doc(db, 'santriPii', ref.id);
      batch.set(ref, {
        ...buildSantriCleanPublic(r),
        deletedAt: null,
        deletedBy: '',
        ownerId: uid,
        createdAt: now,
        updatedAt: now,
      });
      batch.set(piiRef, {
        santriId: ref.id,
        ...buildSantriCleanPii(r),
        ownerId: uid,
        createdAt: now,
        updatedAt: now,
      });
      count += 1;
      ops += 2;
      if (ops >= 300) {
        await batch.commit();
        batch = writeBatch(db);
        ops = 0;
      }
    }
    if (ops > 0) await batch.commit();

    await logActivity({
      entityType: 'santri',
      entityId: 'import-excel',
      entityName: 'Import Excel Santri',
      action: 'import',
      summary: `Mengimpor ${count} data santri dari Excel (TA ${tahunAjaranAktif || '-'}).`,
      actor,
    });

    await syncPublicStats();
    return count;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'santri');
  }
}

export async function updateSantriPhoto(
  santriId: string,
  santriNama: string,
  fotoDataUrl: string,
  actor: ActorInfo,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'santri', santriId), {
      foto: clampStr(fotoDataUrl, MAX_LEN.fotoDataUrl),
      updatedAt: serverTimestamp(),
    });
    await logActivity({
      entityType: 'santri',
      entityId: santriId,
      entityName: santriNama,
      action: 'photo_upload',
      summary: `Mengunggah foto profil santri ${santriNama}.`,
      actor,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `santri/${santriId}`);
  }
}

// Fetch live cross-module records for Santri Detail Profile
export async function fetchSantriDetailModules(santriId: string): Promise<{
  nilai: NilaiSantri[];
  absensi: AbsensiSantri[];
  pengumpulan: PengumpulanTugas[];
  tugas: TugasSantri[];
  perkembangan: CatatanPerkembangan[];
  riwayatKelas: SantriKelasHistory[];
}> {
  const [nilaiSnap, absSnap, kumpulSnap, tugasSnap, perkSnap, histSnap] =
    await Promise.all([
      getDocs(query(collection(db, 'nilaiSantri'), where('santriId', '==', santriId), limit(200))).catch(() => null),
      getDocs(query(collection(db, 'absensiSantri'), where('santriId', '==', santriId), limit(500))).catch(() => null),
      getDocs(query(collection(db, 'pengumpulanTugas'), where('santriId', '==', santriId), limit(200))).catch(() => null),
      getDocs(query(collection(db, 'tugasSantri'), limit(200))).catch(() => null),
      getDocs(query(collection(db, 'catatanPerkembangan'), where('santriId', '==', santriId), limit(200))).catch(() => null),
      getDocs(query(collection(db, 'santriKelasHistory'), where('santriId', '==', santriId), limit(100))).catch(() => null),
    ]);

  return {
    nilai: nilaiSnap
      ? nilaiSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NilaiSantri, 'id'>) }))
      : [],
    absensi: absSnap
      ? absSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AbsensiSantri, 'id'>) }))
      : [],
    pengumpulan: kumpulSnap
      ? kumpulSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PengumpulanTugas, 'id'>) }))
      : [],
    tugas: tugasSnap
      ? tugasSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TugasSantri, 'id'>) }))
      : [],
    perkembangan: perkSnap
      ? perkSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CatatanPerkembangan, 'id'>) }))
      : [],
    riwayatKelas: histSnap
      ? histSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<SantriKelasHistory, 'id'>) }))
          .sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || ''))
      : [],
  };
}

// ------------------------------------------------------------------
// Guru Directory & Isolated /guruPii/{id} + /guruEmailInvites/{hash}
// ------------------------------------------------------------------
export const GURU_PII_FIELDS: Array<keyof GuruPii> = [
  'nik',
  'nip',
  'nuptk',
  'email',
  'noHp',
  'tempatLahir',
  'tanggalLahir',
  'agama',
  'alamat',
  'statusKepegawaian',
  'tmt',
  'golongan',
  'statusSertifikasi',
  'noSertifikat',
  'pendidikanTerakhir',
  'jurusan',
  'perguruanTinggi',
  'tahunLulus',
  'catatan',
];

export async function fetchGuruScoped(options: {
  isLeaderOrAdmin: boolean;
  includePii?: boolean;
  includeDeleted?: boolean;
  ownGuruId?: string;
}): Promise<Guru[]> {
  try {
    const snap = await getDocs(query(collection(db, 'guru'), limit(300)));
    let list: Guru[] = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Guru, 'id'>),
    }));

    if (!options.includeDeleted) {
      list = list.filter((g) => !isSoftDeleted(g));
    }
    list.sort((a, b) => a.nama.localeCompare(b.nama, 'id'));

    if (!options.includePii) return list;

    if (options.isLeaderOrAdmin) {
      const piiSnap = await getDocs(query(collection(db, 'guruPii'), limit(300)));
      const piiMap = new Map<string, GuruPii>();
      piiSnap.docs.forEach((d) => {
        const data = d.data() as Omit<GuruPii, 'id'>;
        piiMap.set(data.guruId || d.id, { id: d.id, ...data });
      });
      return list.map((g) => mergeGuruPii(g, piiMap.get(g.id)));
    }

    if (options.ownGuruId) {
      const piiDoc = await getDoc(doc(db, 'guruPii', options.ownGuruId));
      if (piiDoc.exists()) {
        const pii = { id: piiDoc.id, ...(piiDoc.data() as Omit<GuruPii, 'id'>) };
        return list.map((g) => (g.id === options.ownGuruId ? mergeGuruPii(g, pii) : g));
      }
    }

    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'guru');
  }
}

function mergeGuruPii(g: Guru, pii?: GuruPii): Guru {
  if (!pii) return g;
  return {
    ...g,
    nik: pii.nik ?? g.nik,
    nip: pii.nip ?? g.nip,
    nuptk: pii.nuptk ?? g.nuptk,
    email: pii.email ?? g.email,
    noHp: pii.noHp ?? g.noHp,
    tempatLahir: pii.tempatLahir ?? g.tempatLahir,
    tanggalLahir: pii.tanggalLahir ?? g.tanggalLahir,
    agama: pii.agama ?? g.agama,
    alamat: pii.alamat ?? g.alamat,
    statusKepegawaian: pii.statusKepegawaian ?? g.statusKepegawaian,
    tmt: pii.tmt ?? g.tmt,
    golongan: pii.golongan ?? g.golongan,
    statusSertifikasi: pii.statusSertifikasi ?? g.statusSertifikasi,
    noSertifikat: pii.noSertifikat ?? g.noSertifikat,
    pendidikanTerakhir: pii.pendidikanTerakhir ?? g.pendidikanTerakhir,
    jurusan: pii.jurusan ?? g.jurusan,
    perguruanTinggi: pii.perguruanTinggi ?? g.perguruanTinggi,
    tahunLulus: pii.tahunLulus ?? g.tahunLulus,
    riwayatPelatihan: pii.riwayatPelatihan ?? g.riwayatPelatihan,
    catatan: pii.catatan ?? g.catatan,
  };
}

export async function fetchOwnGuruProfile(guruId: string): Promise<Guru | null> {
  try {
    const [gSnap, pSnap] = await Promise.all([
      getDoc(doc(db, 'guru', guruId)),
      getDoc(doc(db, 'guruPii', guruId)),
    ]);
    if (!gSnap.exists()) return null;
    const base: Guru = { id: gSnap.id, ...(gSnap.data() as Omit<Guru, 'id'>) };
    const pii = pSnap.exists()
      ? ({ id: pSnap.id, ...(pSnap.data() as Omit<GuruPii, 'id'>) } as GuruPii)
      : undefined;
    return mergeGuruPii(base, pii);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `guru/${guruId}`);
  }
}

export function hasLegacyGuruPii(list: Guru[]): boolean {
  return list.some((g) => {
    const rec = g as unknown as Record<string, unknown>;
    return (
      (typeof rec.nip === 'string' && rec.nip.length > 0) ||
      (typeof rec.email === 'string' && rec.email.length > 0) ||
      (typeof rec.noHp === 'string' && rec.noHp.length > 0)
    );
  });
}

export async function migrateLegacyGuruPii(actor: ActorInfo): Promise<number> {
  const uid = currentUid();
  try {
    const [guruSnap, piiSnap] = await Promise.all([
      getDocs(query(collection(db, 'guru'), limit(300))),
      getDocs(query(collection(db, 'guruPii'), limit(300))),
    ]);
    const existingPii = new Set(piiSnap.docs.map((d) => d.id));
    let migrated = 0;
    const now = serverTimestamp();

    for (const d of guruSnap.docs) {
      const data = d.data() as Record<string, unknown>;
      const hasLegacy = 'nip' in data || 'email' in data || 'noHp' in data;
      if (!hasLegacy) continue;

      const email = clampStr(typeof data.email === 'string' ? data.email : '', MAX_LEN.email).toLowerCase();
      const piiPayload = {
        userUid: clampStr(typeof data.userUid === 'string' ? data.userUid : '', 128),
        nip: clampStr(typeof data.nip === 'string' ? data.nip : '', MAX_LEN.nip),
        email,
        noHp: clampStr(typeof data.noHp === 'string' ? data.noHp : '', MAX_LEN.noHp),
      };

      const piiRef = doc(db, 'guruPii', d.id);
      if (existingPii.has(d.id)) {
        await updateDoc(piiRef, { ...piiPayload, updatedAt: now });
      } else {
        await setDoc(piiRef, {
          guruId: d.id,
          ...piiPayload,
          ownerId: uid,
          createdAt: now,
          updatedAt: now,
        });
      }

      if (email) {
        const hash = await sha256Hex(email);
        const kelasIds = cleanStrList(data.kelasDiampuIds as string[] | undefined, 30, 128);
        await setDoc(doc(db, 'guruEmailInvites', hash), {
          guruId: d.id,
          email,
          assignedKelasIds: kelasIds,
          active: data.status !== 'nonaktif',
          ownerId: uid,
          createdAt: now,
          updatedAt: now,
        });
      }

      await updateDoc(doc(db, 'guru', d.id), {
        nip: deleteField(),
        email: deleteField(),
        noHp: deleteField(),
        updatedAt: now,
      });

      migrated += 1;
    }

    if (migrated > 0) {
      await logActivity({
        entityType: 'guru',
        entityId: 'migrasi-pii',
        entityName: 'Migrasi Data Pribadi Guru',
        action: 'update',
        summary: `Memisahkan data pribadi ${migrated} guru ke koleksi aman guruPii dan membuat indeks login otomatis.`,
        actor,
      });
    }
    return migrated;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'guruPii');
  }
}

async function syncGuruEmailInvite(params: {
  guruId: string;
  email: string;
  previousEmail?: string;
  assignedKelasIds: string[];
  active: boolean;
  uid: string;
}): Promise<void> {
  const newEmail = params.email.trim().toLowerCase();
  const prevEmail = (params.previousEmail || '').trim().toLowerCase();

  if (prevEmail && prevEmail !== newEmail) {
    const prevHash = await sha256Hex(prevEmail);
    await deleteDoc(doc(db, 'guruEmailInvites', prevHash)).catch(() => undefined);
  }

  if (!newEmail) return;
  const hash = await sha256Hex(newEmail);
  const inviteRef = doc(db, 'guruEmailInvites', hash);
  const existing = await getDoc(inviteRef);
  const payload = {
    guruId: params.guruId,
    email: newEmail,
    assignedKelasIds: cleanStrList(params.assignedKelasIds, 30, 128),
    active: params.active,
    updatedAt: serverTimestamp(),
  };
  if (existing.exists()) {
    await updateDoc(inviteRef, payload);
  } else {
    await setDoc(inviteRef, {
      ...payload,
      ownerId: params.uid,
      createdAt: serverTimestamp(),
    });
  }
}

export async function saveGuruFull(
  data: Partial<Guru>,
  actor: ActorInfo,
  options?: { id?: string; previousEmail?: string },
): Promise<string> {
  const uid = currentUid();
  const id = options?.id;
  const path = id ? `guru/${id}` : 'guru';

  try {
    const emailLower = clampStr(data.email, MAX_LEN.email).toLowerCase();
    const kelasIds = cleanStrList(data.kelasDiampuIds, 30, 128);
    // Automatically include waliKelasId inside assigned kelas so Wali Kelas sees their own class
    if (data.waliKelasId && !kelasIds.includes(data.waliKelasId)) {
      kelasIds.push(data.waliKelasId);
    }

    const cleanPublic = {
      nama: clampStr(data.nama, MAX_LEN.displayName),
      jenisKelamin: data.jenisKelamin === 'P' ? 'P' : 'L',
      jabatan: clampStr(data.jabatan, MAX_LEN.jabatan),
      mapelUtama: clampStr(data.mapelUtama || data.mapelDiampu?.[0] || '', MAX_LEN.mapelUtama),
      mapelDiampu: cleanStrList(data.mapelDiampu, 30, 100),
      kelasDiampuIds: kelasIds,
      kelasDiampuNames: cleanStrList(data.kelasDiampuNames, 30, 60),
      waliKelasId: clampStr(data.waliKelasId, 128),
      waliKelasNama: clampStr(data.waliKelasNama, 60),
      tugasTambahan: clampStr(data.tugasTambahan, MAX_LEN.tugasTambahan),
      foto: clampStr(data.foto, MAX_LEN.fotoDataUrl),
      status: data.status === 'nonaktif' ? 'nonaktif' : 'aktif',
      userUid: clampStr(data.userUid, 128),
    };

    const cleanPii = {
      userUid: clampStr(data.userUid, 128),
      nik: clampStr(data.nik, MAX_LEN.nik),
      nip: clampStr(data.nip, MAX_LEN.nip),
      nuptk: clampStr(data.nuptk, MAX_LEN.nuptk),
      email: emailLower,
      noHp: clampStr(data.noHp, MAX_LEN.noHp),
      tempatLahir: clampStr(data.tempatLahir, MAX_LEN.tempatLahir),
      tanggalLahir: clampStr(data.tanggalLahir, MAX_LEN.tanggal),
      agama: clampStr(data.agama || 'Islam', MAX_LEN.agama),
      alamat: clampStr(data.alamat, MAX_LEN.alamat),
      statusKepegawaian: data.statusKepegawaian || '',
      tmt: clampStr(data.tmt, MAX_LEN.tanggal),
      golongan: clampStr(data.golongan, MAX_LEN.golongan),
      statusSertifikasi: data.statusSertifikasi || '',
      noSertifikat: clampStr(data.noSertifikat, MAX_LEN.noSertifikat),
      pendidikanTerakhir: clampStr(data.pendidikanTerakhir, MAX_LEN.pendidikan),
      jurusan: clampStr(data.jurusan, MAX_LEN.jurusan),
      perguruanTinggi: clampStr(data.perguruanTinggi, MAX_LEN.perguruanTinggi),
      tahunLulus: clampStr(data.tahunLulus, MAX_LEN.tahun),
      riwayatPelatihan: cleanPelatihan(data.riwayatPelatihan),
      catatan: clampStr(data.catatan, 500),
    };

    const targetRef = id ? doc(db, 'guru', id) : doc(collection(db, 'guru'));
    const piiRef = doc(db, 'guruPii', targetRef.id);
    const now = serverTimestamp();

    if (id) {
      await updateDoc(targetRef, {
        ...cleanPublic,
        nip: deleteField(),
        email: deleteField(),
        noHp: deleteField(),
        updatedAt: now,
      });
      const existingPii = await getDoc(piiRef);
      if (existingPii.exists()) {
        await updateDoc(piiRef, { ...cleanPii, updatedAt: now });
      } else {
        await setDoc(piiRef, {
          guruId: targetRef.id,
          ...cleanPii,
          ownerId: uid,
          createdAt: now,
          updatedAt: now,
        });
      }
    } else {
      await setDoc(targetRef, {
        ...cleanPublic,
        deletedAt: null,
        deletedBy: '',
        ownerId: uid,
        createdAt: now,
        updatedAt: now,
      });
      await setDoc(piiRef, {
        guruId: targetRef.id,
        ...cleanPii,
        ownerId: uid,
        createdAt: now,
        updatedAt: now,
      });
    }

    // Keep auto-link email hash invite synced
    await syncGuruEmailInvite({
      guruId: targetRef.id,
      email: emailLower,
      previousEmail: options?.previousEmail,
      assignedKelasIds: kelasIds,
      active: cleanPublic.status === 'aktif',
      uid,
    });

    // If linked to an auth user, sync assignedKelasIds and active/disabled status immediately
    if (cleanPublic.userUid) {
      const userRef = doc(db, 'users', cleanPublic.userUid);
      const userSnap = await getDoc(userRef);
      if (userSnap.exists()) {
        const emailHash = emailLower ? await sha256Hex(emailLower) : '';
        await updateDoc(userRef, {
          guruId: targetRef.id,
          assignedKelasIds: kelasIds,
          ...(emailHash ? { guruInviteHash: emailHash } : {}),
          status: cleanPublic.status === 'aktif' ? 'active' : 'disabled',
          updatedAt: now,
        });
      }
    }

    await logActivity({
      entityType: 'guru',
      entityId: targetRef.id,
      entityName: cleanPublic.nama,
      action: id ? 'update' : 'create',
      summary: id
        ? `Memperbarui biodata guru ${cleanPublic.nama}.`
        : `Menambahkan guru baru ${cleanPublic.nama} (${cleanPublic.jabatan}).`,
      actor,
    });

    await syncPublicStats();
    return targetRef.id;
  } catch (error) {
    handleFirestoreError(error, id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function updateOwnGuruSelfProfile(
  guruId: string,
  guruNama: string,
  data: {
    foto?: string;
    tempatLahir?: string;
    tanggalLahir?: string;
    agama?: string;
    noHp?: string;
    alamat?: string;
    pendidikanTerakhir?: string;
    jurusan?: string;
    perguruanTinggi?: string;
    tahunLulus?: string;
    riwayatPelatihan?: RiwayatPelatihan[];
    catatan?: string;
  },
  actor: ActorInfo,
): Promise<void> {
  try {
    if (data.foto !== undefined) {
      await updateDoc(doc(db, 'guru', guruId), {
        foto: clampStr(data.foto, MAX_LEN.fotoDataUrl),
        updatedAt: serverTimestamp(),
      });
    }
    await updateDoc(doc(db, 'guruPii', guruId), {
      tempatLahir: clampStr(data.tempatLahir, MAX_LEN.tempatLahir),
      tanggalLahir: clampStr(data.tanggalLahir, MAX_LEN.tanggal),
      agama: clampStr(data.agama, MAX_LEN.agama),
      noHp: clampStr(data.noHp, MAX_LEN.noHp),
      alamat: clampStr(data.alamat, MAX_LEN.alamat),
      pendidikanTerakhir: clampStr(data.pendidikanTerakhir, MAX_LEN.pendidikan),
      jurusan: clampStr(data.jurusan, MAX_LEN.jurusan),
      perguruanTinggi: clampStr(data.perguruanTinggi, MAX_LEN.perguruanTinggi),
      tahunLulus: clampStr(data.tahunLulus, MAX_LEN.tahun),
      riwayatPelatihan: cleanPelatihan(data.riwayatPelatihan),
      catatan: clampStr(data.catatan, 500),
      updatedAt: serverTimestamp(),
    });
    await logActivity({
      entityType: 'guru',
      entityId: guruId,
      entityName: guruNama,
      action: 'update',
      summary: `${guruNama} memperbarui profil pribadinya melalui menu Profil Saya.`,
      actor,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `guruPii/${guruId}`);
  }
}

export async function toggleGuruActiveStatus(
  guru: Guru,
  nextStatus: 'aktif' | 'nonaktif',
  actor: ActorInfo,
): Promise<void> {
  const uid = currentUid();
  try {
    await updateDoc(doc(db, 'guru', guru.id), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    if (guru.email) {
      await syncGuruEmailInvite({
        guruId: guru.id,
        email: guru.email,
        assignedKelasIds: guru.kelasDiampuIds || [],
        active: nextStatus === 'aktif',
        uid,
      });
    }
    if (guru.userUid) {
      await updateDoc(doc(db, 'users', guru.userUid), {
        status: nextStatus === 'aktif' ? 'active' : 'disabled',
        updatedAt: serverTimestamp(),
      }).catch(() => undefined);
    }
    await logActivity({
      entityType: 'guru',
      entityId: guru.id,
      entityName: guru.nama,
      action: 'status_change',
      summary: `${nextStatus === 'aktif' ? 'Mengaktifkan kembali' : 'Menonaktifkan'} guru ${guru.nama}.`,
      actor,
    });
    await syncPublicStats();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `guru/${guru.id}`);
  }
}

export async function updateLinkedGuruUserRole(params: {
  guru: Guru;
  targetUser: UserProfile;
  role: UserRole;
  status: UserStatus;
  actor: ActorInfo;
}): Promise<void> {
  const uid = currentUid();
  try {
    await updateDoc(doc(db, 'users', params.targetUser.uid), {
      role: params.role,
      status: params.status,
      guruId: params.guru.id,
      assignedKelasIds: cleanStrList(params.guru.kelasDiampuIds, 30, 128),
      updatedAt: serverTimestamp(),
    });

    const adminRef = doc(db, 'admins', params.targetUser.uid);
    if (params.role === 'admin' && params.status === 'active') {
      await setDoc(adminRef, {
        uid: params.targetUser.uid,
        grantedBy: uid,
        createdAt: serverTimestamp(),
      });
    } else if (params.targetUser.uid !== uid) {
      await deleteDoc(adminRef).catch(() => undefined);
    }

    await logActivity({
      entityType: 'user',
      entityId: params.targetUser.uid,
      entityName: params.guru.nama,
      action: 'role_change',
      summary: `Mengubah peran akun ${params.guru.nama} menjadi ${params.role} (${params.status}).`,
      actor: params.actor,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${params.targetUser.uid}`);
  }
}

export async function softDeleteGuru(guru: Guru, actor: ActorInfo): Promise<void> {
  const uid = currentUid();
  try {
    await updateDoc(doc(db, 'guru', guru.id), {
      deletedAt: serverTimestamp(),
      deletedBy: actor.uid,
      status: 'nonaktif',
      updatedAt: serverTimestamp(),
    });
    if (guru.email) {
      await syncGuruEmailInvite({
        guruId: guru.id,
        email: guru.email,
        assignedKelasIds: guru.kelasDiampuIds || [],
        active: false,
        uid,
      });
    }
    if (guru.userUid) {
      await updateDoc(doc(db, 'users', guru.userUid), {
        status: 'disabled',
        updatedAt: serverTimestamp(),
      }).catch(() => undefined);
    }
    await logActivity({
      entityType: 'guru',
      entityId: guru.id,
      entityName: guru.nama,
      action: 'delete',
      summary: `Memindahkan data guru ${guru.nama} ke Tempat Sampah 30 hari.`,
      actor,
    });
    await syncPublicStats();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `guru/${guru.id}`);
  }
}

export async function restoreGuru(guru: Guru, actor: ActorInfo): Promise<void> {
  const uid = currentUid();
  try {
    await updateDoc(doc(db, 'guru', guru.id), {
      deletedAt: null,
      deletedBy: '',
      status: 'aktif',
      updatedAt: serverTimestamp(),
    });
    if (guru.email) {
      await syncGuruEmailInvite({
        guruId: guru.id,
        email: guru.email,
        assignedKelasIds: guru.kelasDiampuIds || [],
        active: true,
        uid,
      });
    }
    if (guru.userUid) {
      await updateDoc(doc(db, 'users', guru.userUid), {
        status: 'active',
        updatedAt: serverTimestamp(),
      }).catch(() => undefined);
    }
    await logActivity({
      entityType: 'guru',
      entityId: guru.id,
      entityName: guru.nama,
      action: 'restore',
      summary: `Memulihkan data guru ${guru.nama} dari Tempat Sampah.`,
      actor,
    });
    await syncPublicStats();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `guru/${guru.id}`);
  }
}

export async function hardDeleteGuru(guru: Guru, actor: ActorInfo): Promise<void> {
  try {
    if (guru.email) {
      const hash = await sha256Hex(guru.email);
      await deleteDoc(doc(db, 'guruEmailInvites', hash)).catch(() => undefined);
    }
    await deleteDoc(doc(db, 'guruPii', guru.id)).catch(() => undefined);
    await deleteDoc(doc(db, 'guru', guru.id));
    await logActivity({
      entityType: 'guru',
      entityId: guru.id,
      entityName: guru.nama,
      action: 'hard_delete',
      summary: `Menghapus permanen data guru ${guru.nama}.`,
      actor,
    });
    await syncPublicStats();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `guru/${guru.id}`);
  }
}

export async function importGuruBatch(
  rows: Array<Partial<Guru>>,
  actor: ActorInfo,
): Promise<number> {
  let count = 0;
  for (const r of rows) {
    await saveGuruFull(r, actor);
    count += 1;
  }
  await logActivity({
    entityType: 'guru',
    entityId: 'import-excel',
    entityName: 'Import Excel Guru',
    action: 'import',
    summary: `Mengimpor ${count} data guru dari Excel.`,
    actor,
  });
  return count;
}

// Helper for fetching email invite on login (verified user only)
export async function lookupGuruInviteByEmail(
  email: string,
): Promise<GuruEmailInvite | null> {
  const clean = email.trim().toLowerCase();
  if (!clean) return null;
  const hash = await sha256Hex(clean);
  const snap = await getDoc(doc(db, 'guruEmailInvites', hash));
  if (!snap.exists()) return null;
  const data = snap.data() as Omit<GuruEmailInvite, 'id'>;
  if (!data.active || data.email.toLowerCase() !== clean) return null;
  return { id: snap.id, ...data };
}
