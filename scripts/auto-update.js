"use strict";

const { execFileSync, spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { createGitAccess, setGitOrigin } = require("../src/config/gitUpdate");

const rootDir = path.resolve(__dirname, "..");

function maskToken(str) {
  if (typeof str !== "string") return str;
  return str.replace(/https:\/\/[^@\s]+@/g, "https://***@");
}

// Muat file .env secara mandiri agar variabel seperti GITHUB_TOKEN langsung terbaca
function loadDotEnv() {
  const envPath = path.join(rootDir, ".env");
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

// Gerbang eksplisit: update kode destruktif hanya bila operator menyetel flag ini.
if (process.env.NAURA_ALLOW_CODE_UPDATE !== "1") {
  console.error(
    "[AUTO-UPDATE] Ditolak: set NAURA_ALLOW_CODE_UPDATE=1 secara eksplisit untuk menjalankan update kode ini.",
  );
  process.exit(1);
}

// Bersihkan file usang jika masih tersisa di server
const deprecatedNotificationFile = path.join(
  rootDir,
  "plugin",
  "utility",
  "notification.js",
);
if (fs.existsSync(deprecatedNotificationFile)) {
  try {
    fs.unlinkSync(deprecatedNotificationFile);
    console.log(
      "[AUTO-UPDATE] Membersihkan file duplikat usang: plugin/utility/notification.js",
    );
  } catch (_) {}
}

const branch = process.env.BRANCH || "main";

function runGit(args, env, timeout = 15000, stdio = "pipe") {
  try {
    execFileSync("git", args, { cwd: rootDir, stdio, timeout, env });
    return true;
  } catch (error) {
    const rawMsg = error.stderr ? error.stderr.toString() : error.message;
    console.warn(
      `[AUTO-UPDATE] Kendala pada command git:`,
      maskToken(rawMsg).trim(),
    );
    return false;
  }
}

function autoUpdate() {
  console.log("==================================================");
  console.log("🌸 [AUTO-UPDATE] Memeriksa sinkronisasi GitHub...");
  console.log("==================================================");

  const { remoteUrl, gitEnv, fetchEnv } = createGitAccess(
    "github.com/Aryandita/Naura-Hoshino-V2.git",
  );

  const gitDir = path.join(rootDir, ".git");

  if (!fs.existsSync(gitDir)) {
    console.log("📦 [AUTO-UPDATE] Folder .git belum terdeteksi.");
    console.log(
      `📦 [AUTO-UPDATE] Menghubungkan direktori ke remote (branch: ${branch})...`,
    );
    if (!runGit(["init", "-b", "main"], gitEnv, 10000, "ignore")) {
      runGit(["init"], gitEnv, 10000, "ignore");
    }
  }

  setGitOrigin(remoteUrl, {
    cwd: rootDir,
    stdio: "ignore",
    timeout: 5000,
    env: gitEnv,
  });

  console.log(
    `🔄 [AUTO-UPDATE] Menarik pembaruan terbaru dari origin/${branch}...`,
  );
  const fetched = runGit(["fetch", "--", "origin", branch], fetchEnv);
  if (
    fetched &&
    runGit(["checkout", "-f", "-B", branch, `origin/${branch}`], gitEnv)
  ) {
    console.log(
      "✅ [AUTO-UPDATE] Berhasil menyinkronkan kode ke commit terbaru!",
    );
  } else {
    throw new Error(
      "Sinkronisasi Git gagal (repositori privat butuh token atau kendala jaringan). Bot tidak dijalankan dari kode yang belum terverifikasi.",
    );
  }
}

try {
  autoUpdate();
} catch (err) {
  console.error(
    "[AUTO-UPDATE] Update gagal, bot TIDAK dijalankan:",
    maskToken(err.message),
  );
  process.exit(1);
}

console.log("🚀 [AUTO-UPDATE] Menjalankan Naura Hoshino via npm start...\n");
const child = spawn("npm", ["start"], {
  cwd: rootDir,
  stdio: "inherit",
  shell: true,
});

child.on("exit", (code) => {
  process.exit(code || 0);
});
