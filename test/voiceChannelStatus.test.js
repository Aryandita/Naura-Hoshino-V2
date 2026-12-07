"use strict";

const { describe, it, beforeEach } = require("node:test");
const assert = require("node:assert/strict");

const { logger } = require("../src/managers/logger");
const {
  VOICE_STATUS_STATES,
  buildVoiceStatusText,
  setVoiceChannelStatus,
  clearVoiceChannelStatus,
  resetVoiceStatusCache,
} = require("../src/music/voiceChannelStatus");
const trackStart = require("../src/music/poru_events/trackStart");

describe("voiceChannelStatus dynamic animated states", () => {
  beforeEach(() => {
    resetVoiceStatusCache();
  });

  it("memformat setiap state dengan emoji GIF animasi Naura yang berbeda", () => {
    assert.equal(
      buildVoiceStatusText("playing", "TULUS - Teh Hijau"),
      "<a:naura_chirping:1576017376099569868> Mendengarkan: TULUS - Teh Hijau",
    );
    assert.equal(
      buildVoiceStatusText("paused", "TULUS - Teh Hijau"),
      "<a:naura_thinking:1576016486755995788> Dijeda: TULUS - Teh Hijau",
    );
    assert.equal(
      buildVoiceStatusText("paused"),
      "<a:naura_thinking:1576016486755995788> Musik sedang dijeda",
    );
    assert.equal(
      buildVoiceStatusText("speaking", "AI DJ Naura sedang menyapa..."),
      "<a:naura_cheers:1576017381514289355> AI DJ Naura sedang menyapa...",
    );
    assert.equal(
      buildVoiceStatusText("listening"),
      "<a:naura_happy:1576016481328697415> Mengobrol di VC bersama Naura",
    );
    assert.equal(
      buildVoiceStatusText("idle"),
      "<a:naura_sleepy:1576017273922134259> Santai di VC, menunggu lagu berikutnya...",
    );
    assert.equal(
      buildVoiceStatusText("standby247"),
      "<a:naura_sleepy:1576017273922134259> Standby 24/7 di VC",
    );
    assert.equal(
      buildVoiceStatusText("goodbye"),
      "<a:naura_blow_kiss:1576017387768254595> Naura pamit dari VC ya~",
    );
    assert.equal(buildVoiceStatusText("clear"), "");
    assert.ok(Object.keys(VOICE_STATUS_STATES).length >= 7);
  });

  it("membatasi panjang teks status maksimal 500 karakter sesuai Discord API", () => {
    const longText = buildVoiceStatusText("playing", "X".repeat(600));
    assert.equal(longText.length, 500);
    assert.ok(longText.startsWith("<a:naura_chirping:1576017376099569868> "));
  });

  it("melakukan deduplikasi status per channel dan membersihkan cache saat clear", async () => {
    const origFetch = global.fetch;
    const bodies = [];
    global.fetch = async (url, opts) => {
      bodies.push(JSON.parse(opts.body).status);
      return { ok: true, status: 204 };
    };
    try {
      const ok1 = await setVoiceChannelStatus({
        client: { token: "token-1" },
        channelId: "vc-100",
        state: "speaking",
        detail: "Naura sedang berbicara...",
      });
      const okDup = await setVoiceChannelStatus({
        client: { token: "token-1" },
        channelId: "vc-100",
        state: "speaking",
        detail: "Naura sedang berbicara...",
      });
      const okNew = await setVoiceChannelStatus({
        client: { token: "token-1" },
        channelId: "vc-100",
        state: "idle",
      });
      const okClear = await clearVoiceChannelStatus(
        { token: "token-1" },
        "vc-100",
      );

      assert.equal(ok1, true);
      assert.equal(okDup, true);
      assert.equal(okNew, true);
      assert.equal(okClear, true);
      assert.deepEqual(bodies, [
        "<a:naura_cheers:1576017381514289355> Naura sedang berbicara...",
        "<a:naura_sleepy:1576017273922134259> Santai di VC, menunggu lagu berikutnya...",
        "",
      ]);
    } finally {
      global.fetch = origFetch;
    }
  });

  it("tidak membocorkan token saat Discord mengembalikan HTTP error", async () => {
    const origFetch = global.fetch;
    const origWarn = logger.warn;
    const warnings = [];
    const secret = "top-secret-token-never-log";
    logger.warn = (...args) => warnings.push(args.join(" "));
    global.fetch = async () => ({
      ok: false,
      status: 429,
      text: async () => '{"message":"You are being rate limited"}',
    });
    try {
      const ok = await setVoiceChannelStatus({
        token: secret,
        channelId: "vc-429",
        state: "listening",
      });
      assert.equal(ok, false);
      assert.equal(warnings.length, 1);
      assert.match(warnings[0], /HTTP 429 \(listening\)/);
      assert.equal(warnings[0].includes(secret), false);
    } finally {
      global.fetch = origFetch;
      logger.warn = origWarn;
    }
  });

  it("trackStart mengenali track TTS (isTTS, isStandbyTTS, isGoodbyeTTS)", () => {
    assert.equal(
      trackStart.buildVoiceChannelStatus({
        isTTS: true,
        info: { title: "TTS" },
      }),
      "<a:naura_cheers:1576017381514289355> Naura sedang berbicara...",
    );
    assert.equal(
      trackStart.buildVoiceChannelStatus({
        isTTS: true,
        isStandbyTTS: true,
        info: { title: "Standby" },
      }),
      "<a:naura_cheers:1576017381514289355> Naura DJ: Standby di VC",
    );
    assert.equal(
      trackStart.buildVoiceChannelStatus({
        isTTS: true,
        isGoodbyeTTS: true,
        info: { title: "Pamit" },
      }),
      "<a:naura_blow_kiss:1576017387768254595> Naura pamit dari VC ya~",
    );
  });
});
