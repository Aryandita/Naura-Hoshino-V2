"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const env = require("../config/env");
const { logger } = require("./logger");

const DEFAULT_BACKUP_DIR = path.join(__dirname, "../../backups");
const ENCRYPTED_BACKUP_MAGIC = Buffer.from("NHBKP1", "utf8");
const PBKDF2_ITERATIONS = 210000;
const SALT_BYTES = 16;
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;
const KEY_BYTES = 32;

function resolveBackupDir(customDir) {
  const configured = customDir || env.BACKUP_OUTPUT_DIR;
  if (configured && String(configured).trim()) {
    return path.resolve(String(configured).trim());
  }
  return DEFAULT_BACKUP_DIR;
}

/**
 * Mengenkripsi buffer cadangan secara portabel lintas mesin (tanpa ketergantungan DPAPI Windows)
 * menggunakan kompresi Gzip + PBKDF2-HMAC-SHA256 (210.000 iterasi) + AES-256-GCM.
 *
 * Format biner: [6B Magic "NHBKP1"][16B Salt][12B IV][16B AuthTag][Ciphertext]
 *
 * @param {Buffer|string} plainInput
 * @param {string} passphrase
 * @returns {Buffer}
 */
function encryptBackupBuffer(plainInput, passphrase) {
  const secret = String(passphrase || "").trim();
  if (secret.length < 12) {
    throw new Error(
      "BACKUP_PASSPHRASE minimal harus 12 karakter untuk enkripsi portabel.",
    );
  }

  const rawBuffer = Buffer.isBuffer(plainInput)
    ? plainInput
    : Buffer.from(String(plainInput), "utf8");
  const compressed = zlib.gzipSync(rawBuffer, {
    level: zlib.constants.Z_BEST_COMPRESSION,
  });
  const salt = crypto.randomBytes(SALT_BYTES);
  const iv = crypto.randomBytes(IV_BYTES);
  const key = crypto.pbkdf2Sync(
    secret,
    salt,
    PBKDF2_ITERATIONS,
    KEY_BYTES,
    "sha256",
  );

  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(compressed), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return Buffer.concat([ENCRYPTED_BACKUP_MAGIC, salt, iv, authTag, encrypted]);
}

/**
 * Mendekripsi buffer cadangan portabel yang dienkripsi oleh encryptBackupBuffer.
 *
 * @param {Buffer} encryptedBuffer
 * @param {string} passphrase
 * @returns {Buffer}
 */
function decryptBackupBuffer(encryptedBuffer, passphrase) {
  const secret = String(passphrase || "").trim();
  if (!secret) {
    throw new Error("BACKUP_PASSPHRASE diperlukan untuk mendekripsi cadangan.");
  }
  const buf = Buffer.isBuffer(encryptedBuffer)
    ? encryptedBuffer
    : Buffer.from(encryptedBuffer);

  const headerSize =
    ENCRYPTED_BACKUP_MAGIC.length + SALT_BYTES + IV_BYTES + AUTH_TAG_BYTES;
  if (buf.length <= headerSize) {
    throw new Error(
      "Format berkas cadangan terenkripsi tidak valid atau terpotong.",
    );
  }

  const magic = buf.subarray(0, ENCRYPTED_BACKUP_MAGIC.length);
  if (!magic.equals(ENCRYPTED_BACKUP_MAGIC)) {
    throw new Error(
      "Header magic berkas cadangan tidak dikenali (bukan NHBKP1).",
    );
  }

  let offset = ENCRYPTED_BACKUP_MAGIC.length;
  const salt = buf.subarray(offset, offset + SALT_BYTES);
  offset += SALT_BYTES;
  const iv = buf.subarray(offset, offset + IV_BYTES);
  offset += IV_BYTES;
  const authTag = buf.subarray(offset, offset + AUTH_TAG_BYTES);
  offset += AUTH_TAG_BYTES;
  const ciphertext = buf.subarray(offset);

  const key = crypto.pbkdf2Sync(
    secret,
    salt,
    PBKDF2_ITERATIONS,
    KEY_BYTES,
    "sha256",
  );
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);

  const compressed = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);
  return zlib.gunzipSync(compressed);
}

function writeBackupArtifact(
  filePath,
  rawContent,
  passphrase = env.BACKUP_PASSPHRASE,
) {
  const secret = String(passphrase || "").trim();
  if (secret) {
    const encryptedPath = filePath.endsWith(".enc")
      ? filePath
      : `${filePath}.enc`;
    const payload = encryptBackupBuffer(rawContent, secret);
    fs.writeFileSync(encryptedPath, payload, { flag: "wx" });
    return encryptedPath;
  }
  fs.writeFileSync(filePath, rawContent, { flag: "wx" });
  return filePath;
}

function readBackupArtifact(filePath, passphrase = env.BACKUP_PASSPHRASE) {
  const raw = fs.readFileSync(filePath);
  if (
    filePath.endsWith(".enc") ||
    (raw.length > ENCRYPTED_BACKUP_MAGIC.length &&
      raw
        .subarray(0, ENCRYPTED_BACKUP_MAGIC.length)
        .equals(ENCRYPTED_BACKUP_MAGIC))
  ) {
    return decryptBackupBuffer(raw, passphrase);
  }
  return raw;
}

const BACKUP_DIR = resolveBackupDir();

async function cleanOldBackups(backupDir = BACKUP_DIR) {
  // Nama berkas saja tidak membuktikan kepemilikan; simpan sampai ada
  // manifest retensi yang dapat diverifikasi dan backup pengganti yang valid.
  logger.warn(`[BACKUP] Retensi otomatis dinonaktifkan untuk ${backupDir}.`);
  return { deleted: 0 };
}

async function backupPostgres(sequelize, dateStr, createdFiles) {
  try {
    const backupFile = path.join(BACKUP_DIR, `postgres_backup_${dateStr}.json`);
    const tablesResult = await sequelize.query(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`,
      { type: sequelize.QueryTypes.SELECT },
    );

    const backupData = {
      timestamp: new Date().toISOString(),
      dialect: "postgres",
      tables: {},
    };

    for (const row of tablesResult) {
      const tableName = row.table_name || Object.values(row)[0];
      if (!tableName || tableName.startsWith("_")) continue;

      try {
        const rows = await sequelize.query(
          `SELECT * FROM "${tableName.replace(/"/g, '""')}" LIMIT 5001`,
          { type: sequelize.QueryTypes.SELECT },
        );
        if (rows.length > 5000)
          throw new Error(
            `Tabel ${tableName} melebihi batas ekspor 5000 baris`,
          );
        backupData.tables[tableName] = rows;
      } catch (tableErr) {
        throw new Error(
          `Gagal mengekspor tabel ${tableName}: ${tableErr.message}`,
        );
      }
    }

    const savedPath = writeBackupArtifact(
      backupFile,
      JSON.stringify(backupData, null, 2),
    );
    createdFiles.push(savedPath);
    logger.info(
      `[BACKUP] Ekspor data PostgreSQL tersimpan ke ${savedPath}; bukan backup lengkap.`,
    );
  } catch (err) {
    logger.error("[BACKUP] PostgreSQL Backup Gagal:", err.message);
    throw err;
  }
}

async function backupMySQL(sequelize, dateStr, createdFiles) {
  const backupFile = path.join(BACKUP_DIR, `mysql_backup_${dateStr}.sql`);
  try {
    const tablesResult = await sequelize.query("SHOW TABLES", {
      type: sequelize.QueryTypes.SELECT,
    });

    let sqlContent = `-- Naura Hoshino MySQL Backup\n-- Date: ${new Date().toISOString()}\n\n`;
    sqlContent += `SET FOREIGN_KEY_CHECKS = 0;\n\n`;

    for (const row of tablesResult) {
      const tableName = Object.values(row)[0];

      const [createResult] = await sequelize.query(
        `SHOW CREATE TABLE \`${tableName}\``,
        { type: sequelize.QueryTypes.SELECT },
      );
      const createStatement = createResult["Create Table"];
      sqlContent += `DROP TABLE IF EXISTS \`${tableName}\`;\n`;
      sqlContent += `${createStatement};\n\n`;

      const rows = await sequelize.query(`SELECT * FROM \`${tableName}\``, {
        type: sequelize.QueryTypes.SELECT,
      });
      if (rows.length > 0) {
        sqlContent += `INSERT INTO \`${tableName}\` VALUES\n`;
        const valueStrings = [];
        for (const dataRow of rows) {
          const values = Object.values(dataRow).map((val) => {
            if (val === null) return "NULL";
            if (typeof val === "object") {
              if (val instanceof Date) {
                return `'${val.toISOString().slice(0, 19).replace("T", " ")}'`;
              }
              return `'${JSON.stringify(val).replace(/\\/g, "\\\\").replace(/'/g, "\\'").replace(/\n/g, "\\n").replace(/\r/g, "\\r")}'`;
            }
            if (typeof val === "string") {
              return `'${val.replace(/\\/g, "\\\\").replace(/'/g, "\\'").replace(/\n/g, "\\n").replace(/\r/g, "\\r")}'`;
            }
            if (typeof val === "boolean") {
              return val ? "1" : "0";
            }
            return val;
          });
          valueStrings.push(`(${values.join(", ")})`);
        }
        sqlContent += valueStrings.join(",\n") + ";\n\n";
      }
    }

    sqlContent += `SET FOREIGN_KEY_CHECKS = 1;\n`;
    const savedPath = writeBackupArtifact(backupFile, sqlContent);
    createdFiles.push(savedPath);
    logger.info(
      `[BACKUP] Ekspor data MySQL tersimpan ke ${savedPath}; bukan backup terverifikasi.`,
    );
  } catch (err) {
    logger.error("[BACKUP] MySQL Backup Gagal:", err.message);
    throw err;
  }
}

async function backupMongo(dateStr, createdFiles) {
  try {
    const mongoManager = require("./mongoManager");
    if (!mongoManager || !mongoManager.isReady) return;

    const backupFile = path.join(BACKUP_DIR, `mongo_backup_${dateStr}.json`);
    const mongoose = require("mongoose");
    const collections = await mongoose.connection.db
      .listCollections()
      .toArray();
    const mongoDump = {
      timestamp: new Date().toISOString(),
      collections: {},
    };

    for (const col of collections) {
      const data = await mongoose.connection.db
        .collection(col.name)
        .find({})
        .limit(2001)
        .toArray();
      if (data.length > 2000)
        throw new Error(
          `Koleksi ${col.name} melebihi batas ekspor 2000 dokumen`,
        );
      mongoDump.collections[col.name] = data;
    }

    const savedPath = writeBackupArtifact(
      backupFile,
      JSON.stringify(mongoDump, null, 2),
    );
    createdFiles.push(savedPath);
    logger.info(
      `[BACKUP] Ekspor data MongoDB tersimpan ke ${savedPath}; bukan backup lengkap.`,
    );
  } catch (err) {
    logger.warn(`[BACKUP] MongoDB export dilewati atau gagal: ${err.message}`);
    throw err;
  }
}

async function runBackup() {
  const createdFiles = [];
  if (String(env.BACKUP_PASSPHRASE || "").trim().length < 12) {
    const missingMsg =
      "BACKUP_PASSPHRASE minimal 12 karakter diperlukan untuk backup terenkripsi.";
    logger.warn(`[BACKUP] Backup lokal dilewati: ${missingMsg}`);
    return { success: false, files: createdFiles, error: missingMsg };
  }

  try {
    if (!fs.existsSync(BACKUP_DIR)) {
      fs.mkdirSync(BACKUP_DIR, { recursive: true });
    }

    const dateStr = `${new Date().toISOString().replace(/[:.]/g, "-")}_${crypto.randomUUID()}`;
    const { sequelize } = require("./dbManager");
    const dialect = sequelize ? sequelize.getDialect() : "sqlite";

    if (dialect === "postgres") {
      await backupPostgres(sequelize, dateStr, createdFiles);
    } else if (dialect === "mysql") {
      await backupMySQL(sequelize, dateStr, createdFiles);
    } else {
      // SQLite Backup
      const sqliteSource = path.join(__dirname, "../../naura_fallback.sqlite");
      const backupFile = path.join(
        BACKUP_DIR,
        `sqlite_backup_${dateStr}.sqlite`,
      );

      if (fs.existsSync(sqliteSource)) {
        const secret = String(env.BACKUP_PASSPHRASE || "").trim();
        const savedPath = secret
          ? writeBackupArtifact(
              backupFile,
              fs.readFileSync(sqliteSource),
              secret,
            )
          : (fs.copyFileSync(sqliteSource, backupFile), backupFile);
        createdFiles.push(savedPath);
        logger.success(
          `[BACKUP] SQLite Database berhasil dicadangkan ke ${savedPath}`,
        );
      }
    }

    // MongoDB backup jika terkoneksi
    await backupMongo(dateStr, createdFiles);

    if (createdFiles.length === 0)
      throw new Error("Tidak ada data yang berhasil diekspor.");
    return {
      success: false,
      files: createdFiles,
      error:
        "Ekspor data tersimpan, tetapi belum merupakan backup database lengkap yang terverifikasi; gunakan prosedur dump dan restore yang telah diuji.",
    };
  } catch (error) {
    logger.error("[BACKUP] Proses pencadangan mengalami kendala:", error);
    return { success: false, files: createdFiles, error: error.message };
  }
}

module.exports = {
  runBackup,
  cleanOldBackups,
  resolveBackupDir,
  encryptBackupBuffer,
  decryptBackupBuffer,
  writeBackupArtifact,
  readBackupArtifact,
};
