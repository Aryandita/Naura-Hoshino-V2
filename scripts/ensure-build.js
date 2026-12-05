"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { execSync } = require("node:child_process");

const projectRoot = path.resolve(__dirname, "..");
const distPath = path.join(projectRoot, "dashboard", "dist");

// ensure-build hanya membangun bundle dashboard bila dist belum ada atau
// sumber yang dipantau lebih baru daripada dist. Skrip ini sengaja TIDAK
// melakukan fetch, checkout, atau reset Git, sehingga npm start dan
// npm run dev tidak pernah mengubah kode sumber secara diam-diam.
// Pembaruan kode hanya lewat perintah eksplisit `npm run start:update`
// dengan gerbang env NAURA_ALLOW_CODE_UPDATE=1 (scripts/auto-update.js).

const watchFilesForRebuild = [
  path.join(projectRoot, "package.json"),
  path.join(projectRoot, "dashboard", "src", "css", "stellar.css"),
  path.join(projectRoot, "dashboard", "src", "js", "sharedNav.js"),
  path.join(projectRoot, "dashboard", "src", "pages", "index.html"),
  path.join(
    projectRoot,
    "dashboard",
    "src",
    "components",
    "NauraViewer",
    "animations",
    "core",
    "nauraRuntimeFix.js",
  ),
];
const distIndexFile = path.join(distPath, "src", "pages", "index.html");
const hasPrebuiltDist =
  fs.existsSync(path.join(distPath, ".naura-build-complete")) &&
  fs.existsSync(distIndexFile);
let hasViteToolchain = false;
try {
  require.resolve("vite/package.json");
  hasViteToolchain = true;
} catch (_) {}

let needsRebuild = !hasPrebuiltDist;
if (!needsRebuild && hasViteToolchain) {
  try {
    const distStat = fs.statSync(distIndexFile);
    for (const watched of watchFilesForRebuild) {
      if (
        fs.existsSync(watched) &&
        fs.statSync(watched).mtimeMs > distStat.mtimeMs
      ) {
        needsRebuild = true;
        console.log(
          `[STARTUP] ${path.basename(watched)} lebih baru daripada dashboard/dist. Membangun ulang frontend...`,
        );
        break;
      }
    }
  } catch (_) {}
}

if (needsRebuild) {
  if (!hasViteToolchain && hasPrebuiltDist) {
    console.log(
      "[STARTUP] Toolchain Vite tidak tersedia (runtime produksi); menggunakan bundle dashboard prebuilt.",
    );
  } else {
    console.log("[STARTUP] Membangun bundle dashboard...");
    try {
      execSync("node scripts/build-dashboard.js", {
        cwd: projectRoot,
        stdio: "inherit",
      });
    } catch (err) {
      console.error("[STARTUP] Gagal membangun dashboard:", err.message);
      process.exit(1);
    }
  }
}
