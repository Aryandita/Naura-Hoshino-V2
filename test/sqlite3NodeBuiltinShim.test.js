"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Module = require("node:module");

const {
  buildBuiltinSqlite3Shim,
  isMissingSqliteNativeError,
  isMultiStatementSql,
  mapSqliteError,
  normalizeSqlParams,
  normalizeSqlValue,
} = require("../scripts/sqlite3-node-builtin-shim");

function execCallback(fn) {
  return new Promise((resolve, reject) => {
    fn((err, result) => {
      if (err) return reject(err);
      resolve(result);
    });
  });
}

test("isMissingSqliteNativeError hanya menerima pola galat native sqlite3 hilang", () => {
  assert.equal(
    isMissingSqliteNativeError(new Error("Cannot find module 'sqlite3'")),
    true,
  );
  assert.equal(
    isMissingSqliteNativeError(
      new Error("Could not locate the bindings file. Tried: ..."),
    ),
    true,
  );
  assert.equal(
    isMissingSqliteNativeError(
      new Error("Please install sqlite3 package manually"),
    ),
    true,
  );
  assert.equal(
    isMissingSqliteNativeError(new Error("EACCES: permission denied")),
    false,
  );
  assert.equal(
    isMissingSqliteNativeError(new Error("Module version mismatch")),
    false,
  );
  assert.equal(isMissingSqliteNativeError(null), false);
});

test("isMultiStatementSql membedakan batch multi-statement vs titik koma di string/komentar", () => {
  assert.equal(isMultiStatementSql("SELECT 'a;b';"), false);
  assert.equal(
    isMultiStatementSql("INSERT INTO items (name) VALUES ('a''b;c');"),
    false,
  );
  assert.equal(
    isMultiStatementSql("-- comment ; \nINSERT INTO t VALUES (1);"),
    false,
  );
  assert.equal(isMultiStatementSql("/* block ; comment */ SELECT 1;"), false);
  assert.equal(
    isMultiStatementSql("CREATE TABLE a (id INT); CREATE TABLE b (id INT);"),
    true,
  );
  assert.equal(
    isMultiStatementSql("PRAGMA foreign_keys = ON; INSERT INTO a VALUES (1)"),
    true,
  );
});

test("normalizeSqlValue dan normalizeSqlParams menormalkan boolean, Date, objek, dan undefined", () => {
  const isoDate = new Date("2026-11-15T00:00:00.000Z");
  assert.equal(normalizeSqlValue(undefined), null);
  assert.equal(normalizeSqlValue(true), 1);
  assert.equal(normalizeSqlValue(false), 0);
  assert.equal(normalizeSqlValue(isoDate), "2026-11-15T00:00:00.000Z");
  assert.equal(normalizeSqlValue({ ok: true }), '{"ok":true}');

  const mapped = normalizeSqlParams({
    flag: true,
    empty: undefined,
    meta: { a: 1 },
  });
  assert.equal(mapped.flag, 1);
  assert.equal(mapped.empty, null);
  assert.equal(mapped.meta, '{"a":1}');
});

test("mapSqliteError memetakan galat constraint dan busy menjadi kode ala node-sqlite3", () => {
  const uniq = mapSqliteError(
    Object.assign(new Error("UNIQUE constraint failed: t.email"), {
      code: "ERR_SQLITE_ERROR",
    }),
  );
  assert.equal(uniq.code, "SQLITE_CONSTRAINT_UNIQUE");

  const pk = mapSqliteError(
    Object.assign(new Error("PRIMARY KEY constraint failed"), {
      code: "ERR_SQLITE_ERROR",
    }),
  );
  assert.equal(pk.code, "SQLITE_CONSTRAINT_PRIMARYKEY");

  const fk = mapSqliteError(
    Object.assign(new Error("FOREIGN KEY constraint failed"), {
      code: "ERR_SQLITE_ERROR",
    }),
  );
  assert.equal(fk.code, "SQLITE_CONSTRAINT_FOREIGNKEY");

  const busy = mapSqliteError(
    Object.assign(new Error("database is locked"), {
      code: "ERR_SQLITE_ERROR",
    }),
  );
  assert.equal(busy.code, "SQLITE_BUSY");
});

test("buildBuiltinSqlite3Shim mendukung CRUD, metadata lastID/changes bertitik-koma tunggal, constraint, dan penutupan handle", async () => {
  const sqlite3Shim = buildBuiltinSqlite3Shim();
  assert.equal(sqlite3Shim.isNodeBuiltinSqliteShim, true);
  assert.equal(sqlite3Shim.verbose(), sqlite3Shim);

  const db = await new Promise((resolve, reject) => {
    const instance = new sqlite3Shim.Database(":memory:", (err) => {
      if (err) return reject(err);
      resolve(instance);
    });
  });

  try {
    db.configure("busyTimeout", 2500);
    await execCallback((cb) =>
      db.exec(
        "CREATE TABLE parents (id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT UNIQUE NOT NULL); " +
          "CREATE TABLE children (id INTEGER PRIMARY KEY AUTOINCREMENT, parent_id INTEGER NOT NULL, note TEXT);",
        cb,
      ),
    );

    // Statement tunggal berakhiran titik-koma dengan literal berisi ';' tetap menjaga lastID & changes
    const insertMeta = await new Promise((resolve, reject) => {
      db.run(
        "INSERT INTO parents (code) VALUES ('ALPHA;BETA');",
        function onRun(err) {
          if (err) return reject(err);
          resolve(this);
        },
      );
    });
    assert.equal(insertMeta.constructor.name, "Statement");
    assert.equal(insertMeta.lastID, 1);
    assert.equal(insertMeta.changes, 1);

    // Positional & boolean normalization via get/all
    await new Promise((resolve, reject) => {
      db.run(
        "INSERT INTO children (parent_id, note) VALUES (?, ?)",
        [insertMeta.lastID, { active: true }],
        (err) => (err ? reject(err) : resolve()),
      );
    });
    const child = await execCallback((cb) =>
      db.get(
        "SELECT id, parent_id, note FROM children WHERE parent_id = ?",
        [1],
        cb,
      ),
    );
    assert.equal(child.parent_id, 1);
    assert.equal(child.note, '{"active":true}');

    // Constraint error mapping
    await assert.rejects(
      new Promise((resolve, reject) => {
        db.run(
          "INSERT INTO parents (code) VALUES (?)",
          ["ALPHA;BETA"],
          (err) => (err ? reject(err) : resolve()),
        );
      }),
      (err) => err && err.code === "SQLITE_CONSTRAINT_UNIQUE",
    );
  } finally {
    await execCallback((cb) => db.close(cb));
  }

  // Handle yang sudah ditutup wajib menolak operasi berikutnya
  await assert.rejects(
    new Promise((resolve, reject) => {
      db.run("SELECT 1", (err) => (err ? reject(err) : resolve()));
    }),
    /SQLite database is closed/,
  );
});

test("buildBuiltinSqlite3Shim mendukung mode OPEN_READONLY pada berkas SQLite sementara", async () => {
  const sqlite3Shim = buildBuiltinSqlite3Shim();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "naura-sqlite-shim-"));
  const dbPath = path.join(tmpDir, "ro.sqlite");

  try {
    const rw = new sqlite3Shim.Database(dbPath);
    await execCallback((cb) =>
      rw.exec("CREATE TABLE items (id INTEGER PRIMARY KEY, label TEXT);", cb),
    );
    await new Promise((resolve, reject) => {
      rw.run("INSERT INTO items (label) VALUES (?)", ["ready"], (err) =>
        err ? reject(err) : resolve(),
      );
    });
    await execCallback((cb) => rw.close(cb));

    const ro = new sqlite3Shim.Database(dbPath, sqlite3Shim.OPEN_READONLY);
    const row = await execCallback((cb) =>
      ro.get("SELECT label FROM items WHERE id = ?", [1], cb),
    );
    assert.equal(row.label, "ready");
    await assert.rejects(
      new Promise((resolve, reject) => {
        ro.run("INSERT INTO items (label) VALUES (?)", ["blocked"], (err) =>
          err ? reject(err) : resolve(),
        );
      }),
      /readonly|read-only|attempt to write/i,
    );
    await execCallback((cb) => ro.close(cb));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("simulasi Module._load fallback aktif ketika binary native sqlite3 tidak ditemukan", () => {
  const shim = buildBuiltinSqlite3Shim();
  const prevLoad = Module._load;
  Module._load = function simulatedNativeMissing(request, parent, isMain) {
    if (request === "sqlite3") {
      try {
        throw new Error(
          "Could not locate the bindings file. Tried: node_sqlite3.node",
        );
      } catch (err) {
        if (isMissingSqliteNativeError(err)) {
          return shim;
        }
        throw err;
      }
    }
    return prevLoad.call(this, request, parent, isMain);
  };

  try {
    const loaded = require("sqlite3");
    assert.equal(loaded.isNodeBuiltinSqliteShim, true);
    assert.equal(typeof loaded.Database, "function");
  } finally {
    Module._load = prevLoad;
  }
});
