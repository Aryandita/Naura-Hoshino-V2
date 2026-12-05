"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { execSync } = require("node:child_process");

const ROOT_DIR = path.resolve(__dirname, "..");
const STAGING_DIR = path.join(ROOT_DIR, "tmp_deploy_staging");
const OUTPUT_ZIP = path.join(ROOT_DIR, "Naura_Hoshino_V2_Deploy_Package.zip");

console.log("==================================================");
console.log("📦 Packaging Naura Hoshino V2 Deployment Archive");
console.log("==================================================");

// 1. Bersihkan staging dan zip lama jika ada
if (fs.existsSync(STAGING_DIR)) {
  fs.rmSync(STAGING_DIR, { recursive: true, force: true });
}
if (fs.existsSync(OUTPUT_ZIP)) {
  fs.unlinkSync(OUTPUT_ZIP);
}
fs.mkdirSync(STAGING_DIR, { recursive: true });

// 2. Daftar folder yang akan disalin
const DIRS_TO_COPY = [
  ".github",
  "assets",
  "dashboard",
  "docker",
  "docs",
  "plugin",
  "scripts",
  "src",
];

// Daftar file root yang akan disalin
const FILES_TO_COPY = [
  ".dockerignore",
  ".env.example",
  ".gitignore",
  ".npmrc",
  ".prettierignore",
  "AGENTS.md",
  "CHANGELOG.md",
  "DEPLOY_GUIDE.md",
  "DESIGN.md",
  "Dockerfile",
  "docker-compose.yml",
  "eslint.config.js",
  "index.js",
  "LICENSE",
  "package.json",
  "package-lock.json",
  "playwright.config.js",
  "PRD.md",
  "README.md",
  "REPOSITORY_STRUCTURE.md",
  "RULES.md",
  "SECURITY.md",
  "shard.js",
  "TODO.md",
  "vitest.config.js",
];

function shouldExclude(srcPath) {
  const base = path.basename(srcPath);

  // Kredensial lokal tidak pernah masuk arsip deploy.
  if (base === ".env" || (base.startsWith(".env.") && base !== ".env.example"))
    return true;
  if (
    base === "cookies.txt" ||
    base.endsWith(".cookie") ||
    base.endsWith(".cookies") ||
    (base.includes("cookies") && base.endsWith(".txt"))
  )
    return true;
  if (base.endsWith(".pem") || base.endsWith(".crt") || base.endsWith(".key"))
    return true;
  if (base === "mcp_config.json" || base === "mcp.json") return true;
  if (srcPath.includes(".loader_backup")) return true;
  const rel = path.relative(ROOT_DIR, srcPath).replace(/\\/g, "/");

  if (rel.includes("node_modules")) return true;
  if (rel.includes(".git/") || rel === ".git") return true;
  if (rel.includes(".cache/") || rel === ".cache") return true;
  if (rel.includes(".codegraph/") || rel === ".codegraph") return true;
  if (rel.includes("backups/") || rel === "backups") return true;
  if (rel.includes("scratch/") || rel === "scratch") return true;
  if (rel.includes("testsprite_tests/")) return true;
  if (
    rel.endsWith(".zip") ||
    rel.endsWith(".tar.gz") ||
    rel.endsWith(".rar") ||
    rel.endsWith(".7z")
  )
    return true;
  if (rel.endsWith(".obj")) return true;
  if (rel.includes("assets/3D Model Naura/extracted")) return true;
  if (
    rel.endsWith(".sqlite") ||
    rel.endsWith(".sqlite3") ||
    rel.endsWith(".sqlite-wal") ||
    rel.endsWith(".sqlite-shm") ||
    rel.endsWith(".sqlite.synced") ||
    rel.endsWith(".db")
  )
    return true;
  if (rel.endsWith(".log")) return true;

  return false;
}

function copyRecursive(src, dest) {
  if (shouldExclude(src)) return;

  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    if (!fs.existsSync(dest)) {
      fs.mkdirSync(dest, { recursive: true });
    }
    const items = fs.readdirSync(src);
    for (const item of items) {
      copyRecursive(path.join(src, item), path.join(dest, item));
    }
  } else {
    fs.copyFileSync(src, dest);
  }
}

// 3. Salin direktori ke staging
console.log("\n📁 Menyalin folder terpilih ke area staging...");
for (const dirName of DIRS_TO_COPY) {
  const src = path.join(ROOT_DIR, dirName);
  const dest = path.join(STAGING_DIR, dirName);
  if (fs.existsSync(src)) {
    process.stdout.write(`  • Menyalin ${dirName}... `);
    copyRecursive(src, dest);
    console.log("OK");
  }
}

// 4. Salin file root ke staging
console.log("\n📄 Menyalin file root terpilih ke area staging...");
for (const fileName of FILES_TO_COPY) {
  const src = path.join(ROOT_DIR, fileName);
  const dest = path.join(STAGING_DIR, fileName);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, dest);
    console.log(`  • Menyalin ${fileName}`);
  } else {
    console.log(`  - Melewati ${fileName} (tidak ditemukan)`);
  }
}

// 5. Audit staging: arsip deploy tidak boleh memuat kredensial lokal.
function auditStaging(dir) {
  for (const item of fs.readdirSync(dir)) {
    const fullPath = path.join(dir, item);
    if (fs.statSync(fullPath).isDirectory()) {
      auditStaging(fullPath);
    } else if (
      item === ".env" ||
      (item.startsWith(".env.") && item !== ".env.example") ||
      item === "cookies.txt" ||
      item.endsWith(".cookie") ||
      item.endsWith(".cookies") ||
      item.endsWith(".pem") ||
      item.endsWith(".crt") ||
      item.endsWith(".key") ||
      item === "mcp_config.json" ||
      item === "mcp.json"
    ) {
      throw new Error(
        "BAHAYA: File sensitif ditemukan di staging arsip deploy: " + item,
      );
    }
  }
}
auditStaging(STAGING_DIR);
console.log(
  "  Audit staging lolos: tidak ada .env/cookie/kunci di arsip deploy.",
);

// 6. Kompresi menggunakan tar bsdtar bawaan Windows ke format zip
console.log("\n🗜️  Membuat file arsip ZIP...");
try {
  execSync(`tar -a -c -f "${OUTPUT_ZIP}" *`, {
    cwd: STAGING_DIR,
    stdio: "inherit",
  });
  console.log("✅ Arsip ZIP berhasil dibuat.");
} catch (err) {
  console.error("❌ Gagal membuat zip dengan tar:", err.message);
  process.exit(1);
}

// 6. Bersihkan area staging
console.log("\n🧹 Membersihkan area staging...");
fs.rmSync(STAGING_DIR, { recursive: true, force: true });

// 7. Tampilkan info ukuran file zip
const zipStats = fs.statSync(OUTPUT_ZIP);
const sizeMB = (zipStats.size / (1024 * 1024)).toFixed(2);
console.log("\n🎉 SELESAI!");
console.log(`📦 Lokasi Arsip: ${OUTPUT_ZIP}`);
console.log(
  `📊 Ukuran File : ${sizeMB} MB (${zipStats.size.toLocaleString("id-ID")} bytes)`,
);
console.log("==================================================");
