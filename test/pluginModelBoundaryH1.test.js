"use strict";

const { describe, it, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const dbManager = require("../src/managers/dbManager");
const leaderboardService = require("../src/services/leaderboardService");
const UserProfile = require("../src/models/UserProfile");

const REPO_ROOT = path.resolve(__dirname, "..");

const MIGRATED_PLUGIN_FILES = [
  "plugin/survival/subcommands/start.js",
  "plugin/survival/subcommands/rest.js",
  "plugin/survival/subcommands/travel.js",
  "plugin/survival/subcommands/study.js",
  "plugin/survival/subcommands/siege.js",
  "plugin/survival/subcommands/dungeon.js",
  "plugin/survival/subcommands/duel.js",
  "plugin/survival/subcommands/craft.js",
  "plugin/survival/subcommands/collect.js",
  "plugin/survival/subcommands/pet.js",
  "plugin/survival/subcommands/npc.js",
  "plugin/survival/subcommands/house.js",
  "plugin/survival/subcommands/federation.js",
  "plugin/arcade/subcommands/duel.js",
  "plugin/card/card.js",
  "plugin/ai/subcommands/chat.js",
  "plugin/utility/minecraft.js",
  "plugin/utility/reputation.js",
  "plugin/arcade/subcommands/leaderboard.js",
  "plugin/core/subcommands/ping.js",
];

const FORBIDDEN_PATTERNS = [
  /\bUserSurvival\.findOrCreate\b/,
  /\bUserSurvival\.findOne\b/,
  /\bUserProfile\.findAll\b/,
  /\bUserProfile\.count\b/,
  /\bGuildSettings\.findOrCreate\b/,
  /\.reload\s*\(/,
  /\bsequelize\.query\b/,
];

describe("Audit H1: Batas Model plugin/ ke cacheManager & Service Managers", () => {
  const restores = [];

  afterEach(() => {
    while (restores.length > 0) {
      restores.pop()();
    }
  });

  it("seluruh 20 file plugin yang dimigrasi bebas dari bypass UserSurvival, UserProfile, GuildSettings, .reload(), dan sequelize.query", () => {
    for (const relPath of MIGRATED_PLUGIN_FILES) {
      const content = fs.readFileSync(path.join(REPO_ROOT, relPath), "utf8");
      for (const pattern of FORBIDDEN_PATTERNS) {
        assert.equal(
          pattern.test(content),
          false,
          `Pola terlarang ${pattern} masih ditemukan di ${relPath}`,
        );
      }
    }
  });

  it("dbManager.pingDatabase mengeksekusi SELECT 1 dan mengembalikan true", async () => {
    const origQuery = dbManager.sequelize.query;
    let capturedSql = null;
    dbManager.sequelize.query = async (sql) => {
      capturedSql = sql;
      return [[{ 1: 1 }], 1];
    };
    restores.push(() => {
      dbManager.sequelize.query = origQuery;
    });

    const ok = await dbManager.pingDatabase();
    assert.equal(ok, true);
    assert.equal(capturedSql, "SELECT 1");
  });

  it("leaderboardService.fetchTopReputation dan fetchArcadeLeaderboard mengembalikan data terurut dan menolak kolom ilegal", async () => {
    const origFindAll = UserProfile.findAll;
    const origCount = UserProfile.count;

    UserProfile.findAll = async (opts) => {
      if (opts.attributes?.includes("reputation")) {
        return [{ userId: "111", reputation: 42 }].slice(0, opts.limit);
      }
      return [{ userId: "222", minigame_mathScore: 99 }];
    };
    UserProfile.count = async () => 1;

    restores.push(() => {
      UserProfile.findAll = origFindAll;
      UserProfile.count = origCount;
    });

    const repRows = await leaderboardService.fetchTopReputation(5);
    assert.deepEqual(repRows, [{ userId: "111", reputation: 42 }]);

    const arcade = await leaderboardService.fetchArcadeLeaderboard(
      "minigame_mathScore",
      1,
      10,
    );
    assert.equal(arcade.total, 1);
    assert.deepEqual(arcade.rows, [{ userId: "222", minigame_mathScore: 99 }]);

    await assert.rejects(
      () => leaderboardService.fetchArcadeLeaderboard("economy_wallet", 1, 10),
      /tidak valid/i,
    );
  });
});
