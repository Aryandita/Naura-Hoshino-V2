"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  LavalinkClusterManager,
} = require("../managers/lavalinkClusterManager");
const {
  CircuitBreakerManager,
  CB_STATE,
  extractHttpStatusCode,
  isUpstreamGatewayError,
} = require("../managers/lavalink/circuitBreaker");
const MusicManager = require("./../managers/musicManager");

test("LavalinkClusterManager - calculatePacketDropRate Math", () => {
  const manager = new LavalinkClusterManager();

  // Edge case: null node or no frameStats
  assert.equal(manager.calculatePacketDropRate(null), 0);
  assert.equal(manager.calculatePacketDropRate({ stats: {} }), 0);

  // Normal: 0 lost frames
  const nodeZero = {
    stats: {
      frameStats: { sent: 1000, nulled: 0, deficit: 0 },
    },
  };
  assert.equal(manager.calculatePacketDropRate(nodeZero), 0);

  // 10% packet drop (100 lost out of 1000 total)
  const nodeTenPct = {
    stats: {
      frameStats: { sent: 900, nulled: 60, deficit: 40 },
    },
  };
  assert.equal(manager.calculatePacketDropRate(nodeTenPct), 10.0);

  // 4.5% packet drop (below 5% threshold)
  const nodeLow = {
    stats: {
      frameStats: { sent: 955, nulled: 30, deficit: 15 },
    },
  };
  assert.equal(manager.calculatePacketDropRate(nodeLow), 4.5);
});

test("LavalinkClusterManager - detectPacketDropAnomalies & Zero-Downtime Migration", async () => {
  const manager = new LavalinkClusterManager();

  const healthyNode = {
    name: "Node-Healthy",
    connected: true,
    stats: { frameStats: { sent: 1000, nulled: 5, deficit: 5 } }, // 1.0% drop
  };

  const degradedNode = {
    name: "Node-Degraded",
    connected: true,
    stats: { frameStats: { sent: 900, nulled: 50, deficit: 30 } }, // 8.16% drop (> 5%)
  };

  // Mock player currently streaming on the degraded node
  let migratedPlayer = null;
  let migrationReason = "";

  const mockPlayer = {
    guildId: "guild_stream_101",
    node: degradedNode,
    voiceChannel: "vc_voice_1",
    textChannel: "tc_chat_1",
    currentTrack: { info: { title: "Stellar Melody" } },
    position: 45000,
    queue: [],
  };

  const mockPoru = {
    nodes: new Map([
      ["Node-Healthy", healthyNode],
      ["Node-Degraded", degradedNode],
    ]),
    players: new Map([["guild_stream_101", mockPlayer]]),
  };

  // Intercept migratePlayer
  manager.migratePlayer = async (poru, player, node, reason) => {
    migratedPlayer = player;
    migrationReason = reason;
    return true;
  };

  const result = await manager.detectPacketDropAnomalies(mockPoru, 5.0);

  assert.equal(result.anomalies.length, 1);
  assert.equal(result.anomalies[0].nodeName, "Node-Degraded");
  assert.ok(result.anomalies[0].dropRate > 5.0);
  assert.equal(result.migratedCount, 1);
  assert.equal(migratedPlayer, mockPlayer);
  assert.ok(migrationReason.includes("Packet drop anomali"));
});

test("LavalinkClusterManager - startHealthProbe and stopHealthProbe Lifecycle", () => {
  const manager = new LavalinkClusterManager();
  const mockPoru = { nodes: new Map(), players: new Map() };

  assert.equal(manager.healthProbeInterval, null);

  manager.startHealthProbe(mockPoru, 60000);
  assert.ok(manager.healthProbeInterval);

  manager.stopHealthProbe();
  assert.equal(manager.healthProbeInterval, null);
});

test("LavalinkClusterManager - evaluateShardHealth Predictive Autoscaler", () => {
  const manager = new LavalinkClusterManager();

  // 1. Empty telemetry
  const emptyRes = manager.evaluateShardHealth([]);
  assert.equal(emptyRes.healthy, true);
  assert.equal(emptyRes.recommendedShards, 1);

  // 2. Healthy cluster (2 shards, low ping, moderate guilds)
  const healthyShards = [
    { id: 0, status: "READY", ping: 45, guilds: 500 },
    { id: 1, status: "READY", ping: 50, guilds: 600 },
  ];
  const healthyRes = manager.evaluateShardHealth(healthyShards);
  assert.equal(healthyRes.healthy, true);
  assert.equal(healthyRes.bottleneckDetected, false);
  assert.equal(healthyRes.highPingShards, 0);

  // 3. Bottleneck detected: High ping on shard 1 (> 250ms)
  const laggyShards = [
    { id: 0, status: "READY", ping: 40, guilds: 600 },
    { id: 1, status: "READY", ping: 320, guilds: 800 },
  ];
  const laggyRes = manager.evaluateShardHealth(laggyShards);
  assert.equal(laggyRes.bottleneckDetected, true);
  assert.equal(laggyRes.highPingShards, 1);
  assert.ok(
    laggyRes.recommendedShards >= 3,
    "Harus merekomendasikan penambahan shard saat bottleneck",
  );

  // 4. Disconnected shard
  const downShards = [
    { id: 0, status: "DISCONNECTED", ping: 999, guilds: 400 },
    { id: 1, status: "READY", ping: 35, guilds: 500 },
  ];
  const downRes = manager.evaluateShardHealth(downShards);
  assert.equal(downRes.healthy, false);
  assert.equal(downRes.disconnectedShards, 1);
});

test("CircuitBreaker & LavalinkClusterManager - Segera Karantina Error HTTP 502 / Gateway", () => {
  assert.equal(
    extractHttpStatusCode(new Error("Unexpected server response: 502")),
    502,
  );
  assert.equal(
    isUpstreamGatewayError(new Error("Unexpected server response: 502")),
    true,
  );
  assert.equal(
    isUpstreamGatewayError("<html><title>502 Bad Gateway</title></html>"),
    true,
  );
  assert.equal(isUpstreamGatewayError(new Error("Track blocked")), false);

  const breaker = new CircuitBreakerManager();
  breaker.quarantineNode("Test-502-Node", "HTTP 502", 60000);
  assert.equal(breaker.isNodeQuarantined("Test-502-Node"), true);
  assert.equal(breaker.getState("Test-502-Node").state, CB_STATE.OPEN);

  const cluster = new LavalinkClusterManager();
  cluster.nodeTiers.set("Millohost Public Node", 3);
  cluster.recordNodeError(
    "Millohost Public Node",
    new Error("Unexpected server response: 502"),
  );
  assert.equal(cluster.isNodeQuarantined("Millohost Public Node"), true);
  const state = cluster.circuitBreaker.getState("Millohost Public Node");
  assert.equal(state.state, CB_STATE.OPEN);
});

test("MusicManager - Guard Node Menormalkan HTML 502 REST dan Mencegah Crash Reconnect Overflow", async () => {
  const manager = new MusicManager(null);
  let reconnectCalled = 0;

  const mockNode = {
    name: "Serenetia Public Node",
    options: { name: "Serenetia Public Node" },
    attempt: 6,
    reconnectTries: 5,
    isDestroyed: false,
    rest: {
      async get() {
        return "<!DOCTYPE html><html><head><title>502 Bad Gateway</title></head></html>";
      },
    },
    async reconnect() {
      reconnectCalled += 1;
      throw new Error("Should not call unsafe reconnect past reconnectTries");
    },
  };

  manager._guardPoruNode(mockNode, { nodes: new Map() });

  const loadRes = await mockNode.rest.get("/v4/loadtracks?identifier=test");
  assert.equal(loadRes.loadType, "error");
  assert.equal(loadRes.data.cause, "UPSTREAM_HTTP_GATEWAY");

  const infoRes = await mockNode.rest.get("/v4/info");
  assert.equal(infoRes, null);

  await assert.doesNotReject(() => mockNode.reconnect());
  assert.equal(reconnectCalled, 0);
});

test("nodeError.execute menahan ECONNREFUSED sebagai warn saat node cadangan sehat tersedia", async (t) => {
  const { logger } = require("../managers/logger");
  const nodeError = require("./poru_events/nodeError");

  let warnCount = 0;
  let errorCount = 0;
  t.mock.method(logger, "warn", () => {
    warnCount += 1;
  });
  t.mock.method(logger, "error", () => {
    errorCount += 1;
  });

  const connErr = new Error("connect ECONNREFUSED 146.19.216.186:3010");
  connErr.code = "ECONNREFUSED";

  const mockNode = { name: "Hyperion", reconnectAttempt: null };
  const healthyManager = {
    poru: {
      nodes: new Map([
        ["Hyperion", { name: "Hyperion", isConnected: false }],
        ["GlaceYT", { name: "GlaceYT", isConnected: true }],
      ]),
    },
  };

  await nodeError.execute(healthyManager, mockNode, connErr);
  assert.equal(warnCount, 1);
  assert.equal(errorCount, 0);

  const lonelyManager = {
    poru: {
      nodes: new Map([
        ["LonelyNode", { name: "LonelyNode", isConnected: false }],
      ]),
    },
  };

  await nodeError.execute(lonelyManager, { name: "LonelyNode" }, connErr);
  assert.equal(errorCount, 1);
});

test("MusicManager mempertahankan Hyperion dari LAVA_NODES tanpa kredensial di lavalink-fallbacks.json serta mendeprioritaskannya sebagai fallback", async () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const env = require("../config/env");
  const lavalinkClusterManager = require("../managers/lavalinkClusterManager");

  const fallbacksRaw = fs.readFileSync(
    path.join(__dirname, "../config/lavalink-fallbacks.json"),
    "utf8",
  );
  assert.doesNotMatch(
    fallbacksRaw,
    /146\.19\.216\.186|hyperion/i,
    "lavalink-fallbacks.json tidak boleh menyimpan kredensial private Hyperion",
  );

  const origLavaNodes = env.LAVA_NODES;
  try {
    env.LAVA_NODES = JSON.stringify([
      {
        name: "Hyperion",
        host: "146.19.216.186",
        port: 3010,
        password: "test-password",
        secure: false,
      },
    ]);

    const manager = new MusicManager(null);
    const nodes = manager.buildNodes();
    const hyperionNode = nodes.find((n) => n.name === "Hyperion");
    assert.ok(hyperionNode, "Node Hyperion dari env wajib dipertahankan");
    assert.equal(hyperionNode.host, "146.19.216.186");
    assert.equal(hyperionNode.port, 3010);
    assert.equal(hyperionNode.isFallback, false);
    assert.ok(
      nodes.some((n) => n.isFallback === true),
      "Node publik fallback tetap disertakan",
    );

    // Uji leastUsedNodes & poru.resolve mendahulukan node sehat lalu fallback ke Hyperion
    lavalinkClusterManager.circuitBreaker.clearAll();
    const resolveOrder = [];
    const mockPoru = {
      isActivated: true,
      options: { defaultPlatform: "ytsearch" },
      nodes: new Map([
        ["Hyperion", { name: "Hyperion", isConnected: true, penalties: 0 }],
        [
          "Millohost Public Node",
          { name: "Millohost Public Node", isConnected: true, penalties: 50 },
        ],
      ]),
      async resolve({ query }, node) {
        resolveOrder.push(node?.name || "none");
        if (node?.name === "Millohost Public Node") {
          return { loadType: "empty", tracks: [] };
        }
        return {
          loadType: "TRACK_LOADED",
          tracks: [{ info: { title: "Fallback Track", author: "Artist" } }],
        };
      },
      createConnection: () => ({}),
      on: () => {},
    };

    manager._enhancePoruClusterRouting(mockPoru);
    assert.equal(
      mockPoru.leastUsedNodes[0].name,
      "Millohost Public Node",
      "Node sehat wajib diprioritaskan di atas Hyperion",
    );
    assert.equal(
      mockPoru.leastUsedNodes[1].name,
      "Hyperion",
      "Hyperion tetap tersedia di urutan cadangan",
    );

    const res = await mockPoru.resolve({ query: "ytsearch:test" });
    assert.deepEqual(resolveOrder, ["Millohost Public Node", "Hyperion"]);
    assert.equal(res.tracks[0]._resolvedNodeName, "Hyperion");
  } finally {
    env.LAVA_NODES = origLavaNodes;
    lavalinkClusterManager.circuitBreaker.clearAll();
  }
});

test("trackError.execute mencoba node sehat non-Hyperion lebih dulu dan tetap memakai Hyperion sebagai cadangan terakhir", async () => {
  const trackError = require("./poru_events/trackError");
  const lavalinkClusterManager = require("../managers/lavalinkClusterManager");
  lavalinkClusterManager.circuitBreaker.clearAll();

  const triedAltNodes = [];
  const mockPlayer = {
    guildId: "g-hyperion-fallback",
    textChannel: "tc-1",
    node: { name: "Millohost Public Node", penalties: 0 },
    queue: {
      items: [],
      unshift(t) {
        this.items.unshift(t);
      },
    },
    isPlaying: false,
    destroyed: false,
    async play() {},
  };

  const mockManager = {
    client: { user: { id: "bot" }, channels: { cache: new Map() } },
    poru: {
      nodes: new Map([
        [
          "Millohost Public Node",
          { name: "Millohost Public Node", isConnected: true },
        ],
        ["Hyperion", { name: "Hyperion", isConnected: true }],
        ["GlaceYT", { name: "GlaceYT", isConnected: true }],
      ]),
      async resolve({ query }, targetNode) {
        if (!targetNode) {
          return { loadType: "empty", tracks: [] };
        }
        triedAltNodes.push(targetNode.name);
        if (targetNode.name === "GlaceYT") {
          return { loadType: "empty", tracks: [] };
        }
        return {
          loadType: "TRACK_LOADED",
          tracks: [
            { info: { title: "Diri", author: "Tulus", length: 180000 } },
          ],
        };
      },
    },
    async switchPlayerNode() {
      return true;
    },
  };

  await trackError.execute(
    mockManager,
    mockPlayer,
    { info: { title: "Diri", author: "Tulus", length: 180000 } },
    new Error("All clients failed to load the item"),
  );

  assert.deepEqual(triedAltNodes, ["GlaceYT", "Hyperion"]);
  assert.equal(mockPlayer.queue.items.length, 1);
  lavalinkClusterManager.circuitBreaker.clearAll();
});

test("nodeDisconnect.execute mengarantina node bermasalah dan memigrasikan player aktif tanpa crash", async (t) => {
  const nodeDisconnect = require("./poru_events/nodeDisconnect");
  const lavalinkClusterManager = require("../managers/lavalinkClusterManager");
  const { logger } = require("../managers/logger");
  lavalinkClusterManager.circuitBreaker.clearAll();

  t.mock.method(logger, "warn", () => {});
  t.mock.method(logger, "error", () => {});

  const migratedIds = [];
  t.mock.method(
    lavalinkClusterManager,
    "migratePlayer",
    async (_poru, player) => {
      migratedIds.push(player.guildId);
      return true;
    },
  );

  const failedNode = { name: "Hyperion", reconnectAttempt: null };
  const healthyNode = { name: "GlaceYT", isConnected: true };
  const activePlayer = {
    guildId: "g-active",
    destroyed: false,
    node: failedNode,
  };
  const destroyedPlayer = {
    guildId: "g-destroyed",
    destroyed: true,
    node: failedNode,
  };

  const mockManager = {
    poru: {
      nodes: new Map([
        ["Hyperion", failedNode],
        ["GlaceYT", healthyNode],
      ]),
      players: new Map([
        ["g-active", activePlayer],
        ["g-destroyed", destroyedPlayer],
      ]),
    },
  };

  await nodeDisconnect.execute(
    mockManager,
    failedNode,
    new Error("Unexpected server response: 502"),
  );

  assert.equal(lavalinkClusterManager.isNodeQuarantined("Hyperion"), true);
  assert.deepEqual(migratedIds, ["g-active"]);
  lavalinkClusterManager.circuitBreaker.clearAll();
});

test("nodeDisconnect.execute segera mengarantina node saat CloseEvent memiliki code 1006 dan reason 502 Bad Gateway", async (t) => {
  const nodeDisconnect = require("./poru_events/nodeDisconnect");
  const lavalinkClusterManager = require("../managers/lavalinkClusterManager");
  const { logger } = require("../managers/logger");
  lavalinkClusterManager.circuitBreaker.clearAll();

  t.mock.method(logger, "warn", () => {});
  t.mock.method(logger, "error", () => {});

  let clearedReconnectTimer = false;
  const fakeTimer = setTimeout(() => {}, 60000);
  if (fakeTimer.unref) fakeTimer.unref();

  const failedNode = {
    name: "Hyperion",
    reconnectAttempt: fakeTimer,
  };
  const healthyNode = { name: "GlaceYT", isConnected: true };

  const mockManager = {
    poru: {
      nodes: new Map([
        ["Hyperion", failedNode],
        ["GlaceYT", healthyNode],
      ]),
      players: new Map(),
    },
  };

  try {
    await nodeDisconnect.execute(mockManager, failedNode, {
      code: 1006,
      reason: "502 Bad Gateway",
    });

    clearedReconnectTimer = failedNode.reconnectAttempt === null;
    assert.equal(
      lavalinkClusterManager.isNodeQuarantined("Hyperion"),
      true,
      "Node wajib langsung dikarantina saat CloseEvent membawa reason 502 Bad Gateway",
    );
    assert.equal(
      clearedReconnectTimer,
      true,
      "Reconnect attempt node terkarantina wajib dibersihkan saat ada peer sehat",
    );
  } finally {
    clearTimeout(fakeTimer);
    lavalinkClusterManager.circuitBreaker.clearAll();
  }
});
