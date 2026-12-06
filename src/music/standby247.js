"use strict";

const fs = require("fs");
const path = require("path");
const { logger } = require("../managers/logger");
const ui = require("../config/ui");

const GREETING_PATH = path.join(
  __dirname,
  "../../assets/audio/voice/standby.mp3",
);
const PARK_DELAY_MS = 30 * 1000;
const GREETING_COOLDOWN_MS = 30 * 1000;
const GREETING_CLEANUP_MS = 2 * 60 * 1000;

/**
 * Parse kolom `GuildSettings.music` secara aman baik berupa objek maupun string JSON.
 * @param {unknown} rawMusic
 * @returns {object}
 */
function parseMusicConfig(rawMusic) {
  if (!rawMusic) return {};
  if (typeof rawMusic === "string") {
    try {
      const parsed = JSON.parse(rawMusic);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? parsed
        : {};
    } catch {
      return {};
    }
  }
  return typeof rawMusic === "object" && !Array.isArray(rawMusic)
    ? rawMusic
    : {};
}

/**
 * Satu-satunya pengecekan mode 24/7. Command menyetel `player.is247`, jalur
 * lama membaca `player.is24_7` dan `manager.isStay24_7()`; ketiganya dihitung sama.
 * @param {object} manager - MusicManager
 * @param {object} player - Poru player
 * @returns {boolean}
 */
function is247Active(manager, player) {
  if (!player) return false;
  return Boolean(
    player.is247 || player.is24_7 || manager?.isStay24_7?.(player.guildId),
  );
}

/**
 * Sinkronkan seluruh penanda 24/7 pada player & manager serta bersihkan timer
 * standby yang berisiko memutus koneksi saat mode 24/7 aktif.
 * @param {object} manager
 * @param {object} player
 * @param {boolean} enabled
 * @returns {boolean}
 */
function syncPlayer247Flags(manager, player, enabled) {
  const val = Boolean(enabled);
  if (player) {
    player.is247 = val;
    player.is24_7 = val;
    if (val) {
      if (player.standbyTimeout) {
        clearTimeout(player.standbyTimeout);
        player.standbyTimeout = null;
      }
    } else {
      player.isIdle247 = false;
      player.aloneParked247 = false;
    }
  }
  const guildId = player?.guildId;
  if (guildId && typeof manager?.setStay24_7 === "function") {
    manager.setStay24_7(guildId, val);
  }
  return val;
}

/**
 * Simpan konfigurasi 24/7 pada kolom `GuildSettings.music` sambil mempertahankan
 * properti musik lain (`defaultVolume`, `djRoleId`, `autoplay`, dll.).
 * @param {string} guildId
 * @param {{ enabled: boolean, voiceChannel?: string|null, textChannel?: string|null }} opts
 * @returns {Promise<object|null>}
 */
async function persist247Config(
  guildId,
  { enabled, voiceChannel = null, textChannel = null },
) {
  if (!guildId) return null;
  const gid = String(guildId);
  const GuildSettings = require("../models/GuildSettings");
  const cacheManager = require("../managers/cacheManager");

  const [guildData] = await GuildSettings.findOrCreate({
    where: { guildId: gid },
    paranoid: false,
  });
  if (guildData.deletedAt && typeof guildData.restore === "function") {
    await guildData.restore();
  }

  const currentMusic = parseMusicConfig(guildData.music);
  const isEnabled = Boolean(enabled);
  const nextMusic = {
    ...currentMusic,
    twentyFourSeven: isEnabled,
    voiceChannel: isEnabled
      ? (voiceChannel ?? currentMusic.voiceChannel ?? null)
      : null,
    textChannel: isEnabled
      ? (textChannel ?? currentMusic.textChannel ?? null)
      : null,
  };

  guildData.music = nextMusic;
  if (typeof guildData.changed === "function") {
    guildData.changed("music", true);
  }
  await guildData.save({ fields: ["music"] });
  await cacheManager.invalidateGuildSettings(gid).catch(() => {});
  return nextMusic;
}

/**
 * Cek status 24/7 dari state memori (player/manager) maupun database tersimpan.
 * Jika aktif di database namun belum tersinkron di player/manager, sinkronkan.
 * @param {object} manager
 * @param {object} player
 * @param {string} [guildId]
 * @returns {Promise<boolean>}
 */
async function isGuild247Enabled(manager, player, guildId = player?.guildId) {
  if (is247Active(manager, player)) return true;
  if (!guildId) return false;
  try {
    const cacheManager = require("../managers/cacheManager");
    const guildData = await cacheManager.getGuildSettings(String(guildId));
    const musicCfg = parseMusicConfig(guildData?.music);
    if (musicCfg.twentyFourSeven === true) {
      if (player) {
        syncPlayer247Flags(manager, player, true);
      } else if (typeof manager?.setStay24_7 === "function") {
        manager.setStay24_7(String(guildId), true);
      }
      return true;
    }
  } catch (err) {
    logger.debug(
      `[Standby247] Gagal membaca GuildSettings untuk ${guildId}: ${err?.message || err}`,
    );
  }
  return false;
}

function stopCurrentTrack(player) {
  if (typeof player.stopTrack === "function") {
    player.stopTrack();
  } else {
    player.node?.rest
      ?.updatePlayer({
        guildId: player.guildId,
        data: { track: { encoded: null } },
      })
      ?.catch(() => {});
  }
  player.isPlaying = false;
  player.isPaused = false;
  player.currentTrack = null;
}

/**
 * Hentikan lagu dan kosongkan antrean saat voice channel kosong, tetapi tetap
 * berada di channel. Tanpa stream aktif, Lavalink tidak mengirim audio sama sekali.
 * @returns {Promise<boolean>} true jika player baru saja diparkir
 */
async function parkPlayer(manager, player) {
  if (!player || player.destroyed || player.aloneParked247) return false;

  player.aloneParked247 = true;
  player.isIdle247 = true;
  player.queue?.clear?.();
  manager?.cancelSleepTimer?.(player.guildId);
  manager?.clearSkipVotes?.(player.guildId);

  if (player.isPlaying || player.isPaused || player.currentTrack) {
    stopCurrentTrack(player);
  }

  logger.info(
    `[Standby247] Guild ${player.guildId} kosong. Lagu dihentikan, Naura tetap siaga di voice channel.`,
  );

  const MusicUIManager = require("./MusicUIManager");
  await MusicUIManager.renderIdle247Panel(manager, player);
  return true;
}

/**
 * Sapa pendengar yang kembali memakai audio standby.mp3 lewat Lavalink (tanpa
 * membuka koneksi voice kedua), lalu menunggu input lagu berikutnya.
 * @returns {Promise<boolean>} true jika sapaan diproses
 */
async function greetReturningListener(manager, player) {
  if (!player || player.destroyed || !player.aloneParked247) return false;

  const now = Date.now();
  if (now - (player.lastGreet247At || 0) < GREETING_COOLDOWN_MS) {
    player.aloneParked247 = false;
    return false;
  }
  player.aloneParked247 = false;
  player.lastGreet247At = now;

  const { buildContainerV2 } = require("../utils/NauraContainerBuilder");
  const payload = buildContainerV2({
    accentColorHex: ui.getColor("primary") || "#FFB6C1",
    title: `${ui.getEmoji("night") || "🌙"} Selamat Datang Kembali`,
    description:
      "Naura sudah menunggu di sini. Ketik `/music play <judul/URL>` untuk memutar lagu berikutnya.",
    expression: "happy",
    footerText: ui.getFooter("music"),
  });

  let greetingFile = null;
  if (fs.existsSync(GREETING_PATH)) {
    const { AttachmentBuilder } = require("discord.js");
    greetingFile = new AttachmentBuilder(fs.readFileSync(GREETING_PATH), {
      name: "naura_welcome_back.mp3",
    });
    payload.files = [greetingFile];
  }

  const channel =
    manager.client.channels.cache.get(player.textChannel) ||
    (await manager.client.channels.fetch(player.textChannel).catch(() => null));
  if (!channel) return true;

  const msg = await channel.send(payload).catch(() => null);
  if (!msg) return true;

  const cleanup = setTimeout(
    () => msg.delete().catch(() => {}),
    GREETING_CLEANUP_MS,
  );
  cleanup.unref?.();

  const audioUrl = msg.attachments?.first?.()?.url;
  if (!audioUrl) return true;

  try {
    const res = await manager.poru.resolve({
      query: audioUrl,
      requester: manager.client.user,
    });
    const track = res?.tracks?.[0];
    if (!track || player.destroyed) return true;

    track.info.title = "🎙️ Naura DJ: Selamat Datang Kembali";
    track.info.author = "Naura Hoshino";
    track.info.originalSource = "http";
    track.isTTS = true;
    track.isStandbyTTS = true;
    track.info.skipDj = true;

    player.queue.add(track);
    player.play();
  } catch (err) {
    logger.warn(
      `[Standby247] Gagal memutar audio sapaan: ${err?.message || err}`,
    );
  }
  return true;
}

module.exports = {
  parseMusicConfig,
  is247Active,
  syncPlayer247Flags,
  persist247Config,
  isGuild247Enabled,
  parkPlayer,
  greetReturningListener,
  PARK_DELAY_MS,
  GREETING_COOLDOWN_MS,
};
