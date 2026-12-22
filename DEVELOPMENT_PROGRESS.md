# FocusFlow — Development Progress Log

## Summary

FocusFlow has been implemented across Phases 1–6 as a Next.js App Router static-export Progressive Web App with Firebase Authentication (Google Sign-In), Cloud Firestore real-time listeners, offline persistence, Study Planner, and Recharts Progress Dashboard.

---

## Completed Features

### Phase 1 — Project Initialization & Configuration
- Initialized Next.js (`16.5.1`), React (`19.3.1`), Tailwind CSS (`4.3.5`), Lucide React (`1.91.0`), Recharts (`3.11.3`), and Firebase SDK (`13.5.0`).
- Configured `next.config.mjs` with `output: "export"`, `trailingSlash: true`, and `images: { unoptimized: true }`.
- Configured ESLint (`eslint.config.mjs`), PostCSS (`postcss.config.mjs`), path aliases (`jsconfig.json`), `.gitignore`, and `.env.example`.
- Initialized local Git repository (`main` branch).

### Phase 2 — Frontend & UI/UX
- **Responsive Desktop & Mobile Layouts**:
  - Collapsible desktop sidebar (`src/components/layout/Sidebar.jsx`) with section counts and quick subject shortcuts.
  - Sticky top bar (`src/components/layout/TopBar.jsx`) with search, sync indicator, theme toggle, quick New Task button, and user profile menu (timezone & appearance controls).
  - Mobile bottom navigation bar + floating action button (`src/components/layout/MobileBottomNav.jsx`).
- **Theme System** (`src/context/ThemeContext.jsx`):
  - Light, Dark (charcoal `#0f1115` / `#161920` with indigo/blue accents), and System detection persisted to `localStorage`.
- **Task Management UI**:
  - `TaskModal.jsx` for creating and editing tasks (title, description, priority, deadline presets, category, study subject, subtasks).
  - `TaskCard.jsx` with completion checkbox, priority badge, overdue/today badges, category/subject pills, and expandable inline subtask checklist with progress bar.
  - `TaskListView.jsx` with real-time search, priority/status/category/subject filters, and deadline/priority/created sorting.
  - `CategoriesView.jsx` for creating, editing, deleting, and filtering color-coded categories.
  - `ConfirmDialog.jsx` for safe deletion confirmation.
- **Study Planner & Dashboard**:
  - `StudyPlannerView.jsx` with Daily Study Goals (target tracking + manual adjustments), custom Subjects CRUD, and remaining/completed study task views.
  - `DashboardView.jsx` with KPI cards, Today/Daily Goal/Completion Rate progress bars, 7-day Daily Chart, 4-week Weekly Chart (Recharts), Subject-wise progress, and Today's Focus list.

### Phase 3 & 4 — Firebase Integration & Real-Time Firestore Sync
- `src/lib/firebase.js`: Safe Firebase app, Auth (`browserLocalPersistence`), GoogleAuthProvider, and Firestore initialization with `persistentLocalCache` and `persistentMultipleTabManager`.
- `src/context/AuthContext.jsx`: Real-time auth listener, mobile redirect fallback, user profile settings sync (`timezone` defaulting to `Asia/Kolkata`), and online/offline network store.
- `src/hooks/useFirestoreCollection.js` & domain hooks (`useTasks`, `useCategories`, `useSubjects`, `useStudyGoals`): Real-time `onSnapshot(..., { includeMetadataChanges: true })` listeners with cleanup on unmount and `hasPendingWrites`/`fromCache` status reporting.
- `src/services/firestoreService.js`: Complete CRUD operations using `serverTimestamp()` and input validation (`src/utils/validation.js`).
- `firestore.rules`, `firestore.indexes.json`, and `firebase.json`: Strict owner-only Firestore security rules and Firebase Hosting configuration.

### Phase 5 — PWA & Offline Support
- `src/app/manifest.js`: Dynamic static-exported Web App Manifest (`manifest.webmanifest`) with standalone display mode and icon entries.
- `public/icons/`: Generated `192x192` and `512x512` standard and maskable PNG icons.
- `public/sw.js` & `src/components/ui/ServiceWorkerRegistrar.jsx`: App-shell caching, `/offline.html` navigation fallback, safe update prompt (`SKIP_WAITING`), and strict bypass for cross-origin/auth requests.
- `src/components/ui/InstallPromptBanner.jsx`: Handles `beforeinstallprompt` for Windows and Android installation.

---

## Pending Manual Steps (Requires User's Firebase Project)

1. Create a Firebase project on the Spark (Free) plan and register a Web App.
2. Copy `.env.example` to `.env.local` and populate your `NEXT_PUBLIC_FIREBASE_*` keys.
3. Enable **Google** as a sign-in provider in Firebase Authentication.
4. Create a Cloud Firestore database and deploy `firestore.rules` + `firestore.indexes.json` via `firebase deploy`.
5. Deploy `out/` to Firebase Hosting (`npm run build && firebase deploy`) to test HTTPS cross-device sync between Windows PC and Android phone.

---

## Technical Decisions & Notes

- **Tailwind CSS v4 + Class Dark Mode**: Used `@custom-variant dark (&:where(.dark, .dark *));` in `src/app/globals.css` so manual Light/Dark/System switching overrides OS media queries reliably.
- **System UI Font Stack**: Avoided build-time remote Google Font fetching so static builds succeed deterministically offline and load with zero font shift on mobile.
- **Timezone-Accurate Day Boundaries**: `src/utils/date.js` uses `Intl.DateTimeFormat("en-CA", { timeZone })` to compute `YYYY-MM-DD` keys in the user's configured timezone (`Asia/Kolkata` by default).
- **React 19 Compiler & Lint Compliance**: Replaced effect-based state resets with keyed modal forms and `useSyncExternalStore` for `matchMedia` and `navigator.onLine`, achieving zero ESLint errors and zero warnings.

### Phase 6 — Android PWA Motion, Calendar & Statistics, and Desktop v1.0.3 Timing Suite
- **Android PWA Micro-Interactions & Splash**: Added Android-only launch splash (`SplashController`) and lightweight view transitions without affecting the Electron widget.
- **Calendar & Advanced Statistics (Web + Android PWA)**: Added permanent task history (`scheduledDateKey`, `originalScheduledDateKey`, `completedDateKey`, `completedOnTime`, archiving, soft deletion), Month/Week Calendar, Daily/Weekly/Monthly/Yearly/Custom Statistics with Recharts, and Spark-plan `dailyStats` caching.
- **Windows Electron Desktop Widget (`v1.0.3`)**:
  - Added desktop-exclusive **Tasks / Stopwatch / Timer** three-tab navigation (`src/components/widget/DesktopWidget.jsx`, `DesktopTimerTools.jsx`) and compact title bar active readout.
  - Added `electron/timerManager.js` backed by wall-clock timestamps, `powerMonitor` sleep/wake reconciliation, non-focus-stealing Windows `Notification` alerts, duplicate-completion guards, Web Audio chimes (`src/utils/desktopSound.js`), and local `userData/timers-state.json` persistence while keeping existing always-on-top and native adaptive transparency controllers unchanged.
