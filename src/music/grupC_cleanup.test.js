"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");
const path = require("node:path");

const canvasHelperPath = require.resolve("../canvas/canvasHelper");
const canvasMock = new Module(canvasHelperPath, module);
canvasMock.filename = canvasHelperPath;
canvasMock.paths = Module._nodeModulePaths(path.dirname(canvasHelperPath));
canvasMock.exports = {
  generateMusicPanelImage: async () => Buffer.from("png-bytes"),
};
canvasMock.loaded = true;
require.cache[canvasHelperPath] = canvasMock;

const MusicManager = require("../managers/musicManager");
const MusicUIManager = require("./MusicUIManager");
const playerDestroy = require("./poru_events/playerDestroy");
const socketClosed = require("./poru_events/socketClosed");
const cacheManager = require("../managers/cacheManager");

test("cleanupGuildState menghapus semua map guild uji", () => {
  const manager = new MusicManager({});
  const guildId = "guild-cleanup";
  const interval = setInterval(() => {}, 60000);
  if (interval.unref) interval.unref();
  manager.uiCache.set(guildId, { messageId: "m1", interval });
  manager.uiCache.set("guild-other", { messageId: "m2", interval: null });
  manager.duplicateFilterStates.set(guildId, true);
  manager.duplicateFilterStates.set("guild-other", true);
  manager.trackHistories.set(guildId, [{ title: "x" }]);
  manager.savedQueues.set(guildId, { savedAt: Date.now() });
  manager.skipVotes.set(guildId, new Set(["u1"]));
  manager.stay24_7States.set(guildId, true);
  manager.setSleepTimer(guildId, 5);
  assert.ok(manager.getSleepTimer(guildId));

  const cleared = [];
  const originalClearInterval = global.clearInterval;
  global.clearInterval = (...args) => {
    cleared.push(args[0]);
    return originalClearInterval(...args);
  };
  try {
    assert.equal(manager.cleanupGuildState(guildId), true);
  } finally {
    global.clearInterval = originalClearInterval;
  }

  assert.ok(cleared.includes(interval));
  assert.equal(manager.uiCache.has(guildId), false);
  assert.equal(manager.duplicateFilterStates.has(guildId), false);
  assert.equal(manager.trackHistories.has(guildId), false);
  assert.equal(manager.savedQueues.has(guildId), false);
  assert.equal(manager.skipVotes.has(guildId), false);
  assert.equal(manager.stay24_7States.has(guildId), false);
  assert.equal(manager.getSleepTimer(guildId), null);
  assert.equal(manager.uiCache.has("guild-other"), true);
  assert.equal(manager.isDuplicateFilterEnabled("guild-other"), true);
});

test("savedQueues TTL 3600000 dihormati saat baca memori", async () => {
  const manager = new MusicManager({});
  manager.savedQueues.set("guild-fresh", {
    guildId: "guild-fresh",
    savedAt: Date.now(),
    queue: [],
  });
  const fresh = await manager.getSavedQueueState("guild-fresh");
  assert.ok(fresh);

  manager.savedQueues.set("guild-stale", {
    guildId: "guild-stale",
    savedAt: Date.now() - 3600001,
    queue: [],
  });
  assert.equal(await manager.getSavedQueueState("guild-stale"), null);
  assert.equal(manager.savedQueues.has("guild-stale"), false);
});

test("playerDestroy handler membersihkan transition timer dan state guild", () => {
  const calls = [];
  const manager = {
    cleanupGuildState: (gid) => calls.push(gid),
  };
  const fadeInterval = setInterval(() => {}, 60000);
  if (fadeInterval.unref) fadeInterval.unref();
  const endWatcher = setInterval(() => {}, 60000);
  if (endWatcher.unref) endWatcher.unref();
  const player = {
    guildId: "guild-destroy",
    _fadeInterval: fadeInterval,
    _endWatcher: endWatcher,
  };

  playerDestroy.execute(manager, player);

  assert.deepEqual(calls, ["guild-destroy"]);
  assert.equal(player._fadeInterval, null);
  assert.equal(player._endWatcher, null);
});

test("socketClosed terminal memanggil cleanupGuildState", async () => {
  const calls = [];
  let destroyed = 0;
  const interval = setInterval(() => {}, 60000);
  if (interval.unref) interval.unref();
  const manager = {
    uiCache: new Map([["guild-sock", { messageId: "m1", interval }]]),
    isStay24_7: () => false,
    cleanupGuildState: (gid) => calls.push(gid),
    client: { guilds: { cache: new Map() } },
    poru: { players: new Map() },
  };
  const player = {
    guildId: "guild-sock",
    voiceChannel: "vc-1",
    textChannel: "tc-1",
    socketRetryCount: 50,
    destroy: () => {
      destroyed += 1;
    },
  };

  await socketClosed.execute(manager, player, { code: 4006 });

  assert.deepEqual(calls, ["guild-sock"]);
  assert.equal(destroyed, 1);
  assert.equal(manager.uiCache.has("guild-sock"), false);
});

test("socketClosed 24/7 tidak memanggil cleanupGuildState saat reconnect dijadwalkan", async () => {
  const originalGetGuildSettings = cacheManager.getGuildSettings;
  cacheManager.getGuildSettings = async () => ({});
  const calls = [];
  const guild = {
    channels: { cache: new Map([["vc-1", { id: "vc-1" }]]) },
  };
  const manager = {
    uiCache: new Map(),
    isStay24_7: () => false,
    cleanupGuildState: (gid) => calls.push(gid),
    client: { guilds: { cache: new Map([["guild-247", guild]]) } },
    poru: {
      players: new Map(),
      createConnection: () => ({}),
    },
  };
  const player = {
    guildId: "guild-247",
    voiceChannel: "vc-1",
    textChannel: "tc-1",
    is247: true,
    socketRetryCount: 1,
    destroy: () => {
      throw new Error(
        "player 24/7 tidak boleh di-destroy pada jalur reconnect",
      );
    },
  };

  try {
    await socketClosed.execute(manager, player, { code: 4006 });
  } finally {
    cacheManager.getGuildSettings = originalGetGuildSettings;
  }

  assert.deepEqual(calls, []);
});

test("renderPanel konkuren hanya menyimpan satu interval aktif", async () => {
  let sendCounter = 0;
  const delays = [40, 5];
  const sentMessages = new Map();
  const channel = {
    id: "tc-1",
    messages: {
      fetch: async (id) =>
        sentMessages.get(id) || { id, delete: async () => {} },
    },
    send: async () => {
      const idx = sendCounter;
      sendCounter += 1;
      const delay = delays[idx] !== undefined ? delays[idx] : 5;
      await new Promise((resolve) => setTimeout(resolve, delay));
      const msg = { id: "msg-" + String(idx + 1), delete: async () => {} };
      sentMessages.set(msg.id, msg);
      return msg;
    },
  };
  const manager = {
    uiCache: new Map(),
    client: {
      channels: {
        cache: new Map([["tc-1", channel]]),
        fetch: async () => channel,
      },
      user: { displayAvatarURL: () => "https://example.com/a.png" },
    },
  };
  const player = {
    guildId: "guild-render",
    textChannel: "tc-1",
    isPaused: false,
    isPlaying: true,
    volume: 100,
    loop: "NONE",
    isAutoplayMode: false,
    is247: false,
    position: 1000,
  };
  const track = {
    info: {
      title: "Lagu Uji",
      author: "Artis Uji",
      uri: "https://example.com/track",
      length: 180000,
      identifier: "track-1",
      requester: { id: "user-1" },
    },
  };

  const createdIntervals = [];
  const clearedIntervals = new Set();
  const originalSetInterval = global.setInterval;
  const originalClearInterval = global.clearInterval;
  global.setInterval = (...args) => {
    const timer = originalSetInterval(...args);
    if (args[1] === 15000) createdIntervals.push(timer);
    return timer;
  };
  global.clearInterval = (...args) => {
    if (args[0]) clearedIntervals.add(args[0]);
    return originalClearInterval(...args);
  };
  try {
    await Promise.all([
      MusicUIManager.renderPanel(manager, player, track, []),
      MusicUIManager.renderPanel(manager, player, track, []),
    ]);
  } finally {
    global.setInterval = originalSetInterval;
    global.clearInterval = originalClearInterval;
  }

  const activeIntervals = createdIntervals.filter(
    (timer) => !clearedIntervals.has(timer),
  );
  assert.equal(createdIntervals.length, 2);
  assert.equal(activeIntervals.length, 1);
  assert.equal(manager.uiCache.size, 1);
  assert.strictEqual(
    manager.uiCache.get("guild-render").interval,
    activeIntervals[0],
  );
  originalClearInterval(activeIntervals[0]);
});
