"use strict";

/**
 * Lapisan realtime dashboard (socket.io).
 *
 * Perubahan penting: kanal `music_control` dulu bisa dipakai siapa pun yang
 * menebak Guild ID untuk menjeda, melewati, atau mengacak antrean lagu di
 * server mana pun. Kini sesi Express ikut dibagikan ke socket.io sehingga
 * setiap perintah kendali diverifikasi keanggotaannya di guild tersebut.
 */

const os = require("os");
const { logger } = require("../../src/managers/logger");
const { getDbStatus } = require("../../src/managers/dbManager");
const RateLimiter = require("../../src/utils/rateLimiter");
const redisManager = require("../../src/managers/redisManager");
const mongoManager = require("../../src/managers/mongoManager");
const env = require("../../src/config/env");
const { getSystemMetrics } = require("../utils/systemMetrics");
const { applyMusicHubAction } = require("./musicControls");

const STATS_INTERVAL_MS = 3000;
const MUSIC_INTERVAL_MS = 2000;

/** Susun potret keadaan pemutar musik satu guild. */
function snapshotPlayer(client, player) {
  const channel = client.channels.cache.get(player.voiceChannel);
  const members = channel
    ? channel.members.map((m) => ({
        id: m.id,
        username: m.user.username,
        avatar: m.user.displayAvatarURL({ extension: "png", size: 64 }),
      }))
    : [];

  const queue = player.queue.map((track) => ({
    title: track.info.title,
    uri: track.info.uri,
    duration: track.info.length,
    requester: track.info.requester?.username || "Tidak diketahui",
  }));

  const currentTrack = player.currentTrack
    ? {
        title: player.currentTrack.info.title,
        uri: player.currentTrack.info.uri,
        duration: player.currentTrack.info.length,
        position: player.position,
        isPlaying: player.isPlaying,
        isPaused: player.isPaused,
        isSeekable: player.currentTrack.info.isSeekable !== false,
      }
    : null;

  const sleepTimer =
    client.musicManager?.getSleepTimer?.(player.guildId) || null;

  return {
    guildId: player.guildId,
    currentTrack,
    queue,
    members,
    sleepTimer,
    isPlaying: player.isPlaying,
    isPaused: player.isPaused,
    position: player.position,
    volume: player.volume ?? 100,
  };
}

/** Ambil ID pengguna dari sesi Express yang menempel di socket. */
function socketUserId(socket) {
  return socket.request?.session?.passport?.user?.id || null;
}

/** Muat ulang sesi Express di socket agar pencabutan sesi langsung terbaca. */
async function reloadSocketSession(socket) {
  const session = socket.request?.session;
  if (typeof session?.reload !== "function") return false;
  return new Promise((resolve) => {
    try {
      session.reload((error) => resolve(!error));
    } catch (_) {
      resolve(false);
    }
  });
}

/** Pastikan pengguna memang anggota guild yang ingin dikendalikan. */
async function canControlGuild(
  client,
  socket,
  guildId,
  { requireControl = false } = {},
) {
  if (!(await reloadSocketSession(socket))) return false;
  const userId = socketUserId(socket);
  if (!userId || !guildId) return false;

  const guild = client.guilds.cache.get(String(guildId));
  if (!guild) return false;

  const member = await guild.members
    .fetch({ user: userId, force: true })
    .catch(() => null);
  if (!member) return false;
  if (!requireControl) return true;
  const player = client.musicManager?.poru?.players?.get(String(guildId));
  if (!player) return false;
  return Boolean(
    member.permissions?.has(32n) ||
    (player.voiceChannel && member.voice?.channelId === player.voiceChannel),
  );
}

/**
 * Siarkan music_state hanya ke socket yang sesinya masih aktif dan masih
 * menjadi anggota guild; cabut keanggotaan room jika akses sudah berakhir.
 */
async function broadcastAuthorizedMusicState(client, io, player) {
  const guildId = String(player?.guildId || "");
  if (!guildId) return;
  const payload = snapshotPlayer(client, player);

  if (typeof io?.in === "function") {
    const roomHandle = io.in(guildId);
    if (typeof roomHandle?.fetchSockets === "function") {
      const sockets = await roomHandle.fetchSockets();
      for (const socket of sockets) {
        if (!(await canControlGuild(client, socket, guildId))) {
          socket.leave?.(guildId);
          continue;
        }
        socket.emit("music_state", payload);
      }
      return;
    }
  }

  const roomIds = io?.sockets?.adapter?.rooms?.get?.(guildId);
  const socketMap = io?.sockets?.sockets;
  if (roomIds && socketMap && typeof socketMap.get === "function") {
    for (const socketId of [...roomIds]) {
      const socket = socketMap.get(socketId);
      if (!socket) continue;
      if (!(await canControlGuild(client, socket, guildId))) {
        socket.leave?.(guildId);
        continue;
      }
      socket.emit("music_state", payload);
    }
    return;
  }

  io?.to?.(guildId)?.emit?.("music_state", payload);
}

module.exports = (client, io, { sessionMiddleware } = {}) => {
  // Bagikan sesi Express ke socket.io agar identitas pengguna diketahui.
  if (sessionMiddleware) {
    io.engine.use(sessionMiddleware);
  }

  // --- Siaran statistik berkala (Lintas Shard via Redis) ---
  const shardStats = new Map();

  if (redisManager.client && redisManager.client.isReady) {
    redisManager.initPubSub("cluster:stats_update", (data) => {
      if (data && data.shardId !== undefined) {
        shardStats.set(data.shardId, data);
      }
    });

    redisManager.initPubSub("leaderboard:live", (data) => {
      if (data) {
        io.emit("survival_leaderboard_update", data);
      }
    });
  }

  const statsTimer = setInterval(() => {
    if (!client.isReady()) return;

    let totalGuilds = client.guilds.cache.size;
    let totalUsers = client.users.cache.size;
    let avgPing = client.ws.ping;
    let totalRamUsed = os.totalmem() - os.freemem();
    const ramTotalStr = (os.totalmem() / 1024 / 1024).toFixed(2);

    if (shardStats.size > 0) {
      totalGuilds = 0;
      totalUsers = 0;
      totalRamUsed = 0;
      let pingSum = 0;
      let pingCount = 0;

      // Hapus data stale (older than 15 seconds)
      const now = Date.now();
      for (const [shardId, stats] of shardStats.entries()) {
        if (now - stats.timestamp > 15000) {
          shardStats.delete(shardId);
          continue;
        }
        totalGuilds += stats.guilds || 0;
        totalUsers += stats.users || 0;
        totalRamUsed += parseFloat(stats.ramUsed) * 1024 * 1024 || 0;
        pingSum += stats.ping || 0;
        pingCount++;
      }

      if (pingCount > 0) avgPing = Math.round(pingSum / pingCount);
    }

    const uptimeSec = client.uptime ? Math.floor(client.uptime / 1000) : 0;
    const uptimeHours = Math.floor(uptimeSec / 3600);
    const uptimeMins = Math.floor((uptimeSec % 3600) / 60);
    const activeVoice = client.poru?.players ? client.poru.players.size : 0;

    const sysMetrics = getSystemMetrics();
    const statsPayload = {
      ramUsed: (totalRamUsed / 1024 / 1024).toFixed(2),
      ramUsageMB: sysMetrics.ramUsageMB,
      cpuPercent: sysMetrics.cpuPercent,
      eventLoopLag: sysMetrics.eventLoopLag,
      ramTotal: ramTotalStr,
      ping: avgPing,
      guilds: totalGuilds,
      users: totalUsers,
      activeVoice,
      uptimeSeconds: uptimeSec,
      uptimeFormatted: `${uptimeHours}j ${uptimeMins}m`,
      shards: {
        current: client.shard ? client.shard.ids[0] : 0,
        total: client.shard ? client.shard.count : 1,
      },
      shardsList:
        shardStats.size > 0
          ? [...shardStats.entries()].map(([id, s]) => ({
              id,
              status: "online",
              ping: s.ping || avgPing,
            }))
          : [{ id: 0, status: "online", ping: avgPing }],
      dbStatus: getDbStatus(),
      mongoStatus: mongoManager ? mongoManager.getStatus() : null,
      redisStatus: !!(redisManager.client && redisManager.client.isReady),
      botVersion: env.BOT_VERSION,
      engineVersion: env.ENGINE_VERSION,
      timestamp: Date.now(),
    };

    io.emit("stats_update", statsPayload);
  }, STATS_INTERVAL_MS);

  // --- Siaran keadaan pemutar musik ---
  const musicTimer = setInterval(async () => {
    if (!client.isReady()) return;

    const players = client.musicManager?.poru?.players;
    if (!players) return;

    for (const player of players.values()) {
      await broadcastAuthorizedMusicState(client, io, player);
    }
  }, MUSIC_INTERVAL_MS);

  statsTimer.unref?.();
  musicTimer.unref?.();

  io.on("connection", (socket) => {
    logger.info(`[SOCKET] Ada yang terhubung ke dashboard: ${socket.id}`);

    socket.on("join_room", (room) => {
      if (
        typeof room === "string" &&
        (room.startsWith("dashboard:") || room === "home" || room === "status")
      ) {
        const canonicalRoom = room.startsWith("dashboard:")
          ? room
          : `dashboard:${room}`;
        socket.join(canonicalRoom);
      }
    });

    socket.on("join_guild_music", async (guildId) => {
      if (!(await canControlGuild(client, socket, guildId))) return;

      socket.join(String(guildId));
      const player = client.musicManager?.poru?.players.get(String(guildId));
      if (player) socket.emit("music_state", snapshotPlayer(client, player));
    });

    socket.on("music_control", async (data) => {
      // Guard Clause: Rate limiting kontrol pemutar musik (3 aksi / 2 detik per socket)
      const isLimited = await RateLimiter.isRateLimited(
        socket.id,
        "socket_music_ctrl",
        3,
        2,
      );
      if (isLimited) {
        return socket.emit("music_error", {
          message:
            "Terlalu cepat mengontrol pemutar musik. Tunggu sebentar ya!",
        });
      }

      const { guildId, action, value } = data || {};
      if (
        !(await canControlGuild(client, socket, guildId, {
          requireControl: true,
        }))
      ) {
        return socket.emit("music_error", {
          message:
            "Sesi aktif dan voice channel yang sama atau izin Kelola Server diperlukan untuk mengendalikan musik.",
        });
      }

      const player = client.musicManager?.poru?.players.get(String(guildId));
      if (!player) return;

      try {
        if (await applyMusicHubAction(player, action)) {
          await broadcastAuthorizedMusicState(client, io, player);
          return;
        }
      } catch (error) {
        return socket.emit("music_error", { message: error.message });
      }

      if (action === "pause") {
        player.pause(true);
      } else if (action === "resume") {
        player.pause(false);
      } else if (action === "skip") {
        player.stop();
      } else if (action === "reorder" && Array.isArray(value)) {
        const newQueue = [];
        value.forEach((oldIdx) => {
          if (player.queue[oldIdx]) newQueue.push(player.queue[oldIdx]);
        });
        player.queue = newQueue;
      } else if (action === "volume") {
        const vol = Math.min(Math.max(Number(value) || 0, 0), 200);
        player.setVolume(vol);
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
            client.musicManager?.cancelSleepTimer(guildId);
          } else {
            client.musicManager?.setSleepTimer(guildId, minutes);
          }
        }
      }

      await broadcastAuthorizedMusicState(client, io, player);
    });

    socket.on("chat_message", async (data) => {
      const limited = await RateLimiter.isRateLimited(
        socket.id,
        "dashboard_chat",
        6,
        10,
      );
      if (limited) {
        return socket.emit("chat_response", {
          reply:
            "Pelan-pelan ya sahabatku! Naura masih menyusun kata-kata manis. Tunggu sebentar ya! ✨",
        });
      }

      const message = String(data?.message || data?.prompt || "").slice(
        0,
        2000,
      );
      if (!message) return;

      const validSession = await reloadSocketSession(socket);
      const sessionUser = validSession
        ? socket.request?.session?.passport?.user
        : null;
      if (!sessionUser?.id) {
        return socket.emit("chat_response", {
          reply:
            "Masuk dulu lewat Discord ya supaya bisa mengobrol dengan Naura.",
          source: "auth_required",
          username: "Naura",
        });
      }

      const history = Array.isArray(data?.history) ? data.history : [];
      const userId = socketUserId(socket);
      // Identitas hanya dari sesi server; field username dari client
      // tidak pernah dipercaya karena bisa mengaku sebagai owner.
      const username =
        sessionUser.globalName || sessionUser.username || "Teman Baik";
      const isOwner = Boolean(
        userId && env.OWNER_IDS && env.OWNER_IDS.includes(userId),
      );

      const aiManager = require("../../src/managers/aiManager");

      try {
        const response = await aiManager.chatCompanion({
          prompt: message,
          history,
          userId,
          username,
          isOwner,
        });

        return socket.emit("chat_response", {
          reply: response.reply,
          source: response.source,
          username: response.username,
        });
      } catch (err) {
        logger.error("[SOCKET CHAT ERROR]", err);
        return socket.emit("chat_response", {
          reply:
            "Aduh, Naura tersandung kabel sebentar! 🌸 Coba sapa Naura lagi ya, Naura selalu siap nemenin kamu kok! ✨",
        });
      }
    });

    socket.on("join_guild_soundboard", async (guildId) => {
      if (guildId === "sandbox") {
        socket.join("sandbox");
        return;
      }
      if (guildId && (await canControlGuild(client, socket, guildId))) {
        socket.join(String(guildId));
      }
    });

    socket.on("soundboard_play", async (data) => {
      const { guildId, soundId, voiceChannelId } = data || {};
      if (!guildId || !soundId) {
        return socket.emit("soundboard_status", {
          success: false,
          message: "Data soundboard tidak lengkap.",
        });
      }

      if (guildId === "sandbox") {
        const payload = {
          success: true,
          message: `Mode Sandbox: Suara "${soundId}" disimulasikan di browser.`,
          soundId,
          activeSpeaker: "Sandbox Tester",
          cooldownMs: 2500,
        };
        socket.emit("soundboard_status", payload);
        io.to("sandbox").emit("soundboard_played", {
          sound: { id: soundId, title: soundId },
          requester: { id: "sandbox", username: "Sandbox Tester" },
          timestamp: Date.now(),
        });
        return;
      }

      const allowed = await canControlGuild(client, socket, guildId);
      if (!allowed) {
        return socket.emit("soundboard_status", {
          success: false,
          message:
            "Kamu harus menjadi anggota server ini untuk memutar soundboard.",
        });
      }

      const soundboardService = require("../../src/services/soundboardService");
      const sessionUser = socket.request?.session?.passport?.user;

      const result = await soundboardService.playSound({
        client,
        guildId,
        soundId,
        voiceChannelId,
        requester: sessionUser,
      });

      const statusPayload = {
        ...result,
        soundId,
        activeSpeaker: sessionUser?.username || "Teman Baik",
        cooldownMs: 2500,
      };

      socket.emit("soundboard_status", statusPayload);
    });

    socket.on("get_survival_leaderboard", async () => {
      try {
        const UserSurvival = require("../../src/models/UserSurvival");
        const topPlayers = await UserSurvival.findAll({
          order: [
            ["survival_level", "DESC"],
            ["survival_xp", "DESC"],
            ["sukamajuCoins", "DESC"],
          ],
          limit: 10,
          attributes: [
            "userId",
            "survival_level",
            "survival_xp",
            "sukamajuCoins",
            "hp",
            "stamina",
          ],
        });
        const mapped = topPlayers.map((p) => ({
          userId: p.userId,
          level: p.survival_level || 1,
          survival_level: p.survival_level || 1,
          xp: p.survival_xp || 0,
          survival_xp: p.survival_xp || 0,
          sukamajuCoins: p.sukamajuCoins || 0,
          starFragments: p.sukamajuCoins || 0,
          health: p.hp ?? 100,
          hp: p.hp ?? 100,
          energy: p.stamina ?? 100,
          stamina: p.stamina ?? 100,
        }));
        socket.emit("survival_leaderboard_data", mapped);
      } catch (err) {
        logger.warn("[SOCKET LEADERBOARD ERROR]", err.message);
      }
    });

    // --- Collaborative Live Jam Room Events ---
    socket.on("jam:join", ({ roomId = "global" } = {}) => {
      socket.join(`jam:${roomId}`);
    });

    socket.on(
      "jam:step_toggle",
      ({ roomId = "global", inst, step, active } = {}) => {
        socket
          .to(`jam:${roomId}`)
          .emit("jam:step_toggle", { inst, step, active });
      },
    );

    socket.on("jam:note_play", ({ roomId = "global", note, wave } = {}) => {
      socket.to(`jam:${roomId}`).emit("jam:note_play", { note, wave });
    });

    socket.on("jam:tempo_change", ({ roomId = "global", bpm } = {}) => {
      socket.to(`jam:${roomId}`).emit("jam:tempo_change", { bpm });
    });

    socket.on("jam:clear", ({ roomId = "global" } = {}) => {
      socket.to(`jam:${roomId}`).emit("jam:clear");
    });

    // Helper untuk memvalidasi dan mengunci identitas socket ke sesi server
    function resolveSocketUser(fallbackUser) {
      const sessionUser = socket.request?.session?.passport?.user;
      if (sessionUser && sessionUser.id) {
        return {
          userId: String(sessionUser.id),
          username:
            sessionUser.globalName || sessionUser.username || "Petualang",
          avatar: sessionUser.avatar
            ? `https://cdn.discordapp.com/avatars/${sessionUser.id}/${sessionUser.avatar}.png`
            : null,
          isAuthenticated: true,
        };
      }
      const rawId = fallbackUser?.id ? String(fallbackUser.id) : socket.id;
      const safeId = rawId.startsWith("guest_")
        ? rawId
        : `guest_${rawId.slice(0, 12)}`;
      const safeUsername = String(
        fallbackUser?.username || "Tamu Adisha",
      ).slice(0, 32);
      return {
        userId: safeId,
        username: safeUsername,
        avatar: fallbackUser?.avatar || null,
        isAuthenticated: false,
      };
    }

    // --- Town Square Live Multiplayer Avatar Radar (#12) ---
    socket.on("town:join", ({ location = "desa_sukamaju", user } = {}) => {
      const authUser = resolveSocketUser(user);
      const room = `town:${location}`;
      socket.join(room);
      socket.townLocation = location;
      socket.townUser = authUser;
      socket.to(room).emit("town:avatar_appear", {
        userId: authUser.userId,
        username: authUser.username,
        avatar: authUser.avatar,
        location,
      });
    });

    socket.on("town:move", ({ location = "desa_sukamaju", x, y } = {}) => {
      const authUser = resolveSocketUser(socket.townUser);
      socket.to(`town:${location}`).emit("town:avatar_move", {
        userId: authUser.userId,
        username: authUser.username,
        x,
        y,
      });
    });

    socket.on("disconnect", () => {
      if (socket.townLocation && socket.townUser) {
        socket.to(`town:${socket.townLocation}`).emit("town:avatar_leave", {
          userId: socket.townUser.userId || socket.townUser.id || socket.id,
        });
      }
    });
  });

  return io;
};

module.exports.canControlGuild = canControlGuild;
module.exports.broadcastAuthorizedMusicState = broadcastAuthorizedMusicState;
