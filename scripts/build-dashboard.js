"use strict";

/**
 * Wrapper build dashboard.
 *
 * Vite memiliki bug html-inline-proxy ("No matching HTML proxy module
 * found") saat REALPATH proyek Windows mengandung SPASI, contoh:
 * "d:/Naura Hoshino V2".
 *
 * Solusi: salin sumber frontend (src, public, vite.config.mjs) ke folder build
 * tanpa spasi di %TEMP%, junction-kan node_modules root agar dependensi tidak diduplikasi,
 * jalankan build di sana, lalu salin dist/ kembali ke dashboard/dist.
 */

const { execFileSync, execSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const projectRoot = path.resolve(__dirname, "..");
const dashboardDir = path.join(projectRoot, "dashboard");
const buildParent =
  process.env.NAURA_BUILD_DIR ||
  path.join(os.tmpdir(), "naura-dashboard-build");
let buildRoot;

const COPY_FILES = ["vite.config.mjs"];
const COPY_DIRS = ["src", "public"];

function ensureNodeModulesLink() {
  const link = path.join(buildRoot, "node_modules");
  const realTarget = path.join(projectRoot, "node_modules");

  let existing = null;
  try {
    existing = fs.readlinkSync(link);
  } catch {
    // Belum ada; akan dibuat.
  }

  if (!existing && !fs.existsSync(link)) {
    if (process.platform === "win32") {
      execFileSync("cmd.exe", ["/d", "/c", "mklink", "/J", link, realTarget]);
    } else {
      try {
        fs.symlinkSync(realTarget, link);
      } catch (err) {
        console.warn(`[BUILD] Symlink failed: ${err.message}`);
      }
    }
    console.log(`[BUILD] Junction/symlink node_modules dibuat.`);
  }
}

function publishBuild(stage) {
  if (!fs.existsSync(path.join(stage, "src", "pages", "index.html"))) {
    throw new Error(
      "Build dashboard tidak lengkap: index.html tidak ditemukan",
    );
  }
  fs.copyFileSync(
    path.join(stage, "src", "pages", "index.html"),
    path.join(stage, "index.html"),
  );
  fs.writeFileSync(path.join(stage, ".naura-build-complete"), "ok\n");
  const target = path.join(dashboardDir, "dist");
  const backup = path.join(dashboardDir, ".dist-backup-" + process.pid);
  if (fs.existsSync(backup))
    throw new Error("Backup dashboard sudah ada: " + backup);
  const hadPrevious = fs.existsSync(target);
  try {
    if (hadPrevious) fs.renameSync(target, backup);
    try {
      fs.renameSync(stage, target);
    } catch (err) {
      if (hadPrevious && fs.existsSync(backup) && !fs.existsSync(target)) {
        fs.renameSync(backup, target);
      }
      throw err;
    }
    if (hadPrevious && fs.existsSync(backup)) {
      fs.rmSync(backup, { recursive: true, force: true });
    }
  } catch (err) {
    if (
      err &&
      (err.code === "EPERM" || err.code === "EBUSY" || err.code === "EACCES")
    ) {
      fs.cpSync(stage, target, { recursive: true, force: true });
      fs.rmSync(stage, { recursive: true, force: true });
      if (fs.existsSync(backup)) {
        fs.rmSync(backup, { recursive: true, force: true });
      }
      return;
    }
    throw err;
  }
}

function buildMotionVendorBundle() {
  const entry = path.join(dashboardDir, "src", "js", "motionEngine.js");
  const outfile = path.join(
    dashboardDir,
    "public",
    "vendor",
    "naura-motion.bundle.js",
  );
  if (!fs.existsSync(entry)) return;
  const esbuild = require("esbuild");
  fs.mkdirSync(path.dirname(outfile), { recursive: true });
  esbuild.buildSync({
    entryPoints: [entry],
    outfile,
    bundle: true,
    format: "esm",
    minify: true,
    legalComments: "none",
    target: ["es2020"],
    platform: "browser",
  });
  console.log(
    "[BUILD] Bundle vendor motion tersimpan di dashboard/public/vendor/naura-motion.bundle.js",
  );
}

function main() {
  if (!fs.existsSync(dashboardDir)) {
    console.error("[BUILD] Folder dashboard tidak ditemukan.");
    process.exit(1);
  }

  // Kompilasi Tailwind CSS terlebih dahulu
  console.log("[BUILD] Mengompilasi Tailwind CSS...");
  try {
    execSync("npm run build:css", {
      cwd: projectRoot,
      stdio: "inherit",
    });
  } catch (err) {
    console.warn(`[BUILD] Peringatan: build:css gagal (${err.message}).`);
    throw err;
  }

  buildMotionVendorBundle();

  // Build di staging agar dist aktif tetap utuh jika Vite atau disk gagal.
  if (!projectRoot.includes(" ")) {
    const stage = fs.mkdtempSync(path.join(dashboardDir, ".dist-stage-"));
    try {
      execFileSync(
        process.execPath,
        [
          path.join(
            path.dirname(require.resolve("vite/package.json")),
            "bin",
            "vite.js",
          ),
          "build",
          "--config",
          "vite.config.mjs",
          "--configLoader",
          "runner",
          "--outDir",
          stage,
        ],
        {
          cwd: dashboardDir,
          stdio: "inherit",
          env: { ...process.env, NAURA_DASHBOARD_OUT_DIR: stage },
        },
      );
      publishBuild(stage);
    } finally {
      fs.rmSync(stage, { recursive: true, force: true });
    }
    return;
  }

  // Setiap build memakai direktori sementara baru di bawah parent yang dipilih.
  fs.mkdirSync(buildParent, { recursive: true });
  buildRoot = fs.mkdtempSync(path.join(buildParent, "run-"));
  try {
    for (const file of COPY_FILES) {
      const srcFile = path.join(dashboardDir, file);
      if (fs.existsSync(srcFile)) {
        fs.copyFileSync(srcFile, path.join(buildRoot, file));
      }
    }
    for (const dir of COPY_DIRS) {
      const srcDir = path.join(dashboardDir, dir);
      if (fs.existsSync(srcDir)) {
        fs.cpSync(srcDir, path.join(buildRoot, dir), {
          recursive: true,
        });
      }
    }
    ensureNodeModulesLink();

    // 2. Build di path tanpa spasi.
    console.log(`[BUILD] Build dari: ${buildRoot}`);
    execSync("npx vite build --config vite.config.mjs --configLoader runner", {
      cwd: buildRoot,
      stdio: "inherit",
    });

    // Salin ke staging pada filesystem tujuan sebelum menukar build aktif.
    const stage = fs.mkdtempSync(path.join(dashboardDir, ".dist-stage-"));
    try {
      fs.cpSync(path.join(buildRoot, "dist"), stage, { recursive: true });
      const originalJs = path.join(dashboardDir, "src", "js");
      if (fs.existsSync(originalJs)) {
        fs.cpSync(originalJs, path.join(stage, "src", "js"), {
          recursive: true,
        });
      }
      publishBuild(stage);
    } finally {
      fs.rmSync(stage, { recursive: true, force: true });
    }

    console.log(
      `[BUILD] dist tersalin ke ${path.join(dashboardDir, "dist")} (termasuk root index.html dan src/js)`,
    );
  } finally {
    fs.rmSync(buildRoot, { recursive: true, force: true });
  }
}

main();
