"use strict";

const express = require("express");
const {
  requireGuildManager,
  requireApiLogin,
  canManageGuild,
  isOwner,
} = require("../../middleware/auth");

const SNOWFLAKE_REGEX = /^\d{17,20}$/;

async function authorizeSoundboard(guild, userId, player, requestedChannelId) {
  const member = await guild.members
    .fetch({ user: userId, force: true })
    .catch(() => null);
  if (!member) return false;
  const activeChannelId = player?.voiceChannel;
  if (activeChannelId) {
    return Boolean(
      member.permissions?.has(32n) ||
      member.voice?.channelId === activeChannelId,
    );
  }
  return Boolean(
    requestedChannelId && member.voice?.channelId === requestedChannelId,
  );
}

function canReadGuildMusic(req, guildId) {
  if (!guildId || !SNOWFLAKE_REGEX.test(String(guildId))) return false;
  const user = req.user;
  if (!user || !user.id) return false;
  if (isOwner(user.id) || canManageGuild(user, guildId)) return true;
  return Boolean(
    Array.isArray(user.guilds) &&
    user.guilds.some((g) => String(g?.id) === String(guildId)),
  );
}

function getPlayersMap(client) {
  return client?.poru?.players || client?.musicManager?.poru?.players || null;
}

function formatQueueTrack(t) {
  return {
    title: t?.info?.title || t?.title || "Track",
    author: t?.info?.author || t?.author || "Artis",
    duration: t?.info?.length || t?.duration || 0,
    thumbnail: t?.info?.image || t?.info?.artworkUrl || t?.thumbnail || "",
    source: t?.info?.sourceName || t?.source || "lavalink",
  };
}

function register(router, client) {
  const getGuildPlayer = (guildId) => {
    if (!guildId || !SNOWFLAKE_REGEX.test(String(guildId))) return null;
    const players = getPlayersMap(client);
    return players?.get ? players.get(String(guildId)) || null : null;
  };

  const buildIdleState = (guildId = null, player = null) => ({
    success: true,
    guildId: guildId ? String(guildId) : null,
    isPlaying: false,
    isPaused: false,
    volume: typeof player?.volume === "number" ? player.volume : 80,
    currentTrack: null,
    queue: [],
    node: {
      connected: Boolean(player?.node?.isConnected),
      name: player?.node?.name || null,
      latency:
        typeof player?.node?.stats?.ping === "number"
          ? player.node.stats.ping
          : null,
    },
  });

  const buildActiveState = (guildId, player) => {
    if (!player || !player.currentTrack) {
      return buildIdleState(guildId, player);
    }

    const track = player.currentTrack.info || {};
    return {
      success: true,
      guildId: String(guildId),
      isPlaying: Boolean(player.isPlaying && !player.isPaused),
      isPaused: Boolean(player.isPaused),
      volume: typeof player.volume === "number" ? player.volume : 80,
      currentTrack: {
        title: track.title || "Track Tanpa Judul",
        author: track.author || "Artis Tidak Diketahui",
        artwork: track.image || track.artworkUrl || "/assets/core/avatar.png",
        duration: track.length || 0,
        position: player.position || 0,
        source: track.sourceName || "lavalink",
      },
      queue: Array.isArray(player.queue)
        ? player.queue.map(formatQueueTrack)
        : [],
      node: {
        connected: Boolean(player.node?.isConnected ?? true),
        name: player.node?.name || "Lavalink-Primary",
        latency:
          typeof player.node?.stats?.ping === "number"
            ? player.node.stats.ping
            : null,
      },
    };
  };

  // --- 0. Daftar Guild Musik untuk Pemilih Server ---
  router.get("/music/guilds", (req, res) => {
    try {
      if (!req.user || !req.user.id) {
        return res.json({ success: true, guilds: [], current: null });
      }

      const userGuilds = Array.isArray(req.user.guilds) ? req.user.guilds : [];
      const botGuilds = client?.guilds?.cache || new Map();
      const players = getPlayersMap(client);

      const seen = new Set();
      const guilds = [];

      for (const g of userGuilds) {
        const id = String(g?.id || "");
        if (!SNOWFLAKE_REGEX.test(id) || seen.has(id)) continue;
        const botGuild =
          typeof botGuilds.get === "function" ? botGuilds.get(id) : null;
        const manageable = isOwner(req.user.id) || canManageGuild(req.user, id);
        if (!botGuild && !manageable) continue;
        seen.add(id);
        guilds.push({
          id,
          name: String(g.name || botGuild?.name || id),
          memberCount: Number(botGuild?.memberCount || g.memberCount || 0),
          botPresent: Boolean(botGuild),
          canManage: Boolean(manageable),
          hasActivePlayer: Boolean(players?.get?.(id)),
        });
      }

      if (isOwner(req.user.id) && typeof botGuilds.values === "function") {
        for (const botGuild of botGuilds.values()) {
          const id = String(botGuild?.id || "");
          if (!SNOWFLAKE_REGEX.test(id) || seen.has(id)) continue;
          seen.add(id);
          guilds.push({
            id,
            name: String(botGuild.name || id),
            memberCount: Number(botGuild.memberCount || 0),
            botPresent: true,
            canManage: true,
            hasActivePlayer: Boolean(players?.get?.(id)),
          });
        }
      }

      guilds.sort((a, b) => {
        if (a.hasActivePlayer !== b.hasActivePlayer) {
          return a.hasActivePlayer ? -1 : 1;
        }
        if (a.botPresent !== b.botPresent) {
          return a.botPresent ? -1 : 1;
        }
        return a.name.localeCompare(b.name);
      });

      const requested = String(req.query?.guildId || "");
      const current = guilds.some((g) => g.id === requested)
        ? requested
        : guilds.find((g) => g.botPresent)?.id || guilds[0]?.id || null;

      return res.json({ success: true, guilds, current });
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // --- 0b. Pengaturan Musik per Guild ---
  router.get(
    "/music/guild/:guildId/settings",
    requireGuildManager,
    async (req, res) => {
      try {
        const targetGuildId = req.guildId;
        const player = getGuildPlayer(targetGuildId);
        if (req.isSandbox || targetGuildId === "sandbox") {
          return res.json({
            success: true,
            guildId: "sandbox",
            volume: 80,
            djRole: "",
            autoplay: false,
            normalize: true,
          });
        }

        const GuildSettings = require("../../../src/models/GuildSettings");
        const record = await GuildSettings.findOne({
          where: { guildId: targetGuildId },
        }).catch(() => null);
        const musicCfg = record?.music || {};

        return res.json({
          success: true,
          guildId: targetGuildId,
          volume:
            typeof player?.volume === "number"
              ? player.volume
              : Number(musicCfg.defaultVolume ?? 80),
          djRole: String(musicCfg.djRoleId || musicCfg.djRole || ""),
          autoplay: Boolean(musicCfg.autoplay),
          normalize: musicCfg.normalize !== false,
        });
      } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
      }
    },
  );

  router.put(
    "/music/guild/:guildId/settings",
    requireGuildManager,
    async (req, res) => {
      try {
        const targetGuildId = req.guildId;
        const body = req.body || {};
        if (req.isSandbox || targetGuildId === "sandbox") {
          return res.json({
            success: true,
            guildId: "sandbox",
            isSandbox: true,
          });
        }

        const GuildSettings = require("../../../src/models/GuildSettings");
        const [record] = await GuildSettings.findOrCreate({
          where: { guildId: targetGuildId },
          defaults: { guildId: targetGuildId },
        });

        const currentMusic = { ...(record.music || {}) };
        if (body.defaultVolume !== undefined) {
          const vol = Number(body.defaultVolume);
          if (Number.isFinite(vol)) {
            currentMusic.defaultVolume = Math.min(
              Math.max(Math.trunc(vol), 0),
              100,
            );
          }
        }
        if (body.djRole !== undefined) {
          currentMusic.djRoleId = String(body.djRole || "").trim();
        }
        if (body.autoplay !== undefined) {
          currentMusic.autoplay = Boolean(body.autoplay);
        }
        if (body.normalize !== undefined) {
          currentMusic.normalize = Boolean(body.normalize);
        }

        record.music = currentMusic;
        await record.save({ fields: ["music"] });

        return res.json({
          success: true,
          guildId: targetGuildId,
          music: currentMusic,
        });
      } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
      }
    },
  );

  // --- 1. Music State ---
  router.get("/music/state", (req, res) => {
    try {
      const guildId = req.query?.guildId ? String(req.query.guildId) : "";
      if (!guildId || guildId === "sandbox" || guildId === "demo") {
        return res.json(buildIdleState(null, null));
      }
      if (guildId === "current" || !SNOWFLAKE_REGEX.test(guildId)) {
        return res.status(400).json({
          success: false,
          error: "Pilih server yang valid untuk memuat status musik.",
        });
      }
      if (!req.user || !req.user.id) {
        return res.status(401).json({
          success: false,
          error: "Autentikasi diperlukan untuk melihat status musik server.",
        });
      }
      if (!canReadGuildMusic(req, guildId)) {
        return res.status(403).json({
          success: false,
          error: "Kamu tidak memiliki akses ke status musik server ini.",
        });
      }

      const player = getGuildPlayer(guildId);
      return res.json(buildActiveState(guildId, player));
    } catch (_) {
      return res.json(buildIdleState(null, null));
    }
  });

  // --- 2. Music Control Handler ---
  const handleMusicControl = async (req, res) => {
    try {
      const { action, value } = req.body || {};
      if (!action) {
        return res
          .status(400)
          .json({ success: false, error: "Missing action" });
      }

      const targetGuildId = req.guildId;
      let player = null;
      if (
        targetGuildId &&
        targetGuildId !== "current" &&
        targetGuildId !== "sandbox" &&
        targetGuildId !== "demo"
      ) {
        player = getGuildPlayer(targetGuildId);
      }

      if (!player) {
        return res.status(404).json({
          success: false,
          error: "Pemutar musik untuk server ini tidak tersedia.",
        });
      }

      if (action === "playpause") {
        if (player.isPaused) player.pause(false);
        else player.pause(true);
      } else if (action === "resume") {
        player.pause(false);
      } else if (action === "pause") {
        player.pause(true);
      } else if (action === "skip" || action === "next") {
        if (typeof player.stopTrack === "function") player.stopTrack();
        else player.stop();
      } else if (action === "previous") {
        if (typeof player.previousTrack === "function") player.previousTrack();
      } else if (action === "stop") {
        player.destroy();
      } else if (action === "volume") {
        const requested = Number(value);
        if (!Number.isFinite(requested))
          return res
            .status(400)
            .json({ success: false, error: "Volume tidak valid." });
        const vol = Math.min(Math.max(Math.trunc(requested), 0), 100);
        player.setVolume(vol);
      } else if (action === "shuffle") {
        if (player.queue && typeof player.queue.shuffle === "function")
          player.queue.shuffle();
      } else if (action === "clear") {
        if (player.queue && typeof player.queue.clear === "function")
          player.queue.clear();
      } else if (action === "loop") {
        if (typeof player.setLoop === "function")
          player.setLoop(player.loop === "track" ? "none" : "track");
      } else if (action === "seek") {
        const pos = Number(value);
        if (
          !isNaN(pos) &&
          player.currentTrack &&
          player.currentTrack.info.isSeekable !== false
        ) {
          const clamped = Math.max(
            0,
            Math.min(pos, player.currentTrack.info.length),
          );
          await player.seekTo(clamped);
          player.position = clamped;
        }
      } else if (action === "sleep") {
        const minutes = Number(value);
        if (!isNaN(minutes)) {
          if (minutes <= 0) {
            client.musicManager?.cancelSleepTimer(targetGuildId);
          } else {
            client.musicManager?.setSleepTimer(targetGuildId, minutes);
          }
        }
      } else {
        return res
          .status(400)
          .json({ success: false, error: "Aksi musik tidak dikenal." });
      }

      res.json({
        success: true,
        action,
        isPlaying: !!player.isPlaying,
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  };

  router.post("/music/control", requireGuildManager, handleMusicControl);

  router.post("/music/:action", requireGuildManager, (req, res, next) => {
    if (req.params.action === "control") return next();
    req.body = req.body || {};
    req.body.action = req.params.action;
    if (req.params.action === "volume" && req.body.volume !== undefined) {
      req.body.value = req.body.volume;
    }
    if (req.params.action === "filter" && req.body.filter !== undefined) {
      req.body.value = req.body.filter;
    }
    return handleMusicControl(req, res);
  });

  // --- 3. Now Playing & Queue ---
  router.get("/music/now-playing", (req, res) => {
    try {
      const guildId = req.query?.guildId ? String(req.query.guildId) : "";
      if (!guildId || guildId === "sandbox" || guildId === "demo") {
        return res.json(buildIdleState(null, null));
      }
      if (guildId === "current" || !SNOWFLAKE_REGEX.test(guildId)) {
        return res.status(400).json({
          success: false,
          error: "Pilih server yang valid untuk memuat status pemutaran.",
        });
      }
      if (!req.user || !req.user.id) {
        return res.status(401).json({
          success: false,
          error: "Autentikasi diperlukan untuk melihat status pemutaran.",
        });
      }
      if (!canReadGuildMusic(req, guildId)) {
        return res.status(403).json({
          success: false,
          error: "Kamu tidak memiliki akses ke pemutar server ini.",
        });
      }

      const player = getGuildPlayer(guildId);
      return res.json(buildActiveState(guildId, player));
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  router.get("/music/queue", (req, res) => {
    try {
      const guildId = req.query?.guildId ? String(req.query.guildId) : "";
      if (!guildId || guildId === "sandbox" || guildId === "demo") {
        return res.json({ success: true, guildId: null, queue: [] });
      }
      if (guildId === "current" || !SNOWFLAKE_REGEX.test(guildId)) {
        return res.status(400).json({
          success: false,
          error: "Pilih server yang valid untuk memuat antrean musik.",
        });
      }
      if (!req.user || !req.user.id) {
        return res.status(401).json({
          success: false,
          error: "Autentikasi diperlukan untuk melihat antrean musik.",
        });
      }
      if (!canReadGuildMusic(req, guildId)) {
        return res.status(403).json({
          success: false,
          error: "Kamu tidak memiliki akses ke antrean musik server ini.",
        });
      }

      const player = getGuildPlayer(guildId);
      const queue = Array.isArray(player?.queue)
        ? player.queue.map(formatQueueTrack)
        : [];

      return res.json({ success: true, guildId, queue });
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // --- 4. Soundboard Sounds & Play ---
  router.get("/soundboard/sounds", async (req, res) => {
    try {
      const soundboardService = require("../../../src/services/soundboardService");
      const guildId = req.query.guildId || null;
      const sounds = await soundboardService.getAvailableSounds(guildId);
      res.json({ success: true, sounds });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  router.post("/soundboard/play", requireApiLogin, async (req, res) => {
    try {
      const { guildId, soundId, voiceChannelId } = req.body || {};
      if (!guildId || !soundId) {
        return res
          .status(400)
          .json({ success: false, error: "Missing guildId or soundId" });
      }

      const RateLimiter = require("../../../src/utils/rateLimiter");
      const rateLimitKey = `user_${req.user.id}`;
      const isLimited = await RateLimiter.isRateLimited(
        rateLimitKey,
        "api_soundboard_play",
        5,
        10,
      );
      if (isLimited) {
        return res.status(429).json({
          success: false,
          error:
            "Terlalu banyak permintaan pemutaran soundboard. Mohon tunggu sebentar.",
        });
      }

      const targetGuild = client.guilds?.cache?.get(guildId);
      if (!targetGuild) {
        return res.status(404).json({
          success: false,
          error: "Bot tidak berada di server tujuan.",
        });
      }

      const player = client.musicManager?.poru?.players?.get(guildId);
      if (
        !(await authorizeSoundboard(
          targetGuild,
          req.user.id,
          player,
          voiceChannelId,
        ))
      ) {
        return res.status(403).json({
          success: false,
          error:
            "Bergabunglah ke voice channel yang sama atau gunakan izin Kelola Server untuk pemutar aktif.",
        });
      }

      const soundboardService = require("../../../src/services/soundboardService");
      const result = await soundboardService.playSound({
        client,
        guildId,
        soundId,
        voiceChannelId,
        requester: req.user,
      });

      if (!result.success) {
        return res.status(400).json(result);
      }

      res.json(result);
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });
}

module.exports = {
  register,
  authorizeSoundboard,
  createRouter(client) {
    const router = express.Router();
    register(router, client);
    return router;
  },
};
