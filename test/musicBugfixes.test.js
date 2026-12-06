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
});
