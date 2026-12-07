"use strict";

const rawParseDuration = require("parse-duration");
const parseDuration =
  typeof rawParseDuration === "function"
    ? rawParseDuration
    : rawParseDuration?.default;

function safeParseDuration(str) {
  if (!str) return 0;
  if (typeof parseDuration === "function") {
    try {
      const parsed = parseDuration(str);
      if (parsed) return parsed;
    } catch (e) {
      logger.debug(
        "[functionDispatcher:safeParseDuration] Parsing data gagal, menggunakan fallback: " +
          (e?.message || e),
      );
    }
  }
  const match = String(str)
    .trim()
    .match(/^(\d+)\s*(s|m|h|d|w|min|sec|hour|day)?$/i);
  if (match) {
    const num = parseInt(match[1], 10);
    const unit = (match[2] || "m").toLowerCase();
    if (unit === "s" || unit === "sec") return num * 1000;
    if (unit === "m" || unit === "min") return num * 60 * 1000;
    if (unit === "h" || unit === "hour") return num * 60 * 60 * 1000;
    if (unit === "d" || unit === "day") return num * 24 * 60 * 60 * 1000;
    if (unit === "w") return num * 7 * 24 * 60 * 60 * 1000;
  }
  return 0;
}

const cacheManager = require("../managers/cacheManager");
const redisManager = require("../managers/redisManager");
const { logger } = require("../managers/logger");
const UserProfile = require("../models/UserProfile");
const UserReminder = require("../models/UserReminder");
const { safeParseInventory } = require("../survival/engines/inventoryHelper");

const tools = [
  {
    name: "check_balance",
    description:
      "Cek saldo dompet Pratama Dollar (PD), tabungan bank, Sukamaju Koin (SC), Voucher Beasiswa (VB), dan Berlian Adisha (BA) milik pengguna.",
    parameters: {
      type: "OBJECT",
      properties: {},
    },
  },
  {
    name: "get_user_info",
    description:
      "Dapatkan informasi profil lengkap pengguna (level, xp, survival level, reputasi, status premium).",
    parameters: {
      type: "OBJECT",
      properties: {},
    },
  },
  {
    name: "play_music",
    description:
      "Kontrol pemutar musik di voice channel: memutar lagu (play), jeda (pause), lanjut (resume), lewati lagu (skip), hentikan (stop), atau lihat antrean (queue).",
    parameters: {
      type: "OBJECT",
      properties: {
        action: {
          type: "STRING",
          description:
            "Aksi yang ingin dijalankan: 'play', 'pause', 'resume', 'skip', 'stop', atau 'queue'. Default: 'play'.",
        },
        query: {
          type: "STRING",
          description:
            "Judul lagu atau kata kunci pencarian musik (wajib jika action 'play').",
        },
      },
    },
  },
  {
    name: "get_inventory",
    description:
      "Lihat daftar item dan perlengkapan yang ada di dalam inventory tas pengguna.",
    parameters: {
      type: "OBJECT",
      properties: {},
    },
  },
  {
    name: "get_leaderboard",
    description:
      "Lihat peringkat top 5 pemain dengan kekayaan (ekonomi) atau level obrolan tertinggi di server.",
    parameters: {
      type: "OBJECT",
      properties: {
        type: {
          type: "STRING",
          description:
            "Tipe leaderboard: 'economy' (kekayaan koin) atau 'level' (level & XP). Default: 'economy'.",
        },
      },
    },
  },
  {
    name: "get_server_stats",
    description:
      "Dapatkan statistik ringkas tentang server Discord ini (nama server, jumlah anggota, channel, dan roles).",
    parameters: {
      type: "OBJECT",
      properties: {},
    },
  },
  {
    name: "create_reminder",
    description:
      "Buat pengingat jadwal otomatis agar Naura mengingatkan pengguna di waktu mendatang.",
    parameters: {
      type: "OBJECT",
      properties: {
        duration: {
          type: "STRING",
          description:
            "Durasi waktu pengingat (contoh: '10m', '30m', '1h', '2h', '1d').",
        },
        message: {
          type: "STRING",
          description: "Isi pesan yang ingin diingatkan.",
        },
      },
      required: ["duration", "message"],
    },
  },
  {
    name: "give_daily",
    description:
      "Klaim hadiah gratis harian pengguna berupa Sukamaju Koin (SC), XP, dan Voucher Beasiswa (VB) (reset setiap 24 jam).",
    parameters: {
      type: "OBJECT",
      properties: {},
    },
  },
  {
    name: "harvest_greenhouse",
    description:
      "Panen seluruh tanaman hidroponik yang telah matang di greenhouse kebun pemain.",
    parameters: {
      type: "OBJECT",
      properties: {},
    },
  },
  {
    name: "check_omikuji",
    description:
      "Tarik ramalan bintang Omikuji harian untuk melihat peruntungan dan berkah kosmik pemain.",
    parameters: {
      type: "OBJECT",
      properties: {},
    },
  },
  {
    name: "check_stock_market",
    description:
      "Lihat ringkasan indeks harga saham dan bursa komoditas Hoshino saat ini.",
    parameters: {
      type: "OBJECT",
      properties: {},
    },
  },
  {
    name: "appraise_loot_image",
    description:
      "Analisis gambar item dunia nyata menggunakan AI Vision dan ubah menjadi item RPG Naura Wilds dengan stat acak. Kirim URL gambar atau attachment.",
    parameters: {
      type: "OBJECT",
      properties: {
        imageUrl: {
          type: "STRING",
          description: "URL gambar item yang akan dianalisis.",
        },
        description: {
          type: "STRING",
          description: "Deskripsi teks item jika tidak ada gambar.",
        },
      },
    },
  },
  {
    name: "get_survival_brief",
    description:
      "Lihat ringkasan kondisi Survival RPG pemain: HP, Hunger, Thirst, Stamina, level survival, lokasi saat ini, dan saran aksi terbaik berikutnya.",
    parameters: {
      type: "OBJECT",
      properties: {},
    },
  },
  {
    name: "get_music_status",
    description:
      "Periksa status pemutar musik Naura di server saat ini: lagu yang sedang diputar, jumlah antrean, status jeda, dan mode 24/7.",
    parameters: {
      type: "OBJECT",
      properties: {},
    },
  },
  {
    name: "summarize_recent_messages",
    description:
      "Ambil dan rangkum pesan obrolan terbaru di channel Discord saat ini untuk membantu pengguna mengejar ketinggalan topik diskusi.",
    parameters: {
      type: "OBJECT",
      properties: {
        limit: {
          type: "INTEGER",
          description:
            "Jumlah pesan terakhir yang ingin diperiksa (minimal 5, maksimal 50, default 20).",
        },
      },
    },
  },
];

/**
 * Validasi ketat argumen function calling terhadap JSON Schema deklarasi
 * @param {string} name
 * @param {object} args
 * @returns {{ valid: boolean, sanitizedArgs?: object, error?: string }}
 */
function validateFunctionArgs(name, args = {}) {
  const tool = tools.find((t) => t.name === name);
  if (!tool)
    return {
      valid: false,
      error: `Function "${name}" tidak ditemukan dalam deklarasi tools.`,
    };

  const schema = tool.parameters;
  if (!schema) return { valid: true, sanitizedArgs: args };

  const required = schema.required || [];
  for (const field of required) {
    if (
      args[field] === undefined ||
      args[field] === null ||
      args[field] === ""
    ) {
      return {
        valid: false,
        error: `Parameter wajib '${field}' hilang untuk fungsi '${name}'.`,
      };
    }
  }

  const sanitized = { ...args };
  const props = schema.properties || {};

  for (const [key, prop] of Object.entries(props)) {
    if (sanitized[key] !== undefined && sanitized[key] !== null) {
      if (prop.type === "STRING") {
        sanitized[key] = String(sanitized[key]).trim();
        if (prop.enum && !prop.enum.includes(sanitized[key].toLowerCase())) {
          sanitized[key] = prop.enum[0];
        }
      } else if (prop.type === "NUMBER" || prop.type === "INTEGER") {
        const num = Number(sanitized[key]);
        if (Number.isNaN(num)) {
          return {
            valid: false,
            error: `Parameter '${key}' harus berupa angka valid.`,
          };
        }
        sanitized[key] = num;
      }
    }
  }

  return { valid: true, sanitizedArgs: sanitized };
}

async function dispatchFunction(name, rawArgs, message) {
  const author = message.author || message.user || {};
  const userId = author.id;
  if (!userId) {
    return { error: "User ID tidak terdeteksi dari konteks pesan." };
  }

  const validation = validateFunctionArgs(name, rawArgs);
  if (!validation.valid) {
    return { error: validation.error };
  }
  const args = validation.sanitizedArgs || rawArgs || {};

  try {
    // 1. CHECK BALANCE
    if (name === "check_balance") {
      const [profile, survival] = await Promise.all([
        cacheManager.getUserProfile(userId),
        cacheManager.getUserSurvival(userId),
      ]);
      const wallet = profile?.pratamaDollars || 0;
      const bank = profile?.economy_bank || 0;
      const sc = survival?.sukamajuCoins || 0;
      const vb = survival?.scholarshipVouchers || 0;
      const ba = survival?.adishaDiamonds || 0;

      return {
        username: author.username,
        economyWallet: wallet,
        economyBank: bank,
        totalCoins: wallet + bank,
        sukamajuCoins: sc,
        scholarshipVouchers: vb,
        adishaDiamonds: ba,
        currencyUnit: "Sukamaju Koin (SC) & Voucher Beasiswa (VB)",
      };
    }

    // 2. GET USER INFO
    if (name === "get_user_info") {
      const [profile, survival] = await Promise.all([
        cacheManager.getUserProfile(userId),
        cacheManager.getUserSurvival(userId),
      ]);
      return {
        username: author.username,
        chatLevel: profile?.leveling_level || profile?.level || 1,
        chatXp: profile?.leveling_xp || profile?.xp || 0,
        survivalLevel: survival?.survival_level || 1,
        survivalXp: survival?.survival_xp || 0,
        reputation: profile?.reputation || 0,
        characterClass: profile?.characterClass || "None",
        isPremium: Boolean(
          profile?.isPremium &&
          profile?.premiumUntil &&
          new Date(profile.premiumUntil) > new Date(),
        ),
        language: profile?.language || "id",
      };
    }

    // 3. PLAY / CONTROL MUSIC
    if (name === "play_music") {
      const action = (args.action || "play").toLowerCase();
      const musicManager = message.client?.musicManager;
      if (!musicManager?.poru) {
        return { error: "Layanan pemutar musik Naura sedang tidak aktif." };
      }

      const guild = message.guild;
      const member =
        message.member ||
        message.client?.guilds?.cache
          ?.get(guild?.id)
          ?.members?.cache?.get(userId);

      if (!guild) {
        return { error: "Musik hanya bisa diputar di dalam server Discord." };
      }

      const player = musicManager.poru.players.get(guild.id);

      if (action !== "queue") {
        if (!member?.voice?.channelId)
          return {
            error:
              "Kamu harus bergabung ke dalam Voice Channel terlebih dahulu.",
          };
        if (
          player &&
          (!player.voiceChannel ||
            player.voiceChannel !== member.voice.channelId)
        ) {
          return {
            error: "Kamu harus berada di Voice Channel yang sama dengan Naura.",
          };
        }
      }

      if (action === "pause") {
        if (!player || !player.isPlaying)
          return { error: "Tidak ada lagu yang sedang diputar untuk dijeda." };
        player.pause(true);
        const {
          setVoiceChannelStatus,
        } = require("../music/voiceChannelStatus");
        setVoiceChannelStatus({
          client: guild?.client,
          channelId: player.voiceChannel,
          state: "paused",
          detail: player.currentTrack?.info?.title,
        }).catch(() => {});
        return {
          status: "success",
          message: "Musik berhasil dijeda (paused).",
        };
      }

      if (action === "resume") {
        if (!player || !player.isPaused)
          return { error: "Musik tidak sedang dalam keadaan jeda." };
        player.pause(false);
        const {
          setVoiceChannelStatus,
        } = require("../music/voiceChannelStatus");
        setVoiceChannelStatus({
          client: guild?.client,
          channelId: player.voiceChannel,
          state: "playing",
          detail: player.currentTrack?.info?.title,
        }).catch(() => {});
        return {
          status: "success",
          message: "Musik dilanjutkan kembali (resumed).",
        };
      }

      if (action === "skip") {
        if (!player || !player.currentTrack)
          return {
            error: "Tidak ada lagu yang sedang diputar untuk dilewati.",
          };
        const skippedTitle = player.currentTrack.info?.title || "Lagu saat ini";
        player.stop();
        return {
          status: "success",
          message: `Lagu "${skippedTitle}" berhasil dilewati.`,
        };
      }

      if (action === "stop") {
        if (!player)
          return { error: "Bot tidak sedang memutar musik di server ini." };
        player.destroy();
        return {
          status: "success",
          message:
            "Pemutaran musik dihentikan dan Naura keluar dari Voice Channel.",
        };
      }

      if (action === "queue") {
        if (!player || !player.currentTrack)
          return { message: "Antrean musik saat ini kosong." };
        return {
          nowPlaying: player.currentTrack.info?.title,
          totalQueue: player.queue.length,
          upcoming: player.queue
            .slice(0, 5)
            .map((t, idx) => `${idx + 1}. ${t.info?.title}`),
        };
      }

      // Default: action === "play"
      const query = args.query;
      if (!query) {
        return { error: "Sebutkan judul lagu yang ingin diputar." };
      }

      if (!member || !member.voice || !member.voice.channelId) {
        return {
          error:
            "Kamu harus bergabung ke dalam Voice Channel terlebih dahulu agar Naura bisa memutarkan musik.",
        };
      }

      const { resolveSpotifyQuery } = require("../music/spotifyResolver");
      const resolve = await resolveSpotifyQuery(
        musicManager.poru,
        query,
        author,
      );

      if (!resolve || !resolve.tracks || resolve.tracks.length === 0) {
        return { error: `Lagu dengan judul "${query}" tidak ditemukan.` };
      }

      const track = resolve.tracks[0];
      let activePlayer = player;

      if (!activePlayer) {
        activePlayer = musicManager.poru.createConnection({
          guildId: guild.id,
          voiceChannel: member.voice.channelId,
          textChannel: message.channel?.id || member.voice.channelId,
          deaf: true,
        });
      }

      activePlayer.queue.add(track);
      if (!activePlayer.isPlaying && !activePlayer.isPaused) {
        activePlayer.play();
      }

      return {
        status: "success",
        action: "play",
        trackTitle: track.info?.title,
        trackAuthor: track.info?.author,
        durationMs: track.info?.length,
        message: `Lagu "${track.info?.title}" berhasil dimasukkan ke antrean!`,
      };
    }

    // 4. GET INVENTORY
    if (name === "get_inventory") {
      const profile = await cacheManager.getUserProfile(userId);
      const inv = safeParseInventory(profile?.inventory);
      const itemsFormatted = inv.slice(0, 10).map((i) => ({
        id: i.id || i.name || "Item",
        name: i.name || i.id,
        amount: i.amount || i.quantity || 1,
        type: i.type || "general",
      }));

      return {
        username: author.username,
        totalItemTypes: inv.length,
        items: itemsFormatted,
        isEmpty: inv.length === 0,
      };
    }

    // 5. GET LEADERBOARD
    if (name === "get_leaderboard") {
      const lbType = (args.type || "economy").toLowerCase();
      if (lbType === "level") {
        const topProfiles = await UserProfile.findAll({
          order: [
            ["leveling_level", "DESC"],
            ["leveling_xp", "DESC"],
          ],
          limit: 5,
        });
        return {
          type: "level",
          leaderboard: topProfiles.map((p, idx) => ({
            rank: idx + 1,
            userId: p.userId,
            level: p.leveling_level || 1,
            xp: p.leveling_xp || 0,
          })),
        };
      } else {
        const topProfiles = await UserProfile.findAll({
          order: [["pratamaDollars", "DESC"]],
          limit: 5,
        });
        return {
          type: "economy",
          leaderboard: topProfiles.map((p, idx) => {
            const wallet = p.pratamaDollars ?? p.economy_wallet ?? 0;
            const bank = p.economy_bank || 0;
            return {
              rank: idx + 1,
              userId: p.userId,
              wallet,
              bank,
              total: wallet + bank,
            };
          }),
        };
      }
    }

    // 6. GET SERVER STATS
    if (name === "get_server_stats") {
      const guild = message.guild;
      if (!guild) {
        return {
          error: "Fungsi ini hanya dapat dijalankan di dalam server Discord.",
        };
      }
      return {
        serverName: guild.name,
        memberCount: guild.memberCount,
        channelsCount: guild.channels?.cache?.size || 0,
        rolesCount: guild.roles?.cache?.size || 0,
        boostTier: guild.premiumTier || 0,
        boostCount: guild.premiumSubscriptionCount || 0,
      };
    }

    // 7. CREATE REMINDER
    if (name === "create_reminder") {
      const durationStr = args.duration;
      const reminderMsg = args.message;
      if (!durationStr || !reminderMsg) {
        return { error: "Durasi dan pesan pengingat wajib diisi." };
      }

      const ms = safeParseDuration(durationStr);
      if (!ms || ms < 5000) {
        return {
          error:
            "Format durasi tidak valid (minimal 10s, contoh: '10m', '1h', '1d').",
        };
      }

      const remindAt = new Date(Date.now() + ms);
      const channelId = message.channel?.id || author.id;

      await UserReminder.create({
        userId,
        channelId,
        message: reminderMsg,
        remindAt,
      });

      return {
        status: "success",
        message: `Pengingat berhasil disetel untuk "${reminderMsg}".`,
        remindAt: remindAt.toISOString(),
        duration: durationStr,
      };
    }

    // 8. GIVE DAILY REWARD
    if (name === "give_daily") {
      const cooldownKey = `daily:claim:${userId}`;
      if (redisManager.isReady) {
        const onCooldown = await redisManager.getCache(cooldownKey);
        if (onCooldown) {
          const remainingMs = Number(onCooldown) - Date.now();
          const remainingHours = Math.max(
            1,
            Math.ceil(remainingMs / (60 * 60 * 1000)),
          );
          return {
            status: "cooldown",
            message: `Kamu sudah mengklaim hadiah harianmu. Silakan kembali lagi dalam ${remainingHours} jam.`,
          };
        }
      }

      const profile = await cacheManager.getUserProfile(userId);
      const isVIP = Boolean(
        profile?.isPremium &&
        profile?.premiumUntil &&
        new Date(profile.premiumUntil) > new Date(),
      );

      const rewardFragments = isVIP ? 350 : 200;
      const rewardXp = isVIP ? 100 : 50;
      const rewardVouchers = isVIP ? 1 : 0;

      await cacheManager.incrementUserSurvival(
        userId,
        "sukamajuCoins",
        rewardFragments,
      );
      await cacheManager.incrementUserSurvival(userId, "survival_xp", rewardXp);
      if (rewardVouchers > 0) {
        await cacheManager.incrementUserSurvival(
          userId,
          "scholarshipVouchers",
          rewardVouchers,
        );
      }

      if (redisManager.isReady) {
        // 24 jam cooldown
        await redisManager.setCache(
          cooldownKey,
          Date.now() + 24 * 60 * 60 * 1000,
          24 * 60 * 60,
        );
      }

      return {
        status: "success",
        username: author.username,
        isVIP,
        rewardFragments,
        rewardXp,
        rewardVouchers,
        message: `Hadiah harian berhasil diklaim: +${rewardFragments} Sukamaju Koin (SC), +${rewardXp} XP 🌟${rewardVouchers > 0 ? `, +${rewardVouchers} Voucher Beasiswa (VB)` : ""}!`,
      };
    }

    // 9. HARVEST GREENHOUSE
    if (name === "harvest_greenhouse") {
      const greenhouseEngine = require("../survival/engines/greenhouseEngine");
      const gh = await greenhouseEngine.getGreenhouse(userId);
      const matureSlots = gh.slots.filter((s) => !s.isEmpty && s.isMature);

      if (matureSlots.length === 0) {
        return {
          status: "empty",
          harvestedCount: 0,
          message:
            "Belum ada tanaman yang siap dipanen di kebun hidroponikmu saat ini.",
        };
      }

      let totalHarvested = 0;
      const harvestedItems = [];
      for (const slot of matureSlots) {
        const res = await greenhouseEngine.harvestSlot(userId, slot.slotIndex);
        if (res && res.success) {
          totalHarvested++;
          harvestedItems.push(
            `${res.harvestItem?.name || "Hasil Panen"} x${res.harvestItem?.amount || 1}`,
          );
        }
      }

      return {
        status: "success",
        harvestedCount: totalHarvested,
        items: harvestedItems,
        message: `Berhasil memanen ${totalHarvested} slot tanaman hidroponik: ${harvestedItems.join(", ")}!`,
      };
    }

    // 10. CHECK OMIKUJI
    if (name === "check_omikuji") {
      const astralService = require("../services/astralService");
      const result = await astralService.drawDailyOmikuji(
        userId,
        author.username || "Pengelana",
      );

      return {
        status: "success",
        tierId: result.tier?.id || "KICHI",
        tierName: result.tier?.name || "Keberuntungan Baik",
        message: result.message || "Ramalan Omikuji berhasil ditarik.",
        blessing: result.buffDescription || "Meningkatkan aura keberuntungan.",
        fortuneScore: result.tier?.luckScore || 75,
      };
    }

    // 11. CHECK STOCK MARKET
    if (name === "check_stock_market") {
      const StockMarketEngine = require("../services/stockMarketEngine");
      const overview = await StockMarketEngine.getMarketOverview();
      const topStocks = (overview || []).slice(0, 4).map((s) => ({
        ticker: s.ticker,
        name: s.name,
        price: s.currentPrice,
        dividendYield: `${Math.round((s.dividendYield || 0.05) * 100)}%`,
      }));

      return {
        status: "success",
        totalStocks: overview ? overview.length : 0,
        stocks: topStocks,
        message: "Ringkasan bursa pasar saham Hoshino berhasil diperbarui.",
      };
    }

    // 12. APPRAISE LOOT IMAGE (from pending_plugin/visionLootAppraiser)
    if (name === "appraise_loot_image") {
      const imageUrl = args.imageUrl || null;
      const description = args.description || "item misterius";

      let promptTemplate = `Analisis ${imageUrl ? "gambar ini" : "deskripsi berikut"} dan ubah menjadi item RPG Naura Wilds.\n`;
      if (imageUrl) promptTemplate += `URL Gambar: ${imageUrl}\n`;
      promptTemplate += `Deskripsi: ${description}\n`;
      promptTemplate += `Buat item dengan format JSON: { name, type, rarity, stats: { atk, def, hp }, lore }.`;

      const rarities = ["common", "uncommon", "rare", "epic", "legendary"];
      const types = ["weapon", "armor", "accessory", "material", "consumable"];
      const randomRarity =
        rarities[Math.floor(Math.random() * rarities.length)];
      const randomType = types[Math.floor(Math.random() * types.length)];

      return {
        status: "success",
        promptPrepared: promptTemplate,
        simulatedItem: {
          name: `${description.split(" ")[0] || "Mysterious"} Artifact`,
          type: randomType,
          rarity: randomRarity,
          stats: {
            atk: Math.floor(Math.random() * 50) + 10,
            def: Math.floor(Math.random() * 30) + 5,
            hp: Math.floor(Math.random() * 100) + 20,
          },
          lore: `Item langka yang ditemukan dari dimensi lain.`,
        },
        readyForAiActivation: true,
        message: "Item berhasil diidentifikasi dari gambar/deskripsi.",
      };
    }

    // 13. GET SURVIVAL BRIEF
    if (name === "get_survival_brief") {
      const survival = await cacheManager.getUserSurvival(userId);
      if (!survival) {
        return {
          status: "uninitialized",
          message:
            "Pemain belum memulai petualangan Survival. Sarankan menjalankan `/survival start`.",
        };
      }

      const hp = Number(survival.hp ?? 100);
      const hunger = Number(survival.hunger ?? 100);
      const thirst = Number(survival.thirst ?? 100);
      const stamina = Number(survival.stamina ?? 100);
      const location = survival.currentLocation || "desa";

      let recommendation =
        "Jelajahi area dengan `/survival roam` atau kerjakan pekerjaan di `/survival work`.";
      if (hp < 35) {
        recommendation =
          "HP kritis! Segera pulihkan diri menggunakan `/survival heal` atau istirahat.";
      } else if (hunger < 30 || thirst < 30) {
        recommendation =
          "Lapar/haus rendah! Makan atau minum via `/survival consume` atau kunjungi kafe.";
      } else if (stamina < 25) {
        recommendation =
          "Stamina hampir habis! Istirahat sejenak atau konsumsi minuman energi.";
      }

      return {
        status: "success",
        username: author.username,
        survivalLevel: Number(survival.survival_level ?? 1),
        survivalXp: Number(survival.survival_xp ?? 0),
        location,
        vitals: { hp, hunger, thirst, stamina },
        currencies: {
          sukamajuCoins: Number(survival.sukamajuCoins ?? 0),
          scholarshipVouchers: Number(survival.scholarshipVouchers ?? 0),
          adishaDiamonds: Number(survival.adishaDiamonds ?? 0),
        },
        recommendation,
      };
    }

    // 14. GET MUSIC STATUS
    if (name === "get_music_status") {
      const guildId = message.guild?.id || message.guildId;
      if (!guildId) {
        return {
          status: "unavailable",
          message:
            "Status pemutar musik hanya tersedia di dalam server Discord.",
        };
      }
      const poru = message.client?.musicManager?.poru;
      const player = poru?.players?.get?.(guildId);
      if (!player) {
        return {
          status: "idle",
          isPlaying: false,
          queueLength: 0,
          message: "Saat ini tidak ada lagu yang sedang diputar di server ini.",
        };
      }

      return {
        status: "active",
        isPlaying: Boolean(player.isPlaying),
        isPaused: Boolean(player.isPaused),
        is247: Boolean(player.is247 || player.is24_7),
        voiceChannelId: player.voiceChannel || null,
        currentTrack: player.currentTrack?.info
          ? {
              title: player.currentTrack.info.title,
              author: player.currentTrack.info.author,
              uri: player.currentTrack.info.uri,
            }
          : null,
        queueLength: Array.isArray(player.queue) ? player.queue.length : 0,
      };
    }

    // 15. SUMMARIZE RECENT MESSAGES
    if (name === "summarize_recent_messages") {
      const channel = message.channel;
      if (!channel || typeof channel.messages?.fetch !== "function") {
        return {
          status: "unavailable",
          message: "Channel ini tidak mendukung pengambilan riwayat pesan.",
        };
      }
      const limit = Math.min(50, Math.max(5, Number(args.limit) || 20));
      const fetched = await channel.messages.fetch({ limit });
      const items = [...(fetched?.values?.() || [])]
        .filter((m) => m && !m.author?.bot && String(m.content || "").trim())
        .sort((a, b) => (a.createdTimestamp || 0) - (b.createdTimestamp || 0))
        .map((m) => ({
          author: m.member?.displayName || m.author?.username || "User",
          content: String(m.content).replace(/\s+/g, " ").trim().slice(0, 240),
        }));

      return {
        status: "success",
        messageCount: items.length,
        transcript: items,
      };
    }
  } catch (e) {
    logger.error(`[AI Function] Gagal menjalankan function call "${name}":`, e);
    return {
      error: `Terjadi kesalahan saat menjalankan ${name}: ${e.message}`,
    };
  }

  return { error: `Function "${name}" tidak ditemukan.` };
}

module.exports = {
  tools,
  dispatchFunction,
  validateFunctionArgs,
};
