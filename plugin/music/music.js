"use strict";

/**
 * 🎵 Music Command Router - Naura Hoshino V2
 * -------------------------------------------
 * Main router for all music-related commands and subcommands.
 * Handles both slash commands and prefix commands with unified logic.
 *
 * Subcommand Groups:
 * - Playback: play, pause, resume, skip, stop, queue, nowplaying
 * - Controls: volume, seek, sleep, loop, shuffle
 * - Features: lyrics, filter, playlist, dedicate, party
 * - Settings: audio, dj, 247, duplicates
 * - Stats: profile, wrapped, aura
 *
 * Features:
 * - Dynamic subcommand registration from separate modules
 * - Voice channel validation with exceptions
 * - Playlist management detection
 * - Autocomplete support for music search
 * - Prefix command compatibility
 *
 * @module plugin/music/music
 */

const { SlashCommandBuilder, MessageFlags } = require("discord.js");
const ui = require("../../src/config/ui");
const env = require("../../src/config/env");
const { logger } = require("../../src/managers/logger");
const {
  buildContainerV2,
  buildErrorContainerV2,
} = require("../../src/utils/NauraContainerBuilder");
const { cleanArtistName } = require("../../src/music/spotifyResolver");
const { formatDuration } = require("./helpers/musicShared");

// ============================================================================
// SUBCOMMAND REGISTRATION
// ============================================================================

/** @type {Map<string, Function>} Registered subcommand handlers */
const subcommands = new Map();

/**
 * Register subcommand handlers from a module.
 * @param {object} mod - Module with exported handler functions
 */
const registerSubcommands = (mod) => {
  for (const [name, fn] of Object.entries(mod)) {
    subcommands.set(name, fn);
  }
};

// Register all subcommand modules
registerSubcommands(require("./subcommands/profileStats"));
registerSubcommands(require("./subcommands/playEngine"));
registerSubcommands(require("./subcommands/playbackControls"));
registerSubcommands(require("./subcommands/playlistEngine"));
registerSubcommands(require("./subcommands/musicFeatures"));

// ============================================================================
// VOICE CHANNEL VALIDATION
// ============================================================================

/** Subcommands that don't require voice channel connection */
const NO_VOICE_NEEDED = [
  "profile",
  "aura",
  "wrapped",
  "audio",
  "quality",
  "cluster",
];

/**
 * Check if subcommand is playlist management (no voice needed).
 * @param {string} subcommand - Subcommand name
 * @param {object} args - Command arguments
 * @returns {boolean} True if playlist management
 */
function isPlaylistManagement(subcommand, args) {
  const playlistCommands = ["myplaylist", "delete", "deleteplaylist", "save"];
  if (playlistCommands.includes(subcommand)) return true;

  if (subcommand === "playlist") {
    const aksi = args?.aksi;
    const query = args?.query?.toLowerCase();
    return (
      aksi === "list" ||
      aksi === "delete" ||
      aksi === "save" ||
      (!aksi && !query) ||
      query?.startsWith("delete ") ||
      query?.startsWith("hapus ") ||
      query?.startsWith("save ") ||
      query?.startsWith("simpan ")
    );
  }

  return false;
}

// ============================================================================
// MAIN MUSIC LOGIC
// ============================================================================

/**
 * Execute music command logic with context validation.
 * @param {object} client - Discord client
 * @param {object} user - User object
 * @param {object} member - Guild member
 * @param {object} guild - Guild object
 * @param {object} channel - Channel object
 * @param {string} subcommand - Subcommand name
 * @param {object} args - Command arguments
 * @param {Function} sendReply - Reply function
 * @param {boolean} isSlash - Is slash command
 * @param {Function} deleteReply - Delete reply function
 * @returns {Promise<any>}
 */
async function runMusicLogic(
  client,
  user,
  member,
  guild,
  channel,
  subcommand,
  args,
  sendReply,
  isSlash,
  deleteReply,
  interaction = null,
) {
  const poru = client.musicManager.poru;
  const musicManager = client.musicManager;
  const memberVoice = member?.voice?.channel;
  const eError = ui.getEmoji("error") || "❌";

  let existingPlayer = poru.players.get(guild.id);
  if (existingPlayer?.destroyed) {
    poru.players.delete?.(guild.id);
    existingPlayer = null;
  }

  // Build context object for subcommand handlers
  const ctx = {
    client,
    user,
    member,
    guild,
    channel,
    subcommand,
    args,
    sendReply,
    isSlash,
    deleteReply,
    poru,
    musicManager,
    memberVoice,
    player: existingPlayer || null,
    interaction,
  };

  // Handle voteskip special case
  if (subcommand === "skip" && args?.vote) {
    const voteHandler = subcommands.get("voteskip");
    if (voteHandler) return voteHandler(ctx);
  }

  // Validate voice channel (unless exempt)
  const isPlaylistMgmt = isPlaylistManagement(subcommand, args);
  if (!NO_VOICE_NEEDED.includes(subcommand) && !isPlaylistMgmt) {
    if (!memberVoice) {
      const errPayload = buildErrorContainerV2({
        title: "Koneksi Gagal",
        description: `${eError} | Anda harus berada di dalam Voice Channel terlebih dahulu!`,
        footerText: ui.getFooter("music"),
      });
      return sendReply(errPayload, true);
    }

    if (
      ctx.player &&
      guild?.members?.me?.voice !== undefined &&
      !guild.members.me.voice.channelId &&
      !ctx.player.isPlaying &&
      !ctx.player.isPaused
    ) {
      poru.players.delete?.(guild.id);
      ctx.player = null;
    }

    if (ctx.player && ctx.player.voiceChannel !== memberVoice.id) {
      const errPayload = buildErrorContainerV2({
        title: "Voice Channel Berbeda",
        description: `${eError} | Naura sedang aktif di Voice Channel lain.`,
        footerText: ui.getFooter("music"),
      });
      return sendReply(errPayload, true);
    }
  }

  // Get and execute subcommand handler
  const handler = subcommands.get(subcommand);
  if (!handler) {
    const errPayload = buildErrorContainerV2({
      title: "Perintah Salah",
      description: `${eError} | Perintah tidak dikenali.`,
      footerText: ui.getFooter("music"),
    });
    return sendReply(errPayload, true);
  }

  return handler(ctx);
}

// ============================================================================
// AUTOCOMPLETE HANDLER
// ============================================================================

/**
 * Handle autocomplete for music search queries.
 * Provides intelligent suggestions based on input and search engine.
 * @param {object} interaction - Discord interaction
 * @returns {Promise<void>}
 */
async function handleAutocomplete(interaction) {
  const {
    getCached,
    setCache,
    choice,
    safeRespond,
    respondWithFallback,
    truncateLabel,
  } = require("../../src/utils/autocompleteHelper");

  const focusedValue = interaction.options.getFocused();

  // Handle Spotify links
  if (focusedValue.match(/^(https?:\/\/)?(open\.)?spotify\.com\//)) {
    return safeRespond(interaction, [
      choice("🎧 [Spotify Link] Tekan Enter untuk memutar", focusedValue),
    ]);
  }

  // Handle direct URLs
  if (focusedValue.match(/^https?:\/\//)) {
    return safeRespond(interaction, [
      choice("🔗 [Direct URL] Tekan Enter untuk memutar link", focusedValue),
    ]);
  }

  // Handle empty input
  if (!focusedValue || focusedValue.trim().length === 0) {
    return respondWithFallback(interaction, "");
  }

  // Clean query from search engine prefix
  const cleanQuery = focusedValue
    .replace(
      /^(sc:|ytm:|yt:|spsearch:|ytsearch:|scsearch:|ytmsearch:|amsearch:)/,
      "",
    )
    .trim();

  const fallbackChoice = {
    name: `🔎 Cari: ${truncateLabel(cleanQuery, 85)}`,
    value:
      (cleanQuery.length > 100 ? cleanQuery.substring(0, 100) : cleanQuery) ||
      focusedValue.substring(0, 100),
  };

  try {
    const manager = interaction.client.musicManager;
    if (!manager || !manager._poru) {
      return respondWithFallback(interaction, cleanQuery);
    }

    const poru = manager._poru;
    const defaultEngine = env.MUSIC_DEFAULT_SEARCH || "ytsearch";

    // Show hints for short queries
    if (cleanQuery.length < 2) {
      const hints = [];
      const activePlayer = poru.players?.get(interaction.guildId);
      if (activePlayer && activePlayer.currentTrack) {
        const ct = activePlayer.currentTrack.info;
        const nowUri = ct.uri || `${defaultEngine}:${ct.title} ${ct.author}`;
        hints.push(
          choice(`🎵 Sedang diputar: ${ct.title} - ${ct.author}`, nowUri),
        );
      }
      hints.push(
        choice("☁️ SoundCloud (Stabil & Anti-Block)", "sc:"),
        choice("▶️ YouTube", "yt:"),
        choice("🎧 YouTube Music", "ytm:"),
        choice("🔍 Ketik nama lagu atau artis untuk mencari...", " "),
      );
      return safeRespond(interaction, hints.slice(0, 5));
    }

    // Determine search engine
    const searchEngine = focusedValue.startsWith("sc:")
      ? "scsearch"
      : focusedValue.startsWith("ytm:")
        ? "ytmsearch"
        : focusedValue.startsWith("yt:")
          ? "ytsearch"
          : "spsearch";

    // Check cache
    const guildId = interaction.guildId || "dm";
    const cacheKey = `music:ac:${guildId}:${searchEngine}:${cleanQuery}`;
    const cached = getCached(cacheKey);
    if (cached) return safeRespond(interaction, cached);

    // Calculate dynamic timeout based on node latency
    let searchTimeout = 2200;
    try {
      const {
        lavalinkClusterManager,
      } = require("../../src/managers/lavalinkClusterManager");
      if (lavalinkClusterManager && poru && poru.nodes) {
        const connectedNodes = [...poru.nodes.values()].filter(
          (n) => n.connected,
        );
        if (connectedNodes.length > 0) {
          let totalLatency = 0;
          let count = 0;
          for (const node of connectedNodes) {
            const lat = lavalinkClusterManager.getNodeLatency(node.name);
            if (lat && lat < 999) {
              totalLatency += lat;
              count++;
            }
          }
          if (count > 0) {
            searchTimeout = Math.min(
              3000,
              Math.max(1500, Math.round(totalLatency / count) * 2),
            );
          }
        }
      }
    } catch (_) {}

    // Search with timeout
    let res = await Promise.race([
      poru.resolve({
        query: `${searchEngine}:${cleanQuery}`,
        requester: interaction.user,
      }),
      new Promise((resolve) => setTimeout(() => resolve(null), searchTimeout)),
    ]);

    // Fallback to YouTube if Spotify fails. ytsearch dipakai (bukan ytmsearch)
    // karena ytmsearch kosong di node tanpa client MUSIC youtube-plugin.
    if (
      searchEngine === "spsearch" &&
      (!res || !res.tracks || res.tracks.length === 0)
    ) {
      res = await Promise.race([
        poru.resolve({
          query: `ytsearch:${cleanQuery}`,
          requester: interaction.user,
        }),
        new Promise((resolve) =>
          setTimeout(() => resolve(null), Math.floor(searchTimeout / 2)),
        ),
      ]);
    }

    if (!res || !res.tracks || res.tracks.length === 0) {
      return respondWithFallback(interaction, cleanQuery);
    }

    // Build choices from search results
    const choices = res.tracks.slice(0, 24).map((track) => {
      const title = track.info.title || "Unknown Track";
      const author = cleanArtistName(track.info.author || "Unknown Artist");
      const duration = formatDuration(track.info.length);
      const label = `${title} - ${author} (${duration})`;

      const uri = track.info.uri;
      const val =
        uri && uri.startsWith("http")
          ? uri.substring(0, 100)
          : `${searchEngine}:${title} ${author}`.substring(0, 100);

      return choice(label, val);
    });

    if (choices.length < 25) {
      choices.push(fallbackChoice);
    }

    setCache(cacheKey, choices);
    return safeRespond(interaction, choices);
  } catch {
    return respondWithFallback(interaction, cleanQuery);
  }
}

const IGNORABLE_DISCORD_REPLY_CODES = new Set([10062, 50027, 10008]);

function sanitizeComponentsV2Reply(payload) {
  if (!payload || typeof payload !== "object") return payload;
  const isV2 = Boolean(
    Number(payload.flags || 0) & MessageFlags.IsComponentsV2,
  );
  if (isV2 && Array.isArray(payload.embeds) && payload.embeds.length === 0) {
    const next = { ...payload };
    delete next.embeds;
    return next;
  }
  return payload;
}

function extractComponentsV2Texts(nodes, acc = []) {
  if (!Array.isArray(nodes)) return acc;
  for (const node of nodes) {
    if (!node || typeof node !== "object") continue;
    const data = node.data && typeof node.data === "object" ? node.data : node;
    if (
      data.type === 10 &&
      typeof data.content === "string" &&
      data.content.trim()
    ) {
      acc.push(data.content.trim());
    }
    if (Array.isArray(data.components)) {
      extractComponentsV2Texts(data.components, acc);
    }
  }
  return acc;
}

function buildFallbackTextPayload(payload) {
  let extractedText = "";
  if (typeof payload === "string") {
    extractedText = payload.trim();
  } else if (payload && typeof payload === "object") {
    const parts = extractComponentsV2Texts(payload.components);
    if (parts.length > 0) {
      extractedText = parts.join("\n").slice(0, 1800);
    } else if (typeof payload.content === "string" && payload.content.trim()) {
      extractedText = payload.content.trim().slice(0, 1800);
    }
  }
  if (!extractedText) {
    extractedText = "Terjadi kendala saat menampilkan panel musik.";
  }
  return {
    flags: MessageFlags.IsComponentsV2,
    components: [
      {
        type: 17,
        components: [{ type: 10, content: extractedText }],
      },
    ],
    _extractedText: extractedText,
  };
}

// ============================================================================
// COMMAND DEFINITION
// ============================================================================

module.exports = {
  data: new SlashCommandBuilder()
    .setName("music")
    .setDescription("Sistem musik interaktif Naura")
    .addSubcommand((sub) =>
      sub
        .setName("play")
        .setDescription("Putar musik dari YouTube, Spotify, atau SoundCloud")
        .addStringOption((opt) =>
          opt
            .setName("query")
            .setDescription("Judul lagu atau URL link")
            .setRequired(true)
            .setAutocomplete(true),
        ),
    )
    .addSubcommand((sub) =>
      sub.setName("pause").setDescription("Jeda musik yang sedang berputar"),
    )
    .addSubcommand((sub) =>
      sub
        .setName("resume")
        .setDescription("Lanjutkan kembali lagu yang dijeda"),
    )
    .addSubcommand((sub) =>
      sub
        .setName("skip")
        .setDescription("Lewati lagu yang sedang berputar")
        .addBooleanOption((opt) =>
          opt
            .setName("vote")
            .setDescription(
              "Voting bersama pendengar di voice channel untuk melewati lagu",
            )
            .setRequired(false),
        ),
    )
    .addSubcommand((sub) =>
      sub.setName("stop").setDescription("Hentikan musik dan hapus antrean"),
    )
    .addSubcommand((sub) =>
      sub.setName("queue").setDescription("Lihat daftar antrean lagu saat ini"),
    )
    .addSubcommand((sub) =>
      sub
        .setName("nowplaying")
        .setDescription("Lihat informasi lagu yang sedang diputar"),
    )
    .addSubcommand((sub) =>
      sub
        .setName("volume")
        .setDescription("Atur volume pemutaran musik")
        .addIntegerOption((opt) =>
          opt
            .setName("persen")
            .setDescription("Tingkat volume (1 - 150%)")
            .setRequired(true)
            .setMinValue(1)
            .setMaxValue(150),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName("seek")
        .setDescription(
          "Lompat ke durasi waktu lagu tertentu (cth: 1:30 atau 90)",
        )
        .addStringOption((opt) =>
          opt
            .setName("posisi")
            .setDescription(
              "Posisi waktu tujuan (format: mm:ss, hh:mm:ss, atau detik)",
            )
            .setRequired(true),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName("sleep")
        .setDescription("Atur timer tidur otomatis dengan efek audio fade-out")
        .addIntegerOption((opt) =>
          opt
            .setName("menit")
            .setDescription(
              "Durasi timer dalam menit (masukkan 0 untuk membatalkan)",
            )
            .setRequired(true)
            .setMinValue(0)
            .setMaxValue(1440),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName("loop")
        .setDescription("Atur mode pengulangan musik")
        .addStringOption((opt) =>
          opt
            .setName("mode")
            .setDescription("Pilih mode loop")
            .setRequired(true)
            .addChoices(
              { name: "📴 Matikan Loop (Off)", value: "off" },
              { name: "🔂 Ulangi Lagu Ini (Track)", value: "track" },
              { name: "🔁 Ulangi Seluruh Antrean (Queue)", value: "queue" },
            ),
        ),
    )
    .addSubcommand((sub) =>
      sub.setName("shuffle").setDescription("Acak urutan lagu dalam antrean"),
    )
    .addSubcommand((sub) =>
      sub
        .setName("lyrics")
        .setDescription(
          "Cari lirik lagu yang sedang diputar atau berdasarkan judul",
        )
        .addStringOption((opt) =>
          opt
            .setName("query")
            .setDescription("Judul lagu yang ingin dicari liriknya")
            .setRequired(false),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName("filter")
        .setDescription("Terapkan efek DSP audio profesional")
        .addStringOption((opt) =>
          opt
            .setName("tipe")
            .setDescription("Pilih filter audio")
            .setRequired(true)
            .addChoices(
              { name: "Original (Reset)", value: "reset" },
              { name: "Bass Boost", value: "bassboost" },
              { name: "Nightcore", value: "nightcore" },
              { name: "8D Audio", value: "8d" },
              { name: "Vaporwave", value: "vaporwave" },
              { name: "Pop", value: "pop" },
              { name: "Karaoke", value: "karaoke" },
              { name: "Vibrato", value: "vibrato" },
              { name: "Tremolo", value: "tremolo" },
            ),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName("playlist")
        .setDescription("Putar atau kelola salah satu Cloud Playlist milikmu")
        .addStringOption((opt) =>
          opt
            .setName("aksi")
            .setDescription(
              "Aksi: play (putar), list (daftar), delete (hapus), save (simpan antrean)",
            )
            .setRequired(false)
            .addChoices(
              { name: "Putar Playlist (Play)", value: "play" },
              { name: "Lihat Daftar (List)", value: "list" },
              { name: "Simpan Antrean (Save)", value: "save" },
              { name: "Hapus Playlist (Delete)", value: "delete" },
            ),
        )
        .addStringOption((opt) =>
          opt
            .setName("query")
            .setDescription("Nama atau ID playlist yang dituju")
            .setRequired(false),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName("dedicate")
        .setDescription("Kirim pesan dedikasi / ucapan lagu kepada seseorang")
        .addUserOption((opt) =>
          opt
            .setName("target")
            .setDescription("User yang ingin kamu tuju")
            .setRequired(true),
        )
        .addStringOption((opt) =>
          opt
            .setName("pesan")
            .setDescription("Pesan dedikasi / ucapan yang ingin disampaikan")
            .setRequired(true),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName("party")
        .setDescription(
          "Buka sesi Listening Party kolaboratif bersama seluruh anggota Voice",
        ),
    )
    .addSubcommandGroup((group) =>
      group
        .setName("settings")
        .setDescription("Pengaturan dan konfigurasi pemutaran audio/musik")
        .addSubcommand((sub) =>
          sub
            .setName("audio")
            .setDescription(
              "🎚️ Atur kualitas format audio atau cek status kluster federasi",
            )
            .addStringOption((opt) =>
              opt
                .setName("opsi")
                .setDescription("Pilihan pengaturan audio atau status kluster")
                .setRequired(false)
                .addChoices(
                  { name: "Standard (128kbps)", value: "standard" },
                  { name: "HD Audio (256kbps)", value: "hd" },
                  {
                    name: "Lossless Hi-Fi (384kbps FLAC/Opus)",
                    value: "lossless",
                  },
                  { name: "Status Kualitas Audio (Status)", value: "status" },
                  { name: "Status Kluster Node (Cluster)", value: "cluster" },
                ),
            ),
        )
        .addSubcommand((sub) =>
          sub
            .setName("dj")
            .setDescription(
              "🎧 Aktifkan atau kelola mode AI Smart DJ Companion (Hoshino FM)",
            )
            .addStringOption((opt) =>
              opt
                .setName("mode")
                .setDescription("Pilihan mode DJ")
                .setRequired(false)
                .addChoices(
                  { name: "Aktifkan AI Smart DJ (On)", value: "on" },
                  { name: "Matikan AI Smart DJ (Off)", value: "off" },
                  { name: "Status AI Smart DJ (Status)", value: "status" },
                ),
            ),
        )
        .addSubcommand((sub) =>
          sub
            .setName("247")
            .setDescription("Aktifkan atau matikan mode 24/7 di Voice Channel"),
        )
        .addSubcommand((sub) =>
          sub
            .setName("duplicates")
            .setDescription(
              "🛡️ Smart Duplicate Track Detection di antrean lagu guild (5 lagu terakhir)",
            )
            .addStringOption((opt) =>
              opt
                .setName("mode")
                .setDescription("Pilihan mode anti-duplikasi")
                .setRequired(false)
                .addChoices(
                  { name: "Aktifkan Anti-Duplikasi (On)", value: "on" },
                  { name: "Matikan Anti-Duplikasi (Off)", value: "off" },
                  { name: "Status Anti-Duplikasi (Status)", value: "status" },
                ),
            ),
        ),
    )
    .addSubcommandGroup((group) =>
      group
        .setName("stats")
        .setDescription("Statistik dan personalisasi profil musik kamu")
        .addSubcommand((sub) =>
          sub
            .setName("profile")
            .setDescription(
              "Tampilkan kartu profil musik statistik personal kamu",
            )
            .addUserOption((opt) =>
              opt
                .setName("target")
                .setDescription("User yang ingin dilihat profil musiknya")
                .setRequired(false),
            ),
        )
        .addSubcommand((sub) =>
          sub
            .setName("wrapped")
            .setDescription(
              "Lihat rekap kilas balik musik personal & server Naura Wrapped",
            )
            .addUserOption((opt) =>
              opt
                .setName("target")
                .setDescription("User yang ingin dilihat rekap Wrapped-nya")
                .setRequired(false),
            ),
        )
        .addSubcommand((sub) =>
          sub
            .setName("aura")
            .setDescription(
              "🔮 Analisis AI Music Aura & Kartu Resonansi Kepribadian Musik Kamu",
            )
            .addUserOption((opt) =>
              opt
                .setName("target")
                .setDescription("User yang ingin dianalisis Music Aura-nya")
                .setRequired(false),
            ),
        ),
    ),

  /**
   * Handle autocomplete interactions.
   * @param {object} interaction - Discord interaction
   * @returns {Promise<void>}
   */
  autocomplete: handleAutocomplete,

  /**
   * Execute slash command.
   * @param {object} interaction - Discord interaction
   * @returns {Promise<void>}
   */
  async execute(interaction) {
    if (!interaction.deferred && !interaction.replied) {
      await interaction.deferReply();
    }

    const subcommand = interaction.options.getSubcommand();
    const args = {
      query: interaction.options.getString("query"),
      aksi: interaction.options.getString("aksi"),
      opsi: interaction.options.getString("opsi"),
      vote: interaction.options.getBoolean("vote"),
      url: interaction.options.getString("url"),
      mode: interaction.options.getString("mode"),
      tipe: interaction.options.getString("tipe"),
      persen: interaction.options.getInteger("persen"),
      target: interaction.options.getUser("target"),
      pesan: interaction.options.getString("pesan"),
      id: interaction.options.getInteger("id"),
      ronde: interaction.options.getInteger("ronde"),
      posisi: interaction.options.getString("posisi"),
      menit: interaction.options.getInteger("menit"),
    };

    const sendReply = async (payload, autoDelete = false) => {
      const safePayload = sanitizeComponentsV2Reply(payload);
      let msg = null;
      try {
        msg = await interaction.editReply(safePayload);
      } catch (err) {
        if (!IGNORABLE_DISCORD_REPLY_CODES.has(err?.code)) {
          logger.warn(
            `[music] editReply gagal (code=${err?.code ?? "unknown"}): ${err?.message || err}`,
          );
          const fallback = buildFallbackTextPayload(payload);
          const { _extractedText, ...v2Fallback } = fallback;
          try {
            msg = await interaction.editReply(v2Fallback);
          } catch (v2Err) {
            logger.warn(
              `[music] Fallback V2 editReply gagal: ${v2Err?.message || v2Err}`,
            );
            msg = await interaction
              .editReply({ content: _extractedText })
              .catch(() => null);
          }
        }
      }
      if (autoDelete && msg) {
        setTimeout(
          () => interaction.deleteReply().catch(() => {}),
          15000,
        ).unref?.();
      }
      return msg;
    };

    await runMusicLogic(
      interaction.client,
      interaction.user,
      interaction.member,
      interaction.guild,
      interaction.channel,
      subcommand,
      args,
      sendReply,
      true,
      () => interaction.deleteReply().catch(() => {}),
      interaction,
    );
  },

  /**
   * Execute prefix command.
   * @param {object} message - Discord message
   * @param {Array<string>} args - Command arguments
   * @param {object} client - Discord client
   * @returns {Promise<void>}
   */
  async executePrefix(message, args, client) {
    if (!args || args.length === 0) return ui.sendError(message, "err_sys_13");

    let subcommand = args.shift().toLowerCase();
    if (
      (subcommand === "settings" || subcommand === "stats") &&
      args.length > 0
    ) {
      subcommand = args.shift().toLowerCase();
    }

    const parsedArgs = {
      query: args.join(" "),
      url: args[0],
      persen: parseInt(args[0]),
      target: message.mentions.users.first(),
      id: parseInt(args[0]),
      mode: args[0],
      posisi: args[0],
      menit: parseInt(args[0]),
    };

    const loadingPayload = buildContainerV2({
      accentColorHex: ui.getColor("dark") || "#0b0c10",
      title: "Audio Processor",
      description: `${ui.getEmoji("naura_uptime") || "⏳"} | \`Memproses sistem audio...\``,
      footerText: ui.getFooter("music"),
    });

    const sentMsg = await message.reply(loadingPayload);

    const sendReply = async (payload, autoDelete = false) => {
      const msg = await sentMsg.edit(payload).catch(() => {});
      if (autoDelete && msg) {
        setTimeout(() => msg.delete().catch(() => {}), 15000).unref?.();
      }
      return msg;
    };

    await runMusicLogic(
      client,
      message.author,
      message.member,
      message.guild,
      message.channel,
      subcommand,
      parsedArgs,
      sendReply,
      false,
    );
  },

  sanitizeComponentsV2Reply,
  buildFallbackTextPayload,
};
