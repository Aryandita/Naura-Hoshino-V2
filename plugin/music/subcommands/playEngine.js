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

const DEFAULT_PLAY_TIMEOUTS = Object.freeze({
  db247Ms: 3000,
  resolveMs: 15000,
  spotifyPlaylistResolveMs: 25000,
  fallbackResolveMs: 8000,
  djIntroMs: 12000,
});

function withTimeout(promise, ms, label = "Operation") {
  const timeoutMs = Number(ms);
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    return Promise.resolve(promise);
  }
  let timer = null;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error(`${label} timed out after ${timeoutMs}ms`);
      err.code = "ETIMEDOUT";
      err.isTimeout = true;
      reject(err);
    }, timeoutMs);
    if (timer.unref) timer.unref();
  });
  return Promise.race([Promise.resolve(promise), timeoutPromise]).finally(
    () => {
      if (timer) clearTimeout(timer);
    },
  );
}

function isTimeoutOrNodeError(err) {
  if (!err) return false;
  if (err.isTimeout || err.code === "ETIMEDOUT" || err.code === "ABORT_ERR") {
    return true;
  }
  const msg = String(err.message || err || "");
  return /timed out|timeout|no nodes are available|not activated|init poru/i.test(
    msg,
  );
}

function isNodeUnavailableError(err) {
  if (!err) return false;
  const msg = String(err.message || err || "");
  return /no nodes are available|not activated|init poru/i.test(msg);
}

function hasConnectedLavalinkNode(poru) {
  if (!poru?.nodes || typeof poru.nodes.values !== "function") return true;
  if (poru.nodes.size === 0) return true;
  for (const candidate of poru.nodes.values()) {
    if (candidate && Boolean(candidate.isConnected ?? candidate.connected)) {
      return true;
    }
  }
  return false;
}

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
    const { logger } = require("../../../src/managers/logger");
    const timeouts = {
      ...DEFAULT_PLAY_TIMEOUTS,
      ...(ctx._timeouts || {}),
    };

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

    if (poru?.isActivated === false) {
      if (client?.isReady?.() && typeof poru.init === "function") {
        Promise.resolve(poru.init(client)).catch((err) => {
          logger.warn(
            `[playEngine] Auto-init Poru gagal: ${err?.message || err}`,
          );
        });
      }
      const errPayload = buildErrorContainerV2({
        title: "Server Audio Sedang Menyiapkan Diri",
        description:
          eError +
          " | Sistem audio baru saja menyala dan sedang menghubungkan ke node Lavalink. Silakan coba beberapa detik lagi!",
        footerText: ui.getFooter("music"),
      });
      return sendReply(errPayload, true);
    }

    if (
      poru?.nodes &&
      typeof poru.nodes.values === "function" &&
      poru.nodes.size > 0 &&
      !hasConnectedLavalinkNode(poru)
    ) {
      logger.warn(
        `[playEngine] Tidak ada node Lavalink yang terhubung untuk guild ${guild.id} (total node: ${poru.nodes.size}).`,
      );
      const errPayload = buildErrorContainerV2({
        title: "Server Audio Sedang Menghubungkan Ulang",
        description:
          eError +
          " | Semua node server audio sedang offline atau mencoba terhubung ulang. Mohon coba beberapa saat lagi!",
        footerText: ui.getFooter("music"),
      });
      return sendReply(errPayload, true);
    }

    const VoiceManager = require("../../../src/managers/voiceManager");
    if (VoiceManager.hasActiveConnection(guild.id)) {
      await VoiceManager.yieldToMusic(guild.id);
    }

    let isServer247 = false;
    if (player?.destroyed) {
      poru.players?.delete?.(guild.id);
      player = null;
      ctx.player = null;
    }
    if (player) {
      isServer247 = is247Active(musicManager, player);
    } else {
      isServer247 = await withTimeout(
        isGuild247Enabled(musicManager, null, guild.id),
        timeouts.db247Ms,
        "isGuild247Enabled",
      ).catch(() => false);
    }

    // Catatan: koneksi Poru sengaja DITUNDA sampai intro native selesai.
    // Satu bot hanya boleh punya satu koneksi voice per guild; kalau Poru
    // sudah join lebih dulu, voice native tidak bisa memutar intro.
    const ensurePlayer = () => {
      if (player && player.destroyed) {
        poru.players?.delete?.(guild.id);
        player = null;
      }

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
      } else {
        const botVoiceChannelId =
          guild?.members?.me?.voice !== undefined
            ? guild.members.me.voice.channelId
            : undefined;
        const needsReconnect =
          player.isConnected === false ||
          (guild?.members?.me?.voice !== undefined &&
            botVoiceChannelId !== memberVoice.id);

        if (needsReconnect && typeof player.connect === "function") {
          player.voiceChannel = memberVoice.id;
          player.textChannel = channel.id;
          player.connect({
            guildId: guild.id,
            voiceChannel: memberVoice.id,
            textChannel: channel.id,
            deaf: true,
            mute: Boolean(player.mute),
          });
        }
        if (isServer247) {
          syncPlayer247Flags(musicManager, player, true);
        }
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

    const isSpotifyCollection =
      /open\.spotify\.com\/(?:intl-[a-z-]{2,7}\/)?(?:album|playlist|artist)\//i.test(
        finalQuery,
      ) || /^spotify:(?:album|playlist|artist):/i.test(finalQuery);
    const primaryResolveTimeoutMs = isSpotifyCollection
      ? timeouts.spotifyPlaylistResolveMs
      : timeouts.resolveMs;

    let res = null;
    let hadTimeoutOrNodeError = false;
    try {
      res = await withTimeout(
        resolveSpotifyQuery(poru, finalQuery, user),
        primaryResolveTimeoutMs,
        `Resolve "${finalQuery}"`,
      );
    } catch (err) {
      if (isTimeoutOrNodeError(err)) {
        hadTimeoutOrNodeError = true;
      }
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
      r.loadType === "LOAD_FAILED" ||
      r.loadType === "error";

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
          const fallbackRes = await withTimeout(
            poru.resolve({
              query: fallbackSource + ":" + cleanRawQuery,
              requester: user,
            }),
            timeouts.fallbackResolveMs,
            `Fallback resolve (${fallbackSource})`,
          );
          if (!isResEmpty(fallbackRes)) {
            finalRes = fallbackRes;
            break;
          }
        } catch (fbErr) {
          if (isTimeoutOrNodeError(fbErr)) {
            hadTimeoutOrNodeError = true;
          }
          if (isNodeUnavailableError(fbErr)) {
            break;
          }
        }
      }
    } else if (isDirectLink && isResEmpty(finalRes)) {
      // Link langsung bisa gagal karena bot detection YouTube. Cari padanan
      // judulnya di SoundCloud sebelum menyerah.
      try {
        const ytIdMatch = finalQuery.match(/(?:v=|\/)([0-9A-Za-z_-]{11})/);
        const fallbackQuery = ytIdMatch ? ytIdMatch[1] : query;

        logger.info(
          `[playEngine] Link langsung gagal (${finalRes?.loadType || "unknown"}). Mengalihkan ke SoundCloud: "${fallbackQuery}".`,
        );

        const scRes = await withTimeout(
          poru.resolve({
            query: `scsearch:${fallbackQuery}`,
            requester: user,
          }),
          timeouts.fallbackResolveMs,
          "SoundCloud fallback resolve",
        );
        if (!isResEmpty(scRes)) {
          finalRes = scRes;
        }
      } catch (scErr) {
        if (isTimeoutOrNodeError(scErr)) {
          hadTimeoutOrNodeError = true;
        }
      }
    }

    if (
      !finalRes ||
      !finalRes.tracks ||
      finalRes.tracks.length === 0 ||
      finalRes.loadType === "empty" ||
      finalRes.loadType === "NO_MATCHES" ||
      finalRes.loadType === "LOAD_FAILED" ||
      finalRes.loadType === "error"
    ) {
      const errPayload = hadTimeoutOrNodeError
        ? buildErrorContainerV2({
            title: "Server Audio Tidak Merespons",
            description:
              eError +
              " | Server audio membutuhkan waktu terlalu lama atau sedang sibuk. Silakan coba lagi sebentar!",
            footerText: ui.getFooter("music"),
          })
        : buildErrorContainerV2({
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
      try {
        ensurePlayer();
      } catch (connErr) {
        logger.warn(
          `[playEngine] Gagal bergabung ke Voice Channel (playlist): ${connErr?.message || connErr}`,
        );
        const errPayload = buildErrorContainerV2({
          title: "Gagal Masuk Voice Channel",
          description:
            eError +
            " | Naura gagal terhubung ke Voice Channel atau server audio sedang offline.",
          footerText: ui.getFooter("music"),
        });
        return sendReply(errPayload, true);
      }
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
      if (!player.isPlaying && !player.isPaused) {
        try {
          await Promise.resolve(player.play());
        } catch (playErr) {
          logger.warn(
            `[playEngine] Gagal memulai playback playlist di guild ${guild.id}: ${playErr?.message || playErr}`,
          );
          const errPayload = buildErrorContainerV2({
            title: "Gagal Memutar Audio",
            description:
              eError +
              " | Terjadi kendala saat memulai pemutaran playlist. Coba lagi sebentar ya!",
            footerText: ui.getFooter("music"),
          });
          return sendReply(errPayload, true);
        }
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
      return sendReply(playlistPayload, true);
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
      player.destroyed ||
      (!player.isPlaying &&
        !player.isPaused &&
        (!player.queue || player.queue.length === 0));

    let djIntro = null;
    if (isDjActive && canPlayDjIntro) {
      try {
        djIntro = await withTimeout(
          aiDjTrackService.prepareDjIntroTrack({
            poru,
            channel,
            user,
            trackInfo: track.info,
            guildId: guild.id,
            musicManager,
            memberVoice,
          }),
          timeouts.djIntroMs,
          "prepareDjIntroTrack",
        );
      } catch (djErr) {
        logger.warn(
          `[playEngine] Intro DJ dilewati karena gagal/timeout (${djErr?.message || djErr}). Lanjut masuk VC & putar lagu.`,
        );
        djIntro = null;
      }
    }

    // Jika Lavalink berhasil me-resolve stream HTTP intro (ttsTrack), putar langsung
    // lewat koneksi Lavalink yang sama (tanpa bentrok sesi @discordjs/voice).
    // Fallback ke VoiceManager native hanya bila ttsTrack tidak tersedia DAN Poru belum terhubung ke voice.
    const isPoruConnected = Boolean(
      player &&
      !player.destroyed &&
      (player.isConnected || player.isPlaying || player.isPaused),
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

    const wasFreshPlayer = !player || Boolean(player.destroyed);
    try {
      ensurePlayer();
    } catch (connErr) {
      logger.warn(
        `[playEngine] Gagal bergabung ke Voice Channel di guild ${guild.id}: ${connErr?.message || connErr}`,
      );
      const errPayload = buildErrorContainerV2({
        title: "Gagal Masuk Voice Channel",
        description:
          eError +
          " | Naura gagal terhubung ke Voice Channel atau server audio sedang offline.",
        footerText: ui.getFooter("music"),
      });
      return sendReply(errPayload, true);
    }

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
    if (!player.isPlaying && !player.isPaused) {
      try {
        await Promise.resolve(player.play());
      } catch (playErr) {
        logger.warn(
          `[playEngine] Gagal memulai playback di guild ${guild.id}: ${playErr?.message || playErr}`,
        );
        const errPayload = buildErrorContainerV2({
          title: "Gagal Memutar Audio",
          description:
            eError +
            " | Terjadi kendala saat memulai pemutaran musik. Coba lagi sebentar ya!",
          footerText: ui.getFooter("music"),
        });
        return sendReply(errPayload, true);
      }
    }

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
