// Lokasi: src/music/poru_events/nodeConnect.js
const GuildSettings = require("../../models/GuildSettings");
const { logger } = require("../../managers/logger");
const {
  lavalinkClusterManager,
} = require("../../managers/lavalinkClusterManager");
const { parseMusicConfig, syncPlayer247Flags } = require("../standby247");

const DEFAULT_RESTORE_DELAY_MS = 3000;

function isClientReady(client) {
  if (!client) return false;
  if (typeof client.isReady === "function") {
    return Boolean(client.isReady());
  }
  if ("readyAt" in client) {
    return Boolean(client.readyAt);
  }
  return Boolean(client.user || client.guilds);
}

function extractGuildId(guildData) {
  if (!guildData) return "";
  const raw =
    guildData.guildId ||
    guildData.guild_id ||
    (typeof guildData.get === "function"
      ? guildData.get("guildId") || guildData.get("guild_id")
      : null);
  return raw ? String(raw) : "";
}

async function resolveGuild(client, guildId) {
  let guild = client?.guilds?.cache?.get(guildId) || null;
  if (!guild && typeof client?.guilds?.fetch === "function") {
    guild = await client.guilds.fetch(guildId).catch(() => null);
  }
  return guild;
}

async function resolveChannel(client, guild, channelId) {
  if (!channelId) return null;
  const cid = String(channelId);
  let channel =
    guild?.channels?.cache?.get(cid) ||
    client?.channels?.cache?.get(cid) ||
    null;
  if (!channel && typeof guild?.channels?.fetch === "function") {
    channel = await guild.channels.fetch(cid).catch(() => null);
  }
  if (!channel && typeof client?.channels?.fetch === "function") {
    channel = await client.channels.fetch(cid).catch(() => null);
  }
  return channel;
}

function ensureReadyRestoreHook(manager) {
  const client = manager?.client;
  if (!client || manager._waitingReadyFor247) return;
  if (typeof client.once !== "function") return;

  manager._waitingReadyFor247 = true;
  const onReady = () => {
    if (!manager._waitingReadyFor247) return;
    manager._waitingReadyFor247 = false;
    scheduleRestore247(manager);
  };
  client.once("ready", onReady);
  client.once("clientReady", onReady);
}

function hasConnectedNode(poru) {
  if (!poru?.nodes || typeof poru.nodes.values !== "function") return true;
  if (poru.nodes.size === 0) return true;
  for (const candidate of poru.nodes.values()) {
    if (candidate && Boolean(candidate.isConnected ?? candidate.connected)) {
      return true;
    }
  }
  return false;
}

async function restore247Sessions(manager) {
  if (!manager || !manager.poru) {
    return { restored: 0, skipped: 0 };
  }

  if (manager._restore247InFlight) {
    manager._restore247Pending = true;
    return manager._restore247InFlight;
  }

  const runRestore = async () => {
    if (!isClientReady(manager.client)) {
      ensureReadyRestoreHook(manager);
      return { restored: 0, skipped: 0, waitingForReady: true };
    }

    if (!hasConnectedNode(manager.poru)) {
      return { restored: 0, skipped: 0, waitingForNode: true };
    }

    let restored = 0;
    let skipped = 0;

    try {
      const allSettings = await GuildSettings.findAll({ paranoid: true }).catch(
        (err) => {
          logger.warn(
            `[NodeConnect] Gagal membaca GuildSettings untuk restore 24/7: ${err?.message || err}`,
          );
          return [];
        },
      );

      for (const guildData of allSettings) {
        const music = parseMusicConfig(guildData?.music);
        if (music.twentyFourSeven !== true || !music.voiceChannel) {
          continue;
        }

        const guildId = extractGuildId(guildData);
        if (!guildId) {
          skipped += 1;
          continue;
        }

        const existingPlayer = manager.poru.players?.get?.(guildId);
        if (existingPlayer && !existingPlayer.destroyed) {
          syncPlayer247Flags(manager, existingPlayer, true);
          skipped += 1;
          continue;
        }

        const guild = await resolveGuild(manager.client, guildId);
        if (!guild) {
          skipped += 1;
          continue;
        }

        const voiceChannelId = String(music.voiceChannel);
        const voiceChannel = await resolveChannel(
          manager.client,
          guild,
          voiceChannelId,
        );
        if (
          !voiceChannel ||
          (voiceChannel.guildId && String(voiceChannel.guildId) !== guildId)
        ) {
          skipped += 1;
          continue;
        }

        let textChannelId = music.textChannel
          ? String(music.textChannel)
          : null;
        if (textChannelId) {
          const hasFetcher =
            typeof guild?.channels?.fetch === "function" ||
            typeof manager.client?.channels?.fetch === "function";
          const textChannel = await resolveChannel(
            manager.client,
            guild,
            textChannelId,
          );
          if (!textChannel && hasFetcher) {
            textChannelId = guild.systemChannelId
              ? String(guild.systemChannelId)
              : null;
          }
        } else if (guild.systemChannelId) {
          textChannelId = String(guild.systemChannelId);
        }

        const player = manager.poru.createConnection({
          guildId,
          voiceChannel: voiceChannelId,
          textChannel: textChannelId,
          deaf: true,
        });

        if (player) {
          syncPlayer247Flags(manager, player, true);
          player.isIdle247 = true;
          restored += 1;
        }
      }
    } catch (e) {
      logger.error("Gagal memulihkan mode 24/7.", e);
    }

    return { restored, skipped };
  };

  manager._restore247InFlight = runRestore().finally(() => {
    manager._restore247InFlight = null;
    if (manager._restore247Pending) {
      manager._restore247Pending = false;
      restore247Sessions(manager).catch(() => {});
    }
  });

  return manager._restore247InFlight;
}

function scheduleRestore247(manager) {
  if (!manager) return;

  if (!isClientReady(manager.client)) {
    ensureReadyRestoreHook(manager);
    return;
  }

  if (manager._restore247Timer) return;

  const delayMs =
    typeof manager.restore247DelayMs === "number"
      ? Math.max(0, manager.restore247DelayMs)
      : DEFAULT_RESTORE_DELAY_MS;

  const timer = setTimeout(() => {
    manager._restore247Timer = null;
    restore247Sessions(manager).catch((e) =>
      logger.error("Gagal memulihkan mode 24/7.", e),
    );
  }, delayMs);

  if (timer.unref) timer.unref();
  manager._restore247Timer = timer;
}

module.exports = {
  isClientReady,
  restore247Sessions,
  scheduleRestore247,
  async execute(manager, node) {
    if (node?.name) {
      logger.success(`Koneksi Audio Node [${node.name}] Berhasil & Stabil.`);
      // Reset circuit breaker dan periksa kapabilitas server secara otomatis
      lavalinkClusterManager.recordNodeSuccess(node.name);
      lavalinkClusterManager.probeNodeCapabilities(node).catch(() => {});
    }

    scheduleRestore247(manager);
  },
};
