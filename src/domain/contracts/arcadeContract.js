"use strict";
const cacheManager = require("../../managers/cacheManager");
const { logger } = require("../../managers/logger");
const redisManager = require("../../managers/redisManager");

function readRedisClient() {
  return redisManager && redisManager.client && redisManager.client.isReady
    ? redisManager.client
    : null;
}

function isOk(result) {
  return result === true || result?.ok === true;
}

const DAILY_CLAIM_KEY = "arcade:daily:claim:";
const DAILY_CLAIM_TTL_SECONDS = 86400;
const DAILY_REWARD_MP = 50;
const GAME_FEE_MP = 5;
const WIN_REWARD_MP = 25;
const DRAW_REWARD_MP = 5;

class ArcadeContract {
  async getBalance(userId) {
    if (!userId) return 0;
    const profile = await cacheManager.getUserProfile(userId);
    return Number(profile?.medaliPermainan) || 0;
  }

  async chargeGameFee(userId, amount = GAME_FEE_MP) {
    if (!userId)
      return Object.freeze({ ok: false, balance: 0, reason: "INVALID_USER" });
    const fee = Number(amount) > 0 ? Number(amount) : GAME_FEE_MP;
    const result = await cacheManager.debitUserProfile(
      userId,
      "medaliPermainan",
      fee,
    );
    if (!isOk(result)) {
      const current = await this.getBalance(userId);
      return Object.freeze({
        ok: false,
        balance: current,
        reason: result?.reason || "INSUFFICIENT_MP",
      });
    }
    const balance = await this.getBalance(userId);
    return Object.freeze({ ok: true, balance });
  }

  async rewardWin(userId) {
    if (!userId) return 0;
    await cacheManager.incrementUserProfile(userId, {
      medaliPermainan: WIN_REWARD_MP,
    });
    return await this.getBalance(userId);
  }

  async rewardDraw(userId) {
    if (!userId) return 0;
    await cacheManager.incrementUserProfile(userId, {
      medaliPermainan: DRAW_REWARD_MP,
    });
    return await this.getBalance(userId);
  }

  async rewardLoss(userId) {
    return await this.getBalance(userId);
  }

  async claimDaily(userId) {
    if (!userId)
      return Object.freeze({
        ok: false,
        amount: 0,
        balance: 0,
        reason: "INVALID_USER",
      });
    const todayKey = new Date().toISOString().slice(0, 10);
    const claimKey = `${DAILY_CLAIM_KEY}${userId}:${todayKey}`;
    const client = readRedisClient();
    if (!client) {
      const balance = await this.getBalance(userId);
      return Object.freeze({
        ok: false,
        amount: 0,
        balance,
        reason: "CLAIM_UNAVAILABLE",
      });
    }
    let claimed;
    try {
      claimed = await client.set(claimKey, "1", {
        NX: true,
        EX: DAILY_CLAIM_TTL_SECONDS,
      });
    } catch (err) {
      logger.warn("[ArcadeContract] Redis claim gagal:", err.message);
      const balance = await this.getBalance(userId);
      return Object.freeze({
        ok: false,
        amount: 0,
        balance,
        reason: "CLAIM_UNAVAILABLE",
      });
    }
    if (claimed !== "OK" && claimed !== true) {
      const balance = await this.getBalance(userId);
      return Object.freeze({
        ok: false,
        amount: 0,
        balance,
        reason: "ALREADY_CLAIMED",
      });
    }
    let incrementResult;
    try {
      incrementResult = await cacheManager.incrementUserProfile(userId, {
        medaliPermainan: DAILY_REWARD_MP,
      });
    } catch (err) {
      try {
        await client.del(claimKey);
      } catch {}
      const balance = await this.getBalance(userId);
      return Object.freeze({
        ok: false,
        amount: 0,
        balance,
        reason: "CLAIM_UNAVAILABLE",
      });
    }
    if (!isOk(incrementResult)) {
      try {
        await client.del(claimKey);
      } catch {}
      const balance = await this.getBalance(userId);
      return Object.freeze({
        ok: false,
        amount: 0,
        balance,
        reason: "CLAIM_UNAVAILABLE",
      });
    }
    const balance = await this.getBalance(userId);
    logger.info(
      `[ArcadeContract] User ${userId} klaim daily ${DAILY_REWARD_MP} MP`,
    );
    return Object.freeze({ ok: true, amount: DAILY_REWARD_MP, balance });
  }

  async getLeaderboard(guildId, limit = 10) {
    const safeLimit = Math.max(1, Number(limit) || 10);
    try {
      if (!guildId) {
        return Object.freeze([]);
      }
      const UserProfile = require("../../models/UserProfile");
      const UserLeveling = require("../../models/UserLeveling");
      const memberRows = await UserLeveling.findAll({
        attributes: ["userId"],
        where: { guildId },
        raw: true,
      });
      const memberIds = [
        ...new Set((memberRows || []).map((row) => row.userId).filter(Boolean)),
      ];
      if (memberIds.length === 0) return Object.freeze([]);
      const profiles = [];
      for (let i = 0; i < memberIds.length; i += 500) {
        const chunk = memberIds.slice(i, i + 500);
        const rows = await UserProfile.findAll({
          attributes: ["userId", "medaliPermainan"],
          where: { userId: chunk },
          raw: true,
        });
        profiles.push(...(rows || []));
      }
      const order = new Map(memberIds.map((id, index) => [id, index]));
      const seen = new Set();
      const entries = (profiles || [])
        .filter((p) => p?.userId && !seen.has(p.userId) && seen.add(p.userId))
        .map((p) =>
          Object.freeze({
            userId: p.userId,
            mp: Number(p.medaliPermainan) || 0,
          }),
        )
        .sort(
          (a, b) =>
            b.mp - a.mp ||
            (order.get(a.userId) ?? 0) - (order.get(b.userId) ?? 0),
        );
      return Object.freeze(entries.slice(0, safeLimit));
    } catch (err) {
      logger.error("[ArcadeContract] getLeaderboard error:", err.message);
      return Object.freeze([]);
    }
  }

  async getGlobalLeaderboard(limit = 50) {
    const UserProfile = require("../../models/UserProfile");
    const safeLimit = Math.max(1, Number(limit) || 50);
    try {
      const profiles = await UserProfile.findAll({
        attributes: ["userId", "medaliPermainan"],
        order: [["medaliPermainan", "DESC"]],
        limit: safeLimit,
        raw: true,
      });
      return Object.freeze(
        (profiles || []).map((p) =>
          Object.freeze({
            userId: p.userId,
            mp: Number(p.medaliPermainan) || 0,
          }),
        ),
      );
    } catch (err) {
      logger.error("[ArcadeContract] getGlobalLeaderboard error:", err.message);
      return Object.freeze([]);
    }
  }

  async hasClaimedDaily(userId) {
    if (!userId) return true;
    const todayKey = new Date().toISOString().slice(0, 10);
    const claimKey = `${DAILY_CLAIM_KEY}${userId}:${todayKey}`;
    const client = readRedisClient();
    if (!client) return true;
    try {
      return !!(await client.get(claimKey));
    } catch (err) {
      logger.warn("[ArcadeContract] Redis check daily gagal:", err.message);
      return true;
    }
  }
}

module.exports = new ArcadeContract();
