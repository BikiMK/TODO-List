const http = require("http");
const path = require("path");
const { spawn } = require("child_process");

const TARGET_URL = "http://localhost:3000/widget/";

function probeServer() {
  return new Promise((resolve) => {
    const req = http.get(TARGET_URL, (res) => {
      res.resume();
      resolve(res.statusCode >= 200 && res.statusCode < 500);
    });
    req.on("error", () => resolve(false));
    req.setTimeout(1000, () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForServer(timeoutMs = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await probeServer()) return true;
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

async function main() {
  let nextProcess = null;
  const alreadyRunning = await probeServer();

  if (!alreadyRunning) {
    const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";
    nextProcess = spawn(npmCmd, ["run", "dev"], {
      stdio: "inherit",
      cwd: path.resolve(__dirname, ".."),
      shell: true,
    });
  }

  const ready = await waitForServer();
  if (!ready) {
    console.error("Timed out waiting for Next.js dev server at", TARGET_URL);
    if (nextProcess) nextProcess.kill();
    process.exit(1);
  }

  const electronBin = require("electron");
  const childEnv = { ...process.env };
  // Clear ELECTRON_RUN_AS_NODE when launched from Electron-based IDEs (e.g. VS Code)
  delete childEnv.ELECTRON_RUN_AS_NODE;
  childEnv.ELECTRON_DEV = "1";
  childEnv.NODE_ENV = "development";

  const electronProc = spawn(electronBin, ["."], {
    stdio: "inherit",
    cwd: path.resolve(__dirname, ".."),
    env: childEnv,
  });

  electronProc.on("exit", (code) => {
    if (nextProcess) {
      nextProcess.kill();
    }
    process.exit(code || 0);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
