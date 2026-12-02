"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { execFileSync, execSync } = require("node:child_process");
const { createGitAccess, setGitOrigin } = require("../src/config/gitUpdate");

const projectRoot = path.resolve(__dirname, "..");
const distPath = path.join(projectRoot, "dashboard", "dist");

// Sanitizer untuk mencegah token bocor di log console
function maskToken(str) {
  if (typeof str !== "string") return str;
  return str.replace(/https:\/\/[^@\s]+@/g, "https://***@");
}

// Muat file .env secara mandiri agar variabel seperti GITHUB_TOKEN langsung terbaca
function loadDotEnv() {
  const envPath = path.join(projectRoot, ".env");
  try {
    process.loadEnvFile(envPath);
  } catch (_) {}

  try {
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, "utf8");
      for (const line of content.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) continue;
        const eqIdx = trimmed.indexOf("=");
        if (eqIdx !== -1) {
          const key = trimmed.slice(0, eqIdx).trim();
          let val = trimmed.slice(eqIdx + 1).trim();
          val = val.replace(/^["']|["']$/g, "").trim();
          if (!process.env[key] && val) {
            process.env[key] = val;
          }
        }
      }
    }
  } catch (_) {}
}
loadDotEnv();

// Bersihkan file usang jika masih tersisa di server
const deprecatedNotificationFile = path.join(
  projectRoot,
  "plugin",
  "utility",
  "notification.js",
);
if (fs.existsSync(deprecatedNotificationFile)) {
  try {
    fs.unlinkSync(deprecatedNotificationFile);
    console.log(
      "[STARTUP] Membersihkan file duplikat usang: plugin/utility/notification.js",
    );
  } catch (_) {}
}

// ── 1. Auto-update Git di Pterodactyl (Aktif saat npm start di server) ──
const isPterodactyl =
  Boolean(process.env.P_SERVER_UUID) ||
  fs.existsSync("/home/container") ||
  process.env.AUTO_UPDATE === "1";

if (isPterodactyl) {
  const branch = process.env.BRANCH || "main";
  try {
    const { remoteUrl, gitEnv, fetchEnv } = createGitAccess(
      "github.com/Aryandita/Naura-Hoshino-V2.git",
    );
    const gitDir = path.join(projectRoot, ".git");
    if (!fs.existsSync(gitDir)) {
      console.log("[STARTUP] Inisialisasi Git repository di server...");
      execSync("git init -b main 2>/dev/null || git init", {
        cwd: projectRoot,
        stdio: "ignore",
        timeout: 10000,
        env: gitEnv,
      });
    }

    setGitOrigin(remoteUrl, {
      cwd: projectRoot,
      stdio: "ignore",
      timeout: 5000,
      env: gitEnv,
    });

    console.log(`[STARTUP] Memeriksa pembaruan GitHub (origin/${branch})...`);
    execFileSync("git", ["fetch", "--", "origin", branch], {
      cwd: projectRoot,
      stdio: "pipe",
      timeout: 15000,
      env: fetchEnv,
    });
    execFileSync("git", ["checkout", "-f", "-B", branch, `origin/${branch}`], {
      cwd: projectRoot,
      stdio: "pipe",
      timeout: 15000,
      env: gitEnv,
    });
    console.log("[STARTUP] Sinkronisasi kode GitHub selesai.");
  } catch (err) {
    const safeMsg = maskToken(err.stderr ? err.stderr.toString() : err.message);
    console.warn(
      "[STARTUP] Pembaruan Git dilewati (repositori privat butuh token atau kendala jaringan):",
      safeMsg.trim(),
    );
  }
}

// ── 2. Bangun Frontend Dashboard bila belum ada atau jika sumber lebih baru ──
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
      console.warn("[STARTUP] Gagal membangun dashboard:", err.message);
    }
  }
}
