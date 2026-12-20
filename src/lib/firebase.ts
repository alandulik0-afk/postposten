import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, browserLocalPersistence, setPersistence } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
setPersistence(auth, browserLocalPersistence).catch(() => {
  // Browser may disallow persistence (e.g. strict private mode); Firebase falls back to memory/session automatically.
});
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const FIREBASE_AUTH_DOMAIN = firebaseConfig.authDomain;
export const OWNER_BOOTSTRAP_EMAIL = 'yt.alan@outlook.com';

export interface GoogleAuthDiagnostic {
  code: string;
  message: string;
  canUseRedirect: boolean;
  hostname: string;
}

export function isCrossOriginIframe(): boolean {
  try {
    return window.self !== window.top && Boolean(window.top && window.top.location.origin !== window.location.origin);
  } catch {
    // Accessing window.top.location.origin throws SecurityError when cross-origin
    return true;
  }
}

export function mapGoogleAuthError(err: unknown): GoogleAuthDiagnostic {
  const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
  const rawCode =
    typeof err === 'object' && err !== null && 'code' in err && typeof (err as { code: unknown }).code === 'string'
      ? (err as { code: string }).code
      : '';

  switch (rawCode) {
    case 'auth/popup-closed-by-user':
      return {
        code: rawCode,
        message: 'Inloggningsfönstret stängdes innan inloggningen blev klar. Försök igen eller använd omdirigering.',
        canUseRedirect: true,
        hostname,
      };
    case 'auth/cancelled-popup-request':
      return {
        code: rawCode,
        message: 'Ett tidigare Google-fönster avbröts. Klicka en gång till för att försöka igen.',
        canUseRedirect: true,
        hostname,
      };
    case 'auth/popup-blocked':
      return {
        code: rawCode,
        message:
          'Webbläsaren blockerade Google-popupfönstret. Använd "Fortsätt med omdirigering" nedan eller tillåt popup-fönster i Edge/Chrome.',
        canUseRedirect: true,
        hostname,
      };
    case 'auth/operation-not-supported-in-this-environment':
    case 'auth/web-storage-unsupported':
      return {
        code: rawCode,
        message:
          'Den här webbläsarmiljön stöder inte popup-inloggning fullt ut. Prova "Fortsätt med omdirigering" nedan eller öppna sidan direkt i Chrome/Edge.',
        canUseRedirect: true,
        hostname,
      };
    case 'auth/unauthorized-domain':
      return {
        code: rawCode,
        message: `Domänen "${hostname}" är inte godkänd för Google-inloggning i Firebase. Lägg till "${hostname}" under Firebase Console → Authentication → Settings → Authorized domains.`,
        canUseRedirect: false,
        hostname,
      };
    case 'auth/operation-not-allowed':
      return {
        code: rawCode,
        message:
          'Google-inloggning är inte aktiverad i Firebase Console (Authentication → Sign-in method → Google).',
        canUseRedirect: false,
        hostname,
      };
    case 'auth/network-request-failed':
      return {
        code: rawCode,
        message:
          'Nätverksfel mot Google/Firebase. Kontrollera internetanslutningen och att Microsoft Edge/Chrome spårningsskydd eller annonsblockerare inte stoppar Google-inloggning.',
        canUseRedirect: true,
        hostname,
      };
    case 'auth/account-exists-with-different-credential':
      return {
        code: rawCode,
        message: 'E-postadressen är redan kopplad till en annan inloggningsmetod.',
        canUseRedirect: false,
        hostname,
      };
    case 'auth/internal-error':
      return {
        code: rawCode,
        message:
          'Google-inloggningen stoppades av ett internt fel (ofta tredje parts cookies eller spårningsskydd i Edge/Chrome). Prova "Fortsätt med omdirigering" nedan.',
        canUseRedirect: true,
        hostname,
      };
    default: {
      const detail = rawCode || (err instanceof Error ? err.message : 'okänt fel');
      return {
        code: rawCode || 'unknown',
        message: `Kunde inte logga in med Google (${detail}). Prova "Fortsätt med omdirigering" eller kontrollera att popup-fönster tillåts.`,
        canUseRedirect: true,
        hostname,
      };
    }
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
    return false;
  }
}
