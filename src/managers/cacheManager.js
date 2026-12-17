/**
 * @module CacheManager
 * @description Write-Behind Caching Layer untuk Naura Hoshino V2
 *
 * Sistem caching dua tingkat (L1: In-Memory Write Queue, L2: Redis) yang dirancang
 * untuk menangani beban tinggi dengan minimal query database. Menggunakan pola
 * "Write-Behind" di mana perubahan data dikumpulkan dalam antrean memori dan
 * di-flush ke database secara berkala (setiap 5 detik).
 *
 * KEY FEATURES:
 * 1. Write-Behind Queue - Mengurangi load database hingga 80% dengan batching writes
 * 2. Read-Through Cache - Auto-fetch dari DB jika cache miss, lalu simpan ke Redis
 * 3. Atomic Increment/Decrement - Mencegah race condition pada operasi saldo/XP
 * 4. JSON Mutation Safety - Lock baris sebelum modifikasi kolom JSON (inventory, dll)
 * 5. Multi-Shard Safe - Mendukung operasi concurrent dari multiple Discord shards
 * 6. Automatic Flush on Shutdown - Mencegah data loss saat graceful shutdown
 * 7. Currency Column Aliasing - Backward compat untuk nama kolom mata uang lama
 * 8. Slow Query Detection - Log otomatis untuk query > 100ms
 * 9. Distributed Locking - Via redisLockHelper untuk operasi kritis lintas shard
 * 10. Flush Metrics - Monitoring performa dan history flush operations
 *
 * ARCHITECTURE NOTES:
 * - Write Queue: Map<userId, {set: {}, inc: {}}> untuk UserProfile & UserSurvival
 * - Flush Interval: 5000ms (kompromi antara performa dan risiko data loss)
 * - TTL Strategy: Profile=1h, Survival=30m, Guild=5m
 * - Column Validation: Regex SAFE_COLUMN mencegah SQL injection via field names
 * - Debit vs Increment: debit*() untuk pengurangan bersyarat (cek saldo), increment*() untuk akumulasi
 *
 * CRITICAL RULES (dari AGENTS.md):
 * 1. Nilai absolut (nama, status) -> update*()
 * 2. Nilai akumulatif (koin, XP) -> increment*()
 * 3. Pengurangan bersyarat -> debit*() (bukan increment negatif!)
 * 4. Kolom JSON -> mutate*Json() dengan row locking
 * 5. Selalu flushAll() saat shutdown
 *
 * @see {@link RedisManager} untuk L2 caching layer
 * @see {@link dbManager} untuk koneksi database Sequelize
 * @see {@link src/utils/redisLockHelper.js} untuk distributed locking
 */

// === SECTION: DEPENDENCIES ===

// src/managers/cacheManager.js
const { Op, Transaction } = require("sequelize");
const redisManager = require("./redisManager");
const { isPrologueStagingMode } = require("../config/prologueStagingIsolation");
const { logger } = require("../managers/logger");
const { sequelize } = require("./dbManager");
const UserProfile = require("../models/UserProfile");
const UserSurvival = require("../models/UserSurvival");
const GuildSettings = require("../models/GuildSettings");
const EconomyTransferTax = require("../models/EconomyTransferTax");
const EconomyEventOutbox = require("../models/EconomyEventOutbox");
const { createHash } = require("node:crypto");
const {
  defineBusinessOperation,
  businessOperationId,
} = require("./idempotentBusinessTransaction");
const BusinessOperation =
  sequelize.models.BusinessOperation || defineBusinessOperation(sequelize);

// === SECTION: CONSTANTS & CONFIGURATION ===
// Jeda pengumpulan tulisan sebelum dikirim ke database. Semakin besar semakin
// hemat query, tetapi semakin banyak data yang berisiko hilang bila proses mati
// mendadak. Lima detik adalah kompromi yang aman karena shutdown() mem-flush antrean.
const FLUSH_INTERVAL_MS = 5000;

const PROFILE_TTL = 3600; // 1 jam
const SURVIVAL_TTL = 1800; // 30 menit
const GUILD_TTL = 300; // 5 menit

// Nama kolom hanya boleh berasal dari skema model. Pola ini menutup kemungkinan
// nama kolom dinamis menyusup ke dalam ekspresi SQL.
const SAFE_COLUMN = /^[A-Za-z_][A-Za-z0-9_]*$/;

// Alias nama kolom mata uang lama ke kolom kanonikal era Slice of Life
const CURRENCY_COLUMN_ALIASES = {
  starFragments: "sukamajuCoins",
  coupons: "scholarshipVouchers",
  economy_wallet: "pratamaDollars",
  adishaDiamonds: "adishaDiamonds",
  medaliPermainan: "medaliPermainan",
};

// === SECTION: HELPER FUNCTIONS ===
function resolveCanonicalColumn(field) {
  return CURRENCY_COLUMN_ALIASES[field] || field;
}

// Field saldo yang dilarang ditulis absolut lewat updateUser*(). Penulisan
// absolut dari snapshot cache menimpa perubahan atomik dari shard lain, jadi
// saldo hanya boleh bergerak lewat increment*() atau debit*(). Alias lama
// ikut terjangkau karena pemeriksaan memakai kolom kanonikal hasil
// resolveCanonicalColumn().
const PROFILE_ABSOLUTE_SALDO_FIELDS = new Set([
  "pratamaDollars",
  "economy_bank",
  "medaliPermainan",
]);
const SURVIVAL_ABSOLUTE_SALDO_FIELDS = new Set([
  "sukamajuCoins",
  "scholarshipVouchers",
  "adishaDiamonds",
  "lotteryTickets",
]);

// Opsi eksplisit allowAbsoluteSaldo hanya untuk jalur reset/admin-set yang
// disengaja (misalnya dashboard owner). Bentuk patch objek:
// updateUserProfile(userId, patch, { allowAbsoluteSaldo: true }).
// Bentuk string tetap memakai parameter keempat:
// updateUserProfile(userId, "field", value, { allowAbsoluteSaldo: true }).
function resolveAbsoluteSaldoOption(fieldOrData, maybeValue, optionsArg) {
  if (
    optionsArg &&
    typeof optionsArg === "object" &&
    optionsArg.allowAbsoluteSaldo === true
  ) {
    return true;
  }
  if (
    typeof fieldOrData !== "string" &&
    maybeValue &&
    typeof maybeValue === "object" &&
    !Array.isArray(maybeValue) &&
    Object.prototype.hasOwnProperty.call(maybeValue, "allowAbsoluteSaldo") &&
    maybeValue.allowAbsoluteSaldo === true
  ) {
    return true;
  }
  return false;
}

function resolveSilentOption(fieldOrData, maybeValue, optionsArg) {
  if (
    optionsArg &&
    typeof optionsArg === "object" &&
    optionsArg.silent === true
  ) {
    return true;
  }
  if (
    typeof fieldOrData !== "string" &&
    maybeValue &&
    typeof maybeValue === "object" &&
    !Array.isArray(maybeValue) &&
    Object.prototype.hasOwnProperty.call(maybeValue, "silent") &&
    maybeValue.silent === true
  ) {
    return true;
  }
  return false;
}

function quoteColumn(field) {
  try {
    return sequelize.getQueryInterface().quoteIdentifier(field);
  } catch (error) {
    return `"${field}"`;
  }
}

// Salinan dalam untuk nilai kolom JSON. Mutator harus bekerja pada salinan, bukan
// pada objek milik instance model, supaya pembatalan benar-benar tidak menyisakan
// perubahan apa pun di memori.
function cloneJson(value) {
  if (value === null || typeof value !== "object") return value;
  try {
    return structuredClone(value);
  } catch (err) {
    logger.debug(
      "[cacheManager:cloneJson] Parsing data gagal, menggunakan fallback: " +
        (err?.message || err),
    );
  }
  try {
    return JSON.parse(JSON.stringify(value));
  } catch (fallbackError) {
    // Jangan pernah mengembalikan referensi asli: mutator akan mengubah
    // objek milik instance model dan pembatalan tidak lagi bersih. Error
    // dilempar supaya _mutateJson menangkapnya sebagai kegagalan aman.
    throw new Error(
      "[cacheManager:cloneJson] Gagal menyalin nilai JSON: " +
        (fallbackError?.message || fallbackError),
    );
  }
}

// Normalisasi dan validasi identifier user untuk mencegah SequelizeValidationError
// saat menerima objek Discord User, string kosong, null, atau undefined.
function cleanUserId(userId) {
  if (!userId) return null;
  if (typeof userId === "object") {
    userId = userId.id || userId.userId || userId.user_id || null;
    if (!userId) return null;
  }
  const clean = String(userId).trim();
  if (!clean || clean === "null" || clean === "undefined" || clean === "NaN") {
    return null;
  }
  return clean;
}

async function findOrInitializeUser(Model, userId) {
  const options = { where: { userId }, paranoid: false };
  const existing = await Model.findOne(options);
  if (existing) return existing;

  // Profil Survival merujuk ke UserProfile, termasuk saat dua pembaca tiba bersama.
  if (Model === UserSurvival) await findOrInitializeUser(UserProfile, userId);

  // SQLite in-memory memakai koneksi bersama untuk permintaan paralel.
  const [record] =
    sequelize.getDialect() === "sqlite"
      ? await Model.findCreateFind(options)
      : await Model.findOrCreate(options);
  return record;
}

function transferFingerprint(
  senderId,
  recipientId,
  amount,
  taxAmount,
  requestTarget,
) {
  const target = requestTarget === undefined ? recipientId : requestTarget;
  const kind =
    requestTarget === undefined
      ? "wallet_transfer_v1"
      : "dashboard_transfer_v1";
  return createHash("sha256")
    .update(JSON.stringify([kind, senderId, target, amount, taxAmount]))
    .digest("hex");
}

/**
 * Helper untuk mengukur performa query database dan log slow queries.
 * @param {string} queryName - Nama query untuk identifikasi di log
 * @param {Function} queryFn - Async function yang menjalankan query
 * @param {number} [thresholdMs=100] - Batas waktu dalam ms sebelum dianggap slow
 * @returns {Promise<any>} Hasil dari queryFn
 */
async function measureQuery(queryName, queryFn, thresholdMs = 100) {
  const start = Date.now();
  try {
    const result = await queryFn();
    const duration = Date.now() - start;

    if (duration > thresholdMs) {
      logger.warn(
        `[SLOW QUERY] ${queryName} took ${duration}ms (threshold: ${thresholdMs}ms)`,
      );
    }

    return result;
  } catch (error) {
    const duration = Date.now() - start;
    logger.error(
      `[QUERY ERROR] ${queryName} failed after ${duration}ms: ${error.message}`,
    );
    throw error;
  }
}

// === SECTION: MAIN CACHE MANAGER CLASS ===
/**
 * CacheManager: Read-Through and Write-Behind Caching Layer
 *
 * Empat aturan penting:
 * 1. Nilai absolut (nama, status, timestamp) memakai update*(). Nilai yang bersifat
 *    akumulatif (koin, XP, HP) WAJIB memakai increment*() supaya perubahan dari dua
 *    shard tidak saling menimpa.
 * 2. Pengurangan saldo yang tidak boleh minus WAJIB memakai debit*(), bukan
 *    increment*() dengan angka negatif. Hanya debit*() yang memeriksa kecukupan
 *    saldo di dalam query yang sama dengan pemotongannya.
 * 3. Kolom JSON (inventory, rpg_state, cooldowns, economy_investments) WAJIB diubah
 *    lewat mutate*Json(). Kolom JSON tidak bisa dimajukan dengan increment SQL,
 *    jadi satu-satunya cara aman adalah mengunci barisnya.
 * 4. Semua tulisan tertunda harus bisa di-flush lewat flushAll() saat shutdown.
 */
class CacheManager {
  constructor() {
    // userId -> { set: {...}, inc: {...} }
    this.writeQueue = new Map(); // UserProfile
    this.survivalQueue = new Map(); // UserSurvival
    this.flushTimer = null;
    this.isFlushing = false;
    this._currentFlush = null;
    this._userFlushes = new Map();
    // Batch yang hasil SQL-nya tidak pasti tidak boleh diulang tanpa idempotensi.
    this._uncertainWrites = new Map([
      [this.writeQueue, new Map()],
      [this.survivalQueue, new Map()],
    ]);
    this.flushMetrics = {
      totalFlushed: 0,
      flushCount: 0,
      lastFlushDurationMs: 0,
      lastFlushTimestamp: null,
      flushErrors: 0,
      history: [],
    };
  }

  /** Jumlah user yang masih menunggu ditulis ke database. */
  get pendingWrites() {
    return (
      this.writeQueue.size +
      this.survivalQueue.size +
      [...this._uncertainWrites.values()].reduce(
        (sum, entries) => sum + entries.size,
        0,
      )
    );
  }

  _hasUncertainWrite(userId) {
    return [...this._uncertainWrites.values()].some((entries) =>
      entries.has(userId),
    );
  }

  /**
   * Mengambil UserProfile dan UserSurvival secara paralel untuk mengurangi latensi.
   * Gunakan ini saat kedua data dibutuhkan sekaligus daripada memanggil sequential.
   * @param {string} userId - ID Discord User
   * @returns {Promise<{profile: Object|null, survival: Object|null}>}
   */
  async getUserProfileAndSurvival(userId) {
    const [profile, survival] = await Promise.all([
      this.getUserProfile(userId),
      this.getUserSurvival(userId),
    ]);
    return { profile, survival };
  }

  // === SECTION: WRITE-BEHIND QUEUE MANAGEMENT ===
  // ==========================================
  // ✍️ ANTREAN TULIS (WRITE-BEHIND)
  // ==========================================

  _enqueue(queue, rawUserId, { set = null, inc = null, silent = false } = {}) {
    if (isPrologueStagingMode()) {
      logger.debug(
        "[CacheManager] PROLOGUE_STAGING_MODE aktif; antrean write-behind produksi diblokir.",
      );
      return;
    }
    const userId = cleanUserId(rawUserId);
    if (!userId) return;
    if (!queue.has(userId)) {
      queue.set(userId, { set: {}, inc: {}, silent: Boolean(silent) });
    }
    const entry = queue.get(userId);
    if (!silent) {
      entry.silent = false;
    }

    if (set && typeof set === "object") {
      for (const [field, value] of Object.entries(set)) {
        if (!SAFE_COLUMN.test(field)) continue;
        entry.set[field] = value;
        // Nilai absolut yang lebih baru membatalkan delta yang belum ditulis.
        delete entry.inc[field];
      }
    }

    if (inc && typeof inc === "object") {
      for (const [field, delta] of Object.entries(inc)) {
        if (!SAFE_COLUMN.test(field)) continue;
        const amount = Number(delta) || 0;
        if (Object.prototype.hasOwnProperty.call(entry.set, field)) {
          // Sudah ada nilai absolut menunggu; majukan nilainya saja.
          entry.set[field] = (Number(entry.set[field]) || 0) + amount;
        } else {
          entry.inc[field] = (entry.inc[field] || 0) + amount;
        }
      }
    }

    this._scheduleFlush();
  }

  _scheduleFlush() {
    if (this.flushTimer) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      this.flushAll().catch((err) =>
        logger.error("[CacheManager] Flush terjadwal gagal:", err.message),
      );
    }, FLUSH_INTERVAL_MS);
    if (this.flushTimer.unref) this.flushTimer.unref();
  }

  /**
   * Menulis seluruh antrean ke database. Aman dipanggil berkali-kali; pemanggilan
   * yang tumpang tindih akan menunggu putaran yang sedang berjalan.
   */
  async flushAll() {
    if (isPrologueStagingMode()) {
      logger.debug(
        "[CacheManager] PROLOGUE_STAGING_MODE aktif; flushAll ke tabel produksi dilewati.",
      );
      return;
    }
    if (this._currentFlush) {
      await this._currentFlush;
      return this.flushAll();
    }

    const startTime = Date.now();
    const countBefore = this.pendingWrites;

    this.isFlushing = true;
    this._currentFlush = Promise.resolve()
      .then(() =>
        Promise.allSettled([
          this._flushQueue(this.writeQueue, UserProfile, "UserProfile"),
          this._flushQueue(this.survivalQueue, UserSurvival, "UserSurvival"),
        ]),
      )
      .then((results) => {
        const errors = results
          .filter((result) => result.status === "rejected")
          .map((result) => result.reason);
        if (errors.length)
          throw new AggregateError(errors, "Flush cache belum selesai");
      });

    let succeeded = false;
    try {
      await this._currentFlush;
      succeeded = true;
    } finally {
      const durationMs = Date.now() - startTime;
      this.isFlushing = false;
      this._currentFlush = null;

      this.flushMetrics.flushCount++;
      this.flushMetrics.lastFlushDurationMs = durationMs;
      this.flushMetrics.lastFlushTimestamp = new Date().toISOString();
      if (succeeded) this.flushMetrics.totalFlushed += countBefore;
      this.flushMetrics.history.unshift({
        timestamp: this.flushMetrics.lastFlushTimestamp,
        durationMs,
        flushedCount: succeeded ? countBefore : 0,
      });
      if (this.flushMetrics.history.length > 20) {
        this.flushMetrics.history.pop();
      }
    }
  }

  /**
   * Kurangi dan periksa antrean legacy milik proses ini untuk persiapan cutover.
   * Pemanggil harus menghentikan ingress, menunggu penulis yang masih berjalan,
   * lalu mengumpulkan hasil dari setiap instance. Hasil ini hanyalah snapshot:
   * ia tidak membekukan penulis baru, memverifikasi persistensi setiap baris,
   * atau memverifikasi shard lain. maxRounds bukan timeout untuk query database.
   */
  async drainLocalLegacyQueues({ maxRounds = 20 } = {}) {
    if (!Number.isSafeInteger(maxRounds) || maxRounds < 1 || maxRounds > 1000) {
      throw new Error("Batas putaran drain tidak valid");
    }
    for (let round = 1; round <= maxRounds; round++) {
      await this.flushAll();
      if (
        this.pendingWrites === 0 &&
        !this._currentFlush &&
        this._userFlushes.size === 0
      ) {
        return {
          ok: true,
          scope: "current_instance_snapshot",
          rounds: round,
          requiresQuiescence: true,
          persistenceVerified: false,
        };
      }
    }
    throw new Error(
      "Antrean lokal masih berubah; hentikan penulis sebelum cutover",
    );
  }

  /**
   * Menulis antrean milik satu user saja.
   *
   * Wajib dipanggil sebelum pemotongan bersyarat. Tanpa ini, syarat
   * `saldo >= nominal` dievaluasi terhadap nilai lama di database, sementara
   * penambahan yang baru saja terjadi masih menunggu di antrean.
   */
  async flushUser(rawUserId) {
    const userId = cleanUserId(rawUserId);
    if (!userId) return;
    if (this._currentFlush) await this._currentFlush;
    const previous = this._userFlushes.get(userId);
    const pending = (async () => {
      if (previous) await previous;
      await this._flushOne(this.writeQueue, UserProfile, "UserProfile", userId);
      await this._flushOne(
        this.survivalQueue,
        UserSurvival,
        "UserSurvival",
        userId,
      );
    })();
    this._userFlushes.set(userId, pending);
    try {
      await pending;
    } finally {
      if (this._userFlushes.get(userId) === pending)
        this._userFlushes.delete(userId);
    }
  }

  async _flushOne(queue, Model, label, userId) {
    const uncertain = this._uncertainWrites.get(queue);
    if (uncertain?.has(userId))
      throw new Error(
        `Hasil flush ${label} untuk ${userId} belum pasti dan memerlukan rekonsiliasi`,
      );
    const entry = queue.get(userId);
    if (!entry) return;

    const validAttributes =
      Model && Model.rawAttributes ? Model.rawAttributes : null;
    const setKeys = Object.keys(entry.set || {}).filter(
      (k) => SAFE_COLUMN.test(k) && (!validAttributes || validAttributes[k]),
    );
    const incKeys = Object.keys(entry.inc || {}).filter(
      (k) => SAFE_COLUMN.test(k) && (!validAttributes || validAttributes[k]),
    );
    if (setKeys.length === 0 && incKeys.length === 0) {
      if (queue.get(userId) === entry) queue.delete(userId);
      return;
    }

    const isSilent = Boolean(entry.silent);
    const snapshotSet = {};
    for (const k of setKeys) snapshotSet[k] = entry.set[k];
    const snapshotInc = {};
    for (const k of incKeys) snapshotInc[k] = entry.inc[k];
    const snapshotEntry = {
      set: { ...snapshotSet },
      inc: { ...snapshotInc },
    };

    const kurangiDariLive = () => {
      const live = queue.get(userId);
      if (!live || live !== entry) return;
      for (const k of setKeys) {
        if (
          Object.prototype.hasOwnProperty.call(live.set, k) &&
          live.set[k] === snapshotSet[k]
        )
          delete live.set[k];
      }
      for (const k of incKeys) {
        if (!Object.prototype.hasOwnProperty.call(live.inc, k)) continue;
        const sisa = live.inc[k] - snapshotInc[k];
        if (sisa === 0) delete live.inc[k];
        else live.inc[k] = sisa;
      }
      if (
        Object.keys(live.set).length === 0 &&
        Object.keys(live.inc).length === 0 &&
        queue.get(userId) === entry
      ) {
        queue.delete(userId);
      } else {
        live.silent = false;
      }
    };

    const canTransact = Boolean(
      sequelize &&
      typeof sequelize.transaction === "function" &&
      typeof sequelize.getDialect === "function",
    );

    // Error yang sama persis dengan error di dalam callback berarti
    // kegagalan pra-commit: Sequelize menjamin rollback. Error lain yang
    // dilempar promise transaksi adalah kegagalan fase commit yang ambigu.
    let phase = "set";
    let enteredCallback = false;
    let callbackError = null;
    try {
      if (canTransact) {
        const isSqlite = sequelize.getDialect() === "sqlite";
        await sequelize.transaction(
          isSqlite ? { type: Transaction.TYPES.IMMEDIATE } : {},
          async (transaction) => {
            enteredCallback = true;
            try {
              if (setKeys.length > 0)
                await Model.update(snapshotSet, {
                  where: { userId },
                  transaction,
                  silent: isSilent,
                });
              if (incKeys.length > 0) {
                phase = "increment";
                await Model.increment(snapshotInc, {
                  where: { userId },
                  transaction,
                  silent: isSilent,
                });
              }
            } catch (callbackErr) {
              callbackError = callbackErr;
              throw callbackErr;
            }
          },
        );
      } else {
        if (setKeys.length > 0)
          await Model.update(snapshotSet, {
            where: { userId },
            silent: isSilent,
          });
        if (incKeys.length > 0) {
          phase = "increment";
          await Model.increment(snapshotInc, {
            where: { userId },
            silent: isSilent,
          });
        }
      }
    } catch (error) {
      this.flushMetrics.flushErrors++;
      logger.error(
        `[CacheManager] Gagal menulis ${label} untuk ${userId}:`,
        error.message,
      );
      const praCommit =
        canTransact &&
        (!enteredCallback ||
          (callbackError !== null && callbackError === error));
      if (!praCommit) {
        uncertain?.set(userId, {
          entry: snapshotEntry,
          phase,
          error: error.message,
        });
        kurangiDariLive();
      }
      throw error;
    }

    kurangiDariLive();
  }

  async _flushQueue(queue, Model, label) {
    await Promise.all(this._userFlushes.values());
    const users = new Set([
      ...queue.keys(),
      ...(this._uncertainWrites.get(queue)?.keys() || []),
    ]);
    const errors = [];
    for (const userId of users) {
      try {
        await this._flushOne(queue, Model, label, userId);
      } catch (error) {
        errors.push(error);
      }
    }
    if (errors.length)
      throw new AggregateError(errors, `Flush ${label} belum selesai`);
  }

  /**
   * Mengembalikan telemetri dan metrik latensi write-behind cache untuk dashboard/monitoring.
   */
  getFlushMetrics() {
    return {
      pendingWrites: this.pendingWrites,
      writeQueueSize: this.writeQueue.size,
      survivalQueueSize: this.survivalQueue.size,
      isFlushing: this.isFlushing,
      totalFlushed: this.flushMetrics.totalFlushed,
      flushCount: this.flushMetrics.flushCount,
      lastFlushDurationMs: this.flushMetrics.lastFlushDurationMs,
      lastFlushTimestamp: this.flushMetrics.lastFlushTimestamp,
      flushErrors: this.flushMetrics.flushErrors,
      history: [...this.flushMetrics.history],
    };
  }

  /** @deprecated Dipertahankan untuk pemanggil lama. Gunakan flushAll(). */
  async _processWriteQueue() {
    return this.flushAll();
  }

  /** Helper bersama untuk increment atomik pada model mana pun. */
  async _increment(
    rawUserId,
    deltas,
    { cacheKey, ttl, loader, queue, silent = false },
  ) {
    const userId = cleanUserId(rawUserId);
    if (!userId || !deltas || typeof deltas !== "object") return false;

    const cleanDeltas = {};
    for (const [field, delta] of Object.entries(deltas)) {
      if (SAFE_COLUMN.test(field)) {
        cleanDeltas[field] = Number(delta) || 0;
      }
    }
    if (Object.keys(cleanDeltas).length === 0) return false;

    const canonicalDeltas = {};
    for (const [field, delta] of Object.entries(cleanDeltas)) {
      const canonical = resolveCanonicalColumn(field);
      canonicalDeltas[canonical] = (canonicalDeltas[canonical] || 0) + delta;
    }

    try {
      const current = await loader();
      if (current) {
        for (const [canonicalField, delta] of Object.entries(canonicalDeltas)) {
          current[canonicalField] =
            (Number(current[canonicalField]) || 0) + delta;
          for (const [alias, target] of Object.entries(
            CURRENCY_COLUMN_ALIASES,
          )) {
            if (target === canonicalField) {
              current[alias] = current[canonicalField];
            }
          }
        }
        await redisManager.setCache(cacheKey, current, ttl);
      }
    } catch (error) {
      logger.error(
        "[CacheManager] Gagal memperbarui cache saat increment:",
        error.message,
      );
    }

    // Database tetap menerima delta, bukan hasil hitungan lokal.
    this._enqueue(queue, userId, { inc: canonicalDeltas, silent });
    return true;
  }

  /**
   * Memotong saldo lewat satu UPDATE bersyarat.
   *
   * Pola lama membaca saldo, membandingkannya di memori, lalu menulis hasilnya.
   * Dua klik yang tiba bersamaan sama-sama lolos pemeriksaan, sehingga uang yang
   * sama bisa dibelanjakan dua kali. Di sini pemeriksaan dan pemotongan terjadi
   * dalam satu pernyataan SQL, jadi klik kedua tidak menemukan baris yang cocok.
   *
   * Berbeda dari increment dengan angka negatif, fungsi ini tidak pernah
   * menghasilkan saldo minus.
   *
   * @returns {Promise<{ ok: boolean, amount?: number, reason?: string }>}
   */
  async _debit(rawUserId, rawField, amount, { Model, cacheKey, label }) {
    const userId = cleanUserId(rawUserId);
    const value = Math.floor(Number(amount) || 0);
    const field = resolveCanonicalColumn(rawField);
    if (!userId || !field) return { ok: false, reason: "invalid" };
    if (value < 0) return { ok: false, reason: "invalid" };
    if (value === 0) return { ok: true, amount: 0 };
    if (!SAFE_COLUMN.test(field)) return { ok: false, reason: "invalid_field" };

    try {
      await this.flushUser(userId);
      const column = quoteColumn(field);
      const [affected] = await Model.update(
        { [field]: sequelize.literal(`${column} - ${value}`) },
        { where: { userId, [field]: { [Op.gte]: value } } },
      );

      if (!affected) return { ok: false, reason: "insufficient" };

      // Cache dihapus, bukan dihitung ulang di memori. Nilai yang benar hanya
      // diketahui oleh database setelah pemotongan.
      await redisManager.deleteCache(cacheKey);
      return { ok: true, amount: value };
    } catch (error) {
      logger.error(
        `[CacheManager] Gagal memotong ${label}.${field} untuk ${userId}:`,
        error.message,
      );
      return { ok: false, reason: "error" };
    }
  }

  /** Memotong kolom numerik UserProfile. Gagal bila saldo tidak cukup. */
  // === SECTION: ATOMIC DEBIT OPERATIONS (CONDITIONAL) ===
  async debitUserProfile(userId, field, amount) {
    return this._debit(userId, field, amount, {
      Model: UserProfile,
      cacheKey: `user:profile:${userId}`,
      label: "UserProfile",
    });
  }

  /** Memotong kolom numerik UserSurvival. Gagal bila saldo tidak cukup. */
  async debitUserSurvival(userId, field, amount) {
    return this._debit(userId, field, amount, {
      Model: UserSurvival,
      cacheKey: `user:survival:${userId}`,
      label: "UserSurvival",
    });
  }

  // ==========================================
  // 🧩 PERUBAHAN KOLOM JSON (BACA-UBAH-TULIS AMAN)
  // ==========================================

  /**
   * Mengubah satu kolom JSON dengan barisnya dikunci lebih dulu.
   *
   * Kolom JSON tidak punya padanan `kolom = kolom + delta`, jadi increment atomik
   * tidak bisa dipakai. Yang dilakukan di sini: buka transaksi, ambil baris dengan
   * SELECT ... FOR UPDATE, ubah salinannya di memori, tulis satu kolom saja, lalu
   * lepas kunci. Klik kedua menunggu di kunci itu dan membaca hasil klik pertama.
   *
   * Pola lama (baca dari cache, ubah di memori, update*()) membuat dua klik yang
   * tiba bersamaan sama-sama menulis inventory versi lama plus satu barang, jadi
   * salah satu barang hilang. Pada tiket dungeon akibatnya lebih parah: keduanya
   * lolos pemeriksaan, tiket hanya berkurang satu, dan pertempuran jalan dua kali.
   *
   * @param {string} userId
   * @param {string} field - Nama kolom JSON sesuai skema model.
   * @param {Function} mutator - Menerima salinan nilai lama dan mengembalikan nilai
   *   baru. Kembalikan null atau undefined untuk membatalkan tanpa menulis apa pun,
   *   misalnya ketika barang yang diminta ternyata tidak cukup.
   * @returns {Promise<{ ok: boolean, value?: any, reason?: string }>}
   */
  async _mutateJson(
    rawUserId,
    field,
    mutator,
    { Model, cacheKey, label, survivalCredit = 0 },
  ) {
    const userId = cleanUserId(rawUserId);
    if (!userId || !field || typeof mutator !== "function")
      return { ok: false, reason: "invalid" };
    if (!SAFE_COLUMN.test(field)) return { ok: false, reason: "invalid_field" };

    // Antrean tulis harus mendarat lebih dulu. Tanpa ini mutator membaca nilai
    // lama dari database, lalu flush lima detik kemudian menimpa hasil mutasi.
    // SQLite tidak mengenal SELECT ... FOR UPDATE. Di berkas SQLite penulisan
    // sudah diserialkan, jadi kuncinya cukup dilewati.
    const rowLock = sequelize.getDialect() === "sqlite" ? {} : { lock: true };

    try {
      await this.flushUser(userId);
      const outcome = await sequelize.transaction(async (t) => {
        let row = await Model.findOne({
          where: { userId },
          paranoid: false,
          transaction: t,
          ...rowLock,
        });
        if (!row) {
          await Model.findOrCreate({
            where: { userId },
            paranoid: false,
            transaction: t,
          });
          row = await Model.findOne({
            where: { userId },
            paranoid: false,
            transaction: t,
            ...rowLock,
          });
        }
        if (!row) return { ok: false, reason: "no_row" };
        if (row.deletedAt) {
          await row.restore({ transaction: t });
        }

        const rawField =
          typeof row.getDataValue === "function"
            ? row.getDataValue(field)
            : row[field];
        const next = await mutator(cloneJson(rawField));
        if (next === null || next === undefined)
          return { ok: false, reason: "aborted" };

        row.set(field, next);
        // Kolom JSON kadang tidak terdeteksi berubah bila isinya mirip.
        // Penandaan manual memastikan UPDATE benar-benar dikirim.
        row.changed(field, true);
        await row.save({ fields: [field], transaction: t });
        if (survivalCredit > 0) {
          const where = { userId };
          const [survival] = await UserSurvival.findOrCreate({
            where,
            transaction: t,
          });
          if (survival.sukamajuCoins == null) {
            throw new Error("Saldo Sukamaju Koin tidak tersedia");
          }
          await UserSurvival.increment("sukamajuCoins", {
            by: survivalCredit,
            where,
            transaction: t,
          });
        }
        return { ok: true, value: next };
      });

      if (outcome.ok) {
        // Cache dihapus, bukan ditambal. Nilai yang benar hanya diketahui
        // database setelah transaksi ditutup.
        try {
          await redisManager.deleteCache(cacheKey);
        } catch (cacheError) {
          logger.warn(
            `[CacheManager] Gagal menghapus cache setelah mutasi ${label}: ${cacheError.message}`,
          );
        }
        if (survivalCredit > 0) {
          try {
            await redisManager.deleteCache(`user:survival:${userId}`);
          } catch (cacheError) {
            logger.warn(
              `[CacheManager] Gagal menghapus cache setelah penjualan: ${cacheError.message}`,
            );
          }
          this.broadcastSurvivalLeaderboard({
            userId,
            starFragments: survivalCredit,
          }).catch(() => {});
        }
      }
      return outcome;
    } catch (error) {
      logger.error(
        `[CacheManager] Gagal mengubah ${label}.${field} untuk ${userId}:`,
        error.message,
      );
      const corrupt =
        error &&
        (error.corruptJson === true ||
          error.reason === "corrupt_json" ||
          (typeof error.message === "string" &&
            error.message.includes("corrupt_json")));
      return { ok: false, reason: corrupt ? "corrupt_json" : "error" };
    }
  }

  /**
   * Mengubah kolom JSON UserProfile: inventory, cooldowns, economy_investments,
   * economy_deposit, music_playlist, dan sejenisnya.
   */
  // === SECTION: JSON MUTATION OPERATIONS ===
  async mutateUserProfileJson(userId, field, mutator) {
    if (field === "rpg_state" || field === "shop_purchases") {
      return this.mutateUserSurvivalJson(userId, field, mutator);
    }
    return this._mutateJson(userId, field, mutator, {
      Model: UserProfile,
      cacheKey: `user:profile:${userId}`,
      label: "UserProfile",
    });
  }

  async mutateUserProfileInventory(userId, mutator, survivalCredit = 0) {
    if (!Number.isSafeInteger(survivalCredit) || survivalCredit < 0)
      return { ok: false, reason: "invalid" };

    return this.withLock(`lock:profile:inventory:${userId}`, 5000, () =>
      this._mutateJson(userId, "inventory", mutator, {
        Model: UserProfile,
        cacheKey: `user:profile:${userId}`,
        label: "UserProfile",
        survivalCredit,
      }),
    );
  }

  /** Pindahkan saldo antara dompet dan rekening dalam satu transaksi. */
  async moveProfileSavings(rawUserId, amount, toBank) {
    const userId = cleanUserId(rawUserId);
    if (
      !userId ||
      !Number.isSafeInteger(amount) ||
      amount <= 0 ||
      typeof toBank !== "boolean"
    ) {
      return { ok: false, reason: "invalid" };
    }
    try {
      await this.flushUser(userId);
      const isSqlite = sequelize.getDialect() === "sqlite";
      const options = isSqlite ? { type: Transaction.TYPES.IMMEDIATE } : {};
      const result = await sequelize.transaction(
        options,
        async (transaction) => {
          const row = await UserProfile.findOne({
            where: { userId },
            paranoid: false,
            transaction,
            ...(isSqlite ? {} : { lock: true }),
          });
          if (!row || row.deletedAt) return { ok: false, reason: "no_profile" };
          const wallet = Number(row.pratamaDollars) || 0;
          const bank = Number(row.economy_bank) || 0;
          const available = toBank ? wallet : bank;
          if (available < amount)
            return {
              ok: false,
              reason: "insufficient",
              shortage: amount - available,
            };
          const nextWallet = wallet + (toBank ? -amount : amount);
          const nextBank = bank + (toBank ? amount : -amount);
          row.set("pratamaDollars", nextWallet);
          row.set("economy_bank", nextBank);
          await row.save({
            fields: ["pratamaDollars", "economy_bank"],
            transaction,
          });
          return { ok: true, wallet: nextWallet, bank: nextBank };
        },
      );
      if (result.ok) {
        try {
          await redisManager.deleteCache(`user:profile:${userId}`);
        } catch (cacheError) {
          logger.warn(
            `[CacheManager] Gagal menghapus cache setelah pemindahan saldo: ${cacheError.message}`,
          );
        }
      }
      return result;
    } catch (error) {
      logger.error(
        `[CacheManager] Gagal memindahkan saldo untuk ${userId}:`,
        error.message,
      );
      return { ok: false, reason: "error" };
    }
  }

  /** Pindahkan saldo dompet antarprofil dalam satu transaksi database. */
  async transferProfileWallet(
    rawSenderId,
    rawRecipientId,
    amount,
    { taxAmount = 0, requestId, requestTarget } = {},
  ) {
    const senderId = cleanUserId(rawSenderId);
    const recipientId = cleanUserId(rawRecipientId);
    if (
      !senderId ||
      !recipientId ||
      senderId === recipientId ||
      !Number.isSafeInteger(amount) ||
      amount <= 0 ||
      amount > 2147483647 ||
      !Number.isSafeInteger(taxAmount) ||
      taxAmount < 0 ||
      taxAmount > amount ||
      (requestId !== undefined &&
        (typeof requestId !== "string" ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
            requestId,
          )))
    )
      return { ok: false, reason: "invalid" };
    const abort = (reason) => {
      const error = new Error("Transfer dibatalkan");
      error.transferReason = reason;
      throw error;
    };
    const operationId = requestId
      ? businessOperationId(
          "wallet_transfer",
          senderId,
          requestId.toLowerCase(),
        )
      : null;
    const fingerprint = operationId
      ? transferFingerprint(
          senderId,
          recipientId,
          amount,
          taxAmount,
          requestTarget,
        )
      : null;
    const existingResult = (entry) => {
      if (entry.fingerprint !== fingerprint) abort("request_conflict");
      return entry.result;
    };
    const ids = [senderId, recipientId].sort();
    const invalidate = async (targetId = recipientId) => {
      for (const id of [senderId, targetId]) {
        try {
          await redisManager.deleteCache(`user:profile:${id}`);
        } catch (error) {
          logger.warn(
            `[CacheManager] Gagal menghapus cache setelah transfer: ${error.message}`,
          );
        }
      }
    };
    try {
      if (operationId) {
        const previous = await BusinessOperation.findOne({
          where: { operationId },
        });
        if (previous) {
          const result = existingResult(previous);
          await invalidate(result.recipientId || recipientId);
          return { ...result, replayed: true };
        }
      }
      for (const id of ids) await this.flushUser(id);
      const isSqlite = sequelize.getDialect() === "sqlite";
      const result = await sequelize.transaction(
        isSqlite ? { type: Transaction.TYPES.IMMEDIATE } : {},
        async (transaction) => {
          const rows = new Map();
          for (const id of ids) {
            const options = {
              where: { userId: id },
              paranoid: false,
              transaction,
              ...(isSqlite ? {} : { lock: true }),
            };
            let row = await UserProfile.findOne(options);
            if (!row && id === recipientId) {
              await UserProfile.findOrCreate({
                where: { userId: id },
                defaults: { userId: id },
                paranoid: false,
                transaction,
              });
              row = await UserProfile.findOne(options);
            }
            if (!row || (id === senderId && row.deletedAt)) abort("no_profile");
            if (row.deletedAt) await row.restore({ transaction });
            rows.set(id, row);
          }
          if (operationId) {
            const previous = await BusinessOperation.findOne({
              where: { operationId },
              transaction,
            });
            if (previous) {
              const replay = new Error("Transfer sudah tercatat");
              replay.transferReplay = existingResult(previous);
              throw replay;
            }
          }
          const sender = rows.get(senderId);
          const recipient = rows.get(recipientId);
          const senderBalance = Number(sender.pratamaDollars ?? 0);
          const recipientBalance = Number(recipient.pratamaDollars ?? 0);
          if (
            ![senderBalance, recipientBalance].every(
              (value) =>
                Number.isSafeInteger(value) &&
                value >= 0 &&
                value <= 2147483647,
            )
          )
            throw new Error("Saldo transfer tidak valid");
          if (senderBalance < amount) abort("insufficient");
          const netAmount = amount - taxAmount;
          if (recipientBalance + netAmount > 2147483647)
            abort("recipient_limit");
          sender.set("pratamaDollars", senderBalance - amount);
          recipient.set("pratamaDollars", recipientBalance + netAmount);
          await sender.save({ fields: ["pratamaDollars"], transaction });
          await recipient.save({ fields: ["pratamaDollars"], transaction });
          if (taxAmount)
            await EconomyTransferTax.create(
              { amount: taxAmount },
              { transaction },
            );
          if (operationId) {
            await BusinessOperation.create(
              { operationId, fingerprint, result: { ok: true, recipientId } },
              { transaction },
            );
            await EconomyEventOutbox.create(
              {
                eventId: operationId,
                payload: {
                  type: "TRANSFER",
                  from: senderId,
                  to: recipientId,
                  grossAmount: amount,
                  taxAmount,
                  netAmount,
                  timestamp: Date.now(),
                },
              },
              { transaction },
            );
          }
          return { ok: true };
        },
      );
      if (result.ok) await invalidate();
      return result;
    } catch (error) {
      if (error.transferReplay) {
        await invalidate(error.transferReplay.recipientId || recipientId);
        return { ...error.transferReplay, replayed: true };
      }
      if (error.transferReason)
        return { ok: false, reason: error.transferReason };
      if (operationId && error.name === "SequelizeUniqueConstraintError") {
        try {
          const previous = await BusinessOperation.findOne({
            where: { operationId },
          });
          if (previous) {
            const result = existingResult(previous);
            await invalidate(result.recipientId || recipientId);
            return { ...result, replayed: true };
          }
        } catch (lookupError) {
          if (lookupError.transferReason)
            return { ok: false, reason: lookupError.transferReason };
        }
      }
      logger.error(`[CacheManager] Gagal mentransfer saldo: ${error.message}`);
      return { ok: false, reason: "error" };
    }
  }

  /** Temukan hasil transfer dashboard sebelum melakukan resolusi username ulang. */
  async getProfileTransferReplay(
    rawSenderId,
    requestId,
    amount,
    requestTarget,
  ) {
    const senderId = cleanUserId(rawSenderId);
    if (
      !senderId ||
      typeof requestId !== "string" ||
      typeof requestTarget !== "string"
    )
      return { ok: false, reason: "invalid" };
    try {
      const operationId = businessOperationId(
        "wallet_transfer",
        senderId,
        requestId.toLowerCase(),
      );
      const entry = await BusinessOperation.findOne({ where: { operationId } });
      if (!entry) return null;
      if (
        entry.fingerprint !==
        transferFingerprint(senderId, null, amount, 0, requestTarget)
      )
        return { ok: false, reason: "request_conflict" };
      const recipientId = entry.result?.recipientId;
      if (typeof recipientId !== "string" || !recipientId)
        return { ok: false, reason: "error" };
      for (const id of [senderId, recipientId]) {
        try {
          await redisManager.deleteCache(`user:profile:${id}`);
        } catch (error) {
          logger.warn(
            `[CacheManager] Gagal menghapus cache setelah transfer: ${error.message}`,
          );
        }
      }
      return { ok: true };
    } catch (error) {
      logger.error(`[CacheManager] Gagal memeriksa transfer: ${error.message}`);
      return { ok: false, reason: "error" };
    }
  }

  /** Buat deposito dan potong bank dalam transaksi yang sama. */
  async openBankDeposit(rawUserId, amount, term) {
    const userId = cleanUserId(rawUserId);
    if (!userId || !Number.isSafeInteger(amount) || amount <= 0 || !term)
      return { ok: false, reason: "invalid" };
    try {
      await this.flushUser(userId);
      const isSqlite = sequelize.getDialect() === "sqlite";
      const options = isSqlite ? { type: Transaction.TYPES.IMMEDIATE } : {};
      const result = await sequelize.transaction(
        options,
        async (transaction) => {
          const row = await UserProfile.findOne({
            where: { userId },
            paranoid: false,
            transaction,
            ...(isSqlite ? {} : { lock: true }),
          });
          if (!row) return { ok: false, reason: "no_profile" };
          if (row.deletedAt) await row.restore({ transaction });
          const survival = await UserSurvival.findOne({
            where: { userId },
            transaction,
          });
          if (!survival) return { ok: false, reason: "no_profile" };
          const currentDay = survival.inGameDay || 1;
          if (Number(row.economy_deposit?.amount) > 0)
            return { ok: false, reason: "already_active" };
          const bank = Number(row.economy_bank) || 0;
          if (bank < amount)
            return {
              ok: false,
              reason: "insufficient",
              shortage: Math.max(1, amount - bank),
            };
          const unlockDay = currentDay + term.days;
          row.set("economy_bank", bank - amount);
          row.set("economy_deposit", {
            amount,
            unlockDay,
            interestRate: term.rate,
            termName: term.name,
          });
          row.changed("economy_deposit", true);
          await row.save({
            fields: ["economy_deposit", "economy_bank"],
            transaction,
          });
          return { ok: true, amount, term, unlockDay };
        },
      );
      if (result.ok) {
        try {
          await redisManager.deleteCache(`user:profile:${userId}`);
        } catch (cacheError) {
          logger.warn(
            `[CacheManager] Gagal menghapus cache setelah pembukaan deposito: ${cacheError.message}`,
          );
        }
      }
      return result;
    } catch (error) {
      logger.error(
        `[CacheManager] Gagal membuka deposito untuk ${userId}:`,
        error.message,
      );
      return { ok: false, reason: "write_failed" };
    }
  }

  /** Cairkan deposito dan kreditkan bank dalam transaksi yang sama. */
  async claimBankDeposit(rawUserId) {
    const userId = cleanUserId(rawUserId);
    if (!userId) return { ok: false, reason: "no_profile" };
    try {
      await this.flushUser(userId);
      const isSqlite = sequelize.getDialect() === "sqlite";
      const options = isSqlite ? { type: Transaction.TYPES.IMMEDIATE } : {};
      const result = await sequelize.transaction(
        options,
        async (transaction) => {
          const row = await UserProfile.findOne({
            where: { userId },
            paranoid: false,
            transaction,
            ...(isSqlite ? {} : { lock: true }),
          });
          if (!row) return { ok: false, reason: "no_profile" };
          if (row.deletedAt) await row.restore({ transaction });
          const survival = await UserSurvival.findOne({
            where: { userId },
            transaction,
          });
          if (!survival) return { ok: false, reason: "no_profile" };
          const currentDay = survival.inGameDay || 1;
          const deposit = row.economy_deposit || {};
          const amount = Number(deposit.amount) || 0;
          if (amount <= 0) return { ok: false, reason: "no_deposit" };
          const unlockDay = Number(deposit.unlockDay || 0);
          if (currentDay < unlockDay)
            return {
              ok: false,
              reason: "locked",
              daysLeft: unlockDay - currentDay,
            };
          const interest = Math.floor(
            amount * (Number(deposit.interestRate) || 0),
          );
          const payout = amount + interest;
          row.set("economy_deposit", {});
          row.set("economy_bank", (Number(row.economy_bank) || 0) + payout);
          row.changed("economy_deposit", true);
          await row.save({
            fields: ["economy_deposit", "economy_bank"],
            transaction,
          });
          return {
            ok: true,
            amount,
            interest,
            payout,
            termName: deposit.termName || "Deposito",
          };
        },
      );
      if (result.ok) {
        try {
          await redisManager.deleteCache(`user:profile:${userId}`);
        } catch (cacheError) {
          logger.warn(
            `[CacheManager] Gagal menghapus cache setelah pencairan deposito: ${cacheError.message}`,
          );
        }
      }
      return result;
    } catch (error) {
      logger.error(
        `[CacheManager] Gagal mencairkan deposito untuk ${userId}:`,
        error.message,
      );
      return { ok: false, reason: "write_failed" };
    }
  }

  /** Beli atau jual satu posisi investasi bersama perubahan saldo bank. */
  async tradeBankInvestment(rawUserId, assetKey, amount, buying) {
    const userId = cleanUserId(rawUserId);
    const { assetOf, MIN_INVEST_COIN } = require("../survival/data/bankConfig");
    const asset = typeof assetKey === "string" ? assetOf(assetKey) : null;
    if (
      !userId ||
      !asset ||
      typeof buying !== "boolean" ||
      (buying && (!Number.isSafeInteger(amount) || amount < MIN_INVEST_COIN))
    )
      return { ok: false, reason: "invalid_amount" };
    try {
      await this.flushUser(userId);
      const isSqlite = sequelize.getDialect() === "sqlite";
      const result = await sequelize.transaction(
        isSqlite ? { type: Transaction.TYPES.IMMEDIATE } : {},
        async (transaction) => {
          const row = await UserProfile.findOne({
            where: { userId },
            paranoid: false,
            transaction,
            ...(isSqlite ? {} : { lock: true }),
          });
          if (!row || row.deletedAt) return { ok: false, reason: "no_profile" };
          const survival = await UserSurvival.findOne({
            where: { userId },
            transaction,
          });
          if (!survival) return { ok: false, reason: "no_profile" };
          const day = Number(survival.inGameDay) || 1;
          const bank = Number(row.economy_bank ?? 0);
          if (
            !Number.isSafeInteger(day) ||
            day < 1 ||
            !Number.isSafeInteger(bank) ||
            bank < 0 ||
            bank > 2147483647
          )
            throw new Error("Saldo atau hari investasi tidak valid");
          const current = row.economy_investments;
          if (
            current != null &&
            (typeof current !== "object" || Array.isArray(current))
          )
            throw new Error("Portofolio tidak valid");
          const investments = { ...(current || {}) };
          const position = investments[assetKey];
          const legacy =
            typeof position === "number" || typeof position === "string";
          if (
            position != null &&
            !legacy &&
            (typeof position !== "object" ||
              Array.isArray(position) ||
              !Object.hasOwn(position, "principal"))
          )
            throw new Error("Posisi investasi tidak valid");
          const principal = Number(
            legacy ? position : (position?.principal ?? 0),
          );
          if (!Number.isSafeInteger(principal) || principal < 0)
            throw new Error("Posisi investasi tidak valid");
          if (buying) {
            if (principal > 0) return { ok: false, reason: "already_active" };
            if (bank < amount)
              return {
                ok: false,
                reason: "insufficient",
                shortage: Math.max(1, amount - bank),
              };
            investments[assetKey] = { principal: amount, buyDay: day };
            row.set("economy_bank", bank - amount);
          } else {
            if (principal <= 0) return { ok: false, reason: "no_asset" };
            const buyDay =
              Number(
                legacy ? investments[`${assetKey}BuyDay`] : position.buyDay,
              ) || 1;
            if (
              !Number.isSafeInteger(principal) ||
              !Number.isSafeInteger(buyDay) ||
              buyDay < 1
            )
              throw new Error("Posisi investasi tidak valid");
            const elapsed = Math.max(0, day - buyDay);
            const value = Math.max(0, asset.calcValue(principal, elapsed));
            if (!Number.isSafeInteger(value) || value + bank > 2147483647)
              throw new Error("Hasil investasi di luar rentang saldo");
            delete investments[assetKey];
            if (legacy) delete investments[`${assetKey}BuyDay`];
            row.set("economy_bank", bank + value);
            row.set("economy_investments", investments);
            row.changed("economy_investments", true);
            await row.save({
              fields: ["economy_investments", "economy_bank"],
              transaction,
            });
            const profit = value - principal;
            return {
              ok: true,
              asset,
              principal,
              elapsed,
              value,
              profit,
              roi: (profit / principal) * 100,
            };
          }
          row.set("economy_investments", investments);
          row.changed("economy_investments", true);
          await row.save({
            fields: ["economy_investments", "economy_bank"],
            transaction,
          });
          return { ok: true, asset, amount };
        },
      );
      if (result.ok) {
        try {
          await redisManager.deleteCache(`user:profile:${userId}`);
        } catch (error) {
          logger.warn(
            `[CacheManager] Gagal menghapus cache setelah investasi: ${error.message}`,
          );
        }
      }
      return result;
    } catch (error) {
      logger.error(
        `[CacheManager] Gagal memproses investasi untuk ${userId}:`,
        error.message,
      );
      return { ok: false, reason: "write_failed" };
    }
  }

  /** Mengubah kolom JSON UserSurvival: rpg_state dan shop_purchases. */
  async mutateUserSurvivalJson(userId, field, mutator) {
    return this._mutateJson(userId, field, mutator, {
      Model: UserSurvival,
      cacheKey: `user:survival:${userId}`,
      label: "UserSurvival",
    });
  }

  // ==========================================
  // 👤 USER PROFILE CACHE
  // ==========================================

  /**
   * Mengambil UserProfile dari Cache. Jika tidak ada, fetch dari DB dan set ke Cache.
   *
   * PENTING: hasilnya adalah objek JSON biasa, BUKAN instance Sequelize.
   * Objek ini tidak punya .save() maupun .changed(). Semua penulisan harus lewat
   * updateUserProfile(), incrementUserProfile(), debitUserProfile(), atau
   * mutateUserProfileJson() untuk kolom JSON.
   *
   * @param {string} userId - ID Discord User
   * @returns {Promise<Object>} Data profil pengguna (JSON)
   */
  // === SECTION: READ OPERATIONS (USER PROFILE) ===
  async getUserProfile(rawUserId) {
    const userId = cleanUserId(rawUserId);
    if (!userId) return null;
    const cacheKey = `user:profile:${userId}`;

    try {
      // 1. Coba ambil dari Redis dengan timeout protection
      try {
        const cachedProfile = await Promise.race([
          redisManager.getCache(cacheKey),
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error("Redis timeout")), 100),
          ),
        ]);
        if (cachedProfile) return cachedProfile;
      } catch (redisError) {
        // Redis timeout or error, continue to DB
      }

      const dbProfile = await measureQuery("getUserProfile", () =>
        findOrInitializeUser(UserProfile, userId),
      );
      if (dbProfile) {
        if (dbProfile.deletedAt) {
          await dbProfile.restore();
        }
        const profileData = dbProfile.toJSON();
        // Set cache dengan fire-and-forget untuk tidak blocking response
        redisManager
          .setCache(cacheKey, profileData, PROFILE_TTL)
          .catch(() => {});
        return profileData;
      }

      return null;
    } catch (error) {
      const errMsg =
        error?.errors && Array.isArray(error.errors)
          ? error.errors.map((e) => `${e.path}: ${e.message}`).join(", ")
          : error?.message || error;
      logger.error(`[CacheManager] Error getUserProfile (${userId}):`, errMsg);
      // Fallback: Jika redis down, tembak DB langsung dengan timeout
      try {
        const dbProfile = await Promise.race([
          measureQuery("getUserProfile", () =>
            findOrInitializeUser(UserProfile, userId),
          ),
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error("DB timeout")), 5000),
          ),
        ]);
        if (dbProfile && dbProfile.deletedAt) {
          await dbProfile.restore();
        }
        return dbProfile ? dbProfile.toJSON() : null;
      } catch (dbError) {
        logger.error(
          `[CacheManager] DB fallback failed for ${userId}:`,
          dbError.message,
        );
        return null;
      }
    }
  }

  /**
   * Menyimpan nilai ABSOLUT pada UserProfile.
   * Untuk nilai akumulatif (koin, XP), pakai incrementUserProfile().
   * Untuk pengurangan saldo, pakai debitUserProfile().
   * Untuk kolom JSON, pakai mutateUserProfileJson().
   *
   * @param {string} userId - ID Discord User
   * @param {Object|string} fieldOrData - Key/Value pasang untuk diupdate atau nama kolom
   * @param {any} [maybeValue] - Nilai jika parameter kedua adalah nama kolom
   * @param {Object} [options] - Opsi tambahan. { allowAbsoluteSaldo: true }
   *   hanya untuk jalur reset/admin-set yang disengaja; patch berisi saldo
   *   absolut ditolak seluruhnya tanpa enqueue.
   * @returns {Promise<boolean>} Status keberhasilan cache
   */
  // === SECTION: WRITE OPERATIONS (UPDATE) ===
  async updateUserProfile(rawUserId, fieldOrData, maybeValue, optionsArg) {
    const userId = cleanUserId(rawUserId);
    if (!userId || fieldOrData === undefined || fieldOrData === null)
      return false;
    let updateData = fieldOrData;
    if (typeof fieldOrData === "string") {
      updateData = { [fieldOrData]: maybeValue };
    }
    if (!updateData || typeof updateData !== "object") return false;
    const cacheKey = `user:profile:${userId}`;

    const canonicalSet = {};
    const resolvedCachePatch = {};
    for (const [k, v] of Object.entries(updateData)) {
      const canonical = resolveCanonicalColumn(k);
      canonicalSet[canonical] = v;
      resolvedCachePatch[canonical] = v;
      if (canonical !== k) {
        resolvedCachePatch[k] = v;
      }
    }

    if (!resolveAbsoluteSaldoOption(fieldOrData, maybeValue, optionsArg)) {
      const rejected = Object.keys(canonicalSet).filter((field) =>
        PROFILE_ABSOLUTE_SALDO_FIELDS.has(field),
      );
      if (rejected.length > 0) {
        logger.error(
          `[CacheManager] updateUserProfile menolak penulisan absolut saldo (${rejected.join(", ")}) untuk ${userId}; gunakan incrementUserProfile/debitUserProfile.`,
        );
        return false;
      }
    }

    try {
      let profile = await this.getUserProfile(userId);

      if (!profile) {
        try {
          const [newDbProfile] = await UserProfile.findOrCreate({
            where: { userId },
            defaults: canonicalSet,
            paranoid: false,
          });
          if (newDbProfile && newDbProfile.deletedAt) {
            await newDbProfile.restore();
          }
          profile = newDbProfile.toJSON();
        } catch (e) {
          return false;
        }
      }

      Object.assign(profile, resolvedCachePatch);
      await redisManager.setCache(cacheKey, profile, PROFILE_TTL);
      this._enqueue(this.writeQueue, userId, { set: canonicalSet });

      return true;
    } catch (error) {
      logger.error("[CacheManager] Error updateUserProfile:", error.message);
      // Patch yang gagal tidak di-enqueue ulang; antrean hanya menerima
      // patch yang lolos validasi penuh di atas.
      return false;
    }
  }

  /**
   * Menambah/mengurangi kolom numerik UserProfile secara atomik di level SQL.
   * Gunakan ini untuk economy_wallet, economy_bank, leveling_xp, dan sejenisnya.
   *
   * @param {string} userId
   * @param {Object<string, number>|string} fieldOrDeltas - Contoh: { economy_wallet: 250, leveling_xp: 15 } atau 'economy_wallet'
   * @param {number} [maybeAmount] - Nilai penambahan jika parameter kedua adalah nama kolom
   */
  // === SECTION: ATOMIC INCREMENT OPERATIONS ===
  async incrementUserProfile(userId, fieldOrDeltas, maybeAmount) {
    let deltas = fieldOrDeltas;
    if (typeof fieldOrDeltas === "string") {
      deltas = { [fieldOrDeltas]: maybeAmount };
    }
    return this._increment(userId, deltas, {
      cacheKey: `user:profile:${userId}`,
      ttl: PROFILE_TTL,
      loader: () => this.getUserProfile(userId),
      queue: this.writeQueue,
    });
  }

  /**
   * Mereset profil pemain untuk proses Rebirth secara atomik dan membersihkan cache.
   * Menghapus antrean penulisan tertunda dan mereset saldo, inventori, dan peralatan.
   *
   * @param {string} userId - ID Discord User
   * @param {Object} [resetOverrides={}] - Field tambahan yang ingin direset
   * @returns {Promise<boolean>}
   */
  async resetProfileForRebirth(userId, resetOverrides = {}) {
    if (!userId) return false;
    if (this._hasUncertainWrite(cleanUserId(userId))) return false;
    const cacheKey = `user:profile:${userId}`;

    const resetData = {
      economy_wallet: 0,
      economy_bank: 0,
      inventory: [],
      tool_pickaxeLevel: 1,
      tool_pickaxeDurability: 100,
      tool_axeLevel: 1,
      tool_axeDurability: 100,
      tool_fishingRodLevel: 1,
      tool_fishingRodDurability: 100,
      weapon_level: 1,
      dungeon_floor: 1,
      ...resetOverrides,
    };

    try {
      await this.flushUser(userId);
      const targetModel = UserProfile;
      await targetModel.update(resetData, { where: { userId } });
      await redisManager.deleteCache(cacheKey);
      return true;
    } catch (error) {
      logger.error(
        "[CacheManager] Error resetProfileForRebirth:",
        error.message,
      );
      return false;
    }
  }

  /**
   * Mereset data survival pemain untuk proses Rebirth secara atomik dan membersihkan cache.
   * Menghapus antrean penulisan tertunda dan mereset status hidup, lokasi, dan progres survival.
   *
   * @param {string} rawUserId - ID Discord User
   * @param {Object} [carriedState={}] - rpg_state yang dipertahankan
   * @param {Object} [resetOverrides={}] - Field tambahan yang ingin direset
   * @returns {Promise<boolean>}
   */
  async resetSurvivalForRebirth(
    rawUserId,
    carriedState = {},
    resetOverrides = {},
  ) {
    const userId = cleanUserId(rawUserId);
    if (!userId) return false;
    if (this._hasUncertainWrite(userId)) return false;
    const cacheKey = `user:survival:${userId}`;

    const resetData = {
      hunger: 100,
      thirst: 100,
      stamina: 100,
      hp: 100,
      strength: 1,
      agility: 1,
      intelligence: 1,
      luck: 1,
      survival_xp: 0,
      survival_level: 1,
      sukamajuCoins: 0,
      starFragments: 0,
      propertyId: "jalanan",
      currentLocation: "desa",
      vehicle: null,
      inGameDay: 1,
      inGameHour: 6,
      shop_purchases: {},
      shop_last_reset_day: 1,
      rpg_state: carriedState,
      ...resetOverrides,
    };

    try {
      await this.flushUser(userId);
      await UserSurvival.update(resetData, { where: { userId } });
      await redisManager.deleteCache(cacheKey);
      return true;
    } catch (error) {
      logger.error(
        "[CacheManager] Error resetSurvivalForRebirth:",
        error.message,
      );
      return false;
    }
  }

  // ==========================================
  // 🏠 GUILD SETTINGS CACHE (Rule 1.9)
  // ==========================================

  /**
   * Mengambil GuildSettings dari Cache. Jika tidak ada, fetch dari DB dan set ke Cache.
   * Wajib digunakan di messageCreate dan interactionCreate, bukan GuildSettings.findOne() langsung.
   * @param {string} guildId - ID Discord Guild
   * @returns {Promise<Object|null>} Settings JSON atau null jika guild belum terdaftar
   */
  // === SECTION: GUILD SETTINGS OPERATIONS ===
  async getGuildSettings(guildId) {
    if (!guildId) return null;
    const cacheKey = `guild:settings:${guildId}`;

    try {
      const cached = await redisManager.getCache(cacheKey);
      if (cached) return cached;

      const [db] = await GuildSettings.findOrCreate({
        where: { guildId },
        paranoid: false,
      });
      if (db) {
        if (db.deletedAt) {
          await db.restore();
        }
        const settingsData = db.toJSON();
        await redisManager.setCache(cacheKey, settingsData, GUILD_TTL);
        return settingsData;
      }

      return null;
    } catch (error) {
      logger.error("[CacheManager] Error getGuildSettings:", error.message);
      try {
        const [db] = await GuildSettings.findOrCreate({
          where: { guildId },
          paranoid: false,
        });
        if (db && db.deletedAt) {
          await db.restore();
        }
        return db ? db.toJSON() : null;
      } catch (dbError) {
        return null;
      }
    }
  }

  /**
   * Menghapus cache GuildSettings untuk guild tertentu.
   *
   * Sejak hook invalidasi dipasang di model GuildSettings, fungsi ini tidak perlu
   * lagi dipanggil manual setelah setiap penulisan. Dipertahankan untuk pemanggil
   * lama dan untuk kasus khusus.
   *
   * @param {string} guildId - ID Discord Guild
   */
  async invalidateGuildSettings(guildId) {
    if (!guildId) return;
    const cacheKey = `guild:settings:${guildId}`;
    try {
      await redisManager.deleteCache(cacheKey);
    } catch (error) {
      logger.error(
        "[CacheManager] Error invalidateGuildSettings:",
        error.message,
      );
    }
  }

  /**
   * Menghapus cache UserProfile untuk user tertentu.
   * @param {string} userId - ID Discord User
   */
  async invalidateUserProfile(userId) {
    if (!userId) return;
    const cacheKey = `user:profile:${userId}`;
    try {
      await redisManager.deleteCache(cacheKey);
    } catch (error) {
      logger.error(
        "[CacheManager] Error invalidateUserProfile:",
        error.message,
      );
    }
  }

  async invalidateUser(userId) {
    return this.invalidateUserProfile(userId);
  }

  // ==========================================
  // ⚔️ USER SURVIVAL CACHE
  // ==========================================

  /**
   * Mengambil UserSurvival dari Cache / DB.
   *
   * Sama seperti getUserProfile, hasilnya objek JSON biasa tanpa .save().
   *
   * @param {string} userId - ID Discord User
   * @returns {Promise<Object>} Data survival pengguna (JSON)
   */
  // === SECTION: READ OPERATIONS (USER SURVIVAL) ===
  async getUserSurvival(rawUserId) {
    const userId = cleanUserId(rawUserId);
    if (!userId) return null;
    const cacheKey = `user:survival:${userId}`;

    try {
      const cached = await redisManager.getCache(cacheKey);
      if (cached) return cached;

      const db = await measureQuery("getUserSurvival", () =>
        findOrInitializeUser(UserSurvival, userId),
      );
      if (db) {
        if (db.deletedAt) {
          await db.restore();
        }
        const data = db.toJSON();
        await redisManager.setCache(cacheKey, data, SURVIVAL_TTL);
        return data;
      }
      return null;
    } catch (error) {
      const errMsg =
        error?.errors && Array.isArray(error.errors)
          ? error.errors.map((e) => `${e.path}: ${e.message}`).join(", ")
          : error?.message || error;
      logger.error(`[CacheManager] Error getUserSurvival (${userId}):`, errMsg);
      try {
        const db = await measureQuery("getUserSurvival", () =>
          findOrInitializeUser(UserSurvival, userId),
        );
        if (db && db.deletedAt) {
          await db.restore();
        }
        return db ? db.toJSON() : null;
      } catch {
        return null;
      }
    }
  }

  /**
   * Menyimpan nilai ABSOLUT pada UserSurvival.
   * Untuk kolom JSON (rpg_state, shop_purchases), pakai mutateUserSurvivalJson().
   *
   * @param {string} userId - ID Discord User
   * @param {Object|string} fieldOrData - Data yang diupdate atau nama kolom
   * @param {any} [maybeValue] - Nilai jika parameter kedua adalah nama kolom,
   *   atau objek opsi { allowAbsoluteSaldo: true } pada bentuk patch objek
   * @param {Object} [options] - Opsi untuk bentuk string:
   *   { allowAbsoluteSaldo: true } hanya untuk jalur reset/admin-set yang
   *   disengaja; patch berisi saldo absolut ditolak seluruhnya tanpa enqueue
   */
  async updateUserSurvival(rawUserId, fieldOrData, maybeValue, optionsArg) {
    const userId = cleanUserId(rawUserId);
    if (!userId || fieldOrData === undefined || fieldOrData === null)
      return false;
    let updateData = fieldOrData;
    if (typeof fieldOrData === "string") {
      updateData = { [fieldOrData]: maybeValue };
    }
    if (!updateData || typeof updateData !== "object") return false;
    const cacheKey = `user:survival:${userId}`;

    const canonicalSet = {};
    const resolvedCachePatch = {};
    for (const [k, v] of Object.entries(updateData)) {
      const canonical = resolveCanonicalColumn(k);
      canonicalSet[canonical] = v;
      resolvedCachePatch[canonical] = v;
      if (canonical !== k) {
        resolvedCachePatch[k] = v;
      }
    }

    if (!resolveAbsoluteSaldoOption(fieldOrData, maybeValue, optionsArg)) {
      const rejected = Object.keys(canonicalSet).filter((field) =>
        SURVIVAL_ABSOLUTE_SALDO_FIELDS.has(field),
      );
      if (rejected.length > 0) {
        logger.error(
          `[CacheManager] updateUserSurvival menolak penulisan absolut saldo (${rejected.join(", ")}) untuk ${userId}; gunakan incrementUserSurvival/debitUserSurvival.`,
        );
        return false;
      }
    }

    try {
      const survival = await this.getUserSurvival(userId);
      if (!survival) return false;

      const isSilent = resolveSilentOption(fieldOrData, maybeValue, optionsArg);
      Object.assign(survival, resolvedCachePatch);
      await redisManager.setCache(cacheKey, survival, SURVIVAL_TTL);
      this._enqueue(this.survivalQueue, userId, {
        set: canonicalSet,
        silent: isSilent,
      });

      return true;
    } catch (error) {
      logger.error("[CacheManager] Error updateUserSurvival:", error.message);
      // Patch yang gagal tidak di-enqueue ulang; antrean hanya menerima
      // patch yang lolos validasi penuh di atas.
      return false;
    }
  }

  /**
   * Menambah/mengurangi kolom numerik UserSurvival secara atomik.
   * Gunakan untuk starFragments, coupons, hp, hunger, thirst, stamina, survival_xp.
   *
   * @param {string} userId
   * @param {Object<string, number>|string} fieldOrDeltas - Contoh: { starFragments: 120, hunger: -5 } atau 'starFragments'
   * @param {number} [maybeAmount] - Nilai penambahan jika parameter kedua adalah nama kolom
   */
  async incrementUserSurvival(userId, fieldOrDeltas, maybeAmount, optionsArg) {
    let deltas = fieldOrDeltas;
    let options = optionsArg;
    if (typeof fieldOrDeltas === "string") {
      deltas = { [fieldOrDeltas]: maybeAmount };
    } else if (maybeAmount && typeof maybeAmount === "object" && !optionsArg) {
      options = maybeAmount;
    }
    const silent = Boolean(options?.silent);
    const res = await this._increment(userId, deltas, {
      cacheKey: `user:survival:${userId}`,
      ttl: SURVIVAL_TTL,
      loader: () => this.getUserSurvival(userId),
      queue: this.survivalQueue,
      silent,
    });

    if (deltas && (deltas.level || deltas.xp || deltas.starFragments)) {
      this.broadcastSurvivalLeaderboard({ userId, ...deltas }).catch(() => {});
    }

    return res;
  }

  /**
   * Publikasikan mutasi leaderboard survival ke Redis Pub/Sub channel 'leaderboard:live'
   * @param {object} data
   */
  async broadcastSurvivalLeaderboard(data) {
    const redisManager = require("./redisManager");
    if (redisManager && redisManager.isReady) {
      await redisManager
        .publish("leaderboard:live", {
          type: "SURVIVAL_LEADERBOARD_UPDATE",
          payload: data,
          timestamp: Date.now(),
        })
        .catch(() => {});
    }
  }

  /**
   * Eksekusi fungsi bisnis dengan perlindungan Distributed Mutex Lock (Redis NX EX).
   * @param {string} lockKey
   * @param {number} [ttlMs=5000]
   * @param {Function} workFn
   * @param {object} [options]
   */
  // === SECTION: DISTRIBUTED LOCKING ===
  async withLock(lockKey, ttlMs = 5000, workFn, options) {
    const { withDistributedLock } = require("../utils/redisLockHelper");
    return withDistributedLock(lockKey, ttlMs, workFn, options);
  }

  /**
   * Eksekusi fungsi bisnis dengan perlindungan Multi-Key Distributed Mutex Lock (Anti-Deadlock).
   * @param {string[]} lockKeys
   * @param {number} [ttlMs=5000]
   * @param {Function} workFn
   */
  async withMultiLock(lockKeys, ttlMs = 5000, workFn) {
    const { withMultiLock } = require("../utils/redisLockHelper");
    return withMultiLock(lockKeys, workFn, ttlMs);
  }

  /**
   * Alias untuk incrementUserProfile.
   */
  async creditUserProfile(userId, fieldOrDeltas, maybeAmount) {
    return this.incrementUserProfile(userId, fieldOrDeltas, maybeAmount);
  }

  /**
   * Alias untuk incrementUserProfile.
   */
  async incrementProfile(userId, fieldOrDeltas, maybeAmount) {
    return this.incrementUserProfile(userId, fieldOrDeltas, maybeAmount);
  }

  /**
   * Alias untuk incrementUserSurvival.
   */
  async incrementSurvival(userId, fieldOrDeltas, maybeAmount) {
    return this.incrementUserSurvival(userId, fieldOrDeltas, maybeAmount);
  }

  /**
   * Alias untuk updateUserProfile.
   */
  async updateProfile(userId, fieldOrData, maybeValue, optionsArg) {
    return this.updateUserProfile(userId, fieldOrData, maybeValue, optionsArg);
  }

  /**
   * Alias untuk mutateUserProfileJson.
   */
  async mutateProfileJson(userId, field, mutator) {
    return this.mutateUserProfileJson(userId, field, mutator);
  }

  /**
   * Invalidate UserProfile cache (L1 write-behind flush + Redis purge).
   * @param {string} userId
   */
  // === SECTION: CACHE INVALIDATION ===
  async invalidateUserProfile(rawUserId) {
    const userId = cleanUserId(rawUserId);
    if (!userId) return;
    await this.flushUser(userId).catch(() => {});
    await redisManager.deleteCache(`user:profile:${userId}`).catch(() => {});
  }

  /**
   * Invalidate UserSurvival cache (L1 write-behind flush + Redis purge).
   * @param {string} userId
   */
  async invalidateUserSurvival(rawUserId) {
    const userId = cleanUserId(rawUserId);
    if (!userId) return;
    await this.flushUser(userId).catch(() => {});
    await redisManager.deleteCache(`user:survival:${userId}`).catch(() => {});
  }

  /**
   * Invalidate Canvas visual cache buffer.
   * @param {string} userId
   */
  async smartInvalidateUserCanvas(userId) {
    if (!userId) return;
    try {
      const canvasRuntime = require("../canvas/canvasRuntime");
      if (typeof canvasRuntime.smartInvalidateUserCanvas === "function") {
        await canvasRuntime.smartInvalidateUserCanvas(userId);
      }
    } catch (err) {
      logger.warn(
        "[cacheManager:smartInvalidateUserCanvas] Render visual canvas atau pemuatan aset gagal: " +
          (err?.message || err),
      );
    }
  }

  /**
   * Tambah item ke inventaris secara atomik via inventoryHelper.
   * @param {string} userId
   * @param {Array<object>|object} itemsToAdd
   */
  async addItemsAtomic(userId, itemsToAdd) {
    const { addItemsAtomic } = require("../survival/engines/inventoryHelper");
    return addItemsAtomic(userId, itemsToAdd);
  }

  /**
   * Hapus cache Redis berdasarkan key secara langsung.
   * @param {string} key
   */
  async del(key) {
    return redisManager.deleteCache(key);
  }
}

const cacheManagerInstance = new CacheManager();
// Diekspor hanya untuk pengujian unit karantina cloneJson.
cacheManagerInstance.cloneJson = cloneJson;
module.exports = cacheManagerInstance;
