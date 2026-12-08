"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const lifecycleManager = require("./lifecycleManager");

test("lifecycleManager - getSystemHealth returns expected metric structure", () => {
  const mockClient = {
    guilds: {
      cache: new Map([
        ["1", { memberCount: 50 }],
        ["2", { memberCount: 150 }],
      ]),
    },
    musicManager: {
      poru: {
        players: new Map([["1", {}]]),
        nodes: new Map([["node-1", { isConnected: true }]]),
      },
    },
  };

  const health = lifecycleManager.getSystemHealth(mockClient);

  assert.ok(health);
  assert.equal(typeof health.uptimeSec, "number");
  assert.equal(typeof health.uptimeFormatted, "string");
  assert.ok(health.memory);
  assert.equal(typeof health.memory.rssMb, "number");
  assert.ok(health.databases);
  assert.equal(typeof health.databases.postgres, "boolean");
  assert.ok(health.audio);
  assert.equal(health.audio.activePlayers, 1);
  assert.equal(health.audio.connectedNodes, 1);
  assert.equal(health.shards.guildCount, 2);
  assert.equal(health.shards.userCount, 200);
});

test("lifecycleManager - setMaintenanceMode toggles maintenance state and presence", async () => {
  let presenceSet = null;
  const mockClient = {
    user: {
      setPresence: (presence) => {
        presenceSet = presence;
      },
    },
  };

  // Turn ON maintenance mode
  await lifecycleManager.setMaintenanceMode(
    mockClient,
    true,
    "Testing maintenance",
  );
  assert.equal(lifecycleManager.isMaintenanceMode(), true);
  assert.equal(mockClient.isMaintenance, true);
  assert.equal(mockClient.maintenanceReason, "Testing maintenance");
  assert.ok(presenceSet);
  assert.equal(presenceSet.status, "dnd");

  // Turn OFF maintenance mode
  await lifecycleManager.setMaintenanceMode(mockClient, false);
  assert.equal(lifecycleManager.isMaintenanceMode(), false);
  assert.equal(mockClient.isMaintenance, false);
});

test("lifecycleManager - flushAllData executes successfully without errors", async () => {
  const result = await lifecycleManager.flushAllData();
  assert.ok(result);
  assert.equal(result.success, true);
  assert.equal(typeof result.flushedWrites, "number");
});

test("lifecycleManager - applyMaintenanceLocally applies maintenance and presence updates", () => {
  let presenceSet = null;
  const mockClient = {
    user: {
      setPresence: (p) => {
        presenceSet = p;
      },
    },
  };

  lifecycleManager.applyMaintenanceLocally(mockClient, true, "Sync from shard");
  assert.equal(lifecycleManager.isMaintenanceMode(), true);
  assert.equal(mockClient.isMaintenance, true);
  assert.equal(mockClient.maintenanceReason, "Sync from shard");
  assert.equal(presenceSet.status, "dnd");

  lifecycleManager.applyMaintenanceLocally(mockClient, false);
  assert.equal(lifecycleManager.isMaintenanceMode(), false);
  assert.equal(mockClient.isMaintenance, false);
});

test("lifecycleManager - gracefulTeardown deduplicates concurrent calls and destroys Map poru.nodes", async () => {
  let nodeDestroyed = false;
  let playerDestroyed = false;

  const mockClient = {
    musicManager: {
      poru: {
        players: new Map([
          [
            "p1",
            {
              destroy: () => {
                playerDestroyed = true;
              },
            },
          ],
        ]),
        nodes: new Map([
          [
            "node-lavalink-1",
            {
              destroy: () => {
                nodeDestroyed = true;
              },
            },
          ],
        ]),
      },
    },
    destroy: () => {},
  };

  // Panggil dua kali secara konkuren
  const promise1 = lifecycleManager.gracefulTeardown(mockClient, {
    mode: "shutdown",
    reason: "Test concurrent",
  });
  const promise2 = lifecycleManager.gracefulTeardown(mockClient, {
    mode: "shutdown",
    reason: "Test concurrent",
  });

  // Harus mengembalikan promise yang sama
  assert.equal(promise1, promise2);

  await promise1;
  assert.equal(nodeDestroyed, true);
  assert.equal(playerDestroyed, true);
});

test("lifecycleManager - gracefulTeardown stops cronManager before xpBuffer.flush and stops periodic timers", () => {
  const { spawnSync } = require("node:child_process");
  const path = require("node:path");
  const repoRoot = path.resolve(__dirname, "../..");

  const script = [
    "const path = require('path');",
    "const root = process.env.NAURA_TEST_ROOT;",
    "const J = (...p) => path.join(root, ...p);",
    "const order = [];",
    "const cronManager = require(J('src/managers/cronManager.js'));",
    "cronManager.stopAll = () => { order.push('cron.stopAll'); return { stoppedCount: 1 }; };",
    "const xpBuffer = require(J('src/leveling/xpBuffer.js'));",
    "xpBuffer.stop = () => { order.push('xp.stop'); };",
    "xpBuffer.flush = async () => { order.push('xp.flush'); return 0; };",
    "const cacheManager = require(J('src/managers/cacheManager.js'));",
    "cacheManager.flushAll = async () => { order.push('cache.flushAll'); };",
    "const apiHealthService = require(J('src/services/apiHealthService.js'));",
    "apiHealthService.stopPeriodicCheck = () => { order.push('apiHealth.stop'); };",
    "const errorHandler = require(J('src/managers/errorHandler.js'));",
    "errorHandler.clearIncidents = () => { order.push('errorHandler.clear'); };",
    "errorHandler.stopCleanupTimer = () => { order.push('errorHandler.stopTimer'); };",
    "const dbm = require(J('src/managers/dbManager.js'));",
    "dbm.stopDatabaseHealthCheck = () => { order.push('db.stopHealth'); };",
    "dbm.sequelize.close = async () => { order.push('sequelize.close'); };",
    "const redis = require(J('src/managers/redisManager.js'));",
    "redis.client = { quit: async () => { order.push('redis.quit'); } };",
    "const lm = require(J('src/managers/lifecycleManager.js'));",
    "const client = { destroy: () => { order.push('client.destroy'); } };",
    "(async () => {",
    "  await lm.gracefulTeardown(client, { mode: 'shutdown', reason: 'test', user: 'test' });",
    "  console.log('ORDER:' + JSON.stringify(order));",
    "})().catch((err) => { console.error(err); process.exit(1); });",
  ].join("\n");

  const res = spawnSync(process.execPath, ["-e", script], {
    cwd: repoRoot,
    encoding: "utf8",
    timeout: 60000,
    env: { ...process.env, NAURA_TEST_ROOT: repoRoot, NODE_ENV: "test" },
  });

  assert.equal(res.status, 0, res.stderr || res.stdout);
  const line = (res.stdout || "")
    .split(/\r?\n/)
    .find((l) => l.startsWith("ORDER:"));
  assert.ok(line, "Missing ORDER output");
  const order = JSON.parse(line.slice(6));

  const cronIdx = order.indexOf("cron.stopAll");
  const xpIdx = order.indexOf("xp.flush");
  const apiStopIdx = order.indexOf("apiHealth.stop");
  const errClearIdx = order.indexOf("errorHandler.clear");
  const clientDestroyIdx = order.indexOf("client.destroy");
  const seqCloseIdx = order.indexOf("sequelize.close");

  assert.ok(cronIdx !== -1, "cron.stopAll must be called");
  assert.ok(xpIdx !== -1 && cronIdx < xpIdx, "cron.stopAll before xp.flush");
  assert.ok(apiStopIdx !== -1 && apiStopIdx < seqCloseIdx);
  assert.ok(errClearIdx !== -1 && errClearIdx < seqCloseIdx);
  assert.ok(clientDestroyIdx !== -1 && clientDestroyIdx < seqCloseIdx);
});
