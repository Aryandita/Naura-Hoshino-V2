"use strict";

/**
 * console.js - Endpoint Konsol Terpadu Berbasis Plugin & Database Nyata.
 *
 * Menyajikan snapshot read-only untuk konsol mandiri (/overview) dengan:
 * 1. Inventaris nyata seluruh plugin di folder `plugin/` beserta subcommand.
 * 2. Agregasi metrik nyata per domain plugin dari Sequelize (PostgreSQL) atau
 *    fallback HTTP REST Supabase (@supabase/supabase-js) dan MongoDB bila siap.
 * 3. Status koneksi infrastruktur nyata (PostgreSQL, Supabase REST, MongoDB,
 *    Redis, Poru/Lavalink, serta kesiapan provider Living AI).
 */

const { isLoggedIn, requireOwner } = require("../../middleware/auth");
const fs = require("node:fs");
const path = require("node:path");
const env = require("../../../src/config/env");
const { sequelize, getDbStatus } = require("../../../src/managers/dbManager");
const {
  getSupabaseClient,
  isSupabaseAvailable,
} = require("../../../src/managers/supabaseManager");
const mongoManager = require("../../../src/managers/mongoManager");
const redisManager = require("../../../src/managers/redisManager");
const cacheManager = require("../../../src/managers/cacheManager");
const { logger } = require("../../../src/managers/logger");
const { getSystemMetrics } = require("../../utils/systemMetrics");
const {
  isRealDiscordUserId,
  buildRealUserIdSequelizeWhere,
} = require("../../utils/leaderboardUserFilter");
const pkg = require("../../../package.json");

const QUERY_TIMEOUT_MS = 2500;
const SNAPSHOT_TTL_MS = 4000;
const PLUGIN_TTL_MS = 60000;
const SUPABASE_PROBE_TTL_MS = 60000;

const PLUGIN_CATEGORY_META = {
  economy: {
    view: "economy",
    label: "Ekonomi & Pasar",
    group: "Modul Utama",
    icon: "coins",
    accent: "pink",
    description:
      "Pratama Dollars, bank bunga, crypto, bursa saham, dan lelang.",
  },
  survival: {
    view: "survival",
    label: "Survival Wilds",
    group: "Modul Utama",
    icon: "swords",
    accent: "violet",
    description: "RPG Sukamaju, Adisha Wilds, World Boss, Klan, Pet, dan Farm.",
  },
  music: {
    view: "music",
    label: "Musik & Radio",
    group: "Modul Utama",
    icon: "music-2",
    accent: "violet",
    description: "Audio Poru v5, Lavalink cluster, radio 24/7, dan soundboard.",
  },
  ai: {
    view: "ai",
    label: "Living AI",
    group: "Modul Utama",
    icon: "sparkles",
    accent: "pink",
    description: "AI Ensemble, Persona, Sensei, Vision, Story Mode, dan Voice.",
  },
  arcade: {
    view: "arcade",
    label: "Arcade & Rank",
    group: "Modul Utama",
    icon: "gamepad-2",
    accent: "pink",
    description: "20+ minigame MP, Duel MMR, dan sistem Leveling komunitas.",
  },
  leveling: {
    view: "arcade",
    label: "Leveling & XP",
    group: "Modul Utama",
    icon: "trophy",
    accent: "pink",
    description: "Peringkat XP, level role, dan kartu statistik aktivitas.",
  },
  admin: {
    view: "moderation",
    label: "Moderasi & Tiket",
    group: "Tata Kelola",
    icon: "shield-check",
    accent: "success",
    description: "AutoMod, Warn, Strike, Ticket, Giveaway, dan Setup server.",
  },
  modmail: {
    view: "moderation",
    label: "Moderasi & Tiket",
    group: "Tata Kelola",
    icon: "shield-check",
    accent: "success",
    description: "Utas ModMail DM ke server beserta arsip dukungan.",
  },
  utility: {
    view: "utility",
    label: "Utilitas & Plugin",
    group: "Tata Kelola",
    icon: "layers",
    accent: "neutral",
    description: "Quest, Achievement, Reminder, Time Capsule, Card, dan Core.",
  },
  core: {
    view: "utility",
    label: "Utilitas & Plugin",
    group: "Tata Kelola",
    icon: "layers",
    accent: "neutral",
    description: "Pengaturan bahasa, inti bot, dan preferensi guild.",
  },
  card: {
    view: "utility",
    label: "Utilitas & Plugin",
    group: "Tata Kelola",
    icon: "layers",
    accent: "neutral",
    description: "Profil visual dan kartu koleksi pengguna.",
  },
  premium: {
    view: "utility",
    label: "Utilitas & Plugin",
    group: "Tata Kelola",
    icon: "layers",
    accent: "neutral",
    description: "Voucher dan keanggotaan Supporter Naura.",
  },
  naura: {
    view: "utility",
    label: "Utilitas & Plugin",
    group: "Tata Kelola",
    icon: "bot",
    accent: "pink",
    description: "Informasi utama, status mesin, dan identitas Naura.",
  },
  owner: {
    view: "utility",
    label: "Utilitas & Plugin",
    group: "Tata Kelola",
    icon: "terminal",
    accent: "neutral",
    description: "Kontrol deploy command, daya shard, dan pemeliharaan owner.",
  },
};

let cachedPlugins = null;
let cachedPluginsAt = 0;
let cachedSupabaseProbe = null;
let cachedSupabaseProbeAt = 0;
const snapshotCache = { guest: null, auth: null };

async function probeSupabaseRestHealth(forceRefresh = false, deps = {}) {
  const isAvailFn = deps.isSupabaseAvailable || isSupabaseAvailable;
  const getClientFn = deps.getSupabaseClient || getSupabaseClient;
  const nowFn = deps.now || Date.now;
  const useCache = !deps.isSupabaseAvailable && !deps.getSupabaseClient;

  if (!isAvailFn()) {
    return { reachable: false, httpStatus: null };
  }

  const now = nowFn();
  if (
    useCache &&
    !forceRefresh &&
    cachedSupabaseProbe &&
    now - cachedSupabaseProbeAt < SUPABASE_PROBE_TTL_MS
  ) {
    return cachedSupabaseProbe;
  }

  try {
    const supa = getClientFn();
    if (!supa || typeof supa.from !== "function") {
      return { reachable: false, httpStatus: null };
    }
    const query = supa
      .from("user_profiles")
      .select("userId", { count: "exact", head: true });
    const res = await withTimeout(query);
    const result = {
      reachable: Boolean(
        !res?.error && res?.status >= 200 && res?.status < 300,
      ),
      httpStatus: res?.status || null,
    };
    if (useCache) {
      cachedSupabaseProbe = result;
      cachedSupabaseProbeAt = nowFn();
    }
    return result;
  } catch {
    const result = { reachable: false, httpStatus: null };
    if (useCache) {
      cachedSupabaseProbe = result;
      cachedSupabaseProbeAt = nowFn();
    }
    return result;
  }
}

function withTimeout(promise, ms = QUERY_TIMEOUT_MS) {
  let timer = null;
  const timeoutErr = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error("timeout")), ms);
  });
  return Promise.race([promise, timeoutErr]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

function sanitizeMessage(msg) {
  if (!msg) return null;
  return String(msg)
    .replace(/postgres(?:ql)?:\/\/[^\s]+/gi, "[REDACTED_URI]")
    .replace(/mongodb(?:\+srv)?:\/\/[^\s]+/gi, "[REDACTED_URI]")
    .replace(/redis(?:s)?:\/\/[^\s]+/gi, "[REDACTED_URI]")
    .slice(0, 180);
}

const USER_LABEL_CACHE_TTL_MS = 15 * 60 * 1000;
const USER_LABEL_MISS_TTL_MS = 5 * 60 * 1000;
const USER_LABEL_CACHE_MAX = 500;
const resolvedUserLabelCache = new Map();

function getCachedUserLabel(userId) {
  if (!userId) return { hit: false, label: null };
  const entry = resolvedUserLabelCache.get(String(userId));
  if (!entry) return { hit: false, label: null };
  if (Date.now() > entry.expiresAt) {
    resolvedUserLabelCache.delete(String(userId));
    return { hit: false, label: null };
  }
  return { hit: true, label: entry.label || null };
}

function setCachedUserLabel(userId, label) {
  if (!userId) return;
  const uid = String(userId);
  if (
    !resolvedUserLabelCache.has(uid) &&
    resolvedUserLabelCache.size >= USER_LABEL_CACHE_MAX
  ) {
    const oldestKey = resolvedUserLabelCache.keys().next().value;
    if (oldestKey !== undefined) {
      resolvedUserLabelCache.delete(oldestKey);
    }
  }
  resolvedUserLabelCache.set(uid, {
    label: label || null,
    expiresAt:
      Date.now() + (label ? USER_LABEL_CACHE_TTL_MS : USER_LABEL_MISS_TTL_MS),
  });
}

async function prefetchDisplayLabels(client, userIds, isAuthenticated) {
  if (
    !isAuthenticated ||
    !client ||
    !client.users ||
    typeof client.users.fetch !== "function"
  ) {
    return;
  }

  const seen = new Set();
  const toFetch = [];
  for (const rawId of userIds || []) {
    if (!rawId) continue;
    const uid = String(rawId);
    if (seen.has(uid) || !isRealDiscordUserId(uid)) continue;
    seen.add(uid);

    const cachedUser = client.users.cache?.get?.(uid);
    if (cachedUser && (cachedUser.globalName || cachedUser.username)) {
      continue;
    }

    const labelCacheHit = getCachedUserLabel(uid);
    if (labelCacheHit.hit) continue;

    toFetch.push(uid);
  }

  if (toFetch.length === 0) return;

  await Promise.allSettled(
    toFetch.map((uid) =>
      withTimeout(Promise.resolve(client.users.fetch(uid)), 1500)
        .then((u) => {
          const name = u && (u.globalName || u.username);
          setCachedUserLabel(uid, name || null);
        })
        .catch(() => {
          setCachedUserLabel(uid, null);
        }),
    ),
  );
}

function maskIdentifier(id, prefix = "USR") {
  if (!id) return `${prefix}-anon`;
  const raw = String(id);
  const tail = raw.length > 4 ? raw.slice(-4) : raw;
  return `${prefix}-${tail}`;
}

function resolveDisplayLabel(client, userId, isAuthenticated, prefix = "USR") {
  if (!userId) return `${prefix}-anon`;
  const uid = String(userId);
  if (isAuthenticated) {
    if (client && client.users && client.users.cache) {
      const u = client.users.cache.get(uid);
      if (u && (u.globalName || u.username)) {
        return u.globalName || u.username;
      }
    }
    const cached = getCachedUserLabel(uid);
    if (cached.hit && cached.label) {
      return cached.label;
    }
  }
  return maskIdentifier(uid, prefix);
}

function resolveTableName(modelKey, fallbackTable) {
  const model = sequelize && sequelize.models && sequelize.models[modelKey];
  if (!model || typeof model.getTableName !== "function") return fallbackTable;
  const raw = model.getTableName();
  if (typeof raw === "string") return raw;
  if (raw && typeof raw.tableName === "string") return raw.tableName;
  return fallbackTable;
}

function listJsFilesRecursive(dirPath, depth = 0) {
  if (!fs.existsSync(dirPath) || depth > 3) return [];
  const collected = [];
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isFile()) {
      if (
        entry.name.endsWith(".js") &&
        !entry.name.endsWith(".test.js") &&
        entry.name !== "index.js"
      ) {
        collected.push(entry.name.replace(/\.js$/, ""));
      }
    } else if (entry.isDirectory()) {
      collected.push(
        ...listJsFilesRecursive(path.join(dirPath, entry.name), depth + 1),
      );
    }
  }
  return collected;
}

function scanPluginCatalog(force = false) {
  if (!force && cachedPlugins && Date.now() - cachedPluginsAt < PLUGIN_TTL_MS) {
    return cachedPlugins;
  }

  const pluginRoot = path.join(__dirname, "../../../plugin");
  const categories = [];
  let totalCommands = 0;
  let totalSubcommands = 0;

  if (fs.existsSync(pluginRoot)) {
    const dirs = fs
      .readdirSync(pluginRoot, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort();

    for (const folder of dirs) {
      const folderPath = path.join(pluginRoot, folder);
      const rootEntries = fs.readdirSync(folderPath, { withFileTypes: true });
      const commands = rootEntries
        .filter(
          (e) =>
            e.isFile() &&
            e.name.endsWith(".js") &&
            !e.name.endsWith(".test.js"),
        )
        .map((e) => e.name.replace(/\.js$/, ""))
        .sort();

      const subPath = path.join(folderPath, "subcommands");
      const subcommands = fs.existsSync(subPath)
        ? listJsFilesRecursive(subPath).sort()
        : [];

      const helpersPath = path.join(folderPath, "helpers");
      const helpersCount = fs.existsSync(helpersPath)
        ? listJsFilesRecursive(helpersPath).length
        : 0;

      if (commands.length === 0 && subcommands.length === 0) continue;

      const meta = PLUGIN_CATEGORY_META[folder] || {
        view: "utility",
        label: folder,
        group: "Tata Kelola",
        icon: "folder-code",
        accent: "neutral",
        description: `Modul plugin ${folder}.`,
      };

      totalCommands += commands.length;
      totalSubcommands += subcommands.length;

      categories.push({
        id: folder,
        view: meta.view,
        label: meta.label,
        group: meta.group,
        icon: meta.icon,
        accent: meta.accent,
        description: meta.description,
        commandsCount: commands.length,
        subcommandsCount: subcommands.length,
        helpersCount,
        commands,
        subcommands: subcommands.slice(0, 32),
      });
    }
  }

  cachedPlugins = {
    totalCategories: categories.length,
    totalCommands,
    totalSubcommands,
    totalUnits: totalCommands + totalSubcommands,
    categories,
  };
  cachedPluginsAt = Date.now();
  return cachedPlugins;
}

/**
 * Baca ringkasan tabel secara non-blocking dengan fallback otomatis:
 * Sequelize (PostgreSQL) -> Supabase JS REST -> Offline (nilai kosong jujur).
 */
async function queryTableSnapshot(
  modelKey,
  fallbackTable,
  {
    postgresReady = false,
    postgresDialect = "postgres",
    selectCols = "*",
    orderBy = null,
    limit = 5,
    sumColumns = [],
    countOnly = false,
    filterRealUserId = false,
  } = {},
) {
  const seqModel =
    sequelize && sequelize.models && sequelize.models[modelKey]
      ? sequelize.models[modelKey]
      : null;
  const tableName = resolveTableName(modelKey, fallbackTable);

  if (postgresReady && seqModel) {
    try {
      const realUserWhere = filterRealUserId
        ? buildRealUserIdSequelizeWhere(sequelize, "userId")
        : null;
      const totalCount = await withTimeout(
        realUserWhere
          ? seqModel.count({ where: realUserWhere })
          : seqModel.count(),
      );
      const sums = {};
      if (sumColumns.length > 0 && totalCount > 0) {
        await Promise.all(
          sumColumns.map(async (col) => {
            try {
              const val = await withTimeout(
                realUserWhere
                  ? seqModel.sum(col, { where: realUserWhere })
                  : seqModel.sum(col),
              );
              sums[col] = Number(val) || 0;
            } catch {
              sums[col] = 0;
            }
          }),
        );
      }
      let rows = [];
      if (!countOnly && limit > 0 && totalCount > 0) {
        const findOpts = {
          limit,
          raw: true,
        };
        if (realUserWhere) {
          findOpts.where = realUserWhere;
        }
        if (Array.isArray(selectCols)) {
          findOpts.attributes = selectCols;
        }
        if (orderBy && orderBy.column) {
          findOpts.order = [
            [orderBy.column, orderBy.ascending ? "ASC" : "DESC"],
          ];
        }
        rows = await withTimeout(seqModel.findAll(findOpts));
        if (filterRealUserId) {
          rows = rows.filter((r) => isRealDiscordUserId(r.userId));
        }
      }
      return {
        table: tableName,
        source: postgresDialect === "sqlite" ? "sqlite-fallback" : "postgresql",
        reachable: true,
        count: Number(totalCount) || 0,
        sums,
        rows,
        error: null,
      };
    } catch {
      // Lanjut fallback ke Supabase REST bila query Sequelize gagal
    }
  }

  if (isSupabaseAvailable()) {
    const supa = getSupabaseClient();
    const PARANOID_TABLES = new Set([
      "user_profiles",
      "UserSurvivals",
      "market_auctions",
      "guild_settings",
      "trade_caravans",
    ]);
    try {
      const cols = Array.isArray(selectCols)
        ? selectCols.join(",")
        : selectCols;
      const headMode = Boolean(countOnly) && sumColumns.length === 0;
      let query = supa
        .from(tableName)
        .select(cols, { count: "exact", head: headMode });

      if (PARANOID_TABLES.has(tableName)) {
        query = query.is("deletedAt", null);
      }
      if (!headMode && orderBy && orderBy.column) {
        query = query.order(orderBy.column, {
          ascending: Boolean(orderBy.ascending),
        });
      }
      if (!headMode) {
        const fetchLimit = filterRealUserId ? Math.max(limit * 10, 50) : limit;
        query = query.limit(fetchLimit);
      }

      const res = await withTimeout(query);
      let rows = Array.isArray(res.data) ? res.data : [];
      if (filterRealUserId) {
        rows = rows
          .filter((r) => isRealDiscordUserId(r.userId))
          .slice(0, limit);
      }
      const sums = {};
      if (sumColumns.length > 0) {
        const sumSelect = filterRealUserId
          ? [...new Set(["userId", ...sumColumns])].join(",")
          : sumColumns.join(",");
        let sumQuery = supa.from(tableName).select(sumSelect);
        if (PARANOID_TABLES.has(tableName)) {
          sumQuery = sumQuery.is("deletedAt", null);
        }
        const sumRes = await withTimeout(sumQuery);
        let sumRows = Array.isArray(sumRes.data) ? sumRes.data : [];
        if (filterRealUserId) {
          sumRows = sumRows.filter((r) => isRealDiscordUserId(r.userId));
        }
        for (const col of sumColumns) {
          sums[col] = sumRows.reduce(
            (acc, r) => acc + (Number(r[col]) || 0),
            0,
          );
        }
      }

      return {
        table: tableName,
        source: "supabase-rest",
        reachable: !res.error && res.status >= 200 && res.status < 300,
        httpStatus: res.status || null,
        count: Number(res.count) || 0,
        sums,
        rows,
        error: res.error ? sanitizeMessage(res.error.message) : null,
      };
    } catch (err) {
      return {
        table: tableName,
        source: "supabase-rest",
        reachable: false,
        count: 0,
        sums: {},
        rows: [],
        error: sanitizeMessage(err.message),
      };
    }
  }

  return {
    table: tableName,
    source: "offline",
    reachable: false,
    count: 0,
    sums: {},
    rows: [],
    error: "Database belum terhubung",
  };
}

async function queryMongoSnapshot(isAuthenticated) {
  const status = mongoManager.getStatus
    ? mongoManager.getStatus()
    : { state: "disconnected", readyState: 0, models: [] };

  const base = {
    configured: Boolean(env.MONGODB_URI),
    connected: Boolean(mongoManager.isReady),
    state: status.state || "disconnected",
    readyState: status.readyState || 0,
    modelCount: Array.isArray(status.models) ? status.models.length : 0,
    collections: {},
    recentLogs: [],
  };

  if (!mongoManager.isReady || !mongoManager.models) {
    return base;
  }

  const targetModels = [
    "CommandAuditLog",
    "AiChatHistory",
    "AiMemory",
    "UserReport",
    "TicketTranscript",
  ];

  await Promise.allSettled(
    targetModels.map(async (name) => {
      const m = mongoManager.models[name];
      if (!m || typeof m.countDocuments !== "function") return;
      try {
        const count = await withTimeout(
          m.countDocuments().maxTimeMS(1500),
          1800,
        );
        base.collections[name] = Number(count) || 0;
      } catch {
        base.collections[name] = 0;
      }
    }),
  );

  const auditModel = mongoManager.models.CommandAuditLog;
  if (auditModel && typeof auditModel.find === "function") {
    try {
      const docs = await withTimeout(
        auditModel.find({}).sort({ createdAt: -1 }).limit(8).lean(),
        1800,
      );
      base.recentLogs = (docs || []).map((d, idx) => ({
        id: String(d._id || idx),
        command: d.commandName || d.command || "command",
        status: d.success === false ? "error" : "ok",
        actor: isAuthenticated
          ? String(d.username || maskIdentifier(d.userId))
          : maskIdentifier(d.userId),
        createdAt: d.createdAt ? new Date(d.createdAt).toISOString() : null,
      }));
    } catch {
      base.recentLogs = [];
    }
  }

  return base;
}

function getAiProviderStatus() {
  const providers = [
    {
      id: "openrouter",
      name: "OpenRouter",
      model: env.OPENROUTER_MODEL || "openrouter/free",
      configured: Boolean(env.OPENROUTER_API_KEY),
      role: "Primary Ensemble & Cascade",
    },
    {
      id: "gemini",
      name: "Google Gemini",
      model: env.GEMINI_MODEL || "gemini-2.5-flash",
      configured: Boolean(env.GEMINI_API),
      role: "Vision & Fallback",
    },
    {
      id: "groq",
      name: "Groq Cloud",
      model: env.GROQ_MODEL || "llama-3.3-70b-versatile",
      configured: Boolean(env.GROQ_API_KEY),
      role: "High-Speed Fallback",
    },
    {
      id: "fish-audio",
      name: "Fish Audio TTS",
      model: "Voice AI / DJ",
      configured: Boolean(env.FISH_AUDIO_API_KEY),
      role: "Sintesis Suara",
    },
    {
      id: "ollama",
      name: "Ollama Local",
      model: env.OLLAMA_MODEL || "llama3.1",
      configured: Boolean(env.OLLAMA_ENABLED && env.OLLAMA_BASE_URL),
      role: "Local Fallback",
    },
  ];
  return {
    activeCount: providers.filter((p) => p.configured).length,
    totalCount: providers.length,
    providers,
  };
}

function getAudioSnapshot(client) {
  const poru =
    (client && client.poru) ||
    (client && client.musicManager && client.musicManager.poru) ||
    null;

  const nodes = [];
  if (poru && poru.nodes) {
    const raw =
      typeof poru.nodes.values === "function"
        ? Array.from(poru.nodes.values())
        : Array.isArray(poru.nodes)
          ? poru.nodes
          : [];
    for (const n of raw) {
      nodes.push({
        name:
          (n && (n.name || (n.options && n.options.identifier))) ||
          "Lavalink Node",
        connected: Boolean(n && n.isConnected),
        players:
          n && n.stats && typeof n.stats.playingPlayers === "number"
            ? n.stats.playingPlayers
            : 0,
      });
    }
  }

  const players = [];
  if (poru && poru.players && typeof poru.players.values === "function") {
    for (const p of poru.players.values()) {
      const track = p && p.currentTrack && p.currentTrack.info;
      players.push({
        guildId: maskIdentifier(p && p.guildId, "GLD"),
        isPlaying: Boolean(p && p.isPlaying && !p.isPaused),
        isPaused: Boolean(p && p.isPaused),
        volume: Number(p && p.volume) || 100,
        queueLength:
          p && p.queue && typeof p.queue.length === "number"
            ? p.queue.length
            : 0,
        track: track
          ? {
              title: String(track.title || "Track"),
              author: String(track.author || "Unknown"),
              durationMs: Number(track.length) || 0,
              positionMs: Number(p.position) || 0,
            }
          : null,
      });
    }
  }

  return {
    connectedNodes: nodes.filter((n) => n.connected).length,
    totalNodes: nodes.length,
    activePlayersCount: players.length,
    nodes,
    players: players.slice(0, 8),
  };
}

function getStaticDomainCatalogs() {
  let survivalItemsCount = 0;
  try {
    const {
      BALANCED_ITEMS_CATALOG,
    } = require("../../../src/survival/data/items_catalog");
    if (Array.isArray(BALANCED_ITEMS_CATALOG)) {
      survivalItemsCount = BALANCED_ITEMS_CATALOG.length;
    }
  } catch {
    survivalItemsCount = 0;
  }

  let arcadeGames = [];
  try {
    const ArcadeEngine = require("../../../src/arcade/arcadeEngine");
    if (Array.isArray(ArcadeEngine.ALL_GAMES)) {
      arcadeGames = ArcadeEngine.ALL_GAMES.map((g) => ({
        id: String(g),
        label: String(g),
        desc: "",
      }));
    } else if (
      ArcadeEngine.ALL_GAMES &&
      typeof ArcadeEngine.ALL_GAMES === "object"
    ) {
      arcadeGames = Object.entries(ArcadeEngine.ALL_GAMES).map(
        ([id, meta]) => ({
          id,
          label: (meta && meta.label) || id,
          desc: (meta && meta.desc) || "",
        }),
      );
    }
  } catch {
    arcadeGames = [];
  }

  return {
    survivalItemsCount,
    arcadeGames,
  };
}

async function buildConsoleSnapshot(
  client,
  { isAuthenticated = false, refresh = false } = {},
) {
  const cacheKey = isAuthenticated ? "auth" : "guest";
  const cached = snapshotCache[cacheKey];
  if (!refresh && cached && Date.now() - cached.at < SNAPSHOT_TTL_MS) {
    return {
      ...cached.payload,
      meta: { ...cached.payload.meta, cached: true },
    };
  }

  const plugins = scanPluginCatalog(refresh);
  const dbStatus = getDbStatus();
  const aiProviders = getAiProviderStatus();
  const audio = getAudioSnapshot(client);
  const catalogs = getStaticDomainCatalogs();
  const redisStatus =
    redisManager && redisManager.getStatus
      ? redisManager.getStatus()
      : { connected: false, configured: false, mode: "in_memory_fallback" };

  let cacheFlush = null;
  try {
    cacheFlush = cacheManager.getFlushMetrics
      ? cacheManager.getFlushMetrics()
      : null;
  } catch {
    cacheFlush = null;
  }

  let postgresReady = false;
  let postgresError = null;
  if (dbStatus.online && sequelize) {
    try {
      await withTimeout(sequelize.authenticate(), 1200);
      postgresReady = true;
    } catch (err) {
      postgresReady = false;
      postgresError = sanitizeMessage(err.message);
    }
  } else if (!dbStatus.online) {
    postgresError = "Koneksi Sequelize sedang terputus";
  }

  const dbOpts = {
    postgresReady,
    postgresDialect: dbStatus.dialect || "postgres",
  };

  // Query semua domain utama secara paralel dengan timeout aman
  const [
    profilesRes,
    treasuryRes,
    cryptoRes,
    auctionsRes,
    survivalRes,
    bossRes,
    clansRes,
    itemsDbRes,
    playlistsRes,
    levelingRes,
    duelRes,
    guildSettingsRes,
    warnsRes,
    strikesRes,
    ticketsRes,
    modmailRes,
    giveawaysRes,
    achievementsRes,
    questsRes,
    remindersRes,
    mongoRes,
  ] = await Promise.all([
    queryTableSnapshot("UserProfile", "user_profiles", {
      ...dbOpts,
      filterRealUserId: true,
      selectCols: [
        "userId",
        "pratamaDollars",
        "economy_bank",
        "medaliPermainan",
        "leveling_level",
        "isPremium",
      ],
      orderBy: { column: "pratamaDollars", ascending: false },
      limit: 6,
      sumColumns: ["pratamaDollars", "economy_bank", "medaliPermainan"],
    }),
    queryTableSnapshot("ServerTreasury", "server_treasuries", {
      ...dbOpts,
      selectCols: [
        "id",
        "lotteryJackpot",
        "noviceAidPool",
        "wanderingMerchantPool",
        "updatedAt",
      ],
      orderBy: { column: "updatedAt", ascending: false },
      limit: 1,
    }),
    queryTableSnapshot("CryptoMarket", "crypto_market", {
      ...dbOpts,
      selectCols: ["coinId", "name", "currentPrice", "previousPrice"],
      orderBy: { column: "currentPrice", ascending: false },
      limit: 8,
    }),
    queryTableSnapshot("MarketAuction", "market_auctions", {
      ...dbOpts,
      selectCols: ["id", "status", "currency", "currentBid"],
      orderBy: { column: "createdAt", ascending: false },
      limit: 5,
    }),
    queryTableSnapshot("UserSurvival", "UserSurvivals", {
      ...dbOpts,
      filterRealUserId: true,
      selectCols: [
        "userId",
        "sukamajuCoins",
        "scholarshipVouchers",
        "adishaDiamonds",
        "survival_level",
        "currentLocation",
      ],
      orderBy: { column: "sukamajuCoins", ascending: false },
      limit: 6,
      sumColumns: ["sukamajuCoins", "scholarshipVouchers", "adishaDiamonds"],
    }),
    queryTableSnapshot("WorldBoss", "world_bosses", {
      ...dbOpts,
      selectCols: [
        "id",
        "name",
        "title",
        "element",
        "phase",
        "maxHp",
        "currentHp",
        "status",
        "endTime",
      ],
      orderBy: { column: "createdAt", ascending: false },
      limit: 4,
    }),
    queryTableSnapshot("GuildClan", "GuildClans", {
      ...dbOpts,
      selectCols: ["id", "name", "level", "vault", "members"],
      orderBy: { column: "level", ascending: false },
      limit: 5,
    }),
    queryTableSnapshot("GameItem", "game_items", {
      ...dbOpts,
      countOnly: true,
    }),
    queryTableSnapshot("UserPlaylist", "user_playlists", {
      ...dbOpts,
      selectCols: ["id", "userId", "name", "updatedAt"],
      orderBy: { column: "updatedAt", ascending: false },
      limit: 5,
    }),
    queryTableSnapshot("UserLeveling", "user_leveling", {
      ...dbOpts,
      filterRealUserId: true,
      selectCols: [
        "userId",
        "guildId",
        "xp",
        "level",
        "messageCount",
        "voiceMinutes",
        "mannersPoint",
      ],
      orderBy: { column: "xp", ascending: false },
      limit: 6,
    }),
    queryTableSnapshot("DuelRecord", "duel_records", {
      ...dbOpts,
      filterRealUserId: true,
      selectCols: ["userId", "mmr", "matchesPlayed", "wins", "losses"],
      orderBy: { column: "mmr", ascending: false },
      limit: 5,
    }),
    queryTableSnapshot("GuildSettings", "guild_settings", {
      ...dbOpts,
      countOnly: true,
    }),
    queryTableSnapshot("UserWarn", "user_warns", {
      ...dbOpts,
      selectCols: ["id", "guildId", "createdAt"],
      orderBy: { column: "createdAt", ascending: false },
      limit: 5,
    }),
    queryTableSnapshot("UserStrike", "user_strikes", {
      ...dbOpts,
      selectCols: ["id", "strikes", "isTempBanned", "updatedAt"],
      orderBy: { column: "updatedAt", ascending: false },
      limit: 5,
    }),
    queryTableSnapshot("UserTicket", "user_tickets", {
      ...dbOpts,
      selectCols: ["id", "status", "createdAt"],
      orderBy: { column: "createdAt", ascending: false },
      limit: 5,
    }),
    queryTableSnapshot("ModMail", "modmail_threads", {
      ...dbOpts,
      selectCols: ["userId", "closed", "updatedAt"],
      orderBy: { column: "updatedAt", ascending: false },
      limit: 5,
    }),
    queryTableSnapshot("Giveaway", "giveaways", {
      ...dbOpts,
      selectCols: ["messageId", "prize", "winnersCount", "ended", "endTime"],
      orderBy: { column: "endTime", ascending: false },
      limit: 5,
    }),
    queryTableSnapshot("UserAchievement", "user_achievements", {
      ...dbOpts,
      countOnly: true,
    }),
    queryTableSnapshot("UserQuest", "user_quests", {
      ...dbOpts,
      countOnly: true,
    }),
    queryTableSnapshot("UserReminder", "user_reminders", {
      ...dbOpts,
      selectCols: ["id", "notified", "remindAt"],
      orderBy: { column: "remindAt", ascending: true },
      limit: 5,
    }),
    queryMongoSnapshot(isAuthenticated),
  ]);

  await prefetchDisplayLabels(
    client,
    [
      ...(profilesRes.rows || []).map((u) => u.userId),
      ...(survivalRes.rows || []).map((s) => s.userId),
      ...(playlistsRes.rows || []).map((p) => p.userId),
      ...(duelRes.rows || []).map((d) => d.userId),
      ...(levelingRes.rows || []).map((l) => l.userId),
    ],
    isAuthenticated,
  );

  const supaUrlMatch = String(env.SUPABASE_URL || "").match(
    /https?:\/\/([a-z0-9-]+)\.supabase\.co/i,
  );
  const supaRef = supaUrlMatch ? supaUrlMatch[1] : null;
  const supaTableHit = [profilesRes, survivalRes, guildSettingsRes].find(
    (r) => r.source === "supabase-rest",
  );
  let supaReachable = Boolean(supaTableHit && supaTableHit.reachable);
  let supaHttpStatus = supaTableHit?.httpStatus || null;
  if (!supaTableHit && isSupabaseAvailable()) {
    const probe = await probeSupabaseRestHealth(refresh);
    supaReachable = probe.reachable;
    supaHttpStatus = probe.httpStatus;
  }

  const guildsCount =
    client && client.guilds && client.guilds.cache
      ? client.guilds.cache.size
      : 0;
  const cachedUsersCount =
    client && client.users && client.users.cache ? client.users.cache.size : 0;
  let totalMembersCount = cachedUsersCount;
  if (
    client &&
    client.guilds &&
    client.guilds.cache &&
    typeof client.guilds.cache.values === "function"
  ) {
    let guildMemberSum = 0;
    for (const g of client.guilds.cache.values()) {
      guildMemberSum += Number(g && g.memberCount) || 0;
    }
    if (guildMemberSum > totalMembersCount) totalMembersCount = guildMemberSum;
  }
  const sysMetrics = getSystemMetrics();
  const registeredCommandsCount =
    client && client.commands && client.commands.size
      ? client.commands.size
      : plugins.totalCommands;

  const wsPing =
    client &&
    client.ws &&
    typeof client.ws.ping === "number" &&
    client.ws.ping >= 0
      ? Math.round(client.ws.ping)
      : null;

  const treasuryRow =
    treasuryRes.rows && treasuryRes.rows[0] ? treasuryRes.rows[0] : null;

  const payload = {
    meta: {
      version: pkg.version || "2.5.0",
      generatedAt: Date.now(),
      cached: false,
      authenticated: Boolean(isAuthenticated),
      isBotLive: Boolean(
        client && typeof client.isReady === "function" && client.isReady(),
      ),
      pingMs: wsPing,
      uptimeSeconds:
        client && client.uptime
          ? Math.floor(client.uptime / 1000)
          : Math.floor(process.uptime()),
      primaryDataSource: postgresReady
        ? dbStatus.dialect
        : supaReachable
          ? "supabase-rest"
          : "offline",
      serviceRoleConfigured: Boolean(env.SUPABASE_SERVICE_ROLE_KEY),
    },
    connections: {
      postgres: {
        online: postgresReady,
        state: postgresReady ? "ready" : "disconnected",
        dialect: dbStatus.dialect || "postgres",
        error: postgresError,
      },
      supabase: {
        configured: isSupabaseAvailable(),
        reachable: supaReachable,
        projectRef: supaRef,
        httpStatus: supaHttpStatus || profilesRes.httpStatus || null,
      },
      mongodb: mongoRes,
      redis: {
        configured: Boolean(redisStatus.configured),
        connected: Boolean(redisStatus.connected),
        mode: redisStatus.mode || "in_memory_fallback",
      },
      lavalink: {
        totalNodes: audio.totalNodes,
        connectedNodes: audio.connectedNodes,
        activePlayers: audio.activePlayersCount,
      },
      aiProviders,
    },
    bot: {
      guilds: guildsCount,
      cachedUsers: cachedUsersCount,
      totalUsers: totalMembersCount,
      registeredCommands: registeredCommandsCount,
      shards: Number(dbStatus.shardCount) || 1,
      memoryMB: sysMetrics.ramUsageMB,
      heapUsedMB: sysMetrics.heapUsedMB,
      cpuPercent: sysMetrics.cpuPercent,
      eventLoopLag: sysMetrics.eventLoopLag,
      cacheFlush,
    },
    plugins,
    domains: {
      economy: {
        source: profilesRes.source,
        profilesCount: profilesRes.count,
        totalPratamaDollars: profilesRes.sums.pratamaDollars || 0,
        totalBank: profilesRes.sums.economy_bank || 0,
        totalMedals: profilesRes.sums.medaliPermainan || 0,
        auctionsCount: auctionsRes.count,
        treasury: {
          lotteryJackpot:
            Number(treasuryRow && treasuryRow.lotteryJackpot) || 0,
          noviceAidPool: Number(treasuryRow && treasuryRow.noviceAidPool) || 0,
          wanderingMerchantPool:
            Number(treasuryRow && treasuryRow.wanderingMerchantPool) || 0,
        },
        cryptoAssets: (cryptoRes.rows || []).map((c) => ({
          coinId: String(c.coinId || ""),
          name: String(c.name || c.coinId || ""),
          currentPrice: Number(c.currentPrice) || 0,
          previousPrice: Number(c.previousPrice) || 0,
        })),
        topHolders: (profilesRes.rows || []).map((u) => ({
          label: resolveDisplayLabel(client, u.userId, isAuthenticated, "EKO"),
          pratamaDollars: Number(u.pratamaDollars) || 0,
          bank: Number(u.economy_bank) || 0,
          level: Number(u.leveling_level) || 1,
          isPremium: Boolean(u.isPremium),
        })),
      },
      survival: {
        source: survivalRes.source,
        adventurersCount: survivalRes.count,
        totalSukamajuCoins: survivalRes.sums.sukamajuCoins || 0,
        totalVouchers: survivalRes.sums.scholarshipVouchers || 0,
        totalDiamonds: survivalRes.sums.adishaDiamonds || 0,
        totalAdishaDiamonds: survivalRes.sums.adishaDiamonds || 0,
        clansCount: clansRes.count,
        dbItemsCount: itemsDbRes.count,
        catalogItemsCount: catalogs.survivalItemsCount,
        worldBosses: (bossRes.rows || []).map((b) => ({
          id: b.id,
          name: String(b.name || "World Boss"),
          title: String(b.title || ""),
          element: String(b.element || "Neutral"),
          phase: Number(b.phase) || 1,
          maxHp: Number(b.maxHp) || 0,
          currentHp: Number(b.currentHp) || 0,
          status: String(b.status || "inactive"),
        })),
        topClans: (clansRes.rows || []).map((c) => ({
          name: String(c.name || "Klan"),
          level: Number(c.level) || 1,
          vault: Number(c.vault) || 0,
          memberCount: Array.isArray(c.members) ? c.members.length : 0,
        })),
        topAdventurers: (survivalRes.rows || []).map((s) => ({
          label: resolveDisplayLabel(client, s.userId, isAuthenticated, "SRV"),
          coins: Number(s.sukamajuCoins) || 0,
          level: Number(s.survival_level) || 1,
          location: String(s.currentLocation || "desa_sukamaju"),
        })),
      },
      music: {
        source: playlistsRes.source,
        playlistsCount: playlistsRes.count,
        spotifyConfigured: Boolean(env.SPOTIFY_CLIENT_ID),
        defaultSearch: env.MUSIC_DEFAULT_SEARCH || "ytsearch",
        recentPlaylists: (playlistsRes.rows || []).map((p) => ({
          name: String(p.name || "Playlist"),
          owner: resolveDisplayLabel(client, p.userId, isAuthenticated, "MUS"),
          updatedAt: p.updatedAt || null,
        })),
        ...audio,
      },
      ai: {
        providers: aiProviders.providers,
        activeProvidersCount: aiProviders.activeCount,
        totalProvidersCount: aiProviders.totalCount,
        chatHistoryCount: mongoRes.collections.AiChatHistory || 0,
        memoryCount: mongoRes.collections.AiMemory || 0,
      },
      arcade: {
        source: duelRes.source,
        gamesCatalogCount: catalogs.arcadeGames.length,
        gamesCatalog: catalogs.arcadeGames,
        duelRecordsCount: duelRes.count,
        levelingUsersCount: levelingRes.count,
        topDuelists: (duelRes.rows || []).map((d) => ({
          label: resolveDisplayLabel(client, d.userId, isAuthenticated, "ARC"),
          mmr: Number(d.mmr) || 1000,
          wins: Number(d.wins) || 0,
          losses: Number(d.losses) || 0,
          matchesPlayed: Number(d.matchesPlayed) || 0,
        })),
        topLeveling: (levelingRes.rows || []).map((l) => ({
          label: resolveDisplayLabel(client, l.userId, isAuthenticated, "LVL"),
          level: Number(l.level) || 1,
          xp: Number(l.xp) || 0,
          messages: Number(l.messageCount) || 0,
          voiceMinutes: Number(l.voiceMinutes) || 0,
          mannersPoint: Number(l.mannersPoint) || 100,
        })),
      },
      moderation: {
        source: guildSettingsRes.source,
        guildSettingsCount: guildSettingsRes.count,
        warnsCount: warnsRes.count,
        strikesCount: strikesRes.count,
        tempbansCount: (strikesRes.rows || []).filter((s) => s.isTempBanned)
          .length,
        ticketsCount: ticketsRes.count,
        openTicketsCount: (ticketsRes.rows || []).filter(
          (t) => t.status === "open",
        ).length,
        modmailCount: modmailRes.count,
        activeModmailCount: (modmailRes.rows || []).filter((m) => !m.closed)
          .length,
        giveawaysCount: giveawaysRes.count,
        activeGiveawaysCount: (giveawaysRes.rows || []).filter((g) => !g.ended)
          .length,
        mongoReportsCount: mongoRes.collections.UserReport || 0,
        ticketTranscriptsCount: mongoRes.collections.TicketTranscript || 0,
        recentGiveaways: (giveawaysRes.rows || []).map((g) => ({
          prize: isAuthenticated
            ? String(g.prize || "Hadiah")
            : "Giveaway Server",
          winnersCount: Number(g.winnersCount) || 1,
          ended: Boolean(g.ended),
          endTime: g.endTime || null,
        })),
      },
      utility: {
        source: achievementsRes.source,
        achievementsUsersCount: achievementsRes.count,
        questsCount: questsRes.count,
        remindersCount: remindersRes.count,
        commandAuditCount: mongoRes.collections.CommandAuditLog || 0,
        recentAuditLogs: mongoRes.recentLogs,
      },
    },
  };

  snapshotCache[cacheKey] = { at: Date.now(), payload };
  return payload;
}

async function fetchPersonalUserContext(userId, postgresReady) {
  if (!userId) return null;
  const uid = String(userId);
  let profile = null;
  let survival = null;

  const UserProfile =
    sequelize && sequelize.models ? sequelize.models.UserProfile : null;
  const UserSurvival =
    sequelize && sequelize.models ? sequelize.models.UserSurvival : null;

  if (postgresReady && UserProfile && UserSurvival) {
    try {
      const [pRow, sRow] = await Promise.all([
        withTimeout(
          UserProfile.findOne({
            where: { userId: uid },
            attributes: [
              "pratamaDollars",
              "economy_bank",
              "medaliPermainan",
              "leveling_level",
            ],
            raw: true,
          }),
        ),
        withTimeout(
          UserSurvival.findOne({
            where: { userId: uid },
            attributes: [
              "hp",
              "thirst",
              "hunger",
              "stamina",
              "survival_level",
              "currentLocation",
              "sukamajuCoins",
            ],
            raw: true,
          }),
        ),
      ]);
      if (pRow) profile = pRow;
      if (sRow) survival = sRow;
    } catch {
      // Fallback ke Supabase REST di bawah
    }
  }

  if ((!profile || !survival) && isSupabaseAvailable()) {
    const supa = getSupabaseClient();
    const tasks = [];
    if (!profile) {
      tasks.push(
        withTimeout(
          supa
            .from(resolveTableName("UserProfile", "user_profiles"))
            .select(
              "pratamaDollars,economy_bank,medaliPermainan,leveling_level",
            )
            .eq("userId", uid)
            .maybeSingle(),
        )
          .then((r) => {
            if (r && r.data) profile = r.data;
          })
          .catch(() => {}),
      );
    }
    if (!survival) {
      tasks.push(
        withTimeout(
          supa
            .from(resolveTableName("UserSurvival", "UserSurvivals"))
            .select(
              "hp,thirst,hunger,stamina,survival_level,currentLocation,sukamajuCoins",
            )
            .eq("userId", uid)
            .maybeSingle(),
        )
          .then((r) => {
            if (r && r.data) survival = r.data;
          })
          .catch(() => {}),
      );
    }
    if (tasks.length > 0) await Promise.allSettled(tasks);
  }

  if (!profile && !survival) return null;
  return {
    profile: profile
      ? {
          pratamaDollars: Number(profile.pratamaDollars) || 0,
          bank: Number(profile.economy_bank) || 0,
          medals: Number(profile.medaliPermainan) || 0,
          level: Number(profile.leveling_level) || 1,
        }
      : null,
    survival: survival
      ? {
          hp: Number.isFinite(Number(survival.hp)) ? Number(survival.hp) : null,
          hydration: Number.isFinite(Number(survival.thirst))
            ? Number(survival.thirst)
            : null,
          satiation: Number.isFinite(Number(survival.hunger))
            ? Number(survival.hunger)
            : null,
          energy: Number.isFinite(Number(survival.stamina))
            ? Number(survival.stamina)
            : null,
          level: Number(survival.survival_level) || 1,
          location: String(survival.currentLocation || "desa_sukamaju"),
          sukamajuCoins: Number(survival.sukamajuCoins) || 0,
        }
      : null,
  };
}

function publicSnapshot(data, userContext) {
  const { meta, bot, plugins, connections, domains } = data;
  return {
    meta: {
      pingMs: meta.pingMs,
      uptimeSeconds: meta.uptimeSeconds,
      primaryDataSource: meta.primaryDataSource,
    },
    bot: {
      guilds: bot.guilds,
      totalUsers: bot.totalUsers,
      cachedUsers: bot.cachedUsers,
      shards: bot.shards,
      memoryMB: bot.memoryMB,
      cpuPercent: bot.cpuPercent,
    },
    connections: {
      postgres: { online: connections.postgres.online },
      supabase: {
        configured: connections.supabase.configured,
        reachable: connections.supabase.reachable,
        httpStatus: connections.supabase.httpStatus,
      },
      mongodb: {
        connected: connections.mongodb.connected,
        state: connections.mongodb.state,
        modelCount: connections.mongodb.modelCount,
      },
      redis: {
        connected: connections.redis.connected,
        mode: connections.redis.mode,
      },
      lavalink: connections.lavalink,
      aiProviders: {
        activeCount: connections.aiProviders.activeCount,
        totalCount: connections.aiProviders.totalCount,
      },
    },
    plugins: {
      totalCategories: plugins.totalCategories,
      totalCommands: plugins.totalCommands,
      categories: plugins.categories.map(
        ({ id, label, commandsCount, subcommandsCount }) => ({
          id,
          label,
          commandsCount,
          subcommandsCount,
        }),
      ),
    },
    domains: {
      economy: {
        source: domains.economy.source,
        profilesCount: domains.economy.profilesCount,
        topHolders: domains.economy.topHolders.map(
          ({ label, pratamaDollars, bank, level }) => ({
            label,
            pratamaDollars,
            bank,
            level,
          }),
        ),
      },
      music: {
        connectedNodes: domains.music.connectedNodes,
        totalNodes: domains.music.totalNodes,
        activePlayersCount: domains.music.activePlayersCount,
      },
    },
    userContext,
  };
}

function register(router, client) {
  const snapshot =
    (detailed, forceRefresh = false) =>
    async (req, res) => {
      res.set("Cache-Control", "private, no-store");
      try {
        const loggedIn = isLoggedIn(req);
        const refresh =
          detailed &&
          (forceRefresh ||
            req.query.refresh === "1" ||
            req.query.refresh === "true");
        const data = await buildConsoleSnapshot(client, {
          isAuthenticated: detailed || loggedIn,
          refresh,
        });
        const userContext = loggedIn
          ? await fetchPersonalUserContext(
              req.user.id,
              Boolean(data.connections.postgres.online),
            )
          : null;
        res.json({
          success: true,
          data: detailed
            ? { ...data, userContext }
            : publicSnapshot(data, userContext),
        });
      } catch (err) {
        logger.error("[API CONSOLE SNAPSHOT] Error:", err.message);
        res
          .status(500)
          .json({ success: false, error: "Gagal memuat snapshot konsol bot." });
      }
    };
  router.get("/console/snapshot", snapshot(false));
  router.get("/console/owner-snapshot", requireOwner, snapshot(true));
  router.post("/console/sync", requireOwner, snapshot(true, true));
}

module.exports = {
  register,
  buildConsoleSnapshot,
  scanPluginCatalog,
  probeSupabaseRestHealth,
  resolveDisplayLabel,
  prefetchDisplayLabels,
};
