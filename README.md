# FocusFlow — Cross-Platform To-Do List & Study Planner

FocusFlow is a modern, minimalist personal productivity and study planner Progressive Web App (PWA) designed for seamless real-time synchronization between Windows PCs and Android mobile devices using the same Google account.

It runs completely within **Firebase free-tier (Spark Plan)** limits with zero paid APIs or subscriptions.

---

## Features

### Authentication & Data Isolation
- **Google Sign-In** via Firebase Authentication (with automatic popup-to-redirect fallback for mobile browsers).
- **Persistent login sessions** across browser restarts (`browserLocalPersistence`).
- **User profile menu** displaying display name, email, avatar, theme selector, configurable timezone (defaults to `Asia/Kolkata`), and logout.
- **Strict user isolation**: every task, category, subject, and study goal is scoped under `users/{userId}/` and protected by Firestore security rules.
- Unauthenticated users are automatically redirected to `/login/`.

### Task Management
- Create, edit, and delete tasks (with confirmation dialog).
- Mark tasks complete or incomplete with timestamp tracking (`completedAt`).
- Task titles, multi-line descriptions/notes, deadlines, and priority levels (**High**, **Medium**, **Low** with icon + color + text labels).
- Custom color-coded **Categories** (personal, work, errands, etc.) that coexist alongside academic study subjects.
- **Subtasks** with individual checkboxes and live completion progress bar.
- Real-time search across titles, descriptions, and subtask items.
- Multi-facet filtering (priority, status, category, subject) and sorting (deadline, priority, creation date).

### Task Organization
- **Dashboard**: Real-time metrics, daily/weekly completion charts, subject progress, and today's focus list.
- **Today**: Tasks due today in your configured timezone.
- **Upcoming**: Pending tasks scheduled for future dates.
- **All Tasks**: Unified view of every academic and personal task.
- **Overdue**: Incomplete tasks past their deadline.
- **Completed**: Archive of completed tasks.
- **Study Goals**: Dedicated study planner, daily goals, and subject management.
- **Categories**: Custom category management and category-filtered task view.

### Study Planner
- Create, track, and delete **Daily Study Goals** (tracks completed tasks on today's date automatically or via manual +/- adjustments).
- Create, edit, and delete custom **Subjects** with color tags.
- Track subject-wise completion percentages and completed vs. remaining study tasks.

### Progress Dashboard
- Live metrics computed directly from Cloud Firestore data (no hardcoded values):
  - Total tasks, Completed tasks, Pending tasks, Overdue tasks
  - Today's completion percentage
  - Daily study goal completion
  - Overall completion rate
  - Subject-wise progress bars
  - 7-day **Daily Task Completion Chart** (Recharts)
  - 4-week **Weekly Task Completion Chart** (Recharts)

### Real-Time Sync & Offline PWA
- Bidirectional **Cloud Firestore `onSnapshot()`** real-time listeners with automatic listener cleanup on unmount/sign-out.
- **Firestore persistent local cache** (`persistentLocalCache` + `persistentMultipleTabManager`) so offline edits persist and synchronize automatically once connectivity returns.
- **Sync status indicator** in the top bar: `Synced`, `Syncing`, `Cached`, or `Offline`.
- **Installable PWA** with web app manifest, standard + maskable PNG icons, service worker app-shell caching, `/offline.html` fallback, and safe update prompts.
- Service worker explicitly bypasses external origins and authentication URLs so sensitive auth responses are never cached.
- **Light / Dark / System** theme support with persistent preference and charcoal dark mode.

---

## Technology Stack

- **Frontend**: Next.js 16 (App Router, Static Export)
- **UI**: React 19, Tailwind CSS v4, Lucide React
- **Charts**: Recharts
- **Backend & Database**: Firebase Authentication (Google), Cloud Firestore
- **Hosting**: Firebase Hosting (Static Export `out/`)
- **PWA**: Web App Manifest + Custom Service Worker (`public/sw.js`)

---

## Database Structure

```text
users/
  {userId}/
    profile/
      settings        # { displayName, email, photoURL, timezone, updatedAt }
    tasks/
      {taskId}        # { title, description, categoryId, subjectId, priority, completed, dueDate, subtasks, createdAt, updatedAt, completedAt }
    categories/
      {categoryId}    # { name, color, createdAt, updatedAt }
    subjects/
      {subjectId}     # { name, color, createdAt, updatedAt }
    studyGoals/
      {goalId}        # { title, targetCount, subjectId, dateKey, manualProgress, createdAt, updatedAt }
```

---

## Installation & Local Development

### 1. Clone and Install Dependencies

```bash
git clone <your-github-repo-url>
cd focusflow
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env.local`:

```bash
cp .env.example .env.local
```

Fill in the Firebase Web App values in `.env.local`:

```env
NEXT_PUBLIC_FIREBASE_API_KEY=...
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=your-project-id
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=your-project.firebasestorage.app
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=...
NEXT_PUBLIC_FIREBASE_APP_ID=...
NEXT_PUBLIC_DEFAULT_TIMEZONE=Asia/Kolkata
```

> **Security note**: Never commit `.env.local` to Git. It is already ignored in `.gitignore`.

### 3. Firebase Console Setup (Manual Steps Required)

1. Go to [Firebase Console](https://console.firebase.google.com/) and create a project (Spark / Free plan — no billing required).
2. **Register a Web App** (`</>` icon) in Project Settings to obtain your `firebaseConfig` values for `.env.local`.
3. **Initialize Firebase Authentication & Enable Google Sign-In**:
   - Navigate to **Build → Authentication** and click **Get started** if Authentication has not been initialized yet (skipping this step causes `auth/configuration-not-found`).
   - Open **Sign-in method**, click **Add new provider → Google**, toggle **Enable**, choose a **Project support email**, and click **Save**.
   - Under **Authentication → Settings → Authorized domains**, verify `localhost` (and `127.0.0.1` if used locally) as well as your Firebase Hosting domains (`<project-id>.web.app`, `<project-id>.firebaseapp.com`) are listed.
   - Verify the values in `.env.local` match your Firebase Project Settings → Your apps → Web app config, then restart `npm run dev` (or re-run `npm run build`).
4. **Create Cloud Firestore**:
   - Navigate to **Build → Firestore Database → Create database**.
   - Select **Production mode** and choose a nearby region (e.g., `asia-south1` for India).
5. **Deploy Security Rules & Indexes**:
   - Rules are defined in `firestore.rules` and indexes in `firestore.indexes.json`.
   - Deploy them via Firebase CLI (see below) or paste `firestore.rules` into **Firestore Database → Rules**.

### 4. Run Locally

```bash
npm run dev
```

Open `http://localhost:3000`.

### 5. Lint & Build Static Export

```bash
npm run lint
npm run build
```

Static output is generated in `out/`.

---

## Windows Desktop Task Widget (Electron)

FocusFlow includes a lightweight Windows desktop widget (`320×400` default, resizable down to `260px` wide) at the `/widget` route with always-on-top pinning (enabled by default), adaptive native window transparency (100% focused/hovered, 55% unfocused by default, configurable 30%–100%), system tray minimize/restore, startup launch option, window position/size persistence, and real-time Cloud Firestore synchronization.

Exclusive to the Windows Electron desktop application (`v1.0.3+`):
- **Three-tab compact bar** (`Tasks`, `Stopwatch`, `Timer`) and a compact title bar active timer/stopwatch indicator when viewing `Tasks`.
- **Stopwatch**: `HH:MM:SS` display, start/pause/resume/reset, split + cumulative lap history, and clear-laps control, accurately tracked in the Electron main process across tabs, minimization, tray hiding, and Windows sleep/wake.
- **Countdown Timer**: Customizable `HH:MM:SS` duration, quick presets (`5m`, `15m`, `25m`, `30m`, `45m`, `60m`), `+1m` / `+5m` live extensions, slim progress indicator, Web Audio alarm chime, Windows desktop notification (without stealing focus), mute toggle, and dismiss alarm controls. All stopwatch/timer state persists locally in Electron `userData` (`timers-state.json`) and is never written to Cloud Firestore.

### Desktop Development

```bash
npm run desktop:dev
```

This starts (or reuses) the Next.js dev server and opens the Electron widget window at `/widget/`.

### Build Windows Installer (`.exe`)

```bash
npm run desktop:build
```

- Builds the static Next.js export (`out/`), generates Windows `.ico` / tray icons in `electron/assets/`, and packages an NSIS Windows installer inside **`dist-electron/`** (`dist-electron/FocusFlow Widget Setup 1.0.3.exe`).
- The packaged application runs an embedded loopback static server for `out/` and works independently of `npm run dev`.

### Desktop Google OAuth Setup (Manual Step)

To sign in from the desktop widget via your external system browser:

1. Open **Firebase Console → Build → Authentication → Sign-in method → Google → Web SDK configuration** and copy your **Web client ID**.
2. In **Google Cloud Console → APIs & Services → Credentials**, open that OAuth 2.0 Client ID and add the authorized redirect URI:
   ```text
   http://localhost:45892/oauth/callback
   ```
3. Either set `NEXT_PUBLIC_GOOGLE_OAUTH_CLIENT_ID` in `.env.local` before running `npm run desktop:build`, or click **Set up Desktop Google OAuth** inside the widget sign-in card to save the Client ID locally using Windows OS encryption (`safeStorage`).

---

## Firestore Security Rules

FocusFlow uses strict owner-only rules in `firestore.rules`:

- Unauthenticated access is denied everywhere.
- Users can only read, create, update, and delete documents inside `users/{request.auth.uid}/...`.
- Basic schema validation ensures tasks have valid `title`, `priority` (`high` | `medium` | `low`), `completed` boolean, and length bounds.

---

## Deployment to Firebase Hosting

1. Install Firebase CLI (once):
   ```bash
   npm install -g firebase-tools
   ```
2. Sign in and select your project:
   ```bash
   firebase login
   firebase use --add
   ```
3. Build the static site:
   ```bash
   npm run build
   ```
4. Deploy Firestore rules, indexes, and Hosting:
   ```bash
   firebase deploy
   ```

Your app will be live over HTTPS at `https://<your-project-id>.web.app`.

---

## Installing as an App (PWA)

### Windows 10 / Windows 11 (Microsoft Edge or Google Chrome)
1. Open your deployed `https://<your-project-id>.web.app` URL in Edge or Chrome.
2. Sign in with your Google account.
3. Click the **Install** banner inside FocusFlow, or click the **Install FocusFlow** icon in the browser's address bar (`⋮` → **Apps → Install this site as an app**).
4. FocusFlow opens in its own standalone window and can be pinned to the Start Menu or Taskbar.

### Android (Google Chrome)
1. Open your deployed `https://<your-project-id>.web.app` URL in Chrome on Android.
2. Sign in with the **same Google account** used on your Windows PC.
3. Tap the **Install** banner or Chrome menu (`⋮`) → **Add to Home screen / Install app**.
4. Launch FocusFlow from your home screen. Tasks created on Windows appear automatically in real time (even when your PC is powered off).

---

## Known Limitations & Troubleshooting

- **Firebase not configured banner on `/login`**: Occurs when `.env.local` has not been created or still contains placeholder values. Fill in `.env.local` and restart `npm run dev` (or rebuild `npm run build` before `firebase deploy`).
- **`auth/configuration-not-found`**: Firebase Authentication has not been initialized in the Firebase Console for this project (or `.env.local` does not match the registered Web App). Open **Firebase Console → Build → Authentication**, click **Get started**, enable the **Google** provider, and restart the dev server.
- **`auth/operation-not-allowed`**: Google Sign-In is disabled in Firebase Console. Enable **Google** under **Build → Authentication → Sign-in method** and save.
- **`auth/unauthorized-domain`**: Add the current hostname (e.g., `localhost`, `127.0.0.1`, or your custom domain) under **Build → Authentication → Settings → Authorized domains**.
- **Google Sign-In popup blocked (`auth/popup-blocked`)**: FocusFlow automatically falls back to `signInWithRedirect` if `signInWithPopup` is blocked; if redirect cannot complete, allow popups for the site and try again.
- **Infinite skeleton loading, `Database '(default)' not found`, or `net::ERR_BLOCKED_BY_CLIENT` on `firestore.googleapis.com`**:
  1. Ensure the **`(default)` Cloud Firestore database** has been created in **Firebase Console → Build → Firestore Database → Create database** (Production mode) and that `firestore.rules` + `firestore.indexes.json` are deployed.
  2. Browser ad blockers, privacy shields (e.g., Brave Shields, uBlock Origin), or web-shield extensions can block `firestore.googleapis.com` requests (`net::ERR_BLOCKED_BY_CLIENT`). Whitelist the app/domain or allow `firestore.googleapis.com`, then click **Retry Connection**.
- **PWA updates not appearing immediately**: Service worker updates prompt an **Update** toast in the corner; clicking **Update** activates the new service worker and reloads cleanly.
- **Free-tier limits**: Cloud Firestore Spark Plan includes 50K reads / 20K writes / 20K deletes per day and 1 GiB storage, which comfortably covers personal daily productivity use.
