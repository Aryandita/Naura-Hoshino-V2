"use strict";

const express = require("express");
const { requireApiLogin, isOwner } = require("../../middleware/auth");
const { arcadeState, resolveUsername, isSafeWebhookUrl } = require("./helpers");
const { withDistributedLock } = require("../../../src/utils/redisLockHelper");

function register(router, client) {
  // --- 1. AI Companion Chat ---
  router.post("/chat", requireApiLogin, async (req, res) => {
    try {
      if (!req.body || typeof req.body !== "object") {
        return res.status(400).json({ error: "Pesan tidak boleh kosong." });
      }
      const { message, prompt, history } = req.body;
      const rawText =
        typeof message === "string"
          ? message
          : typeof prompt === "string"
            ? prompt
            : "";
      const textPrompt = rawText.trim();
      if (!textPrompt || textPrompt.length === 0) {
        return res.status(400).json({ error: "Pesan tidak boleh kosong." });
      }
      if (textPrompt.length > 2000) {
        return res
          .status(400)
          .json({ error: "Pesan terlalu panjang (maksimum 2000 karakter)." });
      }

      const userId = req.user?.id || null;
      const RateLimiter = require("../../../src/utils/rateLimiter");
      const clientIp = req.ip || req.socket?.remoteAddress || "anon";
      const identifier = userId || clientIp;
      const rateCheck = await RateLimiter.consume(
        identifier,
        "api_activity_chat",
        25,
        60,
      );
      if (rateCheck.limited) {
        return res.status(429).json({
          error: `Terlalu banyak permintaan percakapan. Silakan tunggu ${rateCheck.retryAfter} detik.`,
        });
      }
      const username =
        req.user?.globalName || req.user?.username || "Teman Baik";
      const { isOwner: checkIsOwner } = require("../../middleware/auth");
      const userIsOwner = userId ? checkIsOwner(userId) : false;
      const isPremium = req.user?.db?.isPremium || false;

      const aiManager = require("../../../src/managers/aiManager");
      const result = await aiManager.chatCompanion({
        prompt: textPrompt,
        history: Array.isArray(history) ? history : [],
        userId,
        username,
        isOwner: userIsOwner,
        isPremium,
      });

      res.json({
        success: true,
        reply: result.reply,
        source: result.source,
        username: result.username,
      });
    } catch (error) {
      res
        .status(500)
        .json({ error: error.message || "Gagal memproses pesan." });
    }
  });

  // --- 2. Realtime Clan Territories & Contribution ---
  router.get("/realtime/territories", async (req, res) => {
    try {
      let territories = [];
      try {
        const ClanTerritory = require("../../../src/models/ClanTerritory");
        territories = await ClanTerritory.findAll({
          order: [["controlPoints", "DESC"]],
        });
      } catch (_) {}

      res.json({
        success: true,
        territories: Array.isArray(territories) ? territories : [],
        totalControlled: Array.isArray(territories) ? territories.length : 0,
        timestamp: Date.now(),
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  router.post("/territory/contribute", requireApiLogin, async (req, res) => {
    try {
      const { territoryId, energyAmount = 100 } = req.body || {};
      if (!territoryId) {
        return res
          .status(400)
          .json({ success: false, error: "territoryId wajib disertakan." });
      }

      const amount = Math.min(1000, Math.max(10, Number(energyAmount) || 100));
      const userId = req.user.id;
      const controlDelta = Math.floor(amount / 2);
      const contributionFee = 50;

      const cacheManager = require("../../../src/managers/cacheManager");
      const {
        executeAtomicPayment,
      } = require("../../../src/utils/transactionHelper");
      const { logger } = require("../../../src/managers/logger");
      const ClanTerritory = require("../../../src/models/ClanTerritory");

      let territoryApplied = false;
      let territoryMissing = false;

      const paymentResult = await executeAtomicPayment({
        userId,
        amount: contributionFee,
        currency: "starFragments",
        reason: "territory_contribution",
        action: async () => {
          const sequelizeRef = ClanTerritory.sequelize;
          const qi = sequelizeRef.getQueryInterface();
          const dialect = sequelizeRef.getDialect();
          const capFn = dialect === "sqlite" ? "MIN" : "LEAST";
          const colControl = qi.quoteIdentifier("controlPoints");
          const colMax = qi.quoteIdentifier("maxControlPoints");
          const colInfra = qi.quoteIdentifier("infrastructurePoints");

          const applied = await ClanTerritory.update(
            {
              controlPoints: sequelizeRef.literal(
                `${capFn}(COALESCE(${colMax}, 1000), ${colControl} + ${Number(controlDelta)})`,
              ),
              infrastructurePoints: sequelizeRef.literal(
                `${colInfra} + ${Number(amount)}`,
              ),
            },
            { where: { territoryId } },
          );
          const updatedRows = Array.isArray(applied)
            ? Number(applied[0]) || 0
            : Number(applied) || 0;
          if (updatedRows !== 1) {
            territoryMissing = true;
            throw new Error(
              "Sektor teritori tidak ditemukan atau kontribusi tidak diterapkan.",
            );
          }
          territoryApplied = true;
          return { territoryId, amount };
        },
      });

      if (!paymentResult.ok) {
        let compensationFailed = false;

        if (territoryApplied) {
          try {
            await ClanTerritory.decrement(
              {
                controlPoints: controlDelta,
                infrastructurePoints: amount,
              },
              { where: { territoryId } },
            );
          } catch (compErr) {
            compensationFailed = true;
            logger.error(
              `[TerritoryContribute] Kompensasi teritori gagal territory=${territoryId} user=${userId}:`,
              compErr instanceof Error ? compErr.message : String(compErr),
            );
          }
        }

        if (
          paymentResult.reason === "insufficient" ||
          paymentResult.reason === "INSUFFICIENT_FUNDS"
        ) {
          return res.status(400).json({
            success: false,
            error:
              "Saldo Sukamaju Koin (SC) kamu tidak mencukupi untuk melakukan kontribusi (butuh 50 SC).",
          });
        }

        if (territoryMissing && !territoryApplied) {
          let refunded = false;
          try {
            const refundResult = await cacheManager.incrementUserSurvival(
              userId,
              "starFragments",
              contributionFee,
            );
            refunded = refundResult === true || refundResult?.ok === true;
          } catch (refundErr) {
            logger.error(
              `[TerritoryContribute] Refund kontribusi gagal territory=${territoryId} user=${userId} ref=${paymentResult.reference || "unknown"}:`,
              refundErr instanceof Error
                ? refundErr.message
                : String(refundErr),
            );
          }
          if (refunded) {
            return res.status(404).json({
              success: false,
              error:
                "Sektor teritori tidak ditemukan; biaya kontribusi telah dikembalikan.",
            });
          }
          compensationFailed = true;
        }

        if (compensationFailed) {
          logger.error(
            `[TerritoryContribute] Kompensasi kontribusi tidak tuntas territory=${territoryId} user=${userId} reason=${paymentResult.reason || "unknown"} ref=${paymentResult.reference || "unknown"}`,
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

      let currentPoints = 500 + controlDelta;
      try {
        const territory = await ClanTerritory.findOne({
          where: { territoryId },
        });
        if (territory) currentPoints = territory.controlPoints;
      } catch (_) {}

      return res.json({
        success: true,
        message: `Kontribusi energi berhasil ditambahkan ke sektor ${territoryId}!`,
        contributed: amount,
        currentPoints,
      });
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // --- 5. World POIs & Survival Regional Map ---
  router.get("/survival/world-pois", (req, res) => {
    try {
      const { REGIONS } = require("../../../src/survival/data/worldMapData");
      const rawNpcs = require("../../../src/survival/data/npcs");

      const enrichedNpcs = {};
      if (rawNpcs && typeof rawNpcs === "object") {
        for (const [id, npc] of Object.entries(rawNpcs)) {
          enrichedNpcs[id] = {
            ...npc,
            role: npc.title || npc.role || "Warga",
            avatar: npc.image
              ? `/assets/survival/characters/${npc.image}`
              : "/assets/core/avatar.png",
          };
        }
      }

      const REGION_METAS = {
        desa_sukamaju: {
          tag: "ZONA AWAL & GATHERING (STARTER HAVEN)",
          category: "safe",
          climate: "Tropis Lembab & Asri",
          reqLevel: "Lv. 1 - 10",
          danger: "★☆☆☆☆ Aman",
          dangerColor: "#34d399",
          resources: { wood: 85, ore: 65, fish: 90, herb: 75 },
          coords: "X: 220 · Y: 430",
          fastTravelCost: 10,
          monsters:
            "Aman terlindung. Hama kebun level rendah (Kelinci Liar, Tikus Sawah, Babi Hutan Hutan Pinus).",
        },
        kota_pratama: {
          tag: "PUSAT METROPOLIS & EKONOMI NC (SAFE HUB)",
          category: "commerce",
          climate: "Modern Sejuk & Gemerlap Neon",
          reqLevel: "Lv. 10 - 25",
          danger: "★☆☆☆☆ Aman Terlindung",
          dangerColor: "#38bdf8",
          resources: { wood: 20, ore: 30, fish: 40, tech: 95 },
          coords: "X: 480 · Y: 270",
          fastTravelCost: 25,
          monsters:
            "Tidak ada monster. Zona dilindungi oleh Pasukan Penjaga Kota dan Walikota Lucy.",
        },
        desa_khulkhas: {
          tag: "WILAYAH SALJU ABADI & GUNA ES (WINTER HAVEN)",
          category: "snow",
          climate: "Salju Abadi & Dingin Mistik",
          reqLevel: "Lv. 25 - 40",
          danger: "★★★☆☆ Dingin Ekstrem",
          dangerColor: "#38bdf8",
          resources: { wood: 30, ore: 85, fish: 60, iceCrystal: 95 },
          coords: "X: 720 · Y: 160",
          fastTravelCost: 50,
          monsters:
            "Beruang Salju Purba (Lv. 28), Serigala Es Gletser (Lv. 32), Golem Es Abadi (Lv. 38).",
        },
        hutan_dha_mhai: {
          tag: "KANOPY PURBA & SANCTUARY RIMBA (MYSTIC FOREST)",
          category: "forest",
          climate: "Lembab Mistik & Spora Berpendar",
          reqLevel: "Lv. 15 - 30",
          danger: "★★★☆☆ Berbahaya",
          dangerColor: "#8b5cf6",
          resources: { wood: 95, ore: 40, fish: 50, resin: 90 },
          coords: "X: 240 · Y: 190",
          fastTravelCost: 35,
          monsters:
            "Lebah Rimba Raksasa (Lv. 18), Babi Hutan Purba (Lv. 22), Treant Kanopi Gelap (Lv. 28).",
        },
        desa_lauh_than: {
          tag: "PESISIR MARITIM & GERBANG BAWAH LAUT (OCEAN PORT)",
          category: "coastal",
          climate: "Tropis Bahari & Semilir Ombak",
          reqLevel: "Lv. 20 - 35",
          danger: "★★★☆☆ Waspada Laut Dalam",
          dangerColor: "#0ea5e9",
          resources: { wood: 45, ore: 55, fish: 98, pearl: 85 },
          coords: "X: 520 · Y: 510",
          fastTravelCost: 40,
          monsters:
            "Predator Karang Gigi Gergaji (Lv. 24), Hiu Purba Bertanduk (Lv. 29), Kraken Pesisir (Lv. 35).",
        },
        istana_draken: {
          tag: "DUNGEON BERTINGKAT & WORLD BOSS (HIGH DANGER)",
          category: "dungeon",
          climate: "Panas Membara & Toksik Abyss",
          reqLevel: "Lv. 40+ (End-Game Raid)",
          danger: "★★★★★ EKSTREM / MAUT",
          dangerColor: "#ef4444",
          resources: { wood: 5, ore: 95, fish: 0, mythic: 100 },
          coords: "X: 740 · Y: 420",
          fastTravelCost: 100,
          monsters:
            "Gargoyle Malakor (Lv. 45 Gatekeeper), Iblis Bayangan (Lv. 48), Penguasa Draken (Lantai 50 Boss).",
        },
      };

      const enrichedRegions = {};
      for (const [key, reg] of Object.entries(REGIONS)) {
        enrichedRegions[key] = {
          ...reg,
          ...(REGION_METAS[key] || {}),
        };
      }

      res.json({
        success: true,
        regions: enrichedRegions,
        npcs: enrichedNpcs,
        timestamp: Date.now(),
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // --- 6. Realtime Survival Status ---
  router.get("/realtime/survival", requireApiLogin, async (req, res) => {
    try {
      const UserSurvival = require("../../../src/models/UserSurvival");
      const userIsOwner = req.user?.id ? isOwner(req.user.id) : false;
      const requestedUserId = req.query.userId;
      if (
        requestedUserId &&
        !isOwner(req.user.id) &&
        String(requestedUserId) !== String(req.user.id)
      ) {
        return res.status(403).json({
          success: false,
          error: "Akses data survival pemain lain ditolak.",
        });
      }
      const currentUserId =
        userIsOwner && req.query.userId
          ? String(req.query.userId)
          : req.user.id;
      let currentUserData = null;

      if (currentUserId) {
        const cacheManager = require("../../../src/managers/cacheManager");
        const {
          calculateMaxHp,
        } = require("../../../src/survival/engines/survivalLeveling");
        const {
          getMaxEnergy,
          getUserPremiumTier,
        } = require("../../../src/premium/premiumHelper");
        const [s, p] = await Promise.all([
          UserSurvival.findOne({
            where: { userId: currentUserId },
          }),
          cacheManager.getUserProfile(currentUserId).catch(() => null),
        ]);
        if (s) {
          currentUserData = {
            id: s.userId,
            name: req.user?.username || `Survivor #${s.userId.slice(-4)}`,
            avatar: req.user?.avatar
              ? `https://cdn.discordapp.com/avatars/${req.user.id}/${req.user.avatar}.png`
              : null,
            starFragments: s.starFragments || 0,
            coupons: s.coupons || 0,
            stats: {
              hp: Number(s.hp ?? 100),
              maxHp: calculateMaxHp(s),
              stamina: Number(s.stamina ?? 100),
              maxStamina: getMaxEnergy(getUserPremiumTier(p)),
              hunger: Number(s.hunger ?? 100),
              thirst: Number(s.thirst ?? 100),
            },
            attributes: {
              strength: s.strength || 1,
              agility: s.agility || 1,
              intelligence: s.intelligence || 1,
              luck: s.luck || 1,
            },
            progress: {
              level: s.survival_level || 1,
              xp: s.survival_xp || 0,
            },
            world: {
              location: s.currentLocation || "desa_sukamaju",
              day: s.inGameDay || 1,
            },
          };
        }
      }

      const survivors = await UserSurvival.findAll(
        userIsOwner
          ? { limit: 10, order: [["updatedAt", "DESC"]] }
          : { where: { userId: req.user.id }, limit: 1 },
      );
      const data = survivors.map((s) => ({
        id: s.userId,
        name:
          s.userId === currentUserId && req.user?.username
            ? req.user.username
            : `Survivor #${s.userId.slice(-4)}`,
        avatar:
          s.userId === currentUserId && req.user?.avatar
            ? `https://cdn.discordapp.com/avatars/${req.user.id}/${req.user.avatar}.png`
            : null,
        starFragments: s.starFragments || 0,
        coupons: s.coupons || 0,
        stats: {
          hp: Number(s.hp ?? 100),
          stamina: Number(s.stamina ?? 100),
          hunger: Number(s.hunger ?? 100),
          thirst: Number(s.thirst ?? 100),
        },
        attributes: {
          strength: s.strength || 1,
          agility: s.agility || 1,
          intelligence: s.intelligence || 1,
          luck: s.luck || 1,
        },
        progress: {
          level: s.survival_level || 1,
          xp: s.survival_xp || 0,
        },
        world: {
          location: s.currentLocation || "desa_sukamaju",
          day: s.inGameDay || 1,
        },
      }));

      if (currentUserData && !data.some((p) => p.id === currentUserData.id)) {
        data.unshift(currentUserData);
      }

      res.json({ success: true, currentUser: currentUserData, data });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message, data: [] });
    }
  });

  // --- 7. Activity SSE Stream ---
  router.get("/activity/stream", requireApiLogin, (req, res) => {
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    });

    const sendFeedItem = async () => {
      try {
        const MarketAuction = require("../../../src/models/MarketAuction");
        const UserSurvival = require("../../../src/models/UserSurvival");
        const UserProfile = require("../../../src/models/UserProfile");
        const ServerStock = require("../../../src/models/ServerStock");

        const feeds = [];

        try {
          const auctions = await MarketAuction.findAll({
            order: [["updatedAt", "DESC"]],
            limit: 2,
          });
          auctions.forEach((auc) => {
            const cur =
              auc.currency === "coin" || auc.currency === "pd" ? "PD" : "SC";
            const price = auc.currentBid || auc.startingPrice || 100;
            feeds.push({
              type: "economy",
              title: `Bursa Lelang: ${auc.itemId.replace(/_/g, " ")}`,
              desc: `Lot ${auc.amount}x ${auc.itemId} aktif dengan penawaran ${price.toLocaleString("id-ID")} ${cur}.`,
              time: "Baru saja",
              badge: `${price} ${cur}`,
            });
          });
        } catch (_) {}

        try {
          const survivors = await UserSurvival.findAll({
            order: [["updatedAt", "DESC"]],
            limit: 2,
          });
          for (const s of survivors) {
            const name = await resolveUsername(client, s.userId);
            feeds.push({
              type: "survival",
              title: `Eksplorasi Wilds: ${name}`,
              desc: `${name} aktif di ${s.currentLocation || "hutan"} dengan ${(s.starFragments || 0).toLocaleString("id-ID")} SC.`,
              time: "Baru saja",
              badge: `Lv. ${s.survival_level || 1}`,
            });
          }
        } catch (_) {}

        try {
          const profiles = await UserProfile.findAll({
            order: [
              ["leveling_level", "DESC"],
              ["leveling_xp", "DESC"],
            ],
            limit: 2,
          });
          for (const p of profiles) {
            const name = await resolveUsername(client, p.userId);
            feeds.push({
              type: "leveling",
              title: `Pencapaian: ${name}`,
              desc: `${name} mengumpulkan ${(p.leveling_xp || 0).toLocaleString("id-ID")} XP dan tabungan ${(p.economy_bank || 0).toLocaleString("id-ID")} NC.`,
              time: "Baru saja",
              badge: `Lv. ${p.leveling_level || 1}`,
            });
          }
        } catch (_) {}

        try {
          const stocks = await ServerStock.findAll({
            order: [["updatedAt", "DESC"]],
            limit: 2,
          });
          stocks.forEach((st) => {
            const cur = Number(st.currentPrice || 0);
            const prev = Number(st.previousPrice || cur);
            const diff = cur - prev;
            const pct = prev > 0 ? ((diff / prev) * 100).toFixed(1) : "0.0";
            feeds.push({
              type: "economy",
              title: `Saham ${st.ticker}: ${st.name}`,
              desc: `Harga pasar terkini 🪙 ${Math.round(cur).toLocaleString("id-ID")} NC (${diff >= 0 ? "+" : ""}${pct}%).`,
              time: "Baru saja",
              badge: `${st.ticker}`,
            });
          });
        } catch (_) {}

        const chosen =
          feeds.length > 0
            ? feeds[Math.floor(Math.random() * feeds.length)]
            : {
                type: "system",
                title: "Database Cluster Aktif",
                desc: "Bot dan database Supabase PostgreSQL beroperasi optimal.",
                time: "Baru saja",
                badge: "CONNECTED",
              };

        res.write(`event: activity\ndata: ${JSON.stringify(chosen)}\n\n`);
      } catch (_) {}
    };

    sendFeedItem().catch(() => {});
    const interval = setInterval(sendFeedItem, 15000);
    req.on("close", () => {
      clearInterval(interval);
      res.end();
    });
  });

  // --- 9. Survival Weather ---
  router.get("/survival/weather", (req, res) => {
    try {
      const regionId = req.query.region || "desa_sukamaju";
      const worldWeatherEngine = require("../../../src/survival/engines/worldWeatherEngine");
      const weather = worldWeatherEngine.getCurrentWeather(regionId);
      res.json({ success: true, weather });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // --- 10. Survival Farm Harvest Notification Webhooks ---
  router.get("/survival/farm/webhook", requireApiLogin, async (req, res) => {
    try {
      const targetUserId =
        isOwner(req.user.id) && req.query.userId
          ? String(req.query.userId)
          : req.user.id;
      const farmWebhook = require("../../../src/services/farmNotificationWebhook");
      const webhookUrl = await farmWebhook.getWebhook(targetUserId);
      res.json({ success: true, webhookUrl });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  router.post(
    "/survival/farm/webhook",
    requireApiLogin,
    express.json(),
    async (req, res) => {
      try {
        const { webhookUrl, action } = req.body || {};
        const targetUserId =
          isOwner(req.user.id) && req.body?.userId
            ? String(req.body.userId)
            : req.user.id;

        const farmWebhook = require("../../../src/services/farmNotificationWebhook");
        if (action === "delete") {
          await farmWebhook.deleteWebhook(targetUserId);
          return res.json({
            success: true,
            message: "Webhook berhasil dihapus.",
          });
        }

        if (!webhookUrl || !isSafeWebhookUrl(webhookUrl)) {
          return res.status(400).json({
            success: false,
            message:
              "URL webhook tidak valid atau tidak aman. Pastikan menggunakan protokol HTTPS resmi dan bukan alamat privat internal.",
          });
        }

        const result = await farmWebhook.setWebhook(targetUserId, webhookUrl);
        if (!result.success) {
          return res.status(400).json(result);
        }
        res.json({
          success: true,
          message: "Webhook notifikasi panen berhasil disimpan!",
        });
      } catch (err) {
        res.status(500).json({ success: false, error: err.message });
      }
    },
  );

  // --- 11. Retro Arcade Reward Claim & Leaderboard (Redis Consolidated) ---
  router.post("/arcade/claim", async (req, res) => {
    try {
      const { score } = req.body || {};
      const numScore = Math.max(0, Math.min(5000, parseInt(score, 10) || 0));
      const reward = Math.min(300, Math.floor(numScore * 1.5));

      const isAuth =
        typeof req.isAuthenticated === "function" &&
        req.isAuthenticated() &&
        req.user;
      if (!isAuth) {
        return res.json({
          success: true,
          isGuest: true,
          reward,
          score: numScore,
          message: `Skor ${numScore.toLocaleString("id-ID")} dicatat! Masuk dengan Discord untuk menyimpan +${reward} SC ke petualanganmu.`,
        });
      }

      return await withDistributedLock(
        `lock:arcade:claim:${req.user.id}`,
        15000,
        async () => {
          // Validasi cooldown anti-farming via Redis / In-Memory
          const lastClaim = await arcadeState.getCooldown(req.user.id);
          const now = Date.now();
          if (now - lastClaim < arcadeState.COOLDOWN_MS) {
            const remainingSec = Math.ceil(
              (arcadeState.COOLDOWN_MS - (now - lastClaim)) / 1000,
            );
            return res.status(429).json({
              success: false,
              error: `Mohon tunggu ${remainingSec} detik sebelum menukarkan skor arcade kembali.`,
            });
          }

          // Validasi batas maksimum harian (Anti-Infinite Farming Daily Cap)
          const today = new Date().toISOString().slice(0, 10);
          const userDaily = await arcadeState.getDaily(req.user.id, today);
          if (userDaily.date !== today) {
            userDaily.date = today;
            userDaily.claimed = 0;
          }

          const remainingCap = Math.max(
            0,
            arcadeState.DAILY_CAP - userDaily.claimed,
          );
          if (remainingCap <= 0) {
            return res.status(400).json({
              success: false,
              error:
                "Batas klaim hadiah arcade harian (500 SC) sudah tercapai untuk hari ini. Silakan coba lagi besok!",
            });
          }

          const actualReward = Math.min(reward, remainingCap);
          userDaily.claimed += actualReward;
          await arcadeState.setDaily(req.user.id, userDaily);
          await arcadeState.setCooldown(req.user.id, now);

          if (actualReward > 0) {
            const cacheManager = require("../../../src/managers/cacheManager");
            await cacheManager.incrementUserSurvival(
              req.user.id,
              "starFragments",
              actualReward,
            );
          }

          return res.json({
            success: true,
            isGuest: false,
            reward: actualReward,
            dailyClaimed: userDaily.claimed,
            dailyCap: arcadeState.DAILY_CAP,
            score: numScore,
            message: `Luar biasa! Skor ${numScore.toLocaleString("id-ID")} berhasil ditukarkan dengan +${actualReward} Sukamaju Koin (SC)!`,
          });
        },
      );
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  router.get("/arcade/leaderboard", async (req, res) => {
    try {
      const arcadeContract = require("../../../src/domain/contracts/arcadeContract");
      const entries = await arcadeContract.getGlobalLeaderboard(20);
      return res.json({
        success: true,
        leaderboard: entries || [],
        entries: entries || [],
      });
    } catch (err) {
      return res
        .status(503)
        .json({ success: false, error: "Papan skor arcade belum tersedia." });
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
