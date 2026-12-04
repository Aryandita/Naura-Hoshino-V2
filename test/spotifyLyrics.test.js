"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const LyricsManager = require("../src/music/LyricsManager");

describe("Spotify Live Lyrics Engine & Timeline Suite", () => {
  const manager = new LyricsManager({});

  it("renderProgressBar menghasilkan timeline visual yang proporsional", () => {
    // 0 detik dari 120 detik (0%)
    const bar0 = manager.renderProgressBar(0, 120000, 10);
    assert.ok(bar0.includes("0:00"), "Harus memuat durasi awal 0:00");
    assert.ok(bar0.includes("2:00"), "Harus memuat durasi akhir 2:00");
    assert.ok(bar0.includes("🟢"), "Harus memiliki penanda aktif");

    // 60 detik dari 120 detik (50%)
    const barHalf = manager.renderProgressBar(60000, 120000, 10);
    assert.ok(barHalf.includes("1:00"));
    assert.ok(barHalf.includes("2:00"));

    // Kasus durasi 0 atau tidak valid
    const barZero = manager.renderProgressBar(0, 0, 10);
    assert.strictEqual(barZero, "0:00 ━━━━🟢━━━━ 0:00");
  });

  it("parseLRC mengekstrak baris dan waktu milidetik secara presisi", () => {
    const rawLrc = [
      "[00:00.50] Hello world",
      "[00:15.25] Second verse is singing",
      "[01:02.100] Final chorus here",
      "Non timestamp line should be ignored",
    ].join("\n");

    const parsed = manager.parseLRC(rawLrc);
    assert.strictEqual(
      parsed.length,
      3,
      "Harus mengabaikan baris tanpa timestamp",
    );

    assert.strictEqual(parsed[0].text, "Hello world");
    assert.strictEqual(parsed[0].time, 500);

    assert.strictEqual(parsed[1].text, "Second verse is singing");
    assert.strictEqual(parsed[1].time, 15250);

    assert.strictEqual(parsed[2].text, "Final chorus here");
    assert.strictEqual(parsed[2].time, 62100);
  });

  it("formatDur mengonversi milidetik ke string mm:ss", () => {
    assert.strictEqual(manager.formatDur(0), "0:00");
    assert.strictEqual(manager.formatDur(65000), "1:05");
    assert.strictEqual(manager.formatDur(360000), "6:00");
  });

  it("renderLiveTimeline memakai custom progress bar & monospace timestamp tanpa Unicode 🟢", () => {
    const line = manager.renderLiveTimeline(90000, 180000, 10);
    assert.ok(
      line.startsWith("`1:30` "),
      "Harus diawali inline code timestamp",
    );
    assert.ok(
      line.endsWith(" `3:00`"),
      "Harus diakhiri inline code total durasi",
    );
    assert.ok(
      !line.includes("🟢"),
      "Tidak boleh mengandung Unicode lingkaran hijau",
    );
  });

  it("renderSyncedLyricsWindow memakai subtext -# untuk baris pasif, > ### untuk aktif, dan meng-escape markdown", () => {
    const timed = [
      { time: 1000, text: "#1 intro line" },
      { time: 5000, text: "- chorus starts *now*" },
      { time: 10000, text: "Next line ahead" },
    ];
    const body = manager.renderSyncedLyricsWindow(timed, 1);
    const rows = body.split("\n");
    assert.strictEqual(rows[0], "-# \\#1 intro line");
    assert.ok(rows[1].startsWith("> ### "));
    assert.ok(rows[1].includes("\\- chorus starts \\*now\\*"));
    assert.ok(!rows[1].includes("🟢"));
    assert.strictEqual(rows[2], "-# Next line ahead");
  });

  it("buildLiveLyricsPayload menaruh judul di Section thumbnail, tanpa garis ASCII wrap, dengan Separator native", () => {
    const mockClient = {
      user: {
        displayAvatarURL: () =>
          "https://cdn.discordapp.com/embed/avatars/0.png",
      },
    };
    const m = new LyricsManager(mockClient);
    const payload = m.buildLiveLyricsPayload({
      interaction: { client: mockClient },
      player: { isPlaying: true, isPaused: false, position: 65000 },
      track: {
        info: {
          title: "Diri (Official Lyric Video)",
          author: "TULUS",
          uri: "https://youtube.com/watch?v=abc",
          length: 244000,
          originalSource: "youtube",
        },
      },
      timedLyrics: [
        { time: 1000, text: "Katakan pada dirimu" },
        { time: 5000, text: "Bila lelah, menepilah" },
        { time: 10000, text: "Hayati alur napasmu" },
      ],
      activeIndex: 1,
      positionMs: 65000,
    });

    const container = payload.components[0];
    assert.strictEqual(container.type, 17);
    const sections = container.components.filter((c) => c.type === 9);
    assert.strictEqual(
      sections.length,
      1,
      "Header title + artist harus berada dalam Section thumbnail",
    );
    assert.ok(
      sections[0].components[0].content.includes("Diri (Official Lyric Video)"),
      "Judul lagu harus muncul di header Section",
    );
    const textBlocks = container.components
      .filter((c) => c.type === 10)
      .map((c) => c.content)
      .join("\n");
    assert.ok(
      !textBlocks.includes("━━━━━━"),
      "Tidak boleh memakai garis ASCII pemisah yang mudah ter-wrap",
    );
    assert.ok(
      !textBlocks.includes("🟢"),
      "Tidak boleh memakai Unicode lingkaran hijau",
    );
    const separators = container.components.filter((c) => c.type === 14);
    assert.ok(
      separators.length >= 3,
      "Harus memisahkan header, lirik, timeline, dan footer dengan Separator native",
    );
  });

  it("getInterpolatedPosition menginterpolasi waktu saat memutar dan diam saat dijeda", () => {
    const playingPlayer = {
      isPlaying: true,
      isPaused: false,
      position: 10000,
      timestamp: Date.now() - 1000,
    };
    const pos = manager.getInterpolatedPosition(playingPlayer);
    assert.ok(
      pos >= 11200 && pos <= 13000,
      `Interpolated position (${pos}) harus mencakup elapsed + lead buffer`,
    );

    const pausedPlayer = {
      isPlaying: false,
      isPaused: true,
      position: 10000,
      timestamp: Date.now() - 5000,
    };
    assert.strictEqual(manager.getInterpolatedPosition(pausedPlayer), 10000);
  });
});
