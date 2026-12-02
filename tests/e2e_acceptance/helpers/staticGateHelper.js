"use strict";

const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const {
  createTestEnvironment,
} = require("../../../scripts/run-isolated-tests");

const ROOT_DIR = path.resolve(__dirname, "../../..");

const BATCH2_EMOJIS = Object.freeze([
  // Sheet u12 (9 keys)
  { key: "ui_party", fallback: "\uD83C\uDF89", sheet: "u12" },
  { key: "rpg_castle", fallback: "\uD83C\uDFF0", sheet: "u12" },
  { key: "ui_user", fallback: "\uD83D\uDC64", sheet: "u12" },
  { key: "rpg_scroll", fallback: "\uD83D\uDCDC", sheet: "u12" },
  { key: "ui_palette", fallback: "\uD83C\uDFA8", sheet: "u12" },
  { key: "ui_location", fallback: "\uD83D\uDCCD", sheet: "u12" },
  { key: "ui_crown", fallback: "\uD83D\uDC51", sheet: "u12" },
  { key: "ui_cart", fallback: "\uD83D\uDED2", sheet: "u12" },
  { key: "ui_alarm", fallback: "\u23F0", sheet: "u12" },
  // Sheet u13 (9 keys)
  { key: "ui_search", fallback: "\uD83D\uDD0D", sheet: "u13" },
  { key: "arcade_hanafuda", fallback: "\uD83C\uDFB4", sheet: "u13" },
  { key: "ui_calendar", fallback: "\uD83D\uDCC5", sheet: "u13" },
  { key: "ui_gear", fallback: "\u2699\uFE0F", sheet: "u13" },
  { key: "ui_trash", fallback: "\uD83D\uDDD1\uFE0F", sheet: "u13" },
  { key: "rpg_droplet", fallback: "\uD83D\uDCA7", sheet: "u13" },
  { key: "ui_info", fallback: "\u2139\uFE0F", sheet: "u13" },
  { key: "ui_rocket", fallback: "\uD83D\uDE80", sheet: "u13" },
  { key: "ui_link", fallback: "\uD83D\uDD17", sheet: "u13" },
]);

const NPC_5_TARGET_IDS = Object.freeze([
  "kang_deden",
  "dimas",
  "nadia",
  "raka",
  "mira",
]);

const PROTECTED_GALLERY_ORIGINALS = Object.freeze([
  "Female_character_collecting_East\u2026_2K_202607251636.jpeg",
  "Female_character_in_bunny_suit_202607251636.jpeg",
  "Female_character_wearing_nightgo\u2026_2K_202607251636.jpeg",
  "Female_character_yawning_with_gl\u2026_202607251636.jpeg",
  "Girl_character_casual_clothes_gl\u2026_202607251631.jpeg",
  "Girl_character_casual_clothes_gl\u2026_202607251632.jpeg",
  "Girl_character_flight_attendant_\u2026_202607251633 (1).jpeg",
  "Girl_character_flight_attendant_\u2026_202607251633.jpeg",
  "Girl_character_librarian_clothes\u2026_2K_202607251633.jpeg",
  "Girl_character_librarian_clothes\u2026_2K_202607251634.jpeg",
  "Girl_character_pilot_outfit_glasses_202607251632.jpeg",
  "Girl_character_wearing_nurse_uni\u2026_202607251634.jpeg",
  "Girl_character_wearing_reception\u2026_2K_202607251631 (1).jpeg",
  "Girl_character_wearing_reception\u2026_2K_202607251631.jpeg",
  "Girl_character_wedding_dress_gla\u2026_202607251631 (1).jpeg",
  "Girl_character_wedding_dress_gla\u2026_202607251631.jpeg",
  "Girl_diver_high_ponytail_2K_202607251632.jpeg",
  "Girl_in_astronaut_suit_2K_202607251632.jpeg",
  "Girl_in_firefighter_uniform_2K_202607251632.jpeg",
  "Girl_in_pirate_clothes_2K_202607251632.jpeg",
  "Girl_wearing_Bali_kebaya_dynamic\u2026_202607251634.jpeg",
  "Girl_wearing_Bali_traditional_cl\u2026_202607251631.jpeg",
  "Girl_wearing_Bali_traditional_cl\u2026_202607251632.jpeg",
  "Girl_wearing_bellgirl_outfit_2K_202607251631 (1).jpeg",
  "Girl_wearing_bellgirl_outfit_2K_202607251631.jpeg",
  "Girl_wearing_Japanese_school_uni\u2026_202607251632.jpeg",
  "Girl_wearing_Javanese_traditiona\u2026_2K_202607251632.jpeg",
  "Girl_wearing_Madura_traditional_\u2026_202607251631 (2).jpeg",
  "Girl_wearing_Madura_traditional_\u2026_202607251631.jpeg",
  "Girl_wearing_Santa_Claus_outfit_202607251634 (1).jpeg",
  "Girl_wearing_Santa_Claus_outfit_202607251634.jpeg",
  "Girl_wearing_school_uniform_glasses_202607251632.jpeg",
  "Girl_wearing_Yogyakarta_traditio\u2026_2K_202607251632.jpeg",
  "Woman_police_officer_dynamic_pose_202607251633 (1).jpeg",
  "Woman_police_officer_dynamic_pose_202607251633.jpeg",
  "Woman_wearing_sportswear_glasses_2K_202607251633.jpeg",
]);

const PROTECTED_GENERAL_FILES = Object.freeze(["MC_Logo.jpg", "qris.jpg"]);

const cliCache = new Map();

function runCli(command, args, options = {}) {
  const cacheKey = options.cache ? `${command} ${args.join(" ")}` : null;
  if (cacheKey && cliCache.has(cacheKey)) {
    return cliCache.get(cacheKey);
  }

  const isWin = process.platform === "win32";
  let execCmd = command;
  if (command === "node") {
    execCmd = process.execPath;
  } else if (isWin && (command === "npm" || command === "npx")) {
    execCmd = `${command}.cmd`;
  }

  const startMs = Date.now();
  const res = spawnSync(execCmd, args, {
    cwd: options.cwd || ROOT_DIR,
    env: options.isolatedEnv ? createTestEnvironment() : process.env,
    encoding: "utf8",
    timeout: options.timeoutMs || 45000,
    maxBuffer: 16 * 1024 * 1024,
    shell: isWin && execCmd.endsWith(".cmd"),
  });

  const outcome = {
    status: res.status ?? 1,
    stdout: res.stdout || "",
    stderr: res.stderr || "",
    error: res.error ? res.error.message : null,
    timedOut: Boolean(res.error && res.error.code === "ETIMEDOUT"),
    durationMs: Date.now() - startMs,
  };

  if (cacheKey) {
    cliCache.set(cacheKey, outcome);
  }
  return outcome;
}

function unquoteGitPath(rawPath) {
  let trimmed = rawPath.trim();
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    trimmed = trimmed.slice(1, -1);
    const bytes = [];
    for (let i = 0; i < trimmed.length; i++) {
      if (trimmed[i] === "\\" && i + 1 < trimmed.length) {
        const oct = trimmed.slice(i + 1, i + 4);
        if (/^[0-7]{3}$/.test(oct)) {
          bytes.push(parseInt(oct, 8));
          i += 3;
          continue;
        }
        const esc = trimmed[i + 1];
        if (esc === '"' || esc === "\\") {
          bytes.push(esc.charCodeAt(0));
          i += 1;
          continue;
        }
      }
      bytes.push(...Buffer.from(trimmed[i], "utf8"));
    }
    return Buffer.from(bytes).toString("utf8");
  }
  return trimmed;
}

function getGitStatusEntries(pathFilter = null) {
  const args = ["status", "--short", "--untracked-files=all"];
  if (pathFilter) args.push("--", pathFilter);
  const res = runCli("git", args, { timeoutMs: 20000 });
  if (res.status !== 0) {
    throw new Error(`git status failed: ${res.stderr || res.stdout}`);
  }
  const entries = [];
  for (const line of res.stdout.split(/\r?\n/)) {
    if (!line || line.length < 4) continue;
    const code = line.slice(0, 2);
    let rawPath = line.slice(3);
    if (rawPath.includes(" -> ")) {
      rawPath = rawPath.split(" -> ").pop();
    }
    entries.push({
      code,
      path: unquoteGitPath(rawPath).replace(/\\/g, "/"),
    });
  }
  return entries;
}

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function inspectPng(fileOrBuffer) {
  const buf = Buffer.isBuffer(fileOrBuffer)
    ? fileOrBuffer
    : fs.readFileSync(fileOrBuffer);
  const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (buf.length < 33 || !buf.subarray(0, 8).equals(PNG_SIG)) {
    return { valid: false, error: "Invalid PNG signature" };
  }

  let offset = 8;
  let ihdr = null;
  const idatChunks = [];
  let sawIend = false;

  while (offset + 12 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.toString("ascii", offset + 4, offset + 8);
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd + 4 > buf.length) {
      return { valid: false, error: `Truncated chunk ${type}` };
    }
    const data = buf.subarray(dataStart, dataEnd);
    const expectedCrc = buf.readUInt32BE(dataEnd);
    const actualCrc = zlib.crc32(buf.subarray(offset + 4, dataEnd)) >>> 0;
    if (expectedCrc !== actualCrc) {
      return { valid: false, error: `Invalid CRC for chunk ${type}` };
    }
    if (type === "IHDR") {
      if (length !== 13) {
        return { valid: false, error: "Invalid IHDR length" };
      }
      ihdr = {
        width: data.readUInt32BE(0),
        height: data.readUInt32BE(4),
        bitDepth: data[8],
        colorType: data[9],
        compression: data[10],
        filter: data[11],
        interlace: data[12],
      };
    } else if (type === "IDAT") {
      idatChunks.push(data);
    } else if (type === "IEND") {
      sawIend = true;
      break;
    }
    offset = dataEnd + 4;
  }

  if (!ihdr || !sawIend || idatChunks.length === 0) {
    return { valid: false, error: "Missing IHDR, IDAT, or IEND chunk" };
  }

  if (ihdr.interlace !== 0) {
    return {
      valid: false,
      ...ihdr,
      byteLength: buf.length,
      error: `Unsupported interlaced PNG (interlace=${ihdr.interlace})`,
    };
  }

  let cornersAlpha = null;
  let allCornersTransparent = false;

  if (
    ihdr.colorType === 6 &&
    ihdr.bitDepth === 8 &&
    ihdr.interlace === 0 &&
    ihdr.width > 0 &&
    ihdr.height > 0
  ) {
    let raw;
    try {
      raw = zlib.inflateSync(Buffer.concat(idatChunks));
    } catch (err) {
      return {
        valid: false,
        ...ihdr,
        byteLength: buf.length,
        error: `IDAT inflate failed: ${err.message}`,
      };
    }

    const bpp = 4;
    const rowBytes = ihdr.width * bpp;
    const expectedLen = (rowBytes + 1) * ihdr.height;
    if (raw.length < expectedLen) {
      return {
        valid: false,
        ...ihdr,
        byteLength: buf.length,
        error: "Inflated IDAT data shorter than expected scanlines",
      };
    }

    let prev = Buffer.alloc(rowBytes);
    let firstRow = null;
    let lastRow = null;

    for (let y = 0; y < ihdr.height; y++) {
      const rowOffset = y * (rowBytes + 1);
      const filterType = raw[rowOffset];
      const curr = Buffer.alloc(rowBytes);

      for (let i = 0; i < rowBytes; i++) {
        const x = raw[rowOffset + 1 + i];
        const a = i >= bpp ? curr[i - bpp] : 0;
        const b = prev[i];
        const c = i >= bpp ? prev[i - bpp] : 0;
        let val = x;
        if (filterType === 1) val = (x + a) & 0xff;
        else if (filterType === 2) val = (x + b) & 0xff;
        else if (filterType === 3) val = (x + ((a + b) >> 1)) & 0xff;
        else if (filterType === 4) val = (x + paethPredictor(a, b, c)) & 0xff;
        else if (filterType !== 0) {
          return {
            valid: false,
            ...ihdr,
            byteLength: buf.length,
            error: `Unsupported PNG filter type ${filterType}`,
          };
        }
        curr[i] = val;
      }

      if (y === 0) firstRow = curr;
      if (y === ihdr.height - 1) lastRow = curr;
      prev = curr;
    }

    const tl = firstRow[3];
    const tr = firstRow[(ihdr.width - 1) * 4 + 3];
    const bl = lastRow[3];
    const br = lastRow[(ihdr.width - 1) * 4 + 3];
    cornersAlpha = { tl, tr, bl, br };
    allCornersTransparent = tl === 0 && tr === 0 && bl === 0 && br === 0;
  }

  return {
    valid: true,
    ...ihdr,
    byteLength: buf.length,
    cornersAlpha,
    allCornersTransparent,
  };
}

function createSyntheticPng({
  width = 128,
  height = 128,
  colorType = 6,
  bitDepth = 8,
  interlace = 0,
  rgba = [0, 0, 0, 0],
} = {}) {
  const bpp = colorType === 6 ? 4 : 3;
  const rowBytes = width * bpp;
  const raw = Buffer.alloc((rowBytes + 1) * height);
  for (let y = 0; y < height; y++) {
    const start = y * (rowBytes + 1);
    raw[start] = 0;
    for (let x = 0; x < width; x++) {
      const p = start + 1 + x * bpp;
      raw[p] = rgba[0] ?? 0;
      raw[p + 1] = rgba[1] ?? 0;
      raw[p + 2] = rgba[2] ?? 0;
      if (bpp === 4) raw[p + 3] = rgba[3] ?? 0;
    }
  }

  function makeChunk(type, data) {
    const lenBuf = Buffer.alloc(4);
    lenBuf.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, "ascii");
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(zlib.crc32(Buffer.concat([typeBuf, data])) >>> 0, 0);
    return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = bitDepth;
  ihdr[9] = colorType;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = interlace;

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    makeChunk("IHDR", ihdr),
    makeChunk("IDAT", zlib.deflateSync(raw)),
    makeChunk("IEND", Buffer.alloc(0)),
  ]);
}

function evaluateR2Assets(scope = "all") {
  const requireFlag = process.env.REQUIRE_CANVA_ASSETS === "1";
  const targets = [];

  if (scope === "all" || scope === "emojis") {
    for (const item of BATCH2_EMOJIS) {
      targets.push({
        group: "master",
        key: item.key,
        relPath: `assets/emojis/PNG/${item.key}.png`,
        expectedW: 512,
        expectedH: 512,
        maxBytes: 5 * 1024 * 1024,
        requireTransparentCorners: true,
      });
      targets.push({
        group: "uploadable",
        key: item.key,
        relPath: `assets/emojis/naura_custom/${item.key}.png`,
        expectedW: 128,
        expectedH: 128,
        maxBytes: 256 * 1024,
        requireTransparentCorners: true,
      });
    }
  }

  if (scope === "all" || scope === "npcs") {
    for (const id of NPC_5_TARGET_IDS) {
      targets.push({
        group: "npc",
        key: id,
        relPath: `assets/survival/roam/npcs/${id}/${id}_neutral.png`,
        expectedW: 1024,
        expectedH: 1024,
        maxBytes: 10 * 1024 * 1024,
        requireTransparentCorners: true,
      });
    }
  }

  const missing = [];
  const invalidAssets = [];
  let presentCount = 0;

  for (const t of targets) {
    const absPath = path.join(ROOT_DIR, t.relPath);
    if (!fs.existsSync(absPath)) {
      missing.push(t.relPath);
      continue;
    }
    presentCount++;
    const info = inspectPng(absPath);
    if (!info.valid) {
      invalidAssets.push(`${t.relPath}: ${info.error}`);
      continue;
    }
    if (info.bitDepth !== 8 || info.colorType !== 6) {
      invalidAssets.push(
        `${t.relPath}: expected 8-bit RGBA (colorType=6), got bitDepth=${info.bitDepth} colorType=${info.colorType}`,
      );
    }
    if (info.width !== t.expectedW || info.height !== t.expectedH) {
      invalidAssets.push(
        `${t.relPath}: expected ${t.expectedW}x${t.expectedH}, got ${info.width}x${info.height}`,
      );
    }
    if (info.byteLength >= t.maxBytes) {
      invalidAssets.push(
        `${t.relPath}: size ${info.byteLength} bytes >= limit ${t.maxBytes}`,
      );
    }
    if (t.requireTransparentCorners && !info.allCornersTransparent) {
      invalidAssets.push(
        `${t.relPath}: corners not transparent (${JSON.stringify(info.cornersAlpha)})`,
      );
    }
  }

  let state = "PASS";
  if (invalidAssets.length > 0 || (presentCount > 0 && missing.length > 0)) {
    state = "FAIL_PARTIAL_OR_INVALID";
  } else if (missing.length > 0) {
    state = requireFlag ? "FAIL_MISSING_REQUIRED" : "SKIP_BLOCKER_PENDING";
  }

  return {
    scope,
    requireFlag,
    totalExpected: targets.length,
    presentCount,
    missing,
    invalidAssets,
    state,
  };
}

function collectJsFilesRecursive(dirPath, out = []) {
  if (!fs.existsSync(dirPath)) return out;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name === ".git") continue;
      collectJsFilesRecursive(full, out);
    } else if (entry.isFile() && entry.name.endsWith(".js")) {
      out.push(full);
    }
  }
  return out;
}

let cachedPluginSlashReport = null;

function inspectPluginSlashDescriptions(options = {}) {
  if (!options.noCache && cachedPluginSlashReport) {
    return cachedPluginSlashReport;
  }

  const childScript = [
    'const fs = require("node:fs");',
    'const path = require("node:path");',
    "function walk(d, out = []) {",
    "  for (const e of fs.readdirSync(d, { withFileTypes: true })) {",
    "    const f = path.join(d, e.name);",
    "    if (e.isDirectory()) walk(f, out);",
    '    else if (e.isFile() && e.name.endsWith(".js") && !e.name.endsWith(".test.js")) out.push(f);',
    "  }",
    "  return out;",
    "}",
    'function collectDesc(node, trail = "root", out = []) {',
    '  if (!node || typeof node !== "object") return out;',
    '  if (typeof node.description === "string") out.push({ trail, description: node.description });',
    "  if (Array.isArray(node.options)) {",
    '    for (const opt of node.options) collectDesc(opt, `${trail}.${opt.name || "?"}`, out);',
    "  }",
    "  return out;",
    "}",
    'const files = walk("plugin");',
    "const requireErrors = [];",
    "const tagViolations = [];",
    "let commandCount = 0;",
    "for (const file of files) {",
    "  let mod;",
    "  try {",
    "    mod = require(path.resolve(file));",
    "  } catch (err) {",
    '    requireErrors.push({ file: file.replace(/\\\\/g, "/"), message: err && err.message ? err.message : String(err) });',
    "    continue;",
    "  }",
    '  if (!mod || !mod.data || typeof mod.data.toJSON !== "function") continue;',
    "  commandCount++;",
    "  const descriptions = collectDesc(mod.data.toJSON());",
    "  for (const item of descriptions) {",
    "    if (/<a?:\\w+:\\d+>/.test(item.description)) {",
    '      tagViolations.push(`${file.replace(/\\\\/g, "/")} (${item.trail}): ${item.description}`);',
    "    }",
    "  }",
    "}",
    'console.log("__E2E_PLUGIN_SLASH__" + JSON.stringify({ totalFiles: files.length, commandCount, requireErrors, tagViolations }));',
    "process.exit(0);",
  ].join("\n");

  const timeoutMs = options.timeoutMs || 180000;
  const res = runCli("node", ["-e", childScript], {
    isolatedEnv: true,
    timeoutMs,
  });

  if (res.timedOut) {
    throw new Error(
      `Isolated plugin slash inspection timed out after ${timeoutMs}ms`,
    );
  }
  if (res.status !== 0) {
    throw new Error(
      `Isolated plugin slash inspection failed (status=${res.status}):\n${res.stdout}\n${res.stderr}`,
    );
  }

  const markerLine = res.stdout
    .split(/\r?\n/)
    .find((line) => line.startsWith("__E2E_PLUGIN_SLASH__"));
  if (!markerLine) {
    throw new Error(
      `Isolated plugin slash inspection produced no result marker.\nSTDOUT:\n${res.stdout}\nSTDERR:\n${res.stderr}`,
    );
  }

  const report = JSON.parse(markerLine.slice("__E2E_PLUGIN_SLASH__".length));
  if (!options.noCache) {
    cachedPluginSlashReport = report;
  }
  return report;
}

function skipTemplateInterpolation(text, startIdx) {
  let braceDepth = 1;
  let i = startIdx;
  while (i < text.length && braceDepth > 0) {
    const ch = text[i];
    if (ch === "'" || ch === '"' || ch === "`") {
      i = skipStringOrTemplate(text, i);
      continue;
    }
    if (ch === "/" && text[i + 1] === "/") {
      const nl = text.indexOf("\n", i + 2);
      i = nl === -1 ? text.length : nl + 1;
      continue;
    }
    if (ch === "/" && text[i + 1] === "*") {
      const end = text.indexOf("*/", i + 2);
      i = end === -1 ? text.length : end + 2;
      continue;
    }
    if (ch === "{") braceDepth++;
    else if (ch === "}") braceDepth--;
    i++;
  }
  return i;
}

function skipStringOrTemplate(text, startIdx) {
  const quote = text[startIdx];
  let i = startIdx + 1;
  while (i < text.length) {
    const ch = text[i];
    if (ch === "\\") {
      i += 2;
      continue;
    }
    if (quote === "`" && ch === "$" && text[i + 1] === "{") {
      i = skipTemplateInterpolation(text, i + 2);
      continue;
    }
    if (ch === quote) {
      return i + 1;
    }
    i++;
  }
  return text.length;
}

function extractBalancedCalls(text, needle) {
  const calls = [];
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch === "'" || ch === '"' || ch === "`") {
      i = skipStringOrTemplate(text, i);
      continue;
    }
    if (ch === "/" && text[i + 1] === "/") {
      const nl = text.indexOf("\n", i + 2);
      i = nl === -1 ? text.length : nl + 1;
      continue;
    }
    if (ch === "/" && text[i + 1] === "*") {
      const end = text.indexOf("*/", i + 2);
      i = end === -1 ? text.length : end + 2;
      continue;
    }
    if (text.startsWith(needle, i)) {
      const openIdx = i + needle.length - 1;
      let depth = 0;
      let j = openIdx;
      let endIdx = -1;
      while (j < text.length) {
        const c = text[j];
        if (c === "'" || c === '"' || c === "`") {
          j = skipStringOrTemplate(text, j);
          continue;
        }
        if (c === "/" && text[j + 1] === "/") {
          const nl = text.indexOf("\n", j + 2);
          j = nl === -1 ? text.length : nl + 1;
          continue;
        }
        if (c === "/" && text[j + 1] === "*") {
          const end = text.indexOf("*/", j + 2);
          j = end === -1 ? text.length : end + 2;
          continue;
        }
        if (c === "(") depth++;
        else if (c === ")") {
          depth--;
          if (depth === 0) {
            endIdx = j;
            break;
          }
        }
        j++;
      }
      if (endIdx !== -1) {
        calls.push({
          startIdx: i,
          endIdx: endIdx + 1,
          arg: text.slice(openIdx + 1, endIdx).trim(),
        });
        i = endIdx + 1;
        continue;
      }
    }
    i++;
  }
  return calls;
}

function findStatementEnd(text, fromIdx) {
  let parenDepth = 0;
  let bracketDepth = 0;
  let braceDepth = 0;
  let i = fromIdx;
  while (i < text.length) {
    const c = text[i];
    if (c === "'" || c === '"' || c === "`") {
      i = skipStringOrTemplate(text, i);
      continue;
    }
    if (c === "/" && text[i + 1] === "/") {
      const nl = text.indexOf("\n", i + 2);
      i = nl === -1 ? text.length : nl + 1;
      continue;
    }
    if (c === "/" && text[i + 1] === "*") {
      const end = text.indexOf("*/", i + 2);
      i = end === -1 ? text.length : end + 2;
      continue;
    }
    if (c === "(") parenDepth++;
    else if (c === ")") {
      if (parenDepth === 0) return i;
      parenDepth--;
    } else if (c === "[") bracketDepth++;
    else if (c === "]") {
      if (bracketDepth === 0) return i;
      bracketDepth--;
    } else if (c === "{") braceDepth++;
    else if (c === "}") {
      if (braceDepth === 0) return i;
      braceDepth--;
    } else if (
      (c === ";" || c === ",") &&
      parenDepth === 0 &&
      bracketDepth === 0 &&
      braceDepth === 0
    ) {
      return i;
    }
    i++;
  }
  return text.length;
}

function getMappedUnicodeSet() {
  const ce = require(path.join(ROOT_DIR, "src/config/ui/customEmojis"));
  return [
    ...new Set([
      ...Object.values(ce.fallbackEmojis || {}),
      ...Object.values(ce.unicodeReplacementFallbacks || {}),
    ]),
  ]
    .filter((v) => typeof v === "string" && v.length > 0)
    .sort((a, b) => b.length - a.length);
}

function findSetLabelViolations(files) {
  const mappedEmojis = getMappedUnicodeSet();
  const violations = [];
  for (const file of files) {
    if (file.endsWith(".test.js")) continue;
    const text = fs.readFileSync(file, "utf8");
    const calls = extractBalancedCalls(text, ".setLabel(");
    const rel = path.relative(ROOT_DIR, file);
    for (const call of calls) {
      if (/<a?:\w+:\d+>/.test(call.arg) || /ui\.getEmoji\(/.test(call.arg)) {
        violations.push(
          `${rel}: custom emoji tag or ui.getEmoji() inside .setLabel(${call.arg.slice(0, 60)})`,
        );
        continue;
      }

      const strMatch = call.arg.match(/^(["'`])([\s\S]*)\1$/);
      if (strMatch) {
        const inner = strMatch[2].trimStart();
        const leadingMapped = mappedEmojis.find((em) => inner.startsWith(em));
        if (leadingMapped) {
          const stmtEnd = findStatementEnd(text, call.endIdx);
          const chainTail = text.slice(call.endIdx, stmtEnd);
          const stmtHead = text.slice(
            Math.max(0, call.startIdx - 240),
            call.startIdx,
          );
          const hasChainedEmoji =
            chainTail.includes(".setEmoji(") || stmtHead.includes(".setEmoji(");
          if (!hasChainedEmoji) {
            violations.push(
              `${rel}: unextracted mapped Unicode emoji "${leadingMapped}" in .setLabel(${call.arg.slice(0, 60)})`,
            );
          }
        }
      }
    }
  }
  return violations;
}

module.exports = {
  ROOT_DIR,
  BATCH2_EMOJIS,
  NPC_5_TARGET_IDS,
  PROTECTED_GALLERY_ORIGINALS,
  PROTECTED_GENERAL_FILES,
  runCli,
  unquoteGitPath,
  getGitStatusEntries,
  inspectPng,
  createSyntheticPng,
  evaluateR2Assets,
  collectJsFilesRecursive,
  inspectPluginSlashDescriptions,
  extractBalancedCalls,
  findSetLabelViolations,
};
