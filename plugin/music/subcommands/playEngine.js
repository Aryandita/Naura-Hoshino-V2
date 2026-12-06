"use strict";

const ui = require("../../../src/config/ui");
const env = require("../../../src/config/env");
const {
  is247Active,
  isGuild247Enabled,
  syncPlayer247Flags,
  persist247Config,
} = require("../../../src/music/standby247");
const {
  buildContainerV2,
  buildErrorContainerV2,
} = require("../../../src/utils/NauraContainerBuilder");
const { resolveSpotifyQuery } = require("../../../src/music/spotifyResolver");
const { formatDuration } = require("../helpers/musicShared");
const aiDjTrackService = require("../../../src/services/aiDjTrackService");
module.exports = {
  async lofi(ctx) {
    return module.exports.radio(ctx);
  },

  async radio(ctx) {
    let { player } = ctx;
    const { poru, guild, memberVoice, channel, subcommand, user, sendReply } =
      ctx;
    const eError = ui.getEmoji("error") || "❌";
    const divider = "-# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━";

    const VoiceManager = require("../../../src/managers/voiceManager");
    if (VoiceManager.hasActiveConnection(guild.id)) {
      await VoiceManager.yieldToMusic(guild.id);
    }

    if (!player) {
      player = poru.createConnection({
        guildId: guild.id,
        voiceChannel: memberVoice.id,
        textChannel: channel.id,
        deaf: true,
      });
      ctx.player = player;
    }

    const isLofi = subcommand === "lofi";
    const searchQuery = isLofi
      ? "scsearch:lofi hip hop chill beats"
      : "scsearch:NoCopyrightSounds gaming music";
    const stColor = isLofi ? "#9b59b6" : "#f1c40f";
    const stIcon = isLofi ? ui.getEmoji("life_cafe") : "📻";

    const scanPayload = buildContainerV2({
      accentColorHex: stColor,
      title: "Radio Stasiun",
      description:
        `${ui.getEmoji("naura_uptime") || "⏳"} Memindai frekuensi stasiun **` +
        subcommand.toUpperCase() +
        "**...",
      footerText: ui.getFooter("music"),
    });
    await sendReply(scanPayload, false);

    const res = await poru.resolve({ query: searchQuery, requester: user });
    if (res && res.tracks && res.tracks.length > 0) {
      player.queue.clear();
      res.tracks[0].info.originalSource = "youtube";
      player.queue.add(res.tracks[0]);
      syncPlayer247Flags(
        ctx.musicManager || ctx.client?.musicManager,
        player,
        true,
      );

      await persist247Config(guild.id, {
        enabled: true,
        voiceChannel: player.voiceChannel,
        textChannel: player.textChannel,
      });

      if (!player.isPlaying && !player.isPaused) player.play();
      const connPayload = buildContainerV2({
        accentColorHex: stColor,
        title: stIcon + " Stasiun Terhubung",
        description: "Mode transmisi 24/7 otomatis aktif.\n" + divider,
        footerText: ui.getFooter("music"),
      });
      return sendReply(connPayload);
    }
    const errPayload = buildErrorContainerV2({
      title: "Gagal Kunci Frekuensi",
      description: eError + " | Gagal mengunci frekuensi stasiun.",
      footerText: ui.getFooter("music"),
    });
    return sendReply(errPayload, true);
  },

  async play(ctx) {
    let { player } = ctx;
    const {
      client,
      poru,
      musicManager,
      guild,
      memberVoice,
      channel,
      user,
      args,
      sendReply,
      deleteReply,
    } = ctx;
    const eError = ui.getEmoji("error") || "❌";

    const query = args?.query?.trim();
    if (!query) {
      const errPayload = buildErrorContainerV2({
        title: "Query Kosong",
        description:
          eError + " | Harap masukkan judul lagu atau URL yang ingin diputar.",
        footerText: ui.getFooter("music"),
      });
      return sendReply(errPayload, true);
    }

    const VoiceManager = require("../../../src/managers/voiceManager");
    if (VoiceManager.hasActiveConnection(guild.id)) {
      await VoiceManager.yieldToMusic(guild.id);
    }

    const isServer247 = player
      ? is247Active(musicManager, player)
      : await isGuild247Enabled(musicManager, null, guild.id);

    // Catatan: koneksi Poru sengaja DITUNDA sampai intro native selesai.
    // Satu bot hanya boleh punya satu koneksi voice per guild; kalau Poru
    // sudah join lebih dulu, voice native tidak bisa memutar intro.
    const ensurePlayer = () => {
      if (!player) {
        player = poru.createConnection({
          guildId: guild.id,
          voiceChannel: memberVoice.id,
          textChannel: channel.id,
          deaf: true,
        });
        syncPlayer247Flags(musicManager, player, isServer247);
        if (isServer247) {
          persist247Config(guild.id, {
            enabled: true,
            voiceChannel: player.voiceChannel || memberVoice.id,
            textChannel: player.textChannel || channel.id,
          }).catch(() => {});
        }
        ctx.player = player;
      } else if (isServer247) {
        syncPlayer247Flags(musicManager, player, true);
      }
      return player;
    };

    // YouTube menjadi sumber pencarian utama karena ranking dan metadata musik
    // lebih tepat. SoundCloud tetap dipakai sebagai fallback playback bila node
    // Lavalink gagal mengambil stream YouTube.
    // Default efektif adalah ytsearch, bukan ytmsearch: ytmsearch bergantung
    // pada client MUSIC youtube-plugin yang tidak aktif di semua node (Hyperion
    // mengembalikan loadType "empty"), sedangkan ytsearch terbukti menghasilkan
    // track di setiap node yang dipakai bot.
    const configuredSearch = String(
      env.MUSIC_DEFAULT_SEARCH || "",
    ).toLowerCase();
    const defaultSearch = [
      "ytsearch",
      "ytmsearch",
      "spsearch",
      "amsearch",
    ].includes(configuredSearch)
      ? configuredSearch
      : "ytsearch";
    let searchSource = defaultSearch;
    let finalQuery = query;
    const isDirectLink = !!query.match(/^(https?:\/\/)/);

    if (!isDirectLink) {
      if (query.startsWith("scsearch:") || query.startsWith("sc:")) {
        searchSource = "scsearch";
        finalQuery = query.startsWith("sc:")
          ? "scsearch:" + query.slice(3).trim()
          : query;
      } else if (query.startsWith("spsearch:") || query.startsWith("sp:")) {
        searchSource = "spsearch";
        finalQuery = query.startsWith("sp:")
          ? "spsearch:" + query.slice(3).trim()
          : query;
      } else if (query.startsWith("ytsearch:") || query.startsWith("yt:")) {
        searchSource = "ytsearch";
        finalQuery = query.startsWith("yt:")
          ? "ytsearch:" + query.slice(3).trim()
          : query;
      } else if (query.startsWith("ytmsearch:") || query.startsWith("ytm:")) {
        searchSource = "ytmsearch";
        finalQuery = query.startsWith("ytm:")
          ? "ytmsearch:" + query.slice(4).trim()
          : query;
      } else if (query.startsWith("amsearch:") || query.startsWith("am:")) {
        searchSource = "amsearch";
        finalQuery = query.startsWith("am:")
          ? "amsearch:" + query.slice(3).trim()
          : query;
      } else {
        finalQuery = searchSource + ":" + query;
      }
    }

    const isDjActive =
      require("../../../src/managers/aiDjManager").isDjEnabled(guild.id) &&
      require("../../../src/services/fishAudioService").isConfigured();

    const searchingPayload = buildContainerV2({
      accentColorHex: ui.getColor("primary") || "#FFB6C1",
      title: "Mencari Audio",
      description: isDjActive
        ? `${ui.getEmoji("ui_search")} Menganalisis gelombang suara untuk: **` +
          query +
          `**...\n${ui.getEmoji("ai_voice") || "🎙️"} Menyiapkan suara Naura...`
        : `${ui.getEmoji("ui_search")} Menganalisis gelombang suara untuk: **` +
          query +
          "**...",
      footerText: ui.getFooter("music"),
    });
    await sendReply(searchingPayload, false);

    let res = null;
    try {
      res = await resolveSpotifyQuery(poru, finalQuery, user);
    } catch (err) {
      const { logger } = require("../../../src/managers/logger");
      logger.warn(
        `[playEngine] Resolve awal gagal untuk "${finalQuery}": ${err?.message || err}`,
      );
    }

    // Pencarian utama memakai YouTube. SoundCloud hanya cadangan pencarian.
    // Jika playback YouTube terkena bot detection, trackError.js mengalihkan
    // track yang sama ke SoundCloud tanpa mengubah hasil pencarian pengguna.
    let finalRes = res;

    const isResEmpty = (r) =>
      !r ||
      !r.tracks ||
      r.tracks.length === 0 ||
      r.loadType === "empty" ||
      r.loadType === "NO_MATCHES" ||
      r.loadType === "LOAD_FAILED";

    if (!isDirectLink && isResEmpty(finalRes)) {
      const cleanRawQuery = query
        .replace(
          /^(?:scsearch|ytsearch|ytmsearch|amsearch|spsearch|dzsearch|sc|yt|ytm|am|sp|dz):/i,
          "",
        )
        .trim();
      // Urutan fallback: ytsearch lebih dulu karena terbukti menghasilkan track
      // di setiap node. ytmsearch dicoba kedua (aktif hanya di node yang punya
      // client MUSIC). scsearch ditaruh terakhir karena saat ini mengembalikan
      // loadType "error" ("Did not detect any supported formats") di node publik.
      const fallbackChain = ["ytsearch", "ytmsearch", "scsearch"].filter(
        (s) => s !== searchSource,
      );

      for (const fallbackSource of fallbackChain) {
        try {
          const fallbackRes = await poru.resolve({
            query: fallbackSource + ":" + cleanRawQuery,
            requester: user,
          });
          if (!isResEmpty(fallbackRes)) {
            finalRes = fallbackRes;
            break;
          }
        } catch (_) {}
      }
    } else if (isDirectLink && isResEmpty(finalRes)) {
      // Link langsung bisa gagal karena bot detection YouTube. Cari padanan
      // judulnya di SoundCloud sebelum menyerah.
      try {
        const { logger } = require("../../../src/managers/logger");
        const ytIdMatch = finalQuery.match(/(?:v=|\/)([0-9A-Za-z_-]{11})/);
        const fallbackQuery = ytIdMatch ? ytIdMatch[1] : query;

        logger.info(
          `[playEngine] Link langsung gagal (${finalRes?.loadType || "unknown"}). Mengalihkan ke SoundCloud: "${fallbackQuery}".`,
        );

        const scRes = await poru.resolve({
          query: `scsearch:${fallbackQuery}`,
          requester: user,
        });
        if (!isResEmpty(scRes)) {
          finalRes = scRes;
        }
      } catch (_) {}
    }

    if (
      !finalRes ||
      !finalRes.tracks ||
      finalRes.tracks.length === 0 ||
      finalRes.loadType === "empty" ||
      finalRes.loadType === "NO_MATCHES"
    ) {
      const errPayload = buildErrorContainerV2({
        title: "Audio Tidak Ditemukan",
        description: eError + " | Frekuensi audio tidak ditemukan.",
        footerText: ui.getFooter("music"),
      });
      return sendReply(errPayload, true);
    }

    const firstTrackSource = finalRes.tracks[0]?.info?.sourceName || "";
    let brandColor = searchSource === "scsearch" ? "#FF7700" : "#FF0000";
    let brandEmoji =
      searchSource === "scsearch"
        ? ui.getEmoji("soundcloud") || "☁️"
        : ui.getEmoji("youtube") || "▶️";

    if (
      query.includes("spotify.com") ||
      searchSource === "spsearch" ||
      firstTrackSource === "spotify" ||
      finalRes.pluginInfo?.source === "spotify-fallback"
    ) {
      brandColor = "#1DB954";
      brandEmoji = ui.getEmoji("spotify") || "🎵";
    } else if (
      searchSource === "scsearch" ||
      firstTrackSource === "soundcloud"
    ) {
      brandColor = "#FF7700";
      brandEmoji = ui.getEmoji("soundcloud") || "☁️";
    } else if (
      searchSource === "amsearch" ||
      firstTrackSource === "applemusic"
    ) {
      brandColor = "#FA243C";
      brandEmoji = ui.getEmoji("apple") || "🍎";
    }

    if (
      finalRes.loadType === "playlist" ||
      finalRes.loadType === "PLAYLIST_LOADED"
    ) {
      const trackToPlay = finalRes.tracks[0];
      ensurePlayer();
      player.isIdle247 = false;
      player.aloneParked247 = false;
      if (player.standbyTimeout) {
        clearTimeout(player.standbyTimeout);
        player.standbyTimeout = null;
      }
      for (const track of finalRes.tracks) {
        track.info.requester = user;
        player.queue.add(track);
      }
      const playlistPayload = buildContainerV2({
        accentColorHex: brandColor,
        title: brandEmoji + " Playlist Dimuat",
        iconURL: trackToPlay.info.image || client.user.displayAvatarURL(),
        description:
          (ui.getEmoji("musicArtist") || "👤") +
          " **Total:** `" +
          finalRes.tracks.length +
          ` Lagu\`\n${ui.getEmoji("naura_uptime") || "⏳"} Memasukkan ke antrean.`,
        footerText: ui.getFooter("music"),
      });
      sendReply(playlistPayload, true);
      if (!player.isPlaying && !player.isPaused) player.play();
      return;
    }

    const track = finalRes.tracks[0];
    track.info.requester = user;

    if (
      musicManager.isDuplicateFilterEnabled(guild.id) &&
      musicManager.isRecentDuplicate(guild.id, track)
    ) {
      const dupPayload = buildContainerV2({
        accentColorHex: ui.getColor("warning") || "#f59e0b",
        authorName: "HOSHINO MUSIC • SMART QUEUE",
        title: `${ui.getEmoji("mod_warn") || `${ui.getEmoji("warning") || "⚠️"}`} Lagu Terdeteksi Duplikat`,
        iconURL: track.info.image || client.user.displayAvatarURL(),
        description:
          "Lagu **" +
          track.info.title +
          "** oleh **" +
          track.info.author +
          "** sudah diputar baru-baru ini dalam 5 lagu terakhir di server ini!\n\n" +
          "Demi menjaga keragaman musik di channel suara, lagu tidak ditambahkan ke antrean.\n" +
          `${ui.getEmoji("ui_idea")} *Gunakan \`/music duplicates mode:off\` jika ingin mengizinkan pemutaran lagu berulang.*`,
        expression: "thinking",
        footerText: ui.getFooter("music"),
      });
      return sendReply(dupPayload, true);
    }

    // Siapkan intro DJ (TTS) untuk lagu pertama
    const canPlayDjIntro =
      !player ||
      (!player.isPlaying && !player.isPaused && player.queue.length === 0);

    let djIntro = null;
    if (isDjActive && canPlayDjIntro) {
      djIntro = await aiDjTrackService.prepareDjIntroTrack({
        poru,
        channel,
        user,
        trackInfo: track.info,
        guildId: guild.id,
        musicManager,
        memberVoice,
      });
    }

    // Jika Lavalink berhasil me-resolve stream HTTP intro (ttsTrack), putar langsung
    // lewat koneksi Lavalink yang sama (tanpa bentrok sesi @discordjs/voice).
    // Fallback ke VoiceManager native hanya bila ttsTrack tidak tersedia DAN Poru belum terhubung ke voice.
    const isPoruConnected = Boolean(
      player && (player.isConnected || player.isPlaying || player.isPaused),
    );
    if (
      djIntro &&
      !djIntro.ttsTrack &&
      (djIntro.audioBuffer || djIntro.localFilePath) &&
      !isPoruConnected
    ) {
      const VoiceManager = require("../../../src/managers/voiceManager");
      const { logger } = require("../../../src/managers/logger");

      const resolveVoiceChannel = () => {
        if (
          memberVoice &&
          typeof memberVoice === "object" &&
          memberVoice.guild
        ) {
          return memberVoice;
        }
        const channelId =
          typeof memberVoice === "string" ? memberVoice : memberVoice?.id;
        if (!channelId) return null;
        return guild.channels.cache.get(channelId) || null;
      };

      const voiceChannel = resolveVoiceChannel();

      if (!voiceChannel) {
        logger.warn(
          `[playEngine] Intro native dilewati: kanal suara tidak dapat di-resolve (memberVoice=${String(memberVoice)}).`,
        );
      } else {
        const introTimeoutMs = VoiceManager.computeIntroTimeoutMs({
          audioBuffer: djIntro.audioBuffer,
          filePath: djIntro.localFilePath,
          script: djIntro.script,
        });
        const introResult = await VoiceManager.playIntroClip({
          guildId: guild.id,
          voiceChannel,
          audioBuffer: djIntro.audioBuffer,
          filePath: djIntro.localFilePath,
          script: djIntro.script,
          timeoutMs: introTimeoutMs,
        });

        if (!introResult.success) {
          logger.warn(
            `[playEngine] Intro native gagal diputar (${introResult.reason || "unknown"}). Lanjut ke lagu utama.`,
          );
        } else {
          logger.info(
            `[playEngine] Intro native selesai diputar dalam ${introResult.durationMs || 0}ms.`,
          );
        }
      }
    }

    // Pastikan koneksi native sudah lepas sebelum Poru mengambil alih voice channel yang sama.
    const VoiceManagerCleanup = require("../../../src/managers/voiceManager");
    if (VoiceManagerCleanup.hasActiveConnection(guild.id)) {
      VoiceManagerCleanup.disconnect(guild.id);
      await new Promise((r) => setTimeout(r, 200));
    }

    const wasFreshPlayer = !player;
    ensurePlayer();

    const isFirstTrack =
      !player.isPlaying && !player.isPaused && player.queue.length === 0;

    // Lagu utama tidak perlu memicu pengumuman DJ lagi: intro sudah disiapkan.
    track.info.skipDj = true;

    if (djIntro && djIntro.ttsTrack && isFirstTrack) {
      player.queue.add(djIntro.ttsTrack);
      // Pada koneksi Lavalink baru, tunggu sebentar hingga voice UDP tersambung agar
      // awal ucapan Naura TTS tidak terpotong sebelum lagu utama dimulai.
      if (
        wasFreshPlayer &&
        !player.isConnected &&
        player.connection &&
        typeof player.on === "function"
      ) {
        const startWait = Date.now();
        while (
          !player.isConnected &&
          !(
            player.connection?.voice?.endpoint &&
            player.connection?.voice?.sessionId
          ) &&
          Date.now() - startWait < 1500
        ) {
          await new Promise((r) => setTimeout(r, 75));
        }
        const prebufferMs =
          typeof musicManager?.getPrebufferDelay === "function"
            ? musicManager.getPrebufferDelay()
            : 300;
        if (prebufferMs > 0) {
          await new Promise((r) => setTimeout(r, Math.min(500, prebufferMs)));
        }
      }
    }
    player.isIdle247 = false;
    player.aloneParked247 = false;
    if (player.standbyTimeout) {
      clearTimeout(player.standbyTimeout);
      player.standbyTimeout = null;
    }
    player.queue.add(track);
    if (!player.isPlaying && !player.isPaused) player.play();

    if (isFirstTrack) {
      if (deleteReply) deleteReply();
      return;
    }

    const trackPayload = buildContainerV2({
      accentColorHex: brandColor,
      title: brandEmoji + " " + track.info.title,
      iconURL: track.info.image || client.user.displayAvatarURL(),
      description:
        (ui.getEmoji("musicArtist") || "👤") +
        " **Artis:** `" +
        track.info.author +
        `\`\n${ui.getEmoji("naura_uptime") || "⏳"} **Durasi:** \`` +
        formatDuration(track.info.length) +
        "`",
      footerText: ui.getFooter("music"),
    });

    return sendReply(trackPayload, true);
  },
};
