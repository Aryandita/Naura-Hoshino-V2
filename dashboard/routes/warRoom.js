"use strict";

const env = require("../../src/config/env");
const landEngine = require("../../src/survival/engines/landEngine");
const guildFederationEngine = require("../../src/survival/engines/guildFederationEngine");
const worldBossEngine = require("../../src/survival/engines/worldBossEngine");
const ClanTerritory = require("../../src/models/ClanTerritory");
const { logger } = require("../../src/managers/logger");
const { requireApiLogin } = require("../middleware/auth");
const { dashboardWarRoom: messages } = require("../../assets/language/id.json");

const GRID_SIZE = 8;
const guildPattern = /^\d{17,20}$/;

function unavailable(res, error, failure) {
  if (failure) logger.warn("[WarRoom] " + error + " " + failure.message);
  return res.status(503).json({ success: false, error });
}

function percent(current, maximum) {
  if (!Number.isFinite(current) || !Number.isFinite(maximum) || maximum <= 0)
    return null;
  return Math.max(0, Math.min(100, Math.round((current * 100) / maximum)));
}

function projectPlot(plots, x, y) {
  const plot = plots[x + "," + y];
  if (!plot?.clanId) return { x, y, isClaimed: false };
  const castleTier = plot.structures?.castle;
  const castle = landEngine.STRUCTURES.castle.tiers.find(
    (tier) => tier.level === castleTier,
  );
  return {
    x,
    y,
    isClaimed: true,
    clanId: plot.clanId,
    clanName: plot.clanName ?? null,
    clanTag: plot.clanTag ?? null,
    terrain: plot.terrain ?? null,
    structure:
      plot.structure ??
      (castle ? { tier: castle.level, name: castle.name } : null),
    defensePower: plot.defensePower ?? null,
    buffs: Array.isArray(plot.buffs) ? plot.buffs : [],
  };
}

function registerWarRoom(router) {
  router.get("/territory/grid", async (req, res) => {
    const guildId =
      req.query.guildId ??
      (guildPattern.test(env.GUILD_ID) ? env.GUILD_ID : "default");
    if (
      typeof guildId !== "string" ||
      (guildId !== "default" && !guildPattern.test(guildId))
    ) {
      return res
        .status(400)
        .json({ success: false, error: messages.invalidGuild });
    }

    try {
      const snapshot = await landEngine.getGuildLandSnapshot(guildId);
      if (!snapshot) return unavailable(res, messages.gridUnavailable);
      const { land, source } = snapshot;
      const grid = Array.from({ length: GRID_SIZE }, (_, row) =>
        Array.from({ length: GRID_SIZE }, (_, column) =>
          projectPlot(land.plots, column + 1, row + 1),
        ),
      );
      const claimedCount = grid.flat().filter((plot) => plot.isClaimed).length;
      return res.json({
        success: true,
        source,
        gridSize: GRID_SIZE,
        totalPlots: GRID_SIZE ** 2,
        claimedCount,
        grid,
      });
    } catch (err) {
      return unavailable(res, messages.gridUnavailable, err);
    }
  });

  router.get("/territory/sectors", async (_req, res) => {
    try {
      const sectors = await ClanTerritory.findAll({
        attributes: [
          "name",
          "clanName",
          "clanId",
          "controlPoints",
          "maxControlPoints",
        ],
        order: [["name", "ASC"]],
        raw: true,
      });
      return res.json({
        success: true,
        sectors: sectors.map((sector) => ({
          name: sector.name,
          claimed: sector.clanId != null,
          clanName: sector.clanName,
          controlPoints: sector.controlPoints,
          maxControlPoints: sector.maxControlPoints,
        })),
      });
    } catch (err) {
      return unavailable(res, messages.sectorsUnavailable, err);
    }
  });

  router.get("/territory/towers", (_req, res) => {
    try {
      const towers = guildFederationEngine.getRelicTowers().map((tower) => ({
        id: tower.id,
        name: tower.name,
        region: tower.zone ?? tower.region ?? null,
        controllerFedName: tower.controllerFedId
          ? tower.controllerFedTag
          : null,
        defenseHp: tower.defenseHp,
        maxHp: tower.maxHp,
        defensePercent: percent(tower.defenseHp, tower.maxHp),
        buff: tower.buffDescription ?? null,
      }));
      return res.json({ success: true, source: "game-session", towers });
    } catch (err) {
      return unavailable(res, messages.towersUnavailable, err);
    }
  });

  router.get("/world-boss/active", async (_req, res) => {
    try {
      const boss = await worldBossEngine.getActiveBoss();
      const expiresAt = boss?.endTime ?? boss?.expiresAt ?? null;
      const expiry = expiresAt == null ? NaN : new Date(expiresAt).getTime();
      if (!boss || (Number.isFinite(expiry) && expiry <= Date.now())) {
        return res.json({
          success: true,
          source: "world-boss-engine",
          boss: null,
        });
      }
      return res.json({
        success: true,
        source: "world-boss-engine",
        boss: {
          name: boss.name,
          title: boss.title,
          element: boss.element,
          phase: boss.phase,
          currentHp: boss.currentHp,
          maxHp: boss.maxHp,
          hpPercent: percent(boss.currentHp, boss.maxHp),
          shieldHp: boss.shieldHp,
          maxShieldHp: boss.maxShieldHp,
          shieldPercent: percent(boss.shieldHp, boss.maxShieldHp),
          remainingMinutes: Number.isFinite(expiry)
            ? Math.ceil((expiry - Date.now()) / 60000)
            : null,
        },
      });
    } catch (err) {
      return unavailable(res, messages.bossUnavailable, err);
    }
  });

  router.get("/territory/logs", (_req, res) =>
    unavailable(res, messages.logsUnavailable),
  );
  router.post("/territory/claim", requireApiLogin, (_req, res) =>
    unavailable(res, messages.claimUnavailable),
  );
}

module.exports = { registerWarRoom };
