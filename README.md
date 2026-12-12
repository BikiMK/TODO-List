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
3. **Enable Google Authentication**:
   - Navigate to **Build → Authentication → Sign-in method**.
   - Click **Add new provider → Google**, enable it, choose a support email, and save.
   - Under **Authentication → Settings → Authorized domains**, ensure `localhost` and your Firebase Hosting domains (`<project-id>.web.app`, `<project-id>.firebaseapp.com`) are listed.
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
- **Google Sign-In popup blocked on mobile**: FocusFlow automatically falls back to `signInWithRedirect` if `signInWithPopup` is blocked.
- **PWA updates not appearing immediately**: Service worker updates prompt an **Update** toast in the corner; clicking **Update** activates the new service worker and reloads cleanly.
- **Free-tier limits**: Cloud Firestore Spark Plan includes 50K reads / 20K writes / 20K deletes per day and 1 GiB storage, which comfortably covers personal daily productivity use.
