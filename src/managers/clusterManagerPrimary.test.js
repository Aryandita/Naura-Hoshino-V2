"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const clusterManager = require("./clusterManager");

test("hanya cluster hybrid pertama menjadi primary job global", () => {
  assert.equal(clusterManager.isMasterShard({ cluster: { id: 0 } }), true);
  assert.equal(clusterManager.isMasterShard({ cluster: { id: 1 } }), false);
  assert.equal(clusterManager.isMasterShard({ cluster: {} }), false);
  assert.equal(clusterManager.isMasterShard({ shard: { ids: [0, 1] } }), true);
  assert.equal(clusterManager.isMasterShard({ shard: { ids: [2] } }), false);
  assert.equal(clusterManager.isMasterShard({}), true);
});

test("undian mingguan Astral Lottery menolak eksekusi ganda saat restart atau failover pada minggu yang sama", async (t) => {
  const RecyclingPoolEngine = require("../survival/engines/recyclingPoolEngine");
  const UserSurvival = require("../models/UserSurvival");
  const LotteryWinner = require("../models/LotteryWinner");
  const cacheManager = require("./cacheManager");

  let credited = 0;
  const treasuryRecord = {
    lotteryJackpot: 10000,
    lastLotteryDrawAt: null,
    async save() {
      return this;
    },
  };

  t.mock.method(RecyclingPoolEngine, "getTreasury", async () => treasuryRecord);
  t.mock.method(LotteryWinner, "create", async () => ({}));
  t.mock.method(UserSurvival, "findAll", async () => [
    {
      userId: "111111111111111111",
      lotteryTickets: 2,
      async save() {
        return this;
      },
    },
  ]);
  t.mock.method(cacheManager, "invalidateUserSurvival", async () => true);
  t.mock.method(cacheManager, "incrementUserSurvival", async () => {
    credited += 1;
    return true;
  });

  const firstDraw = await RecyclingPoolEngine.runWeeklyLottery();
  assert.equal(firstDraw.ok, true);
  assert.equal(firstDraw.prizeAmount, 8000);
  assert.equal(credited, 1);

  const secondDrawAfterRestart = await RecyclingPoolEngine.runWeeklyLottery();
  assert.equal(secondDrawAfterRestart.ok, false);
  assert.equal(secondDrawAfterRestart.reason, "ALREADY_DRAWN_THIS_WEEK");
  assert.equal(credited, 1);
});
