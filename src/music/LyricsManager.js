const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  Collection,
  MessageFlags,
} = require("discord.js");
const { buildContainerV2 } = require("../utils/NauraContainerBuilder");
const { logger } = require("../managers/logger");
const axios = require("axios");
const lyricsFinder = require("lyrics-finder");
const ui = require("../config/ui");
const env = require("../config/env");
const geminiClient = require("../ai/geminiClient");

class LyricsManager {
  constructor(client) {
    this.client = client;
    this.lyricsCache = new Collection();
  }

  clearLyrics(guildId) {
    const cache = this.lyricsCache.get(guildId);
    if (cache) {
      cache.stopped = true;
      if (cache.timeout) clearTimeout(cache.timeout);
      this.lyricsCache.delete(guildId);
    }
  }

  async fetchLyricsData(track) {
    let cleanTitle = track.info.title;
    let cleanArtist = track.info.author || "";

    // Pisahkan artis dan judul dari format "Artist - Song" (umum di YouTube)
    if (cleanTitle.includes(" - ")) {
      const parts = cleanTitle.split(" - ");
      cleanArtist = parts[0].trim();
      cleanTitle = parts[1].trim();
    }

    // Bersihkan suffix artis seperti " - Topic" atau VEVO
    cleanArtist = cleanArtist
      .replace(/\s*-\s*Topic/gi, "")
      .replace(/vevo/gi, "")
      .trim();

    // Hapus noise dalam tanda kurung/bracket
    cleanTitle = cleanTitle.replace(/(\(.*?\)|\[.*?\])/g, "").trim();

    const redisManager = require("../managers/redisManager");
    const cacheKey = `lyrics_${encodeURIComponent(cleanArtist)}_${encodeURIComponent(cleanTitle)}`;

    if (redisManager.isReady) {
      const cached = await redisManager.getCache(cacheKey);
      if (cached) return cached;
    }

    let result = null;

    // 1. Coba Musixmatch resmi jika API key tersedia di environment
    if (env.MUSIXMATCH_API_KEY) {
      try {
        const mmUrl = `https://api.musixmatch.com/ws/1.1/matcher.lyrics.get?apikey=${encodeURIComponent(env.MUSIXMATCH_API_KEY)}&q_track=${encodeURIComponent(cleanTitle)}&q_artist=${encodeURIComponent(cleanArtist)}`;
        const mmRes = await axios
          .get(mmUrl, { timeout: 4000 })
          .catch(() => null);
        const mmBody = mmRes?.data?.message?.body?.lyrics?.lyrics_body;
        if (mmBody && typeof mmBody === "string") {
          const cleanedMm = mmBody
            .split("******* This Lyrics is NOT for Commercial use *******")[0]
            .trim();
          if (cleanedMm) {
            result = { type: "plain", provider: "musixmatch", data: cleanedMm };
          }
        }
      } catch (e) {
        logger.debug(
          "[LyricsManager:fetchLyricsData] Musixmatch error: " +
            (e?.message || e),
        );
      }
    }

    // 2. Coba LRCLIB (Prioritas utama untuk lirik tersinkronisasi / Live Karaoke)
    try {
      const lrclibUrl = `https://lrclib.net/api/get?artist_name=${encodeURIComponent(cleanArtist)}&track_name=${encodeURIComponent(cleanTitle)}&duration=${Math.round(track.info.length / 1000)}`;
      const response = await axios
        .get(lrclibUrl, { timeout: 4000 })
        .catch(() => null);

      if (response && response.data) {
        if (response.data.syncedLyrics) {
          result = {
            type: "synced",
            provider: "lrclib",
            data: this.parseLRC(response.data.syncedLyrics),
          };
        } else if (!result && response.data.plainLyrics) {
          result = {
            type: "plain",
            provider: "lrclib",
            data: response.data.plainLyrics,
          };
        }
      }
    } catch (error) {
      logger.debug(
        "[LyricsManager:fetchLyricsData] Operasi audio/voice gagal: " +
          (error?.message || error),
      );
    }

    if (!result) {
      // Fallback 1: NPM lyrics-finder
      try {
        const nplLyrics = await lyricsFinder(cleanArtist, cleanTitle);
        if (nplLyrics) result = { type: "plain", data: nplLyrics };
      } catch (e) {
        logger.debug(
          "[LyricsManager:fetchLyricsData] Operasi audio/voice gagal: " +
            (e?.message || e),
        );
      }
    }

    if (!result && geminiClient.isAvailable()) {
      // Fallback 2: Gemini 2.5 Flash
      try {
        const prompt = `Tuliskan lirik lagu lengkap untuk "${cleanTitle}" oleh "${cleanArtist}". Balas HANYA teks lirik tanpa komentar. Jika tidak tahu, balas "NOT_FOUND".`;

        const aiResult = await geminiClient.generate({
          parts: [{ text: prompt }],
        });
        const aiText = (aiResult || "").trim();
        if (aiText && aiText !== "NOT_FOUND")
          result = { type: "plain", data: aiText };
      } catch (e) {
        logger.debug(
          "[LyricsManager:fetchLyricsData] Operasi audio/voice gagal: " +
            (e?.message || e),
        );
      }
    }

    if (result && redisManager.isReady) {
      await redisManager.setCache(cacheKey, result, 24 * 60 * 60); // Cache 24 jam
    }

    return result;
  }

  parseLRC(lrcContent) {
    const lines = lrcContent.split("\n");
    const timedLyrics = [];
    for (const line of lines) {
      const match = line.match(/\[(\d{2}):(\d{2}\.\d{2,3})\](.*)/);
      if (match) {
        const time = (parseInt(match[1]) * 60 + parseFloat(match[2])) * 1000;
        const text = match[3].trim();
        if (text) timedLyrics.push({ time, text });
      }
    }
    return timedLyrics;
  }

  // Fungsi format waktu (bantuan)
  formatDur(ms) {
    if (!ms || ms === 0 || !isFinite(ms)) return "0:00";
    const minutes = Math.floor(ms / 60000);
    const seconds = Math.floor((ms % 60000) / 1000);
    return `${minutes}:${seconds < 10 ? "0" : ""}${seconds}`;
  }

  truncateTextClean(text = "", maxLen = 110) {
    const str = String(text || "")
      .replace(/\s+/g, " ")
      .trim();
    if (str.length <= maxLen) return str;
    return `${str.slice(0, Math.max(1, maxLen - 3)).trim()}...`;
  }

  escapeLyricMarkdown(rawText = "") {
    const singleLine = String(rawText || "")
      .replace(/\s+/g, " ")
      .trim();
    if (!singleLine) return "";
    return singleLine
      .replace(/([*_~`|])/g, "\\$1")
      .replace(/^([#>\-+]+)/, "\\$1");
  }

  getInterpolatedPosition(player) {
    const basePos = Number(player?.position) || 0;
    const ts = Number(player?.timestamp) || 0;
    const isActivelyPlaying = Boolean(
      player?.isPlaying && !player?.isPaused && ts > 0,
    );
    const elapsed = isActivelyPlaying
      ? Math.max(0, Math.min(8000, Date.now() - ts))
      : 0;
    // Tambah offset buffer audio Discord (~350ms) agar baris lirik terasa sinkron
    return Math.max(0, basePos + elapsed + (isActivelyPlaying ? 350 : 0));
  }

  findActiveLyricIndex(timedLyrics, positionMs) {
    if (!Array.isArray(timedLyrics) || timedLyrics.length === 0) return -1;
    let activeIdx = -1;
    for (let i = 0; i < timedLyrics.length; i++) {
      if (positionMs >= timedLyrics[i].time) {
        activeIdx = i;
      } else {
        break;
      }
    }
    return activeIdx;
  }

  buildTrackHeaderMeta(track, modeLabel = "SPOTIFY LIVE LYRICS ENGINE") {
    const rawTitle = track?.info?.title || "Unknown Track";
    const shortTitle = this.truncateTextClean(rawTitle, 52);
    const rawArtist = track?.info?.author || "Tidak Diketahui";
    const shortArtist = this.truncateTextClean(rawArtist, 36);
    const rawSource = String(
      track?.info?.originalSource || track?.info?.sourceName || "Spotify",
    ).trim();
    const sourceKey = rawSource.toLowerCase();

    const spotifyBadge = ui.getEmoji("spotify") || "🎧";
    let sourceEmoji = spotifyBadge;
    let sourceLabel = "Spotify";
    if (sourceKey.includes("youtube")) {
      sourceEmoji = ui.getEmoji("youtube") || "▶️";
      sourceLabel = "YouTube";
    } else if (sourceKey.includes("soundcloud")) {
      sourceEmoji = ui.getEmoji("soundcloud") || "☁️";
      sourceLabel = "SoundCloud";
    } else if (rawSource) {
      sourceLabel = rawSource.charAt(0).toUpperCase() + rawSource.slice(1);
    }

    const artistEmoji = ui.getEmoji("musicArtist") || "🎙️";
    const uri = track?.info?.uri;
    const safeTitleDisplay =
      typeof uri === "string" && /^https?:\/\//i.test(uri)
        ? `[${this.escapeLyricMarkdown(shortTitle)}](${uri})`
        : this.escapeLyricMarkdown(shortTitle);

    return {
      authorName: modeLabel,
      title: `${spotifyBadge} ${safeTitleDisplay}\n-# ${artistEmoji} **${this.escapeLyricMarkdown(shortArtist)}** • ${sourceEmoji} ${sourceLabel}`,
      thumbnailUrl:
        track?.info?.artworkUrl ||
        track?.info?.image ||
        this.client?.user?.displayAvatarURL?.() ||
        null,
    };
  }

  renderLiveTimeline(currentMs, totalMs, barLength = 10) {
    const cur =
      typeof currentMs === "number" && isFinite(currentMs)
        ? Math.max(0, currentMs)
        : 0;
    const tot =
      typeof totalMs === "number" && isFinite(totalMs) && totalMs > 0
        ? totalMs
        : 0;

    const filledEmoji = ui.getEmoji("progressLineBefore") || "━";
    const dotEmoji = ui.getEmoji("progressDot") || "●";
    const emptyEmoji = ui.getEmoji("progressLineAfter") || "─";
    const hasCustomBar =
      filledEmoji.startsWith("<") &&
      dotEmoji.startsWith("<") &&
      emptyEmoji.startsWith("<");

    const buildSegments = (activeIdx) => {
      let bar = "";
      for (let i = 0; i < barLength; i++) {
        if (i < activeIdx) {
          bar += filledEmoji;
        } else if (i === activeIdx) {
          bar += dotEmoji;
        } else {
          bar += emptyEmoji;
        }
      }
      return bar;
    };

    if (tot === 0) {
      const standbyBar = hasCustomBar
        ? buildSegments(Math.floor(barLength / 2))
        : "━━━━●─────";
      return `\`${this.formatDur(cur)}\` ${standbyBar} \`0:00\``;
    }

    const progress = Math.min(Math.max(cur / tot, 0), 1);
    const activeIndex = Math.min(
      Math.floor(progress * barLength),
      barLength - 1,
    );
    const bar = buildSegments(activeIndex);
    return `\`${this.formatDur(cur)}\` ${bar} \`${this.formatDur(tot)}\``;
  }

  renderSyncedLyricsWindow(timedLyrics, activeIndex) {
    const musicNoteEmoji = ui.getEmoji("music_note") || "🎵";
    const lyricsEmoji = ui.getEmoji("musicLyrics") || "🎤";
    const activePointerEmoji = ui.getEmoji("nav_next") || "▶";

    if (activeIndex < 0 || !timedLyrics[activeIndex]) {
      return [
        `-# ${lyricsEmoji} *Menunggu vokal dimulai...*`,
        `-# ${musicNoteEmoji} *Lirik akan bergerak sinkron otomatis mengikuti audio lagu.*`,
      ].join("\n");
    }

    const linesText = [];

    // 1. Baris sebelumnya (2 baris redup & rata kiri)
    const startIndex = Math.max(0, activeIndex - 2);
    for (let i = startIndex; i < activeIndex; i++) {
      const cleaned = this.truncateTextClean(
        this.escapeLyricMarkdown(timedLyrics[i].text),
        115,
      );
      if (cleaned) {
        linesText.push(`-# ${cleaned}`);
      }
    }

    // 2. Baris aktif (blockquote anchor + H3 + ikon penunjuk kustom tanpa Unicode titik)
    const activeCleaned = this.truncateTextClean(
      this.escapeLyricMarkdown(timedLyrics[activeIndex].text),
      115,
    );
    if (activeCleaned) {
      linesText.push(`> ### ${activePointerEmoji} ${activeCleaned}`);
    } else {
      linesText.push(`> ### ${musicNoteEmoji} *Instrumental...*`);
    }

    // 3. Baris berikutnya (2 baris redup & konsisten rata kiri)
    const endIndex = Math.min(timedLyrics.length - 1, activeIndex + 2);
    for (let i = activeIndex + 1; i <= endIndex; i++) {
      const cleaned = this.truncateTextClean(
        this.escapeLyricMarkdown(timedLyrics[i].text),
        115,
      );
      if (cleaned) {
        linesText.push(`-# ${cleaned}`);
      }
    }

    return linesText.join("\n");
  }

  // Progress bar ala timeline Spotify (dipertahankan untuk kompatibilitas API & unit test)
  renderProgressBar(currentMs, totalMs, barLength = 14) {
    const cur =
      typeof currentMs === "number" && isFinite(currentMs)
        ? Math.max(0, currentMs)
        : 0;
    const tot =
      typeof totalMs === "number" && isFinite(totalMs) && totalMs > 0
        ? totalMs
        : 0;

    if (tot === 0) {
      return `${this.formatDur(cur)} ━━━━🟢━━━━ 0:00`;
    }

    const progress = Math.min(Math.max(cur / tot, 0), 1);
    const activeIndex = Math.min(
      Math.floor(progress * barLength),
      barLength - 1,
    );
    let bar = "";
    for (let i = 0; i < barLength; i++) {
      if (i === activeIndex) {
        bar += "🟢";
      } else {
        bar += "━";
      }
    }
    return `${this.formatDur(cur)} ${bar} ${this.formatDur(tot)}`;
  }

  async sendLyrics(interaction, manager, player, track, isEphemeral = false) {
    if (!interaction.deferred && !interaction.replied) {
      const options = isEphemeral ? { flags: MessageFlags.Ephemeral } : {};
      await interaction.deferReply(options).catch(() => {});
    }

    const lyricsObj = await this.fetchLyricsData(track);

    if (!lyricsObj) {
      const {
        buildErrorContainerV2,
      } = require("../utils/NauraContainerBuilder");
      const errPayload = buildErrorContainerV2({
        interaction,
        title: "Lirik Tidak Ditemukan",
        description: `${ui.getEmoji("error") || "❌"} Lirik tidak ditemukan di database global maupun memori AI untuk lagu ini.`,
        footerText: ui.getFooter("music"),
      });
      return interaction.editReply(errPayload).catch(() => {});
    }

    if (lyricsObj.type === "synced" && player) {
      return this.startLiveLyrics(
        interaction,
        player,
        track,
        lyricsObj.data,
        true,
      );
    }

    return this.sendPagedLyrics(interaction, player, track, lyricsObj.data);
  }

  // ==========================================
  // 📖 MODE PAGED LYRICS (BEAUTIFIED)
  // ==========================================
  async sendPagedLyrics(interaction, player, track, textData) {
    try {
      let plainText = "Lirik tidak dapat diproses.";

      if (typeof textData === "string") plainText = textData;
      else if (textData && typeof textData.data === "string")
        plainText = textData.data;
      else if (Array.isArray(textData)) plainText = textData.join("\n");
      else if (textData) plainText = String(textData);

      const lines = plainText.split("\n").filter((l) => l.trim() !== "");
      const pages = [];

      for (let i = 0; i < lines.length; i += 25) {
        pages.push(lines.slice(i, i + 25).join("\n"));
      }

      if (pages.length === 0) pages.push("Lirik kosong atau tidak terbaca.");

      let current = 0;
      const headerMeta = this.buildTrackHeaderMeta(
        track,
        "SPOTIFY LYRICS VIEWER",
      );
      const pagedBodyIntro = `-# ${ui.getEmoji("ui_stopwatch") || "⏱️"} **Durasi:** \`${this.formatDur(track.info.length)}\` • **Halaman Lengkap**\n\n`;

      const buildPagePayload = (pageIndex) => {
        const description = pagedBodyIntro + pages[pageIndex];

        const hasPrev = pageIndex > 0;
        const hasNext = pageIndex < pages.length - 1;

        const rowButtons = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId("lyrics_prev")
            .setLabel("Sebelumnya")
            .setEmoji(ui.parseEmoji(ui.getEmoji("nav_prev")) || { name: "◀️" })
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(!hasPrev),
          new ButtonBuilder()
            .setCustomId("lyrics_next")
            .setLabel("Selanjutnya")
            .setEmoji(ui.parseEmoji(ui.getEmoji("nav_next")) || { name: "▶️" })
            .setStyle(ButtonStyle.Primary)
            .setDisabled(!hasNext),
        );

        return buildContainerV2({
          accentColorHex: "#1DB954",
          authorName: `${headerMeta.authorName} • Hal ${pageIndex + 1}/${pages.length}`,
          title: headerMeta.title,
          iconURL:
            headerMeta.thumbnailUrl ||
            interaction.client.user.displayAvatarURL(),
          description,
          buttonsRow: pages.length > 1 ? [rowButtons] : null,
          footerText: `Lirik Lagu Penuh • Spotify & Musixmatch Engine`,
        });
      };

      const msg = await interaction.editReply(buildPagePayload(current));

      // Collector tombol navigasi halaman (5 menit)
      if (pages.length > 1 && msg) {
        const collector = msg.createMessageComponentCollector({
          time: 5 * 60 * 1000,
        });

        collector.on("collect", async (btnInteraction) => {
          if (btnInteraction.user.id !== interaction.user.id) {
            return btnInteraction.reply({
              content: `${ui.getEmoji("ui_cross") || "❌"} Hanya pengirim yang bisa menavigasi halaman ini.`,
              flags: MessageFlags.Ephemeral,
            });
          }

          if (btnInteraction.customId === "lyrics_prev")
            current = Math.max(0, current - 1);
          if (btnInteraction.customId === "lyrics_next")
            current = Math.min(pages.length - 1, current + 1);

          await btnInteraction
            .update(buildPagePayload(current))
            .catch(() => {});
        });

        collector.on("end", () => {
          interaction
            .editReply(
              buildContainerV2({
                accentColorHex: "#1DB954",
                authorName: `${headerMeta.authorName} • Hal ${current + 1}/${pages.length}`,
                title: headerMeta.title,
                iconURL:
                  headerMeta.thumbnailUrl ||
                  interaction.client.user.displayAvatarURL(),
                description: pagedBodyIntro + pages[current],
                footerText: ui.getFooter("music"),
              }),
            )
            .catch(() => {});
        });
      }
    } catch (error) {
      logger.error("Error in sendPagedLyrics:", error);
    }
  }

  buildLiveLyricsPayload({
    interaction,
    player,
    track,
    timedLyrics,
    activeIndex = -1,
    positionMs = 0,
    controlsRow,
  }) {
    const headerMeta = this.buildTrackHeaderMeta(
      track,
      "SPOTIFY LIVE LYRICS ENGINE",
    );
    const lyricsBody = this.renderSyncedLyricsWindow(timedLyrics, activeIndex);
    const timelineText = this.renderLiveTimeline(
      positionMs,
      track.info.length,
      10,
    );
    const statusBadge = player?.isPaused
      ? `-# ${ui.getEmoji("music_pause") || "⏸️"} *Pemutaran dijeda*\n`
      : "";

    return buildContainerV2({
      accentColorHex: "#1DB954",
      authorName: headerMeta.authorName,
      title: headerMeta.title,
      iconURL:
        headerMeta.thumbnailUrl ||
        interaction.client?.user?.displayAvatarURL?.(),
      description: lyricsBody,
      bodySections: [`${statusBadge}${timelineText}`],
      buttonsRow: controlsRow ? [controlsRow] : null,
      footerText: `Disinkronkan secara real-time • Spotify & Musixmatch Engine`,
    });
  }

  // ==========================================
  // SPOTIFY LIVE LYRICS (SYNCED KARAOKE)
  // ==========================================
  async startLiveLyrics(
    interaction,
    player,
    track,
    timedLyrics,
    isEdit = false,
  ) {
    try {
      if (!timedLyrics || timedLyrics.length === 0) {
        return this.sendPagedLyrics(
          interaction,
          player,
          track,
          "Lirik sinkron tidak tersedia.",
        );
      }

      const sortedLyrics = [...timedLyrics].sort((a, b) => a.time - b.time);

      const buildControls = () =>
        new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId("lyrics_live_sync")
            .setLabel("Sinkron Ulang")
            .setEmoji(
              ui.parseEmoji(ui.getEmoji("ui_refresh")) || { name: "🔄" },
            )
            .setStyle(ButtonStyle.Secondary),
          new ButtonBuilder()
            .setCustomId("lyrics_live_full")
            .setLabel("Lirik Lengkap")
            .setEmoji(ui.parseEmoji(ui.getEmoji("ui_notes")) || { name: "📄" })
            .setStyle(ButtonStyle.Secondary),
          new ButtonBuilder()
            .setCustomId("lyrics_live_stop")
            .setLabel("Tutup")
            .setEmoji(ui.parseEmoji(ui.getEmoji("musicStop")) || { name: "⏹️" })
            .setStyle(ButtonStyle.Danger),
        );

      const initialPos = this.getInterpolatedPosition(player);
      const initialIndex = this.findActiveLyricIndex(sortedLyrics, initialPos);
      const initialPayload = this.buildLiveLyricsPayload({
        interaction,
        player,
        track,
        timedLyrics: sortedLyrics,
        activeIndex: initialIndex,
        positionMs: initialPos,
        controlsRow: buildControls(),
      });

      const msg = isEdit
        ? await interaction.editReply(initialPayload)
        : await interaction.reply({ ...initialPayload, withResponse: true });
      const targetMsg = msg?.resource?.message || msg;

      // 1. Bersihkan sisa timer lama
      this.clearLyrics(player.guildId);

      // 2. Daftarkan ke cache agar mesin bisa berjalan
      const sessionState = { timeout: null, stopped: false };
      this.lyricsCache.set(player.guildId, sessionState);

      // 3. Simpan ID agar otomatis terhapus saat lagu selesai
      player.lyricsMessageId = targetMsg?.id || null;

      let lastRenderedIndex = initialIndex;
      let lastEditAt = Date.now();
      let lastPausedState = Boolean(player.isPaused);

      const update = async (force = false) => {
        if (sessionState.stopped || !this.lyricsCache.has(player.guildId))
          return;
        if (
          player.currentTrack &&
          track &&
          player.currentTrack.info.uri !== track.info.uri
        ) {
          this.clearLyrics(player.guildId);
          return;
        }

        const currentPos = this.getInterpolatedPosition(player);
        const index = this.findActiveLyricIndex(sortedLyrics, currentPos);
        const isPausedNow = Boolean(!player.isPlaying || player.isPaused);
        const now = Date.now();

        const indexChanged = index !== lastRenderedIndex;
        const pauseChanged = isPausedNow !== lastPausedState;
        const periodicRefreshDue = !isPausedNow && now - lastEditAt >= 3000;
        const minEditGapMet = now - lastEditAt >= 1200;

        if (
          force ||
          ((indexChanged || pauseChanged || periodicRefreshDue) &&
            minEditGapMet)
        ) {
          lastRenderedIndex = index;
          lastPausedState = isPausedNow;
          lastEditAt = now;

          const updatedPayload = this.buildLiveLyricsPayload({
            interaction,
            player,
            track,
            timedLyrics: sortedLyrics,
            activeIndex: index,
            positionMs: currentPos,
            controlsRow: buildControls(),
          });

          if (targetMsg && typeof targetMsg.edit === "function") {
            await targetMsg.edit(updatedPayload).catch(() => {});
          }
        }

        if (sessionState.stopped || !this.lyricsCache.has(player.guildId))
          return;

        let delayMs = 1000;
        if (!isPausedNow) {
          const nextEntry = sortedLyrics[index + 1];
          if (nextEntry) {
            const msUntilNext = nextEntry.time - currentPos;
            delayMs = Math.max(900, Math.min(2500, msUntilNext));
          } else {
            delayMs = 2500;
          }
        }

        sessionState.timeout = setTimeout(() => update(false), delayMs);
        if (sessionState.timeout.unref) sessionState.timeout.unref();
      };

      // 4. Pasang collector interaktif tombol Spotify (15 menit)
      if (
        targetMsg &&
        typeof targetMsg.createMessageComponentCollector === "function"
      ) {
        const collector = targetMsg.createMessageComponentCollector({
          time: 15 * 60 * 1000,
        });

        collector.on("collect", async (btn) => {
          if (btn.user.id !== interaction.user.id) {
            return btn.reply({
              content: `${ui.getEmoji("ui_cross") || "❌"} Hanya pengguna yang meminta lirik yang dapat mengontrol tampilan ini.`,
              flags: MessageFlags.Ephemeral,
            });
          }

          if (btn.customId === "lyrics_live_stop") {
            sessionState.stopped = true;
            this.clearLyrics(player.guildId);
            collector.stop("user_closed");
            const closedMeta = this.buildTrackHeaderMeta(
              track,
              "SPOTIFY LIVE LYRICS",
            );
            return btn
              .update(
                buildContainerV2({
                  accentColorHex: "#6B7280",
                  authorName: closedMeta.authorName,
                  iconURL:
                    closedMeta.thumbnailUrl ||
                    interaction.client.user.displayAvatarURL(),
                  title: `${ui.getEmoji("musicStop") || "⏹️"} Sesi Lirik Ditutup`,
                  description: `Tampilan Spotify Live Lyrics untuk lagu **${this.escapeLyricMarkdown(track.info.title)}** telah dihentikan.`,
                  footerText: ui.getFooter("music"),
                }),
              )
              .catch(() => {});
          }

          if (btn.customId === "lyrics_live_full") {
            sessionState.stopped = true;
            this.clearLyrics(player.guildId);
            collector.stop("switched_to_paged");
            await btn.deferUpdate().catch(() => {});
            const fullPlain = sortedLyrics.map((l) => l.text).join("\n");
            return this.sendPagedLyrics(interaction, player, track, fullPlain);
          }

          if (btn.customId === "lyrics_live_sync") {
            await btn.deferUpdate().catch(() => {});
            return update(true);
          }
        });
      }

      sessionState.timeout = setTimeout(() => update(false), 1200);
      if (sessionState.timeout.unref) sessionState.timeout.unref();
    } catch (error) {
      logger.error("Error in startLiveLyrics:", error);
    }
  }
}

module.exports = LyricsManager;
