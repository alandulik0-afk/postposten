import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  User,
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  OWNER_BOOTSTRAP_EMAIL,
  OperationType,
  GoogleAuthDiagnostic,
  isCrossOriginIframe,
  mapGoogleAuthError,
  handleFirestoreError,
  testFirestoreConnection,
} from '../lib/firebase';
import { findCityCoord } from '../lib/swedenCities';
import {
  AgentApplicationRecord,
  AgentRecord,
  AgentStatus,
  ApplicationStatus,
  ApprovalStatus,
  AuditLogRecord,
  DriverRecord,
  PackagePositionRecord,
  PackageStatus,
  ParcelRecord,
  PositionSource,
  PublicTrackingRecord,
  SavedPackageRef,
  DEFAULT_SITE_THEME,
  SITE_THEME_OPTIONS,
  ServiceType,
  ShipmentType,
  SiteThemeId,
  SiteThemeSettings,
  TrackingEventRecord,
  UserProfile,
  generateTrackingNumber,
  makeId,
  normalizeTrackingNumber,
} from '../types/postposten';

export interface CreateParcelInput {
  senderName: string;
  senderEmail?: string;
  senderPhone?: string;
  senderAddress: string;
  senderPostalCode?: string;
  senderCity: string;
  recipientName: string;
  recipientEmail?: string;
  recipientPhone?: string;
  recipientAddress: string;
  recipientPostalCode?: string;
  recipientCity: string;
  weightKg?: number;
  dimensions?: string;
  serviceType: ServiceType;
  shipmentType?: ShipmentType;
  description?: string;
  estimatedDelivery?: string;
  approvalStatus?: ApprovalStatus;
  status?: PackageStatus;
  assignedDriverId?: string;
  customerId?: string;
  customerEmail?: string;
  agentId?: string;
}

export interface CreateApplicationInput {
  applicantType: 'Privatperson' | 'Företag';
  name: string;
  orgNumber?: string;
  contactName: string;
  email: string;
  phone: string;
  address: string;
  postalCode?: string;
  city: string;
  openingHours?: string;
  spaceDescription?: string;
  motivation?: string;
}

interface PostpostenContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  profile: UserProfile | null;
  isGoogleAdmin: boolean;

  // Per-account personal code state
  hasAccountCode: boolean | null;
  accountCodeChecked: boolean;
  accountSessionToken: string | null;
  accountUnlocked: boolean;
  codeVerifiedEmail: string | null;
  codeVerifiedName: string | null;
  needsCodeSetup: boolean;

  // Owner PIN state
  ownerPinToken: string | null;
  ownerPinExpiresAt: number | null;
  ownerPinStatus: { configured: boolean; envOverride: boolean; setupRequired: boolean } | null;

  toast: { message: string; type: 'ok' | 'error' } | null;
  showToast: (message: string, type?: 'ok' | 'error') => void;
  clearToast: () => void;
  googleAuthError: GoogleAuthDiagnostic | null;
  clearGoogleAuthError: () => void;

  // Auth actions
  signInGoogle: () => Promise<User | null>;
  signInGoogleRedirect: () => Promise<void>;
  refreshAccountCodeStatus: (user?: User | null) => Promise<void>;
  setupAccountCode: (code: string) => Promise<{ ok: boolean; error?: string }>;
  verifyAccountCode: (code: string, email?: string) => Promise<{ ok: boolean; error?: string; needsSetup?: boolean }>;
  changeAccountCode: (currentCode: string, newCode: string) => Promise<{ ok: boolean; error?: string }>;
  lockAccount: () => void;
  logoutAll: () => Promise<void>;
  refreshOwnerPinStatus: () => Promise<void>;
  setupOwnerPin: (pin: string) => Promise<{ ok: boolean; error?: string }>;
  verifyOwnerPin: (pin: string) => Promise<{ ok: boolean; error?: string }>;
  lockOwnerPanel: () => Promise<void>;

  // Data collections
  publicAgents: AgentRecord[];
  customerPackages: ParcelRecord[];
  savedTrackingSnapshots: PublicTrackingRecord[];
  driverPackages: ParcelRecord[];
  ownerPackages: ParcelRecord[];
  ownerDrivers: DriverRecord[];
  ownerAgents: AgentRecord[];
  ownerApplications: AgentApplicationRecord[];
  ownerUsers: UserProfile[];
  ownerLogs: AuditLogRecord[];
  myApplications: AgentApplicationRecord[];

  // Loading & sync
  loadingData: boolean;
  reloadCustomerData: () => Promise<void>;
  reloadDriverData: () => Promise<void>;
  reloadOwnerData: () => Promise<void>;
  reloadAgents: () => Promise<void>;

  // Mutations
  createParcel: (input: CreateParcelInput, asOwner?: boolean) => Promise<ParcelRecord>;
  updateParcelStatus: (
    pkg: ParcelRecord,
    newStatus: PackageStatus,
    locationLabel: string,
    comment: string,
    source: PositionSource,
    coords?: { lat: number; lng: number }
  ) => Promise<void>;
  updateParcelDetails: (pkg: ParcelRecord, updates: Partial<ParcelRecord>) => Promise<void>;
  approveOrRejectParcel: (pkg: ParcelRecord, decision: 'Godkänd' | 'Avslagen', note?: string) => Promise<void>;
  assignDriverToParcel: (pkg: ParcelRecord, driver: DriverRecord | null) => Promise<void>;
  assignParcelToCustomer: (pkg: ParcelRecord, customer: UserProfile) => Promise<void>;
  assignParcelToCustomerByTracking: (
    trackingNumber: string,
    customer: UserProfile
  ) => Promise<{ ok: boolean; error?: string }>;
  deleteParcel: (pkg: ParcelRecord) => Promise<void>;
  addSavedPackageByTracking: (trackingNumber: string) => Promise<{ ok: boolean; error?: string }>;
  removeSavedPackage: (trackingNumber: string) => Promise<void>;
  recordManualPosition: (
    pkg: ParcelRecord,
    lat: number,
    lng: number,
    locationLabel: string,
    source: PositionSource,
    note?: string
  ) => Promise<void>;
  lookupPublicTracking: (trackingNumber: string) => Promise<PublicTrackingRecord | null>;
  lookupPublicTrackingWithStatus: (
    trackingNumber: string
  ) => Promise<{ record: PublicTrackingRecord | null; error?: string; normalized: string }>;
  syncAllPublicTracking: () => Promise<number>;
  fetchPackageEvents: (packageId: string) => Promise<TrackingEventRecord[]>;
  fetchPackagePositions: (packageId: string) => Promise<PackagePositionRecord[]>;
  submitAgentApplication: (input: CreateApplicationInput) => Promise<void>;
  updateApplicationStatus: (
    app: AgentApplicationRecord,
    status: ApplicationStatus,
    ownerNote: string
  ) => Promise<void>;
  addAgentManual: (agent: Omit<AgentRecord, 'id' | 'createdAt'>) => Promise<void>;
  updateAgentStatus: (agentId: string, status: AgentStatus) => Promise<void>;
  deleteAgent: (agentId: string) => Promise<void>;
  addDriver: (driver: Omit<DriverRecord, 'id' | 'createdAt'>) => Promise<void>;
  toggleDriverActive: (driverId: string, active: boolean) => Promise<void>;
  siteTheme: SiteThemeSettings;
  updateSiteTheme: (updates: {
    themeId?: SiteThemeId;
    showEffects?: boolean;
    showBanner?: boolean;
    bannerText?: string;
  }) => Promise<void>;
}

const PostpostenContext = createContext<PostpostenContextValue | null>(null);

export function usePostposten(): PostpostenContextValue {
  const ctx = useContext(PostpostenContext);
  if (!ctx) throw new Error('usePostposten must be used inside PostpostenProvider');
  return ctx;
}

export const PostpostenProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  // Per-account personal code state
  const [hasAccountCode, setHasAccountCode] = useState<boolean | null>(null);
  const [accountCodeChecked, setAccountCodeChecked] = useState(false);
  const [accountSessionToken, setAccountSessionToken] = useState<string | null>(null);
  const [codeVerifiedEmail, setCodeVerifiedEmail] = useState<string | null>(null);
  const [codeVerifiedName, setCodeVerifiedName] = useState<string | null>(null);
  const cachedCodeRecordRef = useRef<{ salt: string; hash: string; updatedAt?: string } | null>(null);

  // Owner PIN state
  const [ownerPinToken, setOwnerPinToken] = useState<string | null>(null);
  const [ownerPinExpiresAt, setOwnerPinExpiresAt] = useState<number | null>(null);
  const [ownerPinStatus, setOwnerPinStatus] = useState<{
    configured: boolean;
    envOverride: boolean;
    setupRequired: boolean;
  } | null>(null);
  const cachedOwnerPinRef = useRef<{ salt: string; hash: string; updatedAt?: string } | null>(null);

  const [toast, setToast] = useState<{ message: string; type: 'ok' | 'error' } | null>(null);
  const [googleAuthError, setGoogleAuthError] = useState<GoogleAuthDiagnostic | null>(null);
  const clearGoogleAuthError = useCallback(() => setGoogleAuthError(null), []);

  // Firestore synced state
  const [publicAgents, setPublicAgents] = useState<AgentRecord[]>([]);
  const [customerPackages, setCustomerPackages] = useState<ParcelRecord[]>([]);
  const [savedTrackingSnapshots, setSavedTrackingSnapshots] = useState<PublicTrackingRecord[]>([]);
  const [driverPackages, setDriverPackages] = useState<ParcelRecord[]>([]);
  const [ownerPackages, setOwnerPackages] = useState<ParcelRecord[]>([]);
  const [ownerDrivers, setOwnerDrivers] = useState<DriverRecord[]>([]);
  const [ownerAgents, setOwnerAgents] = useState<AgentRecord[]>([]);
  const [ownerApplications, setOwnerApplications] = useState<AgentApplicationRecord[]>([]);
  const [ownerUsers, setOwnerUsers] = useState<UserProfile[]>([]);
  const [ownerLogs, setOwnerLogs] = useState<AuditLogRecord[]>([]);
  const [myApplications, setMyApplications] = useState<AgentApplicationRecord[]>([]);
  const [siteTheme, setSiteTheme] = useState<SiteThemeSettings>(DEFAULT_SITE_THEME);
  const [loadingData, setLoadingData] = useState(false);

  // Sync active seasonal theme live across all devices
  useEffect(() => {
    const themeRef = doc(db, 'siteSettings', 'theme');
    const unsub = onSnapshot(
      themeRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<SiteThemeSettings>;
          const validIds = new Set<string>(SITE_THEME_OPTIONS.map((o) => o.id));
          const nextId =
            typeof data.themeId === 'string' && validIds.has(data.themeId)
              ? (data.themeId as SiteThemeId)
              : 'default';
          setSiteTheme({
            themeId: nextId,
            showEffects: typeof data.showEffects === 'boolean' ? data.showEffects : true,
            showBanner: typeof data.showBanner === 'boolean' ? data.showBanner : true,
            bannerText: typeof data.bannerText === 'string' ? data.bannerText : '',
            updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : '',
            updatedByUid: typeof data.updatedByUid === 'string' ? data.updatedByUid : '',
          });
        } else {
          setSiteTheme(DEFAULT_SITE_THEME);
        }
      },
      () => {
        setSiteTheme(DEFAULT_SITE_THEME);
      }
    );
    return unsub;
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = siteTheme.themeId;
  }, [siteTheme.themeId]);

  const isGoogleAdmin = Boolean(
    firebaseUser &&
      firebaseUser.emailVerified &&
      firebaseUser.email === OWNER_BOOTSTRAP_EMAIL
  );

  const accountUnlocked = Boolean(accountSessionToken && firebaseUser);
  const needsCodeSetup = Boolean(firebaseUser && accountCodeChecked && hasAccountCode === false);

  const showToast = useCallback((message: string, type: 'ok' | 'error' = 'ok') => {
    setToast({ message, type });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4200);
  }, []);

  const clearToast = useCallback(() => setToast(null), []);

  const readOwnerPinFromCloud = useCallback(
    async (user?: User | null): Promise<{ salt: string; hash: string; updatedAt?: string } | null> => {
      const target = user ?? auth.currentUser;
      if (!target || !target.emailVerified || target.email !== OWNER_BOOTSTRAP_EMAIL) return null;
      try {
        const snap = await getDoc(doc(db, 'ownerSettings', 'pin'));
        if (!snap.exists()) return null;
        const data = snap.data() as { salt?: unknown; hash?: unknown; updatedAt?: unknown };
        if (typeof data.salt === 'string' && typeof data.hash === 'string') {
          const rec = {
            salt: data.salt,
            hash: data.hash,
            updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : undefined,
          };
          cachedOwnerPinRef.current = rec;
          return rec;
        }
        return null;
      } catch {
        return null;
      }
    },
    []
  );

  const saveOwnerPinToCloud = useCallback(
    async (user: User, record: { salt: string; hash: string; updatedAt?: string }) => {
      if (!user.emailVerified || user.email !== OWNER_BOOTSTRAP_EMAIL) return;
      const updatedAt = record.updatedAt || new Date().toISOString();
      try {
        await setDoc(doc(db, 'ownerSettings', 'pin'), {
          salt: record.salt,
          hash: record.hash,
          updatedAt,
          updatedByUid: user.uid,
        });
        cachedOwnerPinRef.current = { salt: record.salt, hash: record.hash, updatedAt };
      } catch (err) {
        console.error('Could not save owner PIN hash to Firestore:', err);
        cachedOwnerPinRef.current = { salt: record.salt, hash: record.hash, updatedAt };
        showToast('PIN-koden sparades lokalt men kunde inte sparas permanent i molnet.', 'error');
      }
    },
    [showToast]
  );

  // Boot connection check & owner PIN status
  const refreshOwnerPinStatus = useCallback(async (targetUser?: User | null) => {
    try {
      const res = await fetch('/api/owner/status');
      if (res.ok) {
        const data = (await res.json()) as {
          configured: boolean;
          envOverride: boolean;
          setupRequired: boolean;
        };
        if (!data.configured && !data.envOverride) {
          const cloudPin = await readOwnerPinFromCloud(targetUser);
          if (cloudPin) {
            setOwnerPinStatus({ configured: true, envOverride: false, setupRequired: false });
            return;
          }
        }
        setOwnerPinStatus(data);
      }
    } catch {
      const cloudPin = await readOwnerPinFromCloud(targetUser);
      if (cloudPin) {
        setOwnerPinStatus({ configured: true, envOverride: false, setupRequired: false });
      }
    }
  }, [readOwnerPinFromCloud]);

  const saveCodeRecordToCloud = useCallback(
    async (user: User, record: { salt: string; hash: string; updatedAt?: string }) => {
      if (!user.emailVerified || !user.email) return;
      const updatedAt = record.updatedAt || new Date().toISOString();
      try {
        await setDoc(doc(db, 'accountCodes', user.uid), {
          uid: user.uid,
          email: user.email.toLowerCase(),
          salt: record.salt,
          hash: record.hash,
          updatedAt,
        });
        cachedCodeRecordRef.current = { salt: record.salt, hash: record.hash, updatedAt };
      } catch (err) {
        console.error('Could not save account code hash to Firestore:', err);
        cachedCodeRecordRef.current = { salt: record.salt, hash: record.hash, updatedAt };
        showToast('Koden sparades för nu, men kunde inte sparas permanent i molnet.', 'error');
      }
    },
    [showToast]
  );

  const readCodeRecordFromCloud = useCallback(
    async (user: User): Promise<{ salt: string; hash: string; updatedAt?: string } | null> => {
      try {
        const snap = await getDoc(doc(db, 'accountCodes', user.uid));
        if (!snap.exists()) return null;
        const data = snap.data() as { salt?: unknown; hash?: unknown; updatedAt?: unknown };
        if (typeof data.salt === 'string' && typeof data.hash === 'string') {
          const rec = {
            salt: data.salt,
            hash: data.hash,
            updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : undefined,
          };
          cachedCodeRecordRef.current = rec;
          return rec;
        }
        return null;
      } catch {
        return null;
      }
    },
    []
  );

  const refreshAccountCodeStatus = useCallback(async (targetUser?: User | null) => {
    const user = targetUser ?? auth.currentUser;
    if (!user) {
      cachedCodeRecordRef.current = null;
      setHasAccountCode(null);
      setAccountCodeChecked(true);
      return;
    }
    try {
      // 1. Check permanent Firestore storage first so codes survive every Render restart/deploy
      const cloudRecord = await readCodeRecordFromCloud(user);
      if (cloudRecord) {
        setHasAccountCode(true);
        setAccountCodeChecked(true);
        return;
      }

      // 2. Fallback to server check (for accounts created before Firestore code sync)
      const idToken = await user.getIdToken();
      const res = await fetch('/api/account/code-status', {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        setHasAccountCode(Boolean(data.hasCode));
      } else {
        // Never force code recreation on transient HTTP/auth errors
        setHasAccountCode(null);
      }
    } catch {
      setHasAccountCode(null);
    } finally {
      setAccountCodeChecked(true);
    }
  }, [readCodeRecordFromCloud]);

  useEffect(() => {
    testFirestoreConnection();
    refreshOwnerPinStatus();

    // Complete Google sign-in if returning from signInWithRedirect fallback
    getRedirectResult(auth)
      .then(async (cred) => {
        if (cred?.user) {
          setGoogleAuthError(null);
          await refreshAccountCodeStatus(cred.user);
        }
      })
      .catch((err: unknown) => {
        const diag = mapGoogleAuthError(err);
        if (diag.code !== 'auth/popup-closed-by-user') {
          setGoogleAuthError(diag);
          showToast(diag.message, 'error');
        }
      });
  }, [refreshOwnerPinStatus, refreshAccountCodeStatus, showToast]);

  // Ensure user profile doc exists in Firestore
  const ensureUserProfile = useCallback(async (user: User): Promise<UserProfile | null> => {
    if (!user.emailVerified || !user.email) return null;
    const ref = doc(db, 'users', user.uid);
    try {
      const snap = await getDoc(ref);
      const nowIso = new Date().toISOString();
      if (snap.exists()) {
        const data = snap.data() as UserProfile;
        setProfile(data);
        return data;
      }
      const newProfile: UserProfile = {
        uid: user.uid,
        name: user.displayName || user.email.split('@')[0] || 'POSTPOSTEN-användare',
        email: user.email,
        role: user.email === OWNER_BOOTSTRAP_EMAIL ? 'owner' : 'customer',
        ...(user.photoURL ? { photoURL: user.photoURL } : {}),
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await setDoc(ref, newProfile);
      setProfile(newProfile);
      return newProfile;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
    }
  }, []);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        try {
          await ensureUserProfile(user);
        } catch {
          // Handled via error logger
        }
        await refreshAccountCodeStatus(user);
        await refreshOwnerPinStatus(user);
      } else {
        cachedCodeRecordRef.current = null;
        cachedOwnerPinRef.current = null;
        setProfile(null);
        setHasAccountCode(null);
        setAccountCodeChecked(true);
        setAccountSessionToken(null);
        setOwnerPinToken(null);
        setOwnerPinExpiresAt(null);
        setCustomerPackages([]);
        setSavedTrackingSnapshots([]);
        setDriverPackages([]);
        setMyApplications([]);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [ensureUserProfile, refreshAccountCodeStatus]);

  // Load public agents from Firestore
  const reloadAgents = useCallback(async () => {
    try {
      const q = query(
        collection(db, 'agents'),
        where('status', 'in', ['Aktiv', 'Pausad']),
        limit(50)
      );
      const snap = await getDocs(q);
      setPublicAgents(snap.docs.map((d) => d.data() as AgentRecord));
    } catch {
      setPublicAgents([]);
    }
  }, []);

  useEffect(() => {
    reloadAgents();
  }, [reloadAgents]);

  // Reload customer packages (requires Google auth + unlocked account code)
  const reloadCustomerData = useCallback(async () => {
    if (!firebaseUser || !accountSessionToken) {
      setCustomerPackages([]);
      setSavedTrackingSnapshots([]);
      return;
    }
    setLoadingData(true);
    try {
      const q = query(
        collection(db, 'packages'),
        where('customerId', '==', firebaseUser.uid),
        limit(100)
      );
      const snap = await getDocs(q);
      const rows = snap.docs
        .map((d) => d.data() as ParcelRecord)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      setCustomerPackages(rows);

      // Load saved tracking references added manually by the customer
      try {
        const savedSnap = await getDocs(
          query(collection(db, 'users', firebaseUser.uid, 'savedPackages'), limit(50))
        );
        const refs = savedSnap.docs.map((d) => d.data() as SavedPackageRef);
        const ownNumbers = new Set(rows.map((p) => p.trackingNumber.toUpperCase()));
        const uniqueRefs = refs.filter((r) => r.trackingNumber && !ownNumbers.has(r.trackingNumber.toUpperCase()));
        const snapshots = await Promise.all(
          uniqueRefs.map(async (r) => {
            try {
              const pubSnap = await getDoc(doc(db, 'publicTracking', r.trackingNumber));
              return pubSnap.exists() ? (pubSnap.data() as PublicTrackingRecord) : null;
            } catch {
              return null;
            }
          })
        );
        setSavedTrackingSnapshots(
          snapshots
            .filter((s): s is PublicTrackingRecord => s !== null)
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        );
      } catch {
        setSavedTrackingSnapshots([]);
      }

      const appQ = query(
        collection(db, 'agentApplications'),
        where('applicantUid', '==', firebaseUser.uid),
        limit(20)
      );
      const appSnap = await getDocs(appQ);
      setMyApplications(appSnap.docs.map((d) => d.data() as AgentApplicationRecord));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'packages');
    } finally {
      setLoadingData(false);
    }
  }, [firebaseUser, accountSessionToken]);

  // Reload driver assigned packages
  const reloadDriverData = useCallback(async () => {
    if (!firebaseUser || !firebaseUser.email || !accountSessionToken) {
      setDriverPackages([]);
      return;
    }
    setLoadingData(true);
    try {
      const q = query(
        collection(db, 'packages'),
        where('assignedDriverEmail', '==', firebaseUser.email),
        limit(100)
      );
      const snap = await getDocs(q);
      const rows = snap.docs
        .map((d) => d.data() as ParcelRecord)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      setDriverPackages(rows);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'packages');
    } finally {
      setLoadingData(false);
    }
  }, [firebaseUser, accountSessionToken]);

  // Reload full Owner panel data
  const reloadOwnerData = useCallback(async () => {
    if (!firebaseUser || !isGoogleAdmin || !ownerPinToken) return;
    setLoadingData(true);
    try {
      const [pkgSnap, drvSnap, agSnap, appSnap, usrSnap, logSnap, pubSnap] = await Promise.all([
        getDocs(query(collection(db, 'packages'), limit(150))),
        getDocs(query(collection(db, 'drivers'), limit(100))),
        getDocs(query(collection(db, 'agents'), limit(100))),
        getDocs(query(collection(db, 'agentApplications'), limit(100))),
        getDocs(query(collection(db, 'users'), limit(100))),
        getDocs(query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(80))),
        getDocs(query(collection(db, 'publicTracking'), limit(150))),
      ]);

      const loadedPackages = pkgSnap.docs
        .map((d) => d.data() as ParcelRecord)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      setOwnerPackages(loadedPackages);
      setOwnerDrivers(drvSnap.docs.map((d) => d.data() as DriverRecord));
      setOwnerAgents(agSnap.docs.map((d) => d.data() as AgentRecord));
      setOwnerApplications(
        appSnap.docs
          .map((d) => d.data() as AgentApplicationRecord)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      );
      setOwnerUsers(usrSnap.docs.map((d) => d.data() as UserProfile));
      setOwnerLogs(logSnap.docs.map((d) => d.data() as AuditLogRecord));

      // Automatically repair any package missing its publicTracking snapshot so tracking works on all devices
      const existingPublicIds = new Set(pubSnap.docs.map((d) => d.id.toUpperCase()));
      const missingPublic = loadedPackages.filter(
        (p) => p.trackingNumber && !existingPublicIds.has(p.trackingNumber.toUpperCase())
      );
      if (missingPublic.length > 0) {
        const repairBatch = writeBatch(db);
        for (const pkg of missingPublic) {
          const pubDoc: PublicTrackingRecord = {
            trackingNumber: pkg.trackingNumber,
            packageId: pkg.id,
            customerId: pkg.customerId,
            ...(pkg.assignedDriverEmail ? { assignedDriverEmail: pkg.assignedDriverEmail } : {}),
            status: pkg.status,
            approvalStatus: pkg.approvalStatus,
            ...(pkg.serviceType ? { serviceType: pkg.serviceType } : {}),
            ...(pkg.shipmentType ? { shipmentType: pkg.shipmentType } : {}),
            originCity: pkg.senderCity,
            destinationCity: pkg.recipientCity,
            lastLocationLabel: pkg.lastLocationLabel,
            lastPositionSource: pkg.lastPositionSource,
            ...(pkg.estimatedDelivery ? { estimatedDelivery: pkg.estimatedDelivery } : {}),
            ...(typeof pkg.weightKg === 'number' ? { weightKg: pkg.weightKg } : {}),
            timeline: [
              {
                status: pkg.status,
                location: pkg.lastLocationLabel,
                source: pkg.lastPositionSource,
                createdAt: pkg.updatedAt || pkg.createdAt,
              },
            ],
            updatedAt: pkg.updatedAt || pkg.createdAt,
          };
          repairBatch.set(doc(db, 'publicTracking', pkg.trackingNumber), pubDoc);
        }
        repairBatch.commit().catch(() => {
          // Non-fatal background repair
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'owner-dashboard');
    } finally {
      setLoadingData(false);
    }
  }, [firebaseUser, isGoogleAdmin, ownerPinToken]);

  useEffect(() => {
    if (firebaseUser && accountSessionToken) {
      reloadCustomerData();
      reloadDriverData();
    }
  }, [firebaseUser, accountSessionToken, reloadCustomerData, reloadDriverData]);

  useEffect(() => {
    if (firebaseUser && isGoogleAdmin && ownerPinToken) {
      reloadOwnerData();
    }
  }, [firebaseUser, isGoogleAdmin, ownerPinToken, reloadOwnerData]);

  // Write audit log helper
  const writeAudit = useCallback(
    async (action: string, entityType: string, entityId: string, details: string) => {
      if (!firebaseUser) return;
      const logId = makeId('log');
      const log: AuditLogRecord = {
        id: logId,
        actorUid: firebaseUser.uid,
        actorName: profile?.name || firebaseUser.displayName || firebaseUser.email || 'Användare',
        actorRole: isGoogleAdmin ? 'owner' : profile?.role || 'customer',
        action: action.slice(0, 120),
        entityType: entityType.slice(0, 60),
        entityId: entityId.slice(0, 128),
        details: details.slice(0, 500),
        createdAt: new Date().toISOString(),
      };
      try {
        await setDoc(doc(db, 'auditLogs', logId), log);
      } catch {
        // Non-fatal
      }
    },
    [firebaseUser, profile, isGoogleAdmin]
  );

  // Redirect-based fallback (for Microsoft Edge/Chrome popup blockers & mobile)
  const signInGoogleRedirect = useCallback(async (): Promise<void> => {
    setGoogleAuthError(null);
    if (isCrossOriginIframe()) {
      const diag: GoogleAuthDiagnostic = {
        code: 'iframe-redirect-blocked',
        message:
          'Google tillåter inte omdirigering inuti ett inbäddat fönster. Öppna appen direkt i en egen flik i Chrome eller Microsoft Edge och försök igen.',
        canUseRedirect: false,
        hostname: window.location.hostname,
      };
      setGoogleAuthError(diag);
      showToast(diag.message, 'error');
      return;
    }
    try {
      await signInWithRedirect(auth, googleProvider);
    } catch (err: unknown) {
      const diag = mapGoogleAuthError(err);
      setGoogleAuthError(diag);
      showToast(diag.message, 'error');
    }
  }, [showToast]);

  // Google Sign-In (popup primary, detailed diagnostics + safe redirect fallback)
  const signInGoogle = useCallback(async (): Promise<User | null> => {
    setGoogleAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      await refreshAccountCodeStatus(cred.user);
      return cred.user;
    } catch (err: unknown) {
      const diag = mapGoogleAuthError(err);
      if (diag.code === 'auth/popup-closed-by-user') {
        setGoogleAuthError(diag);
        return null;
      }
      // Auto-fallback to redirect on standalone sites (e.g., Render) when browser blocks popups
      if (
        (diag.code === 'auth/popup-blocked' || diag.code === 'auth/operation-not-supported-in-this-environment') &&
        !isCrossOriginIframe()
      ) {
        showToast('Popup blockerades — växlar säkert till omdirigering...', 'ok');
        try {
          await signInWithRedirect(auth, googleProvider);
          return null;
        } catch (redirErr: unknown) {
          const redirDiag = mapGoogleAuthError(redirErr);
          setGoogleAuthError(redirDiag);
          showToast(redirDiag.message, 'error');
          return null;
        }
      }
      setGoogleAuthError(diag);
      showToast(diag.message, 'error');
      return null;
    }
  }, [refreshAccountCodeStatus, showToast]);

  // Setup personal account code (after creating account with Google)
  const setupAccountCode = useCallback(
    async (code: string): Promise<{ ok: boolean; error?: string }> => {
      const user = auth.currentUser;
      if (!user) return { ok: false, error: 'Logga in med Google först.' };
      try {
        // Safeguard: never overwrite an existing permanent code in Firestore
        const existingCloud = cachedCodeRecordRef.current || (await readCodeRecordFromCloud(user));
        if (existingCloud) {
          setHasAccountCode(true);
          return {
            ok: false,
            error: 'Ditt konto har redan en personlig kod. Logga in med din befintliga kod.',
          };
        }

        const idToken = await user.getIdToken();
        const res = await fetch('/api/account/setup-code', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({ code }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) return { ok: false, error: data.error || 'Kunde inte spara koden.' };
        if (data.codeRecord?.salt && data.codeRecord?.hash) {
          await saveCodeRecordToCloud(user, data.codeRecord);
        }
        setHasAccountCode(true);
        setAccountSessionToken(data.accountSessionToken);
        setCodeVerifiedEmail(data.email || user.email || null);
        setCodeVerifiedName(data.name || user.displayName || null);
        showToast('Ditt konto och din personliga kod är nu permanent sparade!');
        return { ok: true };
      } catch {
        return { ok: false, error: 'Kunde inte kontakta servern.' };
      }
    },
    [readCodeRecordFromCloud, saveCodeRecordToCloud, showToast]
  );

  // Verify personal account code (for returning login with code)
  const verifyAccountCode = useCallback(
    async (code: string, email?: string): Promise<{ ok: boolean; error?: string; needsSetup?: boolean }> => {
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        const user = auth.currentUser;
        let storedRecord = cachedCodeRecordRef.current;
        if (user) {
          const idToken = await user.getIdToken();
          headers.Authorization = `Bearer ${idToken}`;
          if (!storedRecord) {
            storedRecord = await readCodeRecordFromCloud(user);
          }
        }
        const res = await fetch('/api/account/verify-code', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            code,
            ...(email?.trim() ? { email: email.trim() } : {}),
            ...(user && storedRecord ? { storedRecord } : {}),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return {
            ok: false,
            error: data.error || 'Fel kod.',
            needsSetup: Boolean(data.needsSetup),
          };
        }
        // Persist/migrate existing hash into Firestore so future Render restarts never lose it
        if (user && data.codeRecord?.salt && data.codeRecord?.hash) {
          await saveCodeRecordToCloud(user, data.codeRecord);
        }
        setAccountSessionToken(data.accountSessionToken);
        setCodeVerifiedEmail(data.email || null);
        setCodeVerifiedName(data.name || null);
        setHasAccountCode(true);
        if (auth.currentUser) {
          showToast(`Välkommen tillbaka, ${data.name || data.email}!`);
        } else {
          showToast('Koden är godkänd! Bekräfta ditt Google-konto för att hämta dina molnpaket.');
        }
        return { ok: true };
      } catch {
        return { ok: false, error: 'Kunde inte kontakta servern.' };
      }
    },
    [readCodeRecordFromCloud, saveCodeRecordToCloud, showToast]
  );

  const changeAccountCode = useCallback(
    async (currentCode: string, newCode: string): Promise<{ ok: boolean; error?: string }> => {
      const user = auth.currentUser;
      if (!user) return { ok: false, error: 'Logga in med Google först.' };
      try {
        const idToken = await user.getIdToken();
        const storedRecord = cachedCodeRecordRef.current || (await readCodeRecordFromCloud(user));
        const res = await fetch('/api/account/change-code', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            currentCode,
            newCode,
            ...(storedRecord ? { storedRecord } : {}),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) return { ok: false, error: data.error || 'Kunde inte ändra koden.' };
        if (data.codeRecord?.salt && data.codeRecord?.hash) {
          await saveCodeRecordToCloud(user, data.codeRecord);
        }
        showToast('Din personliga kod har uppdaterats.');
        return { ok: true };
      } catch {
        return { ok: false, error: 'Kunde inte kontakta servern.' };
      }
    },
    [readCodeRecordFromCloud, saveCodeRecordToCloud, showToast]
  );

  const lockAccount = useCallback(() => {
    if (accountSessionToken) {
      fetch('/api/account/logout', {
        method: 'POST',
        headers: { 'x-account-session': accountSessionToken },
      }).catch(() => {});
    }
    setAccountSessionToken(null);
    setOwnerPinToken(null);
    setOwnerPinExpiresAt(null);
    showToast('Kontot är låst. Ange din kod för att logga in igen.');
  }, [accountSessionToken, showToast]);

  const logoutAll = useCallback(async () => {
    if (accountSessionToken) {
      fetch('/api/account/logout', {
        method: 'POST',
        headers: { 'x-account-session': accountSessionToken },
      }).catch(() => {});
    }
    if (ownerPinToken) {
      fetch('/api/owner/logout', {
        method: 'POST',
        headers: { 'x-owner-session': ownerPinToken },
      }).catch(() => {});
    }
    cachedCodeRecordRef.current = null;
    setAccountSessionToken(null);
    setCodeVerifiedEmail(null);
    setCodeVerifiedName(null);
    setOwnerPinToken(null);
    setOwnerPinExpiresAt(null);
    if (auth.currentUser) {
      await signOut(auth);
    }
    showToast('Du har loggat ut.');
  }, [accountSessionToken, ownerPinToken, showToast]);

  // Owner PIN setup / verify / lock
  const setupOwnerPin = useCallback(
    async (pin: string): Promise<{ ok: boolean; error?: string }> => {
      const user = auth.currentUser;
      if (!user) return { ok: false, error: 'Logga in med Google först.' };
      try {
        const existingCloudPin = cachedOwnerPinRef.current || (await readOwnerPinFromCloud(user));
        if (existingCloudPin) {
          setOwnerPinStatus({ configured: true, envOverride: false, setupRequired: false });
          return { ok: false, error: 'Du har redan en ägar-PIN. Ange din befintliga PIN-kod.' };
        }
        const idToken = await user.getIdToken();
        const res = await fetch('/api/owner/setup-pin', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({ pin }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) return { ok: false, error: data.error || 'Kunde inte spara PIN-kod.' };
        if (data.pinRecord?.salt && data.pinRecord?.hash) {
          await saveOwnerPinToCloud(user, data.pinRecord);
        }
        setOwnerPinToken(data.ownerSessionToken);
        setOwnerPinExpiresAt(data.expiresAt);
        await refreshOwnerPinStatus(user);
        showToast('Ägarens PIN-kod är permanent sparad och kontrolleras på servern.');
        return { ok: true };
      } catch {
        return { ok: false, error: 'Kunde inte kontakta servern.' };
      }
    },
    [readOwnerPinFromCloud, refreshOwnerPinStatus, saveOwnerPinToCloud, showToast]
  );

  const verifyOwnerPin = useCallback(
    async (pin: string): Promise<{ ok: boolean; error?: string }> => {
      const user = auth.currentUser;
      if (!user) return { ok: false, error: 'Logga in med Google först.' };
      try {
        const idToken = await user.getIdToken();
        const storedPinRecord = cachedOwnerPinRef.current || (await readOwnerPinFromCloud(user));
        const res = await fetch('/api/owner/verify-pin', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            pin,
            ...(storedPinRecord ? { storedPinRecord } : {}),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          if (data.setupRequired) await refreshOwnerPinStatus(user);
          return { ok: false, error: data.error || 'Fel PIN-kod.' };
        }
        if (data.pinRecord?.salt && data.pinRecord?.hash) {
          await saveOwnerPinToCloud(user, data.pinRecord);
        }
        setOwnerPinToken(data.ownerSessionToken);
        setOwnerPinExpiresAt(data.expiresAt);
        showToast('Ägarpanelen är upplåst.');
        return { ok: true };
      } catch {
        return { ok: false, error: 'Kunde inte kontakta servern.' };
      }
    },
    [readOwnerPinFromCloud, refreshOwnerPinStatus, saveOwnerPinToCloud, showToast]
  );

  const lockOwnerPanel = useCallback(async () => {
    if (ownerPinToken) {
      fetch('/api/owner/logout', {
        method: 'POST',
        headers: { 'x-owner-session': ownerPinToken },
      }).catch(() => {});
    }
    setOwnerPinToken(null);
    setOwnerPinExpiresAt(null);
    showToast('Ägarpanelen är låst.');
  }, [ownerPinToken, showToast]);

  // Sync publicTracking snapshot helper
  const syncPublicTracking = useCallback(
    async (pkg: ParcelRecord, latestEvent?: TrackingEventRecord) => {
      if (!firebaseUser) return;
      const pubRef = doc(db, 'publicTracking', pkg.trackingNumber);
      try {
        const snap = await getDoc(pubRef);
        const existingTimeline = snap.exists()
          ? ((snap.data().timeline as PublicTrackingRecord['timeline']) || [])
          : [];
        const updatedTimeline = latestEvent
          ? [
              ...existingTimeline,
              {
                status: latestEvent.status,
                location: latestEvent.location,
                ...(latestEvent.comment ? { comment: latestEvent.comment } : {}),
                ...(latestEvent.source ? { source: latestEvent.source } : {}),
                createdAt: latestEvent.createdAt,
              },
            ].slice(-40)
          : existingTimeline;

        if (snap.exists() && !isGoogleAdmin) {
          await updateDoc(pubRef, {
            status: pkg.status,
            lastLocationLabel: pkg.lastLocationLabel,
            lastPositionSource: pkg.lastPositionSource,
            timeline: updatedTimeline,
            updatedAt: pkg.updatedAt,
          });
        } else {
          const docData: PublicTrackingRecord = {
            trackingNumber: pkg.trackingNumber,
            packageId: pkg.id,
            customerId: pkg.customerId,
            ...(pkg.assignedDriverEmail ? { assignedDriverEmail: pkg.assignedDriverEmail } : {}),
            status: pkg.status,
            approvalStatus: pkg.approvalStatus,
            ...(pkg.serviceType ? { serviceType: pkg.serviceType } : {}),
            ...(pkg.shipmentType ? { shipmentType: pkg.shipmentType } : {}),
            originCity: pkg.senderCity,
            destinationCity: pkg.recipientCity,
            lastLocationLabel: pkg.lastLocationLabel,
            lastPositionSource: pkg.lastPositionSource,
            ...(pkg.estimatedDelivery ? { estimatedDelivery: pkg.estimatedDelivery } : {}),
            ...(typeof pkg.weightKg === 'number' ? { weightKg: pkg.weightKg } : {}),
            timeline: updatedTimeline,
            updatedAt: pkg.updatedAt,
          };
          await setDoc(pubRef, docData);
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `publicTracking/${pkg.trackingNumber}`);
      }
    },
    [firebaseUser, isGoogleAdmin]
  );

  // Create parcel (strictly requires verified Google user + unlocked code)
  const createParcel = useCallback(
    async (input: CreateParcelInput, asOwner = false): Promise<ParcelRecord> => {
      if (!firebaseUser) {
        throw new Error('Du måste vara inloggad med ditt konto för att registrera paket.');
      }
      const nowIso = new Date().toISOString();
      const id = makeId('pkg');
      const trackingNumber = generateTrackingNumber();
      const pickup = findCityCoord(input.senderCity);
      const delivery = findCityCoord(input.recipientCity);
      const chosenDriver = input.assignedDriverId
        ? ownerDrivers.find((d) => d.id === input.assignedDriverId)
        : undefined;

      const ownerAssignedUid = asOwner && isGoogleAdmin && input.customerId ? input.customerId : firebaseUser.uid;
      const ownerAssignedEmail =
        asOwner && isGoogleAdmin && input.customerEmail
          ? input.customerEmail
          : firebaseUser.email || undefined;
      const shipmentType: ShipmentType = input.shipmentType || 'Paket';

      const parcel: ParcelRecord = {
        id,
        trackingNumber,
        customerId: ownerAssignedUid,
        ...(ownerAssignedEmail ? { customerEmail: ownerAssignedEmail } : {}),
        ...(chosenDriver
          ? {
              assignedDriverId: chosenDriver.userId || chosenDriver.id,
              assignedDriverEmail: chosenDriver.email,
              assignedDriverName: chosenDriver.fullName,
            }
          : {}),
        ...(input.agentId ? { agentId: input.agentId } : {}),
        senderName: input.senderName.trim(),
        ...(input.senderEmail ? { senderEmail: input.senderEmail.trim() } : {}),
        ...(input.senderPhone ? { senderPhone: input.senderPhone.trim() } : {}),
        senderAddress: input.senderAddress.trim(),
        ...(input.senderPostalCode ? { senderPostalCode: input.senderPostalCode.trim() } : {}),
        senderCity: input.senderCity.trim(),
        pickupLat: pickup.lat,
        pickupLng: pickup.lng,
        recipientName: input.recipientName.trim(),
        ...(input.recipientEmail ? { recipientEmail: input.recipientEmail.trim() } : {}),
        ...(input.recipientPhone ? { recipientPhone: input.recipientPhone.trim() } : {}),
        recipientAddress: input.recipientAddress.trim(),
        ...(input.recipientPostalCode ? { recipientPostalCode: input.recipientPostalCode.trim() } : {}),
        recipientCity: input.recipientCity.trim(),
        deliveryLat: delivery.lat,
        deliveryLng: delivery.lng,
        ...(typeof input.weightKg === 'number' && !Number.isNaN(input.weightKg)
          ? { weightKg: input.weightKg }
          : {}),
        ...(input.dimensions ? { dimensions: input.dimensions.trim() } : {}),
        serviceType: input.serviceType,
        shipmentType,
        ...(input.description ? { description: input.description.trim() } : {}),
        status: asOwner && input.status ? input.status : 'Registrerat',
        approvalStatus: asOwner && input.approvalStatus ? input.approvalStatus : 'Väntar',
        estimatedDelivery:
          input.estimatedDelivery ||
          new Date(Date.now() + (input.serviceType === 'Express' ? 1 : 3) * 86400 * 1000).toISOString(),
        lastLocationLabel: `${input.senderCity.trim()} · ${
          asOwner ? 'Registrerat manuellt av ägare' : 'Väntar på godkännande'
        }`,
        lastLat: pickup.lat,
        lastLng: pickup.lng,
        lastPositionSource: 'Manuell registrering',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const initEvent: TrackingEventRecord = {
        id: makeId('evt'),
        packageId: id,
        status: parcel.status,
        location: parcel.lastLocationLabel,
        comment: asOwner
          ? 'Paketet registrerades manuellt i ägarpanelen.'
          : 'Paketet registrerades av kunden och inväntar godkännande.',
        actorUid: firebaseUser.uid,
        actorName: profile?.name || firebaseUser.displayName || input.senderName,
        actorRole: asOwner ? 'owner' : 'customer',
        source: 'Manuell registrering',
        createdAt: nowIso,
      };

      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'packages', id), parcel);
        batch.set(doc(db, 'packages', id, 'events', initEvent.id), initEvent);
        batch.set(doc(db, 'publicTracking', trackingNumber), {
          trackingNumber,
          packageId: id,
          customerId: parcel.customerId,
          ...(parcel.assignedDriverEmail ? { assignedDriverEmail: parcel.assignedDriverEmail } : {}),
          status: parcel.status,
          approvalStatus: parcel.approvalStatus,
          serviceType: parcel.serviceType,
          shipmentType: parcel.shipmentType,
          originCity: parcel.senderCity,
          destinationCity: parcel.recipientCity,
          lastLocationLabel: parcel.lastLocationLabel,
          lastPositionSource: parcel.lastPositionSource,
          estimatedDelivery: parcel.estimatedDelivery,
          ...(typeof parcel.weightKg === 'number' ? { weightKg: parcel.weightKg } : {}),
          timeline: [
            {
              status: initEvent.status,
              location: initEvent.location,
              comment: initEvent.comment,
              source: initEvent.source,
              createdAt: initEvent.createdAt,
            },
          ],
          updatedAt: nowIso,
        });
        await batch.commit();
        await writeAudit('Paket registrerat', 'package', trackingNumber, `${parcel.senderCity} → ${parcel.recipientCity}`);
        await reloadCustomerData();
        if (ownerPinToken && isGoogleAdmin) await reloadOwnerData();
        showToast(`Paket registrerat! Spårningsnummer: ${trackingNumber}`);
        return parcel;
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `packages/${id}`);
      }
    },
    [firebaseUser, isGoogleAdmin, ownerDrivers, ownerPinToken, profile, reloadCustomerData, reloadOwnerData, showToast, writeAudit]
  );

  // Update status (Driver or Owner)
  const updateParcelStatus = useCallback(
    async (
      pkg: ParcelRecord,
      newStatus: PackageStatus,
      locationLabel: string,
      comment: string,
      source: PositionSource,
      coords?: { lat: number; lng: number }
    ) => {
      if (!firebaseUser) return;
      const nowIso = new Date().toISOString();
      const evt: TrackingEventRecord = {
        id: makeId('evt'),
        packageId: pkg.id,
        status: newStatus,
        location: locationLabel.trim() || pkg.lastLocationLabel,
        ...(comment.trim() ? { comment: comment.trim() } : {}),
        actorUid: firebaseUser.uid,
        actorName: profile?.name || firebaseUser.displayName || firebaseUser.email || 'Användare',
        actorRole: isGoogleAdmin && ownerPinToken ? 'owner' : 'driver',
        source,
        createdAt: nowIso,
      };

      const updated: ParcelRecord = {
        ...pkg,
        status: newStatus,
        lastLocationLabel: evt.location,
        lastPositionSource: source,
        ...(coords ? { lastLat: coords.lat, lastLng: coords.lng } : {}),
        ...(comment.trim() ? { driverComment: comment.trim() } : {}),
        updatedAt: nowIso,
      };

      try {
        await updateDoc(doc(db, 'packages', pkg.id), {
          status: newStatus,
          lastLocationLabel: updated.lastLocationLabel,
          lastPositionSource: source,
          ...(coords ? { lastLat: coords.lat, lastLng: coords.lng } : {}),
          ...(comment.trim() ? { driverComment: comment.trim() } : {}),
          updatedAt: nowIso,
        });
        await setDoc(doc(db, 'packages', pkg.id, 'events', evt.id), evt);
        await syncPublicTracking(updated, evt);
        await writeAudit('Status uppdaterad', 'package', pkg.trackingNumber, `${pkg.status} → ${newStatus} (${evt.location})`);
        await Promise.all([reloadDriverData(), reloadCustomerData(), reloadOwnerData()]);
        showToast(`Status uppdaterad till ${newStatus}.`);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `packages/${pkg.id}`);
      }
    },
    [firebaseUser, isGoogleAdmin, ownerPinToken, profile, reloadCustomerData, reloadDriverData, reloadOwnerData, showToast, syncPublicTracking, writeAudit]
  );

  const updateParcelDetails = useCallback(
    async (pkg: ParcelRecord, updates: Partial<ParcelRecord>) => {
      if (!firebaseUser || !isGoogleAdmin) return;
      const nowIso = new Date().toISOString();
      const merged: ParcelRecord = { ...pkg, ...updates, updatedAt: nowIso };
      try {
        await setDoc(doc(db, 'packages', pkg.id), merged);
        await syncPublicTracking(merged);
        await writeAudit('Paketredigering', 'package', pkg.trackingNumber, 'Paketinformation uppdaterades av ägaren.');
        await reloadOwnerData();
        showToast('Paketinformation sparad.');
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `packages/${pkg.id}`);
      }
    },
    [firebaseUser, isGoogleAdmin, reloadOwnerData, showToast, syncPublicTracking, writeAudit]
  );

  const approveOrRejectParcel = useCallback(
    async (pkg: ParcelRecord, decision: 'Godkänd' | 'Avslagen', note?: string) => {
      if (!firebaseUser || !isGoogleAdmin) return;
      const nowIso = new Date().toISOString();
      const nextStatus: PackageStatus = decision === 'Godkänd' ? 'Godkänt' : 'Leveransproblem';
      const evt: TrackingEventRecord = {
        id: makeId('evt'),
        packageId: pkg.id,
        status: nextStatus,
        location: pkg.lastLocationLabel,
        comment: note || (decision === 'Godkänd' ? 'Paketregistreringen har godkänts av ägaren.' : 'Paketregistreringen avslogs av ägaren.'),
        actorUid: firebaseUser.uid,
        actorName: profile?.name || 'Ägare POSTPOSTEN',
        actorRole: 'owner',
        source: 'Manuell registrering',
        createdAt: nowIso,
      };
      const updated: ParcelRecord = { ...pkg, approvalStatus: decision, status: nextStatus, updatedAt: nowIso };
      try {
        await updateDoc(doc(db, 'packages', pkg.id), {
          approvalStatus: decision,
          status: nextStatus,
          updatedAt: nowIso,
        });
        await setDoc(doc(db, 'packages', pkg.id, 'events', evt.id), evt);
        await syncPublicTracking(updated, evt);
        await writeAudit(`Paket ${decision.toLowerCase()}`, 'package', pkg.trackingNumber, evt.comment || '');
        await reloadOwnerData();
        showToast(`Paket ${pkg.trackingNumber}: ${decision}.`);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `packages/${pkg.id}`);
      }
    },
    [firebaseUser, isGoogleAdmin, profile, reloadOwnerData, showToast, syncPublicTracking, writeAudit]
  );

  const assignDriverToParcel = useCallback(
    async (pkg: ParcelRecord, driver: DriverRecord | null) => {
      if (!firebaseUser || !isGoogleAdmin) return;
      const nowIso = new Date().toISOString();
      const updated: ParcelRecord = {
        ...pkg,
        assignedDriverId: driver?.userId || driver?.id || '',
        assignedDriverEmail: driver?.email || '',
        assignedDriverName: driver?.fullName || '',
        updatedAt: nowIso,
      };
      try {
        await updateDoc(doc(db, 'packages', pkg.id), {
          assignedDriverId: updated.assignedDriverId,
          assignedDriverEmail: updated.assignedDriverEmail,
          assignedDriverName: updated.assignedDriverName,
          updatedAt: nowIso,
        });
        await syncPublicTracking(updated);
        await writeAudit(
          'Chaufför tilldelad',
          'package',
          pkg.trackingNumber,
          driver ? `Tilldelad ${driver.fullName}` : 'Chaufför borttagen'
        );
        await reloadOwnerData();
        showToast(driver ? `${driver.fullName} tilldelades paketet.` : 'Tilldelning borttagen.');
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `packages/${pkg.id}`);
      }
    },
    [firebaseUser, isGoogleAdmin, reloadOwnerData, showToast, syncPublicTracking, writeAudit]
  );

  const recordManualPosition = useCallback(
    async (
      pkg: ParcelRecord,
      lat: number,
      lng: number,
      locationLabel: string,
      source: PositionSource,
      note?: string
    ) => {
      if (!firebaseUser) return;
      const nowIso = new Date().toISOString();
      const pos: PackagePositionRecord = {
        id: makeId('pos'),
        packageId: pkg.id,
        lat,
        lng,
        locationLabel: locationLabel.trim(),
        source,
        ...(note?.trim() ? { note: note.trim() } : {}),
        recordedBy: profile?.name || firebaseUser.email || 'Ägare POSTPOSTEN',
        createdAt: nowIso,
      };
      const evt: TrackingEventRecord = {
        id: makeId('evt'),
        packageId: pkg.id,
        status: pkg.status,
        location: locationLabel.trim(),
        comment: note?.trim() ? `${source}: ${note.trim()}` : `Position registrerad (${source}).`,
        actorUid: firebaseUser.uid,
        actorName: profile?.name || 'Ägare POSTPOSTEN',
        actorRole: 'owner',
        source,
        createdAt: nowIso,
      };
      const updated: ParcelRecord = {
        ...pkg,
        lastLat: lat,
        lastLng: lng,
        lastLocationLabel: locationLabel.trim(),
        lastPositionSource: source,
        updatedAt: nowIso,
      };

      try {
        await updateDoc(doc(db, 'packages', pkg.id), {
          lastLat: lat,
          lastLng: lng,
          lastLocationLabel: locationLabel.trim(),
          lastPositionSource: source,
          updatedAt: nowIso,
        });
        await setDoc(doc(db, 'packages', pkg.id, 'positions', pos.id), pos);
        await setDoc(doc(db, 'packages', pkg.id, 'events', evt.id), evt);
        await syncPublicTracking(updated, evt);
        await writeAudit('Position registrerad', 'package', pkg.trackingNumber, `${locationLabel} (${lat.toFixed(4)}, ${lng.toFixed(4)}) · ${source}`);
        await reloadOwnerData();
        showToast('Ny position sparad och synkad till spårning och karta.');
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `packages/${pkg.id}/positions`);
      }
    },
    [firebaseUser, profile, reloadOwnerData, showToast, syncPublicTracking, writeAudit]
  );

  // Public tracking lookup strictly from Firestore (zero PII, zero demo fallback)
  const lookupPublicTrackingWithStatus = useCallback(
    async (
      rawTracking: string
    ): Promise<{ record: PublicTrackingRecord | null; error?: string; normalized: string }> => {
      const trackingNumber = normalizeTrackingNumber(rawTracking);
      if (!trackingNumber) return { record: null, normalized: '' };
      if (!/^[A-Z0-9_-]{6,40}$/.test(trackingNumber)) {
        return {
          record: null,
          error: 'Ogiltigt format. Ett spårningsnummer ser ut som PP-SE-2026-12345.',
          normalized: trackingNumber,
        };
      }
      try {
        const snap = await getDoc(doc(db, 'publicTracking', trackingNumber));
        if (snap.exists()) {
          return { record: snap.data() as PublicTrackingRecord, normalized: trackingNumber };
        }
        return { record: null, normalized: trackingNumber };
      } catch (err) {
        console.error('Public tracking lookup error:', err);
        return {
          record: null,
          error: 'Kunde inte hämta spårningen just nu. Kontrollera internetanslutningen och försök igen.',
          normalized: trackingNumber,
        };
      }
    },
    []
  );

  const lookupPublicTracking = useCallback(
    async (rawTracking: string): Promise<PublicTrackingRecord | null> => {
      const res = await lookupPublicTrackingWithStatus(rawTracking);
      return res.record;
    },
    [lookupPublicTrackingWithStatus]
  );

  const syncAllPublicTracking = useCallback(async (): Promise<number> => {
    if (!firebaseUser || !isGoogleAdmin) return 0;
    try {
      const [pkgSnap, pubSnap] = await Promise.all([
        getDocs(query(collection(db, 'packages'), limit(150))),
        getDocs(query(collection(db, 'publicTracking'), limit(150))),
      ]);
      const existing = new Set(pubSnap.docs.map((d) => d.id.toUpperCase()));
      const missing = pkgSnap.docs
        .map((d) => d.data() as ParcelRecord)
        .filter((p) => p.trackingNumber && !existing.has(p.trackingNumber.toUpperCase()));
      if (missing.length === 0) {
        showToast('Alla paket är redan synkade för spårning på alla enheter.');
        return 0;
      }
      const batch = writeBatch(db);
      for (const pkg of missing) {
        let timeline: PublicTrackingRecord['timeline'] = [];
        try {
          const evSnap = await getDocs(
            query(collection(db, 'packages', pkg.id, 'events'), orderBy('createdAt', 'asc'), limit(40))
          );
          timeline = evSnap.docs.map((d) => {
            const ev = d.data() as TrackingEventRecord;
            return {
              status: ev.status,
              location: ev.location,
              ...(ev.comment ? { comment: ev.comment } : {}),
              ...(ev.source ? { source: ev.source } : {}),
              createdAt: ev.createdAt,
            };
          });
        } catch {
          timeline = [];
        }
        const pubDoc: PublicTrackingRecord = {
          trackingNumber: pkg.trackingNumber,
          packageId: pkg.id,
          customerId: pkg.customerId,
          ...(pkg.assignedDriverEmail ? { assignedDriverEmail: pkg.assignedDriverEmail } : {}),
          status: pkg.status,
          approvalStatus: pkg.approvalStatus,
          ...(pkg.serviceType ? { serviceType: pkg.serviceType } : {}),
          ...(pkg.shipmentType ? { shipmentType: pkg.shipmentType } : {}),
          originCity: pkg.senderCity,
          destinationCity: pkg.recipientCity,
          lastLocationLabel: pkg.lastLocationLabel,
          lastPositionSource: pkg.lastPositionSource,
          ...(pkg.estimatedDelivery ? { estimatedDelivery: pkg.estimatedDelivery } : {}),
          ...(typeof pkg.weightKg === 'number' ? { weightKg: pkg.weightKg } : {}),
          timeline,
          updatedAt: pkg.updatedAt || pkg.createdAt,
        };
        batch.set(doc(db, 'publicTracking', pkg.trackingNumber), pubDoc);
      }
      await batch.commit();
      showToast(`${missing.length} paket synkades för spårning på mobil och dator.`);
      return missing.length;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'publicTracking');
      return 0;
    }
  }, [firebaseUser, isGoogleAdmin, showToast]);

  const fetchPackageEvents = useCallback(
    async (packageId: string): Promise<TrackingEventRecord[]> => {
      if (!firebaseUser) return [];
      try {
        const snap = await getDocs(
          query(collection(db, 'packages', packageId, 'events'), orderBy('createdAt', 'asc'), limit(60))
        );
        return snap.docs.map((d) => d.data() as TrackingEventRecord);
      } catch {
        return [];
      }
    },
    [firebaseUser]
  );

  const fetchPackagePositions = useCallback(
    async (packageId: string): Promise<PackagePositionRecord[]> => {
      if (!firebaseUser) return [];
      try {
        const snap = await getDocs(
          query(collection(db, 'packages', packageId, 'positions'), orderBy('createdAt', 'desc'), limit(40))
        );
        return snap.docs.map((d) => d.data() as PackagePositionRecord);
      } catch {
        return [];
      }
    },
    [firebaseUser]
  );

  const submitAgentApplication = useCallback(
    async (input: CreateApplicationInput) => {
      if (!firebaseUser) {
        throw new Error('Du måste logga in för att skicka en ombudsansökan.');
      }
      const nowIso = new Date().toISOString();
      const id = makeId('app');
      const appDoc: AgentApplicationRecord = {
        id,
        applicantUid: firebaseUser.uid,
        applicantType: input.applicantType,
        name: input.name.trim(),
        ...(input.orgNumber ? { orgNumber: input.orgNumber.trim() } : {}),
        contactName: input.contactName.trim(),
        email: input.email.trim(),
        phone: input.phone.trim(),
        address: input.address.trim(),
        ...(input.postalCode ? { postalCode: input.postalCode.trim() } : {}),
        city: input.city.trim(),
        ...(input.openingHours ? { openingHours: input.openingHours.trim() } : {}),
        ...(input.spaceDescription ? { spaceDescription: input.spaceDescription.trim() } : {}),
        ...(input.motivation ? { motivation: input.motivation.trim() } : {}),
        status: 'Ny ansökan',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      try {
        await setDoc(doc(db, 'agentApplications', id), appDoc);
        await writeAudit('Ombudsansökan inskickad', 'agentApplication', id, `${appDoc.name}, ${appDoc.city}`);
        await reloadCustomerData();
        if (ownerPinToken && isGoogleAdmin) await reloadOwnerData();
        showToast('Tack! Din ansökan om att bli paketombud har skickats.');
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `agentApplications/${id}`);
      }
    },
    [firebaseUser, isGoogleAdmin, ownerPinToken, reloadCustomerData, reloadOwnerData, showToast, writeAudit]
  );

  const updateApplicationStatus = useCallback(
    async (appDoc: AgentApplicationRecord, status: ApplicationStatus, ownerNote: string) => {
      if (!firebaseUser || !isGoogleAdmin) return;
      const nowIso = new Date().toISOString();
      try {
        await updateDoc(doc(db, 'agentApplications', appDoc.id), {
          status,
          ownerNote: ownerNote.trim(),
          updatedAt: nowIso,
        });
        if (status === 'Godkänd') {
          const coord = findCityCoord(appDoc.city);
          const agId = makeId('ag');
          const agent: AgentRecord = {
            id: agId,
            name: appDoc.name,
            businessType: appDoc.applicantType,
            ...(appDoc.orgNumber ? { orgNumber: appDoc.orgNumber } : {}),
            contactName: appDoc.contactName,
            phone: appDoc.phone,
            address: appDoc.address,
            postalCode: appDoc.postalCode || '',
            city: appDoc.city,
            lat: coord.lat,
            lng: coord.lng,
            openingHours: appDoc.openingHours || 'Enligt överenskommelse',
            capacity: appDoc.applicantType === 'Företag' ? 150 : 40,
            status: 'Aktiv',
            createdAt: nowIso,
          };
          await setDoc(doc(db, 'agents', agId), agent);
          await reloadAgents();
        }
        await writeAudit('Ansökan granskad', 'agentApplication', appDoc.id, `${appDoc.name} → ${status}`);
        await reloadOwnerData();
        showToast(`Ansökan markerad som: ${status}.`);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `agentApplications/${appDoc.id}`);
      }
    },
    [firebaseUser, isGoogleAdmin, reloadAgents, reloadOwnerData, showToast, writeAudit]
  );

  const addAgentManual = useCallback(
    async (agentInput: Omit<AgentRecord, 'id' | 'createdAt'>) => {
      if (!firebaseUser || !isGoogleAdmin) return;
      const id = makeId('ag');
      const coord = findCityCoord(agentInput.city);
      const docData: AgentRecord = {
        ...agentInput,
        id,
        lat: agentInput.lat ?? coord.lat,
        lng: agentInput.lng ?? coord.lng,
        createdAt: new Date().toISOString(),
      };
      try {
        await setDoc(doc(db, 'agents', id), docData);
        await writeAudit('Ombud tillagt', 'agent', id, `${docData.name}, ${docData.city}`);
        await Promise.all([reloadAgents(), reloadOwnerData()]);
        showToast(`Paketombud ${docData.name} tillagt.`);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `agents/${id}`);
      }
    },
    [firebaseUser, isGoogleAdmin, reloadAgents, reloadOwnerData, showToast, writeAudit]
  );

  const updateAgentStatus = useCallback(
    async (agentId: string, status: AgentStatus) => {
      if (!firebaseUser || !isGoogleAdmin) return;
      try {
        await updateDoc(doc(db, 'agents', agentId), { status });
        await writeAudit('Ombudsstatus ändrad', 'agent', agentId, `Ny status: ${status}`);
        await Promise.all([reloadAgents(), reloadOwnerData()]);
        showToast(`Ombudets status ändrad till ${status}.`);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `agents/${agentId}`);
      }
    },
    [firebaseUser, isGoogleAdmin, reloadAgents, reloadOwnerData, showToast, writeAudit]
  );

  const deleteAgent = useCallback(
    async (agentId: string) => {
      if (!firebaseUser || !isGoogleAdmin) return;
      try {
        await deleteDoc(doc(db, 'agents', agentId));
        await writeAudit('Ombud borttaget', 'agent', agentId, 'Ombudet raderades av ägaren.');
        await Promise.all([reloadAgents(), reloadOwnerData()]);
        showToast('Ombudet har tagits bort.');
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `agents/${agentId}`);
      }
    },
    [firebaseUser, isGoogleAdmin, reloadAgents, reloadOwnerData, showToast, writeAudit]
  );

  const addDriver = useCallback(
    async (driverInput: Omit<DriverRecord, 'id' | 'createdAt'>) => {
      if (!firebaseUser || !isGoogleAdmin) return;
      const id = makeId('drv');
      const docData: DriverRecord = {
        ...driverInput,
        id,
        createdAt: new Date().toISOString(),
      };
      try {
        await setDoc(doc(db, 'drivers', id), docData);
        await writeAudit('Chaufför tillagd', 'driver', id, `${docData.fullName} (${docData.region})`);
        await reloadOwnerData();
        showToast(`Chaufför ${docData.fullName} tillagd.`);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `drivers/${id}`);
      }
    },
    [firebaseUser, isGoogleAdmin, reloadOwnerData, showToast, writeAudit]
  );

  const assignParcelToCustomer = useCallback(
    async (pkg: ParcelRecord, customer: UserProfile) => {
      if (!firebaseUser || !isGoogleAdmin) return;
      const nowIso = new Date().toISOString();
      const updatedPkg: ParcelRecord = {
        ...pkg,
        customerId: customer.uid,
        customerEmail: customer.email,
        updatedAt: nowIso,
      };
      try {
        await updateDoc(doc(db, 'packages', pkg.id), {
          customerId: customer.uid,
          customerEmail: customer.email,
          updatedAt: nowIso,
        });
        await syncPublicTracking(updatedPkg);
        await writeAudit(
          'Paket kopplat till kundkonto',
          'package',
          pkg.trackingNumber,
          `Kopplat till ${customer.name} (${customer.email})`
        );
        await Promise.all([reloadOwnerData(), reloadCustomerData()]);
        showToast(`Paket ${pkg.trackingNumber} kopplades till ${customer.email}.`);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `packages/${pkg.id}`);
      }
    },
    [firebaseUser, isGoogleAdmin, reloadCustomerData, reloadOwnerData, showToast, syncPublicTracking, writeAudit]
  );

  const assignParcelToCustomerByTracking = useCallback(
    async (
      rawTracking: string,
      customer: UserProfile
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!firebaseUser || !isGoogleAdmin) {
        return { ok: false, error: 'Endast ägaren kan koppla paket till kundkonton.' };
      }
      const tracking = normalizeTrackingNumber(rawTracking);
      if (!/^[A-Z0-9_-]{6,40}$/.test(tracking)) {
        return {
          ok: false,
          error: 'Ange ett giltigt spårningsnummer (t.ex. PP-SE-2026-12345).',
        };
      }
      let pkg = ownerPackages.find((p) => p.trackingNumber.toUpperCase() === tracking);
      if (!pkg) {
        try {
          const snap = await getDocs(
            query(collection(db, 'packages'), where('trackingNumber', '==', tracking), limit(1))
          );
          if (!snap.empty) {
            pkg = snap.docs[0].data() as ParcelRecord;
          }
        } catch {
          return { ok: false, error: 'Kunde inte söka i databasen just nu. Försök igen.' };
        }
      }
      if (!pkg) {
        return { ok: false, error: `Inget paket hittades med spårningsnummer ${tracking}.` };
      }
      if (pkg.customerId === customer.uid) {
        return {
          ok: false,
          error: `Paket ${pkg.trackingNumber} finns redan på ${customer.email}.`,
        };
      }
      const nowIso = new Date().toISOString();
      const updatedPkg: ParcelRecord = {
        ...pkg,
        customerId: customer.uid,
        customerEmail: customer.email,
        updatedAt: nowIso,
      };
      try {
        await updateDoc(doc(db, 'packages', pkg.id), {
          customerId: customer.uid,
          customerEmail: customer.email,
          updatedAt: nowIso,
        });
        await syncPublicTracking(updatedPkg);
        await writeAudit(
          'Paket kopplat till kundkonto',
          'package',
          pkg.trackingNumber,
          `Kopplat via spårningsnummer till ${customer.name} (${customer.email})`
        );
        await Promise.all([reloadOwnerData(), reloadCustomerData()]);
        showToast(`Paket ${pkg.trackingNumber} lades till i ${customer.email}.`);
        return { ok: true };
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `packages/${pkg.id}`);
        return { ok: false, error: 'Kunde inte koppla paketet just nu.' };
      }
    },
    [firebaseUser, isGoogleAdmin, ownerPackages, reloadCustomerData, reloadOwnerData, showToast, syncPublicTracking, writeAudit]
  );

  const deleteParcel = useCallback(
    async (pkg: ParcelRecord) => {
      if (!firebaseUser || !isGoogleAdmin) return;
      try {
        await deleteDoc(doc(db, 'packages', pkg.id));
        try {
          await deleteDoc(doc(db, 'publicTracking', pkg.trackingNumber));
        } catch {
          // Non-fatal if snapshot already missing
        }
        await writeAudit(
          'Paket borttaget',
          'package',
          pkg.trackingNumber,
          `${pkg.senderCity} → ${pkg.recipientCity} togs bort av ägaren.`
        );
        await Promise.all([reloadOwnerData(), reloadCustomerData(), reloadDriverData()]);
        showToast(`Paket ${pkg.trackingNumber} har tagits bort.`);
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `packages/${pkg.id}`);
      }
    },
    [firebaseUser, isGoogleAdmin, reloadCustomerData, reloadDriverData, reloadOwnerData, showToast, writeAudit]
  );

  const addSavedPackageByTracking = useCallback(
    async (rawTracking: string): Promise<{ ok: boolean; error?: string }> => {
      if (!firebaseUser) return { ok: false, error: 'Logga in först.' };
      const tracking = normalizeTrackingNumber(rawTracking);
      if (!/^[A-Z0-9_-]{6,40}$/.test(tracking)) {
        return { ok: false, error: 'Ange ett giltigt spårningsnummer (t.ex. PP-SE-2026-12345).' };
      }
      if (customerPackages.some((p) => p.trackingNumber.toUpperCase() === tracking)) {
        return { ok: false, error: 'Det här paketet finns redan i ditt konto.' };
      }
      if (savedTrackingSnapshots.some((p) => p.trackingNumber.toUpperCase() === tracking)) {
        return { ok: false, error: 'Du följer redan det här paketet.' };
      }
      try {
        const pubSnap = await getDoc(doc(db, 'publicTracking', tracking));
        if (!pubSnap.exists()) {
          return {
            ok: false,
            error: `Inget paket hittades med spårningsnummer ${tracking}. Kontrollera numret eller be ägaren klicka "Synka spårning" i Ägarpanelen.`,
          };
        }
        const nowIso = new Date().toISOString();
        await setDoc(doc(db, 'users', firebaseUser.uid, 'savedPackages', tracking), {
          trackingNumber: tracking,
          addedAt: nowIso,
        });
        await reloadCustomerData();
        showToast(`Paket ${tracking} har lagts till i Mina paket.`);
        return { ok: true };
      } catch (err) {
        console.error('addSavedPackageByTracking error:', err);
        return { ok: false, error: 'Kunde inte lägga till paketet just nu. Kontrollera internetanslutningen och försök igen.' };
      }
    },
    [customerPackages, firebaseUser, reloadCustomerData, savedTrackingSnapshots, showToast]
  );

  const removeSavedPackage = useCallback(
    async (trackingNumber: string) => {
      if (!firebaseUser) return;
      try {
        await deleteDoc(doc(db, 'users', firebaseUser.uid, 'savedPackages', trackingNumber));
        setSavedTrackingSnapshots((prev) => prev.filter((p) => p.trackingNumber !== trackingNumber));
        showToast(`Paket ${trackingNumber} togs bort från din lista.`);
      } catch {
        showToast('Kunde inte ta bort paketet från listan.', 'error');
      }
    },
    [firebaseUser, showToast]
  );

  const toggleDriverActive = useCallback(
    async (driverId: string, active: boolean) => {
      if (!firebaseUser || !isGoogleAdmin) return;
      try {
        await updateDoc(doc(db, 'drivers', driverId), { active });
        await writeAudit('Chaufförsstatus ändrad', 'driver', driverId, active ? 'Aktiverad' : 'Inaktiverad');
        await reloadOwnerData();
        showToast(active ? 'Chaufför aktiverad.' : 'Chaufför inaktiverad.');
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `drivers/${driverId}`);
      }
    },
    [firebaseUser, isGoogleAdmin, reloadOwnerData, showToast, writeAudit]
  );

  const updateSiteTheme = useCallback(
    async (updates: {
      themeId?: SiteThemeId;
      showEffects?: boolean;
      showBanner?: boolean;
      bannerText?: string;
    }) => {
      if (!firebaseUser || !isGoogleAdmin) return;
      const nowIso = new Date().toISOString();
      const nextThemeId = updates.themeId ?? siteTheme.themeId;
      const nextShowEffects =
        typeof updates.showEffects === 'boolean' ? updates.showEffects : siteTheme.showEffects;
      const nextShowBanner =
        typeof updates.showBanner === 'boolean' ? updates.showBanner : siteTheme.showBanner;
      const nextBannerText = (
        updates.bannerText !== undefined ? updates.bannerText : siteTheme.bannerText || ''
      )
        .trim()
        .slice(0, 160);

      const payload: SiteThemeSettings = {
        themeId: nextThemeId,
        showEffects: nextShowEffects,
        showBanner: nextShowBanner,
        ...(nextBannerText ? { bannerText: nextBannerText } : {}),
        updatedAt: nowIso,
        updatedByUid: firebaseUser.uid,
      };
      try {
        await setDoc(doc(db, 'siteSettings', 'theme'), payload);
        setSiteTheme(payload);
        const label = SITE_THEME_OPTIONS.find((o) => o.id === nextThemeId)?.label || nextThemeId;
        await writeAudit('Tema ändrat', 'siteSettings', 'theme', `Aktivt tema: ${label}`);
        showToast(`Tema uppdaterat: ${label}`);
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'siteSettings/theme');
      }
    },
    [firebaseUser, isGoogleAdmin, showToast, siteTheme, writeAudit]
  );

  return (
    <PostpostenContext.Provider
      value={{
        authReady,
        firebaseUser,
        profile,
        isGoogleAdmin,
        hasAccountCode,
        accountCodeChecked,
        accountSessionToken,
        accountUnlocked,
        codeVerifiedEmail,
        codeVerifiedName,
        needsCodeSetup,
        ownerPinToken,
        ownerPinExpiresAt,
        ownerPinStatus,
        toast,
        showToast,
        clearToast,
        googleAuthError,
        clearGoogleAuthError,
        signInGoogle,
        signInGoogleRedirect,
        refreshAccountCodeStatus,
        setupAccountCode,
        verifyAccountCode,
        changeAccountCode,
        lockAccount,
        logoutAll,
        refreshOwnerPinStatus,
        setupOwnerPin,
        verifyOwnerPin,
        lockOwnerPanel,
        publicAgents,
        customerPackages,
        savedTrackingSnapshots,
        driverPackages,
        ownerPackages,
        ownerDrivers,
        ownerAgents,
        ownerApplications,
        ownerUsers,
        ownerLogs,
        myApplications,
        loadingData,
        reloadCustomerData,
        reloadDriverData,
        reloadOwnerData,
        reloadAgents,
        createParcel,
        updateParcelStatus,
        updateParcelDetails,
        approveOrRejectParcel,
        assignDriverToParcel,
        assignParcelToCustomer,
        assignParcelToCustomerByTracking,
        deleteParcel,
        addSavedPackageByTracking,
        removeSavedPackage,
        recordManualPosition,
        lookupPublicTracking,
        lookupPublicTrackingWithStatus,
        syncAllPublicTracking,
        fetchPackageEvents,
        fetchPackagePositions,
        submitAgentApplication,
        updateApplicationStatus,
        addAgentManual,
        updateAgentStatus,
        deleteAgent,
        addDriver,
        toggleDriverActive,
        siteTheme,
        updateSiteTheme,
      }}
    >
      {children}
    </PostpostenContext.Provider>
  );
};
