"use strict";

/**
 * @module astralService
 * @description Layanan sistem cuaca kosmik dan ramalan bintang Naura Wilds.
 * Mengintegrasikan analisis sentimen AI (Gemini) dengan cache Redis untuk menentukan
 * cuaca astral harian yang mempengaruhi buff gameplay seluruh server.
 *
 * Fitur Utama:
 * - 6 tipe cuaca kosmik dengan buff unik (Aurora, Storm, Serenity, Eclipse, Sakura, Harmony)
 * - Analisis sentimen obrolan via Gemini AI untuk penentuan cuaca dinamis
 * - Fallback deterministik berbasis hash tanggal jika AI tidak tersedia
 * - Sistem ramalan Omikuji 4 tier dengan reward koin dan stamina
 * - Konstelasi harian dengan bonus Stardust
 * - Cache Redis 24 jam untuk performa optimal
 * - Integrasi lazy-load AIManager untuk menghindari circular dependency
 *
 * Arsitektur:
 * - AI-powered sentiment analysis dengan timeout protection
 * - Redis caching layer dengan fallback graceful
 * - Deterministic hash-based weather selection untuk konsistensi
 *
 * @example
 * const astralService = require('./astralService');
 *
 * // Dapatkan cuaca astral hari ini untuk guild
 * const weather = await astralService.evaluateGuildSentiment(guildId, sampleMessages);
 */

const { logger } = require("../managers/logger");

const redisManager = require("../managers/redisManager");
const geminiClient = require("../ai/geminiClient");
const { DomainError } = require("../errors/DomainError");

// ============================================================================
// KONSTANTA CUACA ASTRAL DAN RAMALAN
// ============================================================================

/**
 * Daftar 6 tipe cuaca kosmik dengan buff dan lore unik
 * @constant {Array<Object>}
 */
const ASTRAL_WEATHERS = [
  {
    id: "aurora_fortune",
    name: "Aurora of Fortune",
    emoji: "✨",
    color: "#10B981",
    secondaryColor: "#FFD700",
    description:
      "Pancaran aura kosmik hijau-emas meningkatkan keberuntungan seluruh server.",
    buffs: {
      fishingBonus: 20,
      gachaLuck: 15,
      miningExp: 15,
    },
    lore: "Bintang-bintang bersinar terang, menarik rezeki dan ikan-ikan legendaris ke permukaan air.",
  },
  {
    id: "cosmic_storm",
    name: "Cosmic Storm",
    emoji: "⚡",
    color: "#C084FC",
    secondaryColor: "#9333EA",
    description:
      "Badai ion kosmik memicu ketegangan di dungeon dan boss battle.",
    buffs: {
      dungeonLoot: 25,
      couponDropChance: 10,
      bossAtk: 10,
    },
    lore: "Energi kehampaan bergolak di langit malam. Monster dungeon menjadi lebih ganas namun menyimpan kupon langka!",
  },
  {
    id: "starlit_serenity",
    name: "Starlit Serenity",
    emoji: "🌌",
    color: "#06B6D4",
    secondaryColor: "#38BDF8",
    description:
      "Kedamaian langit malam menenangkan pikiran dan mempercepat pemulihan energi.",
    buffs: {
      chatExpMultiplier: 2,
      staminaRegen: 50,
      restCooldown: -30,
    },
    lore: "Keheningan angkasa membawa ketenangan mendalam bagi seluruh pengelana yang beristirahat.",
  },
  {
    id: "eclipse_shadows",
    name: "Eclipse of Shadows",
    emoji: "🌑",
    color: "#F43F5E",
    secondaryColor: "#FB7185",
    description:
      "Gerhana kosmik membuka lorong pasar gelap dan transaksi rahasia.",
    buffs: {
      marketTaxDiscount: 30,
      stealthBonus: 20,
      auctionDiscount: 15,
    },
    lore: "Bayangan gerhana menutupi pantauan pengawas, menurunkan pajak dan mempercepat perdagangan pasar.",
  },
  {
    id: "sakura_breeze",
    name: "Sakura Cosmic Breeze",
    emoji: "🌸",
    color: "#FFB6C1",
    secondaryColor: "#F472B6",
    description:
      "Semilir angin kelopak sakura kosmik menghangatkan hubungan sosial dan pertemanan.",
    buffs: {
      npcAffectionBonus: 30,
      cafeDiscount: 20,
      datingSuccess: 25,
    },
    lore: "Aroma bunga sakura antariksa melembutkan hati NPC dan membuka kisah-kisah romantis baru.",
  },
  {
    id: "celestial_harmony",
    name: "Celestial Harmony",
    emoji: "💎",
    color: "#E2E8F0",
    secondaryColor: "#94A3B8",
    description:
      "Keseimbangan sempurna rasi bintang memperkuat perisai dan ekonomi komunitas.",
    buffs: {
      clanShieldBonus: 25,
      bankInterestBonus: 15,
      craftSuccessRate: 20,
    },
    lore: "Semua rasi bintang tersusun simetris, melindungi wilayah guild dari segala marabahaya.",
  },
];

/**
 * Tier ramalan Omikuji dari tertinggi ke terendah
 * @constant {Array<Object>}
 */
const OMIKUJI_TIERS = [
  {
    tier: "DAI_KICHI",
    name: "Bintang Agung (大吉 - Great Blessing)",
    starCount: 5,
    color: "#FFD700",
    rewardCoin: 1500,
    rewardStamina: 40,
    lore: "Puncak keberuntungan kosmik memayungi setiap langkahmu hari ini!",
  },
  {
    tier: "CHU_KICHI",
    name: "Bintang Menengah (中吉 - Medium Blessing)",
    starCount: 4,
    color: "#06B6D4",
    rewardCoin: 800,
    rewardStamina: 25,
    lore: "Cahaya bintang bersinar hangat membawa kelancaran rezeki dan usaha.",
  },
  {
    tier: "SHO_KICHI",
    name: "Bintang Kecil (小吉 - Small Blessing)",
    starCount: 3,
    color: "#10B981",
    rewardCoin: 400,
    rewardStamina: 15,
    lore: "Kebaikan-kebaikan kecil akan menemanimu sepanjang hari.",
  },
  {
    tier: "KICHI",
    name: "Bintang Tenang (吉 - Neutral Blessing)",
    starCount: 2,
    color: "#C084FC",
    rewardCoin: 200,
    rewardStamina: 10,
    lore: "Hari yang damai untuk belajar, meneliti, dan bersiap menyambut peluang.",
  },
];

/**
 * Daftar konstelasi dengan bonus Stardust
 * @constant {Array<Object>}
 */
const CONSTELLATIONS = [
  {
    name: "Lyra (Harpa Kosmik)",
    star: "Vega",
    bonus: "+150 Stardust",
    stardust: 150,
  },
  {
    name: "Cygnus (Angsa Bintang)",
    star: "Deneb",
    bonus: "+180 Stardust",
    stardust: 180,
  },
  {
    name: "Aquila (Elang Angkasa)",
    star: "Altair",
    bonus: "+200 Stardust",
    stardust: 200,
  },
  {
    name: "Orion (Pemburu Galaksi)",
    star: "Betelgeuse",
    bonus: "+250 Stardust",
    stardust: 250,
  },
  {
    name: "Phoenix (Burung Api Abadi)",
    star: "Ankaa",
    bonus: "+300 Stardust",
    stardust: 300,
  },
  {
    name: "Cassiopeia (Mahkota Ratu)",
    star: "Schedar",
    bonus: "+220 Stardust",
    stardust: 220,
  },
];

// ============================================================================
// ASTRAL SERVICE CLASS
// ============================================================================

class AstralService {
  /**
   * Mengambil instance AIManager secara lazy untuk menghindari circular dependency saat boot.
   * @private
   */
  _getAiManager() {
    return require("../managers/aiManager");
  }

  /**
   * Menentukan cuaca astral guild berbasis analisis sentimen pesan obrolan publik via Gemini.
   * @param {string} guildId
   * @param {string[]} sampleTexts Array teks pesan obrolan publik terkini
   * @returns {Promise<Object>} Data cuaca astral dengan skor sentimen & aura
   */
  async evaluateGuildSentiment(guildId, sampleTexts = []) {
    const today = new Date().toISOString().slice(0, 10);
    const cacheKey = `cache:astral_weather:${guildId || "global"}:${today}`;

    // Cek cache Redis terlebih dahulu
    if (redisManager.isReady) {
      try {
        const cached = await redisManager.get(cacheKey);
        if (cached) return JSON.parse(cached);
      } catch (err) {
        logger.warn(
          "[astralService:evaluateGuildSentiment] Operasi cache Redis gagal: " +
            (err?.message || err),
        );
      }
    }

    let chosenWeather = null;
    let sentimentScore = 75;
    let auraReason = "";

    // Jika ada sampel pesan publik dan Gemini aktif, minta analisis sentimen
    if (Array.isArray(sampleTexts) && sampleTexts.length >= 3) {
      try {
        const ai = this._getAiManager();
        const genAI = ai.getGenAI();
        if (genAI) {
          const sampleSnippet = sampleTexts
            .slice(0, 25)
            .map(
              (t, idx) => `${idx + 1}. ${t.replace(/\n+/g, " ").slice(0, 150)}`,
            )
            .join("\n");

          const prompt = `Kamu adalah pengamat cuaca galaksi Naura Hoshino. Analisis suasana/vibe obrolan server Discord ini dari cuplikan teks berikut:\n\n${sampleSnippet}\n\nTentukan cuaca kosmik mana yang paling cocok dari 6 opsi berikut:\n- aurora_fortune (obrolan ramai, antusias, beruntung)\n- cosmic_storm (kompetitif, bermain game, debat intens)\n- starlit_serenity (tenang, santai, malam hari, rileks)\n- eclipse_shadows (iseng, bercanda gelap, misterius)\n- sakura_breeze (hangat, saling menyemangati, ramah)\n- celestial_harmony (seimbang, kolaboratif, diskusi produktif)\n\nJawab HANYA dalam format JSON valid:\n{"weatherId":"aurora_fortune|cosmic_storm|starlit_serenity|eclipse_shadows|sakura_breeze|celestial_harmony","sentimentScore":85,"auraReason":"deskripsi singkat suasana server 1-2 kalimat"}`;

          const modelName = ai._defaultModel || "gemini-2.5-flash";
          const response = await Promise.race([
            genAI.models.generateContent({
              model: modelName,
              contents: [{ role: "user", parts: [{ text: prompt }] }],
              config: {
                maxOutputTokens: 300,
                temperature: 0.5,
                ...(geminiClient.supportsThinkingConfig(modelName)
                  ? { thinkingConfig: { includeThoughts: false } }
                  : {}),
              },
            }),
            new Promise((_, reject) =>
              setTimeout(
                () =>
                  reject(
                    new DomainError(
                      "GEMINI_TIMEOUT",
                      "Proses AI memakan waktu terlalu lama.",
                    ),
                  ),
                3000,
              ),
            ),
          ]);

          const resolved = geminiClient.extractText(response);
          const jsonMatch = resolved && resolved.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[0]);
            const match = ASTRAL_WEATHERS.find(
              (w) => w.id === parsed.weatherId,
            );
            if (match) {
              chosenWeather = match;
              sentimentScore = Number(parsed.sentimentScore) || 75;
              auraReason = parsed.auraReason || "";
            }
          }
        }
      } catch (e) {
        logger.debug(
          "[astralService:evaluateGuildSentiment] Subrutin AI atau memori gagal: " +
            (e?.message || e),
        );
      }
    }

    // Fallback deterministik jika belum ada cuaca terpilih
    if (!chosenWeather) {
      let hash = 0;
      const str = `${guildId || "naura-global"}-${today}`;
      for (let i = 0; i < str.length; i++) {
        hash = (hash << 5) - hash + str.charCodeAt(i);
        hash |= 0;
      }
      const index = Math.abs(hash) % ASTRAL_WEATHERS.length;
      chosenWeather = ASTRAL_WEATHERS[index];
    }

    const weather = {
      ...chosenWeather,
      date: today,
      guildId: guildId || "global",
      sentimentScore,
      auraReason: auraReason || chosenWeather.lore,
      isAiEvaluated: Boolean(auraReason),
    };

    if (redisManager.isReady) {
      try {
        await redisManager.set(cacheKey, JSON.stringify(weather), 86400);
      } catch (err) {
        logger.warn(
          "[astralService:evaluateGuildSentiment] Operasi cache Redis gagal: " +
            (err?.message || err),
        );
      }
    }

    return weather;
  }

  /**
   * Menghasilkan cuaca astral harian per server (deterministic atau berbasis sentimen)
   * @param {string} guildId
   * @param {string[]} [sampleTexts]
   * @returns {Promise<Object>}
   */
  async getGuildAstralWeather(guildId, sampleTexts = null) {
    if (sampleTexts && sampleTexts.length >= 3) {
      return this.evaluateGuildSentiment(guildId, sampleTexts);
    }

    const today = new Date().toISOString().slice(0, 10);
    const cacheKey = `cache:astral_weather:${guildId || "global"}:${today}`;

    if (redisManager.isReady) {
      try {
        const cached = await redisManager.get(cacheKey);
        if (cached) return JSON.parse(cached);
      } catch (err) {
        logger.warn(
          "[astralService:getGuildAstralWeather] Operasi cache Redis gagal: " +
            (err?.message || err),
        );
      }
    }

    return this.evaluateGuildSentiment(guildId, []);
  }

  /**
   * Menarik ramalan harian Omikuji Bintang
   * @param {string} userId
   * @param {string} displayName
   * @returns {Promise<{ canClaim: boolean, result?: Object, remainingTime?: string }>}
   */
  async drawDailyOmikuji(userId, displayName = "Pengelana") {
    const today = new Date().toISOString().slice(0, 10);
    const userKey = `cache:astral_omikuji:${userId}:${today}`;

    if (redisManager.isReady) {
      try {
        const alreadyDrawn = await redisManager.get(userKey);
        if (alreadyDrawn) {
          return {
            canClaim: false,
            result: JSON.parse(alreadyDrawn),
            message: `Kamu sudah menarik Omikuji Bintang hari ini! Kembali lagi besok setelah pergantian tengah malam ya, ${displayName}~ ✨`,
          };
        }
      } catch (err) {
        logger.warn(
          "[astralService:drawDailyOmikuji] Operasi cache Redis gagal: " +
            (err?.message || err),
        );
      }
    }

    // Hitung roll acak dengan pembobotan
    const roll = Math.random() * 100;
    let tierObj = OMIKUJI_TIERS[3]; // KICHI default
    if (roll < 15) {
      tierObj = OMIKUJI_TIERS[0]; // DAI_KICHI (15%)
    } else if (roll < 45) {
      tierObj = OMIKUJI_TIERS[1]; // CHU_KICHI (30%)
    } else if (roll < 75) {
      tierObj = OMIKUJI_TIERS[2]; // SHO_KICHI (30%)
    }

    const categories = {
      wealth: Math.floor(Math.random() * 30) + 70,
      romance: Math.floor(Math.random() * 30) + 70,
      adventure: Math.floor(Math.random() * 30) + 70,
      mood: Math.floor(Math.random() * 30) + 70,
    };

    const luckyNumber = Math.floor(Math.random() * 99) + 1;
    const luckyColor = [
      "Sakura Pink",
      "Cyber Cyan",
      "Emerald Green",
      "Neon Gold",
      "Astral Violet",
    ][Math.floor(Math.random() * 5)];

    const personalQuotes = [
      `"Langkah berani yang ${displayName} ambil hari ini akan membuahkan hasil manis di masa depan."`,
      `"Dengarkan intuisimu, ${displayName}. Semesta sedang menuntunmu ke arah yang tepat."`,
      `"Pertahankan senyuman dan kehangatanmu, ${displayName}. Energimu menerangi sekeliling."`,
      `"Hari yang sempurna bagi ${displayName} untuk mencoba hal baru dan merajut koneksi berharga."`,
    ];
    const personalQuote =
      personalQuotes[Math.floor(Math.random() * personalQuotes.length)];

    const result = {
      date: today,
      userId,
      displayName,
      tier: tierObj,
      categories,
      luckyNumber,
      luckyColor,
      personalQuote,
    };

    if (redisManager.isReady) {
      try {
        await redisManager.set(userKey, JSON.stringify(result), 86400);
      } catch (err) {
        logger.warn(
          "[astralService:drawDailyOmikuji] Operasi cache Redis gagal: " +
            (err?.message || err),
        );
      }
    }

    return {
      canClaim: true,
      result,
    };
  }

  /**
   * Mengamati rasi bintang server
   * @param {string} userId
   * @param {string} displayName
   * @returns {Object}
   */
  observeConstellation(userId, displayName = "Pengelana") {
    const selected =
      CONSTELLATIONS[Math.floor(Math.random() * CONSTELLATIONS.length)];
    return {
      userId,
      displayName,
      constellation: selected,
      timestamp: new Date().toISOString(),
    };
  }
}

// ============================================================================
// MODULE EXPORTS
// ============================================================================

module.exports = new AstralService();
