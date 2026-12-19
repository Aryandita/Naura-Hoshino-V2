"use strict";

const express = require("express");
const env = require("../../../src/config/env");
const { getDbStatus } = require("../../../src/managers/dbManager");
const redisManager = require("../../../src/managers/redisManager");
const mongoManager = require("../../../src/managers/mongoManager");
const { getSystemMetrics } = require("../../utils/systemMetrics");
const {
  requireApiLogin,
  requireLiveGuildManager,
  requireOwner,
} = require("../../middleware/auth");
const { scanPluginDirectory } = require("./helpers");
const {
  buildRealUserIdSequelizeWhere,
} = require("../../utils/leaderboardUserFilter");
const pkg = require("../../../package.json");

let cachedOverviewSnapshot = null;
let lastOverviewSnapshotTime = 0;
let cachedStatsLiveSnapshot = null;
let lastStatsLiveSnapshotTime = 0;
const SNAPSHOT_CACHE_TTL_MS = 3000;

function register(router, client) {
  // Snapshot SSE dipakai bersama oleh semua koneksi pada instance dashboard ini.
  let streamSnapshot = null;
  let streamSnapshotAt = 0;
  let streamSnapshotPending = null;
  let streamClients = 0;
  async function getStreamSnapshot() {
    if (streamSnapshot && Date.now() - streamSnapshotAt < 4500)
      return streamSnapshot;
    if (streamSnapshotPending) return streamSnapshotPending;
    streamSnapshotPending = (async () => {
      const startTime = Date.now();
      const { sequelize } = require("../../../src/managers/dbManager");
      if (!sequelize) throw new Error("Database belum tersedia");
      await sequelize.authenticate();
      const latencyMs = Math.max(1, Date.now() - startTime);
      const guildsCount = client.guilds ? client.guilds.cache?.size || 0 : 0;
      const UserProfile = require("../../../src/models/UserProfile");
      const UserSurvival = require("../../../src/models/UserSurvival");
      const ServerTreasury = require("../../../src/models/ServerTreasury");
      const realUserWhere = buildRealUserIdSequelizeWhere(sequelize, "userId");
      const [registeredUsers, activeSurvivalPlayers, treasury, treasuryPoolNc] =
        await Promise.all([
          UserProfile.count({ where: realUserWhere }),
          UserSurvival.count({ where: realUserWhere }),
          ServerTreasury.findOne({ order: [["updatedAt", "DESC"]] }),
          UserProfile.sum("economy_bank", { where: realUserWhere }),
        ]);
      const treasuryPoolNsf = treasury
        ? Number(treasury.lotteryJackpot || 0) +
          Number(treasury.noviceAidPool || 0) +
          Number(treasury.wanderingMerchantPool || 0)
        : 0;
      const sysMetrics = getSystemMetrics();
      const realPing =
        client.ws && client.ws.ping > 0 ? client.ws.ping : latencyMs;
      const snapshot = JSON.stringify({
        timestamp: Date.now(),
        supabase: { status: "connected", connected: true, latencyMs },
        metrics: {
          cpuPercent: sysMetrics.cpuPercent,
          ramUsageMB: sysMetrics.ramUsageMB,
          eventLoopLag: sysMetrics.eventLoopLag,
          ping: realPing,
        },
        overview: {
          registeredUsers: registeredUsers || 0,
          activeGuilds: guildsCount || 0,
          activeSurvivalPlayers: activeSurvivalPlayers || 0,
          treasuryPoolNc: treasuryPoolNc || 0,
          treasuryPoolNsf: treasuryPoolNsf || 0,
        },
      });
      if (streamClients > 0) {
        streamSnapshot = snapshot;
        streamSnapshotAt = Date.now();
      }
      return snapshot;
    })();
    try {
      return await streamSnapshotPending;
    } finally {
      streamSnapshotPending = null;
    }
  }
  // --- 1. Health Telemetry Endpoint ---
  router.get("/health", async (req, res) => {
    try {
      const dbStatus = getDbStatus();
      const mongoStatus = mongoManager
        ? mongoManager.getStatus()
        : { state: "disabled", readyState: 0, models: [] };

      const redisInfo = redisManager
        ? redisManager.getStatus()
        : { connected: false, configured: false, mode: "in_memory_fallback" };
      const isRedisClusterReady = Boolean(redisManager && redisManager.isReady);

      let lavalinkNodes = 0;
      let lavalinkConnected = 0;

      if (client.poru && client.poru.nodes) {
        const nodesList = client.poru.nodes.values
          ? Array.from(client.poru.nodes.values())
          : Array.isArray(client.poru.nodes)
            ? client.poru.nodes
            : [];
        lavalinkNodes = nodesList.length;
        lavalinkConnected = nodesList.filter(
          (node) => node && node.isConnected,
        ).length;
      }

      const uptimeStr = client.uptime ? Math.floor(client.uptime / 1000) : 0;
      const sysMetrics = getSystemMetrics();
      const realPing =
        Number.isFinite(client.ws?.ping) && client.ws.ping >= 0
          ? client.ws.ping
          : null;

      res.json({
        status: "ok",
        bot: {
          online:
            typeof client.isReady === "function"
              ? Boolean(client.isReady())
              : null,
          uptimeSeconds: uptimeStr,
          memoryUsageMB: sysMetrics.ramUsageMB,
          heapUsedMB: sysMetrics.heapUsedMB,
          cpuPercent: sysMetrics.cpuPercent,
          eventLoopLag: sysMetrics.eventLoopLag,
          shards: {
            current: client.shard ? client.shard.ids[0] : 0,
            total: client.shard ? client.shard.count : 1,
          },
          guilds: client.guilds ? client.guilds.cache.size : 0,
          ping: realPing,
        },
        services: {
          database: dbStatus,
          mongodb: mongoStatus,
          redis: {
            connected: isRedisClusterReady,
            configured: redisInfo.configured,
            mode: redisInfo.mode,
            status: isRedisClusterReady ? "connected" : "in_memory",
            inMemoryFallback: true,
          },
          lavalink: {
            nodes: lavalinkNodes,
            connected: lavalinkConnected,
            status:
              lavalinkNodes === 0
                ? "standby"
                : lavalinkConnected > 0
                  ? "connected"
                  : "disconnected",
          },
        },
        timestamp: Date.now(),
      });
    } catch (e) {
      res.status(500).json({ status: "error", error: e.message });
    }
  });

  // --- 2. Supabase / Postgres Status ---
  router.get("/supabase/status", requireApiLogin, async (req, res) => {
    try {
      const startTime = Date.now();
      const { sequelize } = require("../../../src/managers/dbManager");
      if (!sequelize) throw new Error("Database belum tersedia");
      await sequelize.authenticate();
      const latencyMs = Math.max(1, Date.now() - startTime);
      res.json({
        success: true,
        supabase: {
          status: "connected",
          connected: true,
          latencyMs,
          timestamp: Date.now(),
        },
      });
    } catch (err) {
      res.status(500).json({
        success: false,
        error: err.message,
        supabase: {
          status: "degraded",
          connected: false,
          latencyMs: null,
          timestamp: Date.now(),
        },
      });
    }
  });

  // --- 3. SSE Live Telemetry Stream ---
  router.get("/realtime/stream", requireApiLogin, async (req, res) => {
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    });

    let closed = false;
    let sending = false;
    let streamInterval = null;
    streamClients++;
    req.on("close", () => {
      if (closed) return;
      closed = true;
      streamClients--;
      if (!streamClients) {
        streamSnapshot = null;
        streamSnapshotAt = 0;
      }
      if (streamInterval) clearInterval(streamInterval);
      res.end();
    });
    const sendSnapshot = async () => {
      if (closed || sending) return;
      sending = true;
      try {
        const snapshotPayload = await getStreamSnapshot();
        if (!closed) res.write(`event: snapshot\ndata: ${snapshotPayload}\n\n`);
      } catch (_) {
        if (!closed) res.write("event: unavailable\ndata: {}\n\n");
      } finally {
        sending = false;
      }
    };

    await sendSnapshot();
    if (!closed) streamInterval = setInterval(sendSnapshot, 5000);
  });

  // --- 4. Realtime Overview (3000ms TTL Snapshot) ---
  router.get("/realtime/overview", requireApiLogin, async (req, res) => {
    try {
      if (
        cachedOverviewSnapshot &&
        Date.now() - lastOverviewSnapshotTime < SNAPSHOT_CACHE_TTL_MS
      ) {
        return res.json(cachedOverviewSnapshot);
      }

      const startTime = Date.now();
      const { sequelize } = require("../../../src/managers/dbManager");
      let dbLatencyMs = null;
      let dbConnected = false;
      if (sequelize) {
        try {
          await sequelize.authenticate();
          dbLatencyMs = Math.max(1, Date.now() - startTime);
          dbConnected = true;
        } catch (_) {
          dbLatencyMs = null;
        }
      }

      const UserProfile = require("../../../src/models/UserProfile");
      const UserSurvival = require("../../../src/models/UserSurvival");
      const ServerTreasury = require("../../../src/models/ServerTreasury");
      const realUserWhere = buildRealUserIdSequelizeWhere(sequelize, "userId");

      let registeredUsers = 0;
      let userQueryOk = false;
      try {
        registeredUsers = await UserProfile.count({ where: realUserWhere });
        userQueryOk = true;
      } catch (_) {}
      if (!userQueryOk)
        return res
          .status(503)
          .json({ success: false, error: "Data pengguna belum tersedia." });

      let activeSurvivalPlayers = 0;
      let survivalQueryOk = false;
      try {
        activeSurvivalPlayers = await UserSurvival.count({
          where: realUserWhere,
        });
        survivalQueryOk = true;
      } catch (_) {}
      if (!survivalQueryOk)
        return res
          .status(503)
          .json({ success: false, error: "Data survival belum tersedia." });

      const activeGuilds = client.guilds?.cache?.size || 0;
      const uptimeSeconds = client.uptime
        ? Math.floor(client.uptime / 1000)
        : 0;

      let treasuryPoolNc = 0;
      let treasuryPoolNsf = 0;
      let treasuryQueryOk = false;
      try {
        const treasury = await ServerTreasury.findOne({
          order: [["updatedAt", "DESC"]],
        });
        if (treasury) {
          treasuryPoolNsf =
            Number(treasury.lotteryJackpot || 0) +
            Number(treasury.noviceAidPool || 0) +
            Number(treasury.wanderingMerchantPool || 0);
        }
        treasuryPoolNc = Number(
          (await UserProfile.sum("economy_bank", { where: realUserWhere })) ||
            0,
        );
        treasuryQueryOk = true;
      } catch (_) {}
      if (!treasuryQueryOk) {
        return res
          .status(503)
          .json({ success: false, error: "Data ekonomi belum tersedia." });
      }

      const sysMetrics = getSystemMetrics();
      const pluginStats = scanPluginDirectory();

      const payload = {
        success: true,
        data: {
          dbLatencyMs,
          registeredUsers,
          activeGuilds,
          uptimeSeconds,
          treasuryPoolNc,
          treasuryPoolNsf,
          activeSurvivalPlayers,
          metrics: {
            cpuPercent: sysMetrics.cpuPercent,
            ramUsageMB: sysMetrics.ramUsageMB,
            eventLoopLag: sysMetrics.eventLoopLag,
            ping: client.ws?.ping > 0 ? client.ws.ping : dbLatencyMs,
          },
          plugins: pluginStats,
          architecture: {
            engineVersion: env.ENGINE_VERSION || `v${pkg.version}`,
            botVersion: env.BOT_VERSION || `v${pkg.version}`,
            nodeVersion: process.version,
            redisConnected: !!(
              redisManager.client && redisManager.client.isReady
            ),
            mongoConnected: mongoManager
              ? mongoManager.getStatus()?.connected
              : false,
            postgresConnected: dbConnected,
          },
        },
      };

      cachedOverviewSnapshot = payload;
      lastOverviewSnapshotTime = Date.now();
      res.json(payload);
    } catch (_) {
      res
        .status(503)
        .json({ success: false, error: "Statistik belum tersedia." });
    }
  });

  // --- 5. Realtime Feed ---
  router.get("/realtime/feed", (_req, res) => {
    res.status(503).json({
      success: false,
      error: "Riwayat aktivitas belum tersedia.",
      data: [],
    });
  });

  // --- 6. Automations Status & Pipeline Metrics ---
  router.get("/automations/status", requireOwner, async (req, res) => {
    try {
      const cacheManager = require("../../../src/managers/cacheManager");
      const trafficMonitor = require("../../../src/managers/trafficMonitor");
      const { getLockStats } = require("../../../src/utils/redisLockHelper");

      const cacheMetrics = cacheManager ? cacheManager.getFlushMetrics() : null;
      const trafficSummary = trafficMonitor
        ? trafficMonitor.getSummary()
        : null;
      const lockStats =
        typeof getLockStats === "function" ? getLockStats() : null;

      const poruNodes = [];
      const poru = client.poru || client.musicManager?.poru;
      if (poru && poru.nodes) {
        poru.nodes.forEach((node) => {
          poruNodes.push({
            name: node.name,
            isConnected: node.isConnected,
            stats: node.stats || {},
          });
        });
      }
      const activeVoice = poru && poru.players ? poru.players.size : 0;

      const now = new Date();
      const formatTime = (d) =>
        `[${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}]`;

      const logs = [];
      if (cacheMetrics) {
        logs.push({
          time: formatTime(now),
          level: "SUCCESS",
          color: "#34d399",
          message: `WriteBehindCache: Antrean aktif ${cacheMetrics.writeQueueSize + cacheMetrics.survivalQueueSize} item. Total di-flush: ${cacheMetrics.totalFlushed} mutasi (Durasi terakhir: ${cacheMetrics.lastFlushDurationMs}ms).`,
        });
      }

      if (poruNodes.length > 0) {
        const connectedCount = poruNodes.filter((n) => n.isConnected).length;
        logs.push({
          time: formatTime(new Date(now.getTime() - 120000)),
          level: "INFO",
          color: "#22d3ee",
          message: `LavalinkClusterManager: ${connectedCount}/${poruNodes.length} Node audio terhubung aktif · ${activeVoice} player sedang streaming musik.`,
        });
      } else {
        logs.push({
          time: formatTime(new Date(now.getTime() - 120000)),
          level: "INFO",
          color: "#22d3ee",
          message:
            "LavalinkClusterManager: 0 node audio aktif terdaftar saat ini (mode standby).",
        });
      }

      if (trafficSummary) {
        logs.push({
          time: formatTime(new Date(now.getTime() - 300000)),
          level: "METRICS",
          color: "#a78bfa",
          message: `TrafficMonitor: ${trafficSummary.totalCommands24h} perintah dieksekusi 24 jam terakhir (Peak: ${trafficSummary.peakCommands} cmd/jam).`,
        });
      }

      if (lockStats) {
        logs.push({
          time: formatTime(new Date(now.getTime() - 600000)),
          level: "MUTEX",
          color: "#f59e0b",
          message: `RedisLockHelper: ${lockStats.totalAcquisitions} lock saldo terakuisisi · ${lockStats.contentionsResolved} contention terselesaikan tanpa race-condition.`,
        });
      }

      res.json({
        success: true,
        data: {
          cacheMetrics,
          trafficSummary,
          lockStats,
          activeVoice,
          poruNodes,
          logs,
        },
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // --- 7. Task 2: Guild Automations Pipeline State & Toggle ---
  const handlePipelines = async (req, res) => {
    try {
      const guildId =
        req.guildId || (req.query?.guildId ? String(req.query.guildId) : null);
      let guildSettings = null;

      if (
        guildId &&
        guildId !== "sandbox" &&
        guildId !== "demo" &&
        guildId !== "global"
      ) {
        const GuildSettings = require("../../../src/models/GuildSettings");
        guildSettings = await GuildSettings.findOne({ where: { guildId } });
      }

      const settings = guildSettings?.settings || {};
      const music = guildSettings?.music || {};

      const pipelines = {
        antiRaid: Boolean(settings.antiRaid?.enabled ?? true),
        aiTriage: Boolean(settings.aiTriage ?? true),
        treasurySettlement: true,
        writeBehind: true,
        voiceEviction: !Boolean(music.twentyFourSeven),
        autoRoleLeveling: Boolean(settings.features?.leveling ?? false),
      };

      res.json({
        success: true,
        guildId: guildId || "global",
        pipelines,
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  };

  const pipelinesAuthGuard = (req, res, next) => {
    if (typeof next !== "function") {
      return handlePipelines(req, res);
    }
    return requireLiveGuildManager(req, res, next);
  };

  router.get("/automations/pipelines", pipelinesAuthGuard, handlePipelines);

  router.post(
    "/automations/toggle",
    requireLiveGuildManager,
    async (req, res) => {
      try {
        const targetGuildId = req.guildId;
        const { pipelineId, enabled } = req.body || {};
        if (!targetGuildId || !pipelineId) {
          return res
            .status(400)
            .json({ error: "guildId dan pipelineId wajib dikirimkan." });
        }

        const isEnabled = Boolean(enabled);

        if (
          req.isSandbox ||
          targetGuildId === "sandbox" ||
          targetGuildId === "demo" ||
          targetGuildId === "current"
        ) {
          return res.json({
            success: true,
            guildId: targetGuildId,
            pipelineId,
            enabled: isEnabled,
            isSandbox: true,
            message: `[Simulasi] Pipeline ${pipelineId} berhasil ${isEnabled ? "diaktifkan" : "dinonaktifkan"} pada server sandbox.`,
          });
        }

        const GuildSettings = require("../../../src/models/GuildSettings");
        const [record] = await GuildSettings.findOrCreate({
          where: { guildId: targetGuildId },
          defaults: { guildId: targetGuildId },
        });

        const currentSettings = { ...(record.settings || {}) };
        const currentMusic = { ...(record.music || {}) };

        switch (pipelineId) {
          case "antiRaid": {
            currentSettings.antiRaid = {
              ...(currentSettings.antiRaid || {}),
              enabled: isEnabled,
            };
            await record.update({ settings: currentSettings });
            break;
          }
          case "aiTriage": {
            currentSettings.aiTriage = isEnabled;
            await record.update({ settings: currentSettings });
            break;
          }
          case "voiceEviction": {
            currentMusic.twentyFourSeven = !isEnabled;
            await record.update({ music: currentMusic });
            break;
          }
          case "autoRoleLeveling": {
            currentSettings.features = {
              ...(currentSettings.features || {}),
              leveling: isEnabled,
            };
            await record.update({ settings: currentSettings });
            break;
          }
          case "treasurySettlement":
          case "writeBehind": {
            return res.json({
              success: true,
              guildId: targetGuildId,
              pipelineId,
              enabled: true,
              systemManaged: true,
              message:
                "Pipeline sistem inti aktif permanen untuk stabilitas database.",
            });
          }
          default:
            return res
              .status(400)
              .json({ error: "Pipeline ID tidak dikenali." });
        }

        return res.json({
          success: true,
          guildId: targetGuildId,
          pipelineId,
          enabled: isEnabled,
          message: `Pipeline ${pipelineId} berhasil ${isEnabled ? "diaktifkan" : "dinonaktifkan"}.`,
        });
      } catch (err) {
        res.status(500).json({ success: false, error: err.message });
      }
    },
  );

  // --- 8. Topology Status ---
  router.get("/topology/status", requireOwner, async (req, res) => {
    try {
      const dbStatus = getDbStatus();
      const mongoStatus = mongoManager
        ? mongoManager.getStatus()
        : { state: "disabled", readyState: 0, models: [] };
      const redisStatus = !!(
        redisManager.client && redisManager.client.isReady
      );

      let lavalinkNodesList = [];
      if (client.poru && client.poru.nodes) {
        const rawNodes = client.poru.nodes.values
          ? Array.from(client.poru.nodes.values())
          : Array.isArray(client.poru.nodes)
            ? client.poru.nodes
            : [];

        lavalinkNodesList = rawNodes.map((n) => ({
          name: n.name || "Lavalink Node",
          host: n.options?.host || "localhost",
          port: n.options?.port || 2333,
          connected: !!n.isConnected,
          isFallback: !!n.options?.isPrimaryFallback,
          players: n.players
            ? n.players.size ||
              (Array.isArray(n.players) ? n.players.length : 0)
            : 0,
        }));
      }

      const mem = process.memoryUsage();
      const canvasPool = require("../../../src/canvas/canvasWorkerPool");
      const sysMetrics = getSystemMetrics();
      const redisInfo =
        redisManager && typeof redisManager.getStatus === "function"
          ? redisManager.getStatus()
          : { mode: redisStatus ? "redis_cluster" : "in_memory_fallback" };

      res.json({
        success: true,
        timestamp: Date.now(),
        gateway: {
          status:
            typeof client.isReady === "function"
              ? client.isReady()
                ? "online"
                : "offline"
              : "unknown",
          shardsCount: env.TOTAL_SHARDS || 1,
          currentShardId: env.SHARD_ID || 0,
          pingMs: client.ws ? client.ws.ping : 0,
          guildsCount: client.guilds ? client.guilds.cache.size : 0,
          usersCount:
            client.guilds?.cache &&
            typeof client.guilds.cache.reduce === "function"
              ? client.guilds.cache.reduce(
                  (acc, g) => acc + (g.memberCount || 0),
                  0,
                )
              : null,
        },
        compute: {
          runtime: `Node.js ${process.version}`,
          eventLoopLagMs: sysMetrics.eventLoopLag,
          eventLoop: sysMetrics.eventLoopLag < 100 ? "healthy" : "degraded",
          workerPool: {
            service: "Dedicated Canvas Worker Pool",
            threads: canvasPool.workers.length,
            status: canvasPool.isReady ? "ready" : "standby",
          },
          memory: {
            heapUsedMB: Math.round(mem.heapUsed / 1024 / 1024),
            heapTotalMB: Math.round(mem.heapTotal / 1024 / 1024),
            rssMB: Math.round(mem.rss / 1024 / 1024),
          },
        },
        persistence: {
          relational: {
            engine: "Supabase / PostgreSQL (Sequelize)",
            status:
              dbStatus.connected || dbStatus.online || dbStatus.ready
                ? "connected"
                : "disconnected",
            poolMax: dbStatus.poolMax ?? null,
            poolUsed: dbStatus.poolUsed ?? 0,
          },
          cache: {
            engine: "Redis In-Memory Cache & Pub/Sub",
            status: redisStatus ? "connected" : "disconnected",
            mode: redisInfo.mode || "in_memory_fallback",
          },
          document: {
            engine: "MongoDB Atlas",
            status: mongoStatus.readyState === 1 ? "connected" : "standby",
            modelsCount: Array.isArray(mongoStatus.models)
              ? mongoStatus.models.length
              : 0,
          },
          emergencyFallback: {
            engine: "SQLite Local Fallback",
            status: dbStatus.dialect === "sqlite" ? "active" : "standby",
            active: dbStatus.dialect === "sqlite",
          },
        },
        audioCluster: {
          manager: "Poru Audio Engine v5",
          totalNodes: lavalinkNodesList.length,
          connectedNodes: lavalinkNodesList.filter((n) => n.connected).length,
          nodes: lavalinkNodesList,
        },
        aiOrchestration: {
          primaryEngine: {
            name: "Gemini 2.5 Flash",
            status: env.GEMINI_API ? "active" : "unconfigured",
          },
          failoverEngine: {
            name: "Groq LLaMA 3.3 Versatile",
            status: env.GROQ_API_KEY ? "standby_ready" : "unconfigured",
          },
          memoryService: {
            name: "Persistent AI Memory (MongoDB + Redis)",
            status:
              mongoStatus.readyState === 1 || redisStatus
                ? "active"
                : "degraded",
          },
          ensemble: require("../../../src/ai/aiEnsembleRouter").getTelemetry(),
        },
      });
    } catch (e) {
      res.status(500).json({ success: false, error: e.message });
    }
  });

  // --- 9. Live Stats Endpoint (3000ms TTL Snapshot) ---
  router.get("/stats/live", requireApiLogin, async (req, res) => {
    try {
      if (
        cachedStatsLiveSnapshot &&
        Date.now() - lastStatsLiveSnapshotTime < SNAPSHOT_CACHE_TTL_MS
      ) {
        return res.json(cachedStatsLiveSnapshot);
      }

      const UserProfile = require("../../../src/models/UserProfile");
      const UserSurvival = require("../../../src/models/UserSurvival");
      const ServerTreasury = require("../../../src/models/ServerTreasury");
      const { sequelize } = require("../../../src/managers/dbManager");
      const realUserWhere = buildRealUserIdSequelizeWhere(sequelize, "userId");

      let totalUsers = 0;
      let userQuerySuccess = false;
      try {
        totalUsers = await UserProfile.count({ where: realUserWhere });
        userQuerySuccess = true;
      } catch (_) {}
      if (!userQuerySuccess)
        return res
          .status(503)
          .json({ success: false, error: "Data pengguna belum tersedia." });

      const totalGuilds = client.guilds?.cache?.size || 0;
      let activeSurvivalPlayers = 0;
      let survivalQuerySuccess = false;
      try {
        activeSurvivalPlayers = await UserSurvival.count({
          where: realUserWhere,
        });
        survivalQuerySuccess = true;
      } catch (_) {}
      if (!survivalQuerySuccess)
        return res
          .status(503)
          .json({ success: false, error: "Data survival belum tersedia." });

      let activeVoiceSessions = 0;
      if (client.poru?.players) {
        activeVoiceSessions = client.poru.players.size;
      }

      const uptimeSec = client.uptime ? Math.floor(client.uptime / 1000) : 0;
      const hours = Math.floor(uptimeSec / 3600);
      const mins = Math.floor((uptimeSec % 3600) / 60);

      const mem = process.memoryUsage();
      const ramUsageMB = parseFloat((mem.heapUsed / 1024 / 1024).toFixed(1));

      let treasuryNc = 0;
      let treasuryNsf = 0;
      let treasuryQuerySuccess = false;
      try {
        const tr = await ServerTreasury.findOne({
          order: [["updatedAt", "DESC"]],
        });
        if (tr) {
          treasuryNsf =
            Number(tr.lotteryJackpot || 0) +
            Number(tr.noviceAidPool || 0) +
            Number(tr.wanderingMerchantPool || 0);
        }
        treasuryNc = Number(
          (await UserProfile.sum("economy_bank", { where: realUserWhere })) ||
            0,
        );
        treasuryQuerySuccess = true;
      } catch (_) {}
      if (!treasuryQuerySuccess) {
        return res
          .status(503)
          .json({ success: false, error: "Data ekonomi belum tersedia." });
      }

      const ping =
        client.ws?.ping !== undefined && client.ws.ping >= 0
          ? client.ws.ping
          : null;
      const botOnline =
        typeof client.isReady === "function" && Boolean(client.isReady());

      const statsPayload = {
        success: true,
        data: {
          totalUsers,
          totalGuilds,
          activeVoiceSessions,
          activeSurvivalPlayers,
          botUptimeSeconds: uptimeSec,
          botUptimeFormatted: `${hours}j ${mins}m`,
          ping,
          shards: [
            {
              id: client.shard ? client.shard.ids[0] : 0,
              status: botOnline ? "online" : "offline",
              ping,
            },
          ],
          cpuPercent: getSystemMetrics().cpuPercent,
          ramUsageMB,
          treasuryPoolNc: treasuryNc,
          treasuryPoolNsf: treasuryNsf,
          timestamp: Date.now(),
        },
      };

      cachedStatsLiveSnapshot = statsPayload;
      lastStatsLiveSnapshotTime = Date.now();
      res.json(statsPayload);
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // --- 10. Status History ---
  router.get("/status/history", (_req, res) => {
    res
      .status(503)
      .json({ success: false, error: "Riwayat status belum tersedia." });
  });

  // --- 11. Metrics Subsystems ---
  router.get("/metrics/cache", requireOwner, (req, res) => {
    try {
      const cacheManager = require("../../../src/managers/cacheManager");
      res.json({ success: true, cache: cacheManager.getFlushMetrics() });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  router.get("/metrics/traffic", requireOwner, (req, res) => {
    try {
      const trafficMonitor = require("../../../src/managers/trafficMonitor");
      res.json({ success: true, traffic: trafficMonitor.getSummary() });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  router.get("/metrics/locks", requireOwner, (req, res) => {
    try {
      const redisLockHelper = require("../../../src/utils/redisLockHelper");
      res.json({ success: true, locks: redisLockHelper.getLockStats() });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  router.get("/metrics/growth", requireOwner, async (req, res) => {
    try {
      const UserProfile = require("../../../src/models/UserProfile");
      const GuildSettings = require("../../../src/models/GuildSettings");
      const { sequelize } = require("../../../src/managers/dbManager");
      const realUserWhere = buildRealUserIdSequelizeWhere(sequelize, "userId");
      const userCount = await UserProfile.count({ where: realUserWhere });
      const guildCount = await GuildSettings.count();

      const trend = [];

      res.json({
        success: true,
        growth: {
          current: { users: userCount, guilds: guildCount },
          trend,
        },
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // --- 13. Live Server Radar & Activity Matrix ---
  router.get("/radar", requireApiLogin, async (req, res) => {
    try {
      const worldBossEngine = require("../../../src/survival/engines/worldBossEngine");
      const astralService = require("../../../src/services/astralService");
      const StockMarketEngine = require("../../../src/services/stockMarketEngine");

      let activeBoss = null;
      try {
        activeBoss = await worldBossEngine.getActiveBoss();
      } catch (_) {}

      let astralWeather = null;
      try {
        astralWeather = await astralService.getGuildAstralWeather("global");
      } catch (_) {}

      let marketSnapshot = null;
      try {
        marketSnapshot = await StockMarketEngine.getMarketOverview();
      } catch (_) {}

      const stats = {
        totalOnlineUsers: client.guilds
          ? client.guilds.cache.reduce(
              (acc, g) => acc + (g.memberCount || 0),
              0,
            )
          : 0,
        activeVoiceChannels: client.channels
          ? client.channels.cache.filter(
              (c) => c.isVoiceBased && c.isVoiceBased(),
            ).size
          : 0,
        timestamp: Date.now(),
      };

      res.json({
        success: true,
        radar: {
          worldBoss: activeBoss,
          astralWeather,
          marketSnapshot,
          stats,
        },
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });
}

module.exports = {
  register,
  createRouter(client) {
    const router = express.Router();
    register(router, client);
    return router;
  },
};
