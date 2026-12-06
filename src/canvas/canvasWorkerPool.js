"use strict";

const { Worker } = require("node:worker_threads");
const path = require("path");
const { logger } = require("../managers/logger");
const { SystemError, ValidationError } = require("../errors/DomainError");

class CanvasWorkerPool {
  constructor(size = 2) {
    this.size = Math.max(1, size);
    this.workers = [];
    this.freeWorkers = [];
    this.pendingTasks = new Map(); // id -> { resolve, reject, timer, cleanupUser, worker, scriptPath, index }
    this.taskQueue = [];
    this.taskIdCounter = 0;
    this.isInitialized = false;
    this.maxQueueLength = 25;
    this.userTaskCounts = new Map(); // userId -> number
    this.maxUserTasks = 2;
    this.workerTaskCounts = new Map(); // worker -> count
    this.maxWorkerTasks = 500;
    this.isShuttingDown = false;
    this._workerMeta = new Map(); // worker -> { scriptPath, index }
    this._consecutiveCrashes = 0;
    this._lastCrashAt = 0;
    this._respawnTimers = new Set();
  }

  init() {
    if (this.isInitialized || this.isShuttingDown) return;
    this.isInitialized = true;
    const workerScript = path.join(__dirname, "canvasWorker.js");

    for (let i = 0; i < this.size; i++) {
      this._createWorker(workerScript, i);
    }
  }

  _createWorker(scriptPath, index) {
    try {
      const worker = new Worker(scriptPath);
      this._workerMeta.set(worker, { scriptPath, index });

      worker.on("message", ({ id, success, result, error }) => {
        const pending = this.pendingTasks.get(id);
        if (!pending) return;
        clearTimeout(pending.timer);
        if (typeof pending.cleanupUser === "function") {
          pending.cleanupUser();
        }
        this.pendingTasks.delete(id);
        pending.worker = null;
        if (success) {
          const finalResult =
            result instanceof Uint8Array && !Buffer.isBuffer(result)
              ? Buffer.from(result.buffer, result.byteOffset, result.byteLength)
              : result;
          pending.resolve(finalResult);
        } else {
          pending.reject(new SystemError(error || "Worker error"));
        }
        const count = (this.workerTaskCounts.get(worker) || 0) + 1;
        this.workerTaskCounts.set(worker, count);
        if (count >= this.maxWorkerTasks) {
          logger.info(
            `[CanvasWorkerPool] Worker #${index} didaur ulang setelah ${count} tugas rendering untuk kestabilan memori.`,
          );
          this.workerTaskCounts.delete(worker);
          this._replaceWorker(worker, scriptPath, index);
          return;
        }
        this._returnWorker(worker);
      });

      worker.on("error", (err) => {
        if (this.isShuttingDown) return;
        logger.error(`[CanvasWorkerPool] Worker #${index} error:`, err);
        this._rejectPendingForWorker(
          worker,
          `[CanvasWorkerPool] Worker #${index} error: ${err?.message || err}`,
        );
        this._replaceWorker(worker, scriptPath, index, true);
      });

      worker.on("exit", (code) => {
        if (this.isShuttingDown) return;
        const tracked =
          this.workers.includes(worker) || this.freeWorkers.includes(worker);
        if (!tracked) return;
        this._rejectPendingForWorker(
          worker,
          `[CanvasWorkerPool] Worker #${index} exited with code ${code} while handling a task.`,
        );
        if (code !== 0) {
          logger.warn(
            `[CanvasWorkerPool] Worker #${index} exited with code ${code}`,
          );
          this._replaceWorker(worker, scriptPath, index, true);
        } else {
          this._replaceWorker(worker, scriptPath, index, false);
        }
      });

      this.workers.push(worker);
      this._returnWorker(worker);
    } catch (e) {
      logger.error(
        `[CanvasWorkerPool] Gagal menginisialisasi Worker #${index}:`,
        e,
      );
    }
  }

  _rejectPendingForWorker(worker, message) {
    const entries = [];
    for (const [id, pending] of this.pendingTasks) {
      if (pending.worker === worker) entries.push([id, pending]);
    }
    for (const [id, pending] of entries) {
      this.pendingTasks.delete(id);
      clearTimeout(pending.timer);
      if (typeof pending.cleanupUser === "function") {
        pending.cleanupUser();
      }
      pending.worker = null;
      pending.reject(new SystemError(message));
    }
  }

  _replaceWorker(oldWorker, scriptPath, index, isCrash = false) {
    if (this.isShuttingDown) return;
    const idx = this.workers.indexOf(oldWorker);
    const freeIdx = this.freeWorkers.indexOf(oldWorker);
    if (idx === -1 && freeIdx === -1) return;
    if (idx !== -1) this.workers.splice(idx, 1);
    if (freeIdx !== -1) this.freeWorkers.splice(freeIdx, 1);
    this.workerTaskCounts.delete(oldWorker);
    this._workerMeta.delete(oldWorker);

    try {
      oldWorker.terminate().catch(() => {});
    } catch (e) {
      logger.warn(
        "[canvasWorkerPool:_replaceWorker] Render visual canvas atau pemuatan aset gagal: " +
          (e?.message || e),
      );
    }

    if (!isCrash) {
      this._consecutiveCrashes = 0;
      this._createWorker(scriptPath, index);
      return;
    }

    const now = Date.now();
    if (now - this._lastCrashAt > 15_000) {
      this._consecutiveCrashes = 0;
    }
    this._lastCrashAt = now;
    this._consecutiveCrashes += 1;
    const delayMs = Math.min(
      5000,
      100 * Math.pow(2, Math.max(0, this._consecutiveCrashes - 1)),
    );
    const timer = setTimeout(() => {
      this._respawnTimers.delete(timer);
      if (!this.isShuttingDown) {
        this._createWorker(scriptPath, index);
      }
    }, delayMs);
    timer.unref?.();
    this._respawnTimers.add(timer);
  }

  _returnWorker(worker) {
    if (this.isShuttingDown) return;
    while (this.taskQueue.length > 0) {
      const next = this.taskQueue.shift();
      if (!this.pendingTasks.has(next.id)) continue;
      this._dispatch(worker, next.id, next.task, next.payload);
      return;
    }
    this.freeWorkers.push(worker);
  }

  _dispatch(worker, id, task, payload) {
    const pending = this.pendingTasks.get(id);
    if (pending) {
      const meta = this._workerMeta.get(worker);
      pending.worker = worker;
      pending.scriptPath =
        meta?.scriptPath || path.join(__dirname, "canvasWorker.js");
      pending.index = meta?.index ?? 0;
    }
    worker.postMessage({ id, task, payload });
  }

  /**
   * Jalankan render task di background worker thread
   * @param {string} task
   * @param {any} payload
   * @param {number} timeoutMs
   * @returns {Promise<any>}
   */
  async runTask(task, payload, timeoutMs = 30000) {
    if (this.isShuttingDown) {
      throw new SystemError(
        "[CanvasWorkerPool] Pool dimatikan (shutting down). Tugas baru ditolak.",
      );
    }
    if (!this.isInitialized) {
      this.init();
    }

    // 1. Bounded Queue Guard
    if (this.taskQueue.length >= this.maxQueueLength) {
      throw new SystemError(
        `[CanvasWorkerPool] Antrean render grafis penuh (${this.taskQueue.length}/${this.maxQueueLength}). Silakan coba beberapa saat lagi.`,
      );
    }

    // 2. Per-User Concurrency Guard
    const userId = payload?.userId || payload?.user?.id || null;
    if (userId) {
      const activeCount = this.userTaskCounts.get(userId) || 0;
      if (activeCount >= this.maxUserTasks) {
        throw new ValidationError(
          `[CanvasWorkerPool] Anda memiliki terlalu banyak tugas render yang sedang berjalan (maksimal ${this.maxUserTasks}). Tunggu hingga tugas sebelumnya selesai.`,
        );
      }
      this.userTaskCounts.set(userId, activeCount + 1);
    }

    const cleanupUser = () => {
      if (userId) {
        const count = this.userTaskCounts.get(userId) || 1;
        if (count <= 1) {
          this.userTaskCounts.delete(userId);
        } else {
          this.userTaskCounts.set(userId, count - 1);
        }
      }
    };

    const id = ++this.taskIdCounter;

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        const pending = this.pendingTasks.get(id);
        if (!pending) return;
        this.pendingTasks.delete(id);
        if (typeof pending.cleanupUser === "function") {
          pending.cleanupUser();
        }
        const queueIndex = this.taskQueue.findIndex((entry) => entry.id === id);
        if (queueIndex !== -1) {
          this.taskQueue.splice(queueIndex, 1);
        } else if (pending.worker) {
          const { worker, scriptPath, index } = pending;
          pending.worker = null;
          this._replaceWorker(worker, scriptPath, index);
        }
        reject(
          new SystemError(
            `[CanvasWorkerPool] Task ${task} timed out after ${timeoutMs}ms`,
          ),
        );
      }, timeoutMs);

      this.pendingTasks.set(id, {
        resolve,
        reject,
        timer,
        cleanupUser,
        worker: null,
        scriptPath: path.join(__dirname, "canvasWorker.js"),
        index: 0,
      });

      if (this.freeWorkers.length > 0) {
        const worker = this.freeWorkers.pop();
        this._dispatch(worker, id, task, payload);
      } else {
        this.taskQueue.push({ id, task, payload });
      }
    });
  }

  get isReady() {
    return this.isInitialized && this.workers.length > 0;
  }

  get workerCount() {
    return this.workers.length || this.size;
  }

  /**
   * Alias kompatibilitas tinggi untuk runTask
   * Menerima format:
   * - execute(task, payload, timeoutMs)
   * - execute({ task, payload, timeoutMs })
   */
  async execute(taskOrOptions, payload, timeoutMs = 30000) {
    if (typeof taskOrOptions === "object" && taskOrOptions !== null) {
      const task = taskOrOptions.task;
      const data = taskOrOptions.payload || taskOrOptions.data || {};
      const timeout = taskOrOptions.timeoutMs ?? timeoutMs;
      return this.runTask(task, data, timeout);
    }
    return this.runTask(taskOrOptions, payload, timeoutMs);
  }

  async shutdown() {
    this.isShuttingDown = true;
    this.isInitialized = false;
    const pendingEntries = [...this.pendingTasks.entries()];
    for (const [id, pending] of pendingEntries) {
      this.pendingTasks.delete(id);
      clearTimeout(pending.timer);
      if (typeof pending.cleanupUser === "function") {
        pending.cleanupUser();
      }
      pending.worker = null;
      pending.reject(
        new SystemError(
          "[CanvasWorkerPool] Pool dimatikan (shutting down). Tugas dibatalkan.",
        ),
      );
    }
    for (const timer of this._respawnTimers) {
      clearTimeout(timer);
    }
    this._respawnTimers.clear();
    this.pendingTasks.clear();
    this.taskQueue = [];
    this.userTaskCounts.clear();
    const workers = [...this.workers];
    this.workers = [];
    this.freeWorkers = [];
    this.workerTaskCounts.clear();
    this._workerMeta.clear();
    for (const worker of workers) {
      try {
        await worker.terminate();
      } catch (e) {
        logger.warn(
          "[canvasWorkerPool:shutdown] Render visual canvas atau pemuatan aset gagal: " +
            (e?.message || e),
        );
      }
    }
  }

  getStats() {
    const totalWorkers = this.workers.length || this.size;
    const freeWorkers = this.freeWorkers.length;
    const activeWorkers = Math.max(0, totalWorkers - freeWorkers);
    const queuedTasks = this.taskQueue.length;
    return {
      poolSize: this.size,
      totalWorkers,
      freeWorkers,
      activeWorkers,
      queuedTasks,
      queueLength: queuedTasks,
    };
  }
}

const canvasWorkerPool = new CanvasWorkerPool(2);

module.exports = canvasWorkerPool;
