import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../lib/constants';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  DATA_CONSENT_VERSION,
  MAX_LEN,
  type UserProfile,
} from '../types';
import {
  logActivity,
  lookupGuruInviteByEmail,
  type ActorInfo,
} from '../services/peopleService';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  authError: string | null;
  signingIn: boolean;
  isAdmin: boolean;
  isKepalaSekolah: boolean;
  isGuru: boolean;
  isApprovedStaff: boolean;
  isPending: boolean;
  hasAcceptedConsent: boolean;
  actor: ActorInfo;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  acceptDataConsent: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function ensureUserProfile(firebaseUser: User): Promise<UserProfile> {
  const path = `users/${firebaseUser.uid}`;
  const ref = doc(db, 'users', firebaseUser.uid);

  try {
    const email = (firebaseUser.email || '').trim().slice(0, MAX_LEN.email);
    const snap = await getDoc(ref);

    if (snap.exists()) {
      const existing = snap.data() as UserProfile;
      // If user is still pending and verified, check if Admin registered their email in Data Guru
      if (
        firebaseUser.emailVerified &&
        existing.role === 'pending' &&
        existing.status === 'pending' &&
        email
      ) {
        try {
          const invite = await lookupGuruInviteByEmail(email);
          if (invite) {
            await updateDoc(ref, {
              role: 'guru',
              status: 'active',
              guruId: invite.guruId,
              guruInviteHash: invite.id,
              assignedKelasIds: invite.assignedKelasIds || [],
              updatedAt: serverTimestamp(),
            });
            const claimedSnap = await getDoc(ref);
            if (claimedSnap.exists()) {
              return claimedSnap.data() as UserProfile;
            }
          }
        } catch (claimErr) {
          console.warn('Auto-link guru invite dilewati:', claimErr);
        }
      }
      return existing;
    }

    const isBootstrap =
      firebaseUser.emailVerified && email === BOOTSTRAPPED_ADMIN_EMAIL;

    // Auto-link verified Google login email against Data Guru invites
    let autoInvite: {
      id: string;
      guruId: string;
      assignedKelasIds: string[];
    } | null = null;
    if (!isBootstrap && firebaseUser.emailVerified && email) {
      try {
        const invite = await lookupGuruInviteByEmail(email);
        if (invite) {
          autoInvite = {
            id: invite.id,
            guruId: invite.guruId,
            assignedKelasIds: invite.assignedKelasIds || [],
          };
        }
      } catch (lookupErr) {
        console.warn('Pemeriksaan undangan guru dilewati:', lookupErr);
      }
    }

    const newProfile: Record<string, unknown> = {
      uid: firebaseUser.uid,
      email,
      displayName:
        (firebaseUser.displayName || email.split('@')[0] || 'Pengguna')
          .trim()
          .slice(0, MAX_LEN.displayName),
      photoURL:
        firebaseUser.photoURL && firebaseUser.photoURL.length <= MAX_LEN.photoURL
          ? firebaseUser.photoURL
          : '',
      role: isBootstrap ? 'admin' : autoInvite ? 'guru' : 'pending',
      status: isBootstrap ? 'active' : autoInvite ? 'active' : 'pending',
      nip: '',
      noHp: '',
      jabatan: isBootstrap
        ? 'Administrator Sistem'
        : autoInvite
          ? 'Guru'
          : '',
      catatanAdmin: '',
      guruId: autoInvite ? autoInvite.guruId : '',
      ...(autoInvite
        ? {
            guruInviteHash: autoInvite.id,
            assignedKelasIds: autoInvite.assignedKelasIds,
          }
        : { assignedKelasIds: [] }),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(ref, newProfile);
    const createdSnap = await getDoc(ref);
    if (createdSnap.exists()) {
      return createdSnap.data() as UserProfile;
    }
    return {
      ...(newProfile as unknown as UserProfile),
      createdAt: undefined,
      updatedAt: undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const loadProfile = useCallback(async (firebaseUser: User | null) => {
    if (!firebaseUser) {
      setProfile(null);
      return;
    }
    try {
      setAuthError(null);
      const prof = await ensureUserProfile(firebaseUser);
      setProfile(prof);
    } catch (err) {
      console.error('Gagal memuat profil pengguna:', err);
      setAuthError('Gagal memuat profil akun dari server. Silakan coba masuk kembali.');
      setProfile(null);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      await loadProfile(firebaseUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, [loadProfile]);

  const signInWithGoogle = useCallback(async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred.user) {
        await loadProfile(cred.user);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (message.includes('popup-closed-by-user')) {
        setAuthError(null);
      } else if (message.includes('popup-blocked')) {
        setAuthError('Jendela login Google diblokir oleh browser. Izinkan pop-up lalu coba kembali.');
      } else {
        setAuthError('Proses login Google gagal. Silakan coba beberapa saat lagi.');
      }
    } finally {
      setSigningIn(false);
    }
  }, [loadProfile]);

  const signOut = useCallback(async () => {
    setAuthError(null);
    await firebaseSignOut(auth);
    setUser(null);
    setProfile(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (auth.currentUser) {
      await loadProfile(auth.currentUser);
    }
  }, [loadProfile]);

  const acceptDataConsent = useCallback(async () => {
    const current = auth.currentUser;
    if (!current || !profile) return;
    await updateDoc(doc(db, 'users', current.uid), {
      consentAcceptedAt: serverTimestamp(),
      consentVersion: DATA_CONSENT_VERSION,
      updatedAt: serverTimestamp(),
    });
    await logActivity({
      entityType: 'user',
      entityId: current.uid,
      entityName: profile.displayName || current.email || 'Pengguna',
      action: 'consent',
      summary: `Menyetujui pernyataan kerahasiaan & penggunaan data pribadi versi ${DATA_CONSENT_VERSION}.`,
      actor: {
        uid: current.uid,
        name: profile.displayName || current.email || 'Pengguna',
        role: profile.role,
      },
    });
    await loadProfile(current);
  }, [loadProfile, profile]);

  const isActive = profile?.status === 'active';
  const isAdmin = isActive && profile?.role === 'admin';
  const isKepalaSekolah = isActive && profile?.role === 'kepala_sekolah';
  const isGuru = isActive && profile?.role === 'guru';
  const isApprovedStaff = isAdmin || isKepalaSekolah || isGuru;
  const isPending = Boolean(
    user && (!profile || profile.role === 'pending' || profile.status !== 'active'),
  );
  const hasAcceptedConsent = Boolean(
    profile?.consentAcceptedAt && profile?.consentVersion === DATA_CONSENT_VERSION,
  );

  const actor = useMemo<ActorInfo>(
    () => ({
      uid: user?.uid || profile?.uid || '',
      name: profile?.displayName || user?.displayName || user?.email || 'Pengguna',
      role: profile?.role || 'pending',
    }),
    [profile?.displayName, profile?.role, profile?.uid, user?.displayName, user?.email, user?.uid],
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        authReady,
        authError,
        signingIn,
        isAdmin,
        isKepalaSekolah,
        isGuru,
        isApprovedStaff,
        isPending,
        hasAcceptedConsent,
        actor,
        signInWithGoogle,
        signOut,
        refreshProfile,
        acceptDataConsent,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth harus digunakan di dalam AuthProvider.');
  return ctx;
}
