"use strict";

const express = require("express");
const { requireApiLogin, isOwner } = require("../../middleware/auth");
const { pushState } = require("./helpers");
const { validate, schemas } = require("../../middleware/validation");
const {
  isRealDiscordUserId,
  buildRealUserIdSequelizeWhere,
} = require("../../utils/leaderboardUserFilter");

function register(router, client) {
  const resolveRealDiscordUser = async (userId) => {
    if (!isRealDiscordUserId(userId)) return null;
    const uid = String(userId);
    let user = client.users?.cache?.get(uid);
    if (!user && client.users?.fetch) {
      try {
        user = await client.users.fetch(uid);
      } catch (_) {
        user = null;
      }
    }
    return user;
  };
  // --- 1. Mutasi Saldo Deposit (Atomic) ---
  router.post(
    "/economy/deposit",
    requireApiLogin,
    validate(schemas.DepositRequest),
    async (req, res) => {
      try {
        const amount = req.validated.amount;
        const cacheManager = require("../../../src/managers/cacheManager");
        const result = await cacheManager.moveProfileSavings(
          req.user.id,
          amount,
          true,
        );
        if (!result.ok) {
          const insufficient =
            result.reason === "insufficient" || result.reason === "no_profile";
          return res.status(insufficient ? 400 : 503).json({
            error: insufficient
              ? "Saldo dompet tidak mencukupi."
              : "Gagal memproses setoran.",
          });
        }
        return res.json({
          success: true,
          message: `Berhasil menyetor ${amount.toLocaleString("id-ID")} NC ke bank.`,
        });
      } catch (err) {
        return res.status(500).json({ error: "Gagal memproses setoran." });
      }
    },
  );

  // --- 2. Mutasi Saldo Withdraw (Atomic) ---
  router.post(
    "/economy/withdraw",
    requireApiLogin,
    validate(schemas.WithdrawRequest),
    async (req, res) => {
      try {
        const amount = req.validated.amount;
        const cacheManager = require("../../../src/managers/cacheManager");
        const result = await cacheManager.moveProfileSavings(
          req.user.id,
          amount,
          false,
        );
        if (!result.ok) {
          const insufficient =
            result.reason === "insufficient" || result.reason === "no_profile";
          return res.status(insufficient ? 400 : 503).json({
            error: insufficient
              ? "Saldo bank tidak mencukupi."
              : "Gagal memproses penarikan.",
          });
        }
        return res.json({
          success: true,
          message: `Berhasil menarik ${amount.toLocaleString("id-ID")} NC dari bank.`,
        });
      } catch (err) {
        return res.status(500).json({ error: "Gagal memproses penarikan." });
      }
    },
  );

  // --- 3. Mutasi Saldo Transfer (Atomic & Validated) ---
  router.post(
    "/economy/transfer",
    requireApiLogin,
    validate(schemas.TransferRequest),
    async (req, res) => {
      try {
        const amount = req.validated.amount;
        const rawTarget = String(req.validated.target).trim().replace(/^@/, "");
        const cacheManager = require("../../../src/managers/cacheManager");
        const replay = await cacheManager.getProfileTransferReplay(
          req.user.id,
          req.validated.requestId,
          amount,
          rawTarget,
        );
        if (replay?.ok)
          return res.json({
            success: true,
            message: `Berhasil mentransfer ${amount.toLocaleString("id-ID")} NC ke ${rawTarget}.`,
          });
        if (replay?.reason === "request_conflict")
          return res.status(409).json({
            error: "ID transaksi sudah digunakan untuk transfer lain.",
          });
        if (replay)
          return res.status(503).json({ error: "Gagal memeriksa transfer." });

        const UserProfile = require("../../../src/models/UserProfile");
        let targetUserId = null;
        if (/^\d{15,21}$/.test(rawTarget)) {
          targetUserId = rawTarget;
        } else {
          const cached = client.users?.cache?.find(
            (u) =>
              u.username?.toLowerCase() === rawTarget.toLowerCase() ||
              u.globalName?.toLowerCase() === rawTarget.toLowerCase(),
          );
          if (cached) {
            targetUserId = cached.id;
          } else {
            const found = await UserProfile.findOne({
              where: { userId: rawTarget },
            });
            if (found) targetUserId = found.userId;
          }
        }

        if (!targetUserId) {
          return res.status(404).json({ error: "Penerima tidak ditemukan." });
        }
        if (targetUserId === req.user.id) {
          return res
            .status(400)
            .json({ error: "Tidak dapat mentransfer ke diri sendiri." });
        }

        const transfer = await cacheManager.transferProfileWallet(
          req.user.id,
          targetUserId,
          amount,
          { requestId: req.validated.requestId, requestTarget: rawTarget },
        );
        if (!transfer.ok) {
          if (transfer.reason === "request_conflict")
            return res.status(409).json({
              error: "ID transaksi sudah digunakan untuk transfer lain.",
            });
          if (
            transfer.reason === "insufficient" ||
            transfer.reason === "no_profile"
          )
            return res
              .status(400)
              .json({ error: "Saldo dompet tidak mencukupi." });
          if (transfer.reason === "recipient_limit")
            return res
              .status(400)
              .json({ error: "Saldo penerima mencapai batas." });
          return res.status(503).json({ error: "Gagal memproses transfer." });
        }
        return res.json({
          success: true,
          message: `Berhasil mentransfer ${amount.toLocaleString("id-ID")} NC ke ${rawTarget}.`,
        });
      } catch (err) {
        return res.status(500).json({ error: "Gagal memproses transfer." });
      }
    },
  );

  // --- 4. Realtime Leaderboard (Economy, Leveling, Survival) ---
  router.get("/realtime/leaderboard", async (req, res) => {
    // Leaderboard bisa lambat karena query DB + Discord API fetch
    req.timeoutMs = 90000;
    try {
      const UserProfile = require("../../../src/models/UserProfile");
      const UserSurvival = require("../../../src/models/UserSurvival");
      const { sequelize } = require("../../../src/config/database");
      const defaultAvatars =
        require("../dashboardAssetPaths").EXPRESSION_AVATARS;
      const realUserWhere = buildRealUserIdSequelizeWhere(sequelize, "userId");

      const limitRaw = Number.parseInt(req.query.limit, 10);
      const offsetRaw = Number.parseInt(req.query.offset, 10);
      const limit =
        Number.isFinite(limitRaw) && limitRaw > 0
          ? Math.min(limitRaw, 100)
          : 10;
      const offset =
        Number.isFinite(offsetRaw) && offsetRaw > 0 ? offsetRaw : 0;
      const scopeGuildId = req.query.guildId
        ? String(req.query.guildId)
        : "global";

      let economyRows = [];
      let economyTotal = 0;
      try {
        economyTotal = await UserProfile.count({ where: realUserWhere });
        const profiles = (
          await UserProfile.findAll({
            where: realUserWhere,
            order: [
              sequelize.literal(
                '(COALESCE("pratamaDollars", 0) + COALESCE(economy_bank, 0)) DESC',
              ),
            ],
            limit,
            offset,
          })
        ).filter((p) => isRealDiscordUserId(p.userId));

        economyRows = await Promise.all(
          profiles.map(async (p, idx) => {
            const discordUser = await resolveRealDiscordUser(p.userId);
            const name =
              discordUser?.globalName ||
              discordUser?.username ||
              `Member #${p.userId.slice(-4)}`;
            let avatar = defaultAvatars[idx % defaultAvatars.length];
            if (discordUser?.displayAvatarURL) {
              avatar = discordUser.displayAvatarURL({
                extension: "png",
                size: 128,
              });
            }
            const wallet = p.economy_wallet || 0;
            const bank = p.economy_bank || 0;
            const total = wallet + bank;
            return {
              rank: offset + idx + 1,
              userId: p.userId,
              name,
              avatar,
              wallet,
              bank,
              total,
              level: p.leveling_level || 1,
              xp: p.leveling_xp || 0,
              isPremium: Boolean(p.isPremium),
              isOwner: isOwner(p.userId),
            };
          }),
        );
      } catch (err) {
        console.warn(
          "[API LEADERBOARD] Error fetching economy rows:",
          err.message,
        );
      }

      let levelingRows = [];
      let levelingTotal = 0;
      try {
        levelingTotal = await UserProfile.count({ where: realUserWhere });
        const lvlProfiles = (
          await UserProfile.findAll({
            where: realUserWhere,
            order: [
              ["leveling_level", "DESC"],
              ["leveling_xp", "DESC"],
            ],
            limit,
            offset,
          })
        ).filter((p) => isRealDiscordUserId(p.userId));
        const UserLeveling = require("../../../src/models/UserLeveling");
        const { Op } = require("sequelize");
        const levelingData = await UserLeveling.findAll({
          where: {
            userId: { [Op.in]: lvlProfiles.map((profile) => profile.userId) },
            ...(scopeGuildId !== "global" ? { guildId: scopeGuildId } : {}),
          },
          raw: true,
        });
        const activityByUser = new Map();
        for (const entry of levelingData) {
          const counts = activityByUser.get(entry.userId) || {
            messageCount: 0,
            voiceMinutes: 0,
          };
          counts.messageCount += Number(entry.messageCount) || 0;
          counts.voiceMinutes += Number(entry.voiceMinutes) || 0;
          activityByUser.set(entry.userId, counts);
        }

        levelingRows = await Promise.all(
          lvlProfiles.map(async (p, idx) => {
            const discordUser = await resolveRealDiscordUser(p.userId);
            const name =
              discordUser?.globalName ||
              discordUser?.username ||
              `Survivor #${p.userId.slice(-4)}`;
            let avatar = defaultAvatars[idx % defaultAvatars.length];
            if (discordUser?.displayAvatarURL) {
              avatar = discordUser.displayAvatarURL({
                extension: "png",
                size: 128,
              });
            }
            const xp = p.leveling_xp || 0;
            return {
              rank: offset + idx + 1,
              userId: p.userId,
              name,
              avatar,
              level: p.leveling_level || 1,
              xp,
              messageCount: activityByUser.get(p.userId)?.messageCount || 0,
              voiceMinutes: activityByUser.get(p.userId)?.voiceMinutes || 0,
              isOwner: isOwner(p.userId),
            };
          }),
        );
      } catch (err) {
        console.warn(
          "[API LEADERBOARD] Error fetching leveling rows:",
          err.message,
        );
      }

      let survivalRows = [];
      let survivalTotal = 0;
      try {
        survivalTotal = await UserSurvival.count({ where: realUserWhere });
        const survProfiles = (
          await UserSurvival.findAll({
            where: realUserWhere,
            order: [
              ["survival_level", "DESC"],
              ["sukamajuCoins", "DESC"],
            ],
            limit,
            offset,
          })
        ).filter((s) => isRealDiscordUserId(s.userId));

        survivalRows = await Promise.all(
          survProfiles.map(async (s, idx) => {
            const discordUser = await resolveRealDiscordUser(s.userId);
            const name =
              discordUser?.globalName ||
              discordUser?.username ||
              `Ranger #${s.userId.slice(-4)}`;
            let avatar = defaultAvatars[idx % defaultAvatars.length];
            if (discordUser?.displayAvatarURL) {
              avatar = discordUser.displayAvatarURL({
                extension: "png",
                size: 128,
              });
            }
            return {
              rank: offset + idx + 1,
              userId: s.userId,
              name,
              avatar,
              starFragments: s.starFragments || 0,
              survivalLevel: s.survival_level || 1,
              currentLocation: s.currentLocation || "jalanan",
              isOwner: isOwner(s.userId),
            };
          }),
        );
      } catch (err) {
        console.warn(
          "[API LEADERBOARD] Error fetching survival rows:",
          err.message,
        );
      }

      res.json({
        success: true,
        data: {
          economy: economyRows,
          leveling: levelingRows,
          survival: survivalRows,
        },
        totals: {
          economy: economyTotal,
          leveling: levelingTotal,
          survival: survivalTotal,
        },
        pagination: { limit, offset },
        scope: { guildId: scopeGuildId },
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // --- 5. Realtime Economy (Total Pools & Stocks) ---
  router.get("/realtime/economy", async (req, res) => {
    try {
      const UserProfile = require("../../../src/models/UserProfile");
      const UserSurvival = require("../../../src/models/UserSurvival");
      const ServerTreasury = require("../../../src/models/ServerTreasury");
      const ServerStock = require("../../../src/models/ServerStock");
      const { sequelize } = require("../../../src/config/database");
      const realUserWhere = buildRealUserIdSequelizeWhere(sequelize, "userId");

      let totalBank = 0;
      let totalWallet = 0;
      let totalCoupons = 0;
      let totalAdishaDiamonds = 0;
      let totalLicensesIssued = 0;
      let totalBaProjectsCompleted = 0;
      let totalPekanPasarContributions = 0;
      let dbSumsOk = false;

      try {
        totalWallet = Number(
          (await UserProfile.sum("pratamaDollars", { where: realUserWhere })) ||
            0,
        );
        totalBank = Number(
          (await UserProfile.sum("economy_bank", { where: realUserWhere })) ||
            0,
        );
        totalCoupons = Number(
          (await UserSurvival.sum("scholarshipVouchers", {
            where: realUserWhere,
          })) || 0,
        );
        totalAdishaDiamonds = Number(
          (await UserSurvival.sum("adishaDiamonds", {
            where: realUserWhere,
          })) || 0,
        );
        dbSumsOk = true;
      } catch (_) {}

      if (dbSumsOk && typeof UserSurvival.findAll === "function") {
        try {
          const {
            extractStoryEndgameSummary,
          } = require("../../../src/survival/helpers/storyEndgameMechanics");
          const survivalRows = await UserSurvival.findAll({
            where: realUserWhere,
            attributes: ["userId", "adishaDiamonds", "rpg_state"],
            raw: true,
          });
          let progressByUser = new Map();
          try {
            const StoryProgress = require("../../../src/models/StoryProgress");
            const progressRows = await StoryProgress.findAll({
              where: realUserWhere,
              attributes: ["userId", "flags", "completedChapters"],
              raw: true,
            });
            progressByUser = new Map(
              (progressRows || []).map((r) => [String(r.userId), r]),
            );
          } catch (_) {}
          for (const sRow of survivalRows || []) {
            if (!isRealDiscordUserId(sRow.userId)) continue;
            const summary = extractStoryEndgameSummary({
              progress: progressByUser.get(String(sRow.userId)) || null,
              survival: sRow,
            });
            totalLicensesIssued += summary.licensesOwned;
            totalBaProjectsCompleted += summary.baProjectsOwned;
            totalPekanPasarContributions += summary.pekanPasarContributions;
          }
        } catch (_) {}
      }

      const treasuryBalanceNc = totalBank || 0;
      let treasuryBalanceNsf = 0;
      let treasury = null;
      try {
        treasury = await ServerTreasury.findOne({
          order: [["updatedAt", "DESC"]],
        });
        if (treasury) {
          treasuryBalanceNsf =
            Number(treasury.lotteryJackpot || 0) +
            Number(treasury.noviceAidPool || 0) +
            Number(treasury.wanderingMerchantPool || 0);
        }
      } catch (_) {
        treasuryBalanceNsf = 0;
      }

      let topUsers = [];
      try {
        const profiles = (
          await UserProfile.findAll({
            where: realUserWhere,
            order: [["pratamaDollars", "DESC"]],
            limit: 8,
          })
        ).filter((p) => isRealDiscordUserId(p.userId));
        topUsers = await Promise.all(
          profiles.map(async (p) => {
            const discordUser = await resolveRealDiscordUser(p.userId);
            return {
              userId: p.userId,
              name:
                discordUser?.globalName ||
                discordUser?.username ||
                `Member #${p.userId.slice(-4)}`,
              level: p.leveling_level || 1,
              wallet: p.economy_wallet || 0,
              bank: p.economy_bank || 0,
              isPremium: !!p.isPremium,
            };
          }),
        );
      } catch (_) {}

      let stocks = [];
      try {
        const stockRows = await ServerStock.findAll({
          order: [["currentPrice", "DESC"]],
        });
        if (stockRows && stockRows.length > 0) {
          stocks = stockRows.map((s) => {
            const cur = Number(s.currentPrice || 0);
            const prev = Number(s.previousPrice || cur);
            const diff = cur - prev;
            const pct = prev > 0 ? ((diff / prev) * 100).toFixed(1) : "0.0";
            const trend = diff > 0 ? "up" : diff < 0 ? "down" : "flat";
            const sign = diff > 0 ? "+" : "";
            return {
              symbol: s.ticker,
              name: s.name,
              price: Math.round(cur),
              previousPrice: Math.round(prev),
              change: `${sign}${pct}%`,
              trend,
              dividendYield: s.dividendYield,
              availableShares: s.availableShares,
              totalShares: s.totalShares,
              isHighRisk: !!s.isHighRisk,
            };
          });
        }
      } catch (_) {}

      if (!dbSumsOk)
        return res
          .status(503)
          .json({ success: false, error: "Data ekonomi belum tersedia." });

      res.json({
        success: true,
        data: {
          treasuryBalanceNsf,
          treasuryBalanceNc,
          totalCoupons,
          totalAdishaDiamonds,
          totalLicensesIssued,
          totalBaProjectsCompleted,
          totalPekanPasarContributions,
          totalBank,
          totalWallet,
          stocks,
          userEconomy: topUsers,
          treasury: {
            infra: treasuryBalanceNc || totalBank || 0,
            lottery: Number(treasury?.lotteryJackpot || 0),
            subsidy: Number(treasury?.noviceAidPool || 0),
            merchant: Number(treasury?.wanderingMerchantPool || 0),
          },
        },
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // --- 6. Market History (Chart Points) ---
  router.get("/economy/market-history", async (req, res) => {
    try {
      const rawSymbol = (req.query.symbol || "NAURA_COIN").toUpperCase();
      const period = req.query.period || "7d";
      const ServerStock = require("../../../src/models/ServerStock");

      let stock = null;
      try {
        stock = await ServerStock.findOne({ where: { ticker: rawSymbol } });
        if (!stock) {
          stock = await ServerStock.findByPk(rawSymbol);
        }
        if (!stock) {
          const allStocks = await ServerStock.findAll();
          stock = allStocks.find(
            (s) =>
              s.ticker.toUpperCase() === rawSymbol ||
              s.ticker.toUpperCase().startsWith(rawSymbol) ||
              rawSymbol.startsWith(s.ticker.toUpperCase()),
          );
        }
      } catch (_) {}

      if (!stock)
        return res
          .status(404)
          .json({ success: false, error: "Saham tidak ditemukan." });
      const currentPrice = Number(stock.currentPrice) || 0;
      const stockName = stock ? stock.name : "Naura Stock Market";
      const symbol = stock ? stock.ticker : rawSymbol;

      let labels = [];
      let prices = [];

      if (
        stock &&
        Array.isArray(stock.history24h) &&
        stock.history24h.length > 0
      ) {
        const pts = stock.history24h.slice(-24);
        labels = pts.map((p) => {
          const d = new Date(p.timestamp || Date.now());
          return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
        });
        prices = pts.map((p) =>
          Math.round(Number(p.close || p.price || currentPrice)),
        );
      }

      res.json({
        success: true,
        data: {
          symbol,
          name: stockName,
          period,
          currentPrice: Math.round(currentPrice),
          labels,
          prices,
        },
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // --- 7. Economy Top Holders ---
  router.get("/economy/top-holders", async (req, res) => {
    try {
      const limit = Math.min(
        Math.max(parseInt(req.query.limit, 10) || 10, 1),
        50,
      );
      const UserProfile = require("../../../src/models/UserProfile");
      const { sequelize } = require("../../../src/managers/dbManager");

      const realUserWhere = buildRealUserIdSequelizeWhere(sequelize, "userId");
      let holders = [];
      try {
        const profiles = (
          await UserProfile.findAll({
            where: realUserWhere,
            order: [
              sequelize
                ? [
                    sequelize.literal(
                      'COALESCE("pratamaDollars", 0) + COALESCE(economy_bank, 0)',
                    ),
                    "DESC",
                  ]
                : ["pratamaDollars", "DESC"],
            ],
            limit,
          })
        ).filter((p) => isRealDiscordUserId(p.userId));

        holders = await Promise.all(
          profiles.map(async (p, idx) => {
            const discordUser = await resolveRealDiscordUser(p.userId);
            const name =
              discordUser?.globalName ||
              discordUser?.username ||
              `Pemain #${p.userId.slice(-4)}`;
            const avatar =
              discordUser?.displayAvatarURL?.({ extension: "png" }) ||
              "/assets/core/avatar.png";
            const wallet = p.economy_wallet || 0;
            const bank = p.economy_bank || 0;
            return {
              rank: idx + 1,
              userId: p.userId,
              name,
              avatar,
              wallet,
              bank,
              total: wallet + bank,
              level: p.leveling_level || 1,
              isPremium: !!p.isPremium,
            };
          }),
        );
      } catch (_) {}

      res.json({ success: true, data: holders });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message, data: [] });
    }
  });

  // --- 8. Economy Recent Transactions ---
  router.get("/economy/recent-transactions", async (req, res) => {
    try {
      const limit = Math.min(
        Math.max(parseInt(req.query.limit, 10) || 10, 1),
        30,
      );
      const MarketAuction = require("../../../src/models/MarketAuction");

      let transactions = [];
      try {
        const auctions = await MarketAuction.findAll({
          order: [["updatedAt", "DESC"]],
          limit,
        });

        transactions = auctions.map((auc, i) => ({
          id: `tx_${auc.id || i}`,
          type: auc.status === "sold" ? "buy" : "trade",
          title: `Lelang ${auc.itemId.replace(/_/g, " ")}`,
          description: `${auc.amount}x item ${auc.itemId} ${auc.status === "sold" ? "terjual ke penawar tertinggi" : "terdaftar di bursa"}`,
          amount: auc.currentBid || auc.startingPrice || 1500,
          currency:
            auc.currency === "coin" || auc.currency === "pd" ? "PD" : "SC",
          timestamp: auc.updatedAt
            ? new Date(auc.updatedAt).getTime()
            : Date.now() - (i + 1) * 3600000,
        }));
      } catch (_) {}

      res.json({ success: true, data: transactions });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message, data: [] });
    }
  });

  // --- 9. Active Caravans Radar ---
  router.get("/caravans/active", async (req, res) => {
    try {
      const tradeEngine = require("../../../src/services/tradeEngine");
      const caravans = await tradeEngine.getActiveCaravans(10);
      res.json({ success: true, caravans });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // --- 10. Federation Hall of Fame ---
  router.get("/federations/hall-of-fame", async (req, res) => {
    try {
      const guildFederationEngine = require("../../../src/survival/engines/guildFederationEngine");
      const limit = Math.min(
        20,
        Math.max(1, parseInt(req.query.limit, 10) || 10),
      );
      const rankings = await guildFederationEngine.getHallOfFame(limit);
      res.json({ success: true, federations: rankings });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // --- 11. Caravan Ambush Alert ---
  router.post("/caravan/ambush-alert", requireApiLogin, async (req, res) => {
    try {
      const { caravanId, ownerUserId, routeName, raiderName, lootAmount } =
        req.body || {};

      const tradeEngine = require("../../../src/services/tradeEngine");
      let isAuthorized = false;

      if (isOwner(req.user.id)) {
        isAuthorized = true;
      } else {
        const userCaravan = await tradeEngine.getActiveCaravan(req.user.id);
        if (
          userCaravan &&
          (!caravanId || String(userCaravan.id) === String(caravanId))
        ) {
          isAuthorized = true;
        }
      }

      if (!isAuthorized) {
        return res.status(403).json({
          success: false,
          error:
            "Akses ditolak: Hanya pemilik karavan aktif atau bot owner yang dapat menyiarkan sinyal darurat penyergapan.",
        });
      }

      const targetOwner = isOwner(req.user.id)
        ? ownerUserId || req.user.id
        : req.user.id;

      const alertPayload = {
        type: "CARAVAN_AMBUSH",
        caravanId: caravanId || "crv_unknown",
        ownerUserId: targetOwner,
        title: "🚨 PERINGATAN: Karavan Disergap!",
        body: `Karavan milikmu di ${routeName || "Rute Antariksa"} sedang disergap oleh ${raiderName || "Klan Rival"}! Kerugian: ${lootAmount || 0} koin.`,
        timestamp: new Date().toISOString(),
      };

      if (req.app && typeof req.app.get === "function") {
        const io = req.app.get("io");
        if (io && typeof io.emit === "function") {
          io.emit("caravan:ambush", alertPayload);
        }
      }

      const hasSub = await pushState.hasSubscription(targetOwner);
      res.json({
        success: true,
        dispatched: true,
        alert: alertPayload,
        pushDispatchedTo: hasSub ? 1 : 0,
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // --- 12. Clan Info ---
  router.get("/clan/info", async (req, res) => {
    try {
      const GuildClan = require("../../../src/models/GuildClan");
      const ClanTerritory = require("../../../src/models/ClanTerritory");
      const UserSurvival = require("../../../src/models/UserSurvival");

      const isAuth =
        typeof req.isAuthenticated === "function" &&
        req.isAuthenticated() &&
        req.user;
      let targetClan = null;

      if (isAuth) {
        const userSurv = await UserSurvival.findByPk(req.user.id).catch(
          () => null,
        );
        if (userSurv && userSurv.clanId) {
          targetClan = await GuildClan.findByPk(userSurv.clanId).catch(
            () => null,
          );
        }
      }

      if (!targetClan) {
        targetClan = await GuildClan.findOne({
          order: [
            ["vault", "DESC"],
            ["level", "DESC"],
          ],
        }).catch(() => null);
      }

      if (!targetClan) {
        return res.json({
          success: true,
          hasClan: false,
          clan: null,
          message: "Belum ada aliansi klan yang terdaftar.",
        });
      }

      const territories = await ClanTerritory.findAll({
        where: { clanId: String(targetClan.id) },
      }).catch(() => []);

      const rawMembers = Array.isArray(targetClan.members)
        ? targetClan.members
        : [];
      const enrichedMembers = await Promise.all(
        rawMembers.map(async (m) => {
          const mUserId = typeof m === "string" ? m : m.userId || m.id;
          const role =
            (typeof m === "object" && m.role) ||
            (String(mUserId) === String(targetClan.leaderId)
              ? "Ketua Klan"
              : "Anggota");
          const xp = (typeof m === "object" && m.contributionXp) || 0;
          let username =
            (typeof m === "object" && m.username) ||
            `Petualang_${String(mUserId).slice(0, 5)}`;
          const isCached = Boolean(client?.users?.cache?.get(mUserId));

          if (isCached) {
            const u = client.users.cache.get(mUserId);
            if (u) username = u.username;
          }

          return {
            userId: mUserId,
            name: username,
            role,
            level: (typeof m === "object" && m.level) || 1,
            contributionXp: xp,
            isOnline: false,
            cached: isCached,
          };
        }),
      );

      if (
        targetClan.leaderId &&
        !enrichedMembers.some(
          (m) => String(m.userId) === String(targetClan.leaderId),
        )
      ) {
        let leaderName = `Ketua_${String(targetClan.leaderId).slice(0, 5)}`;
        let leaderCached = false;
        if (client && client.users) {
          const lu = client.users.cache.get(targetClan.leaderId);
          if (lu) {
            leaderName = lu.username;
            leaderCached = true;
          }
        }
        enrichedMembers.unshift({
          userId: targetClan.leaderId,
          name: leaderName,
          role: "Ketua Klan",
          level: targetClan.level || 1,
          contributionXp: 0,
          isOnline: false,
          cached: leaderCached,
        });
      }

      const {
        generateClanQuestsForClan,
      } = require("../../../src/survival/engines/questGenerator");
      let questsState =
        typeof targetClan.questsState === "string"
          ? JSON.parse(targetClan.questsState)
          : targetClan.questsState;
      if (!questsState || !questsState.weekly) {
        questsState = generateClanQuestsForClan(targetClan);
      }

      const outlawBountyEngine = require("../../../src/survival/engines/outlawBountyEngine");
      const wantedBounties = await outlawBountyEngine
        .getWantedBoard()
        .catch(() => []);

      return res.json({
        success: true,
        hasClan: true,
        clan: {
          id: targetClan.id,
          name: targetClan.name,
          tag: targetClan.tag || "CLAN",
          level: targetClan.level || 1,
          vault: targetClan.vault || 0,
          membersCount: enrichedMembers.length,
          maxMembers: 30 + (targetClan.level || 1) * 2,
          towersCount: territories.length,
          members: enrichedMembers,
          hallLayout: targetClan.hallLayout || {},
          weeklyQuests: questsState.weekly || [],
          wantedBounties: wantedBounties.slice(0, 5),
        },
      });
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // --- 13. Marketplace Items ---
  router.get("/marketplace/items", async (req, res) => {
    try {
      const MarketAuction = require("../../../src/models/MarketAuction");
      const GameItem = require("../../../src/models/GameItem");

      const auctions = await MarketAuction.findAll({
        where: { status: "active" },
        order: [["createdAt", "DESC"]],
        limit: 40,
      }).catch(() => []);

      const items = await Promise.all(
        auctions.map(async (auc) => {
          const dbItem = await GameItem.findByPk(auc.itemId).catch(() => null);
          const name = (dbItem && dbItem.name) || auc.itemId;
          const rarity = (dbItem && dbItem.rarity) || "Rare";
          const category = (dbItem && dbItem.category) || "material";
          const desc =
            (dbItem && dbItem.description) ||
            "Barang lelang pasar Naura Wilds.";

          let sellerName = `Petualang_${String(auc.sellerId).slice(0, 5)}`;
          if (client && client.users) {
            const su = client.users.cache.get(auc.sellerId);
            if (su) sellerName = su.username;
          }

          return {
            id: auc.id,
            itemId: auc.itemId,
            name,
            rarity,
            category,
            description: desc,
            amount: auc.amount || 1,
            currency:
              (auc.currency || "sc").toLowerCase() === "coin" ||
              (auc.currency || "sc").toLowerCase() === "pd"
                ? "PD"
                : "SC",
            startingPrice: auc.startingPrice || 0,
            currentBid: auc.currentBid || auc.startingPrice || 0,
            buyoutPrice: auc.buyoutPrice || null,
            sellerId: auc.sellerId,
            sellerName,
            expiresAt: auc.expiresAt,
          };
        }),
      );

      return res.json({
        success: true,
        items,
        total: items.length,
      });
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // --- 14. Marketplace Buyout / Direct Purchase (Atomic) ---
  router.post("/marketplace/buy", requireApiLogin, async (req, res) => {
    try {
      const { auctionId } = req.body || {};
      if (!auctionId) {
        return res
          .status(400)
          .json({ success: false, error: "ID lelang wajib disertakan." });
      }

      const buyerId = req.user.id;
      const MarketAuction = require("../../../src/models/MarketAuction");
      const cacheManager = require("../../../src/managers/cacheManager");
      const {
        addItemsAtomic,
        takeItemsAtomic,
      } = require("../../../src/survival/engines/inventoryHelper");
      const {
        executeAtomicPayment,
      } = require("../../../src/utils/transactionHelper");
      const { logger } = require("../../../src/managers/logger");

      const auction = await MarketAuction.findOne({
        where: { id: auctionId, status: "active" },
      });

      if (!auction) {
        return res.status(404).json({
          success: false,
          error: "Barang lelang tidak ditemukan atau sudah terjual.",
        });
      }

      if (String(auction.sellerId) === String(buyerId)) {
        return res.status(400).json({
          success: false,
          error: "Kamu tidak bisa membeli barang daganganmu sendiri.",
        });
      }

      const price = Number(
        auction.buyoutPrice || auction.currentBid || auction.startingPrice || 0,
      );
      const currency = (auction.currency || "nsf").toLowerCase();
      const isPdCurrency = currency === "coin" || currency === "pd";
      const currencyField = isPdCurrency ? "pratamaDollars" : "sukamajuCoins";
      const sellerId = auction.sellerId;
      const itemId = auction.itemId;
      const itemAmount = auction.amount || 1;
      const priorHighestBidderId = auction.highestBidderId || null;
      const priorStatus = auction.status || "active";

      // Klaim atomik sebelum debit: hanya satu pembeli yang bisa mengubah
      // lelang dari active menjadi sold, pembeli lain mendapat 0 baris.
      const claimResult = await MarketAuction.update(
        { status: "sold", highestBidderId: buyerId },
        { where: { id: auctionId, status: "active" } },
      );
      const claimedRows = Array.isArray(claimResult)
        ? Number(claimResult[0]) || 0
        : Number(claimResult) || 0;

      if (claimedRows !== 1) {
        return res.status(404).json({
          success: false,
          error: "Barang lelang tidak ditemukan atau sudah terjual.",
        });
      }

      let sellerCredited = false;
      let itemGranted = false;

      const paymentResult = await executeAtomicPayment({
        userId: buyerId,
        amount: price,
        currency: currencyField,
        reason: "marketplace_buyout",
        action: async () => {
          const credited = isPdCurrency
            ? await cacheManager.incrementUserProfile(sellerId, {
                pratamaDollars: price,
              })
            : await cacheManager.incrementUserSurvival(sellerId, {
                sukamajuCoins: price,
              });
          sellerCredited = credited === true || credited?.ok === true;
          if (!sellerCredited) {
            throw new Error("Kredit penjual gagal.");
          }

          const granted = await addItemsAtomic(buyerId, [
            { id: itemId, amount: itemAmount },
          ]);
          itemGranted = Boolean(granted && granted.ok);
          if (!itemGranted) {
            throw new Error("Penyerahan barang gagal.");
          }

          return {
            auctionId,
            price,
            itemId,
            amount: itemAmount,
          };
        },
      });

      if (!paymentResult.ok) {
        let compensationFailed = false;

        if (itemGranted) {
          try {
            const removed = await takeItemsAtomic(buyerId, [
              { id: itemId, amount: itemAmount },
            ]);
            if (!removed || !removed.ok) compensationFailed = true;
          } catch (compErr) {
            compensationFailed = true;
            logger.error(
              `[MarketplaceBuy] Kompensasi barang gagal auction=${auctionId} buyer=${buyerId}:`,
              compErr instanceof Error ? compErr.message : String(compErr),
            );
          }
        }

        if (sellerCredited) {
          try {
            const debited = await cacheManager.debitUserSurvival(
              sellerId,
              currencyField,
              price,
            );
            if (!debited || !debited.ok) compensationFailed = true;
          } catch (compErr) {
            compensationFailed = true;
            logger.error(
              `[MarketplaceBuy] Kompensasi saldo penjual gagal auction=${auctionId} buyer=${buyerId}:`,
              compErr instanceof Error ? compErr.message : String(compErr),
            );
          }
        }

        const isPreDebitReject =
          paymentResult.reason === "insufficient" ||
          paymentResult.reason === "INSUFFICIENT_FUNDS";

        // Kembalikan lelang ke status awal HANYA bila pembeli belum pernah
        // didebit (insufficient funds). Bila pembeli sudah didebit atau status
        // aksi ambigu, biarkan lelang terkunci (sold) untuk rekonsiliasi agar
        // barang tidak terjual dua kali dan dana pembeli tidak hilang diam-diam.
        if (isPreDebitReject && !sellerCredited && !itemGranted) {
          try {
            const revertResult = await MarketAuction.update(
              {
                status: priorStatus,
                highestBidderId: priorHighestBidderId,
              },
              {
                where: {
                  id: auctionId,
                  status: "sold",
                  highestBidderId: buyerId,
                },
              },
            );
            const revertedRows = Array.isArray(revertResult)
              ? Number(revertResult[0]) || 0
              : Number(revertResult) || 0;
            if (revertedRows !== 1) compensationFailed = true;
          } catch (compErr) {
            compensationFailed = true;
            logger.error(
              `[MarketplaceBuy] Kompensasi status lelang gagal auction=${auctionId} buyer=${buyerId}:`,
              compErr instanceof Error ? compErr.message : String(compErr),
            );
          }
        }

        if (compensationFailed) {
          logger.error(
            `[MarketplaceBuy] Kompensasi marketplace tidak tuntas auction=${auctionId} buyer=${buyerId} reason=${paymentResult.reason || "unknown"} ref=${paymentResult.reference || "unknown"}`,
          );
          return res.status(409).json({
            success: false,
            code: "TRANSACTION_UNCONFIRMED",
            error:
              "Transaksi tidak terkonfirmasi dan memerlukan pemeriksaan pengelola. Jangan ulangi transaksi." +
              (paymentResult.reference
                ? ` Referensi: ${paymentResult.reference}`
                : ""),
            ...(paymentResult.reference
              ? { reference: paymentResult.reference }
              : {}),
          });
        }

        if (
          paymentResult.reason === "insufficient" ||
          paymentResult.reason === "INSUFFICIENT_FUNDS"
        ) {
          return res.status(400).json({
            success: false,
            error: "Saldo tidak mencukupi untuk membeli barang ini.",
          });
        }

        return res.status(409).json({
          success: false,
          code: "TRANSACTION_UNCONFIRMED",
          error:
            "Status transaksi dan saldo belum dapat dipastikan; refund otomatis tidak dijalankan. Jangan ulangi transaksi dan hubungi pengelola." +
            (paymentResult.reference
              ? ` Referensi: ${paymentResult.reference}`
              : ""),
          ...(paymentResult.reference
            ? { reference: paymentResult.reference }
            : {}),
        });
      }

      return res.json({
        success: true,
        message:
          "Transaksi berhasil! Barang telah ditambahkan ke dalam ransel petualangmu.",
        data: paymentResult.result,
      });
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });
}

module.exports = {
  register,
  createRouter(client) {
    const router = express.Router();
    register(router, client);
    return router;
  },
};
