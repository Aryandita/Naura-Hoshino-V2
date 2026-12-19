#!/usr/bin/env node
"use strict";

/**
 * scripts/sync-version.js
 * Sinkronisasi versi dari package.json (SSOT) ke seluruh codebase dan parity targets.
 * Jalankan: node scripts/sync-version.js --from <oldVer> [--check]
 */

const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const PKG_PATH = path.join(ROOT, "package.json");
const DASHBOARD_SRC = path.join(ROOT, "dashboard/src");

function readPkgVersion() {
  const pkg = JSON.parse(fs.readFileSync(PKG_PATH, "utf8"));
  return pkg.version;
}

function escapeRe(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parseFromArg() {
  const idx = process.argv.indexOf("--from");
  if (idx !== -1 && process.argv[idx + 1]) {
    return process.argv[idx + 1].replace(/^v/, "");
  }
  const eq = process.argv.find((a) => a.startsWith("--from="));
  if (eq) return eq.slice("--from=".length).replace(/^v/, "");
  return null;
}

function walk(
  dir,
  exts = [".js", ".mjs", ".json", ".html"],
  skipDirs = ["node_modules", ".git", "dist", ".kilo"],
) {
  if (!fs.existsSync(dir)) return [];
  const files = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const e of entries) {
    if (e.isDirectory()) {
      if (!skipDirs.includes(e.name)) {
        files.push(...walk(path.join(dir, e.name), exts, skipDirs));
      }
    } else if (exts.some((ext) => e.name.endsWith(ext))) {
      files.push(path.join(dir, e.name));
    }
  }
  return files;
}

function replaceVersionInFile(filePath, oldVer, newVer, dryRun = false) {
  if (!fs.existsSync(filePath)) return false;
  let content = fs.readFileSync(filePath, "utf8");
  const oldV = `v${oldVer}`;
  const newV = `v${newVer}`;
  const oldEsc = escapeRe(oldVer);
  const oldMinor = oldVer.slice(0, 3);
  const newMinor = newVer.slice(0, 3);

  let changed = false;

  if (oldVer !== newVer && content.includes(oldV)) {
    content = content.replaceAll(oldV, newV);
    changed = true;
  }

  const patterns = [
    {
      re: new RegExp(`Naura(Bot|HoshinoBot|Engine)[/-]${oldEsc}`, "g"),
      rep: `Naura$1-$2`.includes("$2")
        ? (m) => m.replace(oldVer, newVer)
        : `Naura$1/${newVer}`,
    },
    {
      re: new RegExp(`"version"\\s*:\\s*"${oldEsc}"`, "g"),
      rep: `"version": "${newVer}"`,
    },
    {
      re: new RegExp(`version:\\s*"${oldEsc}"`, "g"),
      rep: `version: "${newVer}"`,
    },
    {
      re: new RegExp(`\\*\\*Version:\\*\\*\\s*${oldEsc}`, "g"),
      rep: `**Version:** ${newVer}`,
    },
    {
      re: new RegExp(`@version\\s+${oldEsc}`, "g"),
      rep: `@version ${newVer}`,
    },
    {
      re: new RegExp(`BOT_VERSION\\s*\\|\\|\\s*"${oldEsc}"`, "g"),
      rep: `BOT_VERSION || "${newVer}"`,
    },
    {
      re: new RegExp(`ENGINE_VERSION\\s*\\|\\|\\s*"${oldEsc}"`, "g"),
      rep: `ENGINE_VERSION || "${newVer}"`,
    },
    {
      re: new RegExp(`([?&]v=)${oldEsc}`, "g"),
      rep: `$1${newVer}`,
    },
    {
      re: new RegExp(`packageJson = \\{ version: ["']${oldEsc}["'] \\}`, "g"),
      rep: `packageJson = { version: "${newVer}" }`,
    },
    {
      re: new RegExp(`(BOT_VERSION|ENGINE_VERSION)="${oldEsc}"`, "g"),
      rep: `$1="${newVer}"`,
    },
    {
      re: new RegExp(`(SSOT[^\\n]*)${oldEsc}`, "g"),
      rep: `$1${newVer}`,
    },
  ];

  if (oldMinor !== newMinor) {
    const oldMinEsc = escapeRe(oldMinor);
    patterns.push(
      {
        re: new RegExp(`Wajib Ada di v${oldMinEsc}`, "g"),
        rep: `Wajib Ada di v${newMinor}`,
      },
      {
        re: new RegExp(`Di Luar Cakupan v${oldMinEsc}`, "g"),
        rep: `Di Luar Cakupan v${newMinor}`,
      },
    );
  }

  for (const p of patterns) {
    if (p.re.test(content)) {
      content = content.replace(p.re, p.rep);
      changed = true;
    }
  }

  if (changed && !dryRun) {
    fs.writeFileSync(filePath, content, "utf8");
  }
  return changed;
}

function syncPackageLock(newVer, dryRun = false) {
  const lockPath = path.join(ROOT, "package-lock.json");
  if (!fs.existsSync(lockPath)) return false;
  const raw = fs.readFileSync(lockPath, "utf8");
  const lock = JSON.parse(raw);
  let changed = false;
  if (lock.version !== newVer) {
    lock.version = newVer;
    changed = true;
  }
  if (
    lock.packages &&
    lock.packages[""] &&
    lock.packages[""].version !== newVer
  ) {
    lock.packages[""].version = newVer;
    changed = true;
  }
  if (changed && !dryRun) {
    const eol = raw.includes("\r\n") ? "\r\n" : "\n";
    fs.writeFileSync(
      lockPath,
      JSON.stringify(lock, null, 2).replace(/\n/g, eol) + eol,
      "utf8",
    );
    console.log("[SYNC]  package-lock.json");
  }
  return changed;
}

function syncAll(oldVer, newVer, dryRun = false) {
  const extraTargets = [
    path.join(ROOT, ".env.example"),
    path.join(ROOT, "LICENSE"),
    path.join(ROOT, "PRD.md"),
    path.join(ROOT, "docs/DASHBOARD_AUDIT.md"),
    path.join(ROOT, "docs/DASHBOARD_MODERNIZATION_PHASE3.md"),
    path.join(ROOT, "scripts/view-logs.js"),
    path.join(ROOT, "scripts/build_naura_model_new.js"),
    path.join(ROOT, "dashboard/src/css/tokens.css"),
  ];

  const sourceFiles = Array.from(
    new Set([
      ...walk(path.join(ROOT, "src"), [".js", ".mjs", ".json"]),
      ...walk(path.join(ROOT, "plugin"), [".js"]),
      ...walk(DASHBOARD_SRC, [".html", ".js", ".css"]),
      ...extraTargets,
    ]),
  ).filter(
    (f) =>
      fs.existsSync(f) &&
      !f.includes("node_modules") &&
      !f.includes(".kilo") &&
      !f.includes("dist") &&
      !f.endsWith("tokens.generated.css"),
  );

  let changedCount = 0;
  if (syncPackageLock(newVer, dryRun)) changedCount++;

  for (const f of sourceFiles) {
    try {
      if (replaceVersionInFile(f, oldVer, newVer, dryRun)) {
        changedCount++;
        console.log(
          `${dryRun ? "[CHECK] " : "[SYNC] "} ${path.relative(ROOT, f)}`,
        );
      }
    } catch (e) {
      console.error(`Error processing ${f}:`, e.message);
    }
  }

  console.log(
    `\n${dryRun ? "Files needing sync" : "Files synced"}: ${changedCount}`,
  );
  return changedCount;
}

const isCheck = process.argv.includes("--check");
const targetVersion = readPkgVersion();
const fromVersion = parseFromArg() || targetVersion;

console.log(`Sync version: ${fromVersion} -> ${targetVersion}`);
console.log(`Mode: ${isCheck ? "CHECK (dry-run)" : "SYNC (write)"}\n`);

if (fromVersion === targetVersion && !isCheck) {
  console.log(
    "Catatan: gunakan --from <oldVer> bila package.json sudah dinaikkan.",
  );
}

const changes = syncAll(fromVersion, targetVersion, isCheck);
process.exit(changes > 0 && isCheck ? 1 : 0);
