const { logger } = require("../../managers/logger");
const cacheManager = require("../../managers/cacheManager");
const { clearTransitionTimers } = require("./autoplayUtils");
const {
  is247Active,
  parseMusicConfig,
  syncPlayer247Flags,
} = require("../standby247");

const MAX_RETRY_ATTEMPTS = 8;
const BASE_BACKOFF_MS = 2000;
const MAX_BACKOFF_MS = 60000;

function calculateBackoff(attempt) {
  const jitter = Math.random() * 1000;
  return Math.min(
    MAX_BACKOFF_MS,
    BASE_BACKOFF_MS * Math.pow(2, attempt - 1) + jitter,
  );
}

async function resolveGuildAndVoiceChannel(client, guildId, voiceChannelId) {
  let guild = client?.guilds?.cache?.get(guildId) || null;
  if (!guild && typeof client?.guilds?.fetch === "function") {
    guild = await client.guilds.fetch(guildId).catch(() => null);
  }
  if (!guild) return { guild: null, voiceChannel: null };

  let voiceChannel = guild.channels?.cache?.get(voiceChannelId) || null;
  if (!voiceChannel && typeof guild.channels?.fetch === "function") {
    voiceChannel = await guild.channels.fetch(voiceChannelId).catch(() => null);
  }
  return { guild, voiceChannel };
}

module.exports = {
  name: "socketClosed",
  events: ["socketClose", "socketClosed"],
  async execute(manager, player, trackOrPayload, maybePayload) {
    if (!player || player.destroyed) return;

    const payload =
      maybePayload && typeof maybePayload === "object"
        ? maybePayload
        : trackOrPayload;
    const code = payload?.code || "Unknown";
    let is247 = is247Active(manager, player);

    const cleanupPlayer = () => {
      if (player._socketReconnectTimer) {
        clearTimeout(player._socketReconnectTimer);
        player._socketReconnectTimer = null;
      }
      const oldCache = manager.uiCache.get(player.guildId);
      if (oldCache) {
        if (oldCache.interval) clearInterval(oldCache.interval);
        manager.uiCache.delete(player.guildId);
      }
      manager.cleanupGuildState?.(player.guildId);
      clearTransitionTimers(player);
    };

    try {
      const guildData = await cacheManager
        .getGuildSettings(player.guildId)
        .catch(() => null);
      const guildMusic = parseMusicConfig(guildData?.music);
      const shouldReconnect = is247 || guildMusic.twentyFourSeven === true;
      is247 = shouldReconnect;

      logger.warn(
        `[SocketClosed] Guild ${player.guildId} disconnected (Code: ${code}, 24/7: ${is247})`,
      );

      player.socketRetryCount = (player.socketRetryCount || 0) + 1;

      if (player.socketRetryCount > MAX_RETRY_ATTEMPTS) {
        if (is247) {
          // 24/7 tidak boleh menyerah: tetap mencoba dengan backoff maksimum (60 detik).
          player.socketRetryCount = MAX_RETRY_ATTEMPTS;
        } else {
          logger.error(
            `[SocketClosed] Max retries (${MAX_RETRY_ATTEMPTS}) exceeded for guild ${player.guildId}. Destroying player.`,
          );
          player.socketRetryCount = 0;
          cleanupPlayer();
          player.destroy();
          return;
        }
      }

      if (!shouldReconnect) {
        cleanupPlayer();
        player.destroy();
        return;
      }

      syncPlayer247Flags(manager, player, true);

      const voiceChannelId = player.voiceChannel || guildMusic.voiceChannel;
      const textChannelId = player.textChannel || guildMusic.textChannel;

      if (!voiceChannelId) {
        logger.warn(
          `[SocketClosed] No voice channel configured for guild ${player.guildId}. Cannot reconnect.`,
        );
        cleanupPlayer();
        player.destroy();
        return;
      }

      if (player._socketReconnectTimer) {
        clearTimeout(player._socketReconnectTimer);
        player._socketReconnectTimer = null;
      }

      const scheduleReconnect = (delayMs) => {
        const retryTimer = setTimeout(async () => {
          player._socketReconnectTimer = null;
          if (player.destroyed) return;

          const existing = manager.poru.players?.get(player.guildId);
          if (existing && !existing.destroyed && existing !== player) return;

          const { guild, voiceChannel } = await resolveGuildAndVoiceChannel(
            manager.client,
            player.guildId,
            voiceChannelId,
          );

          if (!guild || !voiceChannel) {
            logger.warn(
              `[SocketClosed] Guild/voice channel ${voiceChannelId} belum tersedia. Mencoba lagi.`,
            );
            player.socketRetryCount = Math.min(
              player.socketRetryCount + 1,
              MAX_RETRY_ATTEMPTS,
            );
            scheduleReconnect(calculateBackoff(player.socketRetryCount));
            return;
          }

          try {
            logger.info(
              `[SocketClosed] Reconnect attempt #${player.socketRetryCount} for guild ${player.guildId}...`,
            );

            let newPlayer = null;
            if (
              existing === player &&
              !player.destroyed &&
              typeof player.connect === "function"
            ) {
              player.voiceChannel = voiceChannelId;
              player.textChannel = textChannelId;
              player.connect({
                guildId: player.guildId,
                voiceChannel: voiceChannelId,
                textChannel: textChannelId,
                deaf: true,
                mute: Boolean(player.mute),
              });
              newPlayer = player;
            } else {
              newPlayer = manager.poru.createConnection({
                guildId: player.guildId,
                voiceChannel: voiceChannelId,
                textChannel: textChannelId,
                deaf: true,
              });
            }

            if (newPlayer) {
              syncPlayer247Flags(manager, newPlayer, true);
              newPlayer.isIdle247 = Boolean(player.isIdle247);
              newPlayer.socketRetryCount = player.socketRetryCount;
            }

            logger.info(
              `[SocketClosed] Successfully reconnected to guild ${player.guildId}`,
            );
          } catch (reconnectErr) {
            logger.error(
              `[SocketClosed] Reconnect failed for guild ${player.guildId}:`,
              reconnectErr.message,
            );
            player.socketRetryCount = Math.min(
              player.socketRetryCount + 1,
              MAX_RETRY_ATTEMPTS,
            );
            scheduleReconnect(calculateBackoff(player.socketRetryCount));
          }
        }, delayMs);
        if (retryTimer.unref) retryTimer.unref();
        player._socketReconnectTimer = retryTimer;
      };

      const backoffMs = calculateBackoff(player.socketRetryCount);
      scheduleReconnect(backoffMs);
    } catch (e) {
      logger.error(
        `[SocketClosed] Error processing disconnect for guild ${player.guildId}:`,
        e,
      );
      cleanupPlayer();
      player.destroy();
    }
  },
};
