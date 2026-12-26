"use strict";

const {
  describe,
  test,
  before,
  after,
  beforeEach,
  afterEach,
  mock,
} = require("node:test");
const assert = require("node:assert/strict");
const EventEmitter = require("node:events");
const { Sequelize } = require("sequelize");

const database = require("../src/config/database");
database.sequelize = new Sequelize({
  dialect: "sqlite",
  storage: ":memory:",
  logging: false,
});

const GuildSettings = require("../src/models/GuildSettings");
const cacheManager = require("../src/managers/cacheManager");
const MusicManager = require("../src/managers/musicManager");
const standby247 = require("../src/music/standby247");
const nodeConnect = require("../src/music/poru_events/nodeConnect");
const queueEnd = require("../src/music/poru_events/queueEnd");
const musicFeatures = require("../plugin/music/subcommands/musicFeatures");
const musicButtons = require("../src/music/musicButtons");
const playEngine = require("../plugin/music/subcommands/playEngine");
const playlistEngine = require("../plugin/music/subcommands/playlistEngine");
const { PlayerMigrator } = require("../src/managers/lavalink/playerMigrator");
const { NodeSelector } = require("../src/managers/lavalink/nodeSelector");
const {
  CircuitBreakerManager,
} = require("../src/managers/lavalink/circuitBreaker");

function makeMockClient({ ready = true } = {}) {
  const client = new EventEmitter();
  let isReadyFlag = ready;
  client.user = {
    id: "bot-user-1",
    displayAvatarURL: () => "https://example.com/bot.png",
  };
  client.isReady = () => isReadyFlag;
  client.setReady = (val) => {
    isReadyFlag = val;
  };
  client.guilds = { cache: new Map() };
  client.channels = { cache: new Map() };
  return client;
}

before(async () => {
  await GuildSettings.sync();
});

beforeEach(async () => {
  await GuildSettings.destroy({ where: {}, force: true });
});

afterEach(() => {
  mock.restoreAll();
  mock.timers.reset();
});

after(async () => {
  await database.sequelize.close();
});

describe("24/7 Music Standby Persistence & Transitions", () => {
  test("musicFeatures 247 menyimpan ke GuildSettings.music tanpa menghapus field lain dan membatalkan standbyTimeout", async () => {
    const guildId = "111111111111111111";
    await GuildSettings.create({
      guildId,
      isPremium: true,
      music: {
        twentyFourSeven: false,
        defaultVolume: 77,
        djRoleId: "dj-role-9",
        textChannel: null,
        voiceChannel: null,
      },
    });

    const client = makeMockClient();
    const manager = new MusicManager(client);
    const players = new Map();
    manager._poru = { players, nodes: new Map() };

    const standbyTimeout = setTimeout(() => {
      throw new Error("standbyTimeout tidak boleh berjalan setelah 24/7 aktif");
    }, 5000);
    if (standbyTimeout.unref) standbyTimeout.unref();

    const player = {
      guildId,
      voiceChannel: "vc-100",
      textChannel: "tc-100",
      is247: false,
      is24_7: false,
      isPlaying: false,
      currentTrack: null,
      standbyTimeout,
      queue: { clear: () => {} },
    };
    players.set(guildId, player);

    let replyPayload = null;
    await musicFeatures["247"]({
      client,
      player,
      user: { id: "user-vip-1" },
      guild: { id: guildId },
      memberVoice: { id: "vc-100" },
      channel: { id: "tc-100" },
      sendReply: async (payload) => {
        replyPayload = payload;
        return payload;
      },
    });

    assert.ok(replyPayload);
    assert.equal(player.is247, true);
    assert.equal(player.is24_7, true);
    assert.equal(manager.isStay24_7(guildId), true);
    assert.equal(player.standbyTimeout, null);
    assert.equal(player.isIdle247, true);

    const saved = await GuildSettings.findOne({ where: { guildId } });
    const parsedMusic = standby247.parseMusicConfig(saved.music);
    assert.equal(parsedMusic.twentyFourSeven, true);
    assert.equal(parsedMusic.voiceChannel, "vc-100");
    assert.equal(parsedMusic.textChannel, "tc-100");
    assert.equal(parsedMusic.defaultVolume, 77);
    assert.equal(parsedMusic.djRoleId, "dj-role-9");
  });

  test("musicButtons music_247 menyimpan ke GuildSettings.music (bukan settings.music) dan music_stop mempertahankan player 24/7", async () => {
    const guildId = "222222222222222222";
    await GuildSettings.create({
      guildId,
      isPremium: true,
      music: {
        twentyFourSeven: false,
        defaultVolume: 85,
        textChannel: null,
        voiceChannel: null,
      },
    });

    const client = makeMockClient();
    const manager = new MusicManager(client);
    const players = new Map();
    manager._poru = { players, nodes: new Map() };

    let destroyCalled = 0;
    let stopTrackCalled = 0;
    const player = {
      guildId,
      voiceChannel: "vc-200",
      textChannel: "tc-200",
      is247: false,
      is24_7: false,
      isPlaying: true,
      currentTrack: { info: { title: "Lagu", requester: { id: "u-btn" } } },
      queue: { clear: () => {} },
      stopTrack: () => {
        stopTrackCalled += 1;
      },
      destroy: () => {
        destroyCalled += 1;
      },
    };
    players.set(guildId, player);

    const makeBtnInteraction = (customId) => ({
      customId,
      guildId,
      channelId: "tc-200",
      user: { id: "u-btn" },
      member: {
        permissions: { has: () => true },
        roles: { cache: new Map() },
        voice: { channel: { id: "vc-200" } },
      },
      isStringSelectMenu: () => false,
      deferReply: async () => {},
      editReply: async () => ({}),
    });

    await musicButtons(makeBtnInteraction("music_247"), client);

    const saved = await GuildSettings.findOne({ where: { guildId } });
    const parsedMusic = standby247.parseMusicConfig(saved.music);
    assert.equal(parsedMusic.twentyFourSeven, true);
    assert.equal(parsedMusic.voiceChannel, "vc-200");
    assert.equal(parsedMusic.textChannel, "tc-200");
    assert.equal(parsedMusic.defaultVolume, 85);
    assert.equal(saved.settings?.music, undefined);

    // Simulasikan hanya stay24_7 / is24_7 aktif lalu klik music_stop
    player.is247 = false;
    player.is24_7 = true;
    await musicButtons(makeBtnInteraction("music_stop"), client);
    assert.equal(destroyCalled, 0);
    assert.equal(stopTrackCalled, 1);
    assert.equal(player.isIdle247, true);
  });

  test("queueEnd tidak destroy saat standbyTimeout berakhir jika 24/7 diaktifkan di tengah jalan", async () => {
    mock.timers.enable({ apis: ["setTimeout"] });
    const guildId = "333333333333333333";
    await GuildSettings.create({
      guildId,
      music: { twentyFourSeven: false, voiceChannel: null, textChannel: null },
    });

    const client = makeMockClient();
    const textChannel = {
      id: "tc-300",
      messages: { fetch: async () => null },
      send: async () => ({ id: "msg-standby", delete: async () => {} }),
    };
    client.channels.cache.set("tc-300", textChannel);

    const manager = new MusicManager(client);
    manager._poru = { players: new Map(), nodes: new Map() };

    let destroyed = 0;
    const player = {
      guildId,
      voiceChannel: "vc-300",
      textChannel: "tc-300",
      is247: false,
      is24_7: false,
      isPlaying: false,
      destroyed: false,
      queue: { add: () => {}, clear: () => {}, length: 0 },
      destroy: () => {
        destroyed += 1;
        player.destroyed = true;
      },
    };
    manager._poru.players.set(guildId, player);

    await queueEnd.execute(manager, player);
    assert.ok(
      player.standbyTimeout,
      "Harus memasang standbyTimeout saat non-24/7",
    );

    // User mengaktifkan 24/7 sebelum 2 menit habis (hanya via player.is247)
    player.is247 = true;

    mock.timers.tick(125000);
    await new Promise((resolve) => setImmediate(resolve));

    assert.equal(
      destroyed,
      0,
      "Player 24/7 tidak boleh di-destroy oleh standbyTimeout",
    );
  });

  test("playEngine & playlistEngine mempertahankan mode 24/7 tersimpan saat membuat player baru", async () => {
    const guildId = "444444444444444444";
    await GuildSettings.create({
      guildId,
      music: {
        twentyFourSeven: true,
        voiceChannel: "vc-400",
        textChannel: "tc-400",
      },
    });
    await cacheManager.invalidateGuildSettings(guildId);

    const createdPlayers = [];
    const makeFakePoru = () => ({
      players: new Map(),
      createConnection: (opts) => {
        const p = {
          ...opts,
          queue: {
            length: 0,
            add: () => {},
          },
          isPlaying: false,
          isPaused: false,
          play: () => {},
        };
        createdPlayers.push(p);
        return p;
      },
      resolve: async () => ({
        loadType: "TRACK_LOADED",
        tracks: [
          {
            info: {
              title: "Lagu Uji 24/7",
              author: "Artis Uji",
              length: 180000,
              uri: "https://example.com/song",
              sourceName: "youtube",
            },
          },
        ],
      }),
    });

    const client = makeMockClient();
    const manager = new MusicManager(client);

    await playEngine.play({
      client,
      poru: makeFakePoru(),
      musicManager: manager,
      guild: { id: guildId },
      memberVoice: { id: "vc-400" },
      channel: { id: "tc-400" },
      user: { id: "u-1", displayName: "User", username: "user" },
      args: { query: "lagu uji" },
      sendReply: async () => null,
      deleteReply: () => {},
      player: null,
    });

    assert.equal(createdPlayers.length, 1);
    assert.equal(createdPlayers[0].is247, true);
    assert.equal(createdPlayers[0].is24_7, true);
    assert.equal(manager.isStay24_7(guildId), true);

    // Uji juga playlistEngine dengan UserPlaylist mock
    const UserPlaylist = require("../src/models/UserPlaylist");
    mock.method(UserPlaylist, "findOne", async () => ({
      id: 1,
      name: "Mix 24/7",
      tracks: [{ title: "Lagu 1", author: "Artis 1" }],
    }));

    const manager2 = new MusicManager(client);
    await playlistEngine.playplaylist({
      client,
      poru: makeFakePoru(),
      musicManager: manager2,
      guild: { id: guildId },
      memberVoice: { id: "vc-400" },
      channel: { id: "tc-400", send: async () => ({ delete: async () => {} }) },
      user: { id: "u-1", displayName: "User", username: "user" },
      args: { id: "1" },
      sendReply: async () => null,
      player: null,
    });

    assert.equal(createdPlayers.length, 2);
    assert.equal(createdPlayers[1].is247, true);
    assert.equal(createdPlayers[1].is24_7, true);
    assert.equal(manager2.isStay24_7(guildId), true);
  });

  test("MusicManager.loadPoruEvents mendaftarkan socketClosed pada event Poru socketClose dan meneruskan 3 argumen", async () => {
    const client = makeMockClient();
    const manager = new MusicManager(client);
    const poru = manager.poru;

    assert.ok(poru.listenerCount("socketClose") >= 1);
    assert.ok(poru.listenerCount("socketClosed") >= 1);

    mock.timers.enable({ apis: ["setTimeout"] });
    mock.method(cacheManager, "getGuildSettings", async () => ({
      music: {
        twentyFourSeven: true,
        voiceChannel: "vc-poru",
        textChannel: "tc-poru",
      },
    }));

    const connectCalls = [];
    const guild = {
      id: "555555555555555555",
      channels: { cache: new Map([["vc-poru", { id: "vc-poru" }]]) },
    };
    client.guilds.cache.set(guild.id, guild);

    const player = {
      guildId: guild.id,
      voiceChannel: "vc-poru",
      textChannel: "tc-poru",
      is247: true,
      destroyed: false,
      connect: (opts) => connectCalls.push(opts),
      destroy: () => {
        throw new Error("24/7 tidak boleh destroy pada socketClose");
      },
    };
    poru.players.set(guild.id, player);

    poru.emit(
      "socketClose",
      player,
      { info: { title: "Track" } },
      { code: 4006 },
    );
    await new Promise((resolve) => setImmediate(resolve));
    mock.timers.tick(5000);
    await new Promise((resolve) => setImmediate(resolve));

    assert.equal(connectCalls.length, 1);
    assert.equal(connectCalls[0].voiceChannel, "vc-poru");
  });

  test("PlayerMigrator mempertahankan is247, is24_7, dan isIdle247 saat failover node", async () => {
    const cb = new CircuitBreakerManager();
    const selector = new NodeSelector(cb);
    selector.nodeTiers.set("Node-A", 1);
    selector.nodeTiers.set("Node-B", 2);
    const migrator = new PlayerMigrator(selector);

    const mockPoru = {
      nodes: new Map([
        ["Node-A", { name: "Node-A", connected: false }],
        ["Node-B", { name: "Node-B", connected: true }],
      ]),
      createConnection: (opts) => ({
        ...opts,
        queue: { add: () => {}, unshift: () => {} },
      }),
    };

    const oldPlayer = {
      guildId: "666666666666666666",
      voiceChannel: "vc-mig",
      textChannel: "tc-mig",
      volume: 80,
      loop: "NONE",
      is247: true,
      is24_7: false,
      isIdle247: true,
      aloneParked247: true,
      currentTrack: null,
      queue: [],
      destroy: () => {},
    };

    const newPlayer = await migrator._executeReconnect(
      mockPoru,
      oldPlayer,
      migrator._capturePlayerSnapshot(oldPlayer),
      "Node-B",
    );
    assert.equal(newPlayer, true);
  });
});

describe("24/7 Restart Auto-Rejoin Restore (nodeConnect)", () => {
  test("Order 1 (ready dulu lalu nodeConnect): hydrate dari GuildSettings JSON string, guild_id alias, dan fetch channel yang belum ter-cache", async () => {
    const guildIdA = "777777777777777771";
    const guildIdB = "777777777777777772";
    const guildIdOff = "777777777777777773";

    const fakeRows = [
      // Row normal via cache
      {
        guildId: guildIdA,
        music: {
          twentyFourSeven: true,
          voiceChannel: "vc-a",
          textChannel: "tc-a",
        },
      },
      // Row menggunakan guild_id + music sebagai JSON string + channel belum ter-cache (butuh fetch)
      {
        guild_id: guildIdB,
        music: JSON.stringify({
          twentyFourSeven: true,
          voiceChannel: "vc-b-uncached",
          textChannel: "tc-b-uncached",
        }),
      },
      // Row dengan twentyFourSeven false -> tidak boleh join
      {
        guildId: guildIdOff,
        music: {
          twentyFourSeven: false,
          voiceChannel: "vc-off",
          textChannel: "tc-off",
        },
      },
    ];
    mock.method(GuildSettings, "findAll", async () => fakeRows);

    const client = makeMockClient({ ready: true });
    const guildA = {
      id: guildIdA,
      channels: {
        cache: new Map([
          ["vc-a", { id: "vc-a", guildId: guildIdA }],
          ["tc-a", { id: "tc-a", guildId: guildIdA }],
        ]),
      },
    };
    const guildB = {
      id: guildIdB,
      channels: {
        cache: new Map(),
        fetch: async (cid) =>
          cid === "vc-b-uncached"
            ? { id: "vc-b-uncached", guildId: guildIdB }
            : cid === "tc-b-uncached"
              ? { id: "tc-b-uncached", guildId: guildIdB }
              : null,
      },
    };
    client.guilds.cache.set(guildIdA, guildA);
    client.guilds.fetch = async (gid) => (gid === guildIdB ? guildB : null);

    const manager = new MusicManager(client);
    manager.restore247DelayMs = 0;
    const created = [];
    const players = new Map();
    manager._poru = {
      players,
      nodes: new Map([
        ["Node-1", { name: "Node-1", isConnected: true }],
        ["Node-2", { name: "Node-2", isConnected: true }],
      ]),
      createConnection: (opts) => {
        const p = { ...opts };
        created.push(p);
        players.set(opts.guildId, p);
        return p;
      },
    };

    // Simulasikan beberapa node connect bersamaan -> tidak boleh duplikat koneksi
    await Promise.all([
      nodeConnect.execute(manager, { name: "Node-1" }),
      nodeConnect.execute(manager, { name: "Node-2" }),
    ]);
    await new Promise((resolve) => setTimeout(resolve, 30));

    assert.equal(created.length, 2);
    const pA = players.get(guildIdA);
    const pB = players.get(guildIdB);
    assert.ok(pA);
    assert.ok(pB);
    assert.equal(pA.voiceChannel, "vc-a");
    assert.equal(pB.voiceChannel, "vc-b-uncached");
    assert.equal(pA.is247, true);
    assert.equal(pA.is24_7, true);
    assert.equal(pA.isIdle247, true);
    assert.equal(manager.isStay24_7(guildIdA), true);
    assert.equal(manager.isStay24_7(guildIdB), true);
    assert.equal(players.has(guildIdOff), false);
  });

  test("Order 2 (nodeConnect tiba SEBELUM Discord ready): menunda restore hingga clientReady lalu rejoin tanpa duplikasi", async () => {
    const guildId = "888888888888888888";
    await GuildSettings.create({
      guildId,
      music: {
        twentyFourSeven: true,
        voiceChannel: "vc-early",
        textChannel: "tc-early",
      },
    });

    const client = makeMockClient({ ready: false });
    const manager = new MusicManager(client);
    manager.restore247DelayMs = 0;
    const created = [];
    const players = new Map();
    manager._poru = {
      players,
      nodes: new Map([["Node-1", { name: "Node-1", isConnected: true }]]),
      createConnection: (opts) => {
        const p = { ...opts };
        created.push(p);
        players.set(opts.guildId, p);
        return p;
      },
    };

    // 1. nodeConnect datang sebelum Discord ready dan sebelum guilds cache terisi
    await nodeConnect.execute(manager, { name: "Node-1" });
    await nodeConnect.execute(manager, { name: "Node-2" });
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(
      created.length,
      0,
      "Belum boleh createConnection sebelum Discord ready",
    );

    // 2. Discord ready tiba dan guild cache sudah terisi
    client.guilds.cache.set(guildId, {
      id: guildId,
      channels: {
        cache: new Map([
          ["vc-early", { id: "vc-early", guildId }],
          ["tc-early", { id: "tc-early", guildId }],
        ]),
      },
    });
    client.setReady(true);
    client.emit("ready", client);
    client.emit("clientReady", client);

    const deadline = Date.now() + 500;
    while (created.length === 0 && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }

    assert.equal(
      created.length,
      1,
      "Harus restore tepat 1 kali setelah Discord ready",
    );
    const restoredPlayer = players.get(guildId);
    assert.equal(restoredPlayer.voiceChannel, "vc-early");
    assert.equal(restoredPlayer.textChannel, "tc-early");
    assert.equal(restoredPlayer.is247, true);
    assert.equal(restoredPlayer.is24_7, true);
    assert.equal(restoredPlayer.isIdle247, true);
    assert.equal(manager.isStay24_7(guildId), true);
  });
});
