import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pngToIcoModule from "png-to-ico";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pngToIco = pngToIcoModule.default || pngToIcoModule;

async function main() {
  const rootDir = path.resolve(__dirname, "..");
  const assetsDir = path.join(__dirname, "assets");
  fs.mkdirSync(assetsDir, { recursive: true });

  const pngSource = path.join(rootDir, "public", "icons", "icon-512x512.png");
  const traySource = path.join(rootDir, "public", "icons", "icon-192x192.png");
  const icoTarget = path.join(assetsDir, "icon.ico");
  const trayTarget = path.join(assetsDir, "tray.png");

  fs.copyFileSync(traySource, trayTarget);
  const icoBuffer = await pngToIco(pngSource);
  fs.writeFileSync(icoTarget, icoBuffer);
  console.log("Generated:", icoTarget, "and", trayTarget);
}

main().catch((err) => {
  console.error("Failed to generate Electron icons:", err);
  process.exit(1);
});
