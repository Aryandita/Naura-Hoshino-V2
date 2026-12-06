"use strict";

/**
 * scripts/check-static-assets.js
 * Memverifikasi bahwa seluruh path file statis di `assets/...` yang direferensikan
 * oleh kode produksi di `src/` dan `plugin/` benar-benar ada di disk.
 */

const fs = require("fs");
const path = require("path");

const ROOT_DIR = path.resolve(__dirname, "..");
const SCAN_ROOTS = ["src", "plugin"];
const IGNORED_REL_FILES = new Set([path.normalize("src/config/ui/assets.js")]);
const ASSET_EXTENSIONS = /\.(png|jpe?g|webp|gif|mp3|wav|ogg|glb|svg)$/i;

function walkJsFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkJsFiles(full, out);
    } else if (
      entry.name.endsWith(".js") &&
      !entry.name.endsWith(".test.js") &&
      !entry.name.endsWith(".spec.js") &&
      !IGNORED_REL_FILES.has(path.relative(ROOT_DIR, full))
    ) {
      out.push(full);
    }
  }
  return out;
}

function stripLineComments(line) {
  const idx = line.indexOf("//");
  if (idx === -1) return line;
  const before = line.slice(0, idx);
  if (before.includes("http:") || before.includes("https:")) return line;
  return before;
}

function extractPureStringJoin(argsRaw) {
  if (argsRaw.includes("${")) return null;
  const segments = argsRaw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const assetsPos = segments.findIndex(
    (seg) => seg === '"assets"' || seg === "'assets'",
  );
  if (assetsPos === -1 || assetsPos >= segments.length - 1) return null;

  const tailSegments = segments.slice(assetsPos);
  const literalParts = [];
  for (const seg of tailSegments) {
    const m = seg.match(/^["']([^"'\r\n]+)["']$/);
    if (!m) return null;
    literalParts.push(m[1]);
  }
  const candidate = literalParts.join("/");
  return ASSET_EXTENSIONS.test(candidate) ? candidate : null;
}

function scanFileForAssetRefs(filePath) {
  const relFile = path.relative(ROOT_DIR, filePath);
  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  const refs = [];

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const line = stripLineComments(rawLine);

    // Pattern 1: string literal "./assets/..." or "assets/..."
    const litRe = /["'](?:\.\/)?(assets\/[^"'`${}\r\n]+)["']/g;
    let m;
    while ((m = litRe.exec(line)) !== null) {
      const candidate = m[1];
      if (ASSET_EXTENSIONS.test(candidate)) {
        refs.push({
          file: relFile,
          line: i + 1,
          assetRel: candidate,
        });
      }
    }
  }

  // Pattern 2: path.join(..., "assets", "sub1", "file.ext") across multiline calls
  const fullText = lines.map(stripLineComments).join("\n");
  const joinRe = /path\.join\(([^()]+)\)/g;
  let jm;
  while ((jm = joinRe.exec(fullText)) !== null) {
    const candidate = extractPureStringJoin(jm[1]);
    if (candidate) {
      const lineNum = fullText.slice(0, jm.index).split("\n").length;
      refs.push({
        file: relFile,
        line: lineNum,
        assetRel: candidate,
      });
    }
  }

  return refs;
}

function checkStaticAssets() {
  const files = SCAN_ROOTS.flatMap((dir) =>
    walkJsFiles(path.join(ROOT_DIR, dir)),
  );
  const checked = [];
  const missing = [];

  for (const f of files) {
    const refs = scanFileForAssetRefs(f);
    for (const ref of refs) {
      const target = path.join(ROOT_DIR, ref.assetRel);
      checked.push(ref);
      if (!fs.existsSync(target)) {
        missing.push(ref);
      }
    }
  }

  return { checkedCount: checked.length, missing };
}

if (require.main === module) {
  const { checkedCount, missing } = checkStaticAssets();
  if (missing.length > 0) {
    console.error(
      `GAGAL: ${missing.length} referensi aset statis tidak ditemukan (${checkedCount} diperiksa):`,
    );
    for (const item of missing) {
      console.error(`  - ${item.file}:${item.line} -> ${item.assetRel}`);
    }
    process.exit(1);
  }
  console.log(
    `OK: ${checkedCount} referensi aset statis di src/ dan plugin/ terverifikasi ada di disk.`,
  );
}

module.exports = { checkStaticAssets, scanFileForAssetRefs };
