import { Capacitor } from '@capacitor/core';
import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  persistentSingleTabManager,
  type Firestore,
} from 'firebase/firestore';

const ENV_VARS = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined,
};

export const missingFirebaseVars: string[] = [
  !ENV_VARS.apiKey && 'VITE_FIREBASE_API_KEY',
  !ENV_VARS.authDomain && 'VITE_FIREBASE_AUTH_DOMAIN',
  !ENV_VARS.projectId && 'VITE_FIREBASE_PROJECT_ID',
  !ENV_VARS.storageBucket && 'VITE_FIREBASE_STORAGE_BUCKET',
  !ENV_VARS.messagingSenderId && 'VITE_FIREBASE_MESSAGING_SENDER_ID',
  !ENV_VARS.appId && 'VITE_FIREBASE_APP_ID',
].filter(Boolean) as string[];

export const isFirebaseConfigured = missingFirebaseVars.length === 0;

let app: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;

if (isFirebaseConfigured) {
  app = initializeApp({
    apiKey: ENV_VARS.apiKey,
    authDomain: ENV_VARS.authDomain,
    projectId: ENV_VARS.projectId,
    storageBucket: ENV_VARS.storageBucket,
    messagingSenderId: ENV_VARS.messagingSenderId,
    appId: ENV_VARS.appId,
  });
  authInstance = getAuth(app);
  try {
    // Capacitor Android WebView runs as a single tab — singleTabManager avoids lock contention
    // while web browsers get persistentMultipleTabManager.
    dbInstance = initializeFirestore(app, {
      experimentalForceLongPolling: true,
      ignoreUndefinedProperties: true,
      localCache: persistentLocalCache({
        tabManager: Capacitor.isNativePlatform()
          ? persistentSingleTabManager({})
          : persistentMultipleTabManager(),
      }),
    });
  } catch {
    try {
      dbInstance = initializeFirestore(app, {
        experimentalForceLongPolling: true,
        ignoreUndefinedProperties: true,
      });
    } catch {
      dbInstance = getFirestore(app);
    }
  }
}

export const firebaseApp = app;
export const auth = authInstance;
export const db = dbInstance;

export function getFirebaseProjectId(): string {
  return ENV_VARS.projectId || 'morsiv-app';
}

export function isFirebaseReady(): boolean {
  return Boolean(auth && db);
}
