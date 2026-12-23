"use strict";

/**
 * Rute publik dashboard: statistik bot, statistik ekonomi, daftar item, dan
 * leaderboard. Semuanya read-only sehingga tidak butuh login.
 */

const express = require("express");
const os = require("os");
const { logger } = require("../../src/managers/logger");
const UserProfile = require("../../src/models/UserProfile");
const env = require("../../src/config/env");
const { formatUptime, formatMemory } = require("../utils/format");
const { isOwner } = require("../middleware/auth");

const LEADERBOARD_CACHE_TTL = 60; // detik
const ECONOMY_STATS_CACHE_KEY = "economy_stats_global:v2";

function safeRedis() {
  try {
    const redisManager = require("../../src/managers/redisManager");
    if (redisManager.client && redisManager.client.isReady) return redisManager;
  } catch {
    // Redis opsional; abaikan bila tidak tersedia.
  }
  return null;
}

module.exports = (client) => {
  const router = express.Router();

  /** Avatar bot dipakai sebagai gambar cadangan di seluruh dashboard. */
  const botAvatar = () =>
    client.user
      ? client.user.displayAvatarURL({ extension: "png", size: 512 })
      : "/assets/core/avatar.png";

  // --- Statistik ringkas untuk kartu di beranda ---
  router.get("/api/stats", async (req, res) => {
    let totalRegisteredUsers = 0;
    try {
      totalRegisteredUsers = await UserProfile.count();
    } catch (e) {
      logger.warn("[API STATS] Gagal menghitung UserProfile:", e.message);
    }

    const memory = formatMemory(os);

    res.json({
      botName: client.user ? client.user.username : "Naura Hoshino",
      avatar: botAvatar(),
      servers: client.guilds.cache.size,
      users:
        totalRegisteredUsers ||
        client.guilds.cache.reduce(
          (acc, guild) => acc + (guild.memberCount || 0),
          0,
        ),
      ping: client.ws.ping,
      uptime: formatUptime(client.uptime),
      ram: `${memory.usedGb}GB / ${memory.totalGb}GB`,
      ramPercent: memory.percent,
      botVersion: env.BOT_VERSION,
      engineVersion: env.ENGINE_VERSION,
      partnership: env.PARTNERSHIP,
    });
  });

  // --- Versi sistem & info konfigurasi env.js ---
  router.get("/api/version", (req, res) => {
    res.json({
      botVersion: env.BOT_VERSION,
      engineVersion: env.ENGINE_VERSION,
      partnership: env.PARTNERSHIP,
      nodeVersion: process.version,
    });
  });

  // --- Peredaran uang global, dicache 5 menit ---
  router.get("/api/economy_stats", async (req, res) => {
    try {
      const redis = safeRedis();
      if (redis) {
        const cached = await redis.getCache(ECONOMY_STATS_CACHE_KEY);
        if (cached) return res.json(cached);
      }

      const UserSurvival = require("../../src/models/UserSurvival");
      const [totalCoins, totalVouchers, totalUsers] = await Promise.all([
        UserSurvival.sum("sukamajuCoins"),
        UserSurvival.sum("scholarshipVouchers"),
        UserSurvival.count(),
      ]);

      const stats = {
        total_star_fragments: totalCoins ?? 0,
        total_coupons: totalVouchers ?? 0,
        total_users: totalUsers,
      };

      if (redis) await redis.setCache(ECONOMY_STATS_CACHE_KEY, stats, 300);
      return res.json(stats);
    } catch (error) {
      logger.error("[API ECONOMY STATS] Error:", error);
      return res
        .status(500)
        .json({ error: "Naura gagal memuat statistik ekonomi." });
    }
  });

  // --- Katalog item RPG ---
  router.get("/api/rpg/items", (req, res) => {
    try {
      const items = require("../../src/survival/data/items");
      res.json(items);
    } catch (e) {
      logger.error("[API RPG ITEMS] Error:", e);
      res.status(500).json({ error: "Naura gagal memuat daftar item." });
    }
  });

  // --- Analitik Musik Mabar (Realtime dari Database) ---
  router.get("/api/analytics/music-friends", async (req, res) => {
    try {
      const sessionUserId =
        req.user?.id || req.session?.passport?.user?.id || null;
      if (sessionUserId) {
        const myProfile = await UserProfile.findOne({
          where: { userId: sessionUserId },
          attributes: [
            "userId",
            "music_trackingData",
            "music_tracksListened",
            "music_totalDurationMs",
          ],
        });
        if (myProfile && myProfile.music_trackingData) {
          let raw = myProfile.music_trackingData;
          if (typeof raw === "string") {
            try {
              raw = JSON.parse(raw);
            } catch (e) {
              raw = null;
            }
          }
          if (raw && raw.friends && Object.keys(raw.friends).length > 0) {
            const list = Object.entries(raw.friends).map(([key, obj]) => ({
              name: typeof obj === "object" && obj && obj.name ? obj.name : key,
              count:
                typeof obj === "object" && obj
                  ? Number(obj.tracks) || Number(obj.count) || 1
                  : 1,
              durationMs:
                typeof obj === "object" && obj
                  ? Number(obj.durationMs) || 0
                  : Number(obj) || 0,
            }));
            return res.json({ source: "user", friends: list });
          }
        }
      }

      // Query agregat dari database UserProfile jika belum ada data mabar personal
      const profiles = await UserProfile.findAll({
        attributes: [
          "userId",
          "music_tracksListened",
          "music_totalDurationMs",
          "music_trackingData",
          "music_topFriend",
        ],
        order: [["music_totalDurationMs", "DESC"]],
        limit: 25,
      });

      const aggregatedFriends = new Map();

      for (const p of profiles) {
        let tracking = p.music_trackingData;
        if (typeof tracking === "string") {
          try {
            tracking = JSON.parse(tracking);
          } catch (e) {
            tracking = null;
          }
        }
        if (
          tracking &&
          tracking.friends &&
          typeof tracking.friends === "object"
        ) {
          for (const [key, obj] of Object.entries(tracking.friends)) {
            const name =
              typeof obj === "object" && obj && obj.name ? obj.name : key;
            const count =
              typeof obj === "object" && obj
                ? Number(obj.tracks) || Number(obj.count) || 1
                : 1;
            const dur =
              typeof obj === "object" && obj
                ? Number(obj.durationMs) || 0
                : Number(obj) || 0;
            const existing = aggregatedFriends.get(name) || {
              name,
              count: 0,
              durationMs: 0,
            };
            existing.count += count;
            existing.durationMs += dur;
            aggregatedFriends.set(name, existing);
          }
        }
      }

      const list = Array.from(aggregatedFriends.values());

      // Jika belum ada riwayat mabar antar user, ambil dari top pemutar musik di database
      if (list.length === 0 && profiles.length > 0) {
        for (const p of profiles) {
          if (p.music_tracksListened > 0 || p.music_totalDurationMs > 0) {
            let uName = "Member #" + p.userId.slice(-4);
            const cached = client.users?.cache?.get(p.userId);
            if (cached) uName = cached.username;
            list.push({
              name: uName,
              count: p.music_tracksListened || 0,
              durationMs: p.music_totalDurationMs || 0,
            });
          }
        }
      }

      return res.json({ source: "community", friends: list });
    } catch (err) {
      logger.error("[API MUSIC ANALYTICS] Error:", err);
      return res.status(500).json({ error: "Gagal memuat analitik musik." });
    }
  });

  // --- Leaderboard ---
  router.get("/api/leaderboard", async (req, res) => {
    // Leaderboard bisa lambat karena query DB + Discord API fetch
    req.timeoutMs = 90000;
    try {
      const type = String(req.query.type || "wealth");
      const limitNum = Math.min(
        Math.max(parseInt(req.query.limit, 10) || 20, 1),
        50,
      );

      const cacheKey = `leaderboard_public:v2_${type}_${limitNum}`;
      const redis = safeRedis();
      if (redis) {
        const cached = await redis.getCache(cacheKey);
        if (cached && cached.publicPayload)
          return res.json(cached.publicPayload);
      }

      const UserSurvival = require("../../src/models/UserSurvival");

      const profileAttributes = [
        "userId",
        "pratamaDollars",
        "economy_bank",
        "leveling_level",
        "leveling_xp",
        "minigame_triviaScore",
        "music_tracksListened",
        "isPremium",
      ];

      let topProfiles;

      if (type === "rpg_level") {
        // Perbaikan: peringkat RPG kini diurutkan langsung di tabel survival.
        // Versi lama mengambil 20 baris acak (ORDER BY userId) lalu baru
        // menyortirnya, sehingga papan peringkat tidak pernah benar.
        const topSurvival = await UserSurvival.findAll({
          order: [
            ["survival_level", "DESC"],
            ["survival_xp", "DESC"],
          ],
          limit: limitNum,
        });
        const orderedIds = topSurvival.map((s) => s.userId);

        if (orderedIds.length === 0) {
          topProfiles = [];
        } else {
          const found = await UserProfile.findAll({
            attributes: profileAttributes,
            where: { userId: orderedIds },
          });
          const byId = new Map(found.map((p) => [p.userId, p]));
          topProfiles = orderedIds
            .map((id) => byId.get(id) || UserProfile.build({ userId: id }))
            .filter(Boolean);
        }
      } else {
        let orderExpr;
        if (type === "nc") {
          orderExpr = [["pratamaDollars", "DESC"]];
        } else if (type === "xp" || type === "chat_level") {
          orderExpr = [
            ["leveling_level", "DESC"],
            ["leveling_xp", "DESC"],
          ];
        } else if (type === "trivia") {
          orderExpr = [["minigame_triviaScore", "DESC"]];
        } else if (type === "music") {
          orderExpr = [["music_tracksListened", "DESC"]];
        } else if (type === "nsf" || type === "wealth") {
          const topSurvival = await UserSurvival.findAll({
            order: [["sukamajuCoins", "DESC"]],
            limit: limitNum,
          });
          const orderedIds = topSurvival.map((s) => s.userId);

          if (orderedIds.length === 0) {
            topProfiles = [];
          } else {
            const found = await UserProfile.findAll({
              attributes: profileAttributes,
              where: { userId: orderedIds },
            });
            const byId = new Map(found.map((p) => [p.userId, p]));
            topProfiles = orderedIds
              .map((id) => byId.get(id) || UserProfile.build({ userId: id }))
              .filter(Boolean);
          }
        } else if (type === "quest") {
          const topSurvival = await UserSurvival.findAll({
            order: [
              ["survival_level", "DESC"],
              ["survival_xp", "DESC"],
            ],
            limit: limitNum,
          });
          const orderedIds = topSurvival.map((s) => s.userId);
          if (orderedIds.length === 0) {
            topProfiles = [];
          } else {
            const found = await UserProfile.findAll({
              attributes: profileAttributes,
              where: { userId: orderedIds },
            });
            const byId = new Map(found.map((p) => [p.userId, p]));
            topProfiles = orderedIds
              .map((id) => byId.get(id) || UserProfile.build({ userId: id }))
              .filter(Boolean);
          }
        }

        if (
          type !== "wealth" &&
          type !== "nsf" &&
          type !== "quest" &&
          type !== "rpg_level"
        ) {
          topProfiles = await UserProfile.findAll({
            attributes: profileAttributes,
            order: orderExpr,
            limit: limitNum,
          });
        }
      }

      const userIds = topProfiles.map((p) => p.userId);
      const survivalMap = {};
      if (userIds.length > 0) {
        const survs = await UserSurvival.findAll({
          where: { userId: userIds },
        });
        survs.forEach((s) => {
          survivalMap[s.userId] = s;
        });
      }

      const fallbackAvatar = botAvatar();

      const lbData = await Promise.all(
        topProfiles.map(async (u) => {
          let name = "Pengguna Misterius";
          let avatar = fallbackAvatar;

          // Pakai cache dulu agar tidak memukul REST API Discord 20x per request.
          const cachedUser = client?.users?.cache?.get(u.userId);
          const dUser =
            cachedUser ||
            (await client?.users?.fetch?.(u.userId)?.catch(() => null));
          if (dUser) {
            name = dUser.username;
            avatar = dUser.displayAvatarURL({ extension: "png", size: 128 });
          }

          const surv = survivalMap[u.userId];
          const wallet = u.economy_wallet || 0;
          const bank = u.economy_bank || 0;

          return {
            userId: u.userId,
            name,
            avatar,
            wallet,
            bank,
            netWorth: wallet + bank,
            starFragments: surv?.starFragments || 0,
            chatLevel: u.leveling_level || 1,
            chatXp: u.leveling_xp || 0,
            rpgLevel: surv?.survival_level || 1,
            rpgXp: surv?.survival_xp || 0,
            points: u.minigame_triviaScore || 0,
            tracks: u.music_tracksListened || 0,
            isPremium: !!u.isPremium,
            isOwner: isOwner(u.userId),
          };
        }),
      );

      const entries = lbData.map((item, idx) => {
        let val = item.netWorth;
        if (type === "nc") val = item.netWorth;
        else if (type === "nsf") val = item.starFragments;
        else if (type === "xp") val = item.chatXp || item.rpgXp;
        else if (type === "quest") val = item.rpgLevel || 1;
        return {
          ...item,
          rank: idx + 1,
          username: item.name,
          displayName: item.name,
          level: item.chatLevel || item.rpgLevel || 1,
          value: val,
        };
      });

      let selfRank = null;
      let selfEntry = null;
      const sessionUserId =
        req.user?.id || req.session?.passport?.user?.id || null;
      if (sessionUserId) {
        const selfIdx = entries.findIndex((e) => e.userId === sessionUserId);
        if (selfIdx !== -1) {
          selfRank = selfIdx + 1;
          selfEntry = entries[selfIdx];
        } else {
          let realLevel = 1;
          let realVal = 0;
          let computedRank = null;
          try {
            const { Op } = require("sequelize");
            const [selfProf, selfSurv] = await Promise.all([
              UserProfile.findByPk(sessionUserId, { raw: true }),
              UserSurvival.findByPk(sessionUserId, { raw: true }),
            ]);
            if (selfProf || selfSurv) {
              realLevel =
                selfProf?.leveling_level || selfSurv?.survival_level || 1;
              if (type === "nsf") {
                realVal = Number(selfSurv?.sukamajuCoins || 0);
                computedRank =
                  (await UserSurvival.count({
                    where: { sukamajuCoins: { [Op.gt]: realVal } },
                  })) + 1;
              } else if (type === "xp") {
                realVal = Number(
                  selfProf?.leveling_xp || selfSurv?.survival_xp || 0,
                );
                computedRank =
                  (await UserProfile.count({
                    where: { leveling_xp: { [Op.gt]: realVal } },
                  })) + 1;
              } else if (type === "quest") {
                realVal = Number(selfSurv?.survival_level || 1);
                computedRank =
                  (await UserSurvival.count({
                    where: { survival_level: { [Op.gt]: realVal } },
                  })) + 1;
              } else {
                const wallet = Number(selfProf?.pratamaDollars || 0);
                const bank = Number(selfProf?.economy_bank || 0);
                realVal = wallet + bank;
                computedRank =
                  (await UserProfile.count({
                    where: { pratamaDollars: { [Op.gt]: wallet } },
                  })) + 1;
              }
            }
          } catch (_) {}
          selfRank = computedRank;
          selfEntry = {
            rank: computedRank,
            userId: sessionUserId,
            username: req.user?.username || "Kamu",
            displayName: req.user?.displayName || "Kamu",
            avatar: req.user?.avatar
              ? `https://cdn.discordapp.com/avatars/${sessionUserId}/${req.user.avatar}.png`
              : fallbackAvatar,
            level: realLevel,
            value: realVal,
          };
        }
      }

      const responseData = {
        success: true,
        type,
        range: req.query.range || "all",
        entries,
        selfRank,
        selfEntry,
        leaderboard: entries,
      };

      if (redis)
        await redis.setCache(
          cacheKey,
          {
            publicPayload: { ...responseData, selfRank: null, selfEntry: null },
          },
          LEADERBOARD_CACHE_TTL,
        );
      return res.json(responseData);
    } catch (error) {
      logger.error("[API LEADERBOARD] Error:", error);
      return res.status(500).json({ error: "Naura gagal memuat leaderboard." });
    }
  });

  // ------------------------------------------------------------------
  // Katalog 32 Pencapaian & Progres Trofi SSOT (Publik & Terautentikasi)
  // ------------------------------------------------------------------
  router.get("/api/achievements", async (req, res) => {
    try {
      const achievementsPool = require("../../src/survival/data/achievementsData");
      const UserAchievement = require("../../src/models/UserAchievement");

      let rawUnlockedIds = [];
      let activeTitle = null;

      if (
        typeof req.isAuthenticated === "function" &&
        req.isAuthenticated() &&
        req.user
      ) {
        const userAch = await UserAchievement.findByPk(req.user.id);
        if (userAch) {
          rawUnlockedIds = Array.isArray(userAch.unlockedAchievements)
            ? userAch.unlockedAchievements
            : [];
          activeTitle = userAch.activeTitle || null;
        }
      }

      const validIds = new Set(achievementsPool.map((a) => a.id));
      const unlockedIds = [
        ...new Set(rawUnlockedIds.filter((id) => validIds.has(id))),
      ];
      const unlockedSet = new Set(unlockedIds);

      const list = achievementsPool.map((ach) => {
        const isUnlocked = unlockedSet.has(ach.id);
        return {
          id: ach.id,
          title: ach.title,
          description: ach.description,
          emoji: ach.emoji,
          color: ach.color,
          category: ach.category,
          categoryLabel: ach.categoryLabel,
          tier: ach.tier,
          tierLabel: ach.tierLabel,
          rarity: ach.rarity,
          rewards: ach.rewards,
          rewardLabel: ach.rewardLabel,
          unlocked: isUnlocked,
          status: isUnlocked ? "unlocked" : "locked",
        };
      });

      const categories = (achievementsPool.CATEGORIES || []).map((cat) => {
        const items = list.filter((a) => a.category === cat.id);
        return {
          id: cat.id,
          label: cat.label,
          shortLabel: cat.shortLabel,
          total: items.length,
          unlocked: items.filter((a) => a.unlocked).length,
        };
      });

      const unlockedCount = unlockedIds.length;
      const totalCount = achievementsPool.length;
      const percentage =
        totalCount > 0 ? Math.round((unlockedCount / totalCount) * 100) : 0;

      return res.json({
        success: true,
        total: totalCount,
        unlockedCount,
        percentage,
        activeTitle,
        categories,
        achievements: list,
      });
    } catch (e) {
      logger.error("[API ACHIEVEMENTS] Error:", e);
      return res
        .status(500)
        .json({ success: false, error: "Gagal memuat katalog pencapaian." });
    }
  });

  // ------------------------------------------------------------------
  // 6. Server Treasury Summary (publik, read-only)
  // Menampilkan alokasi 4 saluran kas server sesuai Currency V2.
  // ------------------------------------------------------------------
  router.get("/api/treasury/summary", async (req, res) => {
    try {
      const ServerTreasury = require("../../src/models/ServerTreasury");
      const UserSurvival = require("../../src/models/UserSurvival");

      let treasury = null;
      try {
        treasury = await ServerTreasury.findOne({
          order: [["updatedAt", "DESC"]],
        });
      } catch (_) {}

      let totalWallet = 0;
      let totalBank = 0;
      let totalStarFragments = 0;
      try {
        totalWallet = (await UserProfile.sum("pratamaDollars")) || 0;
        totalBank = (await UserProfile.sum("economy_bank")) || 0;
      } catch (_) {}
      try {
        totalStarFragments = (await UserSurvival.sum("sukamajuCoins")) || 0;
      } catch (_) {}

      const treasuryNsf = treasury
        ? Number(treasury.lotteryJackpot || 0) +
          Number(treasury.noviceAidPool || 0) +
          Number(treasury.wanderingMerchantPool || 0)
        : 0;

      const allocation = {
        infrastructure: {
          label: "Kas Infrastruktur",
          pct: 40,
          value: totalBank || 0,
          color: "#34D399",
        },
        lottery: {
          label: "Pool Undian (Lottery)",
          pct: 25,
          value: treasury ? Number(treasury.lotteryJackpot || 0) : 0,
          color: "#FBBF24",
        },
        subsidy: {
          label: "Subsidi Pemula (Novice Aid)",
          pct: 20,
          value: treasury ? Number(treasury.noviceAidPool || 0) : 0,
          color: "#86EFAC",
        },
        merchant: {
          label: "Insentif Pedagang (Merchant Pool)",
          pct: 15,
          value: treasury ? Number(treasury.wanderingMerchantPool || 0) : 0,
          color: "#F87171",
        },
      };

      return res.json({
        success: true,
        updatedAt: treasury ? treasury.updatedAt : new Date().toISOString(),
        pools_nc: {
          total_wallet: totalWallet,
          total_bank: totalBank,
        },
        pools_nsf: {
          total_star_fragments: totalStarFragments,
          treasury_total: treasuryNsf,
        },
        allocation,
        last_lottery_draw: treasury ? treasury.lastLotteryDrawAt : null,
      });
    } catch (err) {
      logger.error("[API TREASURY] Error:", err);
      return res
        .status(500)
        .json({ success: false, error: "Gagal memuat data treasury." });
    }
  });

  return router;
};
