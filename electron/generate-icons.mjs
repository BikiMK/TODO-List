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

  const count = icoBuffer.readUInt16LE(4);
  const sizes = [];
  for (let i = 0; i < count; i += 1) {
    const offset = 6 + i * 16;
    const width = icoBuffer[offset] || 256;
    const height = icoBuffer[offset + 1] || 256;
    sizes.push(`${width}x${height}`);
  }
  if (!sizes.includes("256x256")) {
    throw new Error(`Generated icon.ico is missing 256x256 entry (found: ${sizes.join(", ")})`);
  }
  console.log("Generated:", icoTarget, `(${sizes.join(", ")})`, "and", trayTarget);
}

main().catch((err) => {
  console.error("Failed to generate Electron icons:", err);
  process.exit(1);
});
