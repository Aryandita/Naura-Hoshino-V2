"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const {
  maskToken,
  readRetryAfterMs,
  syncLatestCode,
  scheduleDiscordRateLimitRecovery,
  cancelDiscordRateLimitRecovery,
} = require("../src/services/discordRateLimitRecovery");

const silentLogger = {
  info() {},
  warn() {},
  success() {},
};

describe("Discord rate limit recovery", () => {
  it("membaca retry-after dari Headers, rawError, RateLimitError, maupun objek biasa", () => {
    const viaHeaders = {
      status: 429,
      headers: {
        get: (key) => (key.toLowerCase() === "retry-after" ? "65169" : null),
      },
    };
    const viaPlain = { status: 429, headers: { "retry-after": "120" } };
    const viaRawError = { status: 429, rawError: { retry_after: 45 } };
    const viaTimeToReset = { name: "RateLimitError", timeToReset: 15000 };
    const viaRetryAfterMs = { status: 429, retryAfter: 9000 };
    assert.equal(readRetryAfterMs(viaHeaders), 65169000);
    assert.equal(readRetryAfterMs(viaPlain), 120000);
    assert.equal(readRetryAfterMs(viaRawError), 45000);
    assert.equal(readRetryAfterMs(viaTimeToReset), 15000);
    assert.equal(readRetryAfterMs(viaRetryAfterMs), 9000);
  });

  it("memakai jeda cadangan bila header hilang dan mengabaikan non-429", () => {
    assert.equal(readRetryAfterMs({ status: 429 }), 30 * 60 * 1000);
    assert.equal(readRetryAfterMs({ status: 500 }), null);
    assert.equal(readRetryAfterMs(new Error("x")), null);
  });

  it("menjadwalkan sinkron kode lalu retry sesuai urutan", () => {
    const order = [];
    let fire = null;
    let scheduledDelay = null;
    const delay = scheduleDiscordRateLimitRecovery(
      { status: 429, headers: { "retry-after": "100" } },
      () => order.push("retry"),
      {
        logger: silentLogger,
        syncCode: () => order.push("sync"),
        setTimer: (fn, ms) => {
          fire = fn;
          scheduledDelay = ms;
          return 1;
        },
      },
    );

    assert.equal(delay, 100000 + 60000);
    assert.equal(scheduledDelay, delay);
    fire();
    assert.deepEqual(order, ["sync", "retry"]);
    cancelDiscordRateLimitRecovery();
  });

  it("tetap retry bila sinkron kode gagal serta menyamarkan token pada log", () => {
    const order = [];
    const warnings = [];
    let fire = null;
    scheduleDiscordRateLimitRecovery(
      { status: 429, headers: { "retry-after": "5" } },
      () => order.push("retry"),
      {
        logger: {
          ...silentLogger,
          warn(msg) {
            warnings.push(msg);
          },
        },
        syncCode: () => {
          throw new Error(
            "fatal: https://x-access-token:ghp_secret123@github.com/org/repo.git gagal",
          );
        },
        setTimer: (fn) => {
          fire = fn;
          return 1;
        },
      },
    );
    fire();
    assert.deepEqual(order, ["retry"]);
    assert.equal(warnings.length, 2);
    assert.equal(warnings.join("\n").includes("ghp_secret123"), false);
    assert.match(warnings[1], /https:\/\/\*\*\*@github\.com/);
    assert.equal(
      maskToken("https://tok:abc@github.com/x.git"),
      "https://***@github.com/x.git",
    );
    cancelDiscordRateLimitRecovery();
  });

  it("tidak menjadwalkan apa pun untuk error selain 429", () => {
    const result = scheduleDiscordRateLimitRecovery(
      new Error("timeout"),
      () => {},
      {
        logger: silentLogger,
        setTimer: () => {
          throw new Error("tidak boleh terpanggil");
        },
      },
    );
    assert.equal(result, null);
  });

  it("syncLatestCode menolak menimpa kode tanpa gerbang NAURA_ALLOW_CODE_UPDATE", () => {
    const calls = [];
    const synced = syncLatestCode({
      enabled: false,
      logger: silentLogger,
      exec: (...args) => calls.push(args),
    });
    assert.equal(synced, false);
    assert.equal(calls.length, 0);
  });

  it("syncLatestCode menjalankan fetch, checkout -f -B, ensure-build, lalu migrate saat diizinkan", () => {
    const calls = [];
    const synced = syncLatestCode({
      enabled: true,
      logger: silentLogger,
      exec: (cmd, args) => calls.push([cmd, ...args]),
    });
    assert.equal(synced, true);
    assert.deepEqual(calls[0].slice(0, 4), ["git", "fetch", "--", "origin"]);
    assert.deepEqual(calls[1].slice(0, 6), [
      "git",
      "checkout",
      "-f",
      "-B",
      "main",
      "origin/main",
    ]);
    assert.match(calls[2][1], /ensure-build\.js$/);
    assert.match(calls[3][1], /migrate\.js$/);
  });
});
