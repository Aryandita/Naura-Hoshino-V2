"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { test, after } = require("node:test");
const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "naura-backup-suite-"));
const previousBackupDir = process.env.BACKUP_OUTPUT_DIR;
const previousPassphrase = process.env.BACKUP_PASSPHRASE;
process.env.BACKUP_OUTPUT_DIR = tempRoot;
process.env.BACKUP_PASSPHRASE = "isolated-test-passphrase";
const fakeSequelize = {
  query: async () => [],
  getDialect: () => "postgres",
  QueryTypes: { SELECT: "SELECT" },
};
const originalCache = new Map();
for (const [name, exports] of [
  ["./dbManager", { sequelize: fakeSequelize }],
  ["./mongoManager", { isReady: false }],
]) {
  const id = require.resolve(name);
  originalCache.set(id, require.cache[id]);
  require.cache[id] = { id, filename: id, loaded: true, exports };
}
after(() => {
  fs.rmSync(tempRoot, { recursive: true, force: true });
  for (const [id, entry] of originalCache) {
    if (entry) require.cache[id] = entry;
    else delete require.cache[id];
  }
  if (previousBackupDir === undefined) delete process.env.BACKUP_OUTPUT_DIR;
  else process.env.BACKUP_OUTPUT_DIR = previousBackupDir;
  if (previousPassphrase === undefined) delete process.env.BACKUP_PASSPHRASE;
  else process.env.BACKUP_PASSPHRASE = previousPassphrase;
});
const backupManager = require("./backupManager");
const { sequelize } = require("./dbManager");
const {
  encryptBackupBuffer,
  decryptBackupBuffer,
  writeBackupArtifact,
  readBackupArtifact,
  resolveBackupDir,
} = backupManager;

test("ekspor terenkripsi tidak dilaporkan sebagai backup lengkap", async () => {
  const origQuery = sequelize.query;
  const origDialect = sequelize.getDialect;
  try {
    sequelize.getDialect = () => "postgres";
    sequelize.query = async (sql) => {
      if (sql.includes("information_schema.tables")) {
        return [{ table_name: "test_table" }];
      }
      return [{ id: 1, name: "item1" }];
    };
    const result = await backupManager.runBackup();
    assert.strictEqual(typeof result, "object");
    assert.strictEqual(result.success, false);
    assert.match(result.error, /belum merupakan backup database lengkap/);
    assert.ok(Array.isArray(result.files));
    assert.equal(result.files.length, 1);
    assert.ok(result.files[0].endsWith(".enc"));
    for (const f of result.files) {
      if (fs.existsSync(f)) fs.unlinkSync(f);
    }
  } finally {
    sequelize.query = origQuery;
    sequelize.getDialect = origDialect;
  }
});

test("ekspor PostgreSQL menolak tabel melebihi batas tanpa menghapus backup lama", async () => {
  const origQuery = sequelize.query;
  const oldFile = path.join(tempRoot, "postgres_backup_2000-01-01.json.enc");
  fs.writeFileSync(oldFile, "old");
  const old = new Date(Date.now() - 9 * 86400000);
  fs.utimesSync(oldFile, old, old);
  try {
    sequelize.query = async (sql) =>
      sql.includes("information_schema.tables")
        ? [{ table_name: "large_table" }]
        : Array.from({ length: 5001 }, () => ({ id: 1 }));
    const result = await backupManager.runBackup();
    assert.equal(result.success, false);
    assert.match(result.error, /melebihi batas/);
    assert.equal(fs.existsSync(oldFile), true);
  } finally {
    sequelize.query = origQuery;
    fs.rmSync(oldFile, { force: true });
  }
});

test("backup menolak passphrase kosong sebelum membuat file", () => {
  const emptyDir = fs.mkdtempSync(
    path.join(os.tmpdir(), "naura-backup-empty-"),
  );
  try {
    const code = `require(${JSON.stringify(require.resolve("./backupManager"))}).runBackup().then(r => { if (r.success || !/BACKUP_PASSPHRASE/.test(r.error)) process.exitCode = 1; });`;
    const child = spawnSync(process.execPath, ["-e", code], {
      cwd: emptyDir,
      env: {
        ...process.env,
        BACKUP_OUTPUT_DIR: emptyDir,
        BACKUP_PASSPHRASE: "",
        BACKUP_ENCRYPTION_KEY: "",
      },
      encoding: "utf8",
      windowsHide: true,
    });
    assert.equal(child.status, 0);
    assert.deepEqual(fs.readdirSync(emptyDir), []);
  } finally {
    fs.rmSync(emptyDir, { recursive: true, force: true });
  }
});

test("retensi tidak menghapus file apa pun tanpa bukti kepemilikan", async () => {
  const old = new Date(Date.now() - 9 * 86400000);
  const owned = path.join(tempRoot, "postgres_backup_2020-01-01.json.enc");
  const other = path.join(tempRoot, "private-notes.txt");
  const malformed = path.join(tempRoot, "postgres_backup_extra.json");
  const directory = path.join(tempRoot, "mongo_backup_2020-01-01.json");
  for (const file of [owned, other, malformed]) {
    fs.writeFileSync(file, "test");
    fs.utimesSync(file, old, old);
  }
  fs.mkdirSync(directory);
  fs.utimesSync(directory, old, old);
  await backupManager.cleanOldBackups(tempRoot);
  for (const item of [owned, other, malformed, directory])
    assert.equal(fs.existsSync(item), true);
});

test("encryptBackupBuffer dan decryptBackupBuffer memulihkan payload JSON utuh lintas mesin tanpa DPAPI", () => {
  const samplePayload = JSON.stringify({
    timestamp: "2026-04-12T00:00:00.000Z",
    dialect: "postgres",
    tables: {
      UserProfiles: [{ userId: "123456789012345678", cash: 50000 }],
      UserSurvivals: [{ userId: "123456789012345678", hp: 100 }],
    },
  });
  const passphrase = "naura-portable-recovery-key-2026";

  const encrypted = encryptBackupBuffer(samplePayload, passphrase);
  assert.equal(encrypted.subarray(0, 6).toString("utf8"), "NHBKP1");
  assert.equal(encrypted.includes(Buffer.from("123456789012345678")), false);

  const decrypted = decryptBackupBuffer(encrypted, passphrase);
  assert.deepEqual(
    JSON.parse(decrypted.toString("utf8")),
    JSON.parse(samplePayload),
  );
});

test("decryptBackupBuffer menolak passphrase salah atau ciphertext yang dimanipulasi", () => {
  const passphrase = "naura-portable-recovery-key-2026";
  const encrypted = encryptBackupBuffer('{"ok":true}', passphrase);

  assert.throws(
    () => decryptBackupBuffer(encrypted, "passphrase-yang-salah-123"),
    /Unsupported state or unable to authenticate data/,
  );

  const tampered = Buffer.from(encrypted);
  tampered[tampered.length - 1] ^= 0xff;
  assert.throws(
    () => decryptBackupBuffer(tampered, passphrase),
    /Unsupported state or unable to authenticate data/,
  );
});

test("writeBackupArtifact dan readBackupArtifact menulis arsip .enc di direktori luar pohon sinkronisasi", () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "naura-backup-test-"));
  try {
    const resolved = resolveBackupDir(tempDir);
    assert.equal(resolved, path.resolve(tempDir));

    const targetPath = path.join(resolved, "postgres_backup_2026-04-12.json");
    const passphrase = "naura-offline-vault-passphrase";
    const writtenPath = writeBackupArtifact(
      targetPath,
      JSON.stringify({ tables: { GuildSettings: [{ guildId: "111" }] } }),
      passphrase,
    );

    assert.equal(writtenPath.endsWith(".json.enc"), true);
    assert.equal(fs.existsSync(writtenPath), true);

    const restored = readBackupArtifact(writtenPath, passphrase);
    assert.deepEqual(JSON.parse(restored.toString("utf8")), {
      tables: { GuildSettings: [{ guildId: "111" }] },
    });
    assert.throws(
      () => writeBackupArtifact(targetPath, "replacement", passphrase),
      /EEXIST/,
    );
    assert.deepEqual(
      JSON.parse(readBackupArtifact(writtenPath, passphrase).toString("utf8")),
      {
        tables: { GuildSettings: [{ guildId: "111" }] },
      },
    );
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
