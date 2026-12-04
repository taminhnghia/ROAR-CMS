import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
  doc,
  getDocFromServer,
  type Firestore,
  type FirestoreSettings,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

export const app = initializeApp(firebaseConfig);

const firestoreDatabaseId = (
  firebaseConfig as { firestoreDatabaseId?: string }
).firestoreDatabaseId;

const isEmbeddedIframe = (() => {
  try {
    return typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    return true;
  }
})();

function createFirestoreInstance(): Firestore {
  const settings: FirestoreSettings & { useFetchStreams?: boolean } = {
    // Force HTTP long-polling (and disable Fetch streaming) so Firestore never hangs for 10s
    // behind proxies, VPNs, ISP middleboxes, or sandboxed preview iframes.
    experimentalForceLongPolling: true,
    useFetchStreams: false,
    localCache: isEmbeddedIframe
      ? memoryLocalCache()
      : persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
  };

  try {
    return firestoreDatabaseId
      ? initializeFirestore(app, settings, firestoreDatabaseId)
      : initializeFirestore(app, settings);
  } catch {
    // Fallback if already initialized or IndexedDB is unavailable (e.g. private browsing)
    try {
      const fallbackSettings: FirestoreSettings & { useFetchStreams?: boolean } = {
        experimentalForceLongPolling: true,
        useFetchStreams: false,
        localCache: memoryLocalCache(),
      };
      return firestoreDatabaseId
        ? initializeFirestore(app, fallbackSettings, firestoreDatabaseId)
        : initializeFirestore(app, fallbackSettings);
    } catch {
      return firestoreDatabaseId ? getFirestore(app, firestoreDatabaseId) : getFirestore(app);
    }
  }
}

export const db = createFirestoreInstance();

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/gmail.send',
] as const;

export const auth = getAuth(app);

// Basic Google Sign-In provider (no sensitive Workspace scopes requested during initial login)
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Dedicated Workspace provider (requests Calendar & Gmail scopes on-demand)
export const workspaceProvider = new GoogleAuthProvider();
WORKSPACE_SCOPES.forEach((scope) => workspaceProvider.addScope(scope));
workspaceProvider.setCustomParameters({ prompt: 'consent select_account' });

// In-memory only OAuth access token cache (never stored in localStorage/sessionStorage)
let cachedWorkspaceAccessToken: string | null = null;
const tokenListeners = new Set<(token: string | null) => void>();

export function setWorkspaceAccessToken(token: string | null) {
  cachedWorkspaceAccessToken = token;
  tokenListeners.forEach((cb) => cb(token));
}

export function getWorkspaceAccessToken(): string | null {
  return cachedWorkspaceAccessToken;
}

export function subscribeWorkspaceToken(cb: (token: string | null) => void): () => void {
  tokenListeners.add(cb);
  cb(cachedWorkspaceAccessToken);
  return () => {
    tokenListeners.delete(cb);
  };
}

// Clear in-memory Workspace token automatically on sign-out
onAuthStateChanged(auth, (user) => {
  if (!user) {
    setWorkspaceAccessToken(null);
  }
});

/**
 * Prompts Google Sign-In popup requesting Calendar & Gmail permissions and caches the token in memory.
 */
export async function connectGoogleWorkspace(): Promise<string> {
  const result = await signInWithPopup(auth, workspaceProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('Không lấy được quyền truy cập Google Calendar/Gmail. Vui lòng thử lại.');
  }
  setWorkspaceAccessToken(credential.accessToken);
  return credential.accessToken;
}

export const BOOTSTRAPPED_ADMIN_EMAIL = 'taminhnghia.com@gmail.com';
export const BOOTSTRAPPED_ADMIN_EMAILS = [
  'taminhnghia.com@gmail.com',
  'roarcoffee.vn@gmail.com',
];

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
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return;
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

testConnection();
