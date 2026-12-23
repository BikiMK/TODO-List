const crypto = require("crypto");
const fs = require("fs");
const http = require("http");
const path = require("path");
const {
  Menu,
  Notification,
  Tray,
  app,
  BrowserWindow,
  ipcMain,
  nativeImage,
  powerMonitor,
  safeStorage,
  screen,
  shell,
} = require("electron");
const { createTimerManager } = require("./timerManager");

const APP_ID = "com.focusflow.widget";
const PRODUCT_NAME = "FocusFlow Widget";
const DEFAULT_WIDTH = 320;
const DEFAULT_HEIGHT = 400;
const MIN_WIDTH = 260;
const MIN_HEIGHT = 320;
const WINDOW_STATE_VERSION = 2;
const DEFAULT_INACTIVE_OPACITY = 0.55;
const MIN_INACTIVE_OPACITY = 0.3;
const MAX_INACTIVE_OPACITY = 1.0;
const OPACITY_POLL_INTERVAL_MS = 120;
const STATIC_SERVER_PORT = Number(process.env.FOCUSFLOW_STATIC_PORT) || 45890;
const OAUTH_LOOPBACK_PORT = 45892;
const OAUTH_REDIRECT_URI = `http://localhost:${OAUTH_LOOPBACK_PORT}/oauth/callback`;
const DEV_WIDGET_URL =
  process.env.FOCUSFLOW_WIDGET_URL || "http://localhost:3000/widget/";
const ENABLE_OPACITY_DIAGNOSTICS =
  !app.isPackaged && process.env.FOCUSFLOW_OPACITY_DEBUG === "1";
const OPACITY_LOG_FILE = !app.isPackaged
  ? process.env.FOCUSFLOW_OPACITY_LOG_FILE || ""
  : "";

if (!app.isPackaged && process.env.FOCUSFLOW_TEST_USER_DATA_DIR) {
  app.setPath("userData", process.env.FOCUSFLOW_TEST_USER_DATA_DIR);
}

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
};

let mainWindow = null;
let tray = null;
let staticServer = null;
let activeOAuthServer = null;
let isQuitting = false;
let currentOrigin = null;
let timerManager = null;
let activeTimerNotification = null;
let lastNotifiedCompletionId = 0;

// Centralized native opacity controller state
let adaptiveTransparencyEnabled = true;
let inactiveOpacityValue = DEFAULT_INACTIVE_OPACITY;
let opacityPollTimer = null;
let lastDiagnosticKey = "";

function isSafeHttpUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function getWindowStatePath() {
  return path.join(app.getPath("userData"), "window-state.json");
}

function getOAuthStorePath() {
  return path.join(app.getPath("userData"), "oauth-config.enc");
}

function clampInactiveOpacity(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return DEFAULT_INACTIVE_OPACITY;
  return Math.min(
    MAX_INACTIVE_OPACITY,
    Math.max(MIN_INACTIVE_OPACITY, Math.round(num * 100) / 100)
  );
}

function readWindowState() {
  const defaults = {
    stateVersion: WINDOW_STATE_VERSION,
    width: DEFAULT_WIDTH,
    height: DEFAULT_HEIGHT,
    alwaysOnTop: true,
    adaptiveTransparency: true,
    inactiveOpacity: DEFAULT_INACTIVE_OPACITY,
  };
  try {
    const raw = fs.readFileSync(getWindowStatePath(), "utf8");
    const parsed = JSON.parse(raw);
    const width = Math.max(MIN_WIDTH, Number(parsed.width) || DEFAULT_WIDTH);
    const height = Math.max(MIN_HEIGHT, Number(parsed.height) || DEFAULT_HEIGHT);
    const isUpgradedSchema = parsed.stateVersion === WINDOW_STATE_VERSION;
    const alwaysOnTop = isUpgradedSchema
      ? typeof parsed.alwaysOnTop === "boolean"
        ? parsed.alwaysOnTop
        : true
      : true;
    const adaptiveTransparency =
      typeof parsed.adaptiveTransparency === "boolean"
        ? parsed.adaptiveTransparency
        : true;
    const inactiveOpacity =
      typeof parsed.inactiveOpacity === "number"
        ? clampInactiveOpacity(parsed.inactiveOpacity)
        : DEFAULT_INACTIVE_OPACITY;

    let x = typeof parsed.x === "number" ? parsed.x : undefined;
    let y = typeof parsed.y === "number" ? parsed.y : undefined;

    if (typeof x === "number" && typeof y === "number") {
      const visibleOnDisplay = screen.getAllDisplays().some((display) => {
        const area = display.workArea;
        return (
          x + width > area.x + 40 &&
          x < area.x + area.width - 40 &&
          y + height > area.y + 40 &&
          y < area.y + area.height - 40
        );
      });
      if (!visibleOnDisplay) {
        x = undefined;
        y = undefined;
      }
    }

    return {
      stateVersion: WINDOW_STATE_VERSION,
      width,
      height,
      x,
      y,
      alwaysOnTop,
      adaptiveTransparency,
      inactiveOpacity,
    };
  } catch {
    return defaults;
  }
}

function writeWindowState(state) {
  try {
    fs.mkdirSync(app.getPath("userData"), { recursive: true });
    fs.writeFileSync(
      getWindowStatePath(),
      JSON.stringify({ ...state, stateVersion: WINDOW_STATE_VERSION }),
      "utf8"
    );
  } catch {
    // Non-fatal persistence error
  }
}

function saveCurrentWindowBounds() {
  if (
    !mainWindow ||
    mainWindow.isDestroyed() ||
    mainWindow.isMinimized() ||
    !mainWindow.isVisible()
  ) {
    return;
  }
  const bounds = mainWindow.getBounds();
  const prev = readWindowState();
  writeWindowState({
    ...prev,
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    alwaysOnTop: mainWindow.isAlwaysOnTop(),
    adaptiveTransparency: adaptiveTransparencyEnabled,
    inactiveOpacity: inactiveOpacityValue,
  });
}

function loadEnvClientIdFromDotEnv() {
  if (
    process.env.NEXT_PUBLIC_GOOGLE_OAUTH_CLIENT_ID ||
    process.env.GOOGLE_OAUTH_CLIENT_ID
  ) {
    return (
      process.env.NEXT_PUBLIC_GOOGLE_OAUTH_CLIENT_ID ||
      process.env.GOOGLE_OAUTH_CLIENT_ID
    ).trim();
  }
  if (!app.isPackaged) {
    try {
      const envPath = path.join(app.getAppPath(), ".env.local");
      if (fs.existsSync(envPath)) {
        const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
        for (const line of lines) {
          const match = line.match(
            /^(?:NEXT_PUBLIC_GOOGLE_OAUTH_CLIENT_ID|GOOGLE_OAUTH_CLIENT_ID)=(.+)$/
          );
          if (match && match[1]) {
            const val = match[1].trim().replace(/^["']|["']$/g, "");
            if (val && !val.includes("your_")) {
              return val;
            }
          }
        }
      }
    } catch {
      // Ignore .env.local read errors
    }
  }
  return "";
}

function readStoredOAuthClientId() {
  try {
    const filePath = getOAuthStorePath();
    if (!fs.existsSync(filePath)) return "";
    const buf = fs.readFileSync(filePath);
    if (safeStorage.isEncryptionAvailable()) {
      return safeStorage.decryptString(buf).trim();
    }
  } catch {
    // Ignore corrupt or unreadable store
  }
  return "";
}

function saveStoredOAuthClientId(clientId) {
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error(
      "OS credential encryption is unavailable on this system. Set NEXT_PUBLIC_GOOGLE_OAUTH_CLIENT_ID in .env.local instead."
    );
  }
  const encrypted = safeStorage.encryptString(clientId);
  fs.mkdirSync(app.getPath("userData"), { recursive: true });
  fs.writeFileSync(getOAuthStorePath(), encrypted);
}

function resolveOAuthClientId(fallbackFromRenderer = "") {
  const stored = readStoredOAuthClientId();
  if (stored) return stored;
  const fromEnv = loadEnvClientIdFromDotEnv();
  if (fromEnv) return fromEnv;
  if (
    typeof fallbackFromRenderer === "string" &&
    fallbackFromRenderer.trim() &&
    !fallbackFromRenderer.includes("your_")
  ) {
    return fallbackFromRenderer.trim();
  }
  return "";
}

function startStaticExportServer() {
  const outDir = path.join(__dirname, "..", "out");
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        const reqPath = decodeURIComponent((req.url || "/").split("?")[0]);
        let relativePath = reqPath.replace(/^\/+/, "");
        if (!relativePath) relativePath = "index.html";

        let targetPath = path.resolve(outDir, relativePath);
        if (!targetPath.startsWith(path.resolve(outDir))) {
          res.writeHead(403);
          res.end("Forbidden");
          return;
        }

        if (fs.existsSync(targetPath) && fs.statSync(targetPath).isDirectory()) {
          targetPath = path.join(targetPath, "index.html");
        } else if (!fs.existsSync(targetPath) && !path.extname(targetPath)) {
          const htmlFallback = `${targetPath}.html`;
          const dirIndex = path.join(targetPath, "index.html");
          if (fs.existsSync(dirIndex)) {
            targetPath = dirIndex;
          } else if (fs.existsSync(htmlFallback)) {
            targetPath = htmlFallback;
          }
        }

        if (!fs.existsSync(targetPath) || fs.statSync(targetPath).isDirectory()) {
          res.writeHead(404);
          res.end("Not found");
          return;
        }

        const ext = path.extname(targetPath).toLowerCase();
        res.writeHead(200, {
          "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
          "Cache-Control": "no-cache",
        });
        fs.createReadStream(targetPath).pipe(res);
      } catch {
        res.writeHead(500);
        res.end("Internal Server Error");
      }
    });

    server.on("error", (err) => {
      if (err.code === "EADDRINUSE") {
        server.listen(0, "localhost", () => {
          const addr = server.address();
          resolve({ server, port: addr.port });
        });
      } else {
        reject(err);
      }
    });

    server.listen(STATIC_SERVER_PORT, "localhost", () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

function getFullWebAppUrl() {
  try {
    const envPath = path.join(app.getAppPath(), ".env.local");
    if (!app.isPackaged && fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, "utf8");
      const match = content.match(/^NEXT_PUBLIC_FIREBASE_PROJECT_ID=(.+)$/m);
      if (match && match[1]) {
        const pid = match[1].trim().replace(/^["']|["']$/g, "");
        if (pid && !pid.includes("your_")) {
          return `https://${pid}.web.app`;
        }
      }
    }
  } catch {
    // Ignore
  }
  return "https://focusflow-90973.web.app";
}

function isCursorInsideBounds(cursor, bounds) {
  return (
    cursor.x >= bounds.x &&
    cursor.x < bounds.x + bounds.width &&
    cursor.y >= bounds.y &&
    cursor.y < bounds.y + bounds.height
  );
}

function logOpacityDiagnostic(reason, snapshot) {
  if (!ENABLE_OPACITY_DIAGNOSTICS) return;
  const stateKey = [
    snapshot.visible,
    snapshot.minimized,
    snapshot.focused,
    snapshot.cursorInside,
    snapshot.adaptiveTransparency,
    snapshot.inactiveOpacity,
    snapshot.currentOpacity,
    snapshot.targetOpacity,
  ].join("|");
  if (stateKey === lastDiagnosticKey) return;
  lastDiagnosticKey = stateKey;
  const line = `[opacity-diag] ${JSON.stringify({
    ts: new Date().toISOString(),
    reason,
    ...snapshot,
  })}`;
  console.log(line);
  if (OPACITY_LOG_FILE) {
    try {
      fs.appendFileSync(OPACITY_LOG_FILE, `${line}\n`, "utf8");
    } catch {
      // Ignore test log file write errors
    }
  }
}

function stopOpacityPolling() {
  if (opacityPollTimer) {
    clearInterval(opacityPollTimer);
    opacityPollTimer = null;
  }
}

function startOpacityPolling() {
  if (opacityPollTimer) return;
  if (
    !mainWindow ||
    mainWindow.isDestroyed() ||
    !mainWindow.isVisible() ||
    mainWindow.isMinimized()
  ) {
    return;
  }
  opacityPollTimer = setInterval(() => {
    reconcileWindowOpacity("poll");
  }, OPACITY_POLL_INTERVAL_MS);
}

function reconcileWindowOpacity(reason = "reconcile") {
  if (!mainWindow || mainWindow.isDestroyed()) {
    stopOpacityPolling();
    return;
  }

  const visible = mainWindow.isVisible();
  const minimized = mainWindow.isMinimized();
  if (!visible || minimized) {
    stopOpacityPolling();
    const nativeOpacity = Number(mainWindow.getOpacity().toFixed(2));
    logOpacityDiagnostic(reason, {
      visible,
      minimized,
      focused: false,
      cursor: null,
      bounds: null,
      cursorInside: false,
      adaptiveTransparency: adaptiveTransparencyEnabled,
      inactiveOpacity: inactiveOpacityValue,
      currentOpacity: nativeOpacity,
      targetOpacity: nativeOpacity,
    });
    return;
  }

  const focused = mainWindow.isFocused();
  const cursor = screen.getCursorScreenPoint();
  const bounds = mainWindow.getBounds();
  const cursorInside = isCursorInsideBounds(cursor, bounds);

  let targetOpacity = MAX_INACTIVE_OPACITY;
  if (adaptiveTransparencyEnabled && !focused && !cursorInside) {
    targetOpacity = inactiveOpacityValue;
  }
  targetOpacity = Number(targetOpacity.toFixed(2));

  const currentNativeOpacity = mainWindow.getOpacity();
  if (Math.abs(currentNativeOpacity - targetOpacity) >= 0.01) {
    mainWindow.setOpacity(targetOpacity);
  }

  const updatedOpacity = Number(mainWindow.getOpacity().toFixed(2));
  logOpacityDiagnostic(reason, {
    visible,
    minimized,
    focused,
    cursor,
    bounds,
    cursorInside,
    adaptiveTransparency: adaptiveTransparencyEnabled,
    inactiveOpacity: inactiveOpacityValue,
    currentOpacity: updatedOpacity,
    targetOpacity,
  });
}

function emitWindowState() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const loginSettings = app.getLoginItemSettings();
  mainWindow.webContents.send("focusflow:window-state-changed", {
    alwaysOnTop: mainWindow.isAlwaysOnTop(),
    adaptiveTransparency: adaptiveTransparencyEnabled,
    inactiveOpacity: inactiveOpacityValue,
    launchOnStartup: Boolean(loginSettings.openAtLogin),
  });
}

function updateTrayMenu() {
  if (!tray) return;
  const alwaysOnTop = mainWindow ? mainWindow.isAlwaysOnTop() : true;
  const openAtLogin = Boolean(app.getLoginItemSettings().openAtLogin);

  const menu = Menu.buildFromTemplate([
    {
      label: "Show FocusFlow Widget",
      click: () => showAndFocusWindow(),
    },
    {
      label: "Always on Top",
      type: "checkbox",
      checked: alwaysOnTop,
      click: (item) => {
        setAlwaysOnTopState(item.checked);
      },
    },
    {
      label: "Adaptive Transparency",
      type: "checkbox",
      checked: adaptiveTransparencyEnabled,
      click: (item) => {
        setAdaptiveTransparencyState(item.checked);
      },
    },
    {
      label: "Launch on Windows Startup",
      type: "checkbox",
      checked: openAtLogin,
      click: (item) => {
        setLaunchOnStartupState(item.checked);
      },
    },
    { type: "separator" },
    {
      label: "Open Full Web App",
      click: () => {
        shell.openExternal(getFullWebAppUrl());
      },
    },
    { type: "separator" },
    {
      label: "Quit FocusFlow",
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(menu);
}

function setAlwaysOnTopState(enabled) {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  const next = Boolean(enabled);
  mainWindow.setAlwaysOnTop(next, "floating");
  const prev = readWindowState();
  writeWindowState({ ...prev, alwaysOnTop: next });
  updateTrayMenu();
  emitWindowState();
  return next;
}

function setAdaptiveTransparencyState(enabled) {
  adaptiveTransparencyEnabled = Boolean(enabled);
  const prev = readWindowState();
  writeWindowState({ ...prev, adaptiveTransparency: adaptiveTransparencyEnabled });
  reconcileWindowOpacity("setting-adaptive");
  updateTrayMenu();
  emitWindowState();
  return adaptiveTransparencyEnabled;
}

function setInactiveOpacityState(opacity) {
  inactiveOpacityValue = clampInactiveOpacity(opacity);
  const prev = readWindowState();
  writeWindowState({ ...prev, inactiveOpacity: inactiveOpacityValue });
  reconcileWindowOpacity("setting-opacity");
  emitWindowState();
  return inactiveOpacityValue;
}

function setLaunchOnStartupState(enabled) {
  const next = Boolean(enabled);
  app.setLoginItemSettings({
    openAtLogin: next,
    path: process.execPath,
  });
  updateTrayMenu();
  emitWindowState();
  return Boolean(app.getLoginItemSettings().openAtLogin);
}

function showAndFocusWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  mainWindow.show();
  mainWindow.focus();
  reconcileWindowOpacity("show-and-focus");
  startOpacityPolling();
}

function decodeJwtPayload(token) {
  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new Error("Invalid Google ID token format.");
  }
  const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  return JSON.parse(Buffer.from(padded, "base64").toString("utf8"));
}

function startExternalGoogleOAuth(clientId) {
  if (activeOAuthServer) {
    try {
      activeOAuthServer.close();
    } catch {
      // Ignore
    }
    activeOAuthServer = null;
  }

  const state = crypto.randomBytes(24).toString("hex");
  const nonce = crypto.randomBytes(24).toString("hex");

  return new Promise((resolve) => {
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      if (activeOAuthServer) {
        try {
          activeOAuthServer.close();
        } catch {
          // Ignore
        }
        activeOAuthServer = null;
      }
      showAndFocusWindow();
      resolve(result);
    };

    const callbackHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>FocusFlow Sign-In</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #0c0e14; color: #f1f5f9; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; }
    .card { background: #131620; border: 1px solid rgba(255,255,255,0.1); border-radius: 14px; padding: 24px 28px; max-width: 360px; text-align: center; }
    h1 { font-size: 16px; margin: 0 0 8px; }
    p { font-size: 13px; color: #94a3b8; margin: 0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="card">
    <h1 id="title">Completing sign-in...</h1>
    <p id="msg">Returning to FocusFlow Widget.</p>
  </div>
  <script>
    (function () {
      var hashParams = new URLSearchParams(window.location.hash.slice(1));
      var queryParams = new URLSearchParams(window.location.search);
      var idToken = hashParams.get("id_token");
      var state = hashParams.get("state") || queryParams.get("state");
      var err = hashParams.get("error") || queryParams.get("error");
      var errDesc = hashParams.get("error_description") || queryParams.get("error_description");
      fetch("/oauth/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id_token: idToken, state: state, error: err, error_description: errDesc })
      }).then(function (r) { return r.json(); }).then(function (data) {
        if (data && data.ok) {
          document.getElementById("title").textContent = "Signed in to FocusFlow";
          document.getElementById("msg").textContent = "You can close this browser tab and return to the widget.";
        } else {
          document.getElementById("title").textContent = "Sign-in incomplete";
          document.getElementById("msg").textContent = (data && data.error) || "Please return to FocusFlow Widget.";
        }
      }).catch(function () {
        document.getElementById("title").textContent = "Connection error";
        document.getElementById("msg").textContent = "Return to FocusFlow Widget to retry.";
      });
    })();
  </script>
</body>
</html>`;

    const server = http.createServer((req, res) => {
      if (req.method === "GET" && req.url && req.url.startsWith("/oauth/callback")) {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(callbackHtml);
        return;
      }

      if (req.method === "POST" && req.url === "/oauth/complete") {
        let body = "";
        req.on("data", (chunk) => {
          body += chunk;
          if (body.length > 65536) req.destroy();
        });
        req.on("end", () => {
          try {
            const payload = JSON.parse(body || "{}");
            if (payload.error) {
              res.writeHead(200, { "Content-Type": "application/json" });
              res.end(JSON.stringify({ ok: false, error: payload.error }));
              finish({
                error:
                  payload.error_description ||
                  `Google sign-in returned: ${payload.error}`,
              });
              return;
            }
            if (payload.state !== state) {
              res.writeHead(400, { "Content-Type": "application/json" });
              res.end(
                JSON.stringify({ ok: false, error: "Invalid OAuth state." })
              );
              finish({ error: "Invalid OAuth state parameter." });
              return;
            }
            if (!payload.id_token) {
              res.writeHead(400, { "Content-Type": "application/json" });
              res.end(
                JSON.stringify({ ok: false, error: "Missing Google ID token." })
              );
              finish({ error: "Google did not return an ID token." });
              return;
            }

            const decoded = decodeJwtPayload(payload.id_token);
            if (decoded.nonce !== nonce) {
              res.writeHead(400, { "Content-Type": "application/json" });
              res.end(
                JSON.stringify({ ok: false, error: "OAuth nonce mismatch." })
              );
              finish({ error: "Google ID token nonce verification failed." });
              return;
            }
            if (decoded.aud !== clientId) {
              res.writeHead(400, { "Content-Type": "application/json" });
              res.end(
                JSON.stringify({
                  ok: false,
                  error: "OAuth audience mismatch.",
                })
              );
              finish({
                error: "Google ID token audience does not match Client ID.",
              });
              return;
            }

            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ ok: true }));
            finish({ idToken: payload.id_token });
          } catch (err) {
            res.writeHead(400, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ ok: false, error: err.message }));
            finish({ error: err.message || "Failed to process OAuth callback." });
          }
        });
        return;
      }

      res.writeHead(404);
      res.end("Not found");
    });

    activeOAuthServer = server;

    const timeoutId = setTimeout(() => {
      finish({ error: "Google sign-in timed out after 3 minutes." });
    }, 180000);

    server.on("error", (err) => {
      finish({
        error:
          err.code === "EADDRINUSE"
            ? `Port ${OAUTH_LOOPBACK_PORT} is already in use for OAuth callback.`
            : err.message || "Failed to start local OAuth callback server.",
      });
    });

    server.listen(OAUTH_LOOPBACK_PORT, "localhost", () => {
      const authParams = new URLSearchParams({
        client_id: clientId,
        redirect_uri: OAUTH_REDIRECT_URI,
        response_type: "id_token",
        scope: "openid email profile",
        nonce,
        state,
        prompt: "select_account",
      });
      const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${authParams.toString()}`;
      shell.openExternal(authUrl);
    });
  });
}

function resolveIconAssetPath(filename) {
  const candidates = [];
  if (app.isPackaged && process.resourcesPath) {
    candidates.push(path.join(process.resourcesPath, "assets", filename));
  }
  candidates.push(path.join(__dirname, "assets", filename));
  if (process.resourcesPath) {
    candidates.push(path.join(process.resourcesPath, "assets", filename));
  }
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return path.join(__dirname, "assets", filename);
}

function getWindowIcon() {
  const icoPath = resolveIconAssetPath("icon.ico");
  if (fs.existsSync(icoPath)) {
    const img = nativeImage.createFromPath(icoPath);
    if (!img.isEmpty()) {
      return { img, filePath: icoPath };
    }
  }
  const pngPath = resolveIconAssetPath("tray.png");
  if (fs.existsSync(pngPath)) {
    const img = nativeImage.createFromPath(pngPath);
    if (!img.isEmpty()) {
      return { img, filePath: pngPath };
    }
  }
  return { img: null, filePath: null };
}

function getTrayIcon() {
  const pngPath = resolveIconAssetPath("tray.png");
  if (fs.existsSync(pngPath)) {
    return nativeImage.createFromPath(pngPath).resize({ width: 16, height: 16 });
  }
  const icoPath = resolveIconAssetPath("icon.ico");
  if (fs.existsSync(icoPath)) {
    return nativeImage.createFromPath(icoPath);
  }
  return nativeImage.createEmpty();
}

async function createWidgetWindow() {
  const isDev =
    process.env.NODE_ENV === "development" ||
    process.env.ELECTRON_DEV === "1";

  let startUrl = DEV_WIDGET_URL;
  if (!isDev) {
    const { server, port } = await startStaticExportServer();
    staticServer = server;
    startUrl = `http://localhost:${port}/widget/`;
  }
  currentOrigin = new URL(startUrl).origin;

  const savedState = readWindowState();
  adaptiveTransparencyEnabled = savedState.adaptiveTransparency;
  inactiveOpacityValue = savedState.inactiveOpacity;
  const { img: windowIcon, filePath: windowIconPath } = getWindowIcon();

  mainWindow = new BrowserWindow({
    width: savedState.width,
    height: savedState.height,
    x: savedState.x,
    y: savedState.y,
    minWidth: MIN_WIDTH,
    minHeight: MIN_HEIGHT,
    frame: false,
    resizable: true,
    roundedCorners: true,
    backgroundColor: "#0c0e14",
    alwaysOnTop: savedState.alwaysOnTop,
    icon: windowIcon || (windowIconPath || undefined),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      backgroundThrottling: false,
    },
  });

  if (process.platform === "win32") {
    if (windowIcon && !windowIcon.isEmpty()) {
      mainWindow.setIcon(windowIcon);
    }
    const shellIconPath =
      windowIconPath && !windowIconPath.includes(".asar")
        ? windowIconPath
        : app.isPackaged
          ? process.execPath
          : windowIconPath;
    if (typeof mainWindow.setAppDetails === "function") {
      const appDetails = {
        appId: APP_ID,
        relaunchDisplayName: PRODUCT_NAME,
      };
      if (shellIconPath) {
        appDetails.appIconPath = shellIconPath;
        appDetails.appIconIndex = 0;
      }
      if (app.isPackaged) {
        appDetails.relaunchCommand = `"${process.execPath}"`;
      }
      mainWindow.setAppDetails(appDetails);
    }
  }

  if (savedState.alwaysOnTop) {
    mainWindow.setAlwaysOnTop(true, "floating");
  }
  reconcileWindowOpacity("init");
  startOpacityPolling();

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeHttpUrl(url)) {
      shell.openExternal(url);
    }
    return { action: "deny" };
  });

  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (!currentOrigin || !url.startsWith(currentOrigin)) {
      event.preventDefault();
      if (isSafeHttpUrl(url)) {
        shell.openExternal(url);
      }
    }
  });

  let saveTimer = null;
  const scheduleBoundsSave = () => {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(saveCurrentWindowBounds, 250);
  };

  mainWindow.on("resize", () => {
    scheduleBoundsSave();
    reconcileWindowOpacity("resize");
  });
  mainWindow.on("move", () => {
    scheduleBoundsSave();
    reconcileWindowOpacity("move");
  });

  mainWindow.on("focus", () => {
    reconcileWindowOpacity("focus");
  });

  mainWindow.on("blur", () => {
    reconcileWindowOpacity("blur");
  });

  mainWindow.on("minimize", () => {
    stopOpacityPolling();
    reconcileWindowOpacity("minimize");
  });

  mainWindow.on("hide", () => {
    stopOpacityPolling();
    reconcileWindowOpacity("hide");
  });

  mainWindow.on("restore", () => {
    reconcileWindowOpacity("restore");
    startOpacityPolling();
  });

  mainWindow.on("show", () => {
    reconcileWindowOpacity("show");
    startOpacityPolling();
  });

  mainWindow.on("close", (event) => {
    saveCurrentWindowBounds();
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on("closed", () => {
    stopOpacityPolling();
    if (saveTimer) clearTimeout(saveTimer);
  });

  await mainWindow.loadURL(startUrl);
  reconcileWindowOpacity("loaded");
  startOpacityPolling();
}

function registerIpcHandlers() {
  ipcMain.handle("focusflow:get-window-state", () => {
    const loginSettings = app.getLoginItemSettings();
    return {
      alwaysOnTop: mainWindow ? mainWindow.isAlwaysOnTop() : true,
      adaptiveTransparency: adaptiveTransparencyEnabled,
      inactiveOpacity: inactiveOpacityValue,
      launchOnStartup: Boolean(loginSettings.openAtLogin),
    };
  });

  ipcMain.handle("focusflow:set-always-on-top", (_event, enabled) =>
    setAlwaysOnTopState(enabled)
  );

  ipcMain.handle("focusflow:set-adaptive-transparency", (_event, enabled) =>
    setAdaptiveTransparencyState(enabled)
  );

  ipcMain.handle("focusflow:set-inactive-opacity", (_event, opacity) =>
    setInactiveOpacityState(opacity)
  );

  ipcMain.handle("focusflow:set-launch-on-startup", (_event, enabled) =>
    setLaunchOnStartupState(enabled)
  );

  ipcMain.handle("focusflow:minimize", () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.minimize();
    }
  });

  ipcMain.handle("focusflow:close-to-tray", () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      saveCurrentWindowBounds();
      mainWindow.hide();
    }
  });

  ipcMain.handle("focusflow:open-external", (_event, url) => {
    if (isSafeHttpUrl(url)) {
      shell.openExternal(url);
      return true;
    }
    return false;
  });

  ipcMain.handle("focusflow:get-oauth-config", () => {
    const clientId = resolveOAuthClientId();
    return {
      hasClientId: Boolean(clientId),
      redirectUri: OAUTH_REDIRECT_URI,
    };
  });

  ipcMain.handle("focusflow:save-oauth-client-id", (_event, clientId) => {
    const trimmed = typeof clientId === "string" ? clientId.trim() : "";
    if (!trimmed || !trimmed.includes(".apps.googleusercontent.com")) {
      return {
        hasClientId: false,
        error:
          "Client ID should end with .apps.googleusercontent.com from Google Cloud Console.",
      };
    }
    try {
      saveStoredOAuthClientId(trimmed);
      return { hasClientId: true };
    } catch (err) {
      return {
        hasClientId: false,
        error: err.message || "Failed to save Client ID.",
      };
    }
  });

  ipcMain.handle("focusflow:start-google-signin", async (_event, fallbackId) => {
    const clientId = resolveOAuthClientId(fallbackId);
    if (!clientId) {
      return {
        error:
          "Google OAuth Client ID is not configured. Open Desktop Google OAuth setup below to add it.",
      };
    }
    return startExternalGoogleOAuth(clientId);
  });

  // Stopwatch & Countdown Timer IPC (main process authoritative state)
  ipcMain.handle("focusflow:timer-get-state", () =>
    timerManager ? timerManager.getSnapshot() : null
  );
  ipcMain.handle("focusflow:timer-set-tab", (_event, tab) =>
    timerManager ? timerManager.setActiveTab(tab) : null
  );
  ipcMain.handle("focusflow:stopwatch-start", () =>
    timerManager ? timerManager.stopwatchStart() : null
  );
  ipcMain.handle("focusflow:stopwatch-pause", () =>
    timerManager ? timerManager.stopwatchPause() : null
  );
  ipcMain.handle("focusflow:stopwatch-reset", () =>
    timerManager ? timerManager.stopwatchReset() : null
  );
  ipcMain.handle("focusflow:stopwatch-lap", () =>
    timerManager ? timerManager.stopwatchLap() : null
  );
  ipcMain.handle("focusflow:stopwatch-clear-laps", () =>
    timerManager ? timerManager.stopwatchClearLaps() : null
  );
  ipcMain.handle("focusflow:timer-set-duration", (_event, durationMs) =>
    timerManager ? timerManager.timerSetDuration(durationMs) : null
  );
  ipcMain.handle("focusflow:timer-start", (_event, durationMs) =>
    timerManager ? timerManager.timerStart(durationMs) : null
  );
  ipcMain.handle("focusflow:timer-pause", () =>
    timerManager ? timerManager.timerPause() : null
  );
  ipcMain.handle("focusflow:timer-reset", () =>
    timerManager ? timerManager.timerReset() : null
  );
  ipcMain.handle("focusflow:timer-add-time", (_event, deltaMs) =>
    timerManager ? timerManager.timerAddTime(deltaMs) : null
  );
  ipcMain.handle("focusflow:timer-dismiss-alarm", () => {
    closeActiveTimerNotification();
    return timerManager ? timerManager.timerDismissAlarm() : null;
  });
  ipcMain.handle("focusflow:timer-set-muted", (_event, muted) =>
    timerManager ? timerManager.timerSetMuted(muted) : null
  );
}

function closeActiveTimerNotification() {
  if (activeTimerNotification) {
    try {
      activeTimerNotification.close();
    } catch {
      // Ignore notification close errors
    }
    activeTimerNotification = null;
  }
}

function formatDurationHuman(ms) {
  const totalSec = Math.max(0, Math.round((Number(ms) || 0) / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${hrs}h ${mins}m${secs > 0 ? ` ${secs}s` : ""}`;
  }
  if (mins > 0) {
    return `${mins}m${secs > 0 ? ` ${secs}s` : ""}`;
  }
  return `${secs}s`;
}

function initTimerManager() {
  timerManager = createTimerManager({
    stateFilePath: path.join(app.getPath("userData"), "timers-state.json"),
    onStateChange: (snapshot) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send("focusflow:timer-state-changed", snapshot);
      }
    },
    onTimerCompleted: (snapshot) => {
      const eventId = snapshot?.timer?.completedEventId || 0;
      if (eventId <= lastNotifiedCompletionId) return;
      lastNotifiedCompletionId = eventId;

      if (!Notification.isSupported()) return;
      closeActiveTimerNotification();

      const durationText = formatDurationHuman(snapshot?.timer?.durationMs);
      const notification = new Notification({
        title: "FocusFlow Timer Finished",
        body: `Your ${durationText} countdown is complete.`,
        icon: getTrayIcon(),
        silent: Boolean(snapshot?.timer?.muted),
      });
      activeTimerNotification = notification;
      notification.on("close", () => {
        if (activeTimerNotification === notification) {
          activeTimerNotification = null;
        }
      });
      notification.show();
    },
  });
  timerManager.load();
}

if (process.platform === "win32") {
  app.setAppUserModelId(APP_ID);
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();

if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    showAndFocusWindow();
  });

  app.whenReady().then(async () => {
    if (process.platform === "win32") {
      app.setAppUserModelId(APP_ID);
    }
    initTimerManager();
    registerIpcHandlers();
    await createWidgetWindow();

    powerMonitor.on("resume", () => {
      if (timerManager) timerManager.reconcile();
    });
    powerMonitor.on("unlock-screen", () => {
      if (timerManager) timerManager.reconcile();
    });

    tray = new Tray(getTrayIcon());
    tray.setToolTip("FocusFlow Widget");
    tray.on("click", () => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      if (mainWindow.isVisible()) {
        mainWindow.focus();
      } else {
        showAndFocusWindow();
      }
    });
    tray.on("double-click", () => showAndFocusWindow());
    updateTrayMenu();
  });

  app.on("before-quit", () => {
    isQuitting = true;
    stopOpacityPolling();
    saveCurrentWindowBounds();
    closeActiveTimerNotification();
    if (timerManager) {
      timerManager.prepareForQuit();
    }
    if (activeOAuthServer) {
      try {
        activeOAuthServer.close();
      } catch {
        // Ignore
      }
    }
    if (staticServer) {
      try {
        staticServer.close();
      } catch {
        // Ignore
      }
    }
  });

  app.on("window-all-closed", () => {
    if (isQuitting) {
      app.quit();
    }
  });
}
