"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
} from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import {
  auth,
  db,
  googleProvider,
  isFirebaseConfigured,
} from "@/lib/firebase";
import {
  ensureUserProfile,
  updateUserSettings,
} from "@/services/firestoreService";
import { DEFAULT_TIMEZONE } from "@/utils/date";

const AuthContext = createContext({
  user: null,
  loading: true,
  authError: null,
  isConfigured: false,
  timezone: DEFAULT_TIMEZONE,
  isOnline: true,
  signInWithGoogle: async () => {},
  logout: async () => {},
  setTimezone: async () => {},
  clearAuthError: () => {},
});

function subscribeOnlineStatus(callback) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function getOnlineSnapshot() {
  if (typeof navigator === "undefined") return true;
  return navigator.onLine;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(
    () => isFirebaseConfigured && Boolean(auth)
  );
  const [authError, setAuthError] = useState(null);
  const [timezonePref, setTimezonePref] = useState({
    userId: null,
    value: DEFAULT_TIMEZONE,
  });

  const isOnline = useSyncExternalStore(
    subscribeOnlineStatus,
    getOnlineSnapshot,
    () => true
  );

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      return;
    }

    // Handle redirect sign-in results on mobile browsers if popup fell back to redirect
    getRedirectResult(auth).catch((err) => {
      if (err?.code && err.code !== "auth/no-auth-event") {
        setAuthError(err.message || "Google sign-in redirect failed.");
      }
    });

    const unsubscribe = onAuthStateChanged(
      auth,
      (firebaseUser) => {
        setUser(firebaseUser);
        setLoading(false);
        if (firebaseUser) {
          ensureUserProfile(firebaseUser, DEFAULT_TIMEZONE).catch(() => {
            // Non-blocking: offline login still works from local cache
          });
        }
      },
      (error) => {
        setAuthError(error.message || "Authentication listener error.");
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  const userId = user?.uid || null;

  // Subscribe to user profile settings (timezone preference)
  useEffect(() => {
    if (!userId || !db) {
      return;
    }

    const settingsRef = doc(db, "users", userId, "profile", "settings");
    const unsubscribe = onSnapshot(
      settingsRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          if (data?.timezone) {
            setTimezonePref({ userId, value: data.timezone });
          }
        }
      },
      () => {
        // Keep default timezone on transient read failure
      }
    );

    return () => unsubscribe();
  }, [userId]);

  const timezone =
    userId && timezonePref.userId === userId
      ? timezonePref.value
      : DEFAULT_TIMEZONE;

  const signInWithGoogle = useCallback(async () => {
    if (!isFirebaseConfigured || !auth || !googleProvider) {
      setAuthError(
        "Firebase is not configured. Add your NEXT_PUBLIC_FIREBASE_* keys to .env.local."
      );
      return;
    }

    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      if (
        err?.code === "auth/popup-blocked" ||
        err?.code === "auth/operation-not-supported-in-this-environment"
      ) {
        await signInWithRedirect(auth, googleProvider);
      } else if (err?.code !== "auth/popup-closed-by-user") {
        setAuthError(err.message || "Failed to sign in with Google.");
      }
    }
  }, []);

  const logout = useCallback(async () => {
    if (!auth) return;
    setAuthError(null);
    await firebaseSignOut(auth);
  }, []);

  const setTimezone = useCallback(
    async (nextTimezone) => {
      setTimezonePref({ userId, value: nextTimezone });
      if (userId && isFirebaseConfigured) {
        await updateUserSettings(userId, { timezone: nextTimezone });
      }
    },
    [userId]
  );

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const value = useMemo(
    () => ({
      user,
      loading,
      authError,
      isConfigured: isFirebaseConfigured,
      timezone,
      isOnline,
      signInWithGoogle,
      logout,
      setTimezone,
      clearAuthError,
    }),
    [
      user,
      loading,
      authError,
      timezone,
      isOnline,
      signInWithGoogle,
      logout,
      setTimezone,
      clearAuthError,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
