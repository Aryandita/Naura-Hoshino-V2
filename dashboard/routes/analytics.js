"use strict";

const express = require("express");
const { fn, col, literal } = require("sequelize");
const UserProfile = require("../../src/models/UserProfile");
const UserSurvival = require("../../src/models/UserSurvival");
const UserPet = require("../../src/models/UserPet");
const redisManager = require("../../src/managers/redisManager");
const { requireApiLogin } = require("../middleware/auth");
const { csrfProtection } = require("../middleware/csrf");

module.exports = (client) => {
  const router = express.Router();

  // GET /api/analytics/overview (Ringkasan Cepat)
  router.use(csrfProtection);
  router.get("/overview", requireApiLogin, async (req, res) => {
    req.timeoutMs = 30000;
    try {
      const cacheKey = "analytics:cache:overview";
      const cached = await redisManager.getCache(cacheKey);
      if (cached)
        return res.json(
          typeof cached === "string" ? JSON.parse(cached) : cached,
        );

      const totalUsers = await UserProfile.count();
      const totalGuilds = client.guilds ? client.guilds.cache.size : 0;
      const totalPets = await UserPet.count();

      // Hitung total ekonomi
      const ecoStats = await UserProfile.findAll({
        attributes: [
          [fn("SUM", col("pratamaDollars")), "totalWallet"],
          [fn("SUM", col("economy_bank")), "totalBank"],
        ],
        raw: true,
      });

      const survivalStats = await UserSurvival.findAll({
        attributes: [
          [fn("SUM", col("scholarshipVouchers")), "totalCoupons"],
          [fn("SUM", col("sukamajuCoins")), "totalFragments"],
        ],
        raw: true,
      });

      const overview = {
        totalUsers,
        totalGuilds,
        totalPets,
        economy: {
          totalWallet: Number(ecoStats[0]?.totalWallet) || 0,
          totalBank: Number(ecoStats[0]?.totalBank) || 0,
          totalCoupons: Number(survivalStats[0]?.totalCoupons) || 0,
          totalFragments: Number(survivalStats[0]?.totalFragments) || 0,
        },
        timestamp: Date.now(),
      };

      await redisManager.setCache(cacheKey, JSON.stringify(overview), 300); // 5 min TTL
      res.json(overview);
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  // GET /api/analytics/economy-distribution (Distribusi Kekayaan & Inflasi)
  router.get("/economy-distribution", requireApiLogin, async (req, res) => {
    try {
      const topProfiles = await UserProfile.findAll({
        attributes: ["userId", "pratamaDollars", "economy_bank"],
        order: [
          [
            literal(
              'COALESCE("pratamaDollars", 0) + COALESCE("economy_bank", 0)',
            ),
            "DESC",
          ],
        ],
        limit: 10,
        raw: true,
      });

      const topHolders = topProfiles.map((p) => ({
        userId: p.userId,
        totalWealth:
          (p.pratamaDollars ?? p.economy_wallet ?? 0) + (p.economy_bank || 0),
      }));

      const allProfiles = await UserProfile.findAll({
        attributes: ["pratamaDollars", "economy_bank"],
        raw: true,
      });
      const totalUsers = allProfiles.length || 1;
      let whales = 0;
      let middle = 0;
      let starter = 0;
      for (const p of allProfiles) {
        const w =
          (Number(p.pratamaDollars) || 0) + (Number(p.economy_bank) || 0);
        if (w >= 25000) whales++;
        else if (w >= 1000) middle++;
        else starter++;
      }

      res.json({
        topHolders,
        totalUsers: allProfiles.length,
        tiers: {
          tier1_whale: Math.round((whales / totalUsers) * 100),
          tier2_middle: Math.round((middle / totalUsers) * 100),
          tier3_starter: Math.round((starter / totalUsers) * 100),
        },
        tierCounts: {
          tier1_whale: whales,
          tier2_middle: middle,
          tier3_starter: starter,
        },
      });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  // GET /api/analytics/command-usage (Statistik Perintah)
  router.get("/command-usage", requireApiLogin, async (req, res) => {
    try {
      const redisKey = "analytics:commands:daily";
      let usageData = {};
      if (redisManager.client && redisManager.client.isReady) {
        usageData = (await redisManager.client.hGetAll(redisKey)) || {};
      }
      res.json({ usage: usageData, timestamp: Date.now() });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  return router;
};
