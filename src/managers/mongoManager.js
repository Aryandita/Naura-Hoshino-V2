"use strict";

const mongoose = require("mongoose");
const env = require("../config/env");
const { logger } = require("./logger");

const DOH_ENDPOINTS = [
  "https://cloudflare-dns.com/dns-query",
  "https://dns.google/resolve",
];

/**
 * Menentukan apakah galat koneksi berasal dari kegagalan lookup DNS SRV/TXT.
 * @param {*} error
 * @returns {boolean}
 */
function isSrvDnsError(error) {
  if (!error) return false;
  const code = String(error.code || "").toUpperCase();
  const msg = String(error.message || "");
  if (/(querySrv|queryTxt)/i.test(msg)) return true;
  if (
    [
      "ETIMEOUT",
      "ECONNREFUSED",
      "ESERVFAIL",
      "ENOTFOUND",
      "EAI_AGAIN",
    ].includes(code) &&
    /_mongodb\._tcp|\bmongodb\.net\b|\bsrv\b/i.test(msg)
  ) {
    return true;
  }
  return false;
}

/**
 * Menyusun URI mongodb:// standar dari URI mongodb+srv:// dan hasil lookup SRV/TXT
 * tanpa menimpa parameter kueri yang sudah tertulis di URI asli.
 * @param {string} srvUri
 * @param {Array<{ name: string, port?: number }>} srvRecords
 * @param {string|string[]} [txtParams]
 * @returns {string}
 */
function buildStandardMongoUriFromRecords(srvUri, srvRecords, txtParams = "") {
  const parsed = new URL(srvUri);
  if (parsed.protocol !== "mongodb+srv:") {
    throw new Error("URI MongoDB harus memakai skema mongodb+srv.");
  }
  if (!Array.isArray(srvRecords) || srvRecords.length === 0) {
    throw new Error("Data SRV MongoDB tidak tersedia.");
  }

  const hosts = srvRecords
    .map((rec) => {
      const cleanHost = String(rec?.name || "")
        .trim()
        .replace(/\.$/, "");
      if (!cleanHost) return null;
      const port = Number(rec?.port) || 27017;
      return `${cleanHost}:${port}`;
    })
    .filter(Boolean);

  if (hosts.length === 0) {
    throw new Error("Host shard MongoDB SRV kosong.");
  }

  const params = new URLSearchParams();
  const rawTxtList = Array.isArray(txtParams) ? txtParams : [txtParams];
  for (const item of rawTxtList) {
    const cleaned = String(item || "")
      .replace(/"/g, "")
      .replace(/^[?&]+/, "")
      .trim();
    if (!cleaned) continue;
    const txtSearch = new URLSearchParams(cleaned);
    for (const [k, v] of txtSearch.entries()) {
      params.set(k, v);
    }
  }

  for (const [k, v] of parsed.searchParams.entries()) {
    params.set(k, v);
  }

  if (!params.has("tls") && !params.has("ssl")) {
    params.set("tls", "true");
  }

  const auth = parsed.username
    ? `${parsed.username}${parsed.password ? `:${parsed.password}` : ""}@`
    : "";
  const dbPath =
    parsed.pathname && parsed.pathname !== "/" ? parsed.pathname : "/";
  const query = params.toString();
  return `mongodb://${auth}${hosts.join(",")}${dbPath}${query ? `?${query}` : ""}`;
}

async function queryDohRecord(name, type, fetchImpl) {
  let lastError = null;
  for (const endpoint of DOH_ENDPOINTS) {
    try {
      const url = `${endpoint}?name=${encodeURIComponent(name)}&type=${encodeURIComponent(type)}`;
      const signal =
        typeof AbortSignal?.timeout === "function"
          ? AbortSignal.timeout(8000)
          : undefined;
      const resp = await fetchImpl(url, {
        headers: { accept: "application/dns-json" },
        signal,
      });
      if (!resp || !resp.ok) {
        throw new Error(`HTTP ${resp?.status || "unknown"}`);
      }
      const data = await resp.json();
      if (data && data.Status === 0 && Array.isArray(data.Answer)) {
        return data.Answer;
      }
    } catch (err) {
      lastError = err;
    }
  }
  if (lastError) {
    throw lastError;
  }
  return [];
}

/**
 * Resolusi URI mongodb+srv:// menjadi mongodb:// standar melalui DNS-over-HTTPS.
 * @param {string} srvUri
 * @param {Function} [fetchImpl]
 * @returns {Promise<string>}
 */
async function resolveMongoSrvViaDoh(srvUri, fetchImpl = globalThis.fetch) {
  if (typeof fetchImpl !== "function") {
    throw new Error("Fetch API tidak tersedia untuk resolusi DoH MongoDB.");
  }
  const parsed = new URL(srvUri);
  if (parsed.protocol !== "mongodb+srv:") {
    return srvUri;
  }
  const host = parsed.hostname;
  const srvAnswers = await queryDohRecord(
    `_mongodb._tcp.${host}`,
    "SRV",
    fetchImpl,
  );
  const srvRecords = srvAnswers
    .map((ans) => {
      const parts = String(ans?.data || "")
        .trim()
        .split(/\s+/);
      if (parts.length < 4) return null;
      const port = Number(parts[2]);
      const name = parts[3].replace(/\.$/, "");
      return name ? { name, port: Number.isFinite(port) ? port : 27017 } : null;
    })
    .filter(Boolean);

  let txtParams = [];
  try {
    const txtAnswers = await queryDohRecord(host, "TXT", fetchImpl);
    txtParams = txtAnswers.map((ans) => ans?.data || "").filter(Boolean);
  } catch {
    txtParams = [];
  }

  return buildStandardMongoUriFromRecords(srvUri, srvRecords, txtParams);
}

// Import model-model MongoDB
const TicketTranscript = require("../models/mongo/TicketTranscript");
const AiChatHistory = require("../models/mongo/AiChatHistory");
const CommandAuditLog = require("../models/mongo/CommandAuditLog");
const AiMemory = require("../models/mongo/AiMemory");
const UserRoom = require("../models/mongo/UserRoom");
const TimeCapsule = require("../models/mongo/TimeCapsule");
const UserAlias = require("../models/mongo/UserAlias");
const UserReport = require("../models/mongo/UserReport");
const DevAccessKey = require("../models/mongo/DevAccessKey");

class MongoManager {
  constructor() {
    this.models = {
      TicketTranscript,
      AiChatHistory,
      CommandAuditLog,
      AiMemory,
      UserRoom,
      TimeCapsule,
      UserAlias,
      UserReport,
      DevAccessKey,
    };
    this._isConnecting = false;
    this._setupListeners();
  }

  _setupListeners() {
    mongoose.connection.on("connected", () => {
      logger.success("[MongoDB] Terhubung ke MongoDB Atlas Cloud.");
    });

    mongoose.connection.on("error", (err) => {
      logger.error("[MongoDB] Error koneksi:", err.message);
    });

    mongoose.connection.on("disconnected", () => {
      logger.warn("[MongoDB] Koneksi terputus dari MongoDB Atlas.");
      this._scheduleReconnect();
    });

    mongoose.connection.on("reconnected", () => {
      logger.success("[MongoDB] Berhasil terhubung kembali ke MongoDB Atlas.");
    });
  }

  /** Status kesiapan koneksi MongoDB (1 = connected). */
  get isReady() {
    return mongoose.connection.readyState === 1;
  }

  /**
   * Cek apakah koneksi database MongoDB aktif.
   * @returns {boolean}
   */
  isConnected() {
    return this.isReady;
  }

  /**
   * Ambil instance native Db MongoDB dari Mongoose.
   * @returns {object|null}
   */
  getDb() {
    return mongoose.connection.db || null;
  }

  /**
   * Menghubungkan ke MongoDB Atlas menggunakan MONGODB_URI dari env.js
   * @returns {Promise<boolean>}
   */
  async connect() {
    const {
      isPrologueStagingMode,
    } = require("../config/prologueStagingIsolation");
    if (isPrologueStagingMode()) {
      logger.info(
        "[MongoDB] PROLOGUE_STAGING_MODE aktif. Koneksi MongoDB dinonaktifkan untuk isolasi staging.",
      );
      return false;
    }

    const uri = env.MONGODB_URI;
    if (!uri) {
      logger.warn(
        "[MongoDB] MONGODB_URI tidak dikonfigurasi di .env. Modul MongoDB dinonaktifkan.",
      );
      return false;
    }

    if (this.isReady || this._isConnecting) return true;

    const connectOpts = {
      serverSelectionTimeoutMS: 30000,
      socketTimeoutMS: 45000,
      maxPoolSize: 20,
      minPoolSize: 2,
      autoIndex: true,
    };

    try {
      this._isConnecting = true;
      try {
        await mongoose.connect(uri, connectOpts);
      } catch (primaryErr) {
        if (!isSrvDnsError(primaryErr) || !uri.startsWith("mongodb+srv://")) {
          throw primaryErr;
        }
        logger.warn(
          "[MongoDB] DNS SRV/TXT sistem gagal; mencoba resolusi cadangan via DoH...",
        );
        const resolvedUri = await resolveMongoSrvViaDoh(uri);
        await mongoose.connect(resolvedUri, connectOpts);
      }
      this._isConnecting = false;
      return true;
    } catch (error) {
      this._isConnecting = false;
      logger.error(
        "[MongoDB] Gagal terhubung ke MongoDB Atlas:",
        error.message,
      );
      this._scheduleReconnect();
      return false;
    }
  }

  /**
   * Jadwalkan percobaan koneksi ulang jika koneksi terputus atau gagal di awal.
   */
  _scheduleReconnect() {
    if (this._reconnectTimer || this.isReady || this._isConnecting) return;
    this._reconnectTimer = setTimeout(async () => {
      this._reconnectTimer = null;
      if (!this.isReady && !this._isConnecting && env.MONGODB_URI) {
        logger.info(
          "[MongoDB] Mencoba menyambungkan kembali ke MongoDB Atlas...",
        );
        await this.connect().catch(() => {});
      }
    }, 20000);
    if (this._reconnectTimer.unref) this._reconnectTimer.unref();
  }

  /**
   * Menutup koneksi MongoDB secara aman (Graceful Shutdown)
   */
  async disconnect() {
    if (this._reconnectTimer) {
      clearTimeout(this._reconnectTimer);
      this._reconnectTimer = null;
    }
    if (mongoose.connection.readyState !== 0) {
      try {
        await mongoose.disconnect();
        logger.info("[MongoDB] Koneksi MongoDB ditutup dengan aman.");
      } catch (error) {
        logger.error("[MongoDB] Gagal menutup koneksi MongoDB:", error.message);
      }
    }
  }

  /**
   * Status detail koneksi MongoDB
   */
  getStatus() {
    const states = ["disconnected", "connected", "connecting", "disconnecting"];
    return {
      state: states[mongoose.connection.readyState] || "unknown",
      readyState: mongoose.connection.readyState,
      host: mongoose.connection.host || null,
      name: mongoose.connection.name || null,
      models: Object.keys(this.models),
    };
  }

  // ==========================================
  // 🎫 1. TICKET & MODMAIL TRANSCRIPT APIS
  // ==========================================

  /**
   * Simpan arsip transkrip tiket
   * @param {Object} transcriptData
   */
  async saveTicketTranscript(transcriptData) {
    if (!this.isReady) return null;
    try {
      const { ticketId } = transcriptData;
      return await TicketTranscript.findOneAndUpdate(
        { ticketId },
        {
          ...transcriptData,
          totalMessages: transcriptData.messages?.length || 0,
        },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      );
    } catch (error) {
      logger.error("[MongoDB] Gagal menyimpan transkrip tiket:", error.message);
      return null;
    }
  }

  /**
   * Ambil data transkrip tiket berdasarkan ticketId
   * @param {string} ticketId
   */
  async getTicketTranscript(ticketId) {
    if (!this.isReady) return null;
    try {
      return await TicketTranscript.findOne({ ticketId }).lean();
    } catch (error) {
      logger.error("[MongoDB] Gagal membaca transkrip tiket:", error.message);
      return null;
    }
  }

  // ==========================================
  // 🤖 2. AI CONVERSATION HISTORY APIS
  // ==========================================

  /**
   * Simpan riwayat interaksi percakapan AI
   * @param {Object} aiData
   */
  async saveAiMessage(aiData) {
    if (!this.isReady) return null;
    try {
      return await AiChatHistory.create(aiData);
    } catch (error) {
      logger.error("[MongoDB] Gagal menyimpan histori AI:", error.message);
      return null;
    }
  }

  /**
   * Ambil histori percakapan AI untuk memori konteks
   * @param {string} userId
   * @param {string} channelId
   * @param {number} limit
   */
  async getAiHistory(userId, channelId, limit = 20) {
    if (!this.isReady) return [];
    try {
      const records = await AiChatHistory.find({ userId, channelId })
        .sort({ createdAt: -1 })
        .limit(limit)
        .lean();
      return records.reverse(); // Urutan kronologis lama -> baru
    } catch (error) {
      logger.error("[MongoDB] Gagal mengambil histori AI:", error.message);
      return [];
    }
  }

  /**
   * Hapus histori percakapan AI
   * @param {string} userId
   * @param {string} channelId
   */
  async clearAiHistory(userId, channelId) {
    if (!this.isReady) return false;
    try {
      await AiChatHistory.deleteMany({ userId, channelId });
      return true;
    } catch (error) {
      logger.error("[MongoDB] Gagal menghapus histori AI:", error.message);
      return false;
    }
  }

  // ==========================================
  // 📊 3. COMMAND AUDIT LOG APIS
  // ==========================================

  /**
   * Catat log audit pemakaian command
   * @param {Object} logData
   */
  async logCommand(logData) {
    if (!this.isReady) return null;
    try {
      return await CommandAuditLog.create(logData);
    } catch (error) {
      logger.error(
        "[MongoDB] Gagal mencatat command audit log:",
        error.message,
      );
      return null;
    }
  }

  /**
   * Ambil log audit command berdasarkan filter
   * @param {Object} filter
   * @param {number} limit
   */
  async getCommandAuditLogs(filter = {}, limit = 50) {
    if (!this.isReady) return [];
    try {
      return await CommandAuditLog.find(filter)
        .sort({ createdAt: -1 })
        .limit(limit)
        .lean();
    } catch (error) {
      logger.error(
        "[MongoDB] Gagal mengambil command audit logs:",
        error.message,
      );
      return [];
    }
  }

  // ==========================================
  // 🧠 4. AI PERSISTENT MEMORY APIS
  // ==========================================

  /**
   * Simpan atau perbarui memori AI jangka panjang untuk user
   * @param {string} userId
   * @param {Object} memoryData
   */
  async saveAiMemory(userId, memoryData) {
    if (!this.isReady || !userId) return null;
    try {
      return await AiMemory.findOneAndUpdate(
        { userId },
        {
          ...memoryData,
          userId,
          lastInteraction: new Date(),
        },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      );
    } catch (error) {
      logger.error("[MongoDB] Gagal menyimpan AiMemory:", error.message);
      return null;
    }
  }

  /**
   * Ambil data memori AI user
   * @param {string} userId
   */
  async getAiMemory(userId) {
    if (!this.isReady || !userId) return null;
    try {
      return await AiMemory.findOne({ userId }).lean();
    } catch (error) {
      logger.error("[MongoDB] Gagal mengambil AiMemory:", error.message);
      return null;
    }
  }
}

const mongoManager = new MongoManager();
mongoManager.isSrvDnsError = isSrvDnsError;
mongoManager.buildStandardMongoUriFromRecords =
  buildStandardMongoUriFromRecords;
mongoManager.resolveMongoSrvViaDoh = resolveMongoSrvViaDoh;

module.exports = mongoManager;
