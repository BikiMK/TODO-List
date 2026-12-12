import { getApp, getApps, initializeApp } from "firebase/app";
import {
  GoogleAuthProvider,
  browserLocalPersistence,
  getAuth,
  setPersistence,
} from "firebase/auth";
import {
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
} from "firebase/firestore";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "",
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "",
};

function hasValidConfig(config) {
  const requiredKeys = [
    "apiKey",
    "authDomain",
    "projectId",
    "messagingSenderId",
    "appId",
  ];
  return requiredKeys.every((key) => {
    const val = config[key];
    return typeof val === "string" && val.trim().length > 0 && !val.includes("your_");
  });
}

export const isFirebaseConfigured = hasValidConfig(firebaseConfig);

const GLOBAL_KEY = "__focusflowFirebase";

function initClientFirebase() {
  if (typeof window === "undefined" || !isFirebaseConfigured) {
    return { app: null, auth: null, db: null, googleProvider: null };
  }

  if (globalThis[GLOBAL_KEY]?.db && globalThis[GLOBAL_KEY]?.auth) {
    return globalThis[GLOBAL_KEY];
  }

  const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  const auth = getAuth(app);
  setPersistence(auth, browserLocalPersistence).catch(() => {
    // Fallback gracefully if storage persistence is restricted
  });

  const googleProvider = new GoogleAuthProvider();
  googleProvider.setCustomParameters({ prompt: "select_account" });

  let db = null;
  try {
    // Firebase v9.22+ / v13 enables experimentalAutoDetectLongPolling by default
    // while preserving persistentLocalCache and multi-tab synchronization.
    db = initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    });
  } catch {
    try {
      db = getFirestore(app);
    } catch {
      db = initializeFirestore(app, {
        localCache: memoryLocalCache(),
      });
    }
  }

  const instances = { app, auth, db, googleProvider };
  globalThis[GLOBAL_KEY] = instances;
  return instances;
}

const { app, auth, db, googleProvider } = initClientFirebase();

export { app, auth, db, googleProvider };
