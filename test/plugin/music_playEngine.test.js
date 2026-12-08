"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { Sequelize } = require("sequelize");
const database = require("../../src/config/database");
database.sequelize = new Sequelize({
  dialect: "sqlite",
  storage: ":memory:",
  logging: false,
});
const GuildSettings = require("../../src/models/GuildSettings");
test.before(async () => {
  await GuildSettings.sync();
});
test.after(async () => {
  await database.sequelize.close();
});

test("playEngine - play validates empty query", async () => {
  const { play } = require("../../plugin/music/subcommands/playEngine");

  let sentPayload = null;
  const ctx = {
    client: {
      user: { displayAvatarURL: () => "https://example.com/avatar.png" },
    },
    poru: { players: new Map() },
    musicManager: {
      isDuplicateFilterEnabled: () => false,
      isRecentDuplicate: () => false,
    },
    guild: { id: "guild1" },
    memberVoice: { id: "vc1" },
    channel: { id: "ch1" },
    user: { displayName: "TestUser", username: "testuser" },
    args: { query: "" },
    sendReply: async (payload) => {
      sentPayload = payload;
      return null;
    },
    deleteReply: () => {},
    player: null,
  };

  await play(ctx);
  assert.ok(sentPayload, "Harus mengirim error payload untuk query kosong");
});

test("playEngine - play creates connection when no player exists", async () => {
  const { play } = require("../../plugin/music/subcommands/playEngine");

  let connectionCreated = false;
  const mockPlayer = {
    queue: { add: () => {}, length: 0 },
    isPlaying: false,
    isPaused: false,
    play: () => {},
    voiceChannel: "vc1",
  };

  const ctx = {
    client: {
      user: { displayAvatarURL: () => "https://example.com/avatar.png" },
    },
    poru: {
      players: new Map(),
      createConnection: () => {
        connectionCreated = true;
        return mockPlayer;
      },
      resolve: async () => ({
        tracks: [
          {
            info: {
              title: "Test",
              author: "Artist",
              length: 180000,
              uri: "https://example.com",
              sourceName: "youtube",
              image: null,
            },
          },
        ],
        loadType: "TRACK_LOADED",
      }),
    },
    musicManager: {
      isDuplicateFilterEnabled: () => false,
      isRecentDuplicate: () => false,
    },
    guild: { id: "guild1" },
    memberVoice: { id: "vc1" },
    channel: { id: "ch1" },
    user: { displayName: "TestUser", username: "testuser" },
    args: { query: "test song" },
    sendReply: async () => null,
    deleteReply: () => {},
    player: null,
  };

  await play(ctx);
  assert.ok(
    connectionCreated || ctx.player,
    "Harus membuat koneksi atau assign player",
  );
});

test("playEngine - radio creates connection if no player", async () => {
  const { radio } = require("../../plugin/music/subcommands/playEngine");

  let connectionCreated = false;
  const mockPlayer = {
    queue: { clear: () => {}, add: () => {} },
    isPlaying: false,
    isPaused: false,
    play: () => {},
    voiceChannel: "vc1",
    textChannel: "ch1",
    is247: false,
  };

  const ctx = {
    poru: {
      players: new Map(),
      createConnection: () => {
        connectionCreated = true;
        return mockPlayer;
      },
      resolve: async () => ({
        tracks: [{ info: { title: "Lofi Beat", originalSource: "youtube" } }],
      }),
    },
    guild: { id: "guild1" },
    memberVoice: { id: "vc1" },
    channel: { id: "ch1" },
    user: { displayName: "Test" },
    subcommand: "radio",
    sendReply: async () => null,
    player: null,
  };

  await radio(ctx);
  assert.ok(connectionCreated || ctx.player, "Radio harus membuat koneksi");
});

test("playEngine - mengirim panel Mencari Audio sebelum resolve selesai", async () => {
  const { play } = require("../../plugin/music/subcommands/playEngine");

  const timeline = [];
  let resolveGate;
  const mockPlayer = {
    queue: { add: () => {}, length: 0 },
    isPlaying: false,
    isPaused: false,
    play: () => {
      timeline.push("play_started");
    },
    voiceChannel: "vc1",
  };

  const ctx = {
    client: {
      user: { displayAvatarURL: () => "https://example.com/avatar.png" },
    },
    poru: {
      players: new Map(),
      createConnection: () => {
        timeline.push("create_connection");
        return mockPlayer;
      },
      resolve: () =>
        new Promise((resolve) => {
          timeline.push("resolve_called");
          resolveGate = resolve;
        }),
    },
    musicManager: {
      isDuplicateFilterEnabled: () => false,
      isRecentDuplicate: () => false,
    },
    guild: { id: "guild-early-reply" },
    memberVoice: { id: "vc1" },
    channel: { id: "ch1" },
    user: { displayName: "TestUser", username: "testuser" },
    args: { query: "lagu pelan" },
    sendReply: async (payload) => {
      const titleComp = payload?.components?.[0]?.components?.find((c) =>
        String(c.content || "").includes("Mencari Audio"),
      );
      if (titleComp) timeline.push("searching_reply_sent");
      return null;
    },
    deleteReply: () => {},
    player: null,
  };

  const playPromise = play(ctx);
  for (let i = 0; i < 50 && !resolveGate; i++) {
    await new Promise((r) => setTimeout(r, 20));
  }

  assert.deepEqual(timeline.slice(0, 2), [
    "searching_reply_sent",
    "resolve_called",
  ]);

  resolveGate({
    loadType: "TRACK_LOADED",
    tracks: [
      {
        info: {
          title: "Lagu Pelan",
          author: "Artis",
          length: 180000,
          uri: "https://example.com/slow",
          sourceName: "youtube",
        },
      },
    ],
  });
  await playPromise;
  assert.ok(timeline.includes("create_connection"));
  assert.ok(timeline.includes("play_started"));
});

test("playEngine - menolak cepat jika semua node Lavalink sedang offline tanpa memanggil createConnection", async () => {
  const { play } = require("../../plugin/music/subcommands/playEngine");

  let connectionCreated = false;
  let resolveCalled = false;
  const replies = [];

  const offlineNode = {
    name: "DownNode",
    isConnected: false,
    connected: false,
  };
  const ctx = {
    client: {
      user: { displayAvatarURL: () => "https://example.com/avatar.png" },
    },
    poru: {
      isActivated: true,
      nodes: new Map([["DownNode", offlineNode]]),
      players: new Map(),
      createConnection: () => {
        connectionCreated = true;
        return {};
      },
      resolve: async () => {
        resolveCalled = true;
        return { tracks: [] };
      },
    },
    musicManager: {
      isDuplicateFilterEnabled: () => false,
      isRecentDuplicate: () => false,
    },
    guild: { id: "guild-offline-node" },
    memberVoice: { id: "vc1" },
    channel: { id: "ch1" },
    user: { displayName: "Tester" },
    args: { query: "tulus diri" },
    sendReply: async (payload) => {
      replies.push(payload);
      return payload;
    },
    deleteReply: () => {},
    player: null,
  };

  await play(ctx);
  assert.equal(connectionCreated, false);
  assert.equal(resolveCalled, false);
  assert.equal(replies.length, 2);
  const errContent = JSON.stringify(replies[1]);
  assert.match(errContent, /Server Audio Sedang Menghubungkan Ulang/);
});

test("playEngine - pulih dengan pesan error jelas saat poru.resolve hang/timeout", async () => {
  const { play } = require("../../plugin/music/subcommands/playEngine");

  const replies = [];
  const ctx = {
    client: {
      user: { displayAvatarURL: () => "https://example.com/avatar.png" },
    },
    poru: {
      players: new Map(),
      createConnection: () => ({}),
      resolve: () => new Promise(() => {}),
    },
    musicManager: {
      isDuplicateFilterEnabled: () => false,
      isRecentDuplicate: () => false,
    },
    guild: { id: "guild-resolve-timeout" },
    memberVoice: { id: "vc1" },
    channel: { id: "ch1" },
    user: { displayName: "Tester" },
    args: { query: "lagu macet" },
    _timeouts: {
      db247Ms: 25,
      resolveMs: 30,
      fallbackResolveMs: 20,
      djIntroMs: 30,
    },
    sendReply: async (payload) => {
      replies.push(payload);
      return payload;
    },
    deleteReply: () => {},
    player: null,
  };

  await play(ctx);
  assert.ok(replies.length >= 2);
  const lastReplyJson = JSON.stringify(replies[replies.length - 1]);
  assert.match(lastReplyJson, /Server Audio Tidak Merespons/);
});

test("playEngine - tetap join VC dan memutar lagu jika AI DJ intro timeout", async () => {
  const { play } = require("../../plugin/music/subcommands/playEngine");
  const aiDjManager = require("../../src/managers/aiDjManager");
  const fishAudioService = require("../../src/services/fishAudioService");
  const aiDjTrackService = require("../../src/services/aiDjTrackService");

  const origDjEnabled = aiDjManager.isDjEnabled;
  const origFishConfigured = fishAudioService.isConfigured;
  const origPrepare = aiDjTrackService.prepareDjIntroTrack;

  let createdConn = false;
  let played = false;
  let deletedSearchingReply = false;

  try {
    aiDjManager.isDjEnabled = () => true;
    fishAudioService.isConfigured = () => true;
    aiDjTrackService.prepareDjIntroTrack = () => new Promise(() => {});

    const mockPlayer = {
      queue: { add: () => {}, length: 0 },
      isPlaying: false,
      isPaused: false,
      play: async () => {
        played = true;
      },
      voiceChannel: "vc1",
    };

    const ctx = {
      client: {
        user: { displayAvatarURL: () => "https://example.com/avatar.png" },
      },
      poru: {
        players: new Map(),
        createConnection: () => {
          createdConn = true;
          return mockPlayer;
        },
        resolve: async () => ({
          loadType: "TRACK_LOADED",
          tracks: [
            {
              info: {
                title: "Tanpa Intro",
                author: "Artist",
                length: 180000,
                uri: "https://example.com/track",
                sourceName: "youtube",
              },
            },
          ],
        }),
      },
      musicManager: {
        isDuplicateFilterEnabled: () => false,
        isRecentDuplicate: () => false,
      },
      guild: { id: "guild-dj-timeout" },
      memberVoice: { id: "vc1" },
      channel: { id: "ch1" },
      user: { id: "u1", displayName: "Tester" },
      args: { query: "lagu baru" },
      _timeouts: {
        djIntroMs: 30,
      },
      sendReply: async () => null,
      deleteReply: () => {
        deletedSearchingReply = true;
      },
      player: null,
    };

    await play(ctx);
    assert.equal(createdConn, true);
    assert.equal(played, true);
    assert.equal(deletedSearchingReply, true);
  } finally {
    aiDjManager.isDjEnabled = origDjEnabled;
    fishAudioService.isConfigured = origFishConfigured;
    aiDjTrackService.prepareDjIntroTrack = origPrepare;
  }
});

test("playEngine - mengganti stale destroyed player dan reconnect player yang terputus", async () => {
  const { play } = require("../../plugin/music/subcommands/playEngine");

  // Skenario 1: player.destroyed === true harus diganti lewat createConnection
  let replacedConnection = false;
  const freshPlayer = {
    queue: { add: () => {}, length: 0 },
    isPlaying: false,
    isPaused: false,
    play: async () => {},
    voiceChannel: "vc1",
  };
  const playersMap = new Map([
    ["g-stale", { destroyed: true, isPlaying: false, isPaused: false }],
  ]);

  await play({
    client: {
      user: { displayAvatarURL: () => "https://example.com/avatar.png" },
    },
    poru: {
      players: playersMap,
      createConnection: () => {
        replacedConnection = true;
        return freshPlayer;
      },
      resolve: async () => ({
        loadType: "TRACK_LOADED",
        tracks: [
          {
            info: {
              title: "Fresh",
              author: "Artist",
              length: 120000,
              sourceName: "youtube",
            },
          },
        ],
      }),
    },
    musicManager: {
      isDuplicateFilterEnabled: () => false,
      isRecentDuplicate: () => false,
    },
    guild: { id: "g-stale" },
    memberVoice: { id: "vc1" },
    channel: { id: "ch1" },
    user: { displayName: "Tester" },
    args: { query: "fresh song" },
    sendReply: async () => null,
    deleteReply: () => {},
    player: playersMap.get("g-stale"),
  });

  assert.equal(replacedConnection, true);

  // Skenario 2: player ada tetapi isConnected === false harus memanggil player.connect
  let reconnectedWith = null;
  const disconnectedPlayer = {
    destroyed: false,
    isConnected: false,
    isPlaying: false,
    isPaused: false,
    voiceChannel: "vc-old",
    textChannel: "ch-old",
    queue: { add: () => {}, length: 0 },
    connect: (opts) => {
      reconnectedWith = opts;
    },
    play: async () => {},
  };

  await play({
    client: {
      user: { displayAvatarURL: () => "https://example.com/avatar.png" },
    },
    poru: {
      players: new Map([["g-reconn", disconnectedPlayer]]),
      createConnection: () => {
        throw new Error("should not call createConnection");
      },
      resolve: async () => ({
        loadType: "TRACK_LOADED",
        tracks: [
          {
            info: {
              title: "Reconnect Track",
              author: "Artist",
              length: 120000,
              sourceName: "youtube",
            },
          },
        ],
      }),
    },
    musicManager: {
      isDuplicateFilterEnabled: () => false,
      isRecentDuplicate: () => false,
    },
    guild: { id: "g-reconn", members: { me: { voice: { channelId: null } } } },
    memberVoice: { id: "vc-new" },
    channel: { id: "ch-new" },
    user: { displayName: "Tester" },
    args: { query: "reconnect song" },
    sendReply: async () => null,
    deleteReply: () => {},
    player: disconnectedPlayer,
  });

  assert.ok(reconnectedWith, "Harus memanggil player.connect()");
  assert.equal(reconnectedWith.voiceChannel, "vc-new");
});

test("playEngine - mengirim error reply saat player.play() gagal (tidak langsung deleteReply)", async () => {
  const { play } = require("../../plugin/music/subcommands/playEngine");

  let deleted = false;
  const replies = [];
  const failingPlayer = {
    queue: { add: () => {}, length: 0 },
    isPlaying: false,
    isPaused: false,
    play: async () => {
      throw new Error("Player REST failed");
    },
    voiceChannel: "vc1",
  };

  await play({
    client: {
      user: { displayAvatarURL: () => "https://example.com/avatar.png" },
    },
    poru: {
      players: new Map(),
      createConnection: () => failingPlayer,
      resolve: async () => ({
        loadType: "TRACK_LOADED",
        tracks: [
          {
            info: {
              title: "Fail Play",
              author: "Artist",
              length: 120000,
              sourceName: "youtube",
            },
          },
        ],
      }),
    },
    musicManager: {
      isDuplicateFilterEnabled: () => false,
      isRecentDuplicate: () => false,
    },
    guild: { id: "g-play-err" },
    memberVoice: { id: "vc1" },
    channel: { id: "ch1" },
    user: { displayName: "Tester" },
    args: { query: "fail play" },
    sendReply: async (payload) => {
      replies.push(payload);
      return payload;
    },
    deleteReply: () => {
      deleted = true;
    },
    player: null,
  });

  assert.equal(
    deleted,
    false,
    "deleteReply tidak boleh dipanggil saat play gagal",
  );
  assert.ok(replies.length >= 2);
  assert.match(
    JSON.stringify(replies[replies.length - 1]),
    /Gagal Memutar Audio/,
  );
});
