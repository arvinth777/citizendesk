/// <reference types="vite/client" />
import { initializeApp, FirebaseApp } from "firebase/app";
import {
  getAuth,
  Auth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  signInAnonymously,
  onAuthStateChanged,
  User,
} from "firebase/auth";
import {
  getFirestore,
  Firestore,
  doc,
  getDocFromServer,
} from "firebase/firestore";
import { getMessaging, getToken, Messaging } from "firebase/messaging";

type FirebaseConfig = {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
  firestoreDatabaseId?: string;
};

const configModules = import.meta.glob<{ default: FirebaseConfig }>(
  "../../firebase-applet-config.json",
  { eager: true }
);
const firebaseConfig: FirebaseConfig | undefined =
  Object.values(configModules)[0]?.default;

export const isFirebaseConfigured = Boolean(
  firebaseConfig &&
    firebaseConfig.apiKey &&
    firebaseConfig.projectId &&
    firebaseConfig.projectId !== "remixed-project-id"
);

export const SCOPES = ["https://www.googleapis.com/auth/gmail.send"] as const;

export const ADMIN_EMAILS = [
  "arvinth273@gmail.com",
  "test@citizendesk.dev",
];

export function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return ADMIN_EMAILS.includes(email.toLowerCase());
}

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  };
}

let appInstance: FirebaseApp | null = null;
let dbInstance: Firestore | null = null;
let authInstance: Auth | null = null;
let messagingInstance: Messaging | null = null;

if (isFirebaseConfigured && firebaseConfig) {
  appInstance = initializeApp(firebaseConfig);
  dbInstance =
    firebaseConfig.firestoreDatabaseId &&
    firebaseConfig.firestoreDatabaseId !== "(default)"
      ? getFirestore(appInstance, firebaseConfig.firestoreDatabaseId)
      : getFirestore(appInstance);
  authInstance = getAuth(appInstance);

  try {
    messagingInstance =
      typeof window !== "undefined" && "Notification" in window
        ? getMessaging(appInstance)
        : null;
  } catch (e) {
    console.warn("Firebase messaging initialization failed:", e);
  }
}

export const db = dbInstance as Firestore;
export const auth = authInstance as Auth;
export const googleProvider = new GoogleAuthProvider();
SCOPES.forEach((scope) => googleProvider.addScope(scope));
export const messaging = messagingInstance;

// In-memory cache only for Workspace OAuth access token (never stored in web storage)
let cachedGmailAccessToken: string | null = null;
let isSigningIn = false;

if (authInstance) {
  onAuthStateChanged(authInstance, (currentUser: User | null) => {
    if (!currentUser && !isSigningIn) {
      cachedGmailAccessToken = null;
    }
  });
}

export function getGmailAccessToken(): string | null {
  return cachedGmailAccessToken;
}

export function clearGmailAccessToken(): void {
  cachedGmailAccessToken = null;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid,
      email: auth?.currentUser?.email,
      emailVerified: auth?.currentUser?.emailVerified,
      isAnonymous: auth?.currentUser?.isAnonymous,
      tenantId: auth?.currentUser?.tenantId,
      providerInfo:
        auth?.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
    operationType,
    path,
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<boolean> {
  if (!db) return false;
  try {
    await getDocFromServer(doc(db, "test", "connection"));
    return true;
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes("the client is offline")
    ) {
      console.error(
        "Firestore connectivity check failed: client is offline. Verify Firebase configuration."
      );
    }
    return false;
  }
}

if (typeof window !== "undefined" && isFirebaseConfigured) {
  testFirestoreConnection();
}

export const requestNotificationPermission = async () => {
  if (!messaging) return null;
  try {
    const permission = await Notification.requestPermission();
    if (permission === "granted") {
      const currentToken = await getToken(messaging, {
        vapidKey:
          "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHB8FL8eGkz3IGhM",
      });
      return currentToken;
    }
  } catch (e) {
    console.error("FCM Permission error", e);
  }
  return null;
};

export const loginWithGoogle = async (): Promise<{
  user: User;
  accessToken: string | null;
}> => {
  if (!auth) {
    throw new Error("Firebase is not configured. Use Demo Mode.");
  }
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, googleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    cachedGmailAccessToken = credential?.accessToken || null;
    return { user: result.user, accessToken: cachedGmailAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const connectGmailAccess = async (): Promise<{
  email: string | null;
  accessToken: string;
}> => {
  const { user, accessToken } = await loginWithGoogle();
  if (!accessToken) {
    throw new Error(
      "Could not obtain Gmail sending permission. Please try signing in with Google again."
    );
  }
  return { email: user.email, accessToken };
};

export const logout = async () => {
  cachedGmailAccessToken = null;
  if (!auth) return;
  try {
    await signOut(auth);
  } catch (error) {
    console.error("Logout failed", error);
  }
};

export const loginAnonymously = async () => {
  if (!auth) {
    throw new Error("Firebase is not configured.");
  }
  await signInAnonymously(auth);
};
