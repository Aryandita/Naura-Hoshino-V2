"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const VoiceManager = require("../src/managers/voiceManager");
const musicButtons = require("../src/music/musicButtons");
const playbackControls = require("../plugin/music/subcommands/playbackControls");
const aiDjTrackService = require("../src/services/aiDjTrackService");
const { play } = require("../plugin/music/subcommands/playEngine");

function extractContainerText(payload) {
  if (!payload || !Array.isArray(payload.components)) return "";
  const root = payload.components[0]?.components || [];
  return root
    .map((c) => {
      if (c.content) return c.content;
      if (Array.isArray(c.components)) {
        return c.components.map((sub) => sub.content || "").join(" ");
      }
      return "";
    })
    .join("\n");
}

describe("Music Bugfixes: Intro Cutoff, Async Pause & Volume Sync", () => {
  it("VoiceManager.computeIntroTimeoutMs memberi waktu cukup untuk naskah TTS panjang (tidak terpotong 6s)", () => {
    const longScript =
      "Halo halo semuanya! Lagu spesial berikutnya mengudara spesial untukmu di voice channel hari ini, selamat menikmati!";
    const timeoutMs = VoiceManager.computeIntroTimeoutMs({
      script: longScript,
      audioBuffer: Buffer.from("mock"),
    });
    assert.ok(
      timeoutMs >= 20000,
      `Timeout intro (${timeoutMs}ms) harus >= 20000ms agar ucapan Naura tidak terpotong`,
    );
    assert.ok(timeoutMs <= 45000, "Timeout intro tetap punya batas atas aman");
  });

  it("playEngine menunggu VoiceManager.playIntroClip selesai dengan timeout penuh sebelum memutar lagu", async () => {
    const origPrepare = aiDjTrackService.prepareDjIntroTrack;
    const origPlayIntro = VoiceManager.playIntroClip;
    const aiDjManager = require("../src/managers/aiDjManager");
    const fishAudioService = require("../src/services/fishAudioService");
    const origDjEnabled = aiDjManager.isDjEnabled;
    const origFishConfigured = fishAudioService.isConfigured;

    const order = [];
    let passedTimeoutMs = 0;

    try {
      aiDjManager.isDjEnabled = () => true;
      fishAudioService.isConfigured = () => true;

      aiDjTrackService.prepareDjIntroTrack = async () => ({
        audioBuffer: Buffer.from("fake-mp3-data"),
        localFilePath: null,
        ttsTrack: null,
        script:
          "Selamat malam semuanya! Naura memutarkan lagu spesial untuk menemani waktu santai kalian di voice channel.",
        classification: { genre: "pop_default" },
      });

      VoiceManager.playIntroClip = async ({ timeoutMs }) => {
        passedTimeoutMs = timeoutMs;
        order.push("intro_started");
        await new Promise((r) => setTimeout(r, 20));
        order.push("intro_finished");
        return { success: true, durationMs: 20 };
      };

      const queuedTitles = [];
      const mockPlayer = {
        queue: {
          length: 0,
          add: (t) => queuedTitles.push(t.info.title),
        },
        isPlaying: false,
        isPaused: false,
        play: () => order.push("song_play"),
        voiceChannel: "vc-intro",
      };

      const ctx = {
        client: {
          user: { displayAvatarURL: () => "https://example.com/a.png" },
        },
        poru: {
          players: new Map(),
          createConnection: () => mockPlayer,
          resolve: async () => ({
            loadType: "TRACK_LOADED",
            tracks: [
              {
                info: {
                  title: "Diri",
                  author: "TULUS",
                  length: 244000,
                  uri: "https://youtube.com/watch?v=test",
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
        guild: { id: "g-intro-1", channels: { cache: new Map() } },
        memberVoice: { id: "vc-intro", guild: { id: "g-intro-1" } },
        channel: { id: "tc-intro" },
        user: { id: "u-intro", displayName: "Tester" },
        args: { query: "Tulus Diri" },
        sendReply: async () => null,
        deleteReply: () => {},
        player: null,
      };

      await play(ctx);

      assert.ok(
        passedTimeoutMs >= 20000,
        `playEngine tidak boleh lagi mengirim timeout 6000ms (dapat ${passedTimeoutMs}ms)`,
      );
      assert.deepEqual(order, ["intro_started", "intro_finished", "song_play"]);
      assert.deepEqual(queuedTitles, ["Diri"]);
    } finally {
      aiDjTrackService.prepareDjIntroTrack = origPrepare;
      VoiceManager.playIntroClip = origPlayIntro;
      aiDjManager.isDjEnabled = origDjEnabled;
      fishAudioService.isConfigured = origFishConfigured;
    }
  });

  it("musicButtons menunggu async player.pause() agar pesan jeda/lanjut akurat (tidak terbalik)", async () => {
    const cacheManager = require("../src/managers/cacheManager");
    const origGetSettings = cacheManager.getGuildSettings;
    cacheManager.getGuildSettings = async () => null;

    try {
      const asyncPoruPlayer = {
        guildId: "g-btn-pause",
        voiceChannel: "vc-1",
        isPlaying: true,
        isPaused: false,
        volume: 80,
        currentTrack: { info: { requester: { id: "u-1" } } },
        async pause(toggle) {
          // Simulasi latensi REST Poru v5: state baru berubah setelah await
          await new Promise((r) => setTimeout(r, 15));
          this.isPaused = Boolean(toggle);
          this.isPlaying = !toggle;
          return this;
        },
      };

      const replies = [];
      let panelUpdates = 0;

      const mockClient = {
        musicManager: {
          poru: { players: new Map([["g-btn-pause", asyncPoruPlayer]]) },
          updatePanelEmbed: async () => {
            panelUpdates++;
          },
        },
      };

      const makeInteraction = () => ({
        guildId: "g-btn-pause",
        customId: "music_pause",
        user: { id: "u-1" },
        member: {
          voice: { channel: { id: "vc-1" } },
          permissions: { has: () => true },
          roles: { cache: [] },
        },
        isStringSelectMenu: () => false,
        deferReply: async () => {},
        editReply: async (payload) => {
          replies.push(extractContainerText(payload));
          return payload;
        },
      });

      // Klik 1: sedang bermain -> wajib menghasilkan "DIJEDA"
      await musicButtons(makeInteraction(), mockClient);
      assert.equal(asyncPoruPlayer.isPaused, true);
      assert.match(replies[0], /\*\*DIJEDA\*\*/);
      assert.doesNotMatch(replies[0], /\*\*DILANJUTKAN\*\*/);

      // Klik 2: sedang dijeda -> wajib menghasilkan "DILANJUTKAN"
      await musicButtons(makeInteraction(), mockClient);
      assert.equal(asyncPoruPlayer.isPaused, false);
      assert.match(replies[1], /\*\*DILANJUTKAN\*\*/);
      assert.equal(panelUpdates, 2);
    } finally {
      cacheManager.getGuildSettings = origGetSettings;
    }
  });

  it("musicButtons menunggu async player.setVolume() dan memperbarui baseVolume tanpa nilai mundur", async () => {
    const cacheManager = require("../src/managers/cacheManager");
    const origGetSettings = cacheManager.getGuildSettings;
    cacheManager.getGuildSettings = async () => null;

    try {
      const duckToken = Symbol("active_duck");
      const asyncPoruPlayer = {
        guildId: "g-btn-vol",
        voiceChannel: "vc-1",
        isPlaying: true,
        isPaused: false,
        volume: 80,
        baseVolume: 80,
        _duckRestoreToken: duckToken,
        currentTrack: { info: { requester: { id: "u-1" } } },
        async setVolume(val) {
          await new Promise((r) => setTimeout(r, 15));
          this.volume = val;
          return this;
        },
      };

      const replies = [];
      const mockClient = {
        musicManager: {
          poru: { players: new Map([["g-btn-vol", asyncPoruPlayer]]) },
          updatePanelEmbed: async () => {},
        },
      };

      const makeVolInteraction = (customId) => ({
        guildId: "g-btn-vol",
        customId,
        user: { id: "u-1" },
        member: {
          voice: { channel: { id: "vc-1" } },
          permissions: { has: () => true },
          roles: { cache: [] },
        },
        isStringSelectMenu: () => false,
        deferReply: async () => {},
        editReply: async (payload) => {
          replies.push(extractContainerText(payload));
          return payload;
        },
      });

      // Naikkan 80 -> 90
      await musicButtons(makeVolInteraction("music_volup"), mockClient);
      assert.equal(asyncPoruPlayer.volume, 90);
      assert.equal(asyncPoruPlayer.baseVolume, 90);
      assert.equal(asyncPoruPlayer._duckRestoreToken, null);
      assert.match(replies[0], /Volume dinaikkan ke \*\*90%\*\*/);

      // Turunkan 90 -> 80
      await musicButtons(makeVolInteraction("music_voldown"), mockClient);
      assert.equal(asyncPoruPlayer.volume, 80);
      assert.equal(asyncPoruPlayer.baseVolume, 80);
      assert.match(replies[1], /Volume diturunkan ke \*\*80%\*\*/);
    } finally {
      cacheManager.getGuildSettings = origGetSettings;
    }
  });

  it("playbackControls.volume mendukung rentang 1-150% dan meng-await setVolume serta panel update", async () => {
    let panelUpdated = false;
    const mockPlayer = {
      volume: 65,
      baseVolume: 65,
      async setVolume(v) {
        await new Promise((r) => setTimeout(r, 10));
        this.volume = v;
        return this;
      },
    };
    let replyText = "";
    await playbackControls.volume({
      player: mockPlayer,
      args: { persen: 120 },
      client: {
        musicManager: {
          updatePanelEmbed: async () => {
            panelUpdated = true;
          },
        },
      },
      sendReply: async (payload) => {
        replyText = extractContainerText(payload);
        return payload;
      },
    });

    assert.equal(mockPlayer.volume, 120);
    assert.equal(mockPlayer.baseVolume, 120);
    assert.equal(panelUpdated, true);
    assert.match(replyText, /\*\*120%\*\*/);
  });

  it("music.execute menghapus embeds:[] dari payload Components V2 dan memakai fallback saat editReply gagal 50035", async () => {
    const musicCmd = require("../plugin/music/music");
    const editCalls = [];

    const mockInteraction = {
      deferred: false,
      replied: false,
      user: { id: "u-50035", username: "tester" },
      member: { voice: { channel: { id: "vc-50035" } } },
      guild: { id: "g-50035", members: { me: { voice: { channelId: null } } } },
      channel: { id: "tc-50035" },
      client: {
        musicManager: {
          poru: { players: new Map() },
        },
      },
      options: {
        getSubcommand: () => "play",
        getString: (name) => (name === "query" ? "" : null),
        getBoolean: () => null,
        getInteger: () => null,
        getUser: () => null,
      },
      deferReply: async () => {
        mockInteraction.deferred = true;
      },
      editReply: async (payload) => {
        editCalls.push(payload);
        if (editCalls.length === 1) {
          const err = new Error("Invalid Form Body");
          err.code = 50035;
          throw err;
        }
        return payload;
      },
      deleteReply: async () => {},
    };

    await musicCmd.execute(mockInteraction);

    assert.equal(
      editCalls.length,
      2,
      "Harus mencoba fallback editReply setelah error 50035",
    );
    assert.equal(
      Object.prototype.hasOwnProperty.call(editCalls[0], "embeds"),
      false,
      "Payload Components V2 tidak boleh mengirim embeds: []",
    );
    assert.match(JSON.stringify(editCalls[1]), /Query Kosong/);
  });

  it("playbackControls.resume berhasil melanjutkan player yang sedang dijeda (isPaused=true, isPlaying=false)", async () => {
    let pauseArg = null;
    let panelUpdated = false;
    let sentPayload = null;
    let sentEphemeral = null;

    const pausedPlayer = {
      guildId: "g-resume-ok",
      voiceChannel: "vc-resume",
      isPaused: true,
      isPlaying: false,
      currentTrack: { info: { title: "Lagu Santai" } },
      queue: [],
      async pause(flag) {
        pauseArg = flag;
      },
    };

    await playbackControls.resume({
      player: pausedPlayer,
      client: {
        musicManager: {
          updatePanelEmbed: async () => {
            panelUpdated = true;
          },
        },
      },
      sendReply: async (payload, ephemeral) => {
        sentPayload = payload;
        sentEphemeral = ephemeral;
        return payload;
      },
    });

    assert.equal(pauseArg, false);
    assert.equal(pausedPlayer.isPaused, false);
    assert.equal(pausedPlayer.isPlaying, true);
    assert.equal(panelUpdated, true);
    assert.equal(sentEphemeral, true);
    assert.match(extractContainerText(sentPayload), /Transmisi Dilanjutkan/);
  });

  it("playbackControls.resume memvalidasi player tidak ada, tidak dijeda, dan pause pada player sudah dijeda", async () => {
    const replies = [];
    const sendReply = async (payload, ephemeral) => {
      replies.push({ text: extractContainerText(payload), ephemeral });
      return payload;
    };

    // 1. Player null -> Tidak Ada Musik
    await playbackControls.resume({ player: null, sendReply });
    assert.match(replies[0].text, /Tidak Ada Musik/);
    assert.equal(replies[0].ephemeral, true);

    // 2. Player idle tanpa lagu/sesi -> Tidak Ada Musik
    await playbackControls.resume({
      player: {
        isPlaying: false,
        isPaused: false,
        currentTrack: null,
        queue: [],
      },
      sendReply,
    });
    assert.match(replies[1].text, /Tidak Ada Musik/);

    // 3. Player sedang bermain dan tidak dijeda -> Tidak Dijeda
    await playbackControls.resume({
      player: {
        isPlaying: true,
        isPaused: false,
        currentTrack: { info: { title: "Playing" } },
        queue: [],
      },
      sendReply,
    });
    assert.match(replies[2].text, /Tidak Dijeda/);

    // 4. Pause pada player yang sudah dijeda -> Sudah Dijeda
    await playbackControls.pause({
      player: {
        isPlaying: false,
        isPaused: true,
        currentTrack: { info: { title: "Paused" } },
      },
      sendReply,
    });
    assert.match(replies[3].text, /Sudah Dijeda/);
  });

  it("playbackControls.nowplaying menyertakan attachment nowplaying.png langsung di buildContainerV2 (MediaGallery tidak hilang)", async (t) => {
    const cacheManager = require("../src/managers/cacheManager");
    const canvasWorkerPool = require("../src/canvas/canvasWorkerPool");

    t.mock.method(cacheManager, "getUserProfile", async () => ({
      activeBanners: null,
    }));
    t.mock.method(canvasWorkerPool, "execute", async () =>
      Buffer.from("fake-png-buffer"),
    );

    let sentPayload = null;
    await playbackControls.nowplaying({
      user: { id: "u-np-1" },
      player: {
        position: 30000,
        currentTrack: {
          info: {
            title: "Starlight",
            author: "Naura",
            length: 180000,
            uri: "https://example.com/starlight",
            sourceName: "youtube",
          },
        },
      },
      sendReply: async (payload) => {
        sentPayload = payload;
        return payload;
      },
    });

    assert.ok(sentPayload);
    assert.ok(
      Array.isArray(sentPayload.files) &&
        sentPayload.files.some((f) => f?.name === "nowplaying.png"),
      "Payload wajib memiliki attachment nowplaying.png",
    );
    const rootComponents = sentPayload.components?.[0]?.components || [];
    const gallery = rootComponents.find((c) => c?.type === 12);
    assert.ok(
      gallery &&
        Array.isArray(gallery.items) &&
        gallery.items.some(
          (item) => item?.media?.url === "attachment://nowplaying.png",
        ),
      "Container V2 wajib mempertahankan komponen MediaGallery attachment://nowplaying.png",
    );
  });

  it("trackError menangani error non-source saat player.node.penalties getter-only tanpa TypeError dan menambah _extraPenalties +500", async (t) => {
    const trackError = require("../src/music/poru_events/trackError");
    const {
      lavalinkClusterManager,
    } = require("../src/managers/lavalinkClusterManager");

    const recordedFailures = [];
    t.mock.method(
      lavalinkClusterManager,
      "recordFailure",
      (nodeName, reason) => {
        recordedFailures.push({ nodeName, reason });
      },
    );

    const node = { name: "GetterOnlyPenaltiesNode", isConnected: true };
    Object.defineProperty(node, "penalties", {
      get() {
        return 5;
      },
    });

    const player = {
      node,
      textChannel: null,
      destroyed: false,
      queue: [],
    };

    const track = {
      info: { title: "SoundCloud Stream Test", author: "Tester" },
    };
    const error = {
      exception: {
        message: "SoundCloud track has no playable stream format.",
      },
    };
    const manager = {
      client: { user: { id: "bot-test" }, channels: { cache: new Map() } },
    };

    await trackError.execute(manager, player, track, error);

    assert.equal(node.penalties, 5);
    assert.equal(node._extraPenalties, 500);
    assert.equal(recordedFailures.length, 1);
    assert.equal(recordedFailures[0].nodeName, "GetterOnlyPenaltiesNode");

    await trackError.execute(manager, player, track, error);
    assert.equal(node._extraPenalties, 1000);
  });

  it("MusicManager.loadPoruEvents menangkap rejected promise handler async dan _enhancePoruClusterRouting memperhitungkan _extraPenalties", async (t) => {
    const EventEmitter = require("node:events");
    const { MusicManager } = require("../src/managers/musicManager");
    const trackErrorEvent = require("../src/music/poru_events/trackError");
    const { logger } = require("../src/managers/logger");

    t.mock.method(trackErrorEvent, "execute", async () => {
      throw new Error("Simulated async poru event rejection");
    });

    const errorLogs = [];
    t.mock.method(logger, "error", (...args) => {
      errorLogs.push(args);
    });

    const unhandledRejections = [];
    const onUnhandledRejection = (reason) => {
      unhandledRejections.push(reason);
    };
    process.on("unhandledRejection", onUnhandledRejection);

    try {
      const manager = new MusicManager({});
      const penalizedNode = {
        name: "PenalizedSortNode",
        isConnected: true,
        _extraPenalties: 500,
      };
      Object.defineProperty(penalizedNode, "penalties", {
        get() {
          return 5;
        },
      });

      const healthyNode = {
        name: "HealthySortNode",
        isConnected: true,
        penalties: 10,
        _extraPenalties: 0,
      };

      const resolveOrder = [];
      const fakePoru = new EventEmitter();
      fakePoru.isActivated = true;
      fakePoru.options = { defaultPlatform: "scsearch" };
      fakePoru.nodes = new Map([
        ["PenalizedSortNode", penalizedNode],
        ["HealthySortNode", healthyNode],
      ]);
      fakePoru.resolve = async (_opts, candidateNode) => {
        resolveOrder.push(candidateNode?.name);
        return {
          loadType: "search",
          tracks: [{ info: { title: "Sorted Song", author: "Naura" } }],
        };
      };
      fakePoru.createConnection = () => ({});

      manager._poru = fakePoru;
      manager._eventsLoaded = false;
      manager._enhancePoruClusterRouting(fakePoru);
      manager.loadPoruEvents();

      fakePoru.emit("trackError", {}, {}, new Error("boom"));
      await new Promise((r) => setImmediate(r));
      await new Promise((r) => setTimeout(r, 15));

      assert.equal(
        unhandledRejections.length,
        0,
        "Async rejection di event Poru tidak boleh menjadi unhandledRejection",
      );
      assert.ok(
        errorLogs.some((args) =>
          String(args[0]).includes("[Poru Event Error] trackError:"),
        ),
        "Error dari async handler wajib ditangkap dan dicatat ke logger.error",
      );

      const leastUsed = fakePoru.leastUsedNodes;
      assert.equal(leastUsed[0].name, "HealthySortNode");
      assert.equal(leastUsed[1].name, "PenalizedSortNode");

      await fakePoru.resolve({
        query: "scsearch:test",
        requester: { id: "u-sort" },
      });
      assert.equal(resolveOrder[0], "HealthySortNode");
    } finally {
      process.off("unhandledRejection", onUnhandledRejection);
    }
  });
});
