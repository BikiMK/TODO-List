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
  GoogleAuthProvider,
  getRedirectResult,
  onAuthStateChanged,
  signInWithCredential,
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
  signInWithGoogleIdToken: async () => false,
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

function formatAuthError(error, fallbackMessage) {
  const code = error?.code || "";
  const hostname =
    typeof window !== "undefined" ? window.location.hostname : "this domain";

  switch (code) {
    case "auth/configuration-not-found":
      return "Firebase Authentication is not configured for this project (auth/configuration-not-found). In Firebase Console, open Build -> Authentication, click 'Get started' to initialize Authentication, enable the Google sign-in provider, and verify your .env.local Firebase keys match your Web App.";
    case "auth/operation-not-allowed":
      return "Google Sign-In is disabled for this Firebase project (auth/operation-not-allowed). In Firebase Console, open Build -> Authentication -> Sign-in method, enable Google, choose a support email, and save.";
    case "auth/unauthorized-domain":
      return `This domain (${hostname}) is not authorized for Firebase sign-in (auth/unauthorized-domain). Add "${hostname}" in Firebase Console -> Build -> Authentication -> Settings -> Authorized domains.`;
    case "auth/popup-blocked":
      return "The Google sign-in popup was blocked by your browser (auth/popup-blocked). Please allow popups for this site and try again.";
    case "auth/network-request-failed":
      return "Network error while contacting Firebase Authentication (auth/network-request-failed). Check your internet connection and try again.";
    case "auth/invalid-api-key":
    case "auth/app-not-authorized":
      return `Firebase Web App configuration is invalid or unauthorized (${code}). Verify your NEXT_PUBLIC_FIREBASE_* values in .env.local against Firebase Console -> Project Settings.`;
    default:
      return error?.message || fallbackMessage;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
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
      let active = true;
      queueMicrotask(() => {
        if (active) {
          setLoading(false);
        }
      });
      return () => {
        active = false;
      };
    }

    // Handle redirect sign-in results on mobile browsers if popup fell back to redirect
    getRedirectResult(auth).catch((err) => {
      if (err?.code && err.code !== "auth/no-auth-event") {
        setAuthError(
          formatAuthError(err, "Google sign-in redirect failed.")
        );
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
        setAuthError(
          formatAuthError(error, "Authentication listener error.")
        );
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
        "Firebase is not configured. Copy .env.example to .env.local, add your NEXT_PUBLIC_FIREBASE_* keys from Firebase Console -> Project Settings, and restart the server."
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
        try {
          await signInWithRedirect(auth, googleProvider);
        } catch (redirectErr) {
          const errorToReport =
            err?.code === "auth/popup-blocked" &&
            redirectErr?.code ===
              "auth/operation-not-supported-in-this-environment"
              ? err
              : redirectErr;
          setAuthError(
            formatAuthError(
              errorToReport,
              "Failed to sign in with Google via redirect."
            )
          );
        }
      } else if (err?.code !== "auth/popup-closed-by-user") {
        setAuthError(formatAuthError(err, "Failed to sign in with Google."));
      }
    }
  }, []);

  const signInWithGoogleIdToken = useCallback(async (idToken) => {
    if (!isFirebaseConfigured || !auth) {
      setAuthError(
        "Firebase is not configured. Copy .env.example to .env.local, add your NEXT_PUBLIC_FIREBASE_* keys from Firebase Console -> Project Settings, and restart the server."
      );
      return false;
    }
    if (!idToken || typeof idToken !== "string") {
      setAuthError("Missing Google ID token from desktop sign-in.");
      return false;
    }

    setAuthError(null);
    try {
      const credential = GoogleAuthProvider.credential(idToken);
      await signInWithCredential(auth, credential);
      return true;
    } catch (err) {
      setAuthError(formatAuthError(err, "Failed to sign in with Google."));
      return false;
    }
  }, []);

  const logout = useCallback(async () => {
    if (!auth) return;
    setAuthError(null);
    try {
      await firebaseSignOut(auth);
    } catch (err) {
      setAuthError(formatAuthError(err, "Failed to sign out."));
    }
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
      signInWithGoogleIdToken,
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
      signInWithGoogleIdToken,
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
