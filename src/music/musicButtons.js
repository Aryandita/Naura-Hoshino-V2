const { logger } = require("../managers/logger");
/* eslint-disable no-unreachable */
const { MessageFlags } = require("discord.js");
// Lokasi: src/events/interactions/musicButtons.js
const {
  buildContainerV2,
  buildErrorContainerV2,
} = require("../utils/NauraContainerBuilder");
const ui = require("../config/ui");
const {
  is247Active,
  syncPlayer247Flags,
  persist247Config,
} = require("./standby247");
const LyricsManager = require("../music/LyricsManager"); // 👈 Memanggil mesin lirik baru
const { resolveSpotifyQuery } = require("./spotifyResolver");
const { clearTransitionTimers } = require("./poru_events/autoplayUtils");
const { setVoiceChannelStatus } = require("./voiceChannelStatus");

const DEFAULT_EMOJIS = {
  nowplaying: "💿",
  favorite: "💖",
  filter: "🎛️",
  musicPlayPause: "⏯️",
  musicSkip: "⏭️",
  musicStop: "⏹️",
  musicLoop: "🔁",
  musicVolDown: "🔉",
  musicVolUp: "🔊",
  musicAutoplay: "♾️",
  musicLyrics: "📜",
  musicShuffle: "🔀",
  music247: "🌙",
};

const getEmoji = (name) => {
  if (ui && ui.getEmoji) {
    const e = ui.getEmoji(name);
    if (e) return e;
  }
  return DEFAULT_EMOJIS[name] || "🎵";
};

const safeStopTrack = (player) => {
  if (!player) return;
  if (typeof player.stopTrack === "function") player.stopTrack();
  else if (player.node && player.node.rest)
    player.node.rest
      .updatePlayer({
        guildId: player.guildId,
        data: { track: { encoded: null } },
      })
      .catch(() => {});
};

module.exports = async (interaction, client) => {
  const poru = client.musicManager.poru;
  const player = poru.players.get(interaction.guildId);
  if (interaction.customId !== "music_lyrics") {
    try {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    } catch (err) {
      return;
    }
  } else {
    try {
      await interaction.deferReply();
    } catch (err) {
      return;
    }
  }

  if (!player) {
    const errPayload = buildErrorContainerV2({
      title: "Pemutar Tidak Aktif",
      description: "Tidak ada pemutar musik yang sedang aktif di server ini.",
      footerText: ui.getFooter("music"),
    });
    return interaction.editReply(errPayload);
  }

  const memberVoice = interaction.member?.voice?.channel;
  if (
    interaction.customId !== "music_save" &&
    interaction.customId !== "music_lyrics"
  ) {
    if (!memberVoice) {
      const errPayload = buildErrorContainerV2({
        title: "Voice Channel Dibutuhkan",
        description:
          "Anda harus berada di Voice Channel untuk mengontrol pemutar musik.",
        footerText: ui.getFooter("music"),
      });
      return interaction.editReply(errPayload);
    }
    if (player.voiceChannel && player.voiceChannel !== memberVoice.id) {
      const errPayload = buildErrorContainerV2({
        title: "Voice Channel Berbeda",
        description:
          "Anda harus berada di Voice Channel yang sama dengan Naura.",
        footerText: ui.getFooter("music"),
      });
      return interaction.editReply(errPayload);
    }
  }

  // Handle Select Menus
  if (interaction.isStringSelectMenu()) {
    switch (interaction.customId) {
      case "music_recommendation":
        const trackUri = interaction.values[0];
        try {
          const res = await resolveSpotifyQuery(
            poru,
            trackUri,
            interaction.user,
          );
          if (res && res.tracks && res.tracks.length > 0) {
            const addedTrack = res.tracks[0];
            player.queue.add(addedTrack);
            if (!player.isPlaying && !player.isPaused) player.play();

            // Bersihkan track yang sudah dipilih dari rekomendasi
            if (Array.isArray(player.recommendedTracks)) {
              player.recommendedTracks = player.recommendedTracks.filter(
                (t) =>
                  t.info?.uri !== trackUri &&
                  t.info?.identifier !== addedTrack.info?.identifier,
              );
            }
            if (Array.isArray(player.autoplayQueue)) {
              player.autoplayQueue = player.autoplayQueue.filter(
                (t) =>
                  t.info?.uri !== trackUri &&
                  t.info?.identifier !== addedTrack.info?.identifier,
              );
            }
            if (
              player.prefetchedAutoplayTrack?.info?.identifier ===
              addedTrack.info?.identifier
            ) {
              player.prefetchedAutoplayTrack =
                player.autoplayQueue?.shift() || null;
            }

            // Perbarui panel Now Playing
            if (client.musicManager?.updatePanelEmbed) {
              client.musicManager.updatePanelEmbed(player);
            }

            return interaction
              .editReply(
                buildContainerV2({
                  description: `${getEmoji("nowplaying")} | Trek **[${addedTrack.info.title}](${addedTrack.info.uri})** berhasil dimasukkan ke antrean!`,
                  footerText: ui.getFooter("music"),
                }),
              )
              .catch(() => {});
          }
        } catch (e) {
          return interaction
            .editReply(
              buildErrorContainerV2({
                description: "❌ | Gagal memuat trek rekomendasi.",
                footerText: ui.getFooter("music"),
              }),
            )
            .catch(() => {});
        }
        return;

      case "music_filter":
        const cacheManager = require("../managers/cacheManager");
        const gSettings = await cacheManager.getGuildSettings(
          interaction.guildId,
        );
        const djRoleId = gSettings?.music?.djRoleId;

        const isRequester =
          player.currentTrack?.info?.requester?.id === interaction.user.id;
        const isDJ =
          interaction.member.permissions.has("ManageChannels") ||
          (djRoleId && interaction.member.roles.cache.has(djRoleId)) ||
          interaction.member.roles.cache.some(
            (r) => r.name.toLowerCase() === "dj",
          );

        if (!isRequester && !isDJ) {
          return interaction.editReply(
            buildErrorContainerV2({
              description: `🛡️ | Hanya peminta lagu saat ini atau Staff (DJ) yang diizinkan.`,
              footerText: ui.getFooter("music"),
            }),
          );
        }

        const {
          applyLavalinkFilter,
          premiumFilters,
        } = require("./musicFilters");
        const filterType = interaction.values[0];

        if (premiumFilters.includes(filterType)) {
          const profile = await cacheManager.getUserProfile(
            interaction.user.id,
          );
          if (
            !profile.isPremium ||
            !profile.premiumUntil ||
            profile.premiumUntil <= new Date()
          ) {
            return interaction.editReply(
              buildErrorContainerV2({
                title: `${ui.getEmoji("vip") || "💎"} Fitur V.I.P Terkunci`,
                description: `❌ | Filter **${filterType.toUpperCase()}** adalah fitur eksklusif Premium! Gunakan \`/premium\` untuk berlangganan.`,
                footerText: ui.getFooter("music"),
              }),
            );
          }
        }

        applyLavalinkFilter(player, filterType);
        client.musicManager.updatePanelEmbed(player);
        return interaction.editReply(
          buildContainerV2({
            description: `${getEmoji("filter")} | Filter DSP Audio diubah ke: **${player.currentFilterName}**.`,
            footerText: ui.getFooter("music"),
          }),
        );
    }
    return;
  }

  // Permissions check for buttons
  const cacheManager = require("../managers/cacheManager");
  const gSettingsBtn = await cacheManager.getGuildSettings(interaction.guildId);
  const djRoleIdBtn = gSettingsBtn?.music?.djRoleId;

  const isRequester =
    player.currentTrack?.info?.requester?.id === interaction.user.id;
  const isDJ =
    interaction.member.permissions.has("ManageChannels") ||
    (djRoleIdBtn && interaction.member.roles.cache.has(djRoleIdBtn)) ||
    interaction.member.roles.cache.some((r) => r.name.toLowerCase() === "dj");
  const requiresDJ = [
    "music_stop",
    "music_skip",
    "music_pause",
    "music_247",
    "music_autoplay",
    "music_loop",
    "music_shuffle",
    "music_lyrics",
  ];

  if (requiresDJ.includes(interaction.customId) && !isRequester && !isDJ) {
    // Khusus music_lyrics, karena sudah di-defer publik, gunakan ephemeral = false
    if (interaction.customId === "music_lyrics") {
      return ui.sendError(interaction, "err_sys_16", false);
    }
    return ui.sendError(interaction, "err_sys_17");
  }

  // Handle Buttons using Switch-Case
  switch (interaction.customId) {
    case "music_save":
      try {
        if (!player.currentTrack || !player.currentTrack.info)
          return interaction.editReply(
            buildErrorContainerV2({
              description: `❌ | Tidak ada data trek valid.`,
              footerText: ui.getFooter("music"),
            }),
          );

        const savedData = `${player.currentTrack.info.title} | ${player.currentTrack.info.uri}`;
        let alreadyExists = false;

        await cacheManager.mutateUserProfileJson(
          interaction.user.id,
          "music_playlist",
          (currentList) => {
            const list = Array.isArray(currentList) ? [...currentList] : [];
            if (list.includes(savedData)) {
              alreadyExists = true;
              return list;
            }
            list.push(savedData);
            return list;
          },
        );

        if (alreadyExists) {
          const errPayload = buildErrorContainerV2({
            title: "Sudah Ada",
            description: "⚠️ | Lagu ini sudah ada di daftar favorit Anda.",
            footerText: ui.getFooter("music"),
          });
          return interaction.editReply(errPayload);
        }

        const payload = buildContainerV2({
          accentColorHex: "#22c55e",
          title: "Lagu Difavoritkan",
          description: `${getEmoji("favorite")} | **${player.currentTrack.info.title}** ditambahkan ke Naura Playlist!`,
          footerText: ui.getFooter("music"),
        });
        return interaction.editReply(payload);
      } catch (e) {
        const errPayload = buildErrorContainerV2({
          title: "DB Error",
          description: "❌ | Gagal sinkronisasi DB.",
          footerText: ui.getFooter("music"),
        });
        return interaction.editReply(errPayload);
      }
      break;

    case "music_lyrics": {
      const profile = await cacheManager.getUserProfile(interaction.user.id);
      if (
        !profile.isPremium ||
        !profile.premiumUntil ||
        profile.premiumUntil <= new Date()
      ) {
        return ui.sendError(interaction, "err_sys_18", false);
      }

      if (!player.currentTrack || !player.currentTrack.info) {
        return ui.sendError(interaction, "err_sys_19", false);
      }

      const lyricsEngine = new LyricsManager(client);
      // Panggil sendLyrics. Parameter kelima (false) akan membuatnya jadi publik!
      await lyricsEngine.sendLyrics(
        interaction,
        client.musicManager,
        player,
        player.currentTrack,
        false,
      );
      break;
    }

    case "music_autoplay": {
      const profile = await cacheManager.getUserProfile(interaction.user.id);
      if (
        !profile.isPremium ||
        !profile.premiumUntil ||
        profile.premiumUntil <= new Date()
      ) {
        return ui.sendError(interaction, "err_sys_20", true);
      }
      player.isAutoplayMode = !player.isAutoplayMode;
      if (player.isAutoplayMode) player.setLoop("NONE");
      client.musicManager.updatePanelEmbed(player);
      return interaction.editReply(
        buildContainerV2({
          description: `${getEmoji("musicAutoplay")} | Autoplay AI **${player.isAutoplayMode ? "DIAKTIFKAN" : "DIMATIKAN"}**.`,
          footerText: ui.getFooter("music"),
        }),
      );
    }

    case "music_shuffle":
      player.queue.shuffle();
      client.musicManager.updatePanelEmbed(player);
      return interaction.editReply(
        buildContainerV2({
          description: `${getEmoji("musicShuffle")} | Antrean berhasil diacak (shuffled)!`,
          footerText: ui.getFooter("music"),
        }),
      );

    case "music_loop":
      const modes = { NONE: "TRACK", TRACK: "QUEUE", QUEUE: "NONE" };
      player.setLoop(modes[player.loop] || "NONE");
      if (player.loop !== "NONE") player.isAutoplayMode = false;
      client.musicManager.updatePanelEmbed(player);
      const modeNames = {
        NONE: "Nonaktif",
        TRACK: "Ulangi 1 Trek",
        QUEUE: "Ulangi Seluruh Antrean",
      };
      return interaction.editReply(
        buildContainerV2({
          description: `${getEmoji("musicLoop")} | Looping diatur ke: **${modeNames[player.loop]}**.`,
          footerText: ui.getFooter("music"),
        }),
      );

    case "music_247": {
      const profile = await cacheManager.getUserProfile(interaction.user.id);
      const guildSettings = await cacheManager.getGuildSettings(
        interaction.guildId,
      );

      const isUserVip =
        profile?.isPremium &&
        profile?.premiumUntil &&
        new Date(profile.premiumUntil) > new Date();
      const isGuildVip =
        guildSettings?.isPremium || guildSettings?.settings?.isPremium;
      const env = require("../config/env");
      const isOwner = env.OWNER_IDS.includes(interaction.user.id);

      if (!isUserVip && !isGuildVip && !isOwner) {
        return ui.sendError(interaction, "err_sys_21", true);
      }

      const next247State = !is247Active(client.musicManager, player);
      if (!player.voiceChannel && memberVoice?.id) {
        player.voiceChannel = memberVoice.id;
      }
      if (!player.textChannel && interaction.channelId) {
        player.textChannel = interaction.channelId;
      }
      syncPlayer247Flags(client.musicManager, player, next247State);

      try {
        await persist247Config(interaction.guildId, {
          enabled: next247State,
          voiceChannel: player.voiceChannel || memberVoice?.id || null,
          textChannel: player.textChannel || interaction.channelId || null,
        });
      } catch (e) {
        logger.error(
          "[musicButtons] Operasi database gagal: " + (e?.message || e),
          e,
        );
      }

      if (next247State) {
        if (!player.currentTrack && !player.isPlaying) {
          player.isIdle247 = true;
          const MusicUIManager = require("../music/MusicUIManager");
          await MusicUIManager.renderIdle247Panel(client.musicManager, player);
        } else {
          client.musicManager.updatePanelEmbed(player);
        }
      } else {
        player.isIdle247 = false;
        client.musicManager.updatePanelEmbed(player);
      }

      return interaction.editReply(
        buildContainerV2({
          description: `${getEmoji("music247")} | Mode Siaga 24/7 **${next247State ? "DIAKTIFKAN" : "DIMATIKAN"}**.`,
          footerText: ui.getFooter("music"),
        }),
      );
    }

    case "music_voldown": {
      const currentVol = Number.isFinite(Number(player.volume))
        ? Number(player.volume)
        : Number(player.baseVolume) || 100;
      const targetVol = Math.max(10, Math.round(currentVol - 10));
      clearTransitionTimers(player);
      player._duckRestoreToken = null;
      player.baseVolume = targetVol;
      await player.setVolume(targetVol);
      if (Number(player.volume) !== targetVol) {
        player.volume = targetVol;
      }
      await client.musicManager?.updatePanelEmbed?.(player);
      const isAtFloor = currentVol <= 10 && targetVol === 10;
      return interaction.editReply(
        buildContainerV2({
          description: isAtFloor
            ? `${getEmoji("musicVolDown")} | Volume sudah berada pada batas minimal **${targetVol}%**.`
            : `${getEmoji("musicVolDown")} | Volume diturunkan ke **${targetVol}%**.`,
          footerText: ui.getFooter("music"),
        }),
      );
    }

    case "music_volup": {
      const currentVol = Number.isFinite(Number(player.volume))
        ? Number(player.volume)
        : Number(player.baseVolume) || 100;
      const targetVol = Math.min(100, Math.round(currentVol + 10));
      clearTransitionTimers(player);
      player._duckRestoreToken = null;
      player.baseVolume = targetVol;
      await player.setVolume(targetVol);
      if (Number(player.volume) !== targetVol) {
        player.volume = targetVol;
      }
      await client.musicManager?.updatePanelEmbed?.(player);
      const isAtCeiling = currentVol >= 100 && targetVol === 100;
      return interaction.editReply(
        buildContainerV2({
          description: isAtCeiling
            ? `${getEmoji("musicVolUp")} | Volume sudah berada pada batas maksimal **${targetVol}%**.`
            : `${getEmoji("musicVolUp")} | Volume dinaikkan ke **${targetVol}%**.`,
          footerText: ui.getFooter("music"),
        }),
      );
    }

    case "music_pause": {
      const targetPaused = !Boolean(player.isPaused);
      await player.pause(targetPaused);
      if (Boolean(player.isPaused) !== targetPaused) {
        player.isPaused = targetPaused;
        player.isPlaying = !targetPaused;
      }
      setVoiceChannelStatus({
        client,
        channelId: player.voiceChannel,
        state: targetPaused ? "paused" : "playing",
        detail: player.currentTrack?.info?.title,
      }).catch(() => {});
      await client.musicManager?.updatePanelEmbed?.(player);
      return interaction.editReply(
        buildContainerV2({
          description: `${getEmoji("musicPlayPause")} | Transmisi audio **${targetPaused ? "DIJEDA" : "DILANJUTKAN"}**.`,
          footerText: ui.getFooter("music"),
        }),
      );
    }

    case "music_skip": {
      const voiceChannel = interaction.member?.voice?.channel;
      const listeners = voiceChannel
        ? voiceChannel.members.filter((m) => !m.user.bot).size
        : 1;

      player.skipVotes = player.skipVotes || new Set();
      player.skipVotes.add(interaction.user.id);

      const requiredVotes = Math.max(1, Math.ceil(listeners / 2));
      const isRequester =
        player.currentTrack?.info?.requester?.id === interaction.user.id;

      if (
        listeners <= 1 ||
        isRequester ||
        player.skipVotes.size >= requiredVotes
      ) {
        player.skipVotes.clear();
        safeStopTrack(player);
        return interaction.editReply(
          buildContainerV2({
            description: `${getEmoji("musicSkip")} | Melewati trek saat ini. Bersiap memutar selanjutnya...`,
            footerText: ui.getFooter("music"),
          }),
        );
      } else {
        return interaction.editReply(
          buildContainerV2({
            description: `${getEmoji("musicSkip")} | Vote skip dicatat (**${player.skipVotes.size}/${requiredVotes}** suara dari pendengar).`,
            footerText: ui.getFooter("music"),
          }),
        );
      }
    }

    case "music_stop": {
      player.queue.clear();
      if (is247Active(client.musicManager, player)) {
        player.isIdle247 = true;
        safeStopTrack(player);
        const MusicUIManager = require("../music/MusicUIManager");
        await MusicUIManager.renderIdle247Panel(client.musicManager, player);
        return interaction.editReply(
          buildContainerV2({
            description: `${getEmoji("music247")} | Musik dihentikan. Mode 24/7 aktif (Siaga Pasif 0kbps).`,
            footerText: ui.getFooter("music"),
          }),
        );
      } else {
        syncPlayer247Flags(client.musicManager, player, false);
        player.destroy();
        return interaction.editReply(
          buildErrorContainerV2({
            description: `${getEmoji("musicStop")} | Transmisi dihentikan. Naura pamit dari Voice Channel.`,
            footerText: ui.getFooter("music"),
          }),
        );
      }
    }
  }
};
