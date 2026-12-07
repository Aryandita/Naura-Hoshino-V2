"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const ui = require("../src/config/ui");
const { logger } = require("../src/managers/logger");
const {
  buildVoiceChannelStatus,
  updateVoiceChannelStatus,
} = require("../src/music/poru_events/trackStart");

describe("trackStart Voice Channel Status", () => {
  it("memakai emoji GIF animasi naura_chirping pada format status VC", () => {
    const status = buildVoiceChannelStatus({
      info: { title: "TULUS - Teh Hijau" },
    });
    assert.equal(
      status,
      "<a:naura_chirping:1576017376099569868> Mendengarkan: TULUS - Teh Hijau",
    );
    assert.match(status, /^<a:naura_chirping:\d+>/);
  });

  it("melakukan fallback aman saat emoji naura_chirping tidak tersedia dan judul kosong", () => {
    const origGetEmoji = ui.getEmoji;
    try {
      ui.getEmoji = (key) => {
        if (key === "naura_chirping") return null;
        if (key === "naura_happy") return "<a:naura_happy:1576016481328697415>";
        return null;
      };
      assert.equal(
        buildVoiceChannelStatus({ info: { title: "   " } }),
        "<a:naura_happy:1576016481328697415> Mendengarkan: Unknown Track",
      );

      ui.getEmoji = () => null;
      assert.equal(
        buildVoiceChannelStatus(null),
        "\ud83c\udfb5 Mendengarkan: Unknown Track",
      );
    } finally {
      ui.getEmoji = origGetEmoji;
    }
  });

  it("memotong status maksimal 500 karakter sesuai batas Discord API", () => {
    const longTitle = "A".repeat(600);
    const status = buildVoiceChannelStatus({ info: { title: longTitle } });
    assert.equal(status.length, 500);
    assert.ok(status.startsWith("<a:naura_chirping:1576017376099569868> "));
  });

  it("melewati pembaruan saat voiceChannel atau token tidak tersedia", async () => {
    const origFetch = global.fetch;
    let called = false;
    global.fetch = async () => {
      called = true;
      return { ok: true, status: 204 };
    };
    try {
      assert.equal(
        await updateVoiceChannelStatus(
          { client: { token: "secret-token" } },
          {},
          { info: { title: "Lagu" } },
        ),
        false,
      );
      assert.equal(
        await updateVoiceChannelStatus(
          { client: {} },
          { voiceChannel: "12345" },
          { info: { title: "Lagu" } },
        ),
        false,
      );
      assert.equal(called, false);
    } finally {
      global.fetch = origFetch;
    }
  });

  it("mengirim PUT /voice-status dan mengembalikan true saat respons ok", async () => {
    const origFetch = global.fetch;
    const calls = [];
    global.fetch = async (url, opts) => {
      calls.push({ url, opts });
      return { ok: true, status: 204 };
    };
    try {
      const ok = await updateVoiceChannelStatus(
        { client: { token: "dummy-bot-token" } },
        { voiceChannel: "1485663347134304357" },
        { info: { title: "TULUS - Teh Hijau" } },
      );
      assert.equal(ok, true);
      assert.equal(calls.length, 1);
      assert.equal(
        calls[0].url,
        "https://discord.com/api/v10/channels/1485663347134304357/voice-status",
      );
      assert.equal(calls[0].opts.method, "PUT");
      assert.equal(calls[0].opts.headers.Authorization, "Bot dummy-bot-token");
      assert.deepEqual(JSON.parse(calls[0].opts.body), {
        status:
          "<a:naura_chirping:1576017376099569868> Mendengarkan: TULUS - Teh Hijau",
      });
    } finally {
      global.fetch = origFetch;
    }
  });

  it("mencatat peringatan tanpa membocorkan token saat !res.ok atau fetch gagal", async () => {
    const origFetch = global.fetch;
    const origWarn = logger.warn;
    const warnings = [];
    const secretToken = "super-secret-bot-token-do-not-log";

    logger.warn = (...args) => {
      warnings.push(args.map((a) => String(a)).join(" "));
    };

    try {
      global.fetch = async () => ({
        ok: false,
        status: 403,
        text: async () => '{"message":"Missing Permissions","code":50013}',
      });
      const resFail = await updateVoiceChannelStatus(
        { client: { token: secretToken } },
        { voiceChannel: "1485663347134304357" },
        { info: { title: "Lagu Uji" } },
      );
      assert.equal(resFail, false);

      global.fetch = async () => {
        throw new Error("network timeout");
      };
      const netFail = await updateVoiceChannelStatus(
        { client: { token: secretToken } },
        { voiceChannel: "1485663347134304357" },
        { info: { title: "Lagu Uji" } },
      );
      assert.equal(netFail, false);

      assert.equal(warnings.length, 2);
      assert.match(warnings[0], /HTTP 403/);
      assert.match(warnings[1], /network timeout/);
      for (const msg of warnings) {
        assert.equal(msg.includes(secretToken), false);
      }
    } finally {
      global.fetch = origFetch;
      logger.warn = origWarn;
    }
  });
});
