"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { test, describe, before, after } = require("node:test");

const {
  assertReadOnlyFlags,
  buildPgDumpArgs,
  buildMongoDumpArgs,
  encryptBackupFile,
  backupPostgres,
  backupMongo,
  runBackupCli,
  FORBIDDEN_BACKUP_FLAGS,
} = require("../scripts/backup-db");

const {
  assertIsolatedTarget,
  extractTargetHost,
  decryptBackupFile,
  buildPgRestoreArgs,
  buildMongoRestoreArgs,
  verifyPostgresParity,
  verifyMongoParity,
  restorePostgresIsolated,
  restoreMongoIsolated,
  runRestoreCli,
} = require("../scripts/restore-db-isolated");

const {
  encryptBackupBuffer,
  decryptBackupBuffer,
} = require("../src/managers/backupManager");

describe("Database Backup & Isolated Recovery Scripts Suite", () => {
  let tempSuiteDir;
  const testPassphrase = "strong-isolated-test-passphrase-2026";

  before(() => {
    tempSuiteDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "naura-db-backup-test-"),
    );
  });

  after(() => {
    if (tempSuiteDir && fs.existsSync(tempSuiteDir)) {
      fs.rmSync(tempSuiteDir, { recursive: true, force: true });
    }
  });

  describe("1. Strict Isolation Guard (assertIsolatedTarget)", () => {
    test("menerima target loopback yang sah (localhost, 127.0.0.1, ::1)", () => {
      assert.equal(assertIsolatedTarget("localhost"), "localhost");
      assert.equal(assertIsolatedTarget("127.0.0.1"), "127.0.0.1");
      assert.equal(assertIsolatedTarget("::1"), "::1");
      assert.equal(assertIsolatedTarget("[::1]"), "::1");

      assert.equal(
        assertIsolatedTarget(
          "postgres://postgres:pass@localhost:5433/naura_isolated_test",
        ),
        "localhost",
      );
      assert.equal(
        assertIsolatedTarget(
          "postgres://postgres:pass@127.0.0.1:5433/naura_isolated_test",
        ),
        "127.0.0.1",
      );
      assert.equal(
        assertIsolatedTarget("mongodb://127.0.0.1:27018/naura_test"),
        "127.0.0.1",
      );
      assert.equal(
        assertIsolatedTarget("mongodb://[::1]:27018/naura_test"),
        "::1",
      );
    });

    test("extractTargetHost mengekstrak nama host dari beragam format target", () => {
      assert.equal(extractTargetHost("localhost"), "localhost");
      assert.equal(extractTargetHost("127.0.0.1:5432"), "127.0.0.1");
      assert.equal(extractTargetHost("[::1]:27017"), "::1");
      assert.equal(
        extractTargetHost("postgres://user:pass@db.example.com:5432/mydb"),
        "db.example.com",
      );
    });

    test("menolak dengan tegas host jarak jauh atau produksi demi keamanan", () => {
      const dangerousTargets = [
        "db.supabase.co",
        "cluster0.mongodb.net",
        "192.168.1.100",
        "10.0.0.1",
        "172.16.0.1",
        "aws.com",
        "postgres://postgres:pass@db.supabase.co:5432/postgres",
        "mongodb+srv://admin:pass@cluster0.mongodb.net/production",
        "http://production-server.internal:5432",
      ];

      for (const target of dangerousTargets) {
        assert.throws(
          () => assertIsolatedTarget(target),
          (err) => {
            assert.equal(err.code, "REMOTE_TARGET_FORBIDDEN");
            assert.match(err.message, /BUKAN instance lokal terisolasi/);
            return true;
          },
          `Target '${target}' seharusnya ditolak oleh isolation guard!`,
        );
      }
    });

    test("menolak input target kosong atau tidak valid", () => {
      assert.throws(
        () => assertIsolatedTarget(""),
        /Target host atau connection URL wajib diisi/,
      );
      assert.throws(
        () => assertIsolatedTarget(null),
        /Target host atau connection URL wajib diisi/,
      );
      assert.throws(
        () => assertIsolatedTarget(undefined),
        /Target host atau connection URL wajib diisi/,
      );
    });
  });

  describe("2. Read-Only Backup Guard (assertReadOnlyFlags)", () => {
    test("menolak seluruh flag mutasi atau destruktif pada backup", () => {
      for (const flag of FORBIDDEN_BACKUP_FLAGS) {
        assert.throws(
          () => assertReadOnlyFlags([flag]),
          (err) => {
            assert.equal(err.code, "MUTATING_BACKUP_FLAG_FORBIDDEN");
            assert.match(err.message, /Flag destruktif\/mutasi/);
            return true;
          },
          `Flag destruktif '${flag}' seharusnya ditolak!`,
        );

        // Uji variasi dengan '=' (misal: --drop=cascade)
        assert.throws(
          () => assertReadOnlyFlags([`${flag}=cascade`]),
          (err) => {
            assert.equal(err.code, "MUTATING_BACKUP_FLAG_FORBIDDEN");
            return true;
          },
        );
      }
    });

    test("menerima flag read-only yang aman untuk backup", () => {
      const safeFlags = [
        "--format=c",
        "-Fc",
        "--no-owner",
        "--no-privileges",
        "--gzip",
        "--archive=output.gz",
        "--file=output.dump",
        "--schema=public",
      ];

      assert.doesNotThrow(() => assertReadOnlyFlags(safeFlags));
    });
  });

  describe("3. Encryption & Decryption Round-Trip (NHBKP1 Portable AES-256-GCM)", () => {
    test("berhasil mengenkripsi dan mendekripsi payload biner secara presisi", () => {
      const originalPayload = Buffer.from(
        "DUMP_BINARY_PAYLOAD_TEST_DATA_" +
          crypto.randomBytes(1024).toString("hex"),
        "utf8",
      );

      const encrypted = encryptBackupBuffer(originalPayload, testPassphrase);
      assert.ok(Buffer.isBuffer(encrypted));

      // Verifikasi magic header NHBKP1 (6 byte pertama)
      assert.equal(encrypted.subarray(0, 6).toString("utf8"), "NHBKP1");

      // Verifikasi dekripsi
      const decrypted = decryptBackupBuffer(encrypted, testPassphrase);
      assert.ok(Buffer.isBuffer(decrypted));
      assert.deepEqual(decrypted, originalPayload);
    });

    test("menolak dekripsi dengan passphrase salah", () => {
      const payload = Buffer.from("Sensitive Database Content", "utf8");
      const encrypted = encryptBackupBuffer(payload, testPassphrase);

      assert.throws(
        () => decryptBackupBuffer(encrypted, "wrong-passphrase-attempt-123"),
        /Unsupported state or unable to authenticate data|bad decrypt/i,
      );
    });

    test("menolak dekripsi payload yang telah dimanipulasi (Anti-Tamper GCM Auth Tag)", () => {
      const payload = Buffer.from("Tamper Proof Data", "utf8");
      const encrypted = encryptBackupBuffer(payload, testPassphrase);

      // Manipulasi satu byte pada bagian ciphertext
      const corrupted = Buffer.from(encrypted);
      corrupted[corrupted.length - 5] ^= 0xff;

      assert.throws(
        () => decryptBackupBuffer(corrupted, testPassphrase),
        /Unsupported state or unable to authenticate data|bad decrypt/i,
      );
    });

    test("encryptBackupFile dan decryptBackupFile bekerja pada berkas disk", () => {
      const rawFile = path.join(tempSuiteDir, "sample_raw.dump");
      const encFile = path.join(tempSuiteDir, "sample_raw.dump.enc");
      const sampleContent = Buffer.from(
        "FILE_BASED_DUMP_STREAM_CONTENT_2026",
        "utf8",
      );

      fs.writeFileSync(rawFile, sampleContent);

      const encResult = encryptBackupFile(rawFile, encFile, testPassphrase);
      assert.equal(encResult.outputPath, encFile);
      assert.ok(encResult.size > sampleContent.length);
      assert.ok(
        typeof encResult.sha256 === "string" && encResult.sha256.length === 64,
      );

      const decBuf = decryptBackupFile(encFile, testPassphrase);
      assert.deepEqual(decBuf, sampleContent);
    });
  });

  describe("4. Command Line Argument Builders", () => {
    test("buildPgDumpArgs menyusun argumen biner -Fc dan aman", () => {
      const args = buildPgDumpArgs({
        connectionUrl: "postgres://user:pass@localhost:5432/mydb",
        outputFile: "/tmp/backup.dump",
        customArgs: ["--schema=public"],
      });

      assert.ok(args.includes("--format=c"));
      assert.ok(args.includes("--no-owner"));
      assert.ok(args.includes("--no-privileges"));
      assert.ok(args.includes("--file=/tmp/backup.dump"));
      assert.ok(args.includes("--schema=public"));
      assert.ok(args.includes("postgres://user:pass@localhost:5432/mydb"));
    });

    test("buildMongoDumpArgs menyusun argumen archive dan gzip", () => {
      const args = buildMongoDumpArgs({
        uri: "mongodb://localhost:27017/mydb",
        archiveFile: "/tmp/backup.archive.gz",
        customArgs: ["--collection=users"],
      });

      assert.ok(args.includes("--gzip"));
      assert.ok(args.includes("--archive=/tmp/backup.archive.gz"));
      assert.ok(args.includes("--uri=mongodb://localhost:27017/mydb"));
      assert.ok(args.includes("--collection=users"));
    });

    test("buildPgRestoreArgs menyusun argumen pemulihan terisolasi", () => {
      const targetUrl = "postgres://postgres:pass@localhost:5433/naura_test";
      const args = buildPgRestoreArgs({
        targetUrl,
        dumpFile: "/tmp/backup.dump",
        clean: true,
      });

      assert.ok(args.includes("--no-owner"));
      assert.ok(args.includes("--no-privileges"));
      assert.ok(args.includes(`--dbname=${targetUrl}`));
      assert.ok(args.includes("--clean"));
      assert.ok(args.includes("--if-exists"));
      assert.ok(args.includes("/tmp/backup.dump"));
    });

    test("buildMongoRestoreArgs menyusun argumen pemulihan terisolasi", () => {
      const targetUri = "mongodb://127.0.0.1:27018/naura_test";
      const args = buildMongoRestoreArgs({
        targetUri,
        archiveFile: "/tmp/backup.archive.gz",
        drop: true,
      });

      assert.ok(args.includes(`--uri=${targetUri}`));
      assert.ok(args.includes("--gzip"));
      assert.ok(args.includes("--drop"));
      assert.ok(args.includes("--archive=/tmp/backup.archive.gz"));
    });
  });

  describe("5. Parity Verification Logic", () => {
    test("verifyPostgresParity mendeteksi 54 tabel publik dan 105 indeks secara tepat", async () => {
      const mockClientMatching = {
        __mockMetadata: {
          tables: Array.from({ length: 54 }, (_, i) => `table_${i + 1}`),
          indexes: Array.from({ length: 105 }, (_, i) => `idx_${i + 1}`),
        },
      };

      const result = await verifyPostgresParity(mockClientMatching);
      assert.equal(result.tableCount, 54);
      assert.equal(result.expectedTables, 54);
      assert.equal(result.tablesMatch, true);
      assert.equal(result.indexCount, 105);
      assert.equal(result.expectedIndexes, 105);
      assert.equal(result.indexesMatch, true);
    });

    test("verifyPostgresParity melaporkan ketidakcocokan bila tabel kurang dari 54", async () => {
      const mockClientDeficient = {
        __mockMetadata: {
          tables: Array.from({ length: 50 }, (_, i) => `table_${i + 1}`),
          indexes: Array.from({ length: 90 }, (_, i) => `idx_${i + 1}`),
        },
      };

      const result = await verifyPostgresParity(mockClientDeficient);
      assert.equal(result.tableCount, 50);
      assert.equal(result.expectedTables, 54);
      assert.equal(result.tablesMatch, false);
      assert.equal(result.indexCount, 90);
      assert.equal(result.indexesMatch, false);
    });

    test("verifyMongoParity menghitung seluruh koleksi dan dokumen aplikasi", async () => {
      const mockMongo = {
        __mockMetadata: {
          collections: {
            users: 1200,
            guild_settings: 350,
            audit_logs: 66111,
          },
        },
      };

      const result = await verifyMongoParity(mockMongo);
      assert.equal(result.collectionCount, 3);
      assert.equal(result.totalDocuments, 67661);
      assert.equal(result.collections.audit_logs, 66111);
    });
  });

  describe("6. Dry-Run End-to-End Simulation", () => {
    test("backupPostgres mode dry-run menghasilkan arsip biner terenkripsi valid", async () => {
      const res = await backupPostgres({
        outputDir: tempSuiteDir,
        passphrase: testPassphrase,
        dryRun: true,
      });

      assert.equal(res.success, true);
      assert.equal(res.dryRun, true);
      assert.equal(res.dialect, "postgres");
      assert.ok(fs.existsSync(res.filePath));
      assert.ok(res.filePath.endsWith(".dump.enc"));

      // Verifikasi berkas hasil dry-run dapat didekripsi
      const decrypted = decryptBackupFile(res.filePath, testPassphrase);
      assert.ok(
        decrypted.toString("utf8").includes("SIMULATED_POSTGRESQL_CUSTOM_DUMP"),
      );
    });

    test("backupMongo mode dry-run menghasilkan arsip terenkripsi valid", async () => {
      const res = await backupMongo({
        outputDir: tempSuiteDir,
        passphrase: testPassphrase,
        dryRun: true,
      });

      assert.equal(res.success, true);
      assert.equal(res.dryRun, true);
      assert.equal(res.dialect, "mongodb");
      assert.ok(fs.existsSync(res.filePath));
      assert.ok(res.filePath.endsWith(".archive.gz.enc"));

      const decrypted = decryptBackupFile(res.filePath, testPassphrase);
      assert.ok(
        decrypted.toString("utf8").includes("MONGO_ARCHIVE_GZ_SIMULATED"),
      );
    });

    test("CLI runner backup dan restore dapat dijalankan end-to-end dengan dry-run", async () => {
      // Jalankan backup CLI dengan --all dan --dry-run
      const backupCliResult = await runBackupCli([
        "--all",
        "--dry-run",
        "--output-dir",
        tempSuiteDir,
        "--passphrase",
        testPassphrase,
      ]);

      assert.equal(backupCliResult.success, true);
      assert.equal(backupCliResult.results.length, 2);

      const pgBackup = backupCliResult.results.find(
        (r) => r.dialect === "postgres",
      );
      const mongoBackup = backupCliResult.results.find(
        (r) => r.dialect === "mongodb",
      );

      assert.ok(pgBackup && fs.existsSync(pgBackup.filePath));
      assert.ok(mongoBackup && fs.existsSync(mongoBackup.filePath));

      // Jalankan restore CLI dengan --dry-run mengarahkan ke target loopback yang sah
      const restoreCliResult = await runRestoreCli([
        "--dry-run",
        "--pg-file",
        pgBackup.filePath,
        "--mongo-file",
        mongoBackup.filePath,
        "--pg-target-url",
        "postgres://postgres:postgres@localhost:5433/naura_test",
        "--mongo-target-uri",
        "mongodb://localhost:27018/naura_test",
        "--passphrase",
        testPassphrase,
      ]);

      assert.equal(restoreCliResult.success, true);
      assert.equal(restoreCliResult.results.length, 2);
    });

    test("restorePostgresIsolated dan restoreMongoIsolated mode dry-run memverifikasi dekripsi dan parameter", async () => {
      const pgRes = await backupPostgres({
        outputDir: tempSuiteDir,
        passphrase: testPassphrase,
        dryRun: true,
      });
      const pgRestore = await restorePostgresIsolated({
        targetUrl: "postgres://postgres:postgres@localhost:5433/naura_test",
        filePath: pgRes.filePath,
        passphrase: testPassphrase,
        dryRun: true,
      });
      assert.equal(pgRestore.success, true);
      assert.equal(pgRestore.dryRun, true);
      assert.equal(pgRestore.dialect, "postgres");

      const mongoRes = await backupMongo({
        outputDir: tempSuiteDir,
        passphrase: testPassphrase,
        dryRun: true,
      });
      const mongoRestore = await restoreMongoIsolated({
        targetUri: "mongodb://localhost:27018/naura_test",
        filePath: mongoRes.filePath,
        passphrase: testPassphrase,
        dryRun: true,
      });
      assert.equal(mongoRestore.success, true);
      assert.equal(mongoRestore.dryRun, true);
      assert.equal(mongoRestore.dialect, "mongodb");
    });
  });
});
