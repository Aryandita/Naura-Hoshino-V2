"use strict";

const fs = require("node:fs");

const { logger } = require("../managers/logger");
const fishAudioService = require("./fishAudioService");
const aiDjManager = require("../managers/aiDjManager");

/**
 * Menyiapkan audio intro DJ untuk diputar lewat voice native Discord.
 *
 * Catatan arsitektur: intro TIDAK lagi diunggah ke Discord lalu di-resolve
 * sebagai track Lavalink. Jalur lama membebani node Lavalink dengan stream HTTP
 * tambahan dan sering gagal senyap (URL attachment kedaluwarsa / format tidak
 * didukung). Sekarang audio dikembalikan sebagai buffer/path lokal dan diputar
 * langsung oleh VoiceManager sebelum lagu utama.
 *
 * @param {Object} params
 * @param {Object} params.poru - Poru instance (tidak dipakai untuk intro, dipertahankan untuk kompatibilitas)
 * @param {Object} params.channel - Discord text channel
 * @param {Object} params.user - User requester
 * @param {Object} params.trackInfo - Track info object (title, author, etc)
 * @param {string} params.guildId - Guild ID
 * @param {Object} params.musicManager - MusicManager instance
 * @param {string} [params.memberVoice] - Voice channel id member
 * @returns {Promise<{audioBuffer: Buffer, localFilePath: string|null, script: string, classification: Object, messageId: string|null, genreKey: string}|null>}
 */
async function prepareDjIntroTrack({
  poru,
  channel,
  user,
  trackInfo,
  guildId,
  musicManager,
  memberVoice,
}) {
  // API key hanya dibutuhkan untuk sintesis runtime. Voice pack lokal tetap
  // bisa diputar tanpa kredensial, jadi jangan matikan intro sepenuhnya.
  const ttsAvailable = fishAudioService.isConfigured();
  if (!aiDjManager.isDjEnabled(guildId)) {
    return null;
  }

  if (!channel || typeof channel.send !== "function") {
    logger.warn(
      `[AiDjTrackService] Invalid channel object for guild ${guildId}`,
    );
    return null;
  }

  try {
    // Normalisasi: memberVoice bisa berupa objek channel atau string id.
    const voiceChannelId =
      typeof memberVoice === "string"
        ? memberVoice
        : memberVoice?.id ||
          musicManager.poru?.players?.get(guildId)?.voiceChannel;
    if (!voiceChannelId) return null;

    const lang = await aiDjManager.detectVoiceLanguage(
      musicManager,
      guildId,
      voiceChannelId,
    );

    let isOwner = false;
    let isPremium = false;
    let customName = null;
    let personaKey = "default";

    try {
      const env = require("../config/env");
      if (env.OWNER_IDS && env.OWNER_IDS.includes(String(user?.id))) {
        isOwner = true;
      }
    } catch (_) {}

    try {
      const cacheManager = require("../managers/cacheManager");
      const profile = await cacheManager.getUserProfile(user?.id);
      if (profile) {
        if (
          profile.isPremium &&
          (!profile.premiumUntil || new Date(profile.premiumUntil) > new Date())
        ) {
          isPremium = true;
        }
        if (profile.aiPersona?.name) {
          customName = String(profile.aiPersona.name).trim();
        }
      }
    } catch (_) {}

    try {
      const aiMemory = require("../ai/aiMemory");
      personaKey = await aiMemory.getUserPersona(user?.id);
    } catch (_) {}

    const isVipOrOwner = isOwner || isPremium;
    let addressedName;
    if (isVipOrOwner) {
      // Owner dan Pengguna Premium: sebutkan display name atau nama kustom dari dashboard
      const rawTargetName =
        customName ||
        user?.displayName ||
        user?.globalName ||
        user?.username ||
        "Sobat VIP";
      addressedName =
        String(rawTargetName).replace(/_+/g, " ").replace(/\s+/g, " ").trim() ||
        "Sobat VIP";
    } else if (typeof aiDjManager.getPersonaPronoun === "function") {
      // Pengguna Umum: gunakan kata ganti selaras dinamis dengan persona Naura (tanpa mengeja username mentah)
      addressedName = aiDjManager.getPersonaPronoun(personaKey, lang);
    } else {
      addressedName = lang === "en" ? "you" : "kamu";
    }

    const { script, classification } = aiDjManager.generateDjScript(
      trackInfo,
      addressedName,
      [],
      lang,
      {
        isPronoun: !isVipOrOwner,
        isVip: isVipOrOwner,
        customName,
        persona: personaKey,
      },
    );
    const genreKey = classification.genre;

    let audioBuffer = null;

    if (isVipOrOwner && ttsAvailable) {
      try {
        audioBuffer = await fishAudioService.getOrGeneratePremiumAudio(
          user.id,
          addressedName,
          script,
          { format: "mp3", latency: "low" },
        );
        if (audioBuffer) {
          logger.info(
            `[DjTrack] Using premium cached audio for ${addressedName}`,
          );
        }
      } catch (err) {
        logger.debug(
          `[DjTrack] Premium audio generation failed, falling back: ${err.message}`,
        );
      }
    }

    let localIntroPath = null;
    let isNewlyGenerated = false;

    // Personalisasi selalu mendapat prioritas: judul lagu, nama requester,
    // dan persona custom tidak boleh digantikan oleh voice line generik.
    if (!audioBuffer && ttsAvailable) {
      try {
        audioBuffer = await fishAudioService.generateSpeech(script, {
          format: "mp3",
          latency: "low",
          useLocal: false,
          genre: genreKey,
          lang,
          persona: personaKey,
          variant: 0,
        });
        isNewlyGenerated = Boolean(audioBuffer);
      } catch (ttsErr) {
        logger.debug(
          `[DjTrack] Runtime TTS gagal, mencoba voice pack lokal: ${ttsErr.message}`,
        );
      }
    }

    // Voice pack statis hanya fallback. Ia sengaja tidak memuat judul lagu atau
    // nama user, sehingga aman dipakai lintas track dan lintas requester.
    if (!audioBuffer) {
      try {
        const localPath = aiDjManager.getLocalDjAudioPath(
          genreKey,
          lang,
          0,
          personaKey,
        );
        if (localPath) {
          audioBuffer = fs.readFileSync(localPath);
          localIntroPath = localPath;
          logger.info(
            `[DjTrack] Using local voice pack for ${genreKey}/${personaKey}`,
          );
        }
      } catch (localErr) {
        logger.debug(
          `[DjTrack] Local voice pack unavailable: ${localErr.message}`,
        );
      }
    }

    if (!audioBuffer) return null;

    // R2: Simpan file audio intro ke folder lokal jika baru di-generate
    if (isNewlyGenerated) {
      try {
        if (typeof aiDjManager.saveLocalIntroAudio === "function") {
          localIntroPath = aiDjManager.saveLocalIntroAudio(
            audioBuffer,
            trackInfo.identifier || trackInfo.title,
          );
        }
        if (localIntroPath) {
          logger.info(
            `[AiDjTrackService] File audio intro lokal berhasil disimpan di: ${localIntroPath}`,
          );
        }
      } catch (saveErr) {
        logger.warn(
          `[AiDjTrackService] Gagal menyimpan file audio intro lokal: ${saveErr.message}`,
        );
      }
    }

    // Kirim kartu Now Playing/DJ ke teks channel beserta lampiran audio agar
    // Lavalink dapat memutar stream HTTP di koneksi voice yang sama tanpa konflik sesi.
    let messageId = null;
    let ttsTrack = undefined;
    try {
      const { AttachmentBuilder } = require("discord.js");
      const ui = require("../config/ui");
      const { buildContainerV2 } = require("../utils/NauraContainerBuilder");

      const safeScript = String(script || "")
        .replace(/_+/g, " ")
        .replace(/([*~`])/g, "\\$1")
        .trim();

      const speakPayload = buildContainerV2({
        accentColorHex: ui.getColor("primary") || "#FFB6C1",
        title: `${ui.getEmoji("ai_voice") || "🎙️"} Hoshino FM`,
        description: `> _"${safeScript}"_`,
        expression: "singing",
        footerText: ui.getFooter("music"),
      });

      if (audioBuffer) {
        speakPayload.files = [
          new AttachmentBuilder(audioBuffer, { name: "naura_dj_intro.mp3" }),
        ];
      }

      const speakMsg = await channel.send(speakPayload);
      messageId = speakMsg?.id || null;

      const attachmentUrl = speakMsg?.attachments?.first?.()?.url || null;
      if (attachmentUrl && poru && typeof poru.resolve === "function") {
        try {
          const ttsRes = await poru.resolve({
            query: attachmentUrl,
            requester: user,
          });
          if (
            ttsRes &&
            Array.isArray(ttsRes.tracks) &&
            ttsRes.tracks.length > 0
          ) {
            ttsTrack = ttsRes.tracks[0];
            ttsTrack.info.title = `🎙️ Naura DJ: ${String(genreKey || "pop").replace(/_+/g, " ")} Session`;
            ttsTrack.info.author = "Naura Hoshino";
            ttsTrack.info.originalSource = "http";
            ttsTrack.isTTS = true;
          }
        } catch (resolveErr) {
          logger.debug(
            `[AiDjTrackService] Resolve HTTP intro via Lavalink dilewati: ${resolveErr.message}`,
          );
        }
      }
    } catch (sendErr) {
      logger.debug(
        `[AiDjTrackService] Gagal mengirim kartu DJ: ${sendErr.message}`,
      );
    }

    return {
      audioBuffer,
      localFilePath: localIntroPath,
      ttsTrack,
      script,
      classification,
      messageId,
      genreKey,
    };
  } catch (err) {
    logger.warn(`[AiDjTrackService] Gagal generate TTS intro: ${err.message}`);
    return null;
  }
}

module.exports = { prepareDjIntroTrack };
