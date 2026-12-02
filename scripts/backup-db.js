"use strict";

/**
 * backup-db.js - Automated Database Binary Backup & Portable Encryption
 *
 * Mengotomatiskan full binary dump untuk PostgreSQL (pg_dump format custom -Fc)
 * dan MongoDB (mongodump format archive gzipped).
 * Mengenkripsi output secara portabel lintas mesin menggunakan magic header
 * NHBKP1 + PBKDF2-HMAC-SHA256 (210.000 iterasi) + AES-256-GCM dari backupManager.js.
 *
 * Menegakkan perlindungan keamanan read-only: menolak setiap argumen berbahaya
 * atau destruktif (seperti --drop, --clean, --create-slot, dll).
 *
 * Penggunaan CLI:
 *   node scripts/backup-db.js --all
 *   node scripts/backup-db.js --pg
 *   node scripts/backup-db.js --mongo
 *   node scripts/backup-db.js --all --dry-run
 *   node scripts/backup-db.js --all --output-dir ./backups --passphrase "secret123456"
 */

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { spawnSync } = require("child_process");
const env = require("../src/config/env");
const {
  encryptBackupBuffer,
  resolveBackupDir,
} = require("../src/managers/backupManager");

const C = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
  cyan: "\x1b[36m",
  red: "\x1b[31m",
  gray: "\x1b[90m",
};

// Daftar flag terlarang yang berpotensi merusak atau memutasi data saat backup
const FORBIDDEN_BACKUP_FLAGS = [
  "--drop",
  "--clean",
  "--create-slot",
  "--drop-slot",
  "--if-exists",
  "--delete",
  "--drop-database",
  "--drop-collection",
  "--eval",
];

/**
 * Memeriksa apakah argumen CLI mengandung flag destruktif/mutasi.
 *
 * @param {string[]|string} flags
 */
function assertReadOnlyFlags(flags) {
  const list = Array.isArray(flags)
    ? flags
    : typeof flags === "string"
      ? flags.split(/\s+/)
      : [];

  for (const item of list) {
    if (!item) continue;
    const lower = String(item).toLowerCase().trim();
    for (const forbidden of FORBIDDEN_BACKUP_FLAGS) {
      if (lower === forbidden || lower.startsWith(`${forbidden}=`)) {
        const msg = `FATAL SECURITY GUARD: Flag destruktif/mutasi '${item}' ditolak saat backup. Operasi backup wajib bersifat read-only.`;
        const err = new Error(msg);
        err.code = "MUTATING_BACKUP_FLAG_FORBIDDEN";
        throw err;
      }
    }
  }
}

/**
 * Menyusun argumen baris perintah untuk pg_dump.
 *
 * @param {object} options
 * @param {string} options.connectionUrl
 * @param {string} options.outputFile
 * @param {string[]} [options.customArgs]
 * @returns {string[]}
 */
function buildPgDumpArgs({ connectionUrl, outputFile, customArgs = [] }) {
  assertReadOnlyFlags(customArgs);

  const args = ["--format=c", "--no-owner", "--no-privileges"];

  if (outputFile) {
    args.push(`--file=${outputFile}`);
  }

  if (Array.isArray(customArgs) && customArgs.length > 0) {
    args.push(...customArgs);
  }

  if (connectionUrl) {
    args.push(connectionUrl);
  }

  return args;
}

/**
 * Menyusun argumen baris perintah untuk mongodump.
 *
 * @param {object} options
 * @param {string} options.uri
 * @param {string} options.archiveFile
 * @param {string[]} [options.customArgs]
 * @returns {string[]}
 */
function buildMongoDumpArgs({ uri, archiveFile, customArgs = [] }) {
  assertReadOnlyFlags(customArgs);

  const args = ["--gzip"];

  if (archiveFile) {
    args.push(`--archive=${archiveFile}`);
  }

  if (uri) {
    args.push(`--uri=${uri}`);
  }

  if (Array.isArray(customArgs) && customArgs.length > 0) {
    args.push(...customArgs);
  }

  return args;
}

/**
 * Mengenkripsi berkas cadangan dan menyimpannya dengan format NHBKP1 AES-256-GCM.
 *
 * @param {string} inputPath
 * @param {string} outputPath
 * @param {string} passphrase
 * @returns {{ outputPath: string, size: number, sha256: string }}
 */
function encryptBackupFile(inputPath, outputPath, passphrase) {
  if (!fs.existsSync(inputPath)) {
    throw new Error(`Berkas input cadangan tidak ditemukan: ${inputPath}`);
  }

  const raw = fs.readFileSync(inputPath);
  const encrypted = encryptBackupBuffer(raw, passphrase);
  fs.writeFileSync(outputPath, encrypted);

  const sha256 = crypto.createHash("sha256").update(encrypted).digest("hex");
  return {
    outputPath,
    size: encrypted.length,
    sha256,
  };
}

/**
 * Menghasilkan timestamp terstandarisasi untuk nama berkas.
 * Format: YYYY-MM-DD_HHmmss
 */
function generateTimestampStr() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const yyyy = d.getUTCFullYear();
  const mm = pad(d.getUTCMonth() + 1);
  const dd = pad(d.getUTCDate());
  const hh = pad(d.getUTCHours());
  const mi = pad(d.getUTCMinutes());
  const ss = pad(d.getUTCSeconds());
  return `${yyyy}-${mm}-${dd}_${hh}${mi}${ss}Z`;
}

/**
 * Menjalankan pencadangan PostgreSQL secara biner penuh.
 *
 * @param {object} [options]
 * @param {string} [options.connectionUrl]
 * @param {string} [options.outputDir]
 * @param {string} [options.passphrase]
 * @param {boolean} [options.dryRun]
 * @param {string[]} [options.customArgs]
 */
async function backupPostgres(options = {}) {
  const start = Date.now();
  const connectionUrl = options.connectionUrl || env.DATABASE_URL;
  const outputDir =
    options.outputDir || resolveBackupDir(env.BACKUP_OUTPUT_DIR);
  const passphrase = options.passphrase || env.BACKUP_PASSPHRASE;
  const dryRun = Boolean(options.dryRun);
  const customArgs = options.customArgs || [];

  assertReadOnlyFlags(customArgs);

  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  const timestamp = generateTimestampStr();
  const rawDumpName = `postgres_backup_${timestamp}.dump`;
  const encDumpName = `${rawDumpName}.enc`;
  const rawDumpPath = path.join(outputDir, rawDumpName);
  const encDumpPath = path.join(outputDir, encDumpName);

  if (!passphrase || String(passphrase).trim().length < 12) {
    throw new Error(
      "BACKUP_PASSPHRASE minimal harus 12 karakter untuk enkripsi cadangan.",
    );
  }

  if (dryRun) {
    const simulatedHeader = Buffer.from(
      `PGDMP\x01\x00\x00\x00_SIMULATED_POSTGRESQL_CUSTOM_DUMP_${timestamp}`,
      "utf8",
    );
    const encrypted = encryptBackupBuffer(simulatedHeader, passphrase);
    fs.writeFileSync(encDumpPath, encrypted);
    const sha256 = crypto.createHash("sha256").update(encrypted).digest("hex");

    return {
      success: true,
      dryRun: true,
      dialect: "postgres",
      filePath: encDumpPath,
      size: encrypted.length,
      sha256,
      durationMs: Date.now() - start,
      command: [
        "pg_dump",
        ...buildPgDumpArgs({
          connectionUrl: "[REDACTED_URL]",
          outputFile: rawDumpPath,
          customArgs,
        }),
      ],
    };
  }

  if (!connectionUrl) {
    throw new Error("Koneksi PostgreSQL (DATABASE_URL) tidak terdefinisi.");
  }

  const dumpArgs = buildPgDumpArgs({
    connectionUrl,
    outputFile: rawDumpPath,
    customArgs,
  });
  const child = spawnSync("pg_dump", dumpArgs, {
    encoding: "utf8",
    windowsHide: true,
    maxBuffer: 50 * 1024 * 1024,
  });

  if (child.error) {
    if (child.error.code === "ENOENT") {
      throw new Error(
        "Perkakas 'pg_dump' tidak ditemukan dalam PATH sistem. Gunakan opsi --dry-run untuk pengujian.",
      );
    }
    throw child.error;
  }

  if (child.status !== 0) {
    throw new Error(
      `pg_dump gagal dengan kode keluar ${child.status}: ${child.stderr || child.stdout}`,
    );
  }

  try {
    const encResult = encryptBackupFile(rawDumpPath, encDumpPath, passphrase);
    return {
      success: true,
      dryRun: false,
      dialect: "postgres",
      filePath: encResult.outputPath,
      size: encResult.size,
      sha256: encResult.sha256,
      durationMs: Date.now() - start,
      command: [
        "pg_dump",
        ...buildPgDumpArgs({
          connectionUrl: "[REDACTED_URL]",
          outputFile: rawDumpPath,
          customArgs,
        }),
      ],
    };
  } finally {
    if (fs.existsSync(rawDumpPath)) {
      try {
        fs.unlinkSync(rawDumpPath);
      } catch (_) {}
    }
  }
}

/**
 * Menjalankan pencadangan MongoDB secara biner penuh.
 *
 * @param {object} [options]
 * @param {string} [options.uri]
 * @param {string} [options.outputDir]
 * @param {string} [options.passphrase]
 * @param {boolean} [options.dryRun]
 * @param {string[]} [options.customArgs]
 */
async function backupMongo(options = {}) {
  const start = Date.now();
  const uri = options.uri || env.MONGODB_URI;
  const outputDir =
    options.outputDir || resolveBackupDir(env.BACKUP_OUTPUT_DIR);
  const passphrase = options.passphrase || env.BACKUP_PASSPHRASE;
  const dryRun = Boolean(options.dryRun);
  const customArgs = options.customArgs || [];

  assertReadOnlyFlags(customArgs);

  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  const timestamp = generateTimestampStr();
  const rawArchiveName = `mongo_backup_${timestamp}.archive.gz`;
  const encArchiveName = `${rawArchiveName}.enc`;
  const rawArchivePath = path.join(outputDir, rawArchiveName);
  const encArchivePath = path.join(outputDir, encArchiveName);

  if (!passphrase || String(passphrase).trim().length < 12) {
    throw new Error(
      "BACKUP_PASSPHRASE minimal harus 12 karakter untuk enkripsi cadangan.",
    );
  }

  if (dryRun) {
    const simulatedPayload = Buffer.from(
      `MONGO_ARCHIVE_GZ_SIMULATED_${timestamp}`,
      "utf8",
    );
    const encrypted = encryptBackupBuffer(simulatedPayload, passphrase);
    fs.writeFileSync(encArchivePath, encrypted);
    const sha256 = crypto.createHash("sha256").update(encrypted).digest("hex");

    return {
      success: true,
      dryRun: true,
      dialect: "mongodb",
      filePath: encArchivePath,
      size: encrypted.length,
      sha256,
      durationMs: Date.now() - start,
      command: [
        "mongodump",
        ...buildMongoDumpArgs({
          uri: "[REDACTED_URI]",
          archiveFile: rawArchivePath,
          customArgs,
        }),
      ],
    };
  }

  if (!uri) {
    throw new Error("Koneksi MongoDB (MONGODB_URI) tidak terdefinisi.");
  }

  const dumpArgs = buildMongoDumpArgs({
    uri,
    archiveFile: rawArchivePath,
    customArgs,
  });
  const child = spawnSync("mongodump", dumpArgs, {
    encoding: "utf8",
    windowsHide: true,
    maxBuffer: 50 * 1024 * 1024,
  });

  if (child.error) {
    if (child.error.code === "ENOENT") {
      throw new Error(
        "Perkakas 'mongodump' tidak ditemukan dalam PATH sistem. Gunakan opsi --dry-run untuk pengujian.",
      );
    }
    throw child.error;
  }

  if (child.status !== 0) {
    throw new Error(
      `mongodump gagal dengan kode keluar ${child.status}: ${child.stderr || child.stdout}`,
    );
  }

  try {
    const encResult = encryptBackupFile(
      rawArchivePath,
      encArchivePath,
      passphrase,
    );
    return {
      success: true,
      dryRun: false,
      dialect: "mongodb",
      filePath: encResult.outputPath,
      size: encResult.size,
      sha256: encResult.sha256,
      durationMs: Date.now() - start,
      command: [
        "mongodump",
        ...buildMongoDumpArgs({
          uri: "[REDACTED_URI]",
          archiveFile: rawArchivePath,
          customArgs,
        }),
      ],
    };
  } finally {
    if (fs.existsSync(rawArchivePath)) {
      try {
        fs.unlinkSync(rawArchivePath);
      } catch (_) {}
    }
  }
}

/**
 * Runner CLI untuk backup database
 *
 * @param {string[]} [argv]
 */
async function runBackupCli(argv = process.argv.slice(2)) {
  const flags = new Set();
  const params = {};
  const customArgs = [];

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (
      arg === "--pg" ||
      arg === "--mongo" ||
      arg === "--all" ||
      arg === "--dry-run" ||
      arg === "--help" ||
      arg === "-h"
    ) {
      flags.add(arg);
    } else if (arg === "--output-dir" && i + 1 < argv.length) {
      params.outputDir = argv[++i];
    } else if (arg === "--passphrase" && i + 1 < argv.length) {
      params.passphrase = argv[++i];
    } else if (arg === "--pg-url" && i + 1 < argv.length) {
      params.pgUrl = argv[++i];
    } else if (arg === "--mongo-uri" && i + 1 < argv.length) {
      params.mongoUri = argv[++i];
    } else {
      customArgs.push(arg);
    }
  }

  if (
    flags.has("--help") ||
    flags.has("-h") ||
    (!flags.has("--pg") && !flags.has("--mongo") && !flags.has("--all"))
  ) {
    console.log(`
${C.bold}${C.cyan}Naura Hoshino V2 - Database Binary Backup CLI${C.reset}

Penggunaan:
  node scripts/backup-db.js [pilihan]

Pilihan:
  --all                 Jalankan backup lengkap PostgreSQL dan MongoDB
  --pg                  Jalankan backup biner PostgreSQL (pg_dump -Fc)
  --mongo               Jalankan backup biner MongoDB (mongodump --archive)
  --output-dir <path>   Direktori penyimpanan arsip terenkripsi (default: ./backups)
  --passphrase <secret> Passphrase enkripsi (min 12 karakter, default: env.BACKUP_PASSPHRASE)
  --pg-url <url>        URL koneksi PostgreSQL kustom
  --mongo-uri <uri>     URI koneksi MongoDB kustom
  --dry-run             Simulasikan eksekusi tanpa memerlukan binary pg_dump/mongodump
  --help, -h            Tampilkan bantuan ini
`);
    return { success: true, files: [] };
  }

  assertReadOnlyFlags(customArgs);

  const dryRun = flags.has("--dry-run");
  const doPg = flags.has("--pg") || flags.has("--all");
  const doMongo = flags.has("--mongo") || flags.has("--all");
  const results = [];

  console.log(
    `${C.bold}${C.cyan}[BACKUP] Memulai proses pencadangan database terenkripsi...${C.reset}`,
  );
  if (dryRun) {
    console.log(
      `${C.yellow}[DRY-RUN] Mode simulasi aktif. Tidak ada koneksi binary nyata yang dijalankan.${C.reset}`,
    );
  }

  try {
    if (doPg) {
      console.log(
        `${C.blue}[POSTGRES] Menjalankan pg_dump format custom...${C.reset}`,
      );
      const pgRes = await backupPostgres({
        connectionUrl: params.pgUrl,
        outputDir: params.outputDir,
        passphrase: params.passphrase,
        dryRun,
        customArgs,
      });
      results.push(pgRes);
      console.log(
        `${C.green}[POSTGRES] Selesai: ${pgRes.filePath} (${pgRes.size} bytes, sha256: ${pgRes.sha256.slice(0, 12)}...)${C.reset}`,
      );
    }

    if (doMongo) {
      console.log(
        `${C.blue}[MONGODB] Menjalankan mongodump format archive gzipped...${C.reset}`,
      );
      const mongoRes = await backupMongo({
        uri: params.mongoUri,
        outputDir: params.outputDir,
        passphrase: params.passphrase,
        dryRun,
        customArgs,
      });
      results.push(mongoRes);
      console.log(
        `${C.green}[MONGODB] Selesai: ${mongoRes.filePath} (${mongoRes.size} bytes, sha256: ${mongoRes.sha256.slice(0, 12)}...)${C.reset}`,
      );
    }

    console.log(
      `${C.bold}${C.green}[BACKUP] Seluruh proses pencadangan berhasil (${results.length} arsip terenkripsi dibuat).${C.reset}`,
    );
    return { success: true, results };
  } catch (err) {
    console.error(`${C.bold}${C.red}[BACKUP ERROR] ${err.message}${C.reset}`);
    process.exitCode = 1;
    return { success: false, error: err.message, results };
  }
}

if (require.main === module) {
  runBackupCli();
}

module.exports = {
  assertReadOnlyFlags,
  buildPgDumpArgs,
  buildMongoDumpArgs,
  encryptBackupFile,
  backupPostgres,
  backupMongo,
  runBackupCli,
  FORBIDDEN_BACKUP_FLAGS,
};
