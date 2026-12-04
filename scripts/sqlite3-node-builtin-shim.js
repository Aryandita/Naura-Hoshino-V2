"use strict";

/**
 * Shim fallback sqlite3 berbasis modul bawaan Node.js (`node:sqlite`).
 *
 * ADAPTER KHUSUS PENGUJIAN (TEST-ONLY ADAPTER):
 * Hanya ditujukan untuk eksekusi suite unit test terisolasi saat binary native
 * `node_sqlite3.node` tidak tersedia. Dilarang digunakan sebagai pengganti
 * database produksi.
 *
 * Hanya aktif apabila `require("sqlite3")` gagal memuat binary native `node_sqlite3.node`
 * (misalnya `Cannot find module 'sqlite3'` atau `Could not locate the bindings file`).
 * Jika binary native `sqlite3` tersedia normal, pemanggilan `require("sqlite3")`
 * diteruskan apa adanya tanpa perubahan perilaku dan tanpa menyentuh `node_modules`.
 */

const Module = require("node:module");

const FALLBACK_ERROR_SIGNATURES = [
  "Cannot find module 'sqlite3'",
  "Could not locate the bindings file",
  "Please install sqlite3 package manually",
];

function isMissingSqliteNativeError(error) {
  const message = String(error?.message || "");
  return FALLBACK_ERROR_SIGNATURES.some((sig) => message.includes(sig));
}

function isMultiStatementSql(sql) {
  if (typeof sql !== "string" || !sql.includes(";")) return false;
  let statementCount = 0;
  let currentHasToken = false;
  let inSingleQuote = false;
  let inDoubleQuote = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    const next = sql[i + 1];

    if (inLineComment) {
      if (ch === "\n") inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      if (ch === "*" && next === "/") {
        inBlockComment = false;
        i++;
      }
      continue;
    }
    if (inSingleQuote) {
      if (ch === "'" && next === "'") {
        i++;
      } else if (ch === "'") {
        inSingleQuote = false;
      }
      continue;
    }
    if (inDoubleQuote) {
      if (ch === '"' && next === '"') {
        i++;
      } else if (ch === '"') {
        inDoubleQuote = false;
      }
      continue;
    }

    if (ch === "-" && next === "-") {
      inLineComment = true;
      i++;
      continue;
    }
    if (ch === "/" && next === "*") {
      inBlockComment = true;
      i++;
      continue;
    }
    if (ch === "'") {
      inSingleQuote = true;
      currentHasToken = true;
      continue;
    }
    if (ch === '"') {
      inDoubleQuote = true;
      currentHasToken = true;
      continue;
    }
    if (ch === ";") {
      if (currentHasToken) {
        statementCount++;
        if (statementCount > 1) return true;
        currentHasToken = false;
      }
      continue;
    }
    if (!/\s/.test(ch)) {
      currentHasToken = true;
    }
  }

  if (currentHasToken) statementCount++;
  return statementCount > 1;
}

function normalizeSqlValue(value) {
  if (value === undefined) return null;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (value instanceof Date) return value.toISOString();
  if (
    value !== null &&
    typeof value === "object" &&
    !ArrayBuffer.isView(value)
  ) {
    return JSON.stringify(value);
  }
  return value;
}

function normalizeSqlParams(params) {
  if (!params) return [];
  if (Array.isArray(params)) {
    return params.map(normalizeSqlValue);
  }
  if (typeof params === "object") {
    const mapped = Object.create(null);
    for (const key of Object.keys(params)) {
      mapped[key] = normalizeSqlValue(params[key]);
    }
    return mapped;
  }
  return [normalizeSqlValue(params)];
}

function mapSqliteError(err) {
  if (!err || typeof err !== "object") return err;
  const msg = String(err.message || "");
  if (err.code === "ERR_SQLITE_ERROR") {
    if (msg.includes("UNIQUE constraint failed")) {
      err.code = "SQLITE_CONSTRAINT_UNIQUE";
    } else if (msg.includes("PRIMARY KEY")) {
      err.code = "SQLITE_CONSTRAINT_PRIMARYKEY";
    } else if (msg.includes("FOREIGN KEY constraint failed")) {
      err.code = "SQLITE_CONSTRAINT_FOREIGNKEY";
    } else if (msg.includes("constraint failed")) {
      err.code = "SQLITE_CONSTRAINT";
    } else if (msg.includes("database is locked") || err.errcode === 5) {
      err.code = "SQLITE_BUSY";
    }
  }
  return err;
}

function buildBuiltinSqlite3Shim() {
  const { DatabaseSync } = require("node:sqlite");

  const OPEN_READONLY = 1;
  const OPEN_READWRITE = 2;
  const OPEN_CREATE = 4;

  // Sequelize memeriksa `metaData.constructor.name === "Statement"`.
  class Statement {
    constructor(lastID = 0, changes = 0) {
      this.lastID = lastID;
      this.changes = changes;
    }
  }

  class Database {
    constructor(filename, modeOrCallback, maybeCallback) {
      let mode = OPEN_READWRITE | OPEN_CREATE;
      let callback = null;
      if (typeof modeOrCallback === "function") {
        callback = modeOrCallback;
      } else {
        if (typeof modeOrCallback === "number") mode = modeOrCallback;
        if (typeof maybeCallback === "function") callback = maybeCallback;
      }

      this.filename = filename || ":memory:";
      this.open = false;
      this._db = null;

      try {
        const readOnly =
          Boolean(mode & OPEN_READONLY) &&
          !(mode & OPEN_READWRITE) &&
          !(mode & OPEN_CREATE);
        this._db = new DatabaseSync(this.filename, { readOnly });
        this.open = true;
        if (callback) process.nextTick(() => callback.call(this, null));
      } catch (err) {
        const mapped = mapSqliteError(err);
        if (callback) {
          process.nextTick(() => callback.call(this, mapped));
        } else {
          throw mapped;
        }
      }
    }

    serialize(fn) {
      if (typeof fn === "function") {
        fn();
      }
      return this;
    }

    parallelize(fn) {
      if (typeof fn === "function") {
        fn();
      }
      return this;
    }

    configure(option, value) {
      if (
        option === "busyTimeout" &&
        Number.isFinite(Number(value)) &&
        this._db &&
        this.open
      ) {
        try {
          this._db.exec(
            `PRAGMA busy_timeout = ${Math.max(0, Math.trunc(Number(value)))}`,
          );
        } catch (_) {
          // Abaikan bila handle sudah tertutup atau readonly menolak PRAGMA
        }
      }
      return this;
    }

    _resolveArgs(paramsOrCallback, maybeCallback) {
      if (typeof paramsOrCallback === "function") {
        return { params: [], callback: paramsOrCallback };
      }
      return {
        params: paramsOrCallback,
        callback: typeof maybeCallback === "function" ? maybeCallback : null,
      };
    }

    _prepare(sql) {
      const stmt = this._db.prepare(sql);
      if (typeof stmt.setAllowBareNamedParameters === "function") {
        stmt.setAllowBareNamedParameters(true);
      }
      if (typeof stmt.setAllowUnknownNamedParameters === "function") {
        stmt.setAllowUnknownNamedParameters(true);
      }
      return stmt;
    }

    _invoke(stmt, method, normalizedParams) {
      if (Array.isArray(normalizedParams)) {
        return normalizedParams.length > 0
          ? stmt[method](...normalizedParams)
          : stmt[method]();
      }
      if (normalizedParams && Object.keys(normalizedParams).length > 0) {
        return stmt[method](normalizedParams);
      }
      return stmt[method]();
    }

    run(sql, paramsOrCallback, maybeCallback) {
      const { params, callback } = this._resolveArgs(
        paramsOrCallback,
        maybeCallback,
      );
      const normalized = normalizeSqlParams(params);
      let meta = new Statement(0, 0);
      let execError = null;

      try {
        if (!this._db || !this.open)
          throw new Error("SQLite database is closed");
        const hasParams = Array.isArray(normalized)
          ? normalized.length > 0
          : Object.keys(normalized).length > 0;
        if (!hasParams && isMultiStatementSql(sql)) {
          this._db.exec(sql);
        } else {
          const stmt = this._prepare(sql);
          const info = this._invoke(stmt, "run", normalized) || {};
          const rawLastId = info.lastInsertRowid ?? 0;
          const lastID =
            typeof rawLastId === "bigint"
              ? Number(rawLastId)
              : Number(rawLastId) || 0;
          const changes = Number(info.changes ?? 0) || 0;
          meta = new Statement(lastID, changes);
        }
      } catch (err) {
        execError = mapSqliteError(err);
      }

      if (callback) {
        process.nextTick(() => callback.call(meta, execError));
      }
      return this;
    }

    all(sql, paramsOrCallback, maybeCallback) {
      const { params, callback } = this._resolveArgs(
        paramsOrCallback,
        maybeCallback,
      );
      const normalized = normalizeSqlParams(params);
      let meta = new Statement(0, 0);
      let rows = [];
      let execError = null;

      try {
        if (!this._db || !this.open)
          throw new Error("SQLite database is closed");
        const stmt = this._prepare(sql);
        const colCount =
          typeof stmt.columns === "function" ? stmt.columns().length : 1;
        if (colCount === 0) {
          const info = this._invoke(stmt, "run", normalized) || {};
          const rawLastId = info.lastInsertRowid ?? 0;
          const lastID =
            typeof rawLastId === "bigint"
              ? Number(rawLastId)
              : Number(rawLastId) || 0;
          const changes = Number(info.changes ?? 0) || 0;
          meta = new Statement(lastID, changes);
          rows = [];
        } else {
          rows = this._invoke(stmt, "all", normalized) || [];
        }
      } catch (err) {
        execError = mapSqliteError(err);
      }

      if (callback) {
        process.nextTick(() => callback.call(meta, execError, rows));
      }
      return this;
    }

    get(sql, paramsOrCallback, maybeCallback) {
      return this.all(sql, paramsOrCallback, (err, rows) => {
        const callback =
          typeof paramsOrCallback === "function"
            ? paramsOrCallback
            : maybeCallback;
        if (typeof callback === "function") {
          callback.call(this, err, Array.isArray(rows) ? rows[0] : undefined);
        }
      });
    }

    exec(sql, callback) {
      let execError = null;
      try {
        if (!this._db || !this.open)
          throw new Error("SQLite database is closed");
        this._db.exec(sql);
      } catch (err) {
        execError = mapSqliteError(err);
      }
      if (typeof callback === "function") {
        process.nextTick(() => callback.call(this, execError));
      }
      return this;
    }

    close(callback) {
      let closeError = null;
      try {
        if (this._db && this.open) {
          this._db.close();
          this.open = false;
          this._db = null;
        }
      } catch (err) {
        closeError = mapSqliteError(err);
      }
      if (typeof callback === "function") {
        process.nextTick(() => callback.call(this, closeError));
      }
      return this;
    }
  }

  return {
    OPEN_READONLY,
    OPEN_READWRITE,
    OPEN_CREATE,
    Database,
    Statement,
    cached: { Database },
    isNodeBuiltinSqliteShim: true,
    verbose() {
      return this;
    },
  };
}

let shimInstalled = false;
let cachedShimModule = null;

function installSqlite3BuiltinFallback() {
  if (shimInstalled) return;
  shimInstalled = true;

  const originalLoad = Module._load;
  Module._load = function patchedSqlite3Load(request, parent, isMain) {
    if (request === "sqlite3") {
      try {
        return originalLoad.call(this, request, parent, isMain);
      } catch (err) {
        if (!isMissingSqliteNativeError(err)) {
          throw err;
        }
        if (!cachedShimModule) {
          cachedShimModule = buildBuiltinSqlite3Shim();
        }
        return cachedShimModule;
      }
    }
    return originalLoad.call(this, request, parent, isMain);
  };
}

installSqlite3BuiltinFallback();

module.exports = {
  installSqlite3BuiltinFallback,
  buildBuiltinSqlite3Shim,
  isMissingSqliteNativeError,
  isMultiStatementSql,
  mapSqliteError,
  normalizeSqlParams,
  normalizeSqlValue,
};
